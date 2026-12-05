import {
  ScanBarcode,
  ShoppingBag,
  BookOpen,
  Boxes,
  QrCode,
  BarChart3,
  Check,
  ArrowRight,
  Smartphone,
  Wallet,
  Banknote,
  CalendarClock,
  WifiOff,
  Download,
} from 'lucide-react';
import { BrandLogo } from './BrandLogo';
import { usePwaInstall } from '../usePwaInstall';

interface LandingViewProps {
  onOpenAuth: (mode: 'login' | 'register') => void;
}

const FEATURES = [
  {
    icon: ScanBarcode,
    title: 'Phone Barcode & QR Scanner',
    description:
      'Use your phone camera to scan product barcodes or custom QR stickers—plus instant name search if a label is damaged.',
  },
  {
    icon: ShoppingBag,
    title: 'Fast POS, Sukli & GCash / Maya',
    description:
      'Accept Cash, GCash, Maya (with reference number), or Utang with ×1/×2/×5/×10 multipliers and instant sukli calculation.',
  },
  {
    icon: BookOpen,
    title: 'Utang (Listahan) Tracker',
    description:
      'Record customer credit at checkout, track remaining balances, and log partial or full bayad payments.',
  },
  {
    icon: Smartphone,
    title: 'E-Load & GCash Cash-In / Out',
    description:
      'Log E-Load, GCash Cash-In, and Cash-Out transactions and automatically add your service fees (tubo) to profit.',
  },
  {
    icon: Wallet,
    title: 'Store Expenses (Gastos) & Net Profit',
    description:
      'Record restock, electricity, rent, and misc expenses so your ledger shows your true net profit.',
  },
  {
    icon: Banknote,
    title: 'End-of-Day Cash Drawer Summary',
    description:
      'See today’s cash sales, utang collected, service fees, expenses, and expected cash in drawer at a glance.',
  },
  {
    icon: CalendarClock,
    title: 'Expiry Date Alerts',
    description:
      'Track product expiry dates and get automatic alerts for items expiring within 14 days or already expired.',
  },
  {
    icon: WifiOff,
    title: 'Offline POS Queue & Auto-Sync',
    description:
      'Keep ringing up sales even when Wi-Fi or mobile data drops—queued sales sync automatically once back online.',
  },
  {
    icon: Boxes,
    title: 'Inventory & Restock Alerts',
    description:
      'Monitor shelf stock levels, see low-stock and out-of-stock warnings, and restock shelves by scanning items.',
  },
  {
    icon: QrCode,
    title: 'QR Labels for Tingi Items',
    description:
      'Generate and print scannable QR stickers for repacked sugar, cooking oil, ice, candies, and shelf jars.',
  },
  {
    icon: Download,
    title: 'One-Click CSV Exports',
    description:
      'Download spreadsheets of your sales, products, utang, expenses, and E-Load/GCash logs anytime.',
  },
  {
    icon: BarChart3,
    title: 'Monthly & Yearly Ledger',
    description:
      'Filter revenue, gross & net profit, payment splits, and top-moving paninda by month, year, or all time.',
  },
];

export function LandingView({ onOpenAuth }: LandingViewProps) {
  const { canInstall, installApp } = usePwaInstall();

  return (
    <div className="min-h-dvh bg-[#F6F4EF] text-[#142620]">
      {/* Sticky Translucent Header */}
      <header className="apple-chrome sticky top-0 z-20 border-b border-[#DCD7CD]/80">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-2 px-3 py-2.5 sm:gap-3 sm:px-6 sm:py-3">
          <div className="flex min-w-0 items-center gap-2 sm:gap-2.5">
            <BrandLogo className="h-8 w-8 shrink-0 sm:h-9 sm:w-9" />
            <span className="truncate text-sm font-extrabold tracking-tight text-[#142620] sm:text-base">
              TindahanPOS
            </span>
          </div>

          <nav aria-label="Landing navigation" className="hidden items-center gap-6 text-sm font-semibold text-[#5A6B64] sm:flex">
            <a href="#demo" className="hover:text-[#142620]">
              Demo
            </a>
            <a href="#features" className="hover:text-[#142620]">
              Features
            </a>
            <a href="#pricing" className="hover:text-[#142620]">
              Pricing
            </a>
          </nav>

          <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
            <button
              type="button"
              onClick={() => onOpenAuth('login')}
              className="pressable min-h-[38px] shrink-0 whitespace-nowrap rounded-xl border border-[#DCD7CD] bg-white px-3 text-xs font-bold text-[#142620] hover:bg-[#FAF8F4] sm:min-h-[40px] sm:px-3.5 sm:text-sm"
            >
              Sign in
            </button>
            <button
              type="button"
              onClick={() => onOpenAuth('register')}
              className="pressable min-h-[38px] shrink-0 whitespace-nowrap rounded-xl bg-[#0D7A5F] px-3 text-xs font-bold text-white hover:bg-[#0A624C] sm:min-h-[40px] sm:px-4 sm:text-sm"
            >
              Register store
            </button>
          </div>
        </div>
        <nav
          aria-label="Mobile landing navigation"
          className="flex items-center justify-center gap-6 border-t border-[#DCD7CD]/60 bg-[#FAF8F4]/90 py-1.5 text-xs font-semibold text-[#5A6B64] sm:hidden"
        >
          <a href="#demo" className="hover:text-[#142620]">
            Demo
          </a>
          <a href="#features" className="hover:text-[#142620]">
            Features
          </a>
          <a href="#pricing" className="hover:text-[#142620]">
            Pricing
          </a>
        </nav>
      </header>

      <main>
        {/* Hero Section */}
        <section className="mx-auto max-w-6xl px-4 pb-14 pt-10 sm:px-6 sm:pt-16">
          <div className="grid items-center gap-10 lg:grid-cols-12">
            <div className="lg:col-span-7">
              <h1 className="text-3xl font-extrabold tracking-tight text-[#142620] sm:text-5xl sm:leading-[1.08]">
                Run your sari-sari store from your phone.
              </h1>
              <p className="mt-4 max-w-xl text-base leading-relaxed text-[#5A6B64] sm:text-lg">
                Turn any phone camera into a barcode and QR scanner. Accept Cash, GCash, Maya, or Utang, track E-Load fees, store expenses (gastos), product expiry dates, and offline sales—all synced to your real net profit ledger.
              </p>

              <div className="mt-7 flex flex-col gap-3 sm:flex-row sm:items-center">
                <button
                  type="button"
                  onClick={() => onOpenAuth('register')}
                  className="pressable inline-flex min-h-[50px] items-center justify-center gap-2 rounded-xl bg-[#0D7A5F] px-6 text-sm font-bold text-white hover:bg-[#0A624C]"
                >
                  Create store account
                  <ArrowRight className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() => onOpenAuth('login')}
                  className="pressable inline-flex min-h-[50px] items-center justify-center rounded-xl border border-[#DCD7CD] bg-white px-6 text-sm font-bold text-[#142620] hover:bg-[#FAF8F4]"
                >
                  Sign in to existing store
                </button>
                {canInstall && (
                  <button
                    type="button"
                    onClick={installApp}
                    className="pressable inline-flex min-h-[50px] items-center justify-center gap-2 rounded-xl border border-[#0D7A5F] bg-[#ECFDF5] px-5 text-sm font-bold text-[#0D7A5F] hover:bg-[#D1FAE5]"
                  >
                    <Download className="h-4 w-4" />
                    Install App
                  </button>
                )}
              </div>
            </div>

            {/* Tactile Counter Preview Card */}
            <div className="lg:col-span-5">
              <div className="rounded-2xl border border-[#DCD7CD] bg-white p-5">
                <div className="flex items-center justify-between border-b border-[#EEEAE2] pb-3">
                  <div>
                    <p className="text-xs font-medium text-[#5A6B64]">Counter Checkout</p>
                    <p className="text-sm font-bold text-[#142620]">Ate Maria&apos;s Sari-Sari</p>
                  </div>
                  <span className="inline-flex items-center gap-1.5 rounded-lg bg-[#ECFDF5] px-2.5 py-1 text-xs font-bold text-[#0D7A5F]">
                    <ScanBarcode className="h-3.5 w-3.5" />
                    Scanner Ready
                  </span>
                </div>

                <ul className="divide-y divide-[#EEEAE2] py-2 text-sm">
                  <li className="flex items-center justify-between py-2.5">
                    <div>
                      <p className="font-semibold text-[#142620]">Lucky Me! Pancit Canton</p>
                      <p className="tabular-nums text-xs text-[#5A6B64]">3 × ₱16.00</p>
                    </div>
                    <span className="tabular-nums font-bold text-[#142620]">₱48.00</span>
                  </li>
                  <li className="flex items-center justify-between py-2.5">
                    <div>
                      <p className="font-semibold text-[#142620]">Coca-Cola Mismo 295ml</p>
                      <p className="tabular-nums text-xs text-[#5A6B64]">2 × ₱22.00</p>
                    </div>
                    <span className="tabular-nums font-bold text-[#142620]">₱44.00</span>
                  </li>
                  <li className="flex items-center justify-between py-2.5">
                    <div>
                      <p className="font-semibold text-[#142620]">Cooking Oil (Tingi Takal)</p>
                      <p className="tabular-nums text-xs text-[#5A6B64]">1 × ₱15.00</p>
                    </div>
                    <span className="tabular-nums font-bold text-[#142620]">₱15.00</span>
                  </li>
                </ul>

                <div className="mt-2 rounded-xl bg-[#F6F4EF] p-3.5">
                  <div className="flex items-baseline justify-between">
                    <span className="text-xs font-medium text-[#5A6B64]">Total (6 items)</span>
                    <span className="tabular-nums text-xl font-extrabold text-[#142620]">₱107.00</span>
                  </div>
                  <div className="mt-1 flex items-baseline justify-between text-xs">
                    <span className="text-[#5A6B64]">Cash ₱120.00 · Sukli</span>
                    <span className="tabular-nums font-bold text-[#0D7A5F]">₱13.00</span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* 1-Minute Demo Video Section */}
        <section id="demo" className="border-t border-[#E3DFD7] bg-[#FAF8F4] py-14 sm:py-16">
          <div className="mx-auto max-w-5xl px-4 sm:px-6">
            <div className="text-center">
              <span className="inline-flex items-center rounded-full bg-[#ECFDF5] px-3 py-1 text-xs font-bold text-[#0D7A5F]">
                1-Minute Walkthrough
              </span>
              <h2 className="mt-3 text-2xl font-extrabold tracking-tight text-[#142620] sm:text-3xl">
                See TindahanPOS in action
              </h2>
              <p className="mx-auto mt-2 max-w-2xl text-sm text-[#5A6B64] sm:text-base">
                Watch how scanning, Cash/GCash/Maya checkout, utang listahan, E-Load fees, gastos, expiry alerts, and offline sync work in 60 seconds.
              </p>
            </div>

            <div className="mt-8 overflow-hidden rounded-2xl border border-[#DCD7CD] bg-white p-2 shadow-sm sm:p-3">
              <video
                controls
                playsInline
                preload="metadata"
                poster="/demo-poster.png"
                aria-label="TindahanPOS 1-minute product demo video"
                className="aspect-video w-full rounded-xl bg-[#F6F4EF] object-cover"
              >
                <source src="/demo.mp4" type="video/mp4" />
                Your browser does not support HTML5 video.
              </video>
              <div className="mt-3 flex flex-wrap items-center justify-center gap-x-4 gap-y-1.5 px-2 pb-1 text-xs text-[#5A6B64]">
                <span><strong className="text-[#142620]">0:00</strong> Scanner</span>
                <span><strong className="text-[#142620]">0:10</strong> Cash / GCash / Maya</span>
                <span><strong className="text-[#142620]">0:20</strong> Utang</span>
                <span><strong className="text-[#142620]">0:30</strong> E-Load &amp; Gastos</span>
                <span><strong className="text-[#142620]">0:40</strong> Shift &amp; Expiry</span>
                <span><strong className="text-[#142620]">0:50</strong> Offline &amp; CSV</span>
              </div>
            </div>
          </div>
        </section>

        {/* Features Section */}
        <section id="features" className="border-t border-[#E3DFD7] bg-white py-14 sm:py-16">
          <div className="mx-auto max-w-6xl px-4 sm:px-6">
            <div className="max-w-2xl">
              <h2 className="text-2xl font-extrabold tracking-tight text-[#142620] sm:text-3xl">
                Built for everyday tindahan workflows
              </h2>
              <p className="mt-2 text-sm text-[#5A6B64] sm:text-base">
                Everything you need to track stock, speed up checkout, and stop losing money on forgotten utang.
              </p>
            </div>

            <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {FEATURES.map((feat) => {
                const Icon = feat.icon;
                return (
                  <div
                    key={feat.title}
                    className="rounded-2xl border border-[#DCD7CD] bg-[#FAF8F4] p-5"
                  >
                    <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#ECFDF5] text-[#0D7A5F]">
                      <Icon className="h-5 w-5" />
                    </div>
                    <h3 className="mt-3.5 text-base font-bold text-[#142620]">{feat.title}</h3>
                    <p className="mt-1.5 text-sm leading-relaxed text-[#5A6B64]">
                      {feat.description}
                    </p>
                  </div>
                );
              })}
            </div>
          </div>
        </section>

        {/* Pricing Section */}
        <section id="pricing" className="border-t border-[#E3DFD7] py-14 sm:py-16">
          <div className="mx-auto max-w-5xl px-4 sm:px-6">
            <div className="text-center">
              <h2 className="text-2xl font-extrabold tracking-tight text-[#142620] sm:text-3xl">
                Simple, transparent pricing
              </h2>
              <p className="mt-2 text-sm text-[#5A6B64] sm:text-base">
                Choose a low monthly plan or pay once for lifetime store access.
              </p>
            </div>

            <div className="mt-8 grid gap-5 md:grid-cols-2">
              {/* Monthly Plan — ₱99/month */}
              <div className="flex flex-col justify-between rounded-2xl border border-[#DCD7CD] bg-white p-6">
                <div>
                  <h3 className="text-lg font-bold text-[#142620]">Monthly Plan</h3>
                  <p className="mt-1 text-sm text-[#5A6B64]">
                    Flexible month-to-month access for your sari-sari store.
                  </p>
                  <div className="mt-5 flex items-baseline gap-1.5">
                    <span className="tabular-nums text-4xl font-extrabold tracking-tight text-[#142620]">
                      ₱99
                    </span>
                    <span className="text-sm font-medium text-[#5A6B64]">/ month</span>
                  </div>

                  <ul className="mt-6 space-y-2.5 text-sm text-[#142620]">
                    {[
                      'Unlimited products, stock & expiry alerts',
                      'Phone camera barcode & QR scanner',
                      'POS checkout (Cash, GCash, Maya, Utang)',
                      'E-Load & GCash Cash-In/Out fee tracker',
                      'Expenses (gastos) & End-of-Day cash drawer',
                      'Offline POS queue, CSV export & cloud sync',
                    ].map((item) => (
                      <li key={item} className="flex items-center gap-2.5">
                        <Check className="h-4 w-4 shrink-0 text-[#0D7A5F]" />
                        <span>{item}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <button
                  type="button"
                  onClick={() => onOpenAuth('register')}
                  className="pressable mt-7 min-h-[48px] w-full rounded-xl border border-[#142620] bg-white px-4 text-sm font-bold text-[#142620] hover:bg-[#FAF8F4]"
                >
                  Choose Monthly (₱99/mo)
                </button>
              </div>

              {/* One-Time Payment — ₱5,000 */}
              <div className="flex flex-col justify-between rounded-2xl border-2 border-[#0D7A5F] bg-white p-6">
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-lg font-bold text-[#142620]">Lifetime Store License</h3>
                    <span className="rounded-full bg-[#ECFDF5] px-2.5 py-0.5 text-xs font-bold text-[#0D7A5F]">
                      Best Value
                    </span>
                  </div>
                  <p className="mt-1 text-sm text-[#5A6B64]">
                    Pay once and use TindahanPOS forever with zero monthly bills.
                  </p>
                  <div className="mt-5 flex items-baseline gap-1.5">
                    <span className="tabular-nums text-4xl font-extrabold tracking-tight text-[#0D7A5F]">
                      ₱5,000
                    </span>
                    <span className="text-sm font-medium text-[#5A6B64]">one-time payment</span>
                  </div>

                  <ul className="mt-6 space-y-2.5 text-sm text-[#142620]">
                    {[
                      'Everything in the Monthly Plan',
                      'No recurring ₱99 monthly fees',
                      'Priority store activation & support',
                      'Lifetime feature updates included',
                      'Multi-device cloud database backup',
                    ].map((item) => (
                      <li key={item} className="flex items-center gap-2.5">
                        <Check className="h-4 w-4 shrink-0 text-[#0D7A5F]" />
                        <span>{item}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <button
                  type="button"
                  onClick={() => onOpenAuth('register')}
                  className="pressable mt-7 min-h-[48px] w-full rounded-xl bg-[#0D7A5F] px-4 text-sm font-bold text-white hover:bg-[#0A624C]"
                >
                  Get Lifetime Access (₱5,000)
                </button>
              </div>
            </div>
          </div>
        </section>
      </main>

      {/* Footer */}
      <footer className="border-t border-[#E3DFD7] bg-[#FAF8F4] py-6">
        <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-3 px-4 text-xs text-[#5A6B64] sm:flex-row sm:px-6">
          <span>TindahanPOS — Sari-Sari Store Inventory &amp; Phone Scanner</span>
          <div className="flex items-center gap-4 font-semibold">
            <button type="button" onClick={() => onOpenAuth('login')} className="hover:text-[#142620]">
              Sign in
            </button>
            <button type="button" onClick={() => onOpenAuth('register')} className="hover:text-[#142620]">
              Register store
            </button>
          </div>
        </div>
      </footer>
    </div>
  );
}
