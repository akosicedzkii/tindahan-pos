export interface AuthUser {
  id: number;
  email: string;
  store_name: string;
  is_admin?: boolean;
  plan?: 'trial' | 'monthly' | 'lifetime' | null;
  trial_ends_at?: string | null;
  trial_days_left?: number | null;
  trial_expired?: boolean;
  needs_plan_selection?: boolean;
  plan_payment_ref?: string | null;
  plan_expires_at?: string | null;
  plan_verified?: boolean;
}

export interface AdminUserRecord {
  id: number;
  email: string;
  store_name: string;
  is_active: number;
  is_admin: number;
  plan?: 'trial' | 'monthly' | 'lifetime' | null;
  trial_ends_at?: string | null;
  plan_payment_ref?: string | null;
  plan_expires_at?: string | null;
  plan_verified?: number;
  created_at: string;
  product_count: number;
  sale_count: number;
  active_reset_code: string | null;
}

export interface IssueReport {
  id: number;
  user_id: number;
  store_name: string;
  user_email: string;
  category: string;
  subject: string;
  description: string;
  status: 'open' | 'in_progress' | 'resolved';
  admin_note: string | null;
  created_at: string;
  updated_at: string;
}

export interface AdminDashboardData {
  total_users: number;
  active_users: number;
  pending_users: number;
  open_resets: number;
  total_products: number;
  total_sales_count: number;
  total_gmv: number;
  total_profit: number;
  total_unpaid_utang: number;
  open_issues: number;
  in_progress_issues: number;
  resolved_issues: number;
  top_stores: {
    id: number;
    store_name: string;
    email: string;
    product_count: number;
    sale_count: number;
    total_revenue: number;
  }[];
  recent_issues: IssueReport[];
}

export interface Product {
  id: number;
  name: string;
  barcode: string | null;
  alt_barcodes?: string[];
  category: string;
  unit: string;
  cost_price: number;
  selling_price: number;
  stock_qty: number;
  low_stock_threshold: number;
  expiry_date?: string | null;
  is_pinned?: number;
  parent_product_id?: number | null;
  pack_size?: number | null;
  created_at: string;
  updated_at: string;
}

export interface SaleItem {
  id?: number;
  sale_id?: number;
  product_id: number;
  product_name: string;
  qty: number;
  unit_price: number;
  unit_cost: number;
  subtotal: number;
}

export interface Sale {
  id: number;
  total_amount: number;
  total_cost: number;
  payment_type: 'cash' | 'utang' | 'gcash' | 'maya';
  payment_ref?: string | null;
  cash_received: number;
  change_amount: number;
  customer_name: string | null;
  status?: 'completed' | 'cancelled';
  cancel_reason?: string | null;
  cancelled_at?: string | null;
  created_at: string;
  item_count?: number;
  items?: SaleItem[];
}

export interface Expense {
  id: number;
  category: string;
  description: string;
  amount: number;
  created_at: string;
}

export interface ServiceTransaction {
  id: number;
  service_type: 'eload' | 'gcash_in' | 'gcash_out';
  provider_or_customer: string;
  amount: number;
  fee: number;
  reference_no: string | null;
  created_at: string;
}

export interface UtangPayment {
  id: number;
  utang_id: number;
  amount: number;
  created_at: string;
}

export interface UtangRecord {
  id: number;
  customer_name: string;
  phone: string | null;
  total_owed: number;
  paid_amount: number;
  balance: number;
  status: 'unpaid' | 'partial' | 'paid';
  sale_id: number | null;
  notes: string | null;
  due_date?: string | null;
  created_at: string;
  updated_at: string;
  payments: UtangPayment[];
}

export interface ChartPoint {
  label_num: number;
  label: string;
  revenue: number;
  profit: number;
  count: number;
}

export interface TopProductStat {
  product_id: number | null;
  product_name: string;
  units_sold: number;
  revenue: number;
  profit: number;
}

export interface CategoryStat {
  category: string;
  units_sold: number;
  revenue: number;
}

export interface DashboardData {
  filter: { year: string; month: string };
  availableYears: string[];
  period: {
    revenue: number;
    profit: number;
    cost: number;
    transaction_count: number;
    items_sold: number;
    margin_pct: number;
    cash_total: number;
    utang_total: number;
    gcash_total: number;
    maya_total: number;
    cash_count: number;
    utang_count: number;
    gcash_count: number;
    maya_count: number;
    expenses_total: number;
    service_fees_total: number;
    net_profit: number;
  };
  today: {
    today_sales: number;
    today_profit: number;
    today_cash_sales: number;
    today_gcash_sales: number;
    today_maya_sales: number;
    today_transactions: number;
  };
  shiftSummary: {
    cash_sales: number;
    gcash_sales: number;
    maya_sales: number;
    utang_collected: number;
    service_fees: number;
    expenses: number;
    expected_drawer_cash: number;
  };
  chartMode: 'daily' | 'monthly' | 'yearly';
  chartData: ChartPoint[];
  topProducts: TopProductStat[];
  categoryBreakdown: CategoryStat[];
  total_unpaid_utang: number;
  active_utang_count: number;
  total_products: number;
  total_units: number;
  total_cost_value: number;
  total_retail_value: number;
  out_of_stock_count: number;
  low_stock_count: number;
  lowStockItems: Product[];
  expiringSoonItems: Product[];
  recentSales: Sale[];
}

export interface CartItem {
  product: Product;
  qty: number;
}

export const CATEGORIES = [
  'All',
  'Beverages',
  'Canned Goods',
  'Instant Noodles',
  'Coffee/Sachet',
  'Snacks',
  'Toiletries',
  'Tingi/Misc',
] as const;

export const UNITS = ['pcs', 'pack', 'sachet', 'bottle', 'can', 'box'] as const;

export const MONTHS = [
  { value: 'all', label: 'All months' },
  { value: '01', label: 'January' },
  { value: '02', label: 'February' },
  { value: '03', label: 'March' },
  { value: '04', label: 'April' },
  { value: '05', label: 'May' },
  { value: '06', label: 'June' },
  { value: '07', label: 'July' },
  { value: '08', label: 'August' },
  { value: '09', label: 'September' },
  { value: '10', label: 'October' },
  { value: '11', label: 'November' },
  { value: '12', label: 'December' },
] as const;

export function formatPeso(amount: number): string {
  return `₱${Number(amount || 0).toLocaleString('en-PH', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}
