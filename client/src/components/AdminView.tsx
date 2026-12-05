import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ShieldCheck,
  Search,
  CheckCircle2,
  UserX,
  KeyRound,
  Trash2,
  Copy,
  Check,
} from 'lucide-react';
import { api } from '../api';
import type { AdminUserRecord } from '../types';
import { Modal } from './Modal';

export function AdminView() {
  const [users, setUsers] = useState<AdminUserRecord[]>([]);
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<'all' | 'pending' | 'active'>('all');
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [copiedCode, setCopiedCode] = useState<string | null>(null);

  // Password Reset Modal
  const [resetTarget, setResetTarget] = useState<AdminUserRecord | null>(null);
  const [directPassword, setDirectPassword] = useState('');
  const [generatedCode, setGeneratedCode] = useState<string | null>(null);
  const [savingReset, setSavingReset] = useState(false);

  const loadUsers = useCallback(() => {
    setLoading(true);
    api.admin
      .getUsers()
      .then((list) => {
        setUsers(list);
        setErrorMsg(null);
      })
      .catch((e) => setErrorMsg(e.message))
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    loadUsers();
  }, [loadUsers]);

  const counts = useMemo(() => {
    return users.reduce(
      (acc, u) => {
        if (u.is_active === 1) acc.active += 1;
        else acc.pending += 1;
        if (u.active_reset_code) acc.resets += 1;
        return acc;
      },
      { pending: 0, active: 0, resets: 0 }
    );
  }, [users]);

  const filtered = useMemo(() => {
    return users.filter((u) => {
      if (filter === 'pending' && u.is_active === 1) return false;
      if (filter === 'active' && u.is_active !== 1) return false;
      const q = search.trim().toLowerCase();
      return (
        !q ||
        u.email.toLowerCase().includes(q) ||
        u.store_name.toLowerCase().includes(q)
      );
    });
  }, [users, filter, search]);

  const handleToggleActive = async (u: AdminUserRecord) => {
    setErrorMsg(null);
    try {
      if (u.is_active === 1) {
        await api.admin.deactivateUser(u.id);
      } else {
        await api.admin.activateUser(u.id);
      }
      loadUsers();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Action failed');
    }
  };

  const handleDelete = async (u: AdminUserRecord) => {
    if (!confirm(`Delete account "${u.store_name}" (${u.email}) and all its store data?`)) return;
    setErrorMsg(null);
    try {
      await api.admin.deleteUser(u.id);
      loadUsers();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Delete failed');
    }
  };

  const handleGenerateCode = async () => {
    if (!resetTarget) return;
    setSavingReset(true);
    setErrorMsg(null);
    try {
      const res = await api.admin.resetUserPassword(resetTarget.id);
      setGeneratedCode(res.reset_code || null);
      loadUsers();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to generate reset code');
    } finally {
      setSavingReset(false);
    }
  };

  const handleSetDirectPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!resetTarget || !directPassword) return;
    setSavingReset(true);
    setErrorMsg(null);
    try {
      await api.admin.resetUserPassword(resetTarget.id, directPassword);
      setResetTarget(null);
      setDirectPassword('');
      setGeneratedCode(null);
      loadUsers();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to set password');
    } finally {
      setSavingReset(false);
    }
  };

  const copyCode = (code: string) => {
    navigator.clipboard?.writeText(code).catch(() => {});
    setCopiedCode(code);
    setTimeout(() => setCopiedCode(null), 1800);
  };

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col gap-3 border-b border-[#E3DFD7] pb-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="flex items-center gap-2 text-xl font-extrabold text-[#142620]">
            <ShieldCheck className="h-5 w-5 text-[#0D7A5F]" />
            Admin Portal
          </h2>
          <p className="mt-0.5 text-sm text-[#5A6B64]">
            Approve new store accounts and manage password resets.
          </p>
        </div>

        <div className="grid grid-cols-3 gap-2 text-center">
          <div className="rounded-xl border border-[#DCD7CD] bg-white px-3 py-2">
            <p className="tabular-nums text-lg font-extrabold text-[#C25E00]">{counts.pending}</p>
            <p className="text-[11px] font-medium text-[#5A6B64]">Pending</p>
          </div>
          <div className="rounded-xl border border-[#DCD7CD] bg-white px-3 py-2">
            <p className="tabular-nums text-lg font-extrabold text-[#0D7A5F]">{counts.active}</p>
            <p className="text-[11px] font-medium text-[#5A6B64]">Active</p>
          </div>
          <div className="rounded-xl border border-[#DCD7CD] bg-white px-3 py-2">
            <p className="tabular-nums text-lg font-extrabold text-[#142620]">{counts.resets}</p>
            <p className="text-[11px] font-medium text-[#5A6B64]">Reset Codes</p>
          </div>
        </div>
      </div>

      {errorMsg && (
        <div role="alert" className="rounded-xl border border-[#B91C1C]/30 bg-red-50 px-4 py-3 text-sm text-[#B91C1C]">
          {errorMsg}
        </div>
      )}

      {/* Search & Filter */}
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
        <search className="relative flex-1">
          <label htmlFor="admin-search" className="sr-only">
            Search stores or emails
          </label>
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#5A6B64]" />
          <input
            id="admin-search"
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search store name or email..."
            className="min-h-[48px] w-full rounded-xl border border-[#DCD7CD] bg-white pl-10 pr-4 text-sm"
          />
        </search>

        <div className="grid grid-cols-3 rounded-lg border border-[#DCD7CD] bg-white p-0.5 sm:inline-flex">
          {(['all', 'pending', 'active'] as const).map((f) => (
            <button
              key={f}
              type="button"
              onClick={() => setFilter(f)}
              className={`pressable min-h-[40px] rounded-md px-3 text-xs font-semibold capitalize ${
                filter === f
                  ? 'bg-[#142620] text-white'
                  : 'text-[#5A6B64] hover:text-[#142620]'
              }`}
            >
              {f}
            </button>
          ))}
        </div>
      </div>

      {/* Users List */}
      {loading ? (
        <div className="h-32 animate-pulse rounded-xl bg-[#EAE6DD]" />
      ) : filtered.length === 0 ? (
        <div className="rounded-xl border border-[#DCD7CD] bg-white p-8 text-center text-sm text-[#5A6B64]">
          No store accounts match your filter.
        </div>
      ) : (
        <div className="space-y-2.5">
          {filtered.map((u) => {
            const isActive = u.is_active === 1;
            const isAdmin = u.is_admin === 1;
            return (
              <div
                key={u.id}
                className="rounded-xl border border-[#DCD7CD] bg-white p-4"
              >
                <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="text-sm font-bold text-[#142620]">{u.store_name}</h3>
                      {isAdmin && (
                        <span className="rounded-md bg-[#142620] px-2 py-0.5 text-[10px] font-bold uppercase text-white">
                          Admin
                        </span>
                      )}
                      <span
                        className={`rounded-md px-2 py-0.5 text-[10px] font-bold uppercase ${
                          isActive
                            ? 'bg-emerald-100 text-[#0D7A5F]'
                            : 'bg-amber-100 text-[#C25E00]'
                        }`}
                      >
                        {isActive ? 'Active' : 'Pending'}
                      </span>
                    </div>
                    <p className="mt-0.5 truncate text-xs font-medium text-[#5A6B64]">{u.email}</p>
                    <p className="tabular-nums mt-1 text-[11px] text-[#7C8B85]">
                      {u.product_count} products · {u.sale_count} sales · Joined {u.created_at.slice(0, 10)}
                    </p>
                    {u.active_reset_code && (
                      <div className="mt-2 inline-flex items-center gap-2 rounded-lg border border-amber-200 bg-amber-50 px-2.5 py-1 text-xs">
                        <span className="text-[#C25E00]">Reset code:</span>
                        <code className="font-mono font-bold text-[#142620]">
                          {u.active_reset_code}
                        </code>
                        <button
                          type="button"
                          onClick={() => copyCode(u.active_reset_code!)}
                          aria-label="Copy reset code"
                          className="text-[#C25E00] hover:text-[#142620]"
                        >
                          {copiedCode === u.active_reset_code ? (
                            <Check className="h-3.5 w-3.5" />
                          ) : (
                            <Copy className="h-3.5 w-3.5" />
                          )}
                        </button>
                      </div>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    {!isAdmin && (
                      <button
                        type="button"
                        onClick={() => handleToggleActive(u)}
                        className={`pressable inline-flex min-h-[40px] items-center gap-1.5 rounded-xl px-3.5 text-xs font-bold ${
                          isActive
                            ? 'border border-[#DCD7CD] bg-white text-[#C25E00] hover:bg-amber-50'
                            : 'bg-[#0D7A5F] text-white hover:bg-[#0A624C]'
                        }`}
                      >
                        {isActive ? (
                          <>
                            <UserX className="h-3.5 w-3.5" />
                            Deactivate
                          </>
                        ) : (
                          <>
                            <CheckCircle2 className="h-3.5 w-3.5" />
                            Activate
                          </>
                        )}
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => {
                        setResetTarget(u);
                        setDirectPassword('');
                        setGeneratedCode(u.active_reset_code);
                      }}
                      className="pressable inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-[#DCD7CD] bg-[#FAF8F4] px-3 text-xs font-semibold text-[#142620] hover:bg-[#EFECE5]"
                    >
                      <KeyRound className="h-3.5 w-3.5" />
                      Reset PW
                    </button>

                    {!isAdmin && (
                      <button
                        type="button"
                        onClick={() => handleDelete(u)}
                        aria-label={`Delete ${u.store_name}`}
                        className="pressable inline-flex h-[40px] w-[40px] items-center justify-center rounded-xl border border-[#DCD7CD] text-[#7C8B85] hover:bg-red-50 hover:text-[#B91C1C]"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Password Reset Modal */}
      <Modal
        open={Boolean(resetTarget)}
        onClose={() => {
          setResetTarget(null);
          setDirectPassword('');
          setGeneratedCode(null);
        }}
        title={resetTarget ? `Reset Password — ${resetTarget.store_name}` : 'Reset Password'}
        maxWidthClass="max-w-md"
      >
        {resetTarget && (
          <div className="space-y-5">
            <p className="text-xs text-[#5A6B64]">
              Account: <strong className="text-[#142620]">{resetTarget.email}</strong>
            </p>

            {/* Option 1: Generate 6-char reset code */}
            <div className="rounded-xl border border-[#DCD7CD] bg-[#FAF8F4] p-4 space-y-3">
              <div>
                <h2 className="text-sm font-bold text-[#142620]">Option 1: Issue 6-character reset code</h2>
                <p className="text-xs text-[#5A6B64]">
                  Share this code with the store owner so they can set their own new password.
                </p>
              </div>
              {generatedCode && (
                <div className="flex items-center justify-between rounded-xl border border-amber-200 bg-white px-3.5 py-2.5">
                  <code className="font-mono text-lg font-extrabold tracking-widest text-[#142620]">
                    {generatedCode}
                  </code>
                  <button
                    type="button"
                    onClick={() => copyCode(generatedCode)}
                    className="pressable inline-flex items-center gap-1 rounded-lg bg-[#142620] px-2.5 py-1.5 text-xs font-semibold text-white"
                  >
                    {copiedCode === generatedCode ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                    {copiedCode === generatedCode ? 'Copied' : 'Copy'}
                  </button>
                </div>
              )}
              <button
                type="button"
                disabled={savingReset}
                onClick={handleGenerateCode}
                className="pressable min-h-[44px] w-full rounded-xl border border-[#DCD7CD] bg-white text-xs font-bold text-[#142620] hover:bg-[#EFECE5]"
              >
                {generatedCode ? 'Generate New Code' : 'Generate Reset Code'}
              </button>
            </div>

            {/* Option 2: Set new password directly */}
            <form onSubmit={handleSetDirectPassword} className="space-y-3 border-t border-[#EEEAE2] pt-4">
              <h2 className="text-sm font-bold text-[#142620]">Option 2: Set new password directly</h2>
              <div>
                <label htmlFor="admin-direct-pw" className="sr-only">
                  New password
                </label>
                <input
                  id="admin-direct-pw"
                  type="text"
                  minLength={6}
                  required
                  value={directPassword}
                  onChange={(e) => setDirectPassword(e.target.value)}
                  placeholder="Enter new password (min 6 chars)"
                  className="min-h-[48px] w-full rounded-xl border border-[#DCD7CD] px-3.5 text-sm"
                />
              </div>
              <button
                type="submit"
                disabled={savingReset}
                className="pressable min-h-[48px] w-full rounded-xl bg-[#0D7A5F] text-sm font-bold text-white hover:bg-[#0A624C] disabled:opacity-50"
              >
                {savingReset ? 'Updating...' : 'Save New Password'}
              </button>
            </form>
          </div>
        )}
      </Modal>
    </div>
  );
}
