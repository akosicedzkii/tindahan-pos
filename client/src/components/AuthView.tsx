import { useState } from 'react';
import { Store, Eye, EyeOff, Clock, CheckCircle2, ArrowLeft } from 'lucide-react';
import { api } from '../api';
import type { AuthUser } from '../types';

interface AuthViewProps {
  onAuthenticated: (user: AuthUser) => void;
  initialMode?: 'login' | 'register';
  onBack?: () => void;
}

export function AuthView({ onAuthenticated, initialMode = 'login', onBack }: AuthViewProps) {
  const [mode, setMode] = useState<'login' | 'register' | 'reset'>(initialMode);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [storeName, setStoreName] = useState('');
  const [resetCode, setResetCode] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [pendingActivationMsg, setPendingActivationMsg] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setErrorMsg(null);
    setStatusMsg(null);

    try {
      if (mode === 'register') {
        const res = await api.auth.register({
          email: email.trim(),
          password,
          store_name: storeName.trim(),
        });
        if (res.pending_activation) {
          setPendingActivationMsg(
            res.message ||
              'Account registered! Please wait for admin activation before signing in.'
          );
          return;
        }
        if (res.user) {
          onAuthenticated(res.user);
        }
      } else if (mode === 'login') {
        const res = await api.auth.login({
          email: email.trim(),
          password,
        });
        onAuthenticated(res.user);
      } else {
        const res = await api.auth.resetPassword({
          email: email.trim(),
          code: resetCode.trim().toUpperCase(),
          new_password: newPassword,
        });
        setStatusMsg(res.message);
        setResetCode('');
        setNewPassword('');
        setMode('login');
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Request failed');
    } finally {
      setSubmitting(false);
    }
  };

  const handleRequestResetCode = async () => {
    if (!email.trim()) {
      setErrorMsg('Enter your email address first to request a reset code.');
      return;
    }
    setSubmitting(true);
    setErrorMsg(null);
    setStatusMsg(null);
    try {
      const res = await api.auth.forgotPassword(email.trim());
      setStatusMsg(res.message);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to request reset');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="flex min-h-dvh flex-col items-center justify-center bg-[#F6F4EF] px-4 py-8 text-[#142620]">
      <div className="w-full max-w-md space-y-6">
        {onBack && (
          <button
            type="button"
            onClick={onBack}
            className="pressable inline-flex items-center gap-1.5 text-xs font-semibold text-[#5A6B64] hover:text-[#142620]"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Back to Home
          </button>
        )}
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

        {/* Pending Activation Screen */}
        {pendingActivationMsg ? (
          <div className="rounded-2xl border border-amber-200 bg-white p-6 text-center space-y-4">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-amber-100 text-[#C25E00]">
              <Clock className="h-6 w-6" />
            </div>
            <div>
              <h2 className="text-lg font-bold text-[#142620]">Pending Admin Activation</h2>
              <p className="mt-1.5 text-sm text-[#5A6B64]">{pendingActivationMsg}</p>
            </div>
            <button
              type="button"
              onClick={() => {
                setPendingActivationMsg(null);
                setMode('login');
                setPassword('');
              }}
              className="pressable min-h-[48px] w-full rounded-xl bg-[#142620] px-4 text-sm font-bold text-white"
            >
              Back to Sign in
            </button>
          </div>
        ) : (
          <div className="rounded-2xl border border-[#DCD7CD] bg-white p-5 sm:p-6">
            {mode !== 'reset' ? (
              <div className="mb-5 grid grid-cols-2 rounded-xl border border-[#DCD7CD] bg-[#FAF8F4] p-1">
                <button
                  type="button"
                  onClick={() => {
                    setMode('login');
                    setErrorMsg(null);
                    setStatusMsg(null);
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
                    setStatusMsg(null);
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
            ) : (
              <div className="mb-4 flex items-center gap-2 border-b border-[#EEEAE2] pb-3">
                <button
                  type="button"
                  onClick={() => {
                    setMode('login');
                    setErrorMsg(null);
                    setStatusMsg(null);
                  }}
                  aria-label="Back to sign in"
                  className="pressable inline-flex h-9 w-9 items-center justify-center rounded-lg text-[#5A6B64] hover:bg-[#F6F4EF]"
                >
                  <ArrowLeft className="h-4 w-4" />
                </button>
                <h2 className="text-base font-bold text-[#142620]">Reset password</h2>
              </div>
            )}

            {statusMsg && (
              <div
                role="status"
                className="mb-4 flex items-start gap-2 rounded-xl border border-[#0D7A5F]/25 bg-[#ECFDF5] px-3.5 py-2.5 text-xs font-medium text-[#0D7A5F]"
              >
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{statusMsg}</span>
              </div>
            )}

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

              {mode !== 'reset' ? (
                <div>
                  <div className="mb-1 flex items-center justify-between">
                    <label
                      htmlFor="auth-password"
                      className="block text-sm font-semibold text-[#142620]"
                    >
                      Password <span className="text-[#B91C1C]">*</span>
                    </label>
                    {mode === 'login' && (
                      <button
                        type="button"
                        onClick={() => {
                          setMode('reset');
                          setErrorMsg(null);
                          setStatusMsg(null);
                        }}
                        className="text-xs font-semibold text-[#0D7A5F] hover:underline"
                      >
                        Forgot password?
                      </button>
                    )}
                  </div>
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
              ) : (
                <>
                  <div>
                    <div className="mb-1 flex items-center justify-between">
                      <label
                        htmlFor="reset-code"
                        className="block text-sm font-semibold text-[#142620]"
                      >
                        6-character reset code <span className="text-[#B91C1C]">*</span>
                      </label>
                      <button
                        type="button"
                        disabled={submitting}
                        onClick={handleRequestResetCode}
                        className="text-xs font-semibold text-[#0D7A5F] hover:underline"
                      >
                        Request code
                      </button>
                    </div>
                    <input
                      id="reset-code"
                      name="code"
                      type="text"
                      required
                      value={resetCode}
                      onChange={(e) => setResetCode(e.target.value.toUpperCase())}
                      placeholder="e.g. A7K9P2"
                      autoCorrect="off"
                      autoCapitalize="characters"
                      spellCheck={false}
                      className="min-h-[48px] w-full rounded-xl border border-[#DCD7CD] px-3.5 font-mono text-sm uppercase tracking-widest focus:border-[#0D7A5F] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="reset-new-pw"
                      className="mb-1 block text-sm font-semibold text-[#142620]"
                    >
                      New password <span className="text-[#B91C1C]">*</span>
                    </label>
                    <input
                      id="reset-new-pw"
                      name="new_password"
                      type={showPassword ? 'text' : 'password'}
                      required
                      minLength={6}
                      autoComplete="new-password"
                      value={newPassword}
                      onChange={(e) => setNewPassword(e.target.value)}
                      placeholder="At least 6 characters"
                      className="min-h-[48px] w-full rounded-xl border border-[#DCD7CD] px-3.5 text-sm focus:border-[#0D7A5F] focus:outline-none"
                    />
                  </div>
                </>
              )}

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
                  ? 'Please wait...'
                  : mode === 'register'
                    ? 'Create store account'
                    : mode === 'login'
                      ? 'Sign in'
                      : 'Update password'}
              </button>
            </form>
          </div>
        )}
      </div>
    </div>
  );
}
