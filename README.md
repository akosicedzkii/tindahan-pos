# TindahanPOS — Sari-Sari Store Inventory & Phone Scanner

A mobile-first, full-stack inventory and Point-of-Sale (POS) web application built for sari-sari stores, using your phone's camera as a barcode/QR scanner.

## Features
- **Phone Camera Barcode & QR Scanner** (`html5-qrcode`): Scan manufacturer barcodes (EAN-13, UPC, Code-128) or custom QR codes at checkout, when adding products, or when restocking. Includes manual entry and photo-upload fallbacks.
- **POS / Quick Checkout**: Fast item search, category filters, basket management, Cash payment with quick peso bills & *sukli* (change) calculation, or **Utang (Listahan)** checkout.
- **Inventory Management**: Full product CRUD, stock-in / deduction / adjustment, low-stock and out-of-stock alerts, and automatic QR code generation for unbarcoded (*tingi*) items.
- **Utang (Customer Credit) Tracker**: Track unpaid and partial *utang*, record partial or full *bayad* (payments), and add manual *utang* entries.
- **QR Label Generator**: Generate and print QR code labels for *tingi* items (repacked sugar, cooking oil, ice, candies, jars).
- **Dashboard & Sales History**: Daily sales, estimated profit, active *utang* total, and transaction logs.

## Running Locally

### 1. Start the Backend Server (port 3001)
```bash
cd server
npm install
npm start
```
The server automatically initializes and seeds the SQLite database at `server/data/sari_sari.db`.

### 2. Start the Frontend Dev Server (port 5173) — or serve the built app
In development:
```bash
cd client
npm install
npm run dev
```
Or in production (single server on port `3001`):
```bash
cd client && npm run build
cd ../server && npm start
```
Then open `http://localhost:3001`.

## Using Your Phone as a Barcode/QR Scanner on Wi-Fi
Mobile browsers require **HTTPS** (or `localhost`) to allow camera access (`getUserMedia`).
- If you open the app on your phone via a local IP (e.g., `http://192.168.1.10:3001`), the browser will block the live camera unless served over HTTPS.
- To enable live camera scanning on your phone over Wi-Fi, expose port `3001` (or `5173`) using an HTTPS tunnel such as `cloudflared tunnel --url http://localhost:3001` or `ngrok http 3001`, or configure local TLS with `mkcert`.
- You can also use the **Manual Barcode Entry** or **Scan from Photo** options inside the scanner dialog at any time.
