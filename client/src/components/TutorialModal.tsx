import { useEffect, useState } from 'react';
import {
  Boxes,
  ScanBarcode,
  BookOpen,
  Smartphone,
  LayoutDashboard,
  WifiOff,
  ChevronLeft,
  ChevronRight,
  CheckCircle2,
  X,
  ArrowRight,
  Sparkles,
} from 'lucide-react';

type TutorialTargetTab = 'dashboard' | 'pos' | 'inventory' | 'utang' | 'services';

interface TutorialModalProps {
  open: boolean;
  storeName: string;
  onClose: () => void;
  onNavigate: (tab: TutorialTargetTab) => void;
}

interface TutorialStep {
  badge: string;
  title: string;
  description: string;
  tips: string[];
  icon: typeof Boxes;
  ctaLabel: string;
  targetTab: TutorialTargetTab;
}

const STEPS: TutorialStep[] = [
  {
    badge: 'Step 1 of 6 · Inventory',
    title: 'Add Your Paninda & Barcodes',
    description:
      'Start by adding your store products in Inventory. Scan retail barcodes or generate QR labels for tingi items.',
    tips: [
      'Add extra promo/old barcodes under Additional Barcodes so one stock count matches all packaging.',
      'Set Expiry Dates to get 14-day Expiring Soon alerts on your Dashboard.',
      'Link bulk packs (e.g., 1 box = 24 sachets) to unpack stock with one tap (+24).',
    ],
    icon: Boxes,
    ctaLabel: 'Go to Inventory',
    targetTab: 'inventory',
  },
  {
    badge: 'Step 2 of 6 · POS Counter',
    title: 'Scan, Tap & Print Receipts',
    description:
      'Ring up sales fast using your phone camera, Quick-Tap Tingi Favorites, or ×1/×2/×5/×10 multipliers.',
    tips: [
      'Pin unbarcoded favorites (Ice, Sugar, Candies) so they appear at the top of POS Scan.',
      'Accept Cash (with instant sukli), GCash, Maya (with Ref #), or Utang.',
      'Click Receipt after checkout to print or share a copy with your suki.',
    ],
    icon: ScanBarcode,
    ctaLabel: 'Open POS Scan',
    targetTab: 'pos',
  },
  {
    badge: 'Step 3 of 6 · Listahan',
    title: 'Track Utang & Send Reminders',
    description:
      'Never lose track of customer credit. Record utang at checkout or manually, with optional due dates.',
    tips: [
      'Overdue accounts automatically show a red Overdue badge.',
      'Log partial or full Bayad payments anytime—daily collections count toward your cash drawer.',
      'Tap Remind to copy or share a polite Tagalog/English balance reminder.',
    ],
    icon: BookOpen,
    ctaLabel: 'Open Utang',
    targetTab: 'utang',
  },
  {
    badge: 'Step 4 of 6 · Services & Gastos',
    title: 'Log E-Load, GCash Fees & Gastos',
    description:
      'Track extra store income and daily expenses in the Services tab so your profit numbers stay accurate.',
    tips: [
      'Record E-Load, GCash Cash-In, and Cash-Out transactions along with your service fee (tubo).',
      'Log daily store gastos (restock, electricity, ice, rent) by category.',
      'Your Dashboard automatically computes True Net Profit = Gross Profit + Fees − Gastos.',
    ],
    icon: Smartphone,
    ctaLabel: 'Open Services',
    targetTab: 'services',
  },
  {
    badge: 'Step 5 of 6 · Ledger & Bibilhin',
    title: 'Close Your Shift & Plan Restocks',
    description:
      'Check Today’s Shift & Cash Drawer Summary before closing, and export CSV spreadsheets anytime.',
    tips: [
      'Expected Cash in Drawer = Cash Sales + Utang Collected + Service Fees − Expenses.',
      'Use Bibilhin in Inventory to see all low-stock items and estimated market budget.',
      'Download Sales, Products, Utang, Expenses, and Services as CSV files.',
    ],
    icon: LayoutDashboard,
    ctaLabel: 'View Ledger',
    targetTab: 'dashboard',
  },
  {
    badge: 'Step 6 of 6 · Offline & PWA',
    title: 'Works Offline & Installs Like an App',
    description:
      'Keep selling even when Wi-Fi or mobile data drops—TindahanPOS queues sales and syncs automatically.',
    tips: [
      'Offline sales are saved on your device and synced as soon as internet returns.',
      'Install TindahanPOS to your home screen via Menu → Install App (or Share → Add to Home Screen on iOS).',
      'Need help anytime? Open Menu → Store Guide / Tutorial or Report an issue.',
    ],
    icon: WifiOff,
    ctaLabel: 'Start Selling',
    targetTab: 'pos',
  },
];

export function TutorialModal({
  open,
  storeName,
  onClose,
  onNavigate,
}: TutorialModalProps) {
  const [stepIdx, setStepIdx] = useState(0);

  useEffect(() => {
    if (open) setStepIdx(0);
  }, [open]);

  if (!open) return null;

  const step = STEPS[stepIdx];
  const Icon = step.icon;
  const isFirst = stepIdx === 0;
  const isLast = stepIdx === STEPS.length - 1;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="tutorial-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-[#142620]/60 p-4 backdrop-blur-xs"
    >
      <div className="my-auto w-full max-w-xl rounded-3xl border border-[#DCD7CD] bg-[#FAF8F4] p-5 shadow-2xl sm:p-7">
        {/* Header */}
        <div className="flex items-start justify-between gap-3">
          <div>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-[#ECFDF5] px-3 py-1 text-xs font-bold text-[#0D7A5F]">
              <Sparkles className="h-3.5 w-3.5" />
              {step.badge}
            </span>
            <p className="mt-2 text-xs font-semibold text-[#5A6B64]">
              Store Guide · {storeName}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close tutorial"
            className="pressable inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-[#DCD7CD] bg-white text-[#5A6B64] hover:text-[#142620]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Content Card */}
        <div className="mt-4 rounded-2xl border border-[#DCD7CD] bg-white p-5">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-[#ECFDF5] text-[#0D7A5F]">
              <Icon className="h-6 w-6" />
            </div>
            <h2
              id="tutorial-modal-title"
              className="text-lg font-extrabold tracking-tight text-[#142620] sm:text-xl"
            >
              {step.title}
            </h2>
          </div>

          <p className="mt-3 text-sm leading-relaxed text-[#5A6B64]">
            {step.description}
          </p>

          <ul className="mt-4 space-y-2.5">
            {step.tips.map((tip) => (
              <li key={tip} className="flex items-start gap-2.5 text-xs leading-relaxed text-[#142620] sm:text-sm">
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#0D7A5F]" />
                <span>{tip}</span>
              </li>
            ))}
          </ul>

          <div className="mt-5 flex flex-wrap items-center justify-between gap-2 border-t border-[#EEEAE2] pt-4">
            <button
              type="button"
              onClick={() => {
                onNavigate(step.targetTab);
                onClose();
              }}
              className="pressable inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-[#0D7A5F]/40 bg-[#ECFDF5] px-3.5 text-xs font-bold text-[#0D7A5F] hover:bg-[#D1FAE5]"
            >
              <span>{step.ctaLabel}</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </button>

            <span className="text-[11px] font-semibold text-[#7C8B85]">
              {stepIdx + 1} / {STEPS.length}
            </span>
          </div>
        </div>

        {/* Progress Dots */}
        <div className="mt-4 flex items-center justify-center gap-1.5">
          {STEPS.map((s, idx) => (
            <button
              key={s.badge}
              type="button"
              aria-label={`Go to step ${idx + 1}`}
              onClick={() => setStepIdx(idx)}
              className={`h-2 rounded-full transition-all ${
                idx === stepIdx ? 'w-6 bg-[#0D7A5F]' : 'w-2 bg-[#DCD7CD] hover:bg-[#5A6B64]'
              }`}
            />
          ))}
        </div>

        {/* Footer Navigation */}
        <div className="mt-5 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            {!isFirst ? (
              <button
                type="button"
                onClick={() => setStepIdx((i) => Math.max(0, i - 1))}
                className="pressable inline-flex min-h-[44px] items-center gap-1 rounded-xl border border-[#DCD7CD] bg-white px-3.5 text-xs font-bold text-[#142620] hover:bg-[#FAF8F4]"
              >
                <ChevronLeft className="h-4 w-4" />
                Back
              </button>
            ) : (
              <button
                type="button"
                onClick={onClose}
                className="pressable min-h-[44px] rounded-xl px-3 text-xs font-semibold text-[#5A6B64] hover:text-[#142620]"
              >
                Skip Tutorial
              </button>
            )}
          </div>

          {!isLast ? (
            <button
              type="button"
              onClick={() => setStepIdx((i) => Math.min(STEPS.length - 1, i + 1))}
              className="pressable inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-[#0D7A5F] px-5 text-xs font-bold text-white hover:bg-[#0A624C]"
            >
              Next
              <ChevronRight className="h-4 w-4" />
            </button>
          ) : (
            <button
              type="button"
              onClick={onClose}
              className="pressable inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-[#0D7A5F] px-5 text-xs font-bold text-white hover:bg-[#0A624C]"
            >
              Got it, Start Selling!
              <CheckCircle2 className="h-4 w-4" />
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
