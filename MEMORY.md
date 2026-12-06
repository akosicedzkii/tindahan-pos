# TindahanPOS — Project Memory

> Canonical project context for developers and AI assistants working on **TindahanPOS** across any device.
> **Security rule:** Never store API tokens, GitHub PATs, or passwords in this file or in git.

---

## 1. Overview & Live Deployment
- **Product:** Mobile-first SaaS POS, Inventory, Barcode/QR Scanner, Utang (*Listahan*), E-Load/GCash Services, and *Gastos* Ledger for Philippine Sari-Sari Stores.
- **GitHub Repository:** `akosicedzkii/tindahan-pos` (`main`)
- **Cloudflare Worker:** `tindahan-pos` (`account_id = 0205e9b5fa88ebc9f961c40bf3dcf53b`)
- **Cloudflare D1 Database:** `tindahan-pos-db` (`database_id = fd964470-1328-49ec-9f55-5ebeabf5e970`)
- **Live URL:** `https://tindahan-pos.martinezcederic.workers.dev`
  - To remove `martinezcederic` from the URL: either rename the `workers.dev` subdomain in Cloudflare Dashboard (**Workers & Pages → Overview → Subdomain → Change**), or add a custom domain in `cloudflare/wrangler.toml` with `workers_dev = false` and `routes = [{ pattern = "app.yourdomain.com", custom_domain = true }]`.

---

## 2. Repository Structure
- `client/` — React 19 + TypeScript + Vite + Tailwind CSS v4 + Motion + `lucide-react` + `html5-qrcode` + `qrcode` + PWA (`public/manifest.webmanifest`, `public/sw.js`, `public/_headers`, `public/demo.mp4`, `public/demo-poster.png`).
- `cloudflare/` — Production & local edge backend using **Hono** (`src/index.ts`), **Cloudflare D1** (`schema.sql`), and **Workers Static Assets** (`../client/dist`).
- `server/` — Legacy single-store Express + SQLite prototype (superseded by `cloudflare/`).

---

## 3. Core Features & Business Rules

### Authentication, Admin Portal & SaaS Multi-Tenancy
- **Multi-tenant isolation:** Every store-owned table (`products`, `sales`, `utang_records`, `stock_movements`, `expenses`, `service_transactions`, `issue_reports`) is scoped by `user_id`.
- **Registration & Admin Approval:**
  - New stores register with email, store name, and password (`is_active = 0` by default).
  - Admin (`martinezcederic@gmail.com`, `is_admin = 1`) approves/deactivates accounts in **Admin Portal** (`AdminView.tsx`).
- **Password Reset:** Users request a reset (`POST /api/auth/forgot-password`), generating a 6-character code visible to the admin in Admin Portal (`active_reset_code`), then complete reset at `POST /api/auth/reset-password`.
- **Issue Reporting:** Clients can submit bug/support issues (`ReportIssueModal.tsx` → `issue_reports`), which the admin tracks and updates (`open`, `in_progress`, `resolved`) in Admin Portal.

### Post-Approval Plan Selection & 7-Day Free Trial
- Once approved (`is_active = 1`) and signing in with `plan = NULL`, non-admin users are prompted by `PlanModal.tsx` to choose:
  1. **7-Day Free Trial (`trial`):** `₱0` for 7 days (`trial_ends_at = +7 days` in PH time UTC+8). Cannot be reused once `trial_ends_at` is set.
  2. **Monthly Plan (`monthly`):** `₱99 / month`.
  3. **Lifetime Store License (`lifetime`):** `₱5,000` one-time payment.
- Active trial users see a countdown banner (`7-Day Free Trial · X days remaining`) with an **Upgrade Plan** button.
- When `needs_plan_selection` or `trial_expired` is true, `authMiddleware` returns HTTP `402` on store API routes (while allowing `/api/auth/*` and `/api/issues*`) and `PlanModal` prompts for upgrade.

### Store Operations
- **POS Counter (`PosView.tsx`):**
  - Inline phone camera barcode/QR scanner (`html5-qrcode`), name/barcode search, `×1/×2/×5/×10` tap multipliers, draggable mobile cart sheet.
  - Payment methods: `Cash` (quick peso bills + *sukli*), `GCash` (optional `payment_ref`), `Maya` (optional `payment_ref`), `Utang` (customer name, phone, notes).
  - **Offline POS Queue (`offlineQueue.ts`):** Saves sales to `localStorage` when offline or on network error, shows pending sync banner in `App.tsx`, and auto-syncs on `window` `online` event.
- **Inventory & Expiry Alerts (`InventoryView.tsx`):**
  - Add/edit products, quick restock, low-stock alerts, optional `expiry_date` (`Expired` / `Expiring Soon` within 14 days badges + filter toggle).
  - *Note on same-name products:* `UNIQUE(user_id, barcode)` allows multiple products with the same name as long as barcodes differ.
- **Services & Expenses (`ServicesView.tsx`):**
  - **E-Load & GCash Cash-In / Cash-Out:** Tracks `amount` and `fee` (*tubo*).
  - **Store Expenses (*Gastos*):** Tracks `category`, `description`, and `amount`.
- **Dashboard (`DashboardView.tsx`):**
  - Year/Month/All-time filters, **True Net Profit** (`gross_profit + service_fees_total - expenses_total`), **Today's Shift & Cash Drawer Summary** (`cash_sales + utang_collected + service_fees - expenses`), **14-day Expiring Soon** alerts, and **Export CSV** buttons.
- **Sales Log (`SalesHistoryView.tsx`):** Filter by `All`, `Cash`, `GCash`, `Maya`, `Utang`, view `Ref:`, cancel/undo sales, and export CSV.
- **QR Labels (`QrLabelsView.tsx`):** Generate and print scannable QR stickers for *tingi* items.

### Homepage, Demo Video & PWA
- **Homepage (`LandingView.tsx`):** Hero, **1-Minute Narrated Demo Video** (`/demo.mp4` + `/demo-poster.png`, `en-PH-RosaNeural` voiceover), 12 feature cards, ₱99/mo & ₱5,000 Lifetime pricing, and 1-tap **Install App** button.
- **PWA (`manifest.webmanifest`, `sw.js` v2, `usePwaInstall.ts`):** Installable on Android, iOS (Share → Add to Home Screen), and Desktop Chrome/Edge.

---

## 4. Database Schema (`cloudflare/schema.sql`)
All timestamps default to Philippine Time (`datetime('now', '+8 hours')`).
- `users` (`id`, `email`, `store_name`, `password_hash`, `is_active`, `is_admin`, `plan`, `plan_selected_at`, `trial_ends_at`, `created_at`)
- `sessions` (`token`, `user_id`, `expires_at`, `created_at`)
- `password_resets` (`token`, `user_id`, `expires_at`, `used`, `created_at`)
- `products` (`id`, `user_id`, `name`, `barcode`, `category`, `unit`, `cost_price`, `selling_price`, `stock_qty`, `low_stock_threshold`, `expiry_date`, `created_at`, `updated_at`)
- `sales` (`id`, `user_id`, `total_amount`, `total_cost`, `payment_type`, `payment_ref`, `cash_received`, `change_amount`, `customer_name`, `status`, `cancel_reason`, `cancelled_at`, `created_at`)
- `sale_items` (`id`, `sale_id`, `product_id`, `product_name`, `qty`, `unit_price`, `unit_cost`, `subtotal`)
- `utang_records` (`id`, `user_id`, `customer_name`, `phone`, `total_owed`, `paid_amount`, `status`, `sale_id`, `notes`, `created_at`, `updated_at`)
- `utang_payments` (`id`, `utang_id`, `amount`, `created_at`)
- `stock_movements` (`id`, `user_id`, `product_id`, `type`, `qty_change`, `note`, `created_at`)
- `expenses` (`id`, `user_id`, `category`, `description`, `amount`, `created_at`)
- `service_transactions` (`id`, `user_id`, `service_type`, `provider_or_customer`, `amount`, `fee`, `reference_no`, `created_at`)
- `issue_reports` (`id`, `user_id`, `store_name`, `user_email`, `category`, `subject`, `description`, `status`, `admin_note`, `created_at`, `updated_at`)

---

## 5. Security Architecture
- **Password Hashing:** Web Crypto `PBKDF2` with `SHA-256`, 100,000 iterations, random 16-byte salt, constant-time comparison.
- **Cookie-Only Auth:** `HttpOnly; SameSite=Lax; Secure` cookie (`tindahan_session`). No tokens returned in JSON or stored in `localStorage`.
- **Rate Limiting & Lockout:** 15 req/min per IP on `POST /api/auth/*`; 5 failed reset attempts invalidate active reset codes.
- **Security Headers:** `Strict-Transport-Security`, `Content-Security-Policy` (`camera=(self)` for scanner), `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy`, `Permissions-Policy` via `cloudflare/src/index.ts` and `client/public/_headers`.
- **SQL & CSV Safety:** Parameterized D1 `.bind(...)` queries; `toCsv()` neutralizes leading `=`, `+`, `-`, `@`, `\t`, `\r` characters.

---

## 6. Running Locally on Another Device
See `README.md` for full setup commands. Quick summary:
1. Install dependencies in `client/` and `cloudflare/` (`npm install`).
2. Initialize local D1 in `cloudflare/`: `npm run db:init:local`.
3. Build frontend in `client/`: `npm run build` (or run `npm run dev` on port `5173`, which proxies `/api` to `http://127.0.0.1:8787`).
4. Start local Worker + D1 in `cloudflare/`: `npm run dev:local` (port `8787`).
5. Register `martinezcederic@gmail.com` first in the local app to auto-become Admin, or activate test users in local D1 via `npx wrangler d1 execute tindahan-pos-db --local --command "UPDATE users SET is_active = 1;"`.
