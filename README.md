# TindahanPOS — Sari-Sari Store SaaS POS, Inventory & Phone Scanner

A mobile-first, multi-tenant SaaS inventory, Point-of-Sale (POS), and *utang* ledger built for Philippine sari-sari stores, using your phone camera as a barcode/QR scanner.

> See [MEMORY.md](./MEMORY.md) for full architecture, database schema, security rules, and deployment details.

## Features
- **Phone Camera Barcode & QR Scanner** (`html5-qrcode`): Scan retail barcodes or custom QR stickers with manual entry and photo-upload fallbacks.
- **Fast POS & Checkout**: `×1/×2/×5/×10` multipliers, **Cash** (*sukli* calculator + quick peso bills), **GCash**, **Maya** (with reference #), and **Utang (*Listahan*)**.
- **Offline POS Queue**: Saves sales locally in `localStorage` when offline and syncs automatically when back online.
- **Services & Expenses (*Gastos*)**: Track **E-Load**, **GCash Cash-In/Out** fees, and store expenses for **True Net Profit** and **End-of-Day Cash Drawer Summary**.
- **Inventory & Expiry Alerts**: Low-stock alerts, 14-day **Expiring Soon** / **Expired** badges, QR label printing for *tingi* items, and 1-click CSV exports.
- **Multi-Tenant SaaS & Admin Portal**: Email registration, admin activation (`martinezcederic@gmail.com`), 7-day free trial / ₱99 mo / ₱5,000 lifetime plans, password reset codes, and client issue reporting.
- **Installable PWA**: Works on Android, iOS, and Desktop with offline app shell caching.

---

## Run Locally on Any Device (Windows, macOS, Linux)

### Prerequisites
- **Node.js 20+** and **npm**
- **Git**

### 1. Clone & Install Dependencies
```bash
git clone https://github.com/akosicedzkii/tindahan-pos.git
cd tindahan-pos

cd client && npm install
cd ../cloudflare && npm install
```

### 2. Initialize Local D1 Database
```bash
cd cloudflare
npm run db:init:local
```

### 3. Build Frontend & Run Unified Local Server (Recommended)
```bash
# Build React/Vite frontend into client/dist
cd ../client
npm run build

# Start local Cloudflare Worker + D1 + Static Assets on http://localhost:8787
cd ../cloudflare
npm run dev:local
```
Open **http://localhost:8787** in your browser.

### 4. Hot-Reload Development Mode (Optional)
Run two terminals:
- **Terminal 1 (Worker + Local D1 on port 8787):**
  ```bash
  cd cloudflare && npm run dev:local
  ```
- **Terminal 2 (Vite Dev Server on port 5173, proxies `/api` to `8787`):**
  ```bash
  cd client && npm run dev
  ```
Open **http://localhost:5173**.

### 5. First Local Admin / Store Account
- Register `martinezcederic@gmail.com` in the UI to automatically create an active **Admin** account, or activate any local test user directly in local D1:
  ```bash
  cd cloudflare
  npx wrangler d1 execute tindahan-pos-db --local --command "UPDATE users SET is_active = 1;"
  ```

---

## Using Your Phone as a Barcode/QR Scanner on Wi-Fi
Mobile browsers require **HTTPS** (or `localhost`) for camera access (`getUserMedia`):
- To scan with your phone camera over Wi-Fi against your local server, expose port `8787` with `cloudflared tunnel --url http://localhost:8787` or `ngrok http 8787`.
- You can also use **Manual Barcode Entry** or **Scan from Photo** inside the scanner at any time.
