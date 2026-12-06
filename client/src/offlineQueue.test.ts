import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  decrementCachedProducts,
  enqueueOfflineSale,
  getOfflineSales,
  getProductsCache,
  saveProductsCache,
} from './offlineQueue';
import type { Product } from './types';

function makeMemoryStorage() {
  const store = new Map<string, string>();
  return {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => {
      store.set(k, v);
    },
    removeItem: (k: string) => {
      store.delete(k);
    },
    clear: () => store.clear(),
  };
}

describe('offlineQueue & product cache', () => {
  beforeEach(() => {
    const storage = makeMemoryStorage();
    vi.stubGlobal('localStorage', storage);
    vi.stubGlobal('window', {
      dispatchEvent: vi.fn(),
    });
    vi.stubGlobal('CustomEvent', class {
      type: string;
      constructor(type: string) {
        this.type = type;
      }
    });
  });

  it('caches products and decrements stock when offline sales are queued', () => {
    const sampleProducts: Product[] = [
      {
        id: 1,
        name: 'Pancit Canton',
        barcode: '4800016644801',
        alt_barcodes: ['4800016644999'],
        category: 'Instant Noodles',
        unit: 'pack',
        cost_price: 12,
        selling_price: 16,
        stock_qty: 10,
        low_stock_threshold: 3,
        is_pinned: 1,
        created_at: '2026-12-05',
        updated_at: '2026-12-05',
      },
    ];

    saveProductsCache(sampleProducts);
    expect(getProductsCache()).toHaveLength(1);
    expect(getProductsCache()[0].stock_qty).toBe(10);

    enqueueOfflineSale(
      {
        items: [{ product_id: 1, qty: 3 }],
        payment_type: 'cash',
        cash_received: 50,
      },
      48
    );

    expect(getOfflineSales()).toHaveLength(1);
    expect(getProductsCache()[0].stock_qty).toBe(7);

    decrementCachedProducts([{ product_id: 1, qty: 2 }]);
    expect(getProductsCache()[0].stock_qty).toBe(5);
  });
});
