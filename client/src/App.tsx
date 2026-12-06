import {
  Component,
  Suspense,
  lazy,
  useEffect,
  useRef,
  useState,
  type ErrorInfo,
  type ReactNode,
} from 'react';
import { MotionConfig } from 'motion/react';
import {
  LayoutDashboard,
  ScanBarcode,
  Boxes,
  BookOpen,
  QrCode,
  Receipt,
  LogOut,
  ShieldCheck,
  MessageSquareWarning,
  Smartphone,
  WifiOff,
  RefreshCw,
  ChevronDown,
  Menu,
  Download,
  Clock,
  HelpCircle,
} from 'lucide-react';
import { api } from './api';
import { getOfflineSales, syncOfflineSales } from './offlineQueue';
import { usePwaInstall } from './usePwaInstall';
import type { AuthUser, Product } from './types';
import { BrandLogo } from './components/BrandLogo';
import { AuthView } from './components/AuthView';
import { LandingView } from './components/LandingView';
import { ReportIssueModal } from './components/ReportIssueModal';
import { PlanModal } from './components/PlanModal';
import { TutorialModal } from './components/TutorialModal';
import { DashboardView } from './components/DashboardView';

const AdminView = lazy(() =>
  import('./components/AdminView').then((m) => ({ default: m.AdminView }))
);
const PosView = lazy(() =>
  import('./components/PosView').then((m) => ({ default: m.PosView }))
);
const InventoryView = lazy(() =>
  import('./components/InventoryView').then((m) => ({ default: m.InventoryView }))
);
const UtangView = lazy(() =>
  import('./components/UtangView').then((m) => ({ default: m.UtangView }))
);
const QrLabelsView = lazy(() =>
  import('./components/QrLabelsView').then((m) => ({ default: m.QrLabelsView }))
);
const SalesHistoryView = lazy(() =>
  import('./components/SalesHistoryView').then((m) => ({ default: m.SalesHistoryView }))
);
const ServicesView = lazy(() =>
  import('./components/ServicesView').then((m) => ({ default: m.ServicesView }))
);

type TabId =
  | 'dashboard'
  | 'pos'
  | 'inventory'
  | 'utang'
  | 'services'
  | 'labels'
  | 'history'
  | 'admin';

const BASE_NAV_ITEMS: { id: TabId; label: string; icon: typeof LayoutDashboard }[] = [
  { id: 'dashboard', label: 'Ledger', icon: LayoutDashboard },
  { id: 'pos', label: 'POS Scan', icon: ScanBarcode },
  { id: 'inventory', label: 'Inventory', icon: Boxes },
  { id: 'utang', label: 'Utang', icon: BookOpen },
  { id: 'services', label: 'Services', icon: Smartphone },
  { id: 'labels', label: 'QR Labels', icon: QrCode },
  { id: 'history', label: 'Sales', icon: Receipt },
];

class ErrorBoundary extends Component<{ children: ReactNode }, { error: Error | null }> {
  state: { error: Error | null } = { error: null };

  static getDerivedStateFromError(error: Error) {
    return { error };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('App error boundary caught:', error, info);
  }

  render() {
    if (this.state.error) {
      return (
        <div className="flex min-h-dvh items-center justify-center bg-[#F6F4EF] p-6 text-[#142620]">
          <div className="max-w-md rounded-2xl border border-[#DCD7CD] bg-white p-6 text-center shadow-sm">
            <h1 className="text-lg font-bold">Something went wrong</h1>
            <p className="mt-2 text-sm text-[#5A6B64]">{this.state.error.message}</p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="mt-4 min-h-[44px] rounded-xl bg-[#0D7A5F] px-5 text-sm font-bold text-white"
            >
              Reload TindahanPOS
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

export function App() {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [authChecking, setAuthChecking] = useState(true);
  const [activeTab, setActiveTab] = useState<TabId>('dashboard');
  const [refreshKey, setRefreshKey] = useState(0);
  const [restockProduct, setRestockProduct] = useState<Product | null>(null);
  const [issueModalOpen, setIssueModalOpen] = useState(false);
  const [planModalOpen, setPlanModalOpen] = useState(false);
  const [tutorialOpen, setTutorialOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement | null>(null);
  const [authScreen, setAuthScreen] = useState<'login' | 'register' | null>(null);
  const [isOnline, setIsOnline] = useState(() =>
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );
  const [offlineCount, setOfflineCount] = useState(() => getOfflineSales().length);
  const [syncingOffline, setSyncingOffline] = useState(false);
  const { canInstall, installApp } = usePwaInstall();

  useEffect(() => {
    if (!user || user.is_admin) return;
    const mustSelectPlan = Boolean(user.needs_plan_selection) || Boolean(user.trial_expired);
    if (mustSelectPlan) return;
    try {
      const seenKey = `tindahan_tutorial_seen_${user.id}`;
      if (!localStorage.getItem(seenKey)) {
        setTutorialOpen(true);
      }
    } catch {
      // Ignore storage access errors
    }
  }, [user]);

  useEffect(() => {
    if (!menuOpen) return;
    const onPointerDown = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMenuOpen(false);
    };
    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [menuOpen]);

  const bumpRefresh = () => setRefreshKey((k) => k + 1);

  const handleManualSync = async () => {
    if (!navigator.onLine || syncingOffline) return;
    setSyncingOffline(true);
    try {
      const { synced } = await syncOfflineSales();
      setOfflineCount(getOfflineSales().length);
      if (synced > 0) bumpRefresh();
    } finally {
      setSyncingOffline(false);
    }
  };

  useEffect(() => {
    const refreshQueueCount = () => setOfflineCount(getOfflineSales().length);
    const onOnline = () => {
      setIsOnline(true);
      handleManualSync();
    };
    const onOffline = () => setIsOnline(false);

    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    window.addEventListener('offline-queue-updated', refreshQueueCount);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
      window.removeEventListener('offline-queue-updated', refreshQueueCount);
    };
  });

  useEffect(() => {
    let active = true;
    api.auth
      .me()
      .then((res) => {
        if (active) setUser(res.user);
      })
      .catch(() => {
        if (active) setUser(null);
      })
      .finally(() => {
        if (active) setAuthChecking(false);
      });

    const onUnauthorized = () => setUser(null);
    window.addEventListener('tindahan:unauthorized', onUnauthorized);
    return () => {
      active = false;
      window.removeEventListener('tindahan:unauthorized', onUnauthorized);
    };
  }, []);

  const handleQuickRestock = (product: Product) => {
    setRestockProduct(product);
    setActiveTab('inventory');
  };

  const handleLogout = async () => {
    await api.auth.logout();
    setUser(null);
    setAuthScreen(null);
    setActiveTab('dashboard');
  };

  if (authChecking) {
    return (
      <div className="flex min-h-dvh items-center justify-center bg-[#F6F4EF] text-sm font-medium text-[#5A6B64]">
        Loading TindahanPOS...
      </div>
    );
  }

  if (!user) {
    return (
      <ErrorBoundary>
        <MotionConfig reducedMotion="user">
          {authScreen === null ? (
            <LandingView onOpenAuth={(mode) => setAuthScreen(mode)} />
          ) : (
            <AuthView
              initialMode={authScreen}
              onBack={() => setAuthScreen(null)}
              onAuthenticated={(u) => {
                setUser(u);
                setAuthScreen(null);
                setActiveTab('dashboard');
                bumpRefresh();
              }}
            />
          )}
        </MotionConfig>
      </ErrorBoundary>
    );
  }

  const navItems = BASE_NAV_ITEMS;

  return (
    <ErrorBoundary>
      <MotionConfig reducedMotion="user">
        <div className="min-h-dvh overflow-x-hidden bg-[#F6F4EF] pb-24 text-[#142620] lg:pb-10">
          {/* Top Header */}
          <header className="no-print apple-chrome sticky top-0 z-20 border-b border-[#DCD7CD]/80">
            <div className="mx-auto flex max-w-7xl items-center justify-between gap-2 px-3 py-2.5 sm:px-6 sm:py-3">
              <div className="flex min-w-0 flex-1 items-center gap-2.5 sm:gap-3">
                <BrandLogo className="h-8 w-8 shrink-0 sm:h-9 sm:w-9" />
                <div className="min-w-0">
                  <h1 className="truncate text-sm font-extrabold tracking-tight text-[#142620] sm:text-base">
                    {user.store_name}
                  </h1>
                  <p className="truncate text-[11px] text-[#5A6B64] sm:text-xs">{user.email}</p>
                </div>
              </div>

              {/* Desktop Navigation + Account Menu Dropdown */}
              <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
                <nav aria-label="Primary" className="hidden items-center gap-1 lg:flex">
                  {navItems.map((item) => {
                    const Icon = item.icon;
                    const isCurrent = activeTab === item.id;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        aria-current={isCurrent ? 'page' : undefined}
                        onClick={() => setActiveTab(item.id)}
                        className={`pressable inline-flex min-h-[40px] shrink-0 items-center gap-1.5 whitespace-nowrap rounded-xl px-2.5 text-xs font-semibold xl:px-3.5 xl:text-sm ${
                          isCurrent
                            ? 'bg-[#142620] text-white'
                            : 'text-[#5A6B64] hover:bg-[#EAE6DD] hover:text-[#142620]'
                        }`}
                      >
                        <Icon className="h-4 w-4 shrink-0" />
                        {item.label}
                      </button>
                    );
                  })}
                </nav>

                {/* Dropdown for Admin, Report, Sign out */}
                <div ref={menuRef} className="relative">
                  <button
                    type="button"
                    onClick={() => setMenuOpen((v) => !v)}
                    aria-expanded={menuOpen}
                    aria-haspopup="menu"
                    className={`pressable inline-flex min-h-[38px] shrink-0 items-center gap-1.5 whitespace-nowrap rounded-xl border px-3 text-xs font-semibold sm:min-h-[40px] ${
                      activeTab === 'admin'
                        ? 'border-[#142620] bg-[#142620] text-white'
                        : 'border-[#DCD7CD] bg-white text-[#142620] hover:bg-[#FAF8F4]'
                    }`}
                  >
                    <Menu className="h-4 w-4 shrink-0" />
                    <span>{activeTab === 'admin' ? 'Admin' : 'Menu'}</span>
                    <ChevronDown
                      className={`h-3.5 w-3.5 shrink-0 transition-transform ${
                        menuOpen ? 'rotate-180' : ''
                      }`}
                    />
                  </button>

                  {menuOpen && (
                    <div
                      role="menu"
                      aria-label="Account menu"
                      className="absolute right-0 z-30 mt-2 w-56 origin-top-right rounded-2xl border border-[#DCD7CD] bg-white p-1.5 shadow-lg"
                    >
                      <div className="border-b border-[#EEEAE2] px-3 py-2">
                        <p className="truncate text-xs font-bold text-[#142620]">
                          {user.store_name}
                        </p>
                        <p className="truncate text-[11px] text-[#5A6B64]">{user.email}</p>
                      </div>

                      <div className="py-1">
                        {user.is_admin && (
                          <button
                            type="button"
                            role="menuitem"
                            onClick={() => {
                              setActiveTab('admin');
                              setMenuOpen(false);
                            }}
                            className={`pressable flex min-h-[40px] w-full items-center gap-2.5 rounded-xl px-3 text-left text-xs font-semibold ${
                              activeTab === 'admin'
                                ? 'bg-[#142620] text-white'
                                : 'text-[#142620] hover:bg-[#FAF8F4]'
                            }`}
                          >
                            <ShieldCheck className="h-4 w-4 shrink-0 text-[#0D7A5F]" />
                            <span>Admin Portal</span>
                          </button>
                        )}

                        <button
                          type="button"
                          role="menuitem"
                          onClick={() => {
                            setMenuOpen(false);
                            setTutorialOpen(true);
                          }}
                          className="pressable flex min-h-[40px] w-full items-center gap-2.5 rounded-xl px-3 text-left text-xs font-semibold text-[#142620] hover:bg-[#FAF8F4]"
                        >
                          <HelpCircle className="h-4 w-4 shrink-0 text-[#0D7A5F]" />
                          <span>Store Guide / Tutorial</span>
                        </button>
                        <button
                          type="button"
                          role="menuitem"
                          onClick={() => {
                            setMenuOpen(false);
                            setIssueModalOpen(true);
                          }}
                          className="pressable flex min-h-[40px] w-full items-center gap-2.5 rounded-xl px-3 text-left text-xs font-semibold text-[#142620] hover:bg-[#FAF8F4]"
                        >
                          <MessageSquareWarning className="h-4 w-4 shrink-0 text-[#C25E00]" />
                          <span>Report an issue</span>
                        </button>

                        {canInstall && (
                          <button
                            type="button"
                            role="menuitem"
                            onClick={() => {
                              setMenuOpen(false);
                              installApp();
                            }}
                            className="pressable flex min-h-[40px] w-full items-center gap-2.5 rounded-xl px-3 text-left text-xs font-semibold text-[#0D7A5F] hover:bg-[#ECFDF5]"
                          >
                            <Download className="h-4 w-4 shrink-0" />
                            <span>Install App</span>
                          </button>
                        )}
                      </div>

                      <div className="border-t border-[#EEEAE2] pt-1">
                        <button
                          type="button"
                          role="menuitem"
                          onClick={() => {
                            setMenuOpen(false);
                            handleLogout();
                          }}
                          className="pressable flex min-h-[40px] w-full items-center gap-2.5 rounded-xl px-3 text-left text-xs font-semibold text-[#B91C1C] hover:bg-red-50"
                        >
                          <LogOut className="h-4 w-4 shrink-0" />
                          <span>Sign out</span>
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            </div>

            {/* Mobile & Tablet Top Quick-Nav Strip */}
            <nav
              aria-label="Mobile Top Navigation"
              className="flex gap-1.5 overflow-x-auto border-t border-[#DCD7CD]/60 bg-[#FAF8F4]/90 px-3 py-2 lg:hidden"
            >
              {navItems.map((item) => {
                const Icon = item.icon;
                const isCurrent = activeTab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    aria-current={isCurrent ? 'page' : undefined}
                    onClick={() => setActiveTab(item.id)}
                    className={`pressable inline-flex min-h-[36px] shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full px-3 text-xs font-semibold ${
                      isCurrent
                        ? 'bg-[#142620] text-white'
                        : 'border border-[#DCD7CD] bg-white text-[#5A6B64]'
                    }`}
                  >
                    <Icon className="h-3.5 w-3.5 shrink-0" />
                    {item.label}
                  </button>
                );
              })}
            </nav>
          </header>

          {/* Main Content */}
          <main className="mx-auto max-w-7xl px-4 py-5 sm:px-6">
            {!user.is_admin && user.plan === 'trial' && !user.trial_expired && (
              <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#0D7A5F]/25 bg-[#ECFDF5] px-4 py-2.5 text-xs text-[#142620]">
                <div className="flex items-center gap-2">
                  <Clock className="h-4 w-4 shrink-0 text-[#0D7A5F]" />
                  <span>
                    <strong>7-Day Free Trial</strong> ·{' '}
                    {user.trial_days_left === 1
                      ? '1 day remaining'
                      : `${user.trial_days_left ?? 7} days remaining`}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setPlanModalOpen(true)}
                  className="pressable rounded-lg bg-[#0D7A5F] px-3 py-1.5 text-xs font-bold text-white hover:bg-[#0A624C]"
                >
                  Upgrade Plan
                </button>
              </div>
            )}

            {(!isOnline || offlineCount > 0) && (
              <div
                role="status"
                className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#C25E00]/30 bg-amber-50 px-4 py-3 text-sm text-[#142620]"
              >
                <div className="flex items-center gap-2.5">
                  <WifiOff className="h-4 w-4 shrink-0 text-[#C25E00]" />
                  <span className="font-medium">
                    {!isOnline
                      ? 'You are offline. POS sales will be saved locally and synced automatically.'
                      : `${offlineCount} offline ${offlineCount === 1 ? 'sale' : 'sales'} waiting to sync.`}
                  </span>
                </div>
                {isOnline && offlineCount > 0 && (
                  <button
                    type="button"
                    onClick={handleManualSync}
                    disabled={syncingOffline}
                    className="pressable inline-flex min-h-[36px] items-center gap-1.5 rounded-lg bg-[#0D7A5F] px-3 text-xs font-bold text-white disabled:opacity-50"
                  >
                    <RefreshCw className={`h-3.5 w-3.5 ${syncingOffline ? 'animate-spin' : ''}`} />
                    {syncingOffline ? 'Syncing...' : 'Sync now'}
                  </button>
                )}
              </div>
            )}

            <Suspense
              fallback={
                <div className="py-12 text-center text-sm font-medium text-[#5A6B64]">
                  Loading view...
                </div>
              }
            >
              {activeTab === 'dashboard' && (
                <DashboardView
                  onNavigate={(tab) => setActiveTab(tab)}
                  onQuickRestock={handleQuickRestock}
                  refreshKey={refreshKey}
                />
              )}
              {activeTab === 'pos' && (
                <PosView onSaleCompleted={bumpRefresh} refreshKey={refreshKey} />
              )}
              {activeTab === 'inventory' && (
                <InventoryView
                  onInventoryChanged={bumpRefresh}
                  refreshKey={refreshKey}
                  externalRestockProduct={restockProduct}
                  onClearExternalRestock={() => setRestockProduct(null)}
                />
              )}
              {activeTab === 'utang' && (
                <UtangView onUtangChanged={bumpRefresh} refreshKey={refreshKey} />
              )}
              {activeTab === 'services' && (
                <ServicesView refreshKey={refreshKey} onDataChanged={bumpRefresh} />
              )}
              {activeTab === 'labels' && <QrLabelsView refreshKey={refreshKey} />}
              {activeTab === 'history' && (
                <SalesHistoryView refreshKey={refreshKey} onSalesChanged={bumpRefresh} />
              )}
              {activeTab === 'admin' && user.is_admin && <AdminView />}
            </Suspense>
          </main>

          {/* Mobile Bottom Navigation */}
          <nav
            aria-label="Mobile Navigation"
            className="no-print apple-chrome fixed inset-x-0 bottom-0 z-20 border-t border-[#DCD7CD]/80 pb-[env(safe-area-inset-bottom)] lg:hidden"
          >
            <div className="grid grid-cols-5">
              {BASE_NAV_ITEMS.slice(0, 5).map((item) => {
                const Icon = item.icon;
                const isCurrent = activeTab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    aria-current={isCurrent ? 'page' : undefined}
                    onClick={() => setActiveTab(item.id)}
                    className={`pressable flex min-h-[58px] flex-col items-center justify-center gap-0.5 px-1 py-1.5 text-[11px] font-semibold ${
                      isCurrent ? 'text-[#0D7A5F]' : 'text-[#5A6B64]'
                    }`}
                  >
                    <Icon className={`h-5 w-5 ${isCurrent ? 'text-[#0D7A5F]' : 'text-[#7C8B85]'}`} />
                    <span className="truncate">{item.label}</span>
                  </button>
                );
              })}
            </div>
          </nav>

          <ReportIssueModal open={issueModalOpen} onClose={() => setIssueModalOpen(false)} />
          <TutorialModal
            open={tutorialOpen}
            storeName={user.store_name}
            onClose={() => {
              try {
                localStorage.setItem(`tindahan_tutorial_seen_${user.id}`, '1');
              } catch {
                // Ignore storage access errors
              }
              setTutorialOpen(false);
            }}
            onNavigate={(tab) => setActiveTab(tab)}
          />
          <PlanModal
            user={user}
            open={
              !user.is_admin &&
              (Boolean(user.needs_plan_selection) || Boolean(user.trial_expired) || planModalOpen)
            }
            required={!user.is_admin && (Boolean(user.needs_plan_selection) || Boolean(user.trial_expired))}
            onClose={() => setPlanModalOpen(false)}
            onPlanSelected={(updatedUser) => {
              setUser(updatedUser);
              setPlanModalOpen(false);
              bumpRefresh();
            }}
            onLogout={handleLogout}
          />
        </div>
      </MotionConfig>
    </ErrorBoundary>
  );
}

export default App;
