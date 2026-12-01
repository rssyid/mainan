import crypto from 'node:crypto';
import type { IncomingMessage, ServerResponse } from 'node:http';

type ApiRequest = IncomingMessage & {
  query?: Record<string, unknown>;
  body?: unknown;
  ip?: string;
};

type ApiResponse = ServerResponse;

interface ClaimedHashRecord {
  saltHex: string;
  hashHex: string;
}

interface RateLimitState {
  failures: number;
  blockedUntil: number;
}

// Ephemeral in-memory HMAC signing secret fallback if STUDIO_SESSION_SECRET is not set
const FALLBACK_SESSION_SECRET = crypto.randomBytes(32).toString('hex');
const TOKEN_TTL_MS = 4 * 60 * 60 * 1000; // 4 hours
const MAX_FAILED_ATTEMPTS = 6;
const LOCKOUT_MS = 30 * 1000;

// In-memory first-run claimed hash (used only when STUDIO_ADMIN_PASSWORD env var is unset)
let claimedAdminHash: ClaimedHashRecord | null = null;
const rateLimitMap = new Map<string, RateLimitState>();

function getSigningSecret(): string {
  const fromEnv = process.env.STUDIO_SESSION_SECRET?.trim();
  return fromEnv && fromEnv.length >= 16 ? fromEnv : FALLBACK_SESSION_SECRET;
}

function getEnvPassword(): string | null {
  const raw = process.env.STUDIO_ADMIN_PASSWORD?.trim();
  return raw && raw.length > 0 ? raw : null;
}

function hashPasswordScrypt(password: string, saltHex: string): string {
  return crypto.scryptSync(password, saltHex, 32).toString('hex');
}

function constantTimeStringEqual(a: string, b: string): boolean {
  const digestA = crypto.createHash('sha256').update(a, 'utf8').digest();
  const digestB = crypto.createHash('sha256').update(b, 'utf8').digest();
  return crypto.timingSafeEqual(digestA, digestB);
}

function verifyPasswordAgainstActiveCredential(candidate: string): boolean {
  const envPass = getEnvPassword();
  if (envPass) {
    return constantTimeStringEqual(candidate, envPass);
  }
  if (claimedAdminHash) {
    const derived = hashPasswordScrypt(candidate, claimedAdminHash.saltHex);
    const bufA = Buffer.from(derived, 'hex');
    const bufB = Buffer.from(claimedAdminHash.hashHex, 'hex');
    if (bufA.length !== bufB.length) return false;
    return crypto.timingSafeEqual(bufA, bufB);
  }
  return false;
}

function issueSessionToken(): { token: string; expiresAt: number } {
  const expiresAt = Date.now() + TOKEN_TTL_MS;
  const nonce = crypto.randomBytes(12).toString('base64url');
  const payload = Buffer.from(JSON.stringify({ exp: expiresAt, n: nonce, role: 'studio_admin' })).toString('base64url');
  const sig = crypto
    .createHmac('sha256', getSigningSecret())
    .update(payload)
    .digest('base64url');
  return { token: `${payload}.${sig}`, expiresAt };
}

function verifySessionToken(token: string): boolean {
  const parts = token.split('.');
  if (parts.length !== 2) return false;
  const [payload, sig] = parts;
  if (!payload || !sig) return false;

  const expectedSig = crypto
    .createHmac('sha256', getSigningSecret())
    .update(payload)
    .digest('base64url');

  const sigBuf = Buffer.from(sig, 'utf8');
  const expBuf = Buffer.from(expectedSig, 'utf8');
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return false;
  }

  try {
    const decoded = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')) as {
      exp?: number;
      role?: string;
    };
    if (decoded.role !== 'studio_admin') return false;
    if (typeof decoded.exp !== 'number' || decoded.exp <= Date.now()) return false;
    return true;
  } catch {
    return false;
  }
}

function getClientIp(req: ApiRequest): string {
  const fwd = req.headers['x-forwarded-for'];
  if (typeof fwd === 'string' && fwd.length > 0) {
    return fwd.split(',')[0].trim();
  }
  return req.ip || req.socket?.remoteAddress || 'unknown';
}

function sendJson(res: ApiResponse, statusCode: number, data: unknown): void {
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.statusCode = statusCode;
  res.end(JSON.stringify(data));
}

async function readRequestBody(req: ApiRequest): Promise<Record<string, unknown>> {
  if (req.body && typeof req.body === 'object' && !Array.isArray(req.body)) {
    return req.body as Record<string, unknown>;
  }
  if (typeof req.body === 'string') {
    try {
      const parsed = JSON.parse(req.body);
      return parsed && typeof parsed === 'object' ? (parsed as Record<string, unknown>) : {};
    } catch {
      return {};
    }
  }
  return new Promise((resolve) => {
    const chunks: Buffer[] = [];
    let total = 0;
    req.on('data', (chunk: Buffer) => {
      total += chunk.length;
      if (total <= 16_384) chunks.push(chunk);
    });
    req.on('end', () => {
      try {
        const raw = Buffer.concat(chunks).toString('utf8');
        const parsed = raw ? JSON.parse(raw) : {};
        resolve(parsed && typeof parsed === 'object' ? (parsed as Record<string, unknown>) : {});
      } catch {
        resolve({});
      }
    });
    req.on('error', () => resolve({}));
  });
}

function getActionParam(req: ApiRequest): string {
  const fromQuery = req.query?.action;
  if (typeof fromQuery === 'string') return fromQuery;
  if (Array.isArray(fromQuery) && typeof fromQuery[0] === 'string') return fromQuery[0];

  const url = req.url || '';
  try {
    const parsed = new URL(url, 'http://localhost');
    return parsed.searchParams.get('action') ?? '';
  } catch {
    return '';
  }
}

export async function handleStudioAuthRequest(req: ApiRequest, res: ApiResponse): Promise<void> {
  const method = (req.method || 'GET').toUpperCase();
  const action = getActionParam(req);

  if (method === 'GET' && action === 'status') {
    const envPass = getEnvPassword();
    const source = envPass ? 'env' : claimedAdminHash ? 'claimed' : 'unset';
    sendJson(res, 200, {
      configured: source !== 'unset',
      source,
    });
    return;
  }

  if (method === 'GET' && action === 'verify') {
    const authHeader = req.headers.authorization;
    const token =
      typeof authHeader === 'string' && authHeader.startsWith('Bearer ')
        ? authHeader.slice(7).trim()
        : '';
    if (!token || !verifySessionToken(token)) {
      sendJson(res, 401, { valid: false, error: 'Sesi admin tidak valid atau sudah kedaluwarsa.' });
      return;
    }
    sendJson(res, 200, { valid: true });
    return;
  }

  if (method === 'POST' && action === 'setup') {
    // Atomic first-run claim: strictly locked once env var is set or already claimed
    if (getEnvPassword() || claimedAdminHash) {
      sendJson(res, 409, {
        error: 'Kata sandi admin sudah aktif. Silakan masuk dengan kata sandi Anda.',
      });
      return;
    }

    const body = await readRequestBody(req);
    const password = typeof body.password === 'string' ? body.password.trim() : '';
    if (password.length < 4 || password.length > 64) {
      sendJson(res, 400, { error: 'Kata sandi harus terdiri dari 4 hingga 64 karakter.' });
      return;
    }

    const saltHex = crypto.randomBytes(16).toString('hex');
    const hashHex = hashPasswordScrypt(password, saltHex);
    claimedAdminHash = { saltHex, hashHex };

    const session = issueSessionToken();
    sendJson(res, 200, {
      ok: true,
      source: 'claimed',
      token: session.token,
      expiresAt: session.expiresAt,
    });
    return;
  }

  if (method === 'POST' && action === 'login') {
    const ip = getClientIp(req);
    const now = Date.now();
    const rl = rateLimitMap.get(ip);
    if (rl && rl.blockedUntil > now) {
      const retryAfterSec = Math.ceil((rl.blockedUntil - now) / 1000);
      sendJson(res, 429, {
        error: `Terlalu banyak percobaan gagal. Coba lagi dalam ${retryAfterSec} detik.`,
        retryAfterSec,
      });
      return;
    }

    if (!getEnvPassword() && !claimedAdminHash) {
      sendJson(res, 409, {
        error: 'Kata sandi admin belum diatur. Silakan buat kata sandi admin terlebih dahulu.',
        needsSetup: true,
      });
      return;
    }

    const body = await readRequestBody(req);
    const password = typeof body.password === 'string' ? body.password.trim() : '';
    if (!password) {
      sendJson(res, 400, { error: 'Masukkan kata sandi admin.' });
      return;
    }

    if (!verifyPasswordAgainstActiveCredential(password)) {
      const nextFailures = (rl?.failures ?? 0) + 1;
      rateLimitMap.set(ip, {
        failures: nextFailures,
        blockedUntil: nextFailures >= MAX_FAILED_ATTEMPTS ? now + LOCKOUT_MS : 0,
      });
      sendJson(res, 401, { error: 'Kata sandi salah. Silakan coba lagi.' });
      return;
    }

    rateLimitMap.delete(ip);
    const session = issueSessionToken();
    sendJson(res, 200, {
      ok: true,
      token: session.token,
      expiresAt: session.expiresAt,
    });
    return;
  }

  sendJson(res, 405, { error: 'Metode atau aksi tidak didukung.' });
}

// Default export for Vercel Serverless Function (/api/studio-auth)
export default async function handler(req: ApiRequest, res: ApiResponse): Promise<void> {
  await handleStudioAuthRequest(req, res);
}
