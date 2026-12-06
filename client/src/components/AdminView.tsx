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
  LayoutDashboard,
  Users,
  MessageSquareWarning,
  Store,
} from 'lucide-react';
import { api } from '../api';
import {
  formatPeso,
  type AdminDashboardData,
  type AdminUserRecord,
  type IssueReport,
} from '../types';
import { Modal } from './Modal';

type AdminTab = 'dashboard' | 'accounts' | 'issues';

export function AdminView() {
  const [adminTab, setAdminTab] = useState<AdminTab>('dashboard');
  const [dash, setDash] = useState<AdminDashboardData | null>(null);
  const [users, setUsers] = useState<AdminUserRecord[]>([]);
  const [issues, setIssues] = useState<IssueReport[]>([]);
  const [search, setSearch] = useState('');
  const [userFilter, setUserFilter] = useState<'all' | 'pending' | 'active'>('all');
  const [issueFilter, setIssueFilter] = useState<'all' | 'open' | 'in_progress' | 'resolved'>('all');
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [copiedCode, setCopiedCode] = useState<string | null>(null);

  // Password Reset Modal
  const [resetTarget, setResetTarget] = useState<AdminUserRecord | null>(null);
  const [directPassword, setDirectPassword] = useState('');
  const [generatedCode, setGeneratedCode] = useState<string | null>(null);
  const [savingReset, setSavingReset] = useState(false);

  // Address Issue Modal
  const [issueTarget, setIssueTarget] = useState<IssueReport | null>(null);
  const [issueStatus, setIssueStatus] = useState<'open' | 'in_progress' | 'resolved'>('in_progress');
  const [issueAdminNote, setIssueAdminNote] = useState('');
  const [savingIssue, setSavingIssue] = useState(false);

  const loadAll = useCallback(() => {
    setLoading(true);
    Promise.all([api.admin.getDashboard(), api.admin.getUsers(), api.admin.getIssues()])
      .then(([d, u, i]) => {
        setDash(d);
        setUsers(u);
        setIssues(i);
        setErrorMsg(null);
      })
      .catch((e) => setErrorMsg(e.message))
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const filteredUsers = useMemo(() => {
    return users.filter((u) => {
      if (userFilter === 'pending' && u.is_active === 1) return false;
      if (userFilter === 'active' && u.is_active !== 1) return false;
      const q = search.trim().toLowerCase();
      return (
        !q ||
        u.email.toLowerCase().includes(q) ||
        u.store_name.toLowerCase().includes(q)
      );
    });
  }, [users, userFilter, search]);

  const filteredIssues = useMemo(() => {
    return issues.filter((i) => {
      if (issueFilter !== 'all' && i.status !== issueFilter) return false;
      const q = search.trim().toLowerCase();
      return (
        !q ||
        i.subject.toLowerCase().includes(q) ||
        i.store_name.toLowerCase().includes(q) ||
        i.user_email.toLowerCase().includes(q) ||
        i.description.toLowerCase().includes(q)
      );
    });
  }, [issues, issueFilter, search]);

  const handleToggleActive = async (u: AdminUserRecord) => {
    setErrorMsg(null);
    try {
      if (u.is_active === 1) await api.admin.deactivateUser(u.id);
      else await api.admin.activateUser(u.id);
      loadAll();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Action failed');
    }
  };

  const handleDeleteUser = async (u: AdminUserRecord) => {
    if (!confirm(`Delete account "${u.store_name}" (${u.email}) and all its store data?`)) return;
    setErrorMsg(null);
    try {
      await api.admin.deleteUser(u.id);
      loadAll();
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
      loadAll();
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
      loadAll();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to set password');
    } finally {
      setSavingReset(false);
    }
  };

  const openAddressIssue = (issue: IssueReport) => {
    setIssueTarget(issue);
    setIssueStatus(issue.status);
    setIssueAdminNote(issue.admin_note || '');
  };

  const handleUpdateIssue = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!issueTarget) return;
    setSavingIssue(true);
    setErrorMsg(null);
    try {
      await api.admin.updateIssue(issueTarget.id, {
        status: issueStatus,
        admin_note: issueAdminNote,
      });
      setIssueTarget(null);
      loadAll();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to update issue');
    } finally {
      setSavingIssue(false);
    }
  };

  const copyCode = (code: string) => {
    navigator.clipboard?.writeText(code).catch(() => {});
    setCopiedCode(code);
    setTimeout(() => setCopiedCode(null), 1800);
  };

  return (
    <div className="space-y-5">
      {/* Header + Sub-Navigation */}
      <div className="flex flex-col gap-3 border-b border-[#E3DFD7] pb-4 lg:flex-row lg:items-center lg:justify-between">
        <div>
          <h2 className="flex items-center gap-2 text-xl font-extrabold text-[#142620]">
            <ShieldCheck className="h-5 w-5 text-[#0D7A5F]" />
            Admin Portal
          </h2>
          <p className="mt-0.5 text-sm text-[#5A6B64]">
            Platform overview, store account approvals, password resets, and client issues.
          </p>
        </div>

        <div className="grid grid-cols-3 rounded-xl border border-[#DCD7CD] bg-white p-1 sm:inline-flex">
          <button
            type="button"
            onClick={() => setAdminTab('dashboard')}
            className={`pressable inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-lg px-3 text-xs font-bold ${
              adminTab === 'dashboard'
                ? 'bg-[#142620] text-white'
                : 'text-[#5A6B64] hover:text-[#142620]'
            }`}
          >
            <LayoutDashboard className="h-4 w-4" />
            <span>Dashboard</span>
          </button>
          <button
            type="button"
            onClick={() => setAdminTab('accounts')}
            className={`pressable inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-lg px-3 text-xs font-bold ${
              adminTab === 'accounts'
                ? 'bg-[#142620] text-white'
                : 'text-[#5A6B64] hover:text-[#142620]'
            }`}
          >
            <Users className="h-4 w-4" />
            <span>Accounts</span>
            {dash && dash.pending_users > 0 && (
              <span className="tabular-nums rounded-full bg-[#C25E00] px-1.5 py-0.5 text-[10px] text-white">
                {dash.pending_users}
              </span>
            )}
          </button>
          <button
            type="button"
            onClick={() => setAdminTab('issues')}
            className={`pressable inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-lg px-3 text-xs font-bold ${
              adminTab === 'issues'
                ? 'bg-[#142620] text-white'
                : 'text-[#5A6B64] hover:text-[#142620]'
            }`}
          >
            <MessageSquareWarning className="h-4 w-4" />
            <span>Issues</span>
            {dash && dash.open_issues > 0 && (
              <span className="tabular-nums rounded-full bg-[#B91C1C] px-1.5 py-0.5 text-[10px] text-white">
                {dash.open_issues}
              </span>
            )}
          </button>
        </div>
      </div>

      {errorMsg && (
        <div role="alert" className="rounded-xl border border-[#B91C1C]/30 bg-red-50 px-4 py-3 text-sm text-[#B91C1C]">
          {errorMsg}
        </div>
      )}

      {/* ADMIN DASHBOARD TAB */}
      {adminTab === 'dashboard' && dash && (
        <div className="space-y-5">
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <button
              type="button"
              onClick={() => {
                setAdminTab('accounts');
                setUserFilter('pending');
              }}
              className="pressable rounded-xl border border-[#DCD7CD] bg-white p-4 text-left hover:border-[#0D7A5F]"
            >
              <span className="text-xs font-medium text-[#5A6B64]">Store Accounts</span>
              <p className="tabular-nums mt-1.5 text-2xl font-extrabold text-[#142620]">
                {dash.total_users}
              </p>
              <p className="tabular-nums mt-1 text-xs text-[#5A6B64]">
                <span className="font-semibold text-[#0D7A5F]">{dash.active_users} active</span> ·{' '}
                <span className="font-semibold text-[#C25E00]">{dash.pending_users} pending</span>
              </p>
            </button>

            <div className="rounded-xl border border-[#DCD7CD] bg-white p-4">
              <span className="text-xs font-medium text-[#5A6B64]">Platform GMV</span>
              <p className="tabular-nums mt-1.5 text-2xl font-extrabold text-[#0D7A5F]">
                {formatPeso(dash.total_gmv)}
              </p>
              <p className="tabular-nums mt-1 text-xs text-[#5A6B64]">
                {dash.total_sales_count} completed sales
              </p>
            </div>

            <div className="rounded-xl border border-[#DCD7CD] bg-white p-4">
              <span className="text-xs font-medium text-[#5A6B64]">Catalog &amp; Utang</span>
              <p className="tabular-nums mt-1.5 text-2xl font-extrabold text-[#142620]">
                {dash.total_products} items
              </p>
              <p className="tabular-nums mt-1 text-xs text-[#C25E00]">
                {formatPeso(dash.total_unpaid_utang)} unpaid utang
              </p>
            </div>

            <button
              type="button"
              onClick={() => {
                setAdminTab('issues');
                setIssueFilter('open');
              }}
              className="pressable rounded-xl border border-[#DCD7CD] bg-white p-4 text-left hover:border-[#B91C1C]"
            >
              <span className="text-xs font-medium text-[#5A6B64]">Client Issues</span>
              <p className="tabular-nums mt-1.5 text-2xl font-extrabold text-[#B91C1C]">
                {dash.open_issues + dash.in_progress_issues}
              </p>
              <p className="tabular-nums mt-1 text-xs text-[#5A6B64]">
                {dash.open_issues} open · {dash.resolved_issues} resolved
              </p>
            </button>
          </div>

          <div className="grid gap-4 lg:grid-cols-2">
            {/* Top Active Stores */}
            <section className="rounded-xl border border-[#DCD7CD] bg-white p-5">
              <h3 className="flex items-center gap-2 text-base font-bold text-[#142620]">
                <Store className="h-4 w-4 text-[#0D7A5F]" />
                Top Active Stores
              </h3>
              {dash.top_stores.length === 0 ? (
                <p className="mt-4 text-sm text-[#5A6B64]">No active stores yet.</p>
              ) : (
                <ul className="mt-3 divide-y divide-[#EEEAE2]">
                  {dash.top_stores.map((s) => (
                    <li key={s.id} className="flex items-center justify-between gap-2 py-2.5 first:pt-0 last:pb-0">
                      <div className="min-w-0">
                        <p className="truncate text-sm font-bold text-[#142620]">{s.store_name}</p>
                        <p className="truncate text-xs text-[#5A6B64]">
                          {s.email} · {s.product_count} items · {s.sale_count} sales
                        </p>
                      </div>
                      <span className="tabular-nums shrink-0 text-sm font-extrabold text-[#0D7A5F]">
                        {formatPeso(s.total_revenue)}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </section>

            {/* Recent Client Issues */}
            <section className="rounded-xl border border-[#DCD7CD] bg-white p-5">
              <div className="flex items-center justify-between">
                <h3 className="flex items-center gap-2 text-base font-bold text-[#142620]">
                  <MessageSquareWarning className="h-4 w-4 text-[#C25E00]" />
                  Recent Client Issues
                </h3>
                <button
                  type="button"
                  onClick={() => setAdminTab('issues')}
                  className="text-xs font-semibold text-[#0D7A5F] hover:underline"
                >
                  View all
                </button>
              </div>
              {dash.recent_issues.length === 0 ? (
                <p className="mt-4 text-sm text-[#5A6B64]">No issues reported by clients.</p>
              ) : (
                <ul className="mt-3 divide-y divide-[#EEEAE2]">
                  {dash.recent_issues.map((issue) => (
                    <li key={issue.id} className="flex items-center justify-between gap-2 py-2.5 first:pt-0 last:pb-0">
                      <div className="min-w-0">
                        <p className="truncate text-sm font-bold text-[#142620]">{issue.subject}</p>
                        <p className="truncate text-xs text-[#5A6B64]">
                          {issue.store_name} · {issue.category}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => openAddressIssue(issue)}
                        className="pressable shrink-0 rounded-lg border border-[#DCD7CD] px-2.5 py-1.5 text-xs font-semibold text-[#142620] hover:bg-[#F6F4EF]"
                      >
                        Address
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </div>
        </div>
      )}

      {/* ACCOUNTS TAB */}
      {adminTab === 'accounts' && (
        <div className="space-y-4">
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
                  onClick={() => setUserFilter(f)}
                  className={`pressable min-h-[40px] rounded-md px-3 text-xs font-semibold capitalize ${
                    userFilter === f
                      ? 'bg-[#142620] text-white'
                      : 'text-[#5A6B64] hover:text-[#142620]'
                  }`}
                >
                  {f}
                </button>
              ))}
            </div>
          </div>

          {loading ? (
            <div className="h-32 animate-pulse rounded-xl bg-[#EAE6DD]" />
          ) : filteredUsers.length === 0 ? (
            <div className="rounded-xl border border-[#DCD7CD] bg-white p-8 text-center text-sm text-[#5A6B64]">
              No store accounts match your filter.
            </div>
          ) : (
            <div className="space-y-2.5">
              {filteredUsers.map((u) => {
                const isActive = u.is_active === 1;
                const isAdmin = u.is_admin === 1;
                return (
                  <div key={u.id} className="rounded-xl border border-[#DCD7CD] bg-white p-4">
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
                          {!isAdmin && (
                            <span
                              className={`rounded-md px-2 py-0.5 text-[10px] font-bold uppercase ${
                                u.plan === 'lifetime'
                                  ? 'bg-[#ECFDF5] text-[#0D7A5F]'
                                  : u.plan === 'monthly'
                                    ? 'bg-blue-50 text-[#007DFE]'
                                    : u.plan === 'trial'
                                      ? 'bg-amber-50 text-[#C25E00]'
                                      : 'bg-stone-100 text-[#5A6B64]'
                              }`}
                            >
                              {u.plan === 'lifetime'
                                ? 'Lifetime ₱5k'
                                : u.plan === 'monthly'
                                  ? 'Monthly ₱99'
                                  : u.plan === 'trial'
                                    ? `Trial · ends ${u.trial_ends_at?.slice(0, 10) || ''}`
                                    : 'No Plan Yet'}
                            </span>
                          )}
                        </div>
                        <p className="mt-0.5 truncate text-xs font-medium text-[#5A6B64]">{u.email}</p>
                        <p className="tabular-nums mt-1 text-[11px] text-[#7C8B85]">
                          {u.product_count} products · {u.sale_count} sales · Joined {u.created_at.slice(0, 10)}
                        </p>
                        {(u.plan === 'monthly' || u.plan === 'lifetime') && (
                          <div className="mt-1.5 flex flex-wrap items-center gap-2 text-[11px]">
                            <span
                              className={`rounded-md px-2 py-0.5 font-bold ${
                                u.plan_verified
                                  ? 'bg-[#ECFDF5] text-[#0D7A5F]'
                                  : 'bg-amber-50 text-[#C25E00]'
                              }`}
                            >
                              {u.plan_verified ? 'Payment Verified' : 'Payment Unverified'}
                            </span>
                            {u.plan_payment_ref && (
                              <span className="font-mono text-[#5A6B64]">
                                Ref: {u.plan_payment_ref}
                              </span>
                            )}
                            {u.plan === 'monthly' && u.plan_expires_at && (
                              <span className="text-[#5A6B64]">
                                Renews {u.plan_expires_at.slice(0, 10)}
                              </span>
                            )}
                          </div>
                        )}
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
                        {!isAdmin &&
                          (u.plan === 'monthly' || u.plan === 'lifetime') &&
                          !u.plan_verified && (
                            <button
                              type="button"
                              onClick={async () => {
                                await api.admin.verifyPlan(u.id);
                                loadAll();
                              }}
                              className="pressable inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-[#007DFE] px-3.5 text-xs font-bold text-white hover:bg-blue-700"
                            >
                              <CheckCircle2 className="h-3.5 w-3.5" />
                              Verify Payment
                            </button>
                          )}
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
                            onClick={() => handleDeleteUser(u)}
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
        </div>
      )}

      {/* ISSUES TAB */}
      {adminTab === 'issues' && (
        <div className="space-y-4">
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
            <search className="relative flex-1">
              <label htmlFor="admin-issue-search" className="sr-only">
                Search issues
              </label>
              <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#5A6B64]" />
              <input
                id="admin-issue-search"
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search issue subject, store, or email..."
                className="min-h-[48px] w-full rounded-xl border border-[#DCD7CD] bg-white pl-10 pr-4 text-sm"
              />
            </search>

            <div className="grid grid-cols-4 rounded-lg border border-[#DCD7CD] bg-white p-0.5 sm:inline-flex">
              {(
                [
                  { id: 'all', label: 'All' },
                  { id: 'open', label: 'Open' },
                  { id: 'in_progress', label: 'In Progress' },
                  { id: 'resolved', label: 'Resolved' },
                ] as const
              ).map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setIssueFilter(f.id)}
                  className={`pressable min-h-[40px] rounded-md px-2.5 text-xs font-semibold ${
                    issueFilter === f.id
                      ? 'bg-[#142620] text-white'
                      : 'text-[#5A6B64] hover:text-[#142620]'
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>
          </div>

          {filteredIssues.length === 0 ? (
            <div className="rounded-xl border border-[#DCD7CD] bg-white p-8 text-center text-sm text-[#5A6B64]">
              No issue reports found.
            </div>
          ) : (
            <div className="space-y-2.5">
              {filteredIssues.map((issue) => (
                <div key={issue.id} className="rounded-xl border border-[#DCD7CD] bg-white p-4">
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span
                          className={`rounded-md px-2 py-0.5 text-[10px] font-bold uppercase ${
                            issue.status === 'resolved'
                              ? 'bg-emerald-100 text-[#0D7A5F]'
                              : issue.status === 'in_progress'
                                ? 'bg-blue-100 text-blue-800'
                                : 'bg-red-100 text-[#B91C1C]'
                          }`}
                        >
                          {issue.status.replace('_', ' ')}
                        </span>
                        <span className="rounded-md bg-[#F6F4EF] px-2 py-0.5 text-[10px] font-semibold text-[#5A6B64]">
                          {issue.category}
                        </span>
                        <span className="text-xs text-[#7C8B85]">{issue.created_at}</span>
                      </div>
                      <h3 className="mt-1.5 text-sm font-bold text-[#142620]">{issue.subject}</h3>
                      <p className="mt-0.5 text-xs font-medium text-[#5A6B64]">
                        {issue.store_name} ({issue.user_email})
                      </p>
                      <p className="mt-2 text-sm text-[#142620]">{issue.description}</p>
                      {issue.admin_note && (
                        <div className="mt-2.5 rounded-lg border border-[#0D7A5F]/20 bg-[#ECFDF5] px-3 py-2 text-xs">
                          <strong className="text-[#0D7A5F]">Admin note: </strong>
                          <span className="text-[#142620]">{issue.admin_note}</span>
                        </div>
                      )}
                    </div>

                    <button
                      type="button"
                      onClick={() => openAddressIssue(issue)}
                      className="pressable min-h-[42px] shrink-0 rounded-xl bg-[#142620] px-4 text-xs font-bold text-white hover:bg-black"
                    >
                      Address Issue
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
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

            <div className="space-y-3 rounded-xl border border-[#DCD7CD] bg-[#FAF8F4] p-4">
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

      {/* Address Issue Modal */}
      <Modal
        open={Boolean(issueTarget)}
        onClose={() => setIssueTarget(null)}
        title={issueTarget ? `Issue #${issueTarget.id}` : 'Address Issue'}
        maxWidthClass="max-w-md"
      >
        {issueTarget && (
          <form onSubmit={handleUpdateIssue} className="space-y-4">
            <div className="rounded-xl bg-[#FAF8F4] p-3.5 text-xs">
              <p className="font-bold text-[#142620]">{issueTarget.subject}</p>
              <p className="mt-0.5 text-[#5A6B64]">
                {issueTarget.store_name} ({issueTarget.user_email})
              </p>
              <p className="mt-2 text-[#142620]">{issueTarget.description}</p>
            </div>

            <div>
              <label htmlFor="issue-status" className="mb-1 block text-sm font-semibold text-[#142620]">
                Status
              </label>
              <select
                id="issue-status"
                value={issueStatus}
                onChange={(e) => setIssueStatus(e.target.value as 'open' | 'in_progress' | 'resolved')}
                className="min-h-[48px] w-full rounded-xl border border-[#DCD7CD] bg-white px-3.5 text-sm"
              >
                <option value="open">Open</option>
                <option value="in_progress">In Progress</option>
                <option value="resolved">Resolved</option>
              </select>
            </div>

            <div>
              <label htmlFor="issue-admin-note" className="mb-1 block text-sm font-semibold text-[#142620]">
                Response / Resolution Note (visible to store)
              </label>
              <textarea
                id="issue-admin-note"
                rows={3}
                value={issueAdminNote}
                onChange={(e) => setIssueAdminNote(e.target.value)}
                placeholder="Write a note or fix update for the store owner..."
                className="w-full rounded-xl border border-[#DCD7CD] p-3.5 text-sm"
              />
            </div>

            <button
              type="submit"
              disabled={savingIssue}
              className="pressable min-h-[48px] w-full rounded-xl bg-[#0D7A5F] text-sm font-bold text-white hover:bg-[#0A624C] disabled:opacity-50"
            >
              {savingIssue ? 'Saving...' : 'Update Issue'}
            </button>
          </form>
        )}
      </Modal>
    </div>
  );
}
