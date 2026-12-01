import type {
  CharacterGlbBinding,
  StoredCustomCharacter,
} from '../types/character';

export interface PublishedGlbPackMeta {
  packId: string;
  fileName: string;
  url: string;
  createdAt: number;
}

export interface PublishedModelsManifest {
  version: 1;
  updatedAt: number;
  packs: PublishedGlbPackMeta[];
  bindings: CharacterGlbBinding[];
  customCharacters: StoredCustomCharacter[];
}

export interface LoadedPublishedManifest {
  packsMeta: PublishedGlbPackMeta[];
  bindings: CharacterGlbBinding[];
  customCharacters: StoredCustomCharacter[];
  publishedPackIds: Set<string>;
  manifestUpdatedAt: number;
}

const GLB_CACHE_NAME = 'kotak-mainan-3d-glb-cdn-v1';

/**
 * Produces a clean, URL-safe .glb filename suitable for public/models/ in GitHub & Vercel.
 */
export function sanitizeModelFileName(fileName: string, fallbackId = 'model'): string {
  const base = fileName.replace(/\.glb$/i, '').trim().toLowerCase();
  const slug = base
    .replace(/[^a-z0-9-_]+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '');
  return `${slug || fallbackId}.glb`;
}

export function isSafePublishedModelUrl(url: string): boolean {
  if (typeof url !== 'string') return false;
  if (!url.startsWith('/models/')) return false;
  if (url.includes('..') || url.includes('\\') || url.includes('://')) return false;
  return /\.glb$/i.test(url);
}

/**
 * Manifest-first startup loader: fetches ONLY tiny /models/manifest.json (~2-5 KB)
 * without downloading any heavy .glb binaries until a character is actually selected!
 */
export async function loadPublishedManifestOnly(): Promise<LoadedPublishedManifest> {
  const empty: LoadedPublishedManifest = {
    packsMeta: [],
    bindings: [],
    customCharacters: [],
    publishedPackIds: new Set<string>(),
    manifestUpdatedAt: 0,
  };

  try {
    const res = await fetch('/models/manifest.json', { cache: 'no-cache' });
    if (!res.ok) return empty;

    const manifest = (await res.json()) as Partial<PublishedModelsManifest>;
    if (!manifest || !Array.isArray(manifest.packs) || manifest.packs.length === 0) {
      return empty;
    }

    const packsMeta: PublishedGlbPackMeta[] = [];
    const publishedPackIds = new Set<string>();

    for (const meta of manifest.packs) {
      if (!meta || typeof meta.packId !== 'string' || !isSafePublishedModelUrl(meta.url)) {
        continue;
      }
      packsMeta.push({
        packId: meta.packId,
        fileName: meta.fileName || meta.url.replace('/models/', ''),
        url: meta.url,
        createdAt: typeof meta.createdAt === 'number' ? meta.createdAt : 0,
      });
      publishedPackIds.add(meta.packId);
    }

    const validBindings = Array.isArray(manifest.bindings)
      ? manifest.bindings.filter(
          (b) => b && typeof b.characterId === 'string' && publishedPackIds.has(b.packId),
        )
      : [];

    const validCustomChars = Array.isArray(manifest.customCharacters)
      ? manifest.customCharacters.filter((c) => c && typeof c.id === 'string')
      : [];

    return {
      packsMeta,
      bindings: validBindings,
      customCharacters: validCustomChars,
      publishedPackIds,
      manifestUpdatedAt: typeof manifest.updatedAt === 'number' ? manifest.updatedAt : 0,
    };
  } catch {
    return empty;
  }
}

/**
 * Lazily fetches a single published .glb binary with persistent Browser Cache API storage
 * so repeat visits and character switches load almost instantly without re-downloading.
 */
export async function fetchPublishedGlbBuffer(
  url: string,
  versionStamp = 0,
): Promise<ArrayBuffer> {
  if (!isSafePublishedModelUrl(url)) {
    throw new Error('URL model 3D tidak valid.');
  }

  const cacheKeyUrl = versionStamp > 0 ? `${url}?v=${versionStamp}` : url;

  if (typeof window !== 'undefined' && 'caches' in window) {
    try {
      const cache = await window.caches.open(GLB_CACHE_NAME);
      const cached = await cache.match(cacheKeyUrl);
      if (cached && cached.ok) {
        const buf = await cached.arrayBuffer();
        if (buf.byteLength > 12) return buf;
      }

      const fresh = await fetch(url);
      if (!fresh.ok) {
        throw new Error(`Gagal mengunduh model 3D (${fresh.status}).`);
      }
      const clone = fresh.clone();
      const buf = await fresh.arrayBuffer();
      if (buf.byteLength <= 12) {
        throw new Error('File model 3D kosong atau rusak.');
      }
      // Save asynchronously in persistent browser cache
      void cache.put(cacheKeyUrl, clone).catch(() => {});
      return buf;
    } catch (err) {
      // If Cache API itself failed (e.g., restricted private mode), fall through to plain fetch
      if (err instanceof Error && err.message.startsWith('Gagal mengunduh')) {
        throw err;
      }
    }
  }

  const res = await fetch(url);
  if (!res.ok) {
    throw new Error(`Gagal mengunduh model 3D (${res.status}).`);
  }
  const buffer = await res.arrayBuffer();
  if (buffer.byteLength <= 12) {
    throw new Error('File model 3D kosong atau rusak.');
  }
  return buffer;
}

export interface PublishablePackInput {
  packId: string;
  fileName: string;
  createdAt: number;
  buffer?: ArrayBuffer;
}

/**
 * Builds a ready-to-commit public/models/manifest.json payload with unique sanitized filenames.
 * Works cleanly even for lazy-loaded published packs whose binary is not currently in RAM.
 */
export function buildPublishBundle(
  packs: PublishablePackInput[],
  bindings: Record<string, CharacterGlbBinding>,
  customCharacters: StoredCustomCharacter[],
): {
  manifest: PublishedModelsManifest;
  fileExports: Array<{ packId: string; exportFileName: string; buffer?: ArrayBuffer }>;
} {
  const usedNames = new Set<string>();
  const packMetas: PublishedGlbPackMeta[] = [];
  const fileExports: Array<{ packId: string; exportFileName: string; buffer?: ArrayBuffer }> = [];

  for (const pack of packs) {
    let cleanName = sanitizeModelFileName(pack.fileName, pack.packId);
    if (usedNames.has(cleanName)) {
      const stem = cleanName.replace(/\.glb$/i, '');
      let n = 2;
      while (usedNames.has(`${stem}-${n}.glb`)) n++;
      cleanName = `${stem}-${n}.glb`;
    }
    usedNames.add(cleanName);

    packMetas.push({
      packId: pack.packId,
      fileName: cleanName,
      url: `/models/${cleanName}`,
      createdAt: pack.createdAt,
    });
    fileExports.push({
      packId: pack.packId,
      exportFileName: cleanName,
      buffer: pack.buffer,
    });
  }

  const packIdSet = new Set(packMetas.map((p) => p.packId));
  const bindingList = Object.values(bindings).filter((b) => packIdSet.has(b.packId));
  const boundIds = new Set(bindingList.map((b) => b.characterId));
  const customList = customCharacters.filter((c) => boundIds.has(c.id));

  return {
    manifest: {
      version: 1,
      updatedAt: Date.now(),
      packs: packMetas,
      bindings: bindingList,
      customCharacters: customList,
    },
    fileExports,
  };
}

export function triggerBlobDownload(blob: Blob, fileName: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
