import { useState } from 'react';
import { Store, Eye, EyeOff } from 'lucide-react';
import { api } from '../api';
import type { AuthUser } from '../types';

interface AuthViewProps {
  onAuthenticated: (user: AuthUser) => void;
}

export function AuthView({ onAuthenticated }: AuthViewProps) {
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [storeName, setStoreName] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setErrorMsg(null);
    try {
      if (mode === 'register') {
        const res = await api.auth.register({
          email: email.trim(),
          password,
          store_name: storeName.trim(),
        });
        onAuthenticated(res.user);
      } else {
        const res = await api.auth.login({
          email: email.trim(),
          password,
        });
        onAuthenticated(res.user);
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Authentication failed');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="flex min-h-dvh flex-col items-center justify-center bg-[#F6F4EF] px-4 py-8 text-[#142620]">
      <div className="w-full max-w-md space-y-6">
        {/* Brand Header */}
        <div className="flex flex-col items-center text-center">
          <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[#0D7A5F] text-white">
            <Store className="h-6 w-6" />
          </div>
          <h1 className="mt-3 text-2xl font-extrabold tracking-tight text-[#142620]">
            TindahanPOS
          </h1>
          <p className="mt-1 text-sm text-[#5A6B64]">
            Inventory, phone barcode scanner &amp; utang ledger for your store
          </p>
        </div>

        {/* Auth Card */}
        <div className="rounded-2xl border border-[#DCD7CD] bg-white p-5 sm:p-6">
          {/* Segmented Mode Switch */}
          <div className="mb-5 grid grid-cols-2 rounded-xl border border-[#DCD7CD] bg-[#FAF8F4] p-1">
            <button
              type="button"
              onClick={() => {
                setMode('login');
                setErrorMsg(null);
              }}
              className={`pressable min-h-[40px] rounded-lg text-sm font-bold ${
                mode === 'login'
                  ? 'bg-[#142620] text-white'
                  : 'text-[#5A6B64] hover:text-[#142620]'
              }`}
            >
              Sign in
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('register');
                setErrorMsg(null);
              }}
              className={`pressable min-h-[40px] rounded-lg text-sm font-bold ${
                mode === 'register'
                  ? 'bg-[#142620] text-white'
                  : 'text-[#5A6B64] hover:text-[#142620]'
              }`}
            >
              Register store
            </button>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            {mode === 'register' && (
              <div>
                <label
                  htmlFor="auth-store"
                  className="mb-1 block text-sm font-semibold text-[#142620]"
                >
                  Store name <span className="text-[#B91C1C]">*</span>
                </label>
                <input
                  id="auth-store"
                  name="store_name"
                  type="text"
                  required
                  value={storeName}
                  onChange={(e) => setStoreName(e.target.value)}
                  placeholder="e.g. Ate Maria's Sari-Sari Store"
                  className="min-h-[48px] w-full rounded-xl border border-[#DCD7CD] px-3.5 text-sm focus:border-[#0D7A5F] focus:outline-none"
                />
              </div>
            )}

            <div>
              <label
                htmlFor="auth-email"
                className="mb-1 block text-sm font-semibold text-[#142620]"
              >
                Email address <span className="text-[#B91C1C]">*</span>
              </label>
              <input
                id="auth-email"
                name="email"
                type="email"
                required
                autoComplete={mode === 'register' ? 'email' : 'username'}
                autoCorrect="off"
                autoCapitalize="none"
                spellCheck={false}
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                className="min-h-[48px] w-full rounded-xl border border-[#DCD7CD] px-3.5 text-sm focus:border-[#0D7A5F] focus:outline-none"
              />
            </div>

            <div>
              <label
                htmlFor="auth-password"
                className="mb-1 block text-sm font-semibold text-[#142620]"
              >
                Password <span className="text-[#B91C1C]">*</span>
              </label>
              <div className="relative">
                <input
                  id="auth-password"
                  name="password"
                  type={showPassword ? 'text' : 'password'}
                  required
                  minLength={6}
                  autoComplete={mode === 'register' ? 'new-password' : 'current-password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="At least 6 characters"
                  className="min-h-[48px] w-full rounded-xl border border-[#DCD7CD] pl-3.5 pr-12 text-sm focus:border-[#0D7A5F] focus:outline-none"
                />
                <button
                  type="button"
                  aria-pressed={showPassword}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  onClick={() => setShowPassword((v) => !v)}
                  className="absolute right-2 top-1/2 -translate-y-1/2 rounded-lg p-2 text-[#5A6B64] hover:bg-[#F6F4EF] hover:text-[#142620]"
                >
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>

            {errorMsg && (
              <div
                role="alert"
                className="rounded-xl border border-[#B91C1C]/30 bg-red-50 px-3.5 py-2.5 text-sm text-[#B91C1C]"
              >
                {errorMsg}
              </div>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="pressable min-h-[50px] w-full rounded-xl bg-[#0D7A5F] px-4 text-sm font-bold text-white hover:bg-[#0A624C] disabled:opacity-50"
            >
              {submitting
                ? mode === 'register'
                  ? 'Creating store...'
                  : 'Signing in...'
                : mode === 'register'
                  ? 'Create store account'
                  : 'Sign in'}
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
