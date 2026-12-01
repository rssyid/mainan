import { useEffect, useState, type FormEvent } from 'react';
import { Eye, EyeOff, KeyRound, Lock, ShieldCheck, X } from 'lucide-react';

interface StudioAuthModalProps {
  isOpen: boolean;
  onAuthenticated: (token: string) => void;
  onClose: () => void;
}

type AuthStatus = 'loading' | 'unset' | 'configured' | 'error';

export function StudioAuthModal({
  isOpen,
  onAuthenticated,
  onClose,
}: StudioAuthModalProps) {
  const [status, setStatus] = useState<AuthStatus>('loading');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    let cancelled = false;
    setStatus('loading');
    setPassword('');
    setConfirmPassword('');
    setShowPassword(false);
    setErrorMsg(null);

    (async () => {
      try {
        const res = await fetch('/api/studio-auth?action=status', { cache: 'no-store' });
        if (!res.ok) throw new Error('Gagal memeriksa status kunci studio.');
        const data = (await res.json()) as { configured?: boolean };
        if (!cancelled) {
          setStatus(data.configured ? 'configured' : 'unset');
        }
      } catch {
        if (!cancelled) {
          setStatus('error');
          setErrorMsg('Server autentikasi tidak dapat dihubungi. Coba muat ulang halaman.');
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [isOpen]);

  if (!isOpen) return null;

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    const trimmed = password.trim();
    if (!trimmed) {
      setErrorMsg('Masukkan kata sandi terlebih dahulu.');
      return;
    }

    if (status === 'unset') {
      if (trimmed.length < 4) {
        setErrorMsg('Kata sandi minimal 4 karakter.');
        return;
      }
      if (trimmed !== confirmPassword.trim()) {
        setErrorMsg('Konfirmasi kata sandi tidak cocok.');
        return;
      }
    }

    setIsSubmitting(true);
    try {
      const action = status === 'unset' ? 'setup' : 'login';
      const res = await fetch(`/api/studio-auth?action=${action}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ password: trimmed }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        token?: string;
        error?: string;
        needsSetup?: boolean;
      };

      if (!res.ok || !data.token) {
        if (data.needsSetup) {
          setStatus('unset');
        }
        setErrorMsg(data.error || 'Kata sandi salah. Silakan coba lagi.');
        return;
      }

      setPassword('');
      setConfirmPassword('');
      onAuthenticated(data.token);
    } catch {
      setErrorMsg('Terjadi gangguan jaringan saat memeriksa kata sandi.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[70] flex items-center justify-center bg-[#1E1B2E]/65 p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Kunci Admin Studio Model 3D"
    >
      <div className="w-full max-w-md rounded-[32px] bg-white border-4 border-[#E0F2FE] shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between gap-3 px-6 pt-5 pb-4 bg-[#F0F9FF] border-b border-[#E0F2FE]">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-2xl bg-[#0284C7] text-white flex items-center justify-center shrink-0">
              {status === 'unset' ? (
                <KeyRound className="w-6 h-6" />
              ) : (
                <Lock className="w-6 h-6" />
              )}
            </div>
            <div>
              <h2 className="font-display text-xl font-bold text-[#2B2440]">
                {status === 'unset' ? 'Aktifkan Sandi Admin' : 'Kunci Admin Studio'}
              </h2>
              <p className="text-xs text-[#64748B]">
                Khusus orang tua / pemilik untuk unggah .GLB &amp; edit rig
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup"
            className="w-10 h-10 rounded-full bg-white text-[#64748B] border border-[#CBD5E1] flex items-center justify-center hover:text-[#2B2440] cursor-pointer shrink-0"
          >
            <X className="w-5 h-5 stroke-[2.5]" />
          </button>
        </div>

        {/* Body */}
        <div className="p-6">
          {status === 'loading' ? (
            <div className="py-8 text-center text-sm font-semibold text-[#64748B]">
              Memeriksa kunci studio...
            </div>
          ) : status === 'error' ? (
            <div className="space-y-4 text-center">
              <p className="text-sm font-semibold text-[#BE123C]">{errorMsg}</p>
              <button
                type="button"
                onClick={onClose}
                className="min-h-[44px] px-5 rounded-2xl bg-[#F1F5F9] text-[#334155] font-display text-sm font-bold cursor-pointer"
              >
                Tutup
              </button>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-4">
              {status === 'unset' ? (
                <div className="rounded-2xl bg-[#FEFCE8] border border-[#FDE047] p-3.5 text-xs text-[#854D0E] leading-relaxed">
                  <strong>Pengaturan Pertama Kali:</strong> Buat kata sandi admin sekarang agar
                  Studio .GLB terkunci. Saat deploy ke Vercel, atur juga variabel{' '}
                  <code className="font-mono font-bold">STUDIO_ADMIN_PASSWORD</code> di pengaturan
                  Vercel.
                </div>
              ) : (
                <p className="text-sm text-[#475569] leading-relaxed">
                  Masukkan kata sandi admin untuk membuka <strong>Studio Model .GLB</strong> dan{' '}
                  <strong>Editor Rig 3D</strong>.
                </p>
              )}

              <div>
                <label
                  htmlFor="studio-admin-password"
                  className="block text-xs font-bold text-[#334155] mb-1.5"
                >
                  {status === 'unset' ? 'Buat Kata Sandi Admin' : 'Kata Sandi Admin'}
                </label>
                <div className="relative">
                  <input
                    id="studio-admin-password"
                    type={showPassword ? 'text' : 'password'}
                    inputMode="numeric"
                    autoComplete={status === 'unset' ? 'new-password' : 'current-password'}
                    autoFocus
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Masukkan kata sandi..."
                    className="w-full min-h-[48px] pl-4 pr-12 rounded-2xl bg-[#F8FAFC] border-2 border-[#CBD5E1] focus:border-[#0284C7] focus:outline-none text-base font-bold text-[#2B2440] tracking-widest"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    aria-label={showPassword ? 'Sembunyikan sandi' : 'Lihat sandi'}
                    className="absolute right-3 top-1/2 -translate-y-1/2 p-1.5 text-[#64748B] hover:text-[#2B2440] cursor-pointer"
                  >
                    {showPassword ? <EyeOff className="w-5 h-5" /> : <Eye className="w-5 h-5" />}
                  </button>
                </div>
              </div>

              {status === 'unset' && (
                <div>
                  <label
                    htmlFor="studio-admin-password-confirm"
                    className="block text-xs font-bold text-[#334155] mb-1.5"
                  >
                    Ulangi Kata Sandi Admin
                  </label>
                  <input
                    id="studio-admin-password-confirm"
                    type={showPassword ? 'text' : 'password'}
                    inputMode="numeric"
                    autoComplete="new-password"
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="Ketik ulang kata sandi..."
                    className="w-full min-h-[48px] px-4 rounded-2xl bg-[#F8FAFC] border-2 border-[#CBD5E1] focus:border-[#0284C7] focus:outline-none text-base font-bold text-[#2B2440] tracking-widest"
                  />
                </div>
              )}

              {errorMsg && (
                <div className="rounded-2xl bg-[#FFF1F2] border border-[#FDA4AF] px-3.5 py-2.5 text-xs font-bold text-[#BE123C]">
                  {errorMsg}
                </div>
              )}

              <div className="flex items-center gap-2.5 pt-1">
                <button
                  type="button"
                  onClick={onClose}
                  className="min-h-[48px] px-4 rounded-2xl bg-[#F1F5F9] text-[#475569] font-display text-sm font-bold hover:bg-[#E2E8F0] cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="flex-1 flex items-center justify-center gap-2 min-h-[48px] px-5 rounded-2xl bg-[#0284C7] text-white font-display text-base font-bold shadow-[0_4px_0_#0369A1] hover:bg-[#0369A1] disabled:opacity-60 cursor-pointer"
                >
                  <ShieldCheck className="w-5 h-5" />
                  <span>
                    {isSubmitting
                      ? 'Memeriksa...'
                      : status === 'unset'
                        ? 'Simpan & Buka Studio'
                        : 'Buka Studio'}
                  </span>
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
