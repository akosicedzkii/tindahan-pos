import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowUpRight,
  Calendar,
  CalendarClock,
  Download,
  Banknote,
  PackagePlus,
  ScanBarcode,
  Wallet,
} from 'lucide-react';
import { api } from '../api';
import { MONTHS, formatPeso, type ChartPoint, type DashboardData, type Product } from '../types';

interface DashboardViewProps {
  onNavigate: (tab: 'pos' | 'inventory' | 'utang' | 'labels' | 'history' | 'services') => void;
  onQuickRestock: (product: Product) => void;
  refreshKey: number;
}

const SHORT_MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

export function DashboardView({ onNavigate, onQuickRestock, refreshKey }: DashboardViewProps) {
  const now = new Date();
  const currentYear = String(now.getFullYear());
  const currentMonth = String(now.getMonth() + 1).padStart(2, '0');

  const [year, setYear] = useState<string>(currentYear);
  const [month, setMonth] = useState<string>(currentMonth);
  const [data, setData] = useState<DashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [hoveredBar, setHoveredBar] = useState<ChartPoint | null>(null);

  useEffect(() => {
    let active = true;
    setLoading(true);
    api
      .getDashboard({ year, month })
      .then((res) => {
        if (active) {
          setData(res);
          setError(null);
          setHoveredBar(null);
        }
      })
      .catch((err) => {
        if (active) setError(err.message);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [year, month, refreshKey]);

  const periodLabel = useMemo(() => {
    if (year === 'all') return 'All recorded years';
    if (month === 'all') return `Full year ${year}`;
    const mName = MONTHS.find((m) => m.value === month)?.label ?? month;
    return `${mName} ${year}`;
  }, [year, month]);

  const maxChartRevenue = useMemo(() => {
    if (!data?.chartData.length) return 1;
    return Math.max(1, ...data.chartData.map((d) => d.revenue));
  }, [data]);

  const totalCategoryRevenue = useMemo(() => {
    if (!data?.categoryBreakdown.length) return 1;
    return Math.max(
      1,
      data.categoryBreakdown.reduce((sum, c) => sum + c.revenue, 0)
    );
  }, [data]);

  if (loading && !data) {
    return (
      <div className="space-y-4">
        <div className="h-20 animate-pulse rounded-xl bg-[#EAE6DD]" />
        <div className="h-56 animate-pulse rounded-xl bg-[#EAE6DD]" />
      </div>
    );
  }

  if (error) {
    return (
      <div className="rounded-xl border border-[#B91C1C]/30 bg-red-50 p-4 text-sm text-[#B91C1C]">
        Unable to load store ledger: {error}
      </div>
    );
  }

  if (!data) return null;

  const cashSharePct =
    data.period.revenue > 0
      ? Math.round((data.period.cash_total / data.period.revenue) * 100)
      : 100;

  return (
    <div className="space-y-6">
      {/* Ledger Header & Month/Year Filter Controls */}
      <section className="flex flex-col gap-4 border-b border-[#E3DFD7] pb-5 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <h2 className="text-2xl font-extrabold tracking-tight text-[#142620]">
            Store Ledger
          </h2>
          <p className="mt-1 text-sm text-[#5A6B64]">
            Showing sales, profit, and top-moving items for{' '}
            <span className="font-semibold text-[#142620]">{periodLabel}</span>.
          </p>
        </div>

        <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center">
          {/* Quick Presets */}
          <div className="grid grid-cols-3 rounded-lg border border-[#DCD7CD] bg-white p-0.5 sm:inline-flex">
            <button
              type="button"
              onClick={() => {
                setYear(currentYear);
                setMonth(currentMonth);
              }}
              className={`pressable min-h-[38px] rounded-md px-2.5 text-xs font-semibold sm:px-3 ${
                year === currentYear && month === currentMonth
                  ? 'bg-[#142620] text-white'
                  : 'text-[#5A6B64] hover:text-[#142620]'
              }`}
            >
              This month
            </button>
            <button
              type="button"
              onClick={() => {
                setYear(currentYear);
                setMonth('all');
              }}
              className={`pressable min-h-[38px] rounded-md px-2.5 text-xs font-semibold sm:px-3 ${
                year === currentYear && month === 'all'
                  ? 'bg-[#142620] text-white'
                  : 'text-[#5A6B64] hover:text-[#142620]'
              }`}
            >
              This year
            </button>
            <button
              type="button"
              onClick={() => {
                setYear('all');
                setMonth('all');
              }}
              className={`pressable min-h-[38px] rounded-md px-2.5 text-xs font-semibold sm:px-3 ${
                year === 'all'
                  ? 'bg-[#142620] text-white'
                  : 'text-[#5A6B64] hover:text-[#142620]'
              }`}
            >
              All time
            </button>
          </div>

          {/* Month & Year Selectors */}
          <div className="grid grid-cols-2 items-center gap-2 sm:flex">
            <Calendar className="hidden h-4 w-4 text-[#5A6B64] sm:block" />
            <label htmlFor="dash-month" className="sr-only">
              Filter by month
            </label>
            <select
              id="dash-month"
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

            <label htmlFor="dash-year" className="sr-only">
              Filter by year
            </label>
            <select
              id="dash-year"
              value={year}
              onChange={(e) => {
                const nextYear = e.target.value;
                setYear(nextYear);
                if (nextYear === 'all') setMonth('all');
              }}
              className="min-h-[44px] w-full rounded-lg border border-[#DCD7CD] bg-white px-3 text-sm font-medium text-[#142620] sm:w-auto"
            >
              <option value="all">All years</option>
              {data.availableYears.map((y) => (
                <option key={y} value={y}>
                  {y}
                </option>
              ))}
            </select>
          </div>

          <button
            type="button"
            onClick={() => onNavigate('pos')}
            className="pressable inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-lg bg-[#0D7A5F] px-4 text-sm font-bold text-white hover:bg-[#0A624C] sm:w-auto"
          >
            <ScanBarcode className="h-4 w-4" />
            Scan &amp; sell
          </button>
        </div>
      </section>

      {/* Primary Asymmetric Ledger Strip */}
      <section className="grid gap-4 lg:grid-cols-12">
        {/* Featured Period Revenue & Profit Block */}
        <div className="flex flex-col justify-between rounded-xl border border-[#DCD7CD] bg-white p-4 sm:p-5 lg:col-span-5">
          <div>
            <div className="flex items-center justify-between text-xs sm:text-sm text-[#5A6B64]">
              <span>Period revenue</span>
              <span className="tabular-nums font-medium">
                {data.period.transaction_count} sales · {data.period.items_sold} items
              </span>
            </div>
            <p className="tabular-nums mt-2 text-3xl font-extrabold tracking-tight text-[#142620] sm:text-4xl">
              {formatPeso(data.period.revenue)}
            </p>

            <div className="mt-4 grid grid-cols-2 gap-3 border-t border-[#EEEAE2] pt-4">
              <div>
                <span className="text-xs text-[#5A6B64]">True net profit</span>
                <p
                  className={`tabular-nums mt-0.5 text-lg font-extrabold sm:text-xl ${
                    data.period.net_profit >= 0 ? 'text-[#0D7A5F]' : 'text-[#B91C1C]'
                  }`}
                >
                  {formatPeso(data.period.net_profit)}
                </p>
                <p className="tabular-nums text-[11px] text-[#5A6B64]">
                  Gross {formatPeso(data.period.profit)} · Margin {data.period.margin_pct}%
                </p>
              </div>
              <div className="space-y-1">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-[#5A6B64]">Service fees</span>
                  <span className="tabular-nums font-bold text-[#0D7A5F]">
                    +{formatPeso(data.period.service_fees_total)}
                  </span>
                </div>
                <div className="flex items-center justify-between text-xs">
                  <span className="text-[#5A6B64]">Expenses</span>
                  <span className="tabular-nums font-bold text-[#B91C1C]">
                    -{formatPeso(data.period.expenses_total)}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => onNavigate('services')}
                  className="text-[11px] font-semibold text-[#0D7A5F] hover:underline"
                >
                  Manage services &amp; gastos →
                </button>
              </div>
            </div>
          </div>

          {/* Payment Methods Split Bar */}
          <div className="mt-5 border-t border-[#EEEAE2] pt-4">
            <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 text-xs font-medium">
              <span className="text-[#142620]">
                Cash: <strong className="tabular-nums">{formatPeso(data.period.cash_total)}</strong>{' '}
                ({data.period.cash_count})
              </span>
              {(data.period.gcash_total > 0 || data.period.maya_total > 0) && (
                <span className="text-[#007DFE]">
                  E-Wallet:{' '}
                  <strong className="tabular-nums">
                    {formatPeso(data.period.gcash_total + data.period.maya_total)}
                  </strong>{' '}
                  ({data.period.gcash_count + data.period.maya_count})
                </span>
              )}
              <span className="text-[#C25E00]">
                Utang: <strong className="tabular-nums">{formatPeso(data.period.utang_total)}</strong>{' '}
                ({data.period.utang_count})
              </span>
            </div>
            <div className="mt-2 flex h-2.5 overflow-hidden rounded-full bg-[#EFECE5]">
              <div
                style={{ width: `${cashSharePct}%` }}
                className="bg-[#0D7A5F] transition-all"
              />
              <div
                style={{ width: `${100 - cashSharePct}%` }}
                className="bg-[#D97706] transition-all"
              />
            </div>
          </div>
        </div>

        {/* Supporting Operational Ledger Grid */}
        <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:col-span-7">
          <div className="rounded-xl border border-[#DCD7CD] bg-white p-3.5 sm:p-4">
            <span className="text-xs font-medium text-[#5A6B64]">Today at counter</span>
            <p className="tabular-nums mt-1.5 text-xl font-extrabold text-[#142620] sm:mt-2 sm:text-2xl">
              {formatPeso(data.today.today_sales)}
            </p>
            <p className="tabular-nums mt-1 text-[11px] text-[#0D7A5F] sm:text-xs">
              +{formatPeso(data.today.today_profit)} profit · {data.today.today_transactions} sales
            </p>
          </div>

          <button
            type="button"
            onClick={() => onNavigate('utang')}
            className="pressable group rounded-xl border border-[#DCD7CD] bg-white p-3.5 text-left transition hover:border-[#C25E00] sm:p-4"
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-[#5A6B64]">Unpaid utang</span>
              <ArrowUpRight className="h-4 w-4 text-[#5A6B64] group-hover:text-[#C25E00]" />
            </div>
            <p className="tabular-nums mt-1.5 text-xl font-extrabold text-[#C25E00] sm:mt-2 sm:text-2xl">
              {formatPeso(data.total_unpaid_utang)}
            </p>
            <p className="mt-1 text-[11px] text-[#5A6B64] sm:text-xs">
              {data.active_utang_count} open account{data.active_utang_count === 1 ? '' : 's'}
            </p>
          </button>

          <button
            type="button"
            onClick={() => onNavigate('inventory')}
            className="pressable group rounded-xl border border-[#DCD7CD] bg-white p-3.5 text-left transition hover:border-[#0D7A5F] sm:p-4"
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-[#5A6B64]">Shelf value</span>
              <ArrowUpRight className="h-4 w-4 text-[#5A6B64] group-hover:text-[#0D7A5F]" />
            </div>
            <p className="tabular-nums mt-1.5 text-xl font-extrabold text-[#142620] sm:mt-2 sm:text-2xl">
              {formatPeso(data.total_retail_value)}
            </p>
            <p className="tabular-nums mt-1 text-[11px] text-[#5A6B64] sm:text-xs">
              Cost {formatPeso(data.total_cost_value)} · {data.total_units} units
            </p>
          </button>

          <button
            type="button"
            onClick={() => onNavigate('inventory')}
            className="pressable group rounded-xl border border-[#DCD7CD] bg-white p-3.5 text-left transition hover:border-[#B91C1C] sm:p-4"
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-[#5A6B64]">Restock alerts</span>
              <ArrowUpRight className="h-4 w-4 text-[#5A6B64] group-hover:text-[#B91C1C]" />
            </div>
            <p className="tabular-nums mt-1.5 text-xl font-extrabold text-[#B91C1C] sm:mt-2 sm:text-2xl">
              {data.out_of_stock_count + data.low_stock_count}
            </p>
            <p className="mt-1 text-[11px] text-[#5A6B64] sm:text-xs">
              {data.out_of_stock_count} out · {data.low_stock_count} low
            </p>
          </button>
        </div>
      </section>

      {/* End-of-Day Cash Drawer Summary, Expiring Soon & CSV Exports */}
      <section className="grid gap-4 lg:grid-cols-12">
        {/* End-of-Day Cash Drawer Summary */}
        <div className="rounded-xl border border-[#DCD7CD] bg-white p-4 sm:p-5 lg:col-span-5">
          <div className="flex items-center justify-between gap-2">
            <h3 className="flex items-center gap-2 text-base font-bold text-[#142620]">
              <Banknote className="h-4 w-4 text-[#0D7A5F]" />
              Today&apos;s Shift &amp; Cash Drawer
            </h3>
            <span className="rounded-full bg-[#ECFDF5] px-2.5 py-0.5 text-[11px] font-bold text-[#0D7A5F]">
              End-of-Day
            </span>
          </div>

          <dl className="mt-3 space-y-2 text-xs">
            <div className="flex items-center justify-between">
              <dt className="text-[#5A6B64]">Cash sales</dt>
              <dd className="tabular-nums font-semibold text-[#142620]">
                {formatPeso(data.shiftSummary.cash_sales)}
              </dd>
            </div>
            <div className="flex items-center justify-between">
              <dt className="text-[#5A6B64]">Utang collected today</dt>
              <dd className="tabular-nums font-semibold text-[#0D7A5F]">
                +{formatPeso(data.shiftSummary.utang_collected)}
              </dd>
            </div>
            <div className="flex items-center justify-between">
              <dt className="text-[#5A6B64]">Service fees (E-Load / GCash)</dt>
              <dd className="tabular-nums font-semibold text-[#0D7A5F]">
                +{formatPeso(data.shiftSummary.service_fees)}
              </dd>
            </div>
            <div className="flex items-center justify-between">
              <dt className="text-[#5A6B64]">Store expenses (Gastos)</dt>
              <dd className="tabular-nums font-semibold text-[#B91C1C]">
                -{formatPeso(data.shiftSummary.expenses)}
              </dd>
            </div>
            <div className="flex items-center justify-between border-t border-[#EEEAE2] pt-2 text-sm">
              <dt className="font-bold text-[#142620]">Expected cash in drawer</dt>
              <dd className="tabular-nums font-extrabold text-[#0D7A5F]">
                {formatPeso(data.shiftSummary.expected_drawer_cash)}
              </dd>
            </div>
            {(data.shiftSummary.gcash_sales > 0 || data.shiftSummary.maya_sales > 0) && (
              <div className="flex items-center justify-between pt-1 text-[11px] text-[#5A6B64]">
                <dt>E-Wallets today (non-cash)</dt>
                <dd className="tabular-nums font-semibold">
                  GCash {formatPeso(data.shiftSummary.gcash_sales)} · Maya{' '}
                  {formatPeso(data.shiftSummary.maya_sales)}
                </dd>
              </div>
            )}
          </dl>
        </div>

        {/* Expiring Soon Alerts */}
        <div className="rounded-xl border border-[#DCD7CD] bg-white p-4 sm:p-5 lg:col-span-4">
          <div className="flex items-center justify-between">
            <h3 className="flex items-center gap-2 text-base font-bold text-[#142620]">
              <CalendarClock className="h-4 w-4 text-[#B91C1C]" />
              Expiring Soon
            </h3>
            <button
              type="button"
              onClick={() => onNavigate('inventory')}
              className="text-xs font-semibold text-[#0D7A5F] hover:underline"
            >
              Inventory →
            </button>
          </div>
          <p className="mt-0.5 text-xs text-[#5A6B64]">Within 14 days or already expired</p>

          {data.expiringSoonItems.length === 0 ? (
            <p className="mt-5 text-sm text-[#5A6B64]">No products expiring soon.</p>
          ) : (
            <ul className="mt-3 divide-y divide-[#EEEAE2]">
              {data.expiringSoonItems.slice(0, 4).map((item) => (
                <li key={item.id} className="flex items-center justify-between gap-2 py-2">
                  <div className="min-w-0">
                    <p className="truncate text-xs font-bold text-[#142620]">{item.name}</p>
                    <p className="text-[11px] text-[#5A6B64]">
                      {item.stock_qty} {item.unit} left
                    </p>
                  </div>
                  <span className="shrink-0 rounded-full bg-red-50 px-2 py-0.5 text-[11px] font-bold text-[#B91C1C]">
                    {item.expiry_date}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>

        {/* Quick CSV Exports */}
        <div className="rounded-xl border border-[#DCD7CD] bg-white p-4 sm:p-5 lg:col-span-3">
          <h3 className="flex items-center gap-2 text-base font-bold text-[#142620]">
            <Wallet className="h-4 w-4 text-[#0D7A5F]" />
            Export Reports
          </h3>
          <p className="mt-0.5 text-xs text-[#5A6B64]">Download CSV spreadsheets</p>

          <div className="mt-3 grid grid-cols-2 gap-2">
            {(
              [
                { key: 'sales', label: 'Sales' },
                { key: 'products', label: 'Products' },
                { key: 'utang', label: 'Utang' },
                { key: 'expenses', label: 'Expenses' },
              ] as const
            ).map((item) => (
              <button
                key={item.key}
                type="button"
                onClick={() => api.downloadCsv(item.key)}
                className="pressable inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-xl border border-[#DCD7CD] bg-[#FAF8F4] px-3 text-xs font-bold text-[#142620] hover:border-[#0D7A5F] hover:bg-[#ECFDF5]"
              >
                <Download className="h-3.5 w-3.5 text-[#0D7A5F]" />
                {item.label}
              </button>
            ))}
          </div>
        </div>
      </section>

      {/* Sales Trend Chart + Category Breakdown */}
      <section className="grid gap-4 lg:grid-cols-12">
        <div className="rounded-xl border border-[#DCD7CD] bg-white p-5 lg:col-span-8">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-base font-bold text-[#142620]">
                {data.chartMode === 'daily'
                  ? 'Daily sales trend'
                  : data.chartMode === 'monthly'
                    ? 'Monthly sales trend'
                    : 'Yearly sales trend'}
              </h3>
              <p className="text-xs text-[#5A6B64]">
                {hoveredBar
                  ? `${
                      data.chartMode === 'monthly'
                        ? SHORT_MONTHS[hoveredBar.label_num - 1] || hoveredBar.label
                        : data.chartMode === 'daily'
                          ? `Day ${hoveredBar.label_num}`
                          : hoveredBar.label
                    }: ${formatPeso(hoveredBar.revenue)} revenue · ${formatPeso(hoveredBar.profit)} profit (${hoveredBar.count} sales)`
                  : 'Tap or hover a bar to inspect revenue and profit'}
              </p>
            </div>
          </div>

          {data.chartData.length === 0 ? (
            <div className="flex h-44 items-center justify-center rounded-lg border border-dashed border-[#DCD7CD] bg-[#FAF8F4] text-sm text-[#5A6B64]">
              No sales recorded for {periodLabel}.
            </div>
          ) : (
            <div className="flex h-48 items-end gap-2 overflow-x-auto border-b border-[#E3DFD7] pb-2 pt-4">
              {data.chartData.map((point) => {
                const heightPct = Math.max(6, Math.round((point.revenue / maxChartRevenue) * 100));
                const shortLabel =
                  data.chartMode === 'monthly'
                    ? SHORT_MONTHS[point.label_num - 1] || point.label
                    : data.chartMode === 'daily'
                      ? String(point.label_num)
                      : point.label;
                const isSelected = hoveredBar?.label === point.label;

                return (
                  <button
                    key={point.label}
                    type="button"
                    onMouseEnter={() => setHoveredBar(point)}
                    onFocus={() => setHoveredBar(point)}
                    onClick={() => setHoveredBar(point)}
                    className="group flex min-w-[28px] flex-1 flex-col items-center gap-1.5 focus:outline-none"
                  >
                    <div className="flex h-36 w-full items-end justify-center">
                      <div
                        style={{ height: `${heightPct}%` }}
                        className={`w-full max-w-[34px] rounded-t-md transition-colors ${
                          isSelected
                            ? 'bg-[#142620]'
                            : 'bg-[#0D7A5F]/80 group-hover:bg-[#0D7A5F]'
                        }`}
                      />
                    </div>
                    <span className="tabular-nums text-[11px] font-medium text-[#5A6B64]">
                      {shortLabel}
                    </span>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Category Breakdown */}
        <div className="rounded-xl border border-[#DCD7CD] bg-white p-5 lg:col-span-4">
          <h3 className="text-base font-bold text-[#142620]">Sales by category</h3>
          <p className="mt-0.5 text-xs text-[#5A6B64]">Share of revenue for {periodLabel}</p>

          {data.categoryBreakdown.length === 0 ? (
            <p className="mt-6 text-sm text-[#5A6B64]">No category sales in this period.</p>
          ) : (
            <ul className="mt-4 space-y-3">
              {data.categoryBreakdown.map((cat) => {
                const pct = Math.round((cat.revenue / totalCategoryRevenue) * 100);
                return (
                  <li key={cat.category} className="space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-semibold text-[#142620]">{cat.category}</span>
                      <span className="tabular-nums text-[#5A6B64]">
                        {formatPeso(cat.revenue)} ({pct}%)
                      </span>
                    </div>
                    <div className="h-2 overflow-hidden rounded-full bg-[#EFECE5]">
                      <div
                        style={{ width: `${pct}%` }}
                        className="h-full rounded-full bg-[#0D7A5F]"
                      />
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </section>

      {/* Top Selling Products + Low Stock Action Queue + Recent Sales */}
      <section className="grid gap-4 lg:grid-cols-12">
        {/* Top Selling Products */}
        <div className="rounded-xl border border-[#DCD7CD] bg-white p-5 lg:col-span-4">
          <h3 className="text-base font-bold text-[#142620]">Top moving items</h3>
          <p className="mt-0.5 text-xs text-[#5A6B64]">Best sellers in {periodLabel}</p>

          {data.topProducts.length === 0 ? (
            <p className="mt-6 text-sm text-[#5A6B64]">No items sold in this period.</p>
          ) : (
            <ul className="mt-4 divide-y divide-[#EEEAE2]">
              {data.topProducts.map((item) => (
                <li key={item.product_name} className="flex items-center justify-between gap-2 py-2.5 first:pt-0 last:pb-0">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-[#142620]">
                      {item.product_name}
                    </p>
                    <p className="tabular-nums text-xs text-[#5A6B64]">
                      {item.units_sold} sold · +{formatPeso(item.profit)} profit
                    </p>
                  </div>
                  <span className="tabular-nums shrink-0 text-sm font-bold text-[#142620]">
                    {formatPeso(item.revenue)}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>

        {/* Low Stock Action Queue */}
        <div className="rounded-xl border border-[#DCD7CD] bg-white p-5 lg:col-span-4">
          <div className="flex items-center justify-between">
            <h3 className="flex items-center gap-2 text-base font-bold text-[#142620]">
              <AlertTriangle className="h-4 w-4 text-[#C25E00]" />
              Needs restock
            </h3>
            <button
              type="button"
              onClick={() => onNavigate('inventory')}
              className="text-xs font-semibold text-[#0D7A5F] hover:underline"
            >
              View inventory
            </button>
          </div>

          {data.lowStockItems.length === 0 ? (
            <p className="mt-6 rounded-lg bg-[#ECFDF5] p-3 text-sm text-[#0D7A5F]">
              All paninda are well stocked.
            </p>
          ) : (
            <ul className="mt-4 divide-y divide-[#EEEAE2]">
              {data.lowStockItems.slice(0, 6).map((item) => (
                <li key={item.id} className="flex items-center justify-between gap-2 py-2.5 first:pt-0 last:pb-0">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-[#142620]">{item.name}</p>
                    <p className="tabular-nums text-xs text-[#5A6B64]">
                      {item.stock_qty <= 0 ? (
                        <span className="font-semibold text-[#B91C1C]">Out of stock</span>
                      ) : (
                        <span>{item.stock_qty} {item.unit} left</span>
                      )}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => onQuickRestock(item)}
                    className="inline-flex min-h-[34px] shrink-0 items-center gap-1 rounded-lg border border-[#DCD7CD] px-2.5 text-xs font-semibold text-[#142620] hover:bg-[#F6F4EF]"
                  >
                    <PackagePlus className="h-3.5 w-3.5" />
                    Restock
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>

        {/* Recent Sales in Period */}
        <div className="rounded-xl border border-[#DCD7CD] bg-white p-5 lg:col-span-4">
          <div className="flex items-center justify-between">
            <h3 className="text-base font-bold text-[#142620]">Recent sales</h3>
            <button
              type="button"
              onClick={() => onNavigate('history')}
              className="text-xs font-semibold text-[#0D7A5F] hover:underline"
            >
              Full log
            </button>
          </div>

          {data.recentSales.length === 0 ? (
            <p className="mt-6 text-sm text-[#5A6B64]">
              No sales recorded in {periodLabel}.
            </p>
          ) : (
            <ul className="mt-4 divide-y divide-[#EEEAE2]">
              {data.recentSales.slice(0, 6).map((sale) => (
                <li key={sale.id} className="flex items-center justify-between gap-2 py-2.5 first:pt-0 last:pb-0">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-[#142620]">
                      Sale #{sale.id}
                      {sale.customer_name ? ` — ${sale.customer_name}` : ''}
                    </p>
                    <p className="text-xs text-[#5A6B64]">
                      {sale.item_count} item(s) · {sale.created_at.slice(0, 16)}
                    </p>
                  </div>
                  <div className="flex shrink-0 items-center gap-2">
                    <span
                      className={`rounded-md px-1.5 py-0.5 text-[11px] font-bold uppercase ${
                        sale.payment_type === 'utang'
                          ? 'bg-amber-100 text-[#C25E00]'
                          : 'bg-emerald-100 text-[#0D7A5F]'
                      }`}
                    >
                      {sale.payment_type}
                    </span>
                    <span className="tabular-nums text-sm font-bold text-[#142620]">
                      {formatPeso(sale.total_amount)}
                    </span>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
      </section>
    </div>
  );
}
