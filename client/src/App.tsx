import { Component, useEffect, useState, type ErrorInfo, type ReactNode } from 'react';
import { MotionConfig } from 'motion/react';
import {
  LayoutDashboard,
  ScanBarcode,
  Boxes,
  BookOpen,
  QrCode,
  Receipt,
  Store,
  LogOut,
  ShieldCheck,
  MessageSquareWarning,
} from 'lucide-react';
import { api } from './api';
import type { AuthUser, Product } from './types';
import { AuthView } from './components/AuthView';
import { LandingView } from './components/LandingView';
import { AdminView } from './components/AdminView';
import { ReportIssueModal } from './components/ReportIssueModal';
import { DashboardView } from './components/DashboardView';
import { PosView } from './components/PosView';
import { InventoryView } from './components/InventoryView';
import { UtangView } from './components/UtangView';
import { QrLabelsView } from './components/QrLabelsView';
import { SalesHistoryView } from './components/SalesHistoryView';

type TabId = 'dashboard' | 'pos' | 'inventory' | 'utang' | 'labels' | 'history' | 'admin';

const BASE_NAV_ITEMS: { id: TabId; label: string; icon: typeof LayoutDashboard }[] = [
  { id: 'dashboard', label: 'Ledger', icon: LayoutDashboard },
  { id: 'pos', label: 'POS Scan', icon: ScanBarcode },
  { id: 'inventory', label: 'Inventory', icon: Boxes },
  { id: 'utang', label: 'Utang', icon: BookOpen },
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
  const [authScreen, setAuthScreen] = useState<'login' | 'register' | null>(null);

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

  const bumpRefresh = () => setRefreshKey((k) => k + 1);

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

  const navItems = user.is_admin
    ? [...BASE_NAV_ITEMS, { id: 'admin' as const, label: 'Admin', icon: ShieldCheck }]
    : BASE_NAV_ITEMS;

  return (
    <ErrorBoundary>
      <MotionConfig reducedMotion="user">
        <div className="min-h-dvh bg-[#F6F4EF] pb-28 text-[#142620] md:pb-10">
          {/* Top Header */}
          <header className="no-print apple-chrome sticky top-0 z-20 border-b border-[#DCD7CD]/80">
            <div className="mx-auto flex max-w-7xl items-center justify-between gap-2 px-4 py-3 sm:px-6">
              <div className="flex min-w-0 items-center gap-3">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#0D7A5F] text-white">
                  <Store className="h-5 w-5" />
                </div>
                <div className="min-w-0">
                  <h1 className="truncate text-base font-extrabold tracking-tight text-[#142620]">
                    {user.store_name}
                  </h1>
                  <p className="truncate text-xs text-[#5A6B64]">{user.email}</p>
                </div>
              </div>

              {/* Desktop Navigation + Sign Out */}
              <div className="flex items-center gap-2">
                <nav aria-label="Primary" className="hidden items-center gap-1 md:flex">
                  {navItems.map((item) => {
                    const Icon = item.icon;
                    const isCurrent = activeTab === item.id;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        aria-current={isCurrent ? 'page' : undefined}
                        onClick={() => setActiveTab(item.id)}
                        className={`pressable inline-flex min-h-[40px] items-center gap-2 rounded-xl px-3.5 text-sm font-semibold ${
                          isCurrent
                            ? 'bg-[#142620] text-white'
                            : 'text-[#5A6B64] hover:bg-[#EAE6DD] hover:text-[#142620]'
                        }`}
                      >
                        <Icon className="h-4 w-4" />
                        {item.label}
                      </button>
                    );
                  })}
                </nav>

                <button
                  type="button"
                  onClick={() => setIssueModalOpen(true)}
                  title="Report an issue"
                  aria-label="Report an issue"
                  className="pressable inline-flex min-h-[40px] shrink-0 items-center gap-1.5 rounded-xl border border-[#DCD7CD] bg-white px-2.5 text-xs font-semibold text-[#5A6B64] hover:text-[#142620] sm:px-3"
                >
                  <MessageSquareWarning className="h-4 w-4 text-[#C25E00]" />
                  <span className="hidden sm:inline">Report</span>
                </button>

                <button
                  type="button"
                  onClick={handleLogout}
                  title="Sign out"
                  aria-label="Sign out"
                  className="pressable inline-flex min-h-[40px] shrink-0 items-center gap-1.5 rounded-xl border border-[#DCD7CD] bg-white px-2.5 text-xs font-semibold text-[#5A6B64] hover:text-[#142620] sm:px-3"
                >
                  <LogOut className="h-4 w-4" />
                  <span className="hidden sm:inline">Sign out</span>
                </button>
              </div>
            </div>
          </header>

          {/* Main Content */}
          <main className="mx-auto max-w-7xl px-4 py-5 sm:px-6">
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
            {activeTab === 'labels' && <QrLabelsView refreshKey={refreshKey} />}
            {activeTab === 'history' && (
              <SalesHistoryView refreshKey={refreshKey} onSalesChanged={bumpRefresh} />
            )}
            {activeTab === 'admin' && user.is_admin && <AdminView />}
          </main>

          {/* Mobile Bottom Navigation */}
          <nav
            aria-label="Mobile Navigation"
            className="no-print apple-chrome fixed inset-x-0 bottom-0 z-20 border-t border-[#DCD7CD]/80 pb-[env(safe-area-inset-bottom)] md:hidden"
          >
            <div className={`grid ${user.is_admin ? 'grid-cols-7' : 'grid-cols-6'}`}>
              {navItems.map((item) => {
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
        </div>
      </MotionConfig>
    </ErrorBoundary>
  );
}

export default App;
