import { useCallback, useEffect, useMemo, useState } from 'react';
import { Calendar, Receipt, Ban, AlertTriangle, Download } from 'lucide-react';
import { api } from '../api';
import { MONTHS, formatPeso, type Sale } from '../types';
import { Modal } from './Modal';

interface SalesHistoryViewProps {
  refreshKey: number;
  onSalesChanged?: () => void;
}

export function SalesHistoryView({ refreshKey, onSalesChanged }: SalesHistoryViewProps) {
  const now = new Date();
  const currentYear = String(now.getFullYear());
  const currentMonth = String(now.getMonth() + 1).padStart(2, '0');

  const [sales, setSales] = useState<Sale[]>([]);
  const [filter, setFilter] = useState<'all' | 'cash' | 'gcash' | 'maya' | 'utang'>('all');
  const [year, setYear] = useState<string>(currentYear);
  const [month, setMonth] = useState<string>(currentMonth);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Cancel confirmation modal
  const [cancelTarget, setCancelTarget] = useState<Sale | null>(null);
  const [cancelReason, setCancelReason] = useState('Customer changed mind');
  const [cancelling, setCancelling] = useState(false);

  const loadSales = useCallback(() => {
    setLoading(true);
    api
      .getSales({ paymentType: filter, year, month, limit: 200 })
      .then((list) => {
        setSales(list);
        setErrorMsg(null);
      })
      .catch((e) => setErrorMsg(e.message))
      .finally(() => setLoading(false));
  }, [filter, year, month]);

  useEffect(() => {
    loadSales();
  }, [loadSales, refreshKey]);

  const summary = useMemo(() => {
    return sales.reduce(
      (acc, s) => {
        if (s.status === 'cancelled') return acc;
        acc.count += 1;
        acc.total += s.total_amount;
        acc.profit += s.total_amount - s.total_cost;
        return acc;
      },
      { count: 0, total: 0, profit: 0 }
    );
  }, [sales]);

  const yearOptions = useMemo(() => {
    const yrs = new Set<string>([currentYear, String(Number(currentYear) - 1)]);
    return Array.from(yrs).sort((a, b) => Number(b) - Number(a));
  }, [currentYear]);

  const handleConfirmCancel = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!cancelTarget) return;
    setCancelling(true);
    setErrorMsg(null);
    try {
      await api.cancelSale(cancelTarget.id, cancelReason.trim() || 'Cancelled by user');
      setCancelTarget(null);
      loadSales();
      onSalesChanged?.();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to cancel transaction');
    } finally {
      setCancelling(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 border-b border-[#E3DFD7] pb-4 lg:flex-row lg:items-center lg:justify-between">
        <div>
          <h2 className="flex items-center gap-2 text-xl font-extrabold text-[#142620]">
            <Receipt className="h-5 w-5 text-[#0D7A5F]" />
            Sales Log
          </h2>
          <p className="tabular-nums mt-0.5 text-sm text-[#5A6B64]">
            {summary.count} completed · Total{' '}
            <strong className="text-[#142620]">{formatPeso(summary.total)}</strong> · Profit{' '}
            <strong className="text-[#0D7A5F]">{formatPeso(summary.profit)}</strong>
          </p>
        </div>

        <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center">
          <div className="flex flex-wrap rounded-lg border border-[#DCD7CD] bg-white p-0.5 sm:inline-flex">
            {(['all', 'cash', 'gcash', 'maya', 'utang'] as const).map((f) => (
              <button
                key={f}
                type="button"
                onClick={() => setFilter(f)}
                className={`pressable min-h-[38px] rounded-md px-3 text-xs font-semibold capitalize ${
                  filter === f
                    ? 'bg-[#142620] text-white'
                    : 'text-[#5A6B64] hover:text-[#142620]'
                }`}
              >
                {f === 'gcash' ? 'GCash' : f}
              </button>
            ))}
          </div>

          <div className="grid grid-cols-2 items-center gap-2 sm:flex">
            <Calendar className="hidden h-4 w-4 text-[#5A6B64] sm:block" />
            <label htmlFor="sales-month" className="sr-only">
              Filter sales by month
            </label>
            <select
              id="sales-month"
              value={month}
              disabled={year === 'all'}
              onChange={(e) => setMonth(e.target.value)}
              className="min-h-[44px] w-full rounded-lg border border-[#DCD7CD] bg-white px-3 text-sm font-medium text-[#142620] disabled:opacity-50 sm:w-auto"
            >
              {MONTHS.map((m) => (
                <option key={m.value} value={m.value}>
                  {m.label}
                </option>
              ))}
            </select>

            <label htmlFor="sales-year" className="sr-only">
              Filter sales by year
            </label>
            <select
              id="sales-year"
              value={year}
              onChange={(e) => {
                const next = e.target.value;
                setYear(next);
                if (next === 'all') setMonth('all');
              }}
              className="min-h-[44px] w-full rounded-lg border border-[#DCD7CD] bg-white px-3 text-sm font-medium text-[#142620] sm:w-auto"
            >
              <option value="all">All years</option>
              {yearOptions.map((y) => (
                <option key={y} value={y}>
                  {y}
                </option>
              ))}
            </select>

            <button
              type="button"
              onClick={() => api.downloadCsv('sales')}
              className="pressable col-span-2 inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-lg border border-[#DCD7CD] bg-white px-3 text-xs font-bold text-[#142620] hover:bg-[#FAF8F4] sm:col-span-1"
            >
              <Download className="h-4 w-4 text-[#0D7A5F]" />
              Export CSV
            </button>
          </div>
        </div>
      </div>

      {errorMsg && (
        <div role="alert" className="rounded-xl border border-[#B91C1C]/30 bg-red-50 px-4 py-3 text-sm text-[#B91C1C]">
          {errorMsg}
        </div>
      )}

      {loading ? (
        <div className="h-32 animate-pulse rounded-xl bg-[#EAE6DD]" />
      ) : sales.length === 0 ? (
        <div className="rounded-xl border border-[#DCD7CD] bg-white p-8 text-center text-sm text-[#5A6B64]">
          No sales found for this period and payment filter.
        </div>
      ) : (
        <div className="space-y-2.5">
          {sales.map((sale) => {
            const isCancelled = sale.status === 'cancelled';
            const profit = sale.total_amount - sale.total_cost;
            return (
              <div
                key={sale.id}
                className={`rounded-xl border border-[#DCD7CD] bg-white p-4 ${
                  isCancelled ? 'opacity-65' : ''
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#EEEAE2] pb-2.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className={`text-sm font-bold text-[#142620] ${isCancelled ? 'line-through' : ''}`}>
                      Sale #{sale.id}
                    </span>
                    <span
                      className={`rounded-md px-2 py-0.5 text-[11px] font-bold uppercase ${
                        sale.payment_type === 'utang'
                          ? 'bg-amber-100 text-[#C25E00]'
                          : sale.payment_type === 'gcash'
                            ? 'bg-blue-100 text-[#007DFE]'
                            : sale.payment_type === 'maya'
                              ? 'bg-emerald-100 text-[#15803D]'
                              : 'bg-emerald-100 text-[#0D7A5F]'
                      }`}
                    >
                      {sale.payment_type}
                    </span>
                    {sale.payment_ref && (
                      <span className="rounded-md bg-[#FAF8F4] px-2 py-0.5 font-mono text-[11px] text-[#5A6B64]">
                        Ref: {sale.payment_ref}
                      </span>
                    )}
                    {isCancelled && (
                      <span className="rounded-md bg-red-100 px-2 py-0.5 text-[11px] font-bold uppercase text-[#B91C1C]">
                        Cancelled
                      </span>
                    )}
                    {sale.customer_name && (
                      <span className="text-xs font-medium text-[#5A6B64]">
                        {sale.customer_name}
                      </span>
                    )}
                  </div>
                  <span className="tabular-nums text-xs text-[#5A6B64]">{sale.created_at}</span>
                </div>

                {sale.items && sale.items.length > 0 && (
                  <ul className={`mt-2.5 space-y-1 text-xs text-[#5A6B64] ${isCancelled ? 'line-through' : ''}`}>
                    {sale.items.map((item, idx) => (
                      <li key={item.id ?? idx} className="flex justify-between">
                        <span>
                          {item.qty}× {item.product_name}
                        </span>
                        <span className="tabular-nums font-medium text-[#142620]">
                          {formatPeso(item.subtotal)}
                        </span>
                      </li>
                    ))}
                  </ul>
                )}

                {isCancelled && sale.cancel_reason && (
                  <p className="mt-2 rounded-lg bg-red-50 px-2.5 py-1.5 text-xs text-[#B91C1C]">
                    Cancelled: {sale.cancel_reason}
                  </p>
                )}

                <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-[#EEEAE2] pt-2.5 text-xs">
                  <div className="flex items-center gap-2">
                    {!isCancelled ? (
                      <>
                        <span className="tabular-nums font-semibold text-[#0D7A5F]">
                          Profit: {formatPeso(profit)}
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            setCancelTarget(sale);
                            setCancelReason('Customer changed mind');
                          }}
                          className="pressable inline-flex min-h-[34px] items-center gap-1 rounded-lg border border-[#DCD7CD] px-2.5 text-xs font-semibold text-[#B91C1C] hover:bg-red-50"
                        >
                          <Ban className="h-3.5 w-3.5" />
                          Cancel
                        </button>
                      </>
                    ) : (
                      <span className="text-[#5A6B64]">Stock restored</span>
                    )}
                  </div>
                  <div className="flex items-center gap-3">
                    {sale.payment_type === 'cash' && !isCancelled && (
                      <span className="tabular-nums text-[#5A6B64]">
                        Cash {formatPeso(sale.cash_received)} · Change {formatPeso(sale.change_amount)}
                      </span>
                    )}
                    <span
                      className={`tabular-nums text-base font-extrabold text-[#142620] ${
                        isCancelled ? 'line-through text-[#5A6B64]' : ''
                      }`}
                    >
                      {formatPeso(sale.total_amount)}
                    </span>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Cancel Transaction Confirmation Modal */}
      <Modal
        open={Boolean(cancelTarget)}
        onClose={() => setCancelTarget(null)}
        title={cancelTarget ? `Cancel Sale #${cancelTarget.id}?` : 'Cancel Transaction'}
        maxWidthClass="max-w-md"
      >
        {cancelTarget && (
          <form onSubmit={handleConfirmCancel} className="space-y-4">
            <div className="flex items-start gap-3 rounded-xl border border-amber-200 bg-amber-50 p-3.5 text-xs text-[#142620]">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[#C25E00]" />
              <div>
                <p className="font-bold">This will void Sale #{cancelTarget.id} ({formatPeso(cancelTarget.total_amount)})</p>
                <p className="mt-1 text-[#5A6B64]">
                  All item quantities will be returned to inventory
                  {cancelTarget.payment_type === 'utang'
                    ? ' and the linked utang balance will be removed.'
                    : '.'}
                </p>
              </div>
            </div>

            <div>
              <label htmlFor="cancel-reason" className="mb-1 block text-sm font-semibold text-[#142620]">
                Reason
              </label>
              <input
                id="cancel-reason"
                name="reason"
                type="text"
                value={cancelReason}
                onChange={(e) => setCancelReason(e.target.value)}
                placeholder="e.g. Wrong item scanned"
                className="min-h-[48px] w-full rounded-xl border border-[#DCD7CD] px-3.5 text-sm"
              />
              <div className="mt-2 flex flex-wrap gap-1.5">
                {['Customer changed mind', 'Wrong item scanned', 'Test entry'].map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => setCancelReason(preset)}
                    className="pressable rounded-lg border border-[#DCD7CD] bg-[#FAF8F4] px-2.5 py-1 text-xs font-medium text-[#5A6B64] hover:text-[#142620]"
                  >
                    {preset}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2 pt-1">
              <button
                type="button"
                onClick={() => setCancelTarget(null)}
                className="pressable min-h-[48px] rounded-xl border border-[#DCD7CD] bg-white text-sm font-bold text-[#142620]"
              >
                Keep Sale
              </button>
              <button
                type="submit"
                disabled={cancelling}
                className="pressable min-h-[48px] rounded-xl bg-[#B91C1C] text-sm font-bold text-white hover:bg-red-800 disabled:opacity-50"
              >
                {cancelling ? 'Cancelling...' : 'Cancel Sale'}
              </button>
            </div>
          </form>
        )}
      </Modal>
    </div>
  );
}
