import { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import { Html5Qrcode } from 'html5-qrcode';
import { AnimatePresence, motion, type PanInfo } from 'motion/react';
import {
  ScanBarcode,
  Search,
  ShoppingBag,
  Plus,
  Minus,
  Trash2,
  Banknote,
  BookOpen,
  CheckCircle2,
  Camera,
  ImageUp,
  Keyboard,
  AlertTriangle,
  ChevronUp,
  X,
  Smartphone,
  WifiOff,
  Printer,
  Share2,
  Star,
} from 'lucide-react';
import { api } from '../api';
import { enqueueOfflineSale, getProductsCache, saveProductsCache } from '../offlineQueue';
import { CATEGORIES, formatPeso, type CartItem, type Product } from '../types';
import { Modal } from './Modal';

interface PosViewProps {
  onSaleCompleted: () => void;
  refreshKey: number;
}

const QTY_MULTIPLIERS = [1, 2, 5, 10] as const;

function playFeedback() {
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.value = 1046.5;
    gain.gain.value = 0.11;
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.09);
  } catch {
    // ignore audio errors
  }
  if (navigator.vibrate) {
    navigator.vibrate(55);
  }
}

export function PosView({ onSaleCompleted, refreshKey }: PosViewProps) {
  const [products, setProducts] = useState<Product[]>([]);
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState<string>('All');
  const [tapMultiplier, setTapMultiplier] = useState<number>(1);
  const [cart, setCart] = useState<CartItem[]>([]);
  const [knownCustomers, setKnownCustomers] = useState<string[]>([]);

  // Inline camera scanner state
  const [scannerActive, setScannerActive] = useState(false);
  const [cameraReady, setCameraReady] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [manualQuery, setManualQuery] = useState('');
  const [lastScanMsg, setLastScanMsg] = useState<string | null>(null);
  const readerId = `pos-inline-qr-${useId().replace(/:/g, '')}`;
  const scannerRef = useRef<Html5Qrcode | null>(null);
  const lastCodeRef = useRef<{ code: string; time: number }>({ code: '', time: 0 });

  // Mobile draggable basket sheet
  const [sheetOpen, setSheetOpen] = useState(false);

  // Checkout modal
  const [checkoutOpen, setCheckoutOpen] = useState(false);
  const [paymentType, setPaymentType] = useState<'cash' | 'utang' | 'gcash' | 'maya'>('cash');
  const [paymentRef, setPaymentRef] = useState('');
  const [cashReceived, setCashReceived] = useState('');
  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [utangNotes, setUtangNotes] = useState('');
  const [utangDueDate, setUtangDueDate] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [receiptOpen, setReceiptOpen] = useState(false);
  const [receiptCopied, setReceiptCopied] = useState(false);
  const [successReceipt, setSuccessReceipt] = useState<{
    id: number;
    total: number;
    change: number;
    paymentType: 'cash' | 'utang' | 'gcash' | 'maya';
    paymentRef?: string | null;
    customerName?: string | null;
    items: { name: string; qty: number; price: number; subtotal: number }[];
    offline?: boolean;
  } | null>(null);

  const loadProducts = useCallback(() => {
    api
      .getProducts()
      .then((list) => {
        setProducts(list);
        saveProductsCache(list);
      })
      .catch((e) => {
        const cached = getProductsCache();
        if (cached.length > 0) {
          setProducts(cached);
        } else {
          setErrorMsg(e.message);
        }
      });
    api
      .getUtang()
      .then((list) => {
        setKnownCustomers(Array.from(new Set(list.map((u) => u.customer_name).filter(Boolean))));
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    loadProducts();
  }, [loadProducts, refreshKey]);

  const pinnedProducts = useMemo(
    () => products.filter((p) => p.is_pinned === 1 && p.stock_qty > 0).slice(0, 12),
    [products]
  );

  const filteredProducts = useMemo(() => {
    return products.filter((p) => {
      const matchCat = category === 'All' || p.category === category;
      const q = search.trim().toLowerCase();
      const matchSearch =
        !q ||
        p.name.toLowerCase().includes(q) ||
        p.category.toLowerCase().includes(q) ||
        (p.barcode && p.barcode.toLowerCase().includes(q)) ||
        (p.alt_barcodes && p.alt_barcodes.some((b) => b.toLowerCase().includes(q)));
      return matchCat && matchSearch;
    });
  }, [products, category, search]);

  // Quick search suggestions inside scanner fallback when camera is unavailable or user types a name
  const fallbackMatches = useMemo(() => {
    const q = manualQuery.trim().toLowerCase();
    if (!q) return [];
    return products
      .filter(
        (p) =>
          p.name.toLowerCase().includes(q) ||
          (p.barcode && p.barcode.toLowerCase().includes(q))
      )
      .slice(0, 5);
  }, [products, manualQuery]);

  const addToCart = useCallback((product: Product, qtyToAdd = 1, withFeedback = true) => {
    if (product.stock_qty <= 0) {
      setErrorMsg(`${product.name} is out of stock.`);
      return false;
    }
    setErrorMsg(null);
    let added = false;
    setCart((prev) => {
      const existing = prev.find((c) => c.product.id === product.id);
      if (existing) {
        const targetQty = existing.qty + qtyToAdd;
        if (targetQty > product.stock_qty) {
          const remaining = product.stock_qty - existing.qty;
          if (remaining <= 0) {
            setErrorMsg(`Only ${product.stock_qty} ${product.unit} available for ${product.name}.`);
            return prev;
          }
          added = true;
          return prev.map((c) =>
            c.product.id === product.id ? { ...c, qty: product.stock_qty } : c
          );
        }
        added = true;
        return prev.map((c) =>
          c.product.id === product.id ? { ...c, qty: targetQty } : c
        );
      }
      const clamped = Math.min(qtyToAdd, product.stock_qty);
      added = true;
      return [{ product, qty: clamped }, ...prev];
    });
    if (added && withFeedback) playFeedback();
    return added;
  }, []);

  const setExactCartQty = (productId: number, rawQty: number) => {
    const parsed = Math.floor(rawQty);
    if (!Number.isFinite(parsed) || parsed <= 0) {
      setCart((prev) => prev.filter((c) => c.product.id !== productId));
      return;
    }
    setCart((prev) =>
      prev.map((c) => {
        if (c.product.id !== productId) return c;
        if (parsed > c.product.stock_qty) {
          setErrorMsg(`Max stock reached (${c.product.stock_qty}) for ${c.product.name}.`);
          return { ...c, qty: c.product.stock_qty };
        }
        setErrorMsg(null);
        return { ...c, qty: parsed };
      })
    );
  };

  const updateCartQty = (productId: number, delta: number) => {
    setCart((prev) =>
      prev
        .map((c) => {
          if (c.product.id !== productId) return c;
          const nextQty = c.qty + delta;
          if (nextQty <= 0) return null;
          if (nextQty > c.product.stock_qty) {
            setErrorMsg(`Max stock reached (${c.product.stock_qty}) for ${c.product.name}.`);
            return c;
          }
          setErrorMsg(null);
          return { ...c, qty: nextQty };
        })
        .filter((x): x is CartItem => x !== null)
    );
  };

  const handleBarcodeDetected = useCallback(
    async (code: string) => {
      const localMatch = products.find((p) => p.barcode === code);
      if (localMatch) {
        addToCart(localMatch, 1, true);
        setLastScanMsg(`Added ${localMatch.name} (${formatPeso(localMatch.selling_price)})`);
        return;
      }
      try {
        const fetched = await api.getProductByBarcode(code);
        addToCart(fetched, 1, true);
        setLastScanMsg(`Added ${fetched.name} (${formatPeso(fetched.selling_price)})`);
      } catch {
        setLastScanMsg(`Not found: ${code}`);
      }
    },
    [products, addToCart]
  );

  // Inline camera lifecycle
  useEffect(() => {
    if (!scannerActive) return;

    let cancelled = false;
    setCameraError(null);
    setCameraReady(false);

    const start = async () => {
      try {
        const qr = new Html5Qrcode(readerId);
        scannerRef.current = qr;
        await qr.start(
          { facingMode: 'environment' },
          { fps: 12, qrbox: { width: 240, height: 150 }, aspectRatio: 1.5 },
          (decoded) => {
            if (cancelled) return;
            const now = Date.now();
            if (lastCodeRef.current.code === decoded && now - lastCodeRef.current.time < 1500) {
              return;
            }
            lastCodeRef.current = { code: decoded, time: now };
            handleBarcodeDetected(decoded.trim());
          },
          () => {}
        );
        if (!cancelled) setCameraReady(true);
      } catch (err) {
        if (!cancelled) {
          const msg = err instanceof Error ? err.message : String(err);
          setCameraError(
            msg.includes('NotAllowedError') || msg.includes('Permission')
              ? 'Camera permission denied. Search by product name or type a barcode below.'
              : 'Camera unavailable on this device. Search by product name, type a barcode, or scan a photo below.'
          );
        }
      }
    };

    const timer = setTimeout(start, 100);
    return () => {
      cancelled = true;
      clearTimeout(timer);
      const qr = scannerRef.current;
      scannerRef.current = null;
      if (qr) {
        qr.stop()
          .then(() => qr.clear())
          .catch(() => {});
      }
    };
  }, [scannerActive, readerId, handleBarcodeDetected]);

  const handleImageScan = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const qr = scannerRef.current ?? new Html5Qrcode(readerId);
      const result = await qr.scanFile(file, true);
      handleBarcodeDetected(result.trim());
    } catch {
      setCameraError('Could not read a barcode or QR code from that photo.');
    } finally {
      e.target.value = '';
    }
  };

  const handleManualSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const query = manualQuery.trim();
    if (!query) return;
    const exactBarcode = products.find((p) => p.barcode === query);
    if (exactBarcode) {
      addToCart(exactBarcode, 1, true);
      setLastScanMsg(`Added ${exactBarcode.name}`);
      setManualQuery('');
      return;
    }
    if (fallbackMatches.length > 0) {
      const top = fallbackMatches[0];
      addToCart(top, 1, true);
      setLastScanMsg(`Added ${top.name}`);
      setManualQuery('');
      return;
    }
    handleBarcodeDetected(query);
    setManualQuery('');
  };

  const handleSearchKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter' && search.trim()) {
      e.preventDefault();
      const q = search.trim();
      const exact = products.find((p) => p.barcode === q);
      const target = exact || filteredProducts[0];
      if (target && target.stock_qty > 0) {
        addToCart(target, tapMultiplier, true);
        setSearch('');
      }
    }
  };

  const totalAmount = useMemo(
    () => cart.reduce((sum, item) => sum + item.product.selling_price * item.qty, 0),
    [cart]
  );
  const totalItems = useMemo(() => cart.reduce((sum, item) => sum + item.qty, 0), [cart]);

  const cashNum = Number(cashReceived) || 0;
  const changeAmount = Math.max(0, cashNum - totalAmount);

  const openCheckout = () => {
    setErrorMsg(null);
    setSheetOpen(false);
    setPaymentType('cash');
    setPaymentRef('');
    setCashReceived(String(Math.ceil(totalAmount)));
    setCustomerName('');
    setCustomerPhone('');
    setUtangNotes('');
    setUtangDueDate('');
    setCheckoutOpen(true);
  };

  const handleCompleteSale = async (e: React.FormEvent) => {
    e.preventDefault();
    if (cart.length === 0) return;
    setSubmitting(true);
    setErrorMsg(null);

    const receiptItems = cart.map((c) => ({
      name: c.product.name,
      qty: c.qty,
      price: c.product.selling_price,
      subtotal: c.product.selling_price * c.qty,
    }));

    const payload = {
      items: cart.map((c) => ({ product_id: c.product.id, qty: c.qty })),
      payment_type: paymentType,
      cash_received: paymentType === 'cash' ? cashNum : 0,
      payment_ref:
        paymentType === 'gcash' || paymentType === 'maya'
          ? paymentRef.trim() || undefined
          : undefined,
      customer_name: paymentType === 'utang' ? customerName : undefined,
      customer_phone: paymentType === 'utang' ? customerPhone : undefined,
      notes: paymentType === 'utang' ? utangNotes : undefined,
      due_date: paymentType === 'utang' && utangDueDate ? utangDueDate : undefined,
    };

    const finishOffline = () => {
      enqueueOfflineSale(payload, totalAmount);
      window.dispatchEvent(new Event('offline-queue-updated'));
      const updatedCache = getProductsCache();
      if (updatedCache.length > 0) setProducts(updatedCache);
      playFeedback();
      setCart([]);
      setTapMultiplier(1);
      setCheckoutOpen(false);
      setSuccessReceipt({
        id: Date.now(),
        total: totalAmount,
        change: paymentType === 'cash' ? changeAmount : 0,
        paymentType,
        paymentRef: payload.payment_ref || null,
        customerName: payload.customer_name || null,
        items: receiptItems,
        offline: true,
      });
      window.scrollTo({ top: 0, behavior: 'smooth' });
    };

    if (!navigator.onLine) {
      finishOffline();
      setSubmitting(false);
      return;
    }

    try {
      const sale = await api.createSale(payload);

      playFeedback();
      setCart([]);
      setTapMultiplier(1);
      setCheckoutOpen(false);
      setSuccessReceipt({
        id: sale.id,
        total: sale.total_amount,
        change: sale.change_amount,
        paymentType: sale.payment_type,
        paymentRef: sale.payment_ref || null,
        customerName: sale.customer_name || null,
        items: receiptItems,
      });
      loadProducts();
      onSaleCompleted();
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Checkout failed';
      if (!navigator.onLine || err instanceof TypeError || /failed to fetch|network/i.test(msg)) {
        finishOffline();
      } else {
        setErrorMsg(msg);
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleSheetDragEnd = (_: MouseEvent | TouchEvent | PointerEvent, info: PanInfo) => {
    const projectedY = info.offset.y + info.velocity.y * 0.25;
    if (projectedY > 110) {
      setSheetOpen(false);
    }
  };

  const renderBasketList = () => (
    <>
      {cart.length === 0 ? (
        <div className="py-10 text-center text-sm text-[#5A6B64]">
          Search or tap products to add them to this transaction.
        </div>
      ) : (
        <ul className="divide-y divide-[#EEEAE2]">
          {cart.map(({ product, qty }) => (
            <li
              key={product.id}
              className="flex items-center justify-between gap-2 py-2.5"
            >
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-semibold text-[#142620]">{product.name}</p>
                  <p className="tabular-nums text-xs text-[#5A6B64]">
                    {formatPeso(product.selling_price)} each ·{' '}
                    <strong className="text-[#142620]">
                      {formatPeso(product.selling_price * qty)}
                    </strong>
                  </p>
                </div>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => updateCartQty(product.id, -1)}
                    aria-label={`Decrease ${product.name}`}
                    className="pressable inline-flex h-9 w-9 items-center justify-center rounded-lg border border-[#DCD7CD] bg-[#FAF8F4] text-[#142620]"
                  >
                    <Minus className="h-4 w-4" />
                  </button>
                  <input
                    type="number"
                    min={1}
                    max={product.stock_qty}
                    inputMode="numeric"
                    aria-label={`Quantity for ${product.name}`}
                    value={qty}
                    onChange={(e) => setExactCartQty(product.id, Number(e.target.value))}
                    className="tabular-nums h-9 w-11 rounded-lg border border-[#DCD7CD] bg-white text-center text-sm font-bold text-[#142620] focus:border-[#0D7A5F] focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => updateCartQty(product.id, 1)}
                    aria-label={`Increase ${product.name}`}
                    className="pressable inline-flex h-9 w-9 items-center justify-center rounded-lg border border-[#DCD7CD] bg-[#FAF8F4] text-[#142620]"
                  >
                    <Plus className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => updateCartQty(product.id, -qty)}
                    aria-label={`Remove ${product.name}`}
                    className="pressable inline-flex h-9 w-9 items-center justify-center rounded-lg text-[#7C8B85] hover:bg-red-50 hover:text-[#B91C1C]"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </li>
            ))}
        </ul>
      )}
    </>
  );

  return (
    <div className="grid gap-6 lg:grid-cols-12">
      {/* Left: Search, Inline Scanner & Product Grid */}
      <div className="min-w-0 space-y-3.5 lg:col-span-7 xl:col-span-8">
        <AnimatePresence>
          {successReceipt && (
            <motion.div
              initial={{ opacity: 0, y: -10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              transition={{ type: 'spring', bounce: 0, duration: 0.3 }}
              role="status"
              aria-live="polite"
              className="flex flex-col gap-3 rounded-2xl border border-[#0D7A5F]/25 bg-[#ECFDF5] p-3.5 text-[#142620] sm:flex-row sm:items-center sm:justify-between sm:p-4"
            >
              <div className="flex min-w-0 items-center gap-3">
                <CheckCircle2 className="h-5 w-5 shrink-0 text-[#0D7A5F]" />
                <div className="min-w-0">
                  <p className="flex items-center gap-1.5 text-sm font-bold">
                    {successReceipt.offline && <WifiOff className="h-4 w-4 text-[#C25E00]" />}
                    {successReceipt.offline
                      ? `Saved offline (${successReceipt.paymentType.toUpperCase()}) · Pending sync`
                      : `Sale #${successReceipt.id} complete (${successReceipt.paymentType.toUpperCase()})`}
                  </p>
                  <p className="tabular-nums text-xs text-[#5A6B64]">
                    Total {formatPeso(successReceipt.total)}
                    {successReceipt.paymentType === 'cash' &&
                      ` · Change ${formatPeso(successReceipt.change)}`}
                  </p>
                </div>
              </div>
              <div className="flex flex-wrap shrink-0 items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setReceiptCopied(false);
                    setReceiptOpen(true);
                  }}
                  className="pressable inline-flex min-h-[36px] items-center gap-1 rounded-lg border border-[#DCD7CD] bg-white px-3 text-xs font-semibold text-[#142620]"
                >
                  <Printer className="h-3.5 w-3.5 text-[#0D7A5F]" />
                  Receipt
                </button>
                {!successReceipt.offline && (
                  <button
                    type="button"
                    onClick={async () => {
                      try {
                        await api.cancelSale(successReceipt.id, 'Undone at counter');
                        setSuccessReceipt(null);
                        loadProducts();
                        onSaleCompleted();
                      } catch (err) {
                        setErrorMsg(err instanceof Error ? err.message : 'Cancel failed');
                      }
                    }}
                    className="pressable min-h-[36px] rounded-lg border border-[#B91C1C]/30 bg-white px-3 text-xs font-semibold text-[#B91C1C]"
                  >
                    Undo / Cancel
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setSuccessReceipt(null)}
                  className="pressable min-h-[36px] rounded-lg px-3 text-xs font-semibold text-[#0D7A5F] hover:bg-white/60"
                >
                  Done
                </button>
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {errorMsg && (
          <div
            role="alert"
            className="rounded-xl border border-[#B91C1C]/30 bg-red-50 px-4 py-3 text-sm text-[#B91C1C]"
          >
            {errorMsg}
          </div>
        )}

        {/* Quick-Tap Tingi Favorites (MVP 3) */}
        {pinnedProducts.length > 0 && (
          <section aria-label="Quick Tap Favorites" className="rounded-2xl border border-[#DCD7CD] bg-white p-3">
            <div className="mb-2 flex items-center gap-1.5 text-xs font-bold text-[#142620]">
              <Star className="h-3.5 w-3.5 fill-amber-400 text-amber-500" />
              Quick Tap (Tingi Favorites)
            </div>
            <div className="flex gap-2 overflow-x-auto pb-1">
              {pinnedProducts.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => addToCart(p, tapMultiplier, true)}
                  className="pressable flex min-w-[112px] shrink-0 flex-col items-start rounded-xl border border-[#DCD7CD] bg-[#FAF8F4] px-3 py-2 text-left hover:border-[#0D7A5F] hover:bg-[#ECFDF5]"
                >
                  <span className="w-full truncate text-xs font-bold text-[#142620]">{p.name}</span>
                  <span className="tabular-nums mt-0.5 text-xs font-extrabold text-[#0D7A5F]">
                    {formatPeso(p.selling_price)}
                  </span>
                </button>
              ))}
            </div>
          </section>
        )}

        {/* Top Search & Camera Toggle */}
        <div className="flex min-w-0 gap-2">
          <search className="relative min-w-0 flex-1">
            <label htmlFor="pos-search" className="sr-only">
              Search products or barcode
            </label>
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#5A6B64]" />
            <input
              id="pos-search"
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              onKeyDown={handleSearchKeyDown}
              placeholder="Search name or barcode..."
              className="min-h-[48px] w-full min-w-0 rounded-xl border border-[#DCD7CD] bg-white pl-10 pr-9 text-sm text-[#142620] placeholder:text-[#7C8B85] focus:border-[#0D7A5F] focus:outline-none"
            />
            {search && (
              <button
                type="button"
                onClick={() => setSearch('')}
                aria-label="Clear search"
                className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-lg p-1 text-[#7C8B85] hover:bg-[#F6F4EF] hover:text-[#142620]"
              >
                <X className="h-4 w-4" />
              </button>
            )}
          </search>
          <button
            type="button"
            onClick={() => {
              setLastScanMsg(null);
              setScannerActive((v) => !v);
            }}
            aria-expanded={scannerActive}
            className={`pressable inline-flex min-h-[48px] shrink-0 items-center gap-2 rounded-xl px-4 text-sm font-bold ${
              scannerActive
                ? 'bg-[#142620] text-white'
                : 'bg-[#0D7A5F] text-white hover:bg-[#0A624C]'
            }`}
          >
            <ScanBarcode className="h-5 w-5" />
            <span>{scannerActive ? 'Hide Camera' : 'Scan'}</span>
          </button>
        </div>

        {/* Inline Live Camera Scanner + Search Fallback */}
        <AnimatePresence>
          {scannerActive && (
            <motion.section
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: 'auto' }}
              exit={{ opacity: 0, height: 0 }}
              transition={{ type: 'spring', bounce: 0, duration: 0.3 }}
              className="overflow-hidden"
            >
              <div className="space-y-3 rounded-2xl border border-[#DCD7CD] bg-white p-4">
                <div className="flex items-center justify-between">
                  <span className="flex items-center gap-2 text-sm font-bold text-[#142620]">
                    <Camera className="h-4 w-4 text-[#0D7A5F]" />
                    Phone Scanner &amp; Quick Search
                  </span>
                  <button
                    type="button"
                    onClick={() => setScannerActive(false)}
                    aria-label="Close scanner"
                    className="pressable inline-flex h-8 w-8 items-center justify-center rounded-lg text-[#5A6B64] hover:bg-[#F6F4EF]"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>

                {!cameraError && (
                  <div className="relative overflow-hidden rounded-xl bg-[#142620]">
                    <div id={readerId} className="min-h-[190px] w-full" />
                    {!cameraReady && (
                      <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-[#142620]/90 text-white">
                        <Camera className="h-7 w-7 animate-pulse text-[#34D399]" />
                        <p className="text-xs font-medium">Starting rear camera...</p>
                      </div>
                    )}
                  </div>
                )}

                {lastScanMsg && (
                  <div
                    role="status"
                    aria-live="polite"
                    className="flex items-center gap-2 rounded-xl bg-[#ECFDF5] px-3.5 py-2 text-xs font-semibold text-[#0D7A5F]"
                  >
                    <CheckCircle2 className="h-4 w-4 shrink-0" />
                    <span>{lastScanMsg}</span>
                  </div>
                )}

                {cameraError && (
                  <div className="flex items-start gap-2 rounded-xl bg-amber-50 p-3 text-xs text-[#C25E00]">
                    <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                    <span>{cameraError}</span>
                  </div>
                )}

                {/* Search by product name OR type barcode when camera is unavailable */}
                <div className="space-y-2">
                  <div className="flex flex-col gap-2 sm:flex-row">
                    <form onSubmit={handleManualSubmit} className="flex flex-1 gap-2">
                      <label htmlFor="pos-manual-code" className="sr-only">
                        Search product name or enter barcode
                      </label>
                      <div className="relative flex-1">
                        <Keyboard className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#7C8B85]" />
                        <input
                          id="pos-manual-code"
                          type="text"
                          value={manualQuery}
                          onChange={(e) => setManualQuery(e.target.value)}
                          placeholder="Search product name or type barcode..."
                          autoCorrect="off"
                          autoCapitalize="none"
                          spellCheck={false}
                          className="min-h-[44px] w-full rounded-xl border border-[#DCD7CD] pl-9 pr-3 text-sm"
                        />
                      </div>
                      <button
                        type="submit"
                        className="pressable min-h-[44px] rounded-xl bg-[#142620] px-4 text-xs font-bold text-white"
                      >
                        Add
                      </button>
                    </form>

                    <label className="pressable inline-flex min-h-[44px] cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-[#DCD7CD] bg-[#FAF8F4] px-3.5 text-xs font-semibold text-[#142620]">
                      <ImageUp className="h-4 w-4" />
                      <span>Scan Photo</span>
                      <input
                        type="file"
                        accept="image/*"
                        onChange={handleImageScan}
                        className="sr-only"
                      />
                    </label>
                  </div>

                  {/* Live clickable search matches inside scanner panel */}
                  {fallbackMatches.length > 0 && (
                    <ul className="divide-y divide-[#EEEAE2] rounded-xl border border-[#DCD7CD] bg-[#FAF8F4]">
                      {fallbackMatches.map((item) => (
                        <li key={item.id}>
                          <button
                            type="button"
                            disabled={item.stock_qty <= 0}
                            onClick={() => {
                              addToCart(item, tapMultiplier, true);
                              setLastScanMsg(`Added ${tapMultiplier}× ${item.name}`);
                              setManualQuery('');
                            }}
                            className="pressable flex w-full items-center justify-between px-3.5 py-2.5 text-left text-xs hover:bg-white disabled:opacity-50"
                          >
                            <span className="font-semibold text-[#142620]">
                              {item.name}{' '}
                              <span className="font-normal text-[#5A6B64]">({item.stock_qty} left)</span>
                            </span>
                            <span className="tabular-nums font-bold text-[#0D7A5F]">
                              + Add {formatPeso(item.selling_price)}
                            </span>
                          </button>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              </div>
            </motion.section>
          )}
        </AnimatePresence>

        {/* Category Pills + Tap Multiplier Bar */}
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex w-full gap-1.5 overflow-x-auto pb-1 sm:flex-1">
            {CATEGORIES.map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setCategory(cat)}
                className={`pressable min-h-[36px] shrink-0 rounded-full px-3.5 text-xs font-semibold ${
                  category === cat
                    ? 'bg-[#142620] text-white'
                    : 'border border-[#DCD7CD] bg-white text-[#5A6B64] hover:text-[#142620]'
                }`}
              >
                {cat}
              </button>
            ))}
          </div>

          <div className="flex shrink-0 items-center gap-1.5">
            <span className="text-[11px] font-semibold text-[#5A6B64]">Tap adds:</span>
            <div className="inline-flex rounded-lg border border-[#DCD7CD] bg-white p-0.5">
              {QTY_MULTIPLIERS.map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => setTapMultiplier(m)}
                  className={`pressable tabular-nums min-h-[32px] rounded-md px-2.5 text-xs font-bold ${
                    tapMultiplier === m
                      ? 'bg-[#0D7A5F] text-white'
                      : 'text-[#5A6B64] hover:text-[#142620]'
                  }`}
                >
                  ×{m}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Product Grid */}
        {filteredProducts.length === 0 ? (
          <div className="rounded-2xl border border-[#DCD7CD] bg-white p-8 text-center text-sm text-[#5A6B64]">
            No products match &ldquo;{search}&rdquo;.{' '}
            <button
              type="button"
              onClick={() => {
                setSearch('');
                setCategory('All');
              }}
              className="font-semibold text-[#0D7A5F] underline"
            >
              Reset filters
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 xl:grid-cols-4">
            {filteredProducts.map((product) => {
              const outOfStock = product.stock_qty <= 0;
              const lowStock =
                product.stock_qty > 0 && product.stock_qty <= product.low_stock_threshold;
              const inCart = cart.find((c) => c.product.id === product.id)?.qty ?? 0;

              return (
                <div
                  key={product.id}
                  className={`relative flex min-h-[118px] flex-col justify-between rounded-2xl border p-3.5 transition ${
                    outOfStock
                      ? 'border-[#E3DFD7] bg-[#EFECE5]/70 opacity-55'
                      : inCart > 0
                        ? 'border-[#0D7A5F] bg-white ring-1 ring-[#0D7A5F]/20'
                        : 'border-[#DCD7CD] bg-white hover:border-[#0D7A5F]/60'
                  }`}
                >
                  <button
                    type="button"
                    disabled={outOfStock}
                    onClick={() => addToCart(product, tapMultiplier, true)}
                    className="pressable flex flex-1 flex-col justify-between text-left disabled:cursor-not-allowed"
                  >
                    <div className="pr-2">
                      <h3 className="line-clamp-2 text-sm font-bold leading-snug text-[#142620]">
                        {product.name}
                      </h3>
                      <p className="mt-0.5 text-[11px] text-[#5A6B64]">{product.unit}</p>
                    </div>

                    <div className="mt-2.5 flex items-baseline justify-between gap-2">
                      <span className="tabular-nums text-base font-extrabold tracking-tight text-[#0D7A5F]">
                        {formatPeso(product.selling_price)}
                      </span>
                      <span
                        className={`tabular-nums text-[11px] font-semibold ${
                          outOfStock
                            ? 'text-[#B91C1C]'
                            : lowStock
                              ? 'text-[#C25E00]'
                              : 'text-[#7C8B85]'
                        }`}
                      >
                        {outOfStock ? 'Out' : `${product.stock_qty} left`}
                      </span>
                    </div>
                  </button>

                  {/* Inline quick stepper once item is in basket */}
                  {inCart > 0 && (
                    <div className="mt-2.5 flex items-center justify-between gap-1 border-t border-[#EEEAE2] pt-2">
                      <button
                        type="button"
                        onClick={() => updateCartQty(product.id, -1)}
                        aria-label={`Remove one ${product.name}`}
                        className="pressable inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[#DCD7CD] bg-[#FAF8F4] text-[#142620]"
                      >
                        <Minus className="h-3.5 w-3.5" />
                      </button>
                      <span className="tabular-nums text-xs font-extrabold text-[#0D7A5F]">
                        {inCart} in basket
                      </span>
                      <button
                        type="button"
                        onClick={() => updateCartQty(product.id, 1)}
                        aria-label={`Add one ${product.name}`}
                        className="pressable inline-flex h-8 w-8 items-center justify-center rounded-lg bg-[#0D7A5F] text-white"
                      >
                        <Plus className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Desktop Sticky Basket */}
      <aside className="hidden lg:col-span-5 lg:block xl:col-span-4">
        <div className="sticky top-20 rounded-2xl border border-[#DCD7CD] bg-white p-5">
          <div className="flex items-center justify-between border-b border-[#EEEAE2] pb-3.5">
            <h2 className="flex items-center gap-2 text-base font-bold text-[#142620]">
              <ShoppingBag className="h-5 w-5 text-[#0D7A5F]" />
              Basket ({totalItems})
            </h2>
            {cart.length > 0 && (
              <button
                type="button"
                onClick={() => setCart([])}
                className="pressable text-xs font-semibold text-[#B91C1C] hover:underline"
              >
                Clear all
              </button>
            )}
          </div>

          <div className="max-h-[48vh] overflow-y-auto">{renderBasketList()}</div>

          <div className="mt-4 border-t border-[#EEEAE2] pt-4">
            <div className="flex items-baseline justify-between">
              <span className="text-sm font-medium text-[#5A6B64]">
                Total ({cart.length} product{cart.length === 1 ? '' : 's'})
              </span>
              <span className="tabular-nums text-2xl font-extrabold tracking-tight text-[#142620]">
                {formatPeso(totalAmount)}
              </span>
            </div>

            <button
              type="button"
              disabled={cart.length === 0}
              onClick={openCheckout}
              className="pressable mt-4 min-h-[50px] w-full rounded-xl bg-[#0D7A5F] px-4 text-base font-bold text-white hover:bg-[#0A624C] disabled:cursor-not-allowed disabled:opacity-45"
            >
              Checkout
            </button>
          </div>
        </div>
      </aside>

      {/* Mobile Translucent Floating Capsule Bar */}
      <AnimatePresence>
        {cart.length > 0 && !sheetOpen && (
          <motion.div
            initial={{ opacity: 0, y: 24 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 24 }}
            transition={{ type: 'spring', bounce: 0, duration: 0.3 }}
            className="no-print fixed inset-x-3 bottom-[calc(66px+env(safe-area-inset-bottom))] z-20 lg:hidden"
          >
            <div className="apple-chrome flex items-center justify-between gap-3 rounded-2xl border border-[#DCD7CD] px-4 py-2.5 shadow-lg">
              <button
                type="button"
                onClick={() => setSheetOpen(true)}
                className="pressable flex min-w-0 flex-1 items-center gap-2.5 text-left"
              >
                <span className="tabular-nums flex h-8 min-w-8 items-center justify-center rounded-full bg-[#142620] px-2 text-xs font-bold text-white">
                  {totalItems}
                </span>
                <div className="min-w-0">
                  <p className="tabular-nums text-base font-extrabold tracking-tight text-[#142620]">
                    {formatPeso(totalAmount)}
                  </p>
                  <p className="flex items-center gap-1 text-[11px] font-medium text-[#5A6B64]">
                    {cart.length} product{cart.length === 1 ? '' : 's'} · Edit <ChevronUp className="h-3 w-3" />
                  </p>
                </div>
              </button>

              <button
                type="button"
                onClick={openCheckout}
                className="pressable min-h-[44px] shrink-0 rounded-xl bg-[#0D7A5F] px-5 text-sm font-bold text-white"
              >
                Checkout
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Mobile Draggable Spring Basket Sheet */}
      <AnimatePresence>
        {sheetOpen && (
          <div className="no-print fixed inset-0 z-30 flex items-end lg:hidden">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.2 }}
              onClick={() => setSheetOpen(false)}
              className="fixed inset-0 bg-[#142620]/40 backdrop-blur-[2px]"
            />
            <motion.div
              drag="y"
              dragConstraints={{ top: 0 }}
              dragElastic={{ top: 0.08, bottom: 0.45 }}
              onDragEnd={handleSheetDragEnd}
              initial={{ y: '100%' }}
              animate={{ y: 0 }}
              exit={{ y: '100%' }}
              transition={{ type: 'spring', bounce: 0.14, duration: 0.38 }}
              className="relative z-10 w-full rounded-t-3xl border-t border-[#DCD7CD] bg-white px-5 pb-[calc(1.5rem+env(safe-area-inset-bottom))] pt-3 shadow-2xl"
            >
              <div className="mx-auto mb-3 h-1.5 w-10 rounded-full bg-[#DCD7CD]" />
              <div className="flex items-center justify-between border-b border-[#EEEAE2] pb-3">
                <h2 className="text-base font-bold text-[#142620]">
                  Basket ({totalItems} items)
                </h2>
                <div className="flex items-center gap-3">
                  {cart.length > 0 && (
                    <button
                      type="button"
                      onClick={() => {
                        setCart([]);
                        setSheetOpen(false);
                      }}
                      className="text-xs font-semibold text-[#B91C1C]"
                    >
                      Clear all
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setSheetOpen(false)}
                    aria-label="Close basket"
                    className="inline-flex h-8 w-8 items-center justify-center rounded-full bg-[#F6F4EF] text-[#5A6B64]"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
              </div>

              <div className="max-h-[45dvh] overflow-y-auto">{renderBasketList()}</div>

              <div className="mt-4 border-t border-[#EEEAE2] pt-4">
                <div className="flex items-baseline justify-between">
                  <span className="text-sm font-medium text-[#5A6B64]">Total</span>
                  <span className="tabular-nums text-2xl font-extrabold tracking-tight text-[#142620]">
                    {formatPeso(totalAmount)}
                  </span>
                </div>
                <div className="mt-3 grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setSheetOpen(false)}
                    className="pressable min-h-[48px] rounded-xl border border-[#DCD7CD] bg-white text-sm font-bold text-[#142620]"
                  >
                    Add more
                  </button>
                  <button
                    type="button"
                    onClick={openCheckout}
                    className="pressable min-h-[48px] rounded-xl bg-[#0D7A5F] text-sm font-bold text-white"
                  >
                    Checkout
                  </button>
                </div>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Checkout Modal */}
      <Modal
        open={checkoutOpen}
        onClose={() => setCheckoutOpen(false)}
        title="Checkout"
        maxWidthClass="max-w-md"
      >
        <form onSubmit={handleCompleteSale} className="space-y-4">
          <div className="rounded-xl bg-[#F6F4EF] p-4 text-center">
            <p className="text-xs font-medium text-[#5A6B64]">
              {cart.length} product{cart.length === 1 ? '' : 's'} · {totalItems} total units
            </p>
            <p className="tabular-nums mt-1 text-3xl font-extrabold tracking-tight text-[#142620]">
              {formatPeso(totalAmount)}
            </p>
          </div>

          <fieldset className="space-y-2">
            <legend className="text-sm font-semibold text-[#142620]">Payment method</legend>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setPaymentType('cash')}
                className={`pressable flex min-h-[48px] items-center justify-center gap-2 rounded-xl border text-sm font-bold ${
                  paymentType === 'cash'
                    ? 'border-[#0D7A5F] bg-[#ECFDF5] text-[#0D7A5F]'
                    : 'border-[#DCD7CD] bg-white text-[#5A6B64]'
                }`}
              >
                <Banknote className="h-4 w-4" />
                Cash
              </button>
              <button
                type="button"
                onClick={() => setPaymentType('gcash')}
                className={`pressable flex min-h-[48px] items-center justify-center gap-2 rounded-xl border text-sm font-bold ${
                  paymentType === 'gcash'
                    ? 'border-[#007DFE] bg-blue-50 text-[#007DFE]'
                    : 'border-[#DCD7CD] bg-white text-[#5A6B64]'
                }`}
              >
                <Smartphone className="h-4 w-4" />
                GCash
              </button>
              <button
                type="button"
                onClick={() => setPaymentType('maya')}
                className={`pressable flex min-h-[48px] items-center justify-center gap-2 rounded-xl border text-sm font-bold ${
                  paymentType === 'maya'
                    ? 'border-[#16A34A] bg-emerald-50 text-[#15803D]'
                    : 'border-[#DCD7CD] bg-white text-[#5A6B64]'
                }`}
              >
                <Smartphone className="h-4 w-4" />
                Maya
              </button>
              <button
                type="button"
                onClick={() => setPaymentType('utang')}
                className={`pressable flex min-h-[48px] items-center justify-center gap-2 rounded-xl border text-sm font-bold ${
                  paymentType === 'utang'
                    ? 'border-[#C25E00] bg-amber-50 text-[#C25E00]'
                    : 'border-[#DCD7CD] bg-white text-[#5A6B64]'
                }`}
              >
                <BookOpen className="h-4 w-4" />
                Utang
              </button>
            </div>
          </fieldset>

          {paymentType === 'cash' ? (
            <div className="space-y-3">
              <div>
                <label htmlFor="cash-received" className="mb-1 block text-sm font-semibold text-[#142620]">
                  Cash received (₱)
                </label>
                <input
                  id="cash-received"
                  name="cash_received"
                  type="number"
                  step="0.01"
                  min={Number(totalAmount.toFixed(2))}
                  required
                  value={cashReceived}
                  onChange={(e) => setCashReceived(e.target.value)}
                  inputMode="decimal"
                  className="tabular-nums min-h-[48px] w-full rounded-xl border border-[#DCD7CD] px-3.5 text-lg font-bold focus:border-[#0D7A5F] focus:outline-none"
                />
              </div>

              <div className="flex flex-wrap gap-1.5">
                <button
                  type="button"
                  onClick={() => setCashReceived(String(Number(totalAmount.toFixed(2))))}
                  className="pressable rounded-lg border border-[#DCD7CD] bg-[#FAF8F4] px-2.5 py-1.5 text-xs font-semibold"
                >
                  Exact
                </button>
                {[20, 50, 100, 200, 500, 1000].map((bill) => (
                  <button
                    key={bill}
                    type="button"
                    onClick={() => setCashReceived(String(bill))}
                    className="pressable tabular-nums rounded-lg border border-[#DCD7CD] bg-[#FAF8F4] px-2.5 py-1.5 text-xs font-semibold"
                  >
                    ₱{bill}
                  </button>
                ))}
              </div>

              <div className="flex items-center justify-between rounded-xl border border-[#0D7A5F]/25 bg-[#ECFDF5] px-4 py-3">
                <span className="text-sm font-semibold text-[#142620]">Change (Sukli)</span>
                <span className="tabular-nums text-xl font-extrabold text-[#0D7A5F]">
                  {formatPeso(changeAmount)}
                </span>
              </div>
            </div>
          ) : paymentType === 'gcash' || paymentType === 'maya' ? (
            <div className="space-y-3">
              <div className="rounded-xl border border-[#DCD7CD] bg-[#FAF8F4] px-4 py-3 text-sm text-[#142620]">
                Collect <strong className="tabular-nums">{formatPeso(totalAmount)}</strong> via{' '}
                <strong>{paymentType === 'gcash' ? 'GCash' : 'Maya'}</strong>.
              </div>
              <div>
                <label htmlFor="ewallet-ref" className="mb-1 block text-sm font-semibold text-[#142620]">
                  Reference no. (optional)
                </label>
                <input
                  id="ewallet-ref"
                  name="payment_ref"
                  type="text"
                  value={paymentRef}
                  onChange={(e) => setPaymentRef(e.target.value)}
                  placeholder="e.g. Last 4–6 digits or full ref #"
                  className="min-h-[48px] w-full rounded-xl border border-[#DCD7CD] px-3.5 text-sm focus:border-[#0D7A5F] focus:outline-none"
                />
              </div>
            </div>
          ) : (
            <div className="space-y-3">
              <div>
                <label htmlFor="utang-customer" className="mb-1 block text-sm font-semibold text-[#142620]">
                  Customer name <span className="text-[#B91C1C]">*</span>
                </label>
                <input
                  id="utang-customer"
                  name="customer_name"
                  type="text"
                  list="utang-customers-list"
                  required
                  value={customerName}
                  onChange={(e) => setCustomerName(e.target.value)}
                  placeholder="e.g. Ate Maria"
                  className="min-h-[48px] w-full rounded-xl border border-[#DCD7CD] px-3.5 text-sm focus:border-[#0D7A5F] focus:outline-none"
                />
                <datalist id="utang-customers-list">
                  {knownCustomers.map((c) => (
                    <option key={c} value={c} />
                  ))}
                </datalist>
              </div>
              <div>
                <label htmlFor="utang-phone" className="mb-1 block text-sm font-semibold text-[#142620]">
                  Phone (Optional)
                </label>
                <input
                  id="utang-phone"
                  name="customer_phone"
                  type="tel"
                  value={customerPhone}
                  onChange={(e) => setCustomerPhone(e.target.value)}
                  placeholder="09XX XXX XXXX"
                  className="min-h-[48px] w-full rounded-xl border border-[#DCD7CD] px-3.5 text-sm focus:border-[#0D7A5F] focus:outline-none"
                />
              </div>
              <div>
                <label htmlFor="utang-notes" className="mb-1 block text-sm font-semibold text-[#142620]">
                  Notes (Optional)
                </label>
                <input
                  id="utang-notes"
                  name="notes"
                  type="text"
                  value={utangNotes}
                  onChange={(e) => setUtangNotes(e.target.value)}
                  placeholder="Will pay on Friday"
                  className="min-h-[48px] w-full rounded-xl border border-[#DCD7CD] px-3.5 text-sm focus:border-[#0D7A5F] focus:outline-none"
                />
              </div>
              <div>
                <label htmlFor="utang-due" className="mb-1 block text-sm font-semibold text-[#142620]">
                  Due date (Optional)
                </label>
                <input
                  id="utang-due"
                  name="due_date"
                  type="date"
                  value={utangDueDate}
                  onChange={(e) => setUtangDueDate(e.target.value)}
                  className="min-h-[48px] w-full rounded-xl border border-[#DCD7CD] px-3.5 text-sm focus:border-[#0D7A5F] focus:outline-none"
                />
              </div>
            </div>
          )}

          {errorMsg && (
            <p role="alert" className="text-sm font-medium text-[#B91C1C]">
              {errorMsg}
            </p>
          )}

          <div className="grid grid-cols-3 gap-2">
            <button
              type="button"
              onClick={() => setCheckoutOpen(false)}
              className="pressable min-h-[50px] rounded-xl border border-[#DCD7CD] bg-white px-3 text-sm font-bold text-[#142620]"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="pressable col-span-2 min-h-[50px] rounded-xl bg-[#0D7A5F] px-4 text-sm font-bold text-white hover:bg-[#0A624C] disabled:opacity-50"
            >
              {submitting
                ? 'Saving...'
                : paymentType === 'cash'
                  ? `Confirm (${formatPeso(totalAmount)})`
                  : paymentType === 'utang'
                    ? `Record Utang (${formatPeso(totalAmount)})`
                    : `Confirm ${paymentType.toUpperCase()} (${formatPeso(totalAmount)})`}
            </button>
          </div>
        </form>
      </Modal>

      {/* Printable / Shareable Receipt Modal (Improvement 3) */}
      <Modal
        open={receiptOpen && Boolean(successReceipt)}
        onClose={() => setReceiptOpen(false)}
        title={successReceipt ? `Receipt #${successReceipt.id}` : 'Receipt'}
        maxWidthClass="max-w-sm"
      >
        {successReceipt && (
          <div className="space-y-4">
            <div className="rounded-xl border border-dashed border-[#DCD7CD] bg-[#FAF8F4] p-4 font-mono text-xs text-[#142620]">
              <p className="text-center text-sm font-extrabold">TindahanPOS Receipt</p>
              <p className="mt-0.5 text-center text-[11px] text-[#5A6B64]">
                #{successReceipt.id} · {successReceipt.paymentType.toUpperCase()}
                {successReceipt.offline ? ' (OFFLINE)' : ''}
              </p>
              {successReceipt.customerName && (
                <p className="mt-1 text-center text-[11px]">Customer: {successReceipt.customerName}</p>
              )}
              {successReceipt.paymentRef && (
                <p className="mt-0.5 text-center text-[11px]">Ref: {successReceipt.paymentRef}</p>
              )}

              <div className="my-3 border-t border-b border-dashed border-[#DCD7CD] py-2 space-y-1">
                {successReceipt.items.map((it, idx) => (
                  <div key={idx} className="flex justify-between gap-2">
                    <span className="truncate">
                      {it.qty}x {it.name}
                    </span>
                    <span className="shrink-0 tabular-nums">{formatPeso(it.subtotal)}</span>
                  </div>
                ))}
              </div>

              <div className="flex justify-between text-sm font-extrabold">
                <span>TOTAL</span>
                <span className="tabular-nums">{formatPeso(successReceipt.total)}</span>
              </div>
              {successReceipt.paymentType === 'cash' && (
                <div className="mt-1 flex justify-between text-xs text-[#0D7A5F]">
                  <span>CHANGE (SUKLI)</span>
                  <span className="tabular-nums font-bold">{formatPeso(successReceipt.change)}</span>
                </div>
              )}
              <p className="mt-3 text-center text-[11px] text-[#5A6B64]">Salamat sa pagbili!</p>
            </div>

            <div className="no-print grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={async () => {
                  const lines = [
                    `TindahanPOS Receipt #${successReceipt.id} (${successReceipt.paymentType.toUpperCase()})`,
                    ...successReceipt.items.map(
                      (i) => `${i.qty}x ${i.name} = ${formatPeso(i.subtotal)}`
                    ),
                    `Total: ${formatPeso(successReceipt.total)}`,
                    ...(successReceipt.paymentType === 'cash'
                      ? [`Change: ${formatPeso(successReceipt.change)}`]
                      : []),
                  ].join('\n');
                  try {
                    if (navigator.share) {
                      await navigator.share({ title: `Receipt #${successReceipt.id}`, text: lines });
                      return;
                    }
                  } catch {
                    // fall back to clipboard
                  }
                  await navigator.clipboard.writeText(lines);
                  setReceiptCopied(true);
                }}
                className="pressable inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-[#DCD7CD] bg-white px-3 text-xs font-bold text-[#142620]"
              >
                <Share2 className="h-4 w-4 text-[#0D7A5F]" />
                {receiptCopied ? 'Copied!' : 'Copy / Share'}
              </button>
              <button
                type="button"
                onClick={() => window.print()}
                className="pressable inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl bg-[#0D7A5F] px-3 text-xs font-bold text-white"
              >
                <Printer className="h-4 w-4" />
                Print
              </button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
