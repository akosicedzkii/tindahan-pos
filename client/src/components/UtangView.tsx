import { useCallback, useEffect, useMemo, useState } from 'react';
import { BookOpen, Plus, Search, Banknote, Trash2, Share2, CalendarClock } from 'lucide-react';
import { api } from '../api';
import { formatPeso, type UtangRecord } from '../types';
import { Modal } from './Modal';

interface UtangViewProps {
  onUtangChanged: () => void;
  refreshKey: number;
}

export function UtangView({ onUtangChanged, refreshKey }: UtangViewProps) {
  const [records, setRecords] = useState<UtangRecord[]>([]);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'unpaid' | 'partial' | 'paid'>('all');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [copiedReminderId, setCopiedReminderId] = useState<number | null>(null);

  // Payment modal
  const [payTarget, setPayTarget] = useState<UtangRecord | null>(null);
  const [payAmount, setPayAmount] = useState('');
  const [submitting, setSubmitting] = useState(false);

  // Manual Utang modal
  const [addOpen, setAddOpen] = useState(false);
  const [newCustomer, setNewCustomer] = useState('');
  const [newPhone, setNewPhone] = useState('');
  const [newAmount, setNewAmount] = useState('');
  const [newNotes, setNewNotes] = useState('');
  const [newDueDate, setNewDueDate] = useState('');

  const loadUtang = useCallback(() => {
    api.getUtang().then(setRecords).catch((e) => setErrorMsg(e.message));
  }, []);

  useEffect(() => {
    loadUtang();
  }, [loadUtang, refreshKey]);

  const filtered = useMemo(() => {
    return records.filter((r) => {
      const matchStatus = statusFilter === 'all' || r.status === statusFilter;
      const q = search.trim().toLowerCase();
      const matchSearch =
        !q ||
        r.customer_name.toLowerCase().includes(q) ||
        (r.notes && r.notes.toLowerCase().includes(q));
      return matchStatus && matchSearch;
    });
  }, [records, statusFilter, search]);

  const totalOutstanding = useMemo(
    () => records.reduce((sum, r) => sum + (r.status !== 'paid' ? r.balance : 0), 0),
    [records]
  );

  const handlePaySubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!payTarget) return;
    setSubmitting(true);
    setErrorMsg(null);
    try {
      await api.payUtang(payTarget.id, Number(payAmount));
      setPayTarget(null);
      loadUtang();
      onUtangChanged();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Payment failed');
    } finally {
      setSubmitting(false);
    }
  };

  const handleAddManual = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setErrorMsg(null);
    try {
      await api.createUtang({
        customer_name: newCustomer,
        phone: newPhone,
        total_owed: Number(newAmount),
        notes: newNotes,
        due_date: newDueDate || undefined,
      });
      setAddOpen(false);
      setNewCustomer('');
      setNewPhone('');
      setNewAmount('');
      setNewNotes('');
      setNewDueDate('');
      loadUtang();
      onUtangChanged();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to create utang');
    } finally {
      setSubmitting(false);
    }
  };

  const handleSendReminder = async (r: UtangRecord) => {
    const duePart = r.due_date ? ` (due ${r.due_date})` : '';
    const text = `Hi ${r.customer_name}, gentle reminder lang po for your remaining utang balance of ${formatPeso(r.balance)}${duePart}. Salamat po!`;
    try {
      if (navigator.share) {
        await navigator.share({ title: 'Utang Reminder', text });
        return;
      }
    } catch {
      // fall through to clipboard if share cancelled/unsupported
    }
    try {
      await navigator.clipboard.writeText(text);
      setCopiedReminderId(r.id);
      setTimeout(() => setCopiedReminderId((id) => (id === r.id ? null : id)), 2500);
    } catch {
      // ignore clipboard errors
    }
  };

  const handleDelete = async (r: UtangRecord) => {
    if (!confirm(`Delete utang record for ${r.customer_name}?`)) return;
    try {
      await api.deleteUtang(r.id);
      loadUtang();
      onUtangChanged();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Delete failed');
    }
  };

  return (
    <div className="space-y-4">
      {/* Summary Header */}
      <div className="flex flex-col gap-3 rounded-2xl border border-amber-200 bg-amber-50 p-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-amber-600 text-white">
            <BookOpen className="h-5 w-5" />
          </div>
          <div>
            <p className="text-xs font-semibold uppercase tracking-wide text-amber-800">
              Total Unpaid Utang (Listahan)
            </p>
            <p className="text-2xl font-extrabold text-amber-950">{formatPeso(totalOutstanding)}</p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => setAddOpen(true)}
          className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-xl bg-amber-700 px-4 text-sm font-bold text-white hover:bg-amber-800"
        >
          <Plus className="h-4 w-4" />
          Add Manual Utang
        </button>
      </div>

      {errorMsg && (
        <div role="alert" className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
          {errorMsg}
        </div>
      )}

      {/* Search & Status Filter */}
      <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center">
        <search className="relative flex-1">
          <label htmlFor="utang-search" className="sr-only">
            Search customer or items
          </label>
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-stone-400" />
          <input
            id="utang-search"
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search customer name or notes..."
            className="min-h-[48px] w-full rounded-xl border border-stone-300 bg-white pl-10 pr-4 text-sm"
          />
        </search>

        <div className="flex gap-1.5 overflow-x-auto">
          {(['all', 'unpaid', 'partial', 'paid'] as const).map((st) => (
            <button
              key={st}
              type="button"
              onClick={() => setStatusFilter(st)}
              className={`min-h-[40px] rounded-full px-3.5 text-xs font-semibold capitalize ${
                statusFilter === st
                  ? 'bg-stone-900 text-white'
                  : 'border border-stone-200 bg-white text-stone-700'
              }`}
            >
              {st}
            </button>
          ))}
        </div>
      </div>

      {/* Utang List */}
      {filtered.length === 0 ? (
        <div className="rounded-2xl border border-stone-200 bg-white p-8 text-center text-sm text-stone-500">
          No utang records found.
        </div>
      ) : (
        <div className="space-y-3">
          {filtered.map((r) => {
            const todayIso = new Date(Date.now() + 8 * 3600_000).toISOString().slice(0, 10);
            const isOverdue = Boolean(r.status !== 'paid' && r.due_date && r.due_date < todayIso);
            return (
              <div key={r.id} className="rounded-2xl border border-stone-200 bg-white p-4 shadow-xs">
                <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="text-base font-bold text-stone-900">{r.customer_name}</h3>
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-xs font-bold uppercase ${
                          r.status === 'paid'
                            ? 'bg-emerald-100 text-emerald-800'
                            : r.status === 'partial'
                              ? 'bg-amber-100 text-amber-800'
                              : 'bg-red-100 text-red-800'
                        }`}
                      >
                        {r.status}
                      </span>
                      {isOverdue && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-red-600 px-2.5 py-0.5 text-[11px] font-bold uppercase text-white">
                          <CalendarClock className="h-3 w-3" />
                          Overdue
                        </span>
                      )}
                    </div>
                    {r.notes && <p className="mt-1 text-sm text-stone-600">{r.notes}</p>}
                    <p className="mt-1 text-xs text-stone-400">
                      Recorded: {r.created_at}
                      {r.due_date ? ` · Due: ${r.due_date}` : ''}
                      {r.phone ? ` · ${r.phone}` : ''}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-3">
                    <div className="text-left sm:text-right">
                      <p className="text-xs text-stone-500">
                        Owed: {formatPeso(r.total_owed)} · Paid: {formatPeso(r.paid_amount)}
                      </p>
                      <p className="text-lg font-extrabold text-stone-900">
                        Balance: {formatPeso(r.balance)}
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5">
                      {r.status !== 'paid' && (
                        <>
                          <button
                            type="button"
                            onClick={() => handleSendReminder(r)}
                            className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl border border-stone-300 bg-white px-3 text-xs font-semibold text-stone-700 hover:bg-stone-50"
                          >
                            <Share2 className="h-3.5 w-3.5 text-teal-700" />
                            {copiedReminderId === r.id ? 'Copied!' : 'Remind'}
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setPayTarget(r);
                              setPayAmount(String(r.balance));
                            }}
                            className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl bg-teal-700 px-3.5 text-xs font-bold text-white hover:bg-teal-800"
                          >
                            <Banknote className="h-4 w-4" />
                            Bayad
                          </button>
                        </>
                      )}
                      <button
                        type="button"
                        onClick={() => handleDelete(r)}
                        aria-label={`Delete ${r.customer_name}`}
                        className="inline-flex h-[42px] w-[42px] items-center justify-center rounded-xl border border-stone-200 text-stone-400 hover:bg-red-50 hover:text-red-600"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                </div>

                {r.payments.length > 0 && (
                  <div className="mt-3 border-t border-stone-100 pt-2.5 text-xs text-stone-500">
                    Payments:{' '}
                    {r.payments
                      .map((p) => `${formatPeso(p.amount)} (${p.created_at.slice(0, 10)})`)
                      .join(' · ')}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Record Payment Modal */}
      <Modal
        open={Boolean(payTarget)}
        onClose={() => setPayTarget(null)}
        title={payTarget ? `Record Bayad — ${payTarget.customer_name}` : 'Record Payment'}
        maxWidthClass="max-w-md"
      >
        {payTarget && (
          <form onSubmit={handlePaySubmit} className="space-y-4">
            <div className="rounded-xl bg-stone-100 p-3 text-center">
              <p className="text-xs font-semibold text-stone-500">Remaining Balance</p>
              <p className="text-2xl font-extrabold text-stone-900">
                {formatPeso(payTarget.balance)}
              </p>
            </div>

            <div>
              <label htmlFor="bayad-amount" className="mb-1 block text-sm font-semibold text-stone-700">
                Payment Amount (₱)
              </label>
              <input
                id="bayad-amount"
                name="amount"
                type="number"
                step="0.01"
                min="0.01"
                max={payTarget.balance}
                required
                inputMode="decimal"
                value={payAmount}
                onChange={(e) => setPayAmount(e.target.value)}
                className="min-h-[48px] w-full rounded-xl border border-stone-300 px-3.5 text-lg font-bold"
              />
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="min-h-[48px] w-full rounded-xl bg-teal-700 px-4 text-sm font-bold text-white hover:bg-teal-800"
            >
              {submitting ? 'Saving...' : 'Confirm Payment'}
            </button>
          </form>
        )}
      </Modal>

      {/* Add Manual Utang Modal */}
      <Modal
        open={addOpen}
        onClose={() => setAddOpen(false)}
        title="Add Manual Utang"
        maxWidthClass="max-w-md"
      >
        <form onSubmit={handleAddManual} className="space-y-4">
          <div>
            <label htmlFor="manual-cust" className="mb-1 block text-sm font-semibold text-stone-700">
              Customer Name <span className="text-red-600">*</span>
            </label>
            <input
              id="manual-cust"
              name="customer_name"
              type="text"
              required
              value={newCustomer}
              onChange={(e) => setNewCustomer(e.target.value)}
              placeholder="e.g. Kuya Ben"
              className="min-h-[48px] w-full rounded-xl border border-stone-300 px-3.5 text-sm"
            />
          </div>
          <div>
            <label htmlFor="manual-amt" className="mb-1 block text-sm font-semibold text-stone-700">
              Amount Owed (₱) <span className="text-red-600">*</span>
            </label>
            <input
              id="manual-amt"
              name="total_owed"
              type="number"
              step="0.01"
              min="0.01"
              required
              inputMode="decimal"
              value={newAmount}
              onChange={(e) => setNewAmount(e.target.value)}
              className="min-h-[48px] w-full rounded-xl border border-stone-300 px-3.5 text-sm"
            />
          </div>
          <div>
            <label htmlFor="manual-phone" className="mb-1 block text-sm font-semibold text-stone-700">
              Phone (Optional)
            </label>
            <input
              id="manual-phone"
              name="phone"
              type="tel"
              value={newPhone}
              onChange={(e) => setNewPhone(e.target.value)}
              className="min-h-[48px] w-full rounded-xl border border-stone-300 px-3.5 text-sm"
            />
          </div>
          <div>
            <label htmlFor="manual-notes" className="mb-1 block text-sm font-semibold text-stone-700">
              Items / Notes
            </label>
            <input
              id="manual-notes"
              name="notes"
              type="text"
              value={newNotes}
              onChange={(e) => setNewNotes(e.target.value)}
              placeholder="e.g. 2x Coke Mismo, 1x Load"
              className="min-h-[48px] w-full rounded-xl border border-stone-300 px-3.5 text-sm"
            />
          </div>
          <div>
            <label htmlFor="manual-due" className="mb-1 block text-sm font-semibold text-stone-700">
              Due Date (Optional)
            </label>
            <input
              id="manual-due"
              name="due_date"
              type="date"
              value={newDueDate}
              onChange={(e) => setNewDueDate(e.target.value)}
              className="min-h-[48px] w-full rounded-xl border border-stone-300 px-3.5 text-sm"
            />
          </div>
          <button
            type="submit"
            disabled={submitting}
            className="min-h-[48px] w-full rounded-xl bg-amber-700 px-4 text-sm font-bold text-white hover:bg-amber-800"
          >
            {submitting ? 'Saving...' : 'Save Utang'}
          </button>
        </form>
      </Modal>
    </div>
  );
}
