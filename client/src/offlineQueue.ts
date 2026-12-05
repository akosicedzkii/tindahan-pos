import { api } from './api';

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
  };
}

const QUEUE_KEY = 'tindahan_offline_sales_queue';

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
      // Keep if network error; drop if server rejected validation (4xx)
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
