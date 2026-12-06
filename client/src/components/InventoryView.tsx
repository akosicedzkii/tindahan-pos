import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Plus,
  Search,
  ScanBarcode,
  Pencil,
  Trash2,
  PackagePlus,
  QrCode,
  AlertTriangle,
  CalendarClock,
  Star,
  ShoppingCart,
  PackageOpen,
  X,
} from 'lucide-react';
import { api } from '../api';
import { CATEGORIES, UNITS, formatPeso, type Product } from '../types';
import { BarcodeScannerModal } from './BarcodeScannerModal';
import { Modal } from './Modal';

function getExpiryStatus(expiryDate?: string | null): 'expired' | 'soon' | 'ok' | null {
  if (!expiryDate) return null;
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const exp = new Date(`${expiryDate}T00:00:00`);
  if (Number.isNaN(exp.getTime())) return null;
  const diffDays = Math.ceil((exp.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));
  if (diffDays < 0) return 'expired';
  if (diffDays <= 14) return 'soon';
  return 'ok';
}

interface InventoryViewProps {
  onInventoryChanged: () => void;
  refreshKey: number;
  externalRestockProduct?: Product | null;
  onClearExternalRestock?: () => void;
}

interface ProductFormState {
  name: string;
  barcode: string;
  alt_barcodes: string[];
  category: string;
  unit: string;
  cost_price: string;
  selling_price: string;
  stock_qty: string;
  low_stock_threshold: string;
  expiry_date: string;
  is_pinned: boolean;
  parent_product_id: string;
  pack_size: string;
}

const emptyForm: ProductFormState = {
  name: '',
  barcode: '',
  alt_barcodes: [],
  category: 'Tingi/Misc',
  unit: 'pcs',
  cost_price: '',
  selling_price: '',
  stock_qty: '0',
  low_stock_threshold: '5',
  expiry_date: '',
  is_pinned: false,
  parent_product_id: '',
  pack_size: '',
};

export function InventoryView({
  onInventoryChanged,
  refreshKey,
  externalRestockProduct,
  onClearExternalRestock,
}: InventoryViewProps) {
  const [products, setProducts] = useState<Product[]>([]);
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('All');
  const [lowStockOnly, setLowStockOnly] = useState(false);
  const [expiringSoonOnly, setExpiringSoonOnly] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [altBarcodeInput, setAltBarcodeInput] = useState('');
  const [bibilhinOpen, setBibilhinOpen] = useState(false);
  const [buyQuantities, setBuyQuantities] = useState<Record<number, number>>({});

  // Add/Edit modal
  const [formOpen, setFormOpen] = useState(false);
  const [editingProduct, setEditingProduct] = useState<Product | null>(null);
  const [form, setForm] = useState<ProductFormState>(emptyForm);
  const [saving, setSaving] = useState(false);

  // Restock modal
  const [restockTarget, setRestockTarget] = useState<Product | null>(null);
  const [restockQty, setRestockQty] = useState('10');
  const [restockType, setRestockType] = useState<'in' | 'out' | 'adjustment'>('in');
  const [restockNote, setRestockNote] = useState('');

  // Scanner modal
  const [scannerMode, setScannerMode] = useState<'form' | 'restock' | null>(null);

  const loadProducts = useCallback(() => {
    api.getProducts().then(setProducts).catch((e) => setErrorMsg(e.message));
  }, []);

  useEffect(() => {
    loadProducts();
  }, [loadProducts, refreshKey]);

  useEffect(() => {
    if (externalRestockProduct) {
      setRestockTarget(externalRestockProduct);
      setRestockQty('10');
      setRestockType('in');
      setRestockNote('');
      onClearExternalRestock?.();
    }
  }, [externalRestockProduct, onClearExternalRestock]);

  const filtered = useMemo(() => {
    return products.filter((p) => {
      const matchCat = category === 'All' || p.category === category;
      const matchLow = !lowStockOnly || p.stock_qty <= p.low_stock_threshold;
      const expStatus = getExpiryStatus(p.expiry_date);
      const matchExp = !expiringSoonOnly || expStatus === 'expired' || expStatus === 'soon';
      const q = search.trim().toLowerCase();
      const matchSearch =
        !q ||
        p.name.toLowerCase().includes(q) ||
        (p.barcode && p.barcode.toLowerCase().includes(q));
      return matchCat && matchLow && matchExp && matchSearch;
    });
  }, [products, category, lowStockOnly, expiringSoonOnly, search]);

  const openAddModal = (prefillBarcode = '') => {
    setEditingProduct(null);
    setForm({ ...emptyForm, barcode: prefillBarcode });
    setAltBarcodeInput('');
    setErrorMsg(null);
    setFormOpen(true);
  };

  const openEditModal = (p: Product) => {
    setEditingProduct(p);
    setForm({
      name: p.name,
      barcode: p.barcode || '',
      alt_barcodes: p.alt_barcodes ? [...p.alt_barcodes] : [],
      category: p.category,
      unit: p.unit,
      cost_price: String(p.cost_price),
      selling_price: String(p.selling_price),
      stock_qty: String(p.stock_qty),
      low_stock_threshold: String(p.low_stock_threshold),
      expiry_date: p.expiry_date || '',
      is_pinned: Boolean(p.is_pinned),
      parent_product_id: p.parent_product_id ? String(p.parent_product_id) : '',
      pack_size: p.pack_size ? String(p.pack_size) : '',
    });
    setAltBarcodeInput('');
    setErrorMsg(null);
    setFormOpen(true);
  };

  const generateTingiCode = () => {
    const slug = (form.name || 'ITEM')
      .toUpperCase()
      .replace(/[^A-Z0-9]+/g, '-')
      .replace(/^-|-$/g, '')
      .slice(0, 12);
    const rand = Math.floor(100 + Math.random() * 900);
    setForm((f) => ({ ...f, barcode: `SARI-${slug}-${rand}` }));
  };

  const handleSaveProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setErrorMsg(null);
    try {
      const payload = {
        name: form.name.trim(),
        barcode: form.barcode.trim() || null,
        alt_barcodes: form.alt_barcodes,
        category: form.category,
        unit: form.unit,
        cost_price: Number(form.cost_price) || 0,
        selling_price: Number(form.selling_price) || 0,
        stock_qty: Number(form.stock_qty) || 0,
        low_stock_threshold: Number(form.low_stock_threshold) || 5,
        expiry_date: form.expiry_date.trim() || null,
        is_pinned: form.is_pinned ? 1 : 0,
        parent_product_id: form.parent_product_id ? Number(form.parent_product_id) : null,
        pack_size: form.pack_size ? Number(form.pack_size) : null,
      };
      if (editingProduct) {
        await api.updateProduct(editingProduct.id, payload);
      } else {
        await api.createProduct(payload);
      }
      setFormOpen(false);
      loadProducts();
      onInventoryChanged();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to save product');
    } finally {
      setSaving(false);
    }
  };

  const handleUnpack = async (p: Product) => {
    try {
      await api.unpackProduct(p.id);
      loadProducts();
      onInventoryChanged();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to open bulk pack');
    }
  };

  const lowStockList = useMemo(
    () => products.filter((p) => p.stock_qty <= p.low_stock_threshold),
    [products]
  );

  const handleDelete = async (p: Product) => {
    if (!confirm(`Delete "${p.name}" from inventory?`)) return;
    try {
      await api.deleteProduct(p.id);
      loadProducts();
      onInventoryChanged();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Delete failed');
    }
  };

  const handleRestockSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!restockTarget) return;
    setSaving(true);
    setErrorMsg(null);
    try {
      await api.adjustStock(restockTarget.id, {
        type: restockType,
        qty: Number(restockQty),
        note: restockNote,
      });
      setRestockTarget(null);
      loadProducts();
      onInventoryChanged();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Stock update failed');
    } finally {
      setSaving(false);
    }
  };

  const handleScanResult = async (code: string) => {
    if (scannerMode === 'form') {
      setForm((f) => ({ ...f, barcode: code }));
    } else if (scannerMode === 'restock') {
      try {
        const found = await api.getProductByBarcode(code);
        setRestockTarget(found);
        setRestockQty('10');
        setRestockType('in');
        setRestockNote('Scanned restock');
      } catch {
        openAddModal(code);
      }
    }
    setScannerMode(null);
  };

  return (
    <div className="space-y-4">
      {errorMsg && (
        <div role="alert" className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
          {errorMsg}
        </div>
      )}

      {/* Top Controls */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <search className="relative flex-1">
          <label htmlFor="inv-search" className="sr-only">
            Search inventory
          </label>
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-stone-400" />
          <input
            id="inv-search"
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search product name or barcode..."
            className="min-h-[48px] w-full rounded-xl border border-stone-300 bg-white pl-10 pr-4 text-sm focus:border-teal-600 focus:outline-none"
          />
        </search>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => {
              const init: Record<number, number> = {};
              for (const item of lowStockList) {
                init[item.id] = Math.max(1, item.low_stock_threshold * 2 - item.stock_qty);
              }
              setBuyQuantities(init);
              setBibilhinOpen(true);
            }}
            className="pressable inline-flex min-h-[48px] items-center justify-center gap-1.5 rounded-xl border border-[#C25E00]/40 bg-amber-50 px-3 text-xs font-bold text-[#C25E00] sm:px-4 sm:text-sm"
          >
            <ShoppingCart className="h-4 w-4 shrink-0" />
            <span>Bibilhin ({lowStockList.length})</span>
          </button>
          <button
            type="button"
            onClick={() => setScannerMode('restock')}
            className="pressable inline-flex min-h-[48px] items-center justify-center gap-1.5 rounded-xl border border-[#0D7A5F] bg-[#ECFDF5] px-3 text-xs font-bold text-[#0D7A5F] sm:px-4 sm:text-sm"
          >
            <ScanBarcode className="h-4 w-4 shrink-0" />
            <span>Scan Stock</span>
          </button>
          <button
            type="button"
            onClick={() => openAddModal()}
            className="pressable inline-flex min-h-[48px] items-center justify-center gap-1.5 rounded-xl bg-[#0D7A5F] px-3 text-xs font-bold text-white hover:bg-[#0A624C] sm:px-4 sm:text-sm"
          >
            <Plus className="h-4 w-4 shrink-0" />
            <span>Add Product</span>
          </button>
        </div>
      </div>

      {/* Filters */}
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
        <div className="flex w-full gap-1.5 overflow-x-auto pb-1 sm:flex-1">
          {CATEGORIES.map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setCategory(cat)}
              className={`pressable min-h-[36px] shrink-0 rounded-full px-3 text-xs font-semibold ${
                category === cat
                  ? 'bg-[#142620] text-white'
                  : 'border border-[#DCD7CD] bg-white text-[#5A6B64] hover:text-[#142620]'
              }`}
            >
              {cat}
            </button>
          ))}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setLowStockOnly((v) => !v)}
            className={`pressable inline-flex min-h-[38px] shrink-0 items-center justify-center gap-1.5 rounded-full px-3.5 text-xs font-semibold sm:w-auto ${
              lowStockOnly
                ? 'bg-[#C25E00] text-white'
                : 'border border-[#DCD7CD] bg-white text-[#5A6B64]'
            }`}
          >
            <AlertTriangle className="h-3.5 w-3.5" />
            Low Stock Only
          </button>
          <button
            type="button"
            onClick={() => setExpiringSoonOnly((v) => !v)}
            className={`pressable inline-flex min-h-[38px] shrink-0 items-center justify-center gap-1.5 rounded-full px-3.5 text-xs font-semibold sm:w-auto ${
              expiringSoonOnly
                ? 'bg-[#B91C1C] text-white'
                : 'border border-[#DCD7CD] bg-white text-[#5A6B64]'
            }`}
          >
            <CalendarClock className="h-3.5 w-3.5" />
            Expiring Soon
          </button>
        </div>
      </div>

      {/* Responsive Table (Desktop) & Cards (Mobile) */}
      <div
        tabIndex={0}
        role="region"
        aria-labelledby="inventory-table-heading"
        className="table-wrapper hidden rounded-2xl border border-stone-200 bg-white shadow-xs md:block"
      >
        <table className="w-full border-collapse text-left text-sm">
          <caption id="inventory-table-heading" className="sr-only">
            Sari-Sari Store Product Inventory
          </caption>
          <thead className="sticky top-0 bg-stone-50 text-xs font-semibold uppercase tracking-wide text-stone-500">
            <tr>
              <th className="border-b border-stone-200 px-4 py-3">Product</th>
              <th className="border-b border-stone-200 px-4 py-3">Barcode / QR</th>
              <th className="border-b border-stone-200 px-4 py-3">Cost</th>
              <th className="border-b border-stone-200 px-4 py-3">Price</th>
              <th className="border-b border-stone-200 px-4 py-3">Stock</th>
              <th className="border-b border-stone-200 px-4 py-3 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-stone-100">
            {filtered.map((p) => {
              const isOut = p.stock_qty <= 0;
              const isLow = p.stock_qty > 0 && p.stock_qty <= p.low_stock_threshold;
              const expStatus = getExpiryStatus(p.expiry_date);
              return (
                <tr key={p.id} className="hover:bg-stone-50/70">
                  <th scope="row" className="px-4 py-3 font-semibold text-stone-900">
                    <div className="flex flex-wrap items-center gap-1.5">
                      {p.is_pinned === 1 && (
                        <Star className="h-3.5 w-3.5 shrink-0 fill-amber-400 text-amber-500" />
                      )}
                      <span>{p.name}</span>
                      {expStatus === 'expired' && (
                        <span className="rounded-full bg-red-100 px-2 py-0.5 text-[11px] font-bold text-[#B91C1C]">
                          Expired
                        </span>
                      )}
                      {expStatus === 'soon' && (
                        <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-bold text-[#C25E00]">
                          Exp {p.expiry_date}
                        </span>
                      )}
                    </div>
                    <div className="text-xs font-normal text-stone-500">
                      {p.category} · per {p.unit}
                      {expStatus === 'ok' && p.expiry_date ? ` · Exp ${p.expiry_date}` : ''}
                    </div>
                  </th>
                  <td className="px-4 py-3 font-mono text-xs text-stone-600">
                    <div>{p.barcode || <span className="italic text-stone-400">None</span>}</div>
                    {p.alt_barcodes && p.alt_barcodes.length > 0 && (
                      <div className="text-[10px] font-sans text-teal-700">
                        +{p.alt_barcodes.length} alt barcode{p.alt_barcodes.length > 1 ? 's' : ''}
                      </div>
                    )}
                  </td>
                  <td className="px-4 py-3 text-stone-600">{formatPeso(p.cost_price)}</td>
                  <td className="px-4 py-3 font-bold text-teal-800">{formatPeso(p.selling_price)}</td>
                  <td className="px-4 py-3">
                    <span
                      className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-bold ${
                        isOut
                          ? 'bg-red-100 text-red-800'
                          : isLow
                            ? 'bg-amber-100 text-amber-800'
                            : 'bg-emerald-100 text-emerald-800'
                      }`}
                    >
                      {p.stock_qty} {p.unit}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-right">
                    <div className="inline-flex items-center gap-1">
                      {p.parent_product_id && p.pack_size && (
                        <button
                          type="button"
                          onClick={() => handleUnpack(p)}
                          title={`Open 1 bulk pack (+${p.pack_size} ${p.unit})`}
                          className="inline-flex h-9 items-center gap-1 rounded-lg border border-teal-200 bg-teal-50 px-2.5 text-xs font-semibold text-teal-800 hover:bg-teal-100"
                        >
                          <PackageOpen className="h-3.5 w-3.5" />
                          +{p.pack_size}
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => {
                          setRestockTarget(p);
                          setRestockQty('10');
                          setRestockType('in');
                          setRestockNote('');
                        }}
                        title="Restock / Adjust"
                        className="inline-flex h-9 items-center gap-1 rounded-lg border border-stone-200 px-2.5 text-xs font-semibold text-stone-700 hover:bg-stone-100"
                      >
                        <PackagePlus className="h-3.5 w-3.5" />
                        Stock
                      </button>
                      <button
                        type="button"
                        onClick={() => openEditModal(p)}
                        aria-label={`Edit ${p.name}`}
                        className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-stone-500 hover:bg-stone-100 hover:text-stone-900"
                      >
                        <Pencil className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDelete(p)}
                        aria-label={`Delete ${p.name}`}
                        className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-stone-400 hover:bg-red-50 hover:text-red-600"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {/* Mobile Card List */}
      <div className="space-y-2.5 md:hidden">
        {filtered.map((p) => {
          const isOut = p.stock_qty <= 0;
          const isLow = p.stock_qty > 0 && p.stock_qty <= p.low_stock_threshold;
          const expStatus = getExpiryStatus(p.expiry_date);
          return (
            <div key={p.id} className="rounded-2xl border border-stone-200 bg-white p-4 shadow-xs">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="text-[11px] font-medium text-stone-500">{p.category}</span>
                    {expStatus === 'expired' && (
                      <span className="rounded-full bg-red-100 px-2 py-0.5 text-[10px] font-bold text-[#B91C1C]">
                        Expired
                      </span>
                    )}
                    {expStatus === 'soon' && (
                      <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-[#C25E00]">
                        Exp {p.expiry_date}
                      </span>
                    )}
                  </div>
                  <h3 className="text-sm font-bold text-stone-900">{p.name}</h3>
                  {p.barcode && (
                    <p className="mt-0.5 font-mono text-xs text-stone-500">{p.barcode}</p>
                  )}
                  {expStatus === 'ok' && p.expiry_date && (
                    <p className="mt-0.5 text-xs text-stone-500">Exp: {p.expiry_date}</p>
                  )}
                </div>
                <span
                  className={`shrink-0 rounded-full px-2.5 py-0.5 text-xs font-bold ${
                    isOut
                      ? 'bg-red-100 text-red-800'
                      : isLow
                        ? 'bg-amber-100 text-amber-800'
                        : 'bg-emerald-100 text-emerald-800'
                  }`}
                >
                  {p.stock_qty} {p.unit}
                </span>
              </div>

              <div className="mt-3 flex items-center justify-between border-t border-stone-100 pt-3">
                <div className="text-xs text-stone-600">
                  Cost {formatPeso(p.cost_price)} ·{' '}
                  <strong className="text-sm text-teal-800">{formatPeso(p.selling_price)}</strong>
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  {p.parent_product_id && p.pack_size && (
                    <button
                      type="button"
                      onClick={() => handleUnpack(p)}
                      className="inline-flex min-h-[38px] items-center gap-1 rounded-lg border border-teal-200 bg-teal-50 px-2.5 text-xs font-semibold text-teal-800"
                    >
                      <PackageOpen className="h-3.5 w-3.5" />
                      +{p.pack_size}
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      setRestockTarget(p);
                      setRestockQty('10');
                      setRestockType('in');
                      setRestockNote('');
                    }}
                    className="min-h-[38px] rounded-lg border border-stone-300 px-3 text-xs font-semibold text-stone-700"
                  >
                    + Stock
                  </button>
                  <button
                    type="button"
                    onClick={() => openEditModal(p)}
                    aria-label={`Edit ${p.name}`}
                    className="inline-flex h-[38px] w-[38px] items-center justify-center rounded-lg border border-stone-200 text-stone-600"
                  >
                    <Pencil className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDelete(p)}
                    aria-label={`Delete ${p.name}`}
                    className="inline-flex h-[38px] w-[38px] items-center justify-center rounded-lg border border-stone-200 text-red-600"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* Add / Edit Product Modal */}
      <Modal
        open={formOpen}
        onClose={() => setFormOpen(false)}
        title={editingProduct ? 'Edit Product' : 'Add New Product'}
      >
        <form onSubmit={handleSaveProduct} className="space-y-4">
          <div>
            <label htmlFor="prod-name" className="mb-1 block text-sm font-semibold text-stone-700">
              Product Name <span className="text-red-600">*</span>
            </label>
            <input
              id="prod-name"
              name="name"
              type="text"
              required
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              placeholder="e.g. Lucky Me! Pancit Canton"
              className="min-h-[48px] w-full rounded-xl border border-stone-300 px-3.5 text-sm"
            />
          </div>

          <div>
            <label htmlFor="prod-barcode" className="mb-1 block text-sm font-semibold text-stone-700">
              Barcode / QR Code
            </label>
            <div className="flex flex-col gap-2 sm:flex-row">
              <input
                id="prod-barcode"
                name="barcode"
                type="text"
                value={form.barcode}
                onChange={(e) => setForm({ ...form, barcode: e.target.value })}
                placeholder="Scan or generate for tingi"
                autoCorrect="off"
                autoCapitalize="none"
                spellCheck={false}
                className="min-h-[48px] flex-1 rounded-xl border border-[#DCD7CD] px-3.5 font-mono text-sm"
              />
              <div className="grid grid-cols-2 gap-2 sm:flex">
                <button
                  type="button"
                  onClick={() => setScannerMode('form')}
                  title="Scan with phone camera"
                  className="pressable inline-flex min-h-[48px] items-center justify-center gap-1.5 rounded-xl bg-[#0D7A5F] px-3.5 text-xs font-bold text-white hover:bg-[#0A624C]"
                >
                  <ScanBarcode className="h-4 w-4" />
                  Scan
                </button>
                <button
                  type="button"
                  onClick={generateTingiCode}
                  title="Generate QR code for unbarcoded item"
                  className="pressable inline-flex min-h-[48px] items-center justify-center gap-1.5 rounded-xl border border-[#DCD7CD] bg-[#FAF8F4] px-3 text-xs font-semibold text-[#142620] hover:bg-[#EFECE5]"
                >
                  <QrCode className="h-4 w-4" />
                  Gen QR
                </button>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="prod-cat" className="mb-1 block text-sm font-semibold text-stone-700">
                Category
              </label>
              <select
                id="prod-cat"
                name="category"
                value={form.category}
                onChange={(e) => setForm({ ...form, category: e.target.value })}
                className="min-h-[48px] w-full rounded-xl border border-stone-300 bg-white px-3 text-sm"
              >
                {CATEGORIES.filter((c) => c !== 'All').map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="prod-unit" className="mb-1 block text-sm font-semibold text-stone-700">
                Unit
              </label>
              <select
                id="prod-unit"
                name="unit"
                value={form.unit}
                onChange={(e) => setForm({ ...form, unit: e.target.value })}
                className="min-h-[48px] w-full rounded-xl border border-stone-300 bg-white px-3 text-sm"
              >
                {UNITS.map((u) => (
                  <option key={u} value={u}>
                    {u}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="prod-cost" className="mb-1 block text-sm font-semibold text-stone-700">
                Cost Price (₱)
              </label>
              <input
                id="prod-cost"
                name="cost_price"
                type="number"
                step="0.01"
                min="0"
                inputMode="decimal"
                value={form.cost_price}
                onChange={(e) => setForm({ ...form, cost_price: e.target.value })}
                className="min-h-[48px] w-full rounded-xl border border-stone-300 px-3.5 text-sm"
              />
            </div>
            <div>
              <label htmlFor="prod-price" className="mb-1 block text-sm font-semibold text-stone-700">
                Selling Price (₱) <span className="text-red-600">*</span>
              </label>
              <input
                id="prod-price"
                name="selling_price"
                type="number"
                step="0.01"
                min="0"
                required
                inputMode="decimal"
                value={form.selling_price}
                onChange={(e) => setForm({ ...form, selling_price: e.target.value })}
                className="min-h-[48px] w-full rounded-xl border border-stone-300 px-3.5 text-sm"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="prod-stock" className="mb-1 block text-sm font-semibold text-stone-700">
                Stock Quantity
              </label>
              <input
                id="prod-stock"
                name="stock_qty"
                type="number"
                min="0"
                inputMode="numeric"
                value={form.stock_qty}
                onChange={(e) => setForm({ ...form, stock_qty: e.target.value })}
                className="min-h-[48px] w-full rounded-xl border border-stone-300 px-3.5 text-sm"
              />
            </div>
            <div>
              <label htmlFor="prod-low" className="mb-1 block text-sm font-semibold text-stone-700">
                Low Stock Alert At
              </label>
              <input
                id="prod-low"
                name="low_stock_threshold"
                type="number"
                min="0"
                inputMode="numeric"
                value={form.low_stock_threshold}
                onChange={(e) => setForm({ ...form, low_stock_threshold: e.target.value })}
                className="min-h-[48px] w-full rounded-xl border border-stone-300 px-3.5 text-sm"
              />
            </div>
          </div>

          <div>
            <label htmlFor="prod-expiry" className="mb-1 block text-sm font-semibold text-stone-700">
              Expiry Date (optional)
            </label>
            <input
              id="prod-expiry"
              name="expiry_date"
              type="date"
              value={form.expiry_date}
              onChange={(e) => setForm({ ...form, expiry_date: e.target.value })}
              className="min-h-[48px] w-full rounded-xl border border-stone-300 px-3.5 text-sm"
            />
          </div>

          {/* Additional Barcodes (MVP 1) */}
          <div>
            <label htmlFor="prod-alt-barcode" className="mb-1 block text-sm font-semibold text-stone-700">
              Additional Barcodes (optional)
            </label>
            <div className="flex gap-2">
              <input
                id="prod-alt-barcode"
                type="text"
                value={altBarcodeInput}
                onChange={(e) => setAltBarcodeInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    const code = altBarcodeInput.trim();
                    if (code && !form.alt_barcodes.includes(code) && code !== form.barcode.trim()) {
                      setForm({ ...form, alt_barcodes: [...form.alt_barcodes, code] });
                      setAltBarcodeInput('');
                    }
                  }
                }}
                placeholder="Add promo/old pack barcode..."
                className="min-h-[42px] flex-1 rounded-xl border border-stone-300 px-3 text-sm"
              />
              <button
                type="button"
                onClick={() => {
                  const code = altBarcodeInput.trim();
                  if (code && !form.alt_barcodes.includes(code) && code !== form.barcode.trim()) {
                    setForm({ ...form, alt_barcodes: [...form.alt_barcodes, code] });
                    setAltBarcodeInput('');
                  }
                }}
                className="min-h-[42px] rounded-xl border border-stone-300 bg-stone-50 px-3 text-xs font-bold text-stone-700"
              >
                Add
              </button>
            </div>
            {form.alt_barcodes.length > 0 && (
              <div className="mt-2 flex flex-wrap gap-1.5">
                {form.alt_barcodes.map((code) => (
                  <span
                    key={code}
                    className="inline-flex items-center gap-1 rounded-full bg-teal-50 px-2.5 py-1 font-mono text-xs font-semibold text-teal-800"
                  >
                    {code}
                    <button
                      type="button"
                      onClick={() =>
                        setForm({
                          ...form,
                          alt_barcodes: form.alt_barcodes.filter((c) => c !== code),
                        })
                      }
                      aria-label={`Remove barcode ${code}`}
                      className="text-teal-700 hover:text-red-600"
                    >
                      <X className="h-3 w-3" />
                    </button>
                  </span>
                ))}
              </div>
            )}
          </div>

          {/* Pin to POS Quick-Tap (MVP 3) */}
          <label className="flex min-h-[44px] cursor-pointer items-center gap-2.5 rounded-xl border border-stone-200 bg-stone-50 px-3.5 py-2">
            <input
              type="checkbox"
              checked={form.is_pinned}
              onChange={(e) => setForm({ ...form, is_pinned: e.target.checked })}
              className="h-4 w-4 accent-teal-700"
            />
            <span className="text-sm font-semibold text-stone-800">
              Pin to POS Quick-Tap (for unbarcoded / tingi favorites)
            </span>
          </label>

          {/* Bulk Pack Conversion (MVP 5) */}
          <div className="grid grid-cols-1 gap-3 rounded-xl border border-stone-200 bg-stone-50 p-3 sm:grid-cols-2">
            <div>
              <label htmlFor="prod-parent" className="mb-1 block text-xs font-semibold text-stone-700">
                Unpack From Bulk Item (optional)
              </label>
              <select
                id="prod-parent"
                value={form.parent_product_id}
                onChange={(e) => setForm({ ...form, parent_product_id: e.target.value })}
                className="min-h-[42px] w-full rounded-xl border border-stone-300 bg-white px-2.5 text-xs"
              >
                <option value="">None</option>
                {products
                  .filter((p) => !editingProduct || p.id !== editingProduct.id)
                  .map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name} ({p.stock_qty} {p.unit})
                    </option>
                  ))}
              </select>
            </div>
            <div>
              <label htmlFor="prod-pack-size" className="mb-1 block text-xs font-semibold text-stone-700">
                Pieces per Pack
              </label>
              <input
                id="prod-pack-size"
                type="number"
                min="1"
                inputMode="numeric"
                value={form.pack_size}
                onChange={(e) => setForm({ ...form, pack_size: e.target.value })}
                placeholder="e.g. 24"
                className="min-h-[42px] w-full rounded-xl border border-stone-300 bg-white px-3 text-xs"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={saving}
            className="min-h-[50px] w-full rounded-xl bg-teal-700 px-4 text-sm font-bold text-white hover:bg-teal-800 disabled:opacity-50"
          >
            {saving ? 'Saving...' : editingProduct ? 'Save Changes' : 'Add Product'}
          </button>
        </form>
      </Modal>

      {/* Restock Modal */}
      <Modal
        open={Boolean(restockTarget)}
        onClose={() => setRestockTarget(null)}
        title={restockTarget ? `Update Stock: ${restockTarget.name}` : 'Update Stock'}
        maxWidthClass="max-w-md"
      >
        {restockTarget && (
          <form onSubmit={handleRestockSubmit} className="space-y-4">
            <p className="text-sm text-stone-600">
              Current stock:{' '}
              <strong className="text-stone-900">
                {restockTarget.stock_qty} {restockTarget.unit}
              </strong>
            </p>

            <div className="grid grid-cols-3 gap-2">
              {(
                [
                  { id: 'in', label: 'Restock (+)' },
                  { id: 'out', label: 'Deduct (-)' },
                  { id: 'adjustment', label: 'Set Exact' },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setRestockType(opt.id)}
                  className={`min-h-[44px] rounded-xl border text-xs font-bold ${
                    restockType === opt.id
                      ? 'border-teal-700 bg-teal-50 text-teal-900'
                      : 'border-stone-300 bg-white text-stone-700'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>

            <div>
              <label htmlFor="restock-qty" className="mb-1 block text-sm font-semibold text-stone-700">
                Quantity ({restockTarget.unit})
              </label>
              <input
                id="restock-qty"
                name="qty"
                type="number"
                min="1"
                required
                inputMode="numeric"
                value={restockQty}
                onChange={(e) => setRestockQty(e.target.value)}
                className="min-h-[48px] w-full rounded-xl border border-stone-300 px-3.5 text-base font-bold"
              />
            </div>

            <div>
              <label htmlFor="restock-note" className="mb-1 block text-sm font-semibold text-stone-700">
                Note (Optional)
              </label>
              <input
                id="restock-note"
                name="note"
                type="text"
                value={restockNote}
                onChange={(e) => setRestockNote(e.target.value)}
                placeholder="e.g. Bought from grocery"
                className="min-h-[48px] w-full rounded-xl border border-stone-300 px-3.5 text-sm"
              />
            </div>

            <button
              type="submit"
              disabled={saving}
              className="min-h-[48px] w-full rounded-xl bg-teal-700 px-4 text-sm font-bold text-white hover:bg-teal-800"
            >
              {saving ? 'Updating...' : 'Confirm Stock Update'}
            </button>
          </form>
        )}
      </Modal>

      {/* Bibilhin / Restock Shopping List Modal (MVP 4) */}
      <Modal
        open={bibilhinOpen}
        onClose={() => setBibilhinOpen(false)}
        title={`Restock List (Bibilhin · ${lowStockList.length} items)`}
        maxWidthClass="max-w-lg"
      >
        {lowStockList.length === 0 ? (
          <p className="py-6 text-center text-sm text-stone-600">
            All products have sufficient stock!
          </p>
        ) : (
          <div className="space-y-4">
            <div className="max-h-80 space-y-2 overflow-y-auto pr-1">
              {lowStockList.map((item) => {
                const buyQty = buyQuantities[item.id] ?? 1;
                return (
                  <div
                    key={item.id}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-stone-200 bg-stone-50 p-3"
                  >
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-bold text-stone-900">{item.name}</p>
                      <p className="text-xs text-stone-500">
                        Left: {item.stock_qty} {item.unit} · Cost {formatPeso(item.cost_price)}
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <input
                        type="number"
                        min={1}
                        inputMode="numeric"
                        aria-label={`Buy quantity for ${item.name}`}
                        value={buyQty}
                        onChange={(e) =>
                          setBuyQuantities({
                            ...buyQuantities,
                            [item.id]: Math.max(1, Number(e.target.value) || 1),
                          })
                        }
                        className="w-16 rounded-lg border border-stone-300 bg-white px-2 py-1.5 text-center text-xs font-bold"
                      />
                      <button
                        type="button"
                        onClick={async () => {
                          await api.adjustStock(item.id, {
                            type: 'in',
                            qty: buyQty,
                            note: 'Bibilhin restock',
                          });
                          loadProducts();
                          onInventoryChanged();
                        }}
                        className="min-h-[34px] rounded-lg bg-teal-700 px-3 text-xs font-bold text-white hover:bg-teal-800"
                      >
                        Bought
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="flex items-center justify-between rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm">
              <span className="font-semibold text-stone-800">Estimated Market Budget</span>
              <strong className="tabular-nums text-lg font-extrabold text-amber-800">
                {formatPeso(
                  lowStockList.reduce(
                    (sum, item) => sum + item.cost_price * (buyQuantities[item.id] ?? 1),
                    0
                  )
                )}
              </strong>
            </div>
          </div>
        )}
      </Modal>

      {/* Scanner Modal for Form or Restock */}
      <BarcodeScannerModal
        open={scannerMode !== null}
        onClose={() => setScannerMode(null)}
        onDetected={handleScanResult}
        title={scannerMode === 'form' ? 'Scan Product Barcode' : 'Scan Item to Restock or Add'}
      />
    </div>
  );
}
