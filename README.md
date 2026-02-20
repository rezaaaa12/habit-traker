# Habit Tracker Produktivitas (React + Vite)

Aplikasi web untuk mencatat dan memantau kebiasaan harian, dibangun dengan React agar siap di-deploy ke Vercel.

## Fitur
- Tambah habit dengan kategori
- Checklist habit per hari
- Hitung streak otomatis (hari beruntun)
- Statistik: total habit, selesai hari ini, persentase penyelesaian
- Data tersimpan lokal di browser (`localStorage`)

## Jalankan Lokal
1. Install dependency:
   ```bash
   npm install
   ```
2. Copy environment file:
   ```bash
   cp .env.example .env
   ```
3. Jalankan frontend:
   ```bash
   npm run dev
   ```
4. Jalankan server notifikasi Telegram (terminal terpisah):
   ```bash
   npm run dev:server
   ```
5. Buka URL frontend dari terminal (biasanya `http://localhost:5173`).

## Telegram Bot (Server-Based Reminder)
Fitur ini membuat reminder tetap terkirim walau browser tidak dibuka, selama server backend aktif 24/7.

### 1) Setup Bot Telegram
1. Buat bot lewat `@BotFather` dan ambil token.
2. Chat bot kamu minimal sekali di Telegram.
3. Ambil `chat_id` (misalnya via `@userinfobot` atau endpoint getUpdates Telegram).

### 2) Isi file `.env`
```env
TELEGRAM_BOT_TOKEN=isi_token_bot
TELEGRAM_CHAT_ID=isi_chat_id
REMINDER_TIMES=07:00,20:00
TZ=Asia/Jakarta
PORT=8787
VITE_BACKEND_URL=http://localhost:8787
```

### 3) API backend yang tersedia
- `GET /api/health` → cek status server/scheduler
- `POST /api/metrics` → sinkron data habit dari frontend
- `POST /api/telegram/test` → test kirim pesan Telegram

### Catatan Deploy
- Frontend bisa di-host di Vercel.
- Backend Telegram sebaiknya di-host di layanan yang selalu aktif (VPS, Railway, Render, Fly.io), karena scheduler butuh proses berjalan terus.

## Build Production
```bash
npm run build
```
Hasil build ada di folder `dist`.

## Deploy ke Vercel
### Opsi 1 (Paling cepat lewat dashboard)
1. Push project ini ke GitHub.
2. Login ke Vercel dan pilih **Add New Project**.
3. Import repository ini.
4. Framework akan terdeteksi sebagai **Vite**.
5. Klik **Deploy**.

### Opsi 2 (Vercel CLI)
1. Install CLI:
   ```bash
   npm i -g vercel
   ```
2. Deploy:
   ```bash
   vercel
   ```
3. Untuk production deploy:
   ```bash
   vercel --prod
   ```

## Scripts
- `npm run dev` → frontend React (Vite)
- `npm run dev:server` → backend Telegram scheduler
- `npm run build` → build production frontend
