import { api } from './api';
import type { Product } from './types';

export interface OfflineSalePayload {
  localId: string;
  queuedAt: string;
  totalAmount: number;
  payload: {
    items: { product_id: number; qty: number }[];
    payment_type: 'cash' | 'utang' | 'gcash' | 'maya';
    payment_ref?: string;
    cash_received?: number;
    customer_name?: string;
    customer_phone?: string;
    notes?: string;
    due_date?: string;
  };
}

const QUEUE_KEY = 'tindahan_offline_sales_queue';
const PRODUCTS_CACHE_KEY = 'tindahan_products_cache';

export function saveProductsCache(products: Product[]) {
  try {
    localStorage.setItem(PRODUCTS_CACHE_KEY, JSON.stringify(products));
  } catch {
    // ignore storage quota errors
  }
}

export function getProductsCache(): Product[] {
  try {
    const raw = localStorage.getItem(PRODUCTS_CACHE_KEY);
    return raw ? (JSON.parse(raw) as Product[]) : [];
  } catch {
    return [];
  }
}

export function decrementCachedProducts(items: { product_id: number; qty: number }[]) {
  const cached = getProductsCache();
  if (cached.length === 0) return;
  const qtyMap = new Map<number, number>();
  for (const it of items) {
    qtyMap.set(it.product_id, (qtyMap.get(it.product_id) || 0) + it.qty);
  }
  const updated = cached.map((p) => {
    const dec = qtyMap.get(p.id);
    if (!dec) return p;
    return { ...p, stock_qty: Math.max(0, p.stock_qty - dec) };
  });
  saveProductsCache(updated);
}

export function getOfflineSales(): OfflineSalePayload[] {
  try {
    const raw = localStorage.getItem(QUEUE_KEY);
    return raw ? (JSON.parse(raw) as OfflineSalePayload[]) : [];
  } catch {
    return [];
  }
}

export function enqueueOfflineSale(
  payload: OfflineSalePayload['payload'],
  totalAmount: number
): OfflineSalePayload {
  const entry: OfflineSalePayload = {
    localId: `offline-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    queuedAt: new Date().toISOString(),
    totalAmount,
    payload,
  };
  const current = getOfflineSales();
  current.push(entry);
  localStorage.setItem(QUEUE_KEY, JSON.stringify(current));
  decrementCachedProducts(payload.items);
  window.dispatchEvent(new CustomEvent('tindahan:queue-changed'));
  return entry;
}

export async function syncOfflineSales(): Promise<{ synced: number; failed: number }> {
  const queue = getOfflineSales();
  if (queue.length === 0) return { synced: 0, failed: 0 };

  const remaining: OfflineSalePayload[] = [];
  let synced = 0;

  for (const item of queue) {
    try {
      await api.createSale(item.payload);
      synced += 1;
    } catch (err) {
      if (err instanceof TypeError || !navigator.onLine) {
        remaining.push(item);
      } else {
        remaining.push(item);
      }
    }
  }

  localStorage.setItem(QUEUE_KEY, JSON.stringify(remaining));
  window.dispatchEvent(new CustomEvent('tindahan:queue-changed'));
  return { synced, failed: remaining.length };
}
