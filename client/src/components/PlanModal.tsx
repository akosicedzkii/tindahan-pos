import { useState } from 'react';
import { Check, Clock, Sparkles, ShieldCheck, LogOut, X } from 'lucide-react';
import { api } from '../api';
import type { AuthUser } from '../types';

interface PlanModalProps {
  user: AuthUser;
  open: boolean;
  required: boolean;
  onClose: () => void;
  onPlanSelected: (updatedUser: AuthUser) => void;
  onLogout: () => void;
}

export function PlanModal({
  user,
  open,
  required,
  onClose,
  onPlanSelected,
  onLogout,
}: PlanModalProps) {
  const [submitting, setSubmitting] = useState<'trial' | 'monthly' | 'lifetime' | null>(null);
  const [paymentRef, setPaymentRef] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  if (!open) return null;

  const trialAvailable = !user.trial_ends_at && !user.trial_expired;

  const handleSelect = async (plan: 'trial' | 'monthly' | 'lifetime') => {
    setSubmitting(plan);
    setErrorMsg(null);
    try {
      const res = await api.auth.selectPlan(
        plan,
        plan !== 'trial' ? paymentRef.trim() || undefined : undefined
      );
      onPlanSelected(res.user);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to save plan');
    } finally {
      setSubmitting(null);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="plan-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#142620]/60 p-4 backdrop-blur-xs overflow-y-auto"
    >
      <div className="my-auto w-full max-w-3xl rounded-3xl border border-[#DCD7CD] bg-[#FAF8F4] p-5 shadow-2xl sm:p-7">
        <div className="flex items-start justify-between gap-3">
          <div>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-[#ECFDF5] px-3 py-1 text-xs font-bold text-[#0D7A5F]">
              <Sparkles className="h-3.5 w-3.5" />
              {user.trial_expired ? 'Trial Ended' : 'Store Approved'}
            </span>
            <h2
              id="plan-modal-title"
              className="mt-2.5 text-xl font-extrabold tracking-tight text-[#142620] sm:text-2xl"
            >
              {user.trial_expired
                ? 'Your 7-day free trial has ended'
                : user.needs_plan_selection
                  ? `Welcome, ${user.store_name}! Choose your plan`
                  : 'Upgrade your store plan'}
            </h2>
            <p className="mt-1 text-sm text-[#5A6B64]">
              {user.trial_expired
                ? 'Select the Monthly or Lifetime plan below to keep using TindahanPOS.'
                : 'Pick how you want to use TindahanPOS. You can start with a 7-day free trial anytime.'}
            </p>
          </div>

          {!required && (
            <button
              type="button"
              onClick={onClose}
              aria-label="Close plan modal"
              className="pressable inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-[#DCD7CD] bg-white text-[#5A6B64] hover:text-[#142620]"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>

        {errorMsg && (
          <div
            role="alert"
            className="mt-4 rounded-xl border border-[#B91C1C]/30 bg-red-50 px-4 py-3 text-sm text-[#B91C1C]"
          >
            {errorMsg}
          </div>
        )}

        <div className="mt-4 rounded-2xl border border-[#DCD7CD] bg-white p-3.5">
          <label htmlFor="plan-payment-ref" className="block text-xs font-bold text-[#142620]">
            GCash / Maya Reference # (for Monthly ₱99 or Lifetime ₱5,000)
          </label>
          <input
            id="plan-payment-ref"
            type="text"
            value={paymentRef}
            onChange={(e) => setPaymentRef(e.target.value)}
            placeholder="Optional — enter your GCash/Maya Ref # for admin verification"
            className="mt-1.5 min-h-[42px] w-full rounded-xl border border-[#DCD7CD] px-3 text-sm focus:border-[#0D7A5F] focus:outline-none"
          />
        </div>

        <div
          className={`mt-4 grid gap-4 ${
            trialAvailable ? 'md:grid-cols-3' : 'md:grid-cols-2'
          }`}
        >
          {trialAvailable && (
            <div className="flex flex-col justify-between rounded-2xl border border-[#DCD7CD] bg-white p-5">
              <div>
                <div className="flex items-center gap-1.5 text-xs font-bold text-[#C25E00]">
                  <Clock className="h-3.5 w-3.5" />
                  7-Day Free Trial
                </div>
                <p className="tabular-nums mt-2 text-3xl font-extrabold text-[#142620]">
                  ₱0
                </p>
                <p className="text-xs text-[#5A6B64]">Free for 7 days · No card needed</p>

                <ul className="mt-4 space-y-2 text-xs text-[#142620]">
                  {[
                    'Full POS, scanner & utang access',
                    'E-Load, gastos & expiry alerts',
                    'Automatically ends after 7 days',
                  ].map((item) => (
                    <li key={item} className="flex items-center gap-2">
                      <Check className="h-3.5 w-3.5 shrink-0 text-[#0D7A5F]" />
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <button
                type="button"
                disabled={submitting !== null}
                onClick={() => handleSelect('trial')}
                className="pressable mt-5 min-h-[44px] w-full rounded-xl border border-[#142620] bg-[#FAF8F4] px-3 text-xs font-bold text-[#142620] hover:bg-[#EAE6DD] disabled:opacity-50"
              >
                {submitting === 'trial' ? 'Starting trial...' : 'Start 7-Day Free Trial'}
              </button>
            </div>
          )}

          {/* Monthly Plan */}
          <div className="flex flex-col justify-between rounded-2xl border border-[#DCD7CD] bg-white p-5">
            <div>
              <p className="text-xs font-bold text-[#5A6B64]">Monthly Plan</p>
              <div className="mt-2 flex items-baseline gap-1">
                <span className="tabular-nums text-3xl font-extrabold text-[#142620]">₱99</span>
                <span className="text-xs text-[#5A6B64]">/ month</span>
              </div>
              <p className="text-xs text-[#5A6B64]">Flexible month-to-month access</p>

              <ul className="mt-4 space-y-2 text-xs text-[#142620]">
                {[
                  'Unlimited products & sales',
                  'Offline POS queue & CSV exports',
                  'Cloud D1 sync across devices',
                ].map((item) => (
                  <li key={item} className="flex items-center gap-2">
                    <Check className="h-3.5 w-3.5 shrink-0 text-[#0D7A5F]" />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            </div>

            <button
              type="button"
              disabled={submitting !== null}
              onClick={() => handleSelect('monthly')}
              className="pressable mt-5 min-h-[44px] w-full rounded-xl border border-[#0D7A5F] bg-white px-3 text-xs font-bold text-[#0D7A5F] hover:bg-[#ECFDF5] disabled:opacity-50"
            >
              {submitting === 'monthly' ? 'Activating...' : 'Choose Monthly (₱99/mo)'}
            </button>
          </div>

          {/* Lifetime Plan */}
          <div className="flex flex-col justify-between rounded-2xl border-2 border-[#0D7A5F] bg-white p-5">
            <div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-bold text-[#0D7A5F]">Lifetime License</span>
                <span className="rounded-full bg-[#ECFDF5] px-2 py-0.5 text-[10px] font-bold text-[#0D7A5F]">
                  Best Value
                </span>
              </div>
              <div className="mt-2 flex items-baseline gap-1">
                <span className="tabular-nums text-3xl font-extrabold text-[#0D7A5F]">₱5,000</span>
                <span className="text-xs text-[#5A6B64]">one-time</span>
              </div>
              <p className="text-xs text-[#5A6B64]">Pay once, zero monthly bills</p>

              <ul className="mt-4 space-y-2 text-xs text-[#142620]">
                {[
                  'Everything in Monthly Plan',
                  'No recurring ₱99 monthly fees',
                  'Priority support & all updates',
                ].map((item) => (
                  <li key={item} className="flex items-center gap-2">
                    <Check className="h-3.5 w-3.5 shrink-0 text-[#0D7A5F]" />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            </div>

            <button
              type="button"
              disabled={submitting !== null}
              onClick={() => handleSelect('lifetime')}
              className="pressable mt-5 min-h-[44px] w-full rounded-xl bg-[#0D7A5F] px-3 text-xs font-bold text-white hover:bg-[#0A624C] disabled:opacity-50"
            >
              {submitting === 'lifetime' ? 'Activating...' : 'Get Lifetime (₱5,000)'}
            </button>
          </div>
        </div>

        <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-[#E3DFD7] pt-4 text-xs text-[#5A6B64]">
          <span className="inline-flex items-center gap-1.5">
            <ShieldCheck className="h-4 w-4 text-[#0D7A5F]" />
            Signed in as <strong className="text-[#142620]">{user.email}</strong>
          </span>
          <button
            type="button"
            onClick={onLogout}
            className="inline-flex items-center gap-1.5 font-semibold text-[#B91C1C] hover:underline"
          >
            <LogOut className="h-3.5 w-3.5" />
            Sign out
          </button>
        </div>
      </div>
    </div>
  );
}
