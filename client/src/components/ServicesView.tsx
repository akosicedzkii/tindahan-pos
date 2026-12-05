import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Smartphone,
  Wallet,
  Plus,
  Trash2,
  Download,
  ArrowDownLeft,
  ArrowUpRight,
  Zap,
} from 'lucide-react';
import { api } from '../api';
import {
  formatPeso,
  MONTHS,
  type Expense,
  type ServiceTransaction,
} from '../types';

interface ServicesViewProps {
  refreshKey: number;
  onDataChanged: () => void;
}

const EXPENSE_CATEGORIES = [
  'Restock',
  'Electricity',
  'Water',
  'Rent',
  'Internet/Load',
  'Supplies',
  'Transport',
  'Misc',
] as const;

const SERVICE_LABELS: Record<ServiceTransaction['service_type'], string> = {
  eload: 'E-Load',
  gcash_in: 'GCash Cash-In',
  gcash_out: 'GCash Cash-Out',
};

export function ServicesView({ refreshKey, onDataChanged }: ServicesViewProps) {
  const now = new Date();
  const [subTab, setSubTab] = useState<'services' | 'expenses'>('services');
  const [year, setYear] = useState<string>(String(now.getFullYear()));
  const [month, setMonth] = useState<string>(String(now.getMonth() + 1).padStart(2, '0'));
  const [serviceFilter, setServiceFilter] = useState<'all' | 'eload' | 'gcash_in' | 'gcash_out'>('all');

  const [services, setServices] = useState<ServiceTransaction[]>([]);
  const [expenses, setExpenses] = useState<Expense[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  // Service form state
  const [serviceType, setServiceType] = useState<'eload' | 'gcash_in' | 'gcash_out'>('eload');
  const [providerOrCustomer, setProviderOrCustomer] = useState('');
  const [serviceAmount, setServiceAmount] = useState('');
  const [serviceFee, setServiceFee] = useState('');
  const [referenceNo, setReferenceNo] = useState('');

  // Expense form state
  const [expenseCategory, setExpenseCategory] = useState<string>('Restock');
  const [expenseDesc, setExpenseDesc] = useState('');
  const [expenseAmount, setExpenseAmount] = useState('');

  const availableYears = useMemo(() => {
    const current = new Date().getFullYear();
    return [String(current), String(current - 1), 'all'];
  }, []);

  const loadData = useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const [svcData, expData] = await Promise.all([
        api.services.list({
          year: year === 'all' ? undefined : year,
          month: month === 'all' ? undefined : month,
          type: serviceFilter === 'all' ? undefined : serviceFilter,
        }),
        api.expenses.list({
          year: year === 'all' ? undefined : year,
          month: month === 'all' ? undefined : month,
        }),
      ]);
      setServices(svcData);
      setExpenses(expData);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to load records');
    } finally {
      setLoading(false);
    }
  }, [year, month, serviceFilter]);

  useEffect(() => {
    loadData();
  }, [loadData, refreshKey]);

  const totalFees = useMemo(
    () => services.reduce((sum, s) => sum + Number(s.fee || 0), 0),
    [services]
  );
  const totalServiceVolume = useMemo(
    () => services.reduce((sum, s) => sum + Number(s.amount || 0), 0),
    [services]
  );
  const totalExpenses = useMemo(
    () => expenses.reduce((sum, e) => sum + Number(e.amount || 0), 0),
    [expenses]
  );

  const handleAddService = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!providerOrCustomer.trim()) return;
    setSubmitting(true);
    setErrorMsg(null);
    try {
      await api.services.create({
        service_type: serviceType,
        provider_or_customer: providerOrCustomer.trim(),
        amount: Number(serviceAmount) || 0,
        fee: Number(serviceFee) || 0,
        reference_no: referenceNo.trim() || undefined,
      });
      setProviderOrCustomer('');
      setServiceAmount('');
      setServiceFee('');
      setReferenceNo('');
      await loadData();
      onDataChanged();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to save transaction');
    } finally {
      setSubmitting(false);
    }
  };

  const handleDeleteService = async (id: number) => {
    try {
      await api.services.delete(id);
      await loadData();
      onDataChanged();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to delete transaction');
    }
  };

  const handleAddExpense = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!expenseDesc.trim()) return;
    setSubmitting(true);
    setErrorMsg(null);
    try {
      await api.expenses.create({
        category: expenseCategory,
        description: expenseDesc.trim(),
        amount: Number(expenseAmount) || 0,
      });
      setExpenseDesc('');
      setExpenseAmount('');
      await loadData();
      onDataChanged();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to save expense');
    } finally {
      setSubmitting(false);
    }
  };

  const handleDeleteExpense = async (id: number) => {
    try {
      await api.expenses.delete(id);
      await loadData();
      onDataChanged();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to delete expense');
    }
  };

  return (
    <div className="space-y-5">
      {/* Header & Period Filters */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <h2 className="text-xl font-extrabold tracking-tight text-[#142620]">
            Services &amp; Expenses
          </h2>
          <p className="text-xs text-[#5A6B64]">
            Track E-Load, GCash Cash-In/Out fees, and store expenses (gastos).
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            aria-label="Filter year"
            value={year}
            onChange={(e) => setYear(e.target.value)}
            className="min-h-[40px] rounded-xl border border-[#DCD7CD] bg-white px-3 text-xs font-semibold text-[#142620]"
          >
            {availableYears.map((y) => (
              <option key={y} value={y}>
                {y === 'all' ? 'All years' : y}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter month"
            value={month}
            onChange={(e) => setMonth(e.target.value)}
            disabled={year === 'all'}
            className="min-h-[40px] rounded-xl border border-[#DCD7CD] bg-white px-3 text-xs font-semibold text-[#142620] disabled:opacity-50"
          >
            {MONTHS.map((m) => (
              <option key={m.value} value={m.value}>
                {m.label}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Summary KPI Strip */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <div className="rounded-2xl border border-[#DCD7CD] bg-white p-4">
          <p className="text-xs font-semibold uppercase tracking-wider text-[#5A6B64]">
            Service Fees Earned
          </p>
          <p className="tabular-nums mt-1 text-2xl font-extrabold text-[#0D7A5F]">
            {formatPeso(totalFees)}
          </p>
          <p className="tabular-nums mt-0.5 text-xs text-[#5A6B64]">
            {services.length} txns · Vol {formatPeso(totalServiceVolume)}
          </p>
        </div>

        <div className="rounded-2xl border border-[#DCD7CD] bg-white p-4">
          <p className="text-xs font-semibold uppercase tracking-wider text-[#5A6B64]">
            Store Expenses (Gastos)
          </p>
          <p className="tabular-nums mt-1 text-2xl font-extrabold text-[#B91C1C]">
            {formatPeso(totalExpenses)}
          </p>
          <p className="tabular-nums mt-0.5 text-xs text-[#5A6B64]">
            {expenses.length} recorded {expenses.length === 1 ? 'entry' : 'entries'}
          </p>
        </div>

        <div className="rounded-2xl border border-[#DCD7CD] bg-[#FAF8F4] p-4">
          <p className="text-xs font-semibold uppercase tracking-wider text-[#5A6B64]">
            Net Services vs Gastos
          </p>
          <p
            className={`tabular-nums mt-1 text-2xl font-extrabold ${
              totalFees - totalExpenses >= 0 ? 'text-[#0D7A5F]' : 'text-[#C25E00]'
            }`}
          >
            {formatPeso(totalFees - totalExpenses)}
          </p>
          <p className="mt-0.5 text-xs text-[#5A6B64]">
            Reflected in Dashboard Net Profit
          </p>
        </div>
      </div>

      {errorMsg && (
        <div
          role="alert"
          className="rounded-xl border border-[#B91C1C]/30 bg-red-50 px-4 py-3 text-sm text-[#B91C1C]"
        >
          {errorMsg}
        </div>
      )}

      {/* Sub-tabs */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="inline-flex rounded-xl border border-[#DCD7CD] bg-white p-1">
          <button
            type="button"
            onClick={() => setSubTab('services')}
            className={`pressable inline-flex min-h-[40px] items-center gap-2 rounded-lg px-4 text-sm font-bold ${
              subTab === 'services'
                ? 'bg-[#0D7A5F] text-white'
                : 'text-[#5A6B64] hover:text-[#142620]'
            }`}
          >
            <Smartphone className="h-4 w-4" />
            E-Load &amp; GCash
          </button>
          <button
            type="button"
            onClick={() => setSubTab('expenses')}
            className={`pressable inline-flex min-h-[40px] items-center gap-2 rounded-lg px-4 text-sm font-bold ${
              subTab === 'expenses'
                ? 'bg-[#142620] text-white'
                : 'text-[#5A6B64] hover:text-[#142620]'
            }`}
          >
            <Wallet className="h-4 w-4" />
            Expenses (Gastos)
          </button>
        </div>

        <button
          type="button"
          onClick={() => api.downloadCsv(subTab === 'services' ? 'services' : 'expenses')}
          className="pressable inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-[#DCD7CD] bg-white px-3.5 text-xs font-bold text-[#142620] hover:bg-[#FAF8F4]"
        >
          <Download className="h-4 w-4 text-[#0D7A5F]" />
          Export CSV
        </button>
      </div>

      {subTab === 'services' ? (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
          {/* Add Service Form */}
          <form
            onSubmit={handleAddService}
            className="space-y-3 rounded-2xl border border-[#DCD7CD] bg-white p-4 lg:col-span-5"
          >
            <h3 className="text-base font-bold text-[#142620]">Record E-Load / GCash</h3>

            <div className="grid grid-cols-3 gap-1.5">
              {(['eload', 'gcash_in', 'gcash_out'] as const).map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => setServiceType(t)}
                  className={`pressable min-h-[42px] rounded-xl border px-2 text-xs font-bold ${
                    serviceType === t
                      ? 'border-[#0D7A5F] bg-[#ECFDF5] text-[#0D7A5F]'
                      : 'border-[#DCD7CD] bg-[#FAF8F4] text-[#5A6B64]'
                  }`}
                >
                  {t === 'eload' ? 'E-Load' : t === 'gcash_in' ? 'Cash-In' : 'Cash-Out'}
                </button>
              ))}
            </div>

            <div>
              <label htmlFor="svc-provider" className="mb-1 block text-xs font-semibold text-[#142620]">
                {serviceType === 'eload' ? 'Network / Mobile No.' : 'Customer Name / No.'}
              </label>
              <input
                id="svc-provider"
                type="text"
                required
                value={providerOrCustomer}
                onChange={(e) => setProviderOrCustomer(e.target.value)}
                placeholder={serviceType === 'eload' ? 'e.g. Globe 0917...' : 'e.g. Maria / 0918...'}
                className="min-h-[44px] w-full rounded-xl border border-[#DCD7CD] px-3 text-sm focus:border-[#0D7A5F] focus:outline-none"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="svc-amount" className="mb-1 block text-xs font-semibold text-[#142620]">
                  Amount (₱)
                </label>
                <input
                  id="svc-amount"
                  type="number"
                  step="0.01"
                  min="1"
                  required
                  inputMode="decimal"
                  value={serviceAmount}
                  onChange={(e) => setServiceAmount(e.target.value)}
                  placeholder="100"
                  className="tabular-nums min-h-[44px] w-full rounded-xl border border-[#DCD7CD] px-3 text-sm font-semibold focus:border-[#0D7A5F] focus:outline-none"
                />
              </div>

              <div>
                <label htmlFor="svc-fee" className="mb-1 block text-xs font-semibold text-[#142620]">
                  Fee / Tubo (₱)
                </label>
                <input
                  id="svc-fee"
                  type="number"
                  step="0.01"
                  min="0"
                  required
                  inputMode="decimal"
                  value={serviceFee}
                  onChange={(e) => setServiceFee(e.target.value)}
                  placeholder="5"
                  className="tabular-nums min-h-[44px] w-full rounded-xl border border-[#DCD7CD] px-3 text-sm font-semibold focus:border-[#0D7A5F] focus:outline-none"
                />
              </div>
            </div>

            <div>
              <label htmlFor="svc-ref" className="mb-1 block text-xs font-semibold text-[#142620]">
                Reference no. (optional)
              </label>
              <input
                id="svc-ref"
                type="text"
                value={referenceNo}
                onChange={(e) => setReferenceNo(e.target.value)}
                placeholder="Ref #"
                className="min-h-[44px] w-full rounded-xl border border-[#DCD7CD] px-3 text-sm focus:border-[#0D7A5F] focus:outline-none"
              />
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="pressable inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-[#0D7A5F] px-4 text-sm font-bold text-white hover:bg-[#0A624C] disabled:opacity-50"
            >
              <Plus className="h-4 w-4" />
              {submitting ? 'Saving...' : 'Save Transaction'}
            </button>
          </form>

          {/* Service History List */}
          <div className="space-y-3 rounded-2xl border border-[#DCD7CD] bg-white p-4 lg:col-span-7">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-base font-bold text-[#142620]">Service History</h3>
              <div className="flex flex-wrap gap-1.5">
                {(['all', 'eload', 'gcash_in', 'gcash_out'] as const).map((f) => (
                  <button
                    key={f}
                    type="button"
                    onClick={() => setServiceFilter(f)}
                    className={`pressable rounded-lg px-2.5 py-1 text-xs font-semibold ${
                      serviceFilter === f
                        ? 'bg-[#142620] text-white'
                        : 'bg-[#FAF8F4] text-[#5A6B64] hover:text-[#142620]'
                    }`}
                  >
                    {f === 'all' ? 'All' : SERVICE_LABELS[f]}
                  </button>
                ))}
              </div>
            </div>

            {loading ? (
              <p className="py-8 text-center text-sm text-[#5A6B64]">Loading...</p>
            ) : services.length === 0 ? (
              <p className="py-8 text-center text-sm text-[#5A6B64]">
                No E-Load or GCash transactions recorded for this period.
              </p>
            ) : (
              <ul className="divide-y divide-[#EEEAE2]">
                {services.map((svc) => (
                  <li key={svc.id} className="flex items-center justify-between gap-3 py-3">
                    <div className="flex min-w-0 items-center gap-3">
                      <span
                        className={`inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${
                          svc.service_type === 'eload'
                            ? 'bg-amber-50 text-[#C25E00]'
                            : svc.service_type === 'gcash_in'
                            ? 'bg-blue-50 text-[#007DFE]'
                            : 'bg-emerald-50 text-[#0D7A5F]'
                        }`}
                      >
                        {svc.service_type === 'eload' ? (
                          <Zap className="h-4 w-4" />
                        ) : svc.service_type === 'gcash_in' ? (
                          <ArrowDownLeft className="h-4 w-4" />
                        ) : (
                          <ArrowUpRight className="h-4 w-4" />
                        )}
                      </span>
                      <div className="min-w-0">
                        <p className="truncate text-sm font-bold text-[#142620]">
                          {SERVICE_LABELS[svc.service_type]} · {svc.provider_or_customer}
                        </p>
                        <p className="text-xs text-[#5A6B64]">
                          {new Date(svc.created_at).toLocaleString()}
                          {svc.reference_no ? ` · Ref: ${svc.reference_no}` : ''}
                        </p>
                      </div>
                    </div>

                    <div className="flex shrink-0 items-center gap-3">
                      <div className="text-right">
                        <p className="tabular-nums text-sm font-extrabold text-[#142620]">
                          {formatPeso(svc.amount)}
                        </p>
                        <p className="tabular-nums text-xs font-semibold text-[#0D7A5F]">
                          +{formatPeso(svc.fee)} fee
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleDeleteService(svc.id)}
                        aria-label="Delete service transaction"
                        className="pressable inline-flex h-9 w-9 items-center justify-center rounded-lg text-[#7C8B85] hover:bg-red-50 hover:text-[#B91C1C]"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
          {/* Add Expense Form */}
          <form
            onSubmit={handleAddExpense}
            className="space-y-3 rounded-2xl border border-[#DCD7CD] bg-white p-4 lg:col-span-5"
          >
            <h3 className="text-base font-bold text-[#142620]">Record Store Expense</h3>

            <div>
              <label htmlFor="exp-category" className="mb-1 block text-xs font-semibold text-[#142620]">
                Category
              </label>
              <select
                id="exp-category"
                value={expenseCategory}
                onChange={(e) => setExpenseCategory(e.target.value)}
                className="min-h-[44px] w-full rounded-xl border border-[#DCD7CD] bg-white px-3 text-sm font-semibold focus:border-[#0D7A5F] focus:outline-none"
              >
                {EXPENSE_CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="exp-desc" className="mb-1 block text-xs font-semibold text-[#142620]">
                Description
              </label>
              <input
                id="exp-desc"
                type="text"
                required
                value={expenseDesc}
                onChange={(e) => setExpenseDesc(e.target.value)}
                placeholder="e.g. Ice, plastic bags, Meralco bill"
                className="min-h-[44px] w-full rounded-xl border border-[#DCD7CD] px-3 text-sm focus:border-[#0D7A5F] focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="exp-amount" className="mb-1 block text-xs font-semibold text-[#142620]">
                Amount (₱)
              </label>
              <input
                id="exp-amount"
                type="number"
                step="0.01"
                min="0.01"
                required
                inputMode="decimal"
                value={expenseAmount}
                onChange={(e) => setExpenseAmount(e.target.value)}
                placeholder="150"
                className="tabular-nums min-h-[44px] w-full rounded-xl border border-[#DCD7CD] px-3 text-sm font-semibold focus:border-[#0D7A5F] focus:outline-none"
              />
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="pressable inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-[#142620] px-4 text-sm font-bold text-white hover:bg-[#223B32] disabled:opacity-50"
            >
              <Plus className="h-4 w-4" />
              {submitting ? 'Saving...' : 'Save Expense'}
            </button>
          </form>

          {/* Expenses List */}
          <div className="space-y-3 rounded-2xl border border-[#DCD7CD] bg-white p-4 lg:col-span-7">
            <h3 className="text-base font-bold text-[#142620]">Expenses History</h3>

            {loading ? (
              <p className="py-8 text-center text-sm text-[#5A6B64]">Loading...</p>
            ) : expenses.length === 0 ? (
              <p className="py-8 text-center text-sm text-[#5A6B64]">
                No store expenses recorded for this period.
              </p>
            ) : (
              <ul className="divide-y divide-[#EEEAE2]">
                {expenses.map((exp) => (
                  <li key={exp.id} className="flex items-center justify-between gap-3 py-3">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="rounded-md bg-[#FAF8F4] px-2 py-0.5 text-[11px] font-bold text-[#5A6B64]">
                          {exp.category}
                        </span>
                        <p className="truncate text-sm font-bold text-[#142620]">
                          {exp.description}
                        </p>
                      </div>
                      <p className="mt-0.5 text-xs text-[#5A6B64]">
                        {new Date(exp.created_at).toLocaleString()}
                      </p>
                    </div>

                    <div className="flex shrink-0 items-center gap-3">
                      <span className="tabular-nums text-sm font-extrabold text-[#B91C1C]">
                        -{formatPeso(exp.amount)}
                      </span>
                      <button
                        type="button"
                        onClick={() => handleDeleteExpense(exp.id)}
                        aria-label="Delete expense"
                        className="pressable inline-flex h-9 w-9 items-center justify-center rounded-lg text-[#7C8B85] hover:bg-red-50 hover:text-[#B91C1C]"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
