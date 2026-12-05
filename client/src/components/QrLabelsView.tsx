import { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { Printer, QrCode, CheckSquare, Square } from 'lucide-react';
import { api } from '../api';
import { formatPeso, type Product } from '../types';

interface QrLabelsViewProps {
  refreshKey: number;
}

export function QrLabelsView({ refreshKey }: QrLabelsViewProps) {
  const [products, setProducts] = useState<Product[]>([]);
  const [selectedIds, setSelectedIds] = useState<number[]>([]);
  const [qrMap, setQrMap] = useState<Record<number, string>>({});

  useEffect(() => {
    api.getProducts().then((list) => {
      setProducts(list);
      const tingiIds = list
        .filter((p) => !p.barcode || p.barcode.startsWith('SARI-'))
        .map((p) => p.id);
      setSelectedIds(tingiIds.length > 0 ? tingiIds : list.slice(0, 6).map((p) => p.id));
    });
  }, [refreshKey]);

  const selectedProducts = products.filter((p) => selectedIds.includes(p.id));

  useEffect(() => {
    let active = true;
    const generate = async () => {
      const next: Record<number, string> = {};
      for (const p of selectedProducts) {
        const code = p.barcode || `SARI-${p.id}`;
        try {
          next[p.id] = await QRCode.toDataURL(code, { width: 160, margin: 1 });
        } catch {
          // ignore
        }
      }
      if (active) setQrMap(next);
    };
    generate();
    return () => {
      active = false;
    };
  }, [selectedProducts]);

  const toggleSelect = (id: number) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  return (
    <div className="space-y-6">
      <div className="no-print flex flex-col gap-3 rounded-2xl border border-stone-200 bg-white p-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="flex items-center gap-2 text-base font-bold text-stone-900">
            <QrCode className="h-5 w-5 text-teal-700" />
            QR Label Generator for Tingi / Shelf Items
          </h2>
          <p className="text-xs text-stone-500">
            Print these QR labels and tape them to jars or shelves so you can scan unbarcoded items with your phone.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() =>
              setSelectedIds(
                products.filter((p) => !p.barcode || p.barcode.startsWith('SARI-')).map((p) => p.id)
              )
            }
            className="min-h-[42px] rounded-xl border border-stone-300 px-3 text-xs font-semibold text-stone-700 hover:bg-stone-50"
          >
            Select Tingi Only
          </button>
          <button
            type="button"
            onClick={() =>
              setSelectedIds(
                selectedIds.length === products.length ? [] : products.map((p) => p.id)
              )
            }
            className="min-h-[42px] rounded-xl border border-stone-300 px-3 text-xs font-semibold text-stone-700 hover:bg-stone-50"
          >
            {selectedIds.length === products.length ? 'Clear All' : 'Select All'}
          </button>
          <button
            type="button"
            disabled={selectedProducts.length === 0}
            onClick={() => window.print()}
            className="inline-flex min-h-[42px] items-center gap-2 rounded-xl bg-teal-700 px-4 text-xs font-bold text-white hover:bg-teal-800 disabled:opacity-50"
          >
            <Printer className="h-4 w-4" />
            Print Labels ({selectedProducts.length})
          </button>
        </div>
      </div>

      {/* Product Selector Chips */}
      <div className="no-print flex max-h-44 flex-wrap gap-2 overflow-y-auto rounded-xl border border-[#E3DFD7] bg-[#FAF8F4] p-3 md:max-h-none md:border-0 md:bg-transparent md:p-0">
        {products.map((p) => {
          const checked = selectedIds.includes(p.id);
          return (
            <button
              key={p.id}
              type="button"
              onClick={() => toggleSelect(p.id)}
              className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border px-3 text-xs font-medium transition ${
                checked
                  ? 'border-teal-700 bg-teal-50 text-teal-900'
                  : 'border-stone-200 bg-white text-stone-600 hover:bg-stone-50'
              }`}
            >
              {checked ? <CheckSquare className="h-3.5 w-3.5 text-teal-700" /> : <Square className="h-3.5 w-3.5" />}
              {p.name}
            </button>
          );
        })}
      </div>

      {/* Printable Label Grid */}
      {selectedProducts.length === 0 ? (
        <div className="rounded-2xl border border-stone-200 bg-white p-8 text-center text-sm text-stone-500">
          Select at least one product above to preview printable QR labels.
        </div>
      ) : (
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
          {selectedProducts.map((p) => {
            const code = p.barcode || `SARI-${p.id}`;
            return (
              <div
                key={p.id}
                className="flex flex-col items-center rounded-xl border-2 border-dashed border-stone-300 bg-white p-4 text-center break-inside-avoid"
              >
                <p className="line-clamp-2 text-xs font-bold text-stone-900">{p.name}</p>
                <p className="mt-0.5 text-base font-extrabold text-teal-800">
                  {formatPeso(p.selling_price)}
                </p>
                {qrMap[p.id] && (
                  <img
                    src={qrMap[p.id]}
                    alt={`QR code for ${p.name}`}
                    className="my-2 h-28 w-28"
                  />
                )}
                <p className="font-mono text-[11px] text-stone-500">{code}</p>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
