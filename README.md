# Project Header

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="public/logo/logo-lengkap-latar-gelap.svg">
    <img src="public/logo/logo-lengkap.svg" alt="Logo Sanggah" width="320">
  </picture>
</p>

<p align="center"><strong>Sanggah</strong>: Uji bukti sebelum banding</p>

<p align="center"><a href="https://sanggah.vercel.app">https://sanggah.vercel.app</a></p>

<p align="center"><img src="docs/tangkapan/beranda.png" alt="Beranda Sanggah: judul Uji bukti banding retur sebelum Anda mengajukannya, tombol Buka kasus contoh dan Buat kasus baru, serta cuplikan kasus contoh asli dengan foto packing B1 sebelum dikirim, foto retur B3 tanpa tutup botol, argumen Pembela P1, bantahan Penguji berstatus Lemah, dan kekuatan kasus Perlu bukti" width="800"></p>

### Apa itu Sanggah

Sanggah membantu seller Shopee menguji bukti sebelum mengajukan banding retur.

- **Untuk siapa:** seller yang menerima pengajuan pengembalian barang atau dana dari pembeli dan ingin membandingnya.
- **Masalahnya:** banding bisa ditolak bila buktinya tidak memenuhi syarat Shopee atau tidak benar-benar mendukung alasan seller. Seller sering baru tahu buktinya kurang setelah banding ditolak.
- **Solusinya:** seller mengunggah foto bukti. Agen AI membaca foto, mencocokkan bukti dengan syarat Shopee, lalu menyusun argumen dan membantahnya sendiri. Seller melihat kekuatan kasus (Kuat, Perlu bukti, atau Lemah) beserta alasannya, lalu memutuskan sendiri.

Sanggah bukan chatbot. Sanggah tidak menuduh pembeli menipu dan tidak mengajukan banding atas nama seller. Keputusan akhir selalu di tangan seller, dan keputusan banding tetap di tangan Shopee.

### Konteks lomba dan tim

Karya untuk Tech League 2026, kategori Software Development, GDG on Campus IPB.

Nama Tim: Demi Porto
| Nama | Peran |
|---|---|
| Christian Imanuel Admojo | Ketua, perancangan produk, pengembangan aplikasi dan agen AI dengan Claude Code, serta deployment |
| Ahmad Rafi Rafif | [PERAN] |


# Key Features

### Fitur yang tersedia

- **Kasus contoh tanpa kuota.** Ada tiga kasus contoh dengan foto dan jawaban AI asli, dan tiga kasus contoh simulasi dengan ilustrasi. Data pesanan semua kasus contoh dibuat tim. Kasus contoh bisa dibuka siapa saja tanpa memakai kuota AI.
- **Buat kasus.** Seller mengisi data pesanan, kategori retur, alasan dan tuntutan pembeli, batas waktu banding, klaim seller (opsional), dan chat (opsional). Ada tiga kategori sesuai aturan Shopee: barang retur tidak lengkap, barang retur berbeda atau sudah dipakai, serta jumlah barang atau dana yang diajukan pembeli salah. Nomor telepon dan email di teks bebas diganti `[disamarkan]` sebelum disimpan.
- **Penutup foto di perangkat.** Sebelum diunggah, foto dibuka di alat penutup. Bagian yang ditutup dilukis hitam ke piksel foto, lalu foto diekspor ulang. Untuk label resi, seluruh foto tertutup dari awal dan seller hanya membuka bagian nomor resi. Alat ini bisa dipakai dengan mouse, sentuhan, dan keyboard.
- **Unggah bukti.** Ada empat jenis foto: foto packing, label resi, klaim pembeli, dan barang retur. Paling banyak 6 foto per kasus, JPEG atau WebP, maksimal 2 MB, dan sisi terpanjang 1600 px. Server memeriksa isi berkas, bukan nama berkasnya, dan menolak foto yang masih membawa metadata EXIF atau XMP. Setiap foto diberi nomor bukti tetap (B1, B2, B3, dan seterusnya).
- **Periksa bukti.** Pemeriksaan AI berjalan di server. Selama berjalan, layar menampilkan langkah yang sedang dikerjakan dan lama berjalannya. Halaman boleh ditutup lalu dibuka lagi. Bila layanan AI sibuk di tengah jalan, tombol "Lanjutkan pemeriksaan" atau "Lanjutkan uji argumen" bisa dipakai satu kali.
- **Ruang sidang.** Satu halaman berisi tiga panel: bukti, hasil pemeriksaan, dan keputusan. Saat seller memilih argumen atau syarat, bukti yang dirujuk ikut disorot.
- **Keputusan seller.** Seller bisa memilih "Setujui" (memilih argumen dan mengubah kalimatnya, lalu "Setujui banding"), "Ubah penilaian" (lalu "Simpan penilaian"), atau "Tolak" (lalu "Tolak banding"). Keputusan bisa dibatalkan dengan "Batalkan keputusan". Setiap keputusan disimpan sebagai catatan baru. Hasil sistem tidak pernah ditimpa.
- **Berkas banding.** Teks banding disusun kode dari argumen yang disetujui. Berkas bisa dicetak lewat browser (termasuk simpan sebagai PDF) atau teksnya disalin.
- **Riwayat.** Setiap kasus punya catatan langkah agen, keputusan, dan perubahan bukti.
- **Hapus kasus sekarang.** Seller bisa menghapus kasus beserta fotonya tanpa menunggu 48 jam, kecuali saat pemeriksaan AI sedang berjalan.
- **Coba periksa sendiri dengan foto ini.** Kasus contoh asli bisa disalin menjadi kasus milik seller, lalu diperiksa ulang dengan AI.

### Cara kerja agen

Agen bekerja dengan empat peran.

| Peran | Tugas |
|---|---|
| Koordinator | Menyusun rencana, lalu menjalankan alat satu per satu: membaca data pesanan dan chat, mencari syarat bukti Shopee, meminta Pembaca foto membaca foto, dan menilai setiap syarat. |
| Pembaca foto | Membaca setiap foto dengan model foto. Ia mencatat isi foto packing, mencari setiap bagian barang di setiap foto retur, dan menilai apakah barang yang kembali sama dengan barang yang dikirim. |
| Pembela | Menyusun paling banyak 3 argumen banding. Setiap argumen wajib merujuk nomor bukti yang ada dan terbaca. |
| Penguji | Membantah setiap argumen Pembela dalam panggilan terpisah. Ia menulis celah terkuat dan menilai argumen itu bertahan, lemah, atau gugur. |

Teks di foto dan chat diperlakukan sebagai data, bukan perintah. Bidang hitam pada foto dijelaskan ke agen sebagai penutup privasi dari seller, bukan kerusakan atau bukti yang disembunyikan.

### Siapa yang menentukan apa

| Bagian | Ditulis AI | Dihitung kode | Diputuskan manusia |
|---|---|---|---|
| Rencana pemeriksaan | Ya | Urutan alat dan batas panggilan dijaga kode | |
| Foto yang dibaca | | Ya. Semua foto sah selalu dikirim | Seller memilih dan menutup foto |
| Isi foto (bagian yang terlihat, ciri barang) | Ya | Nomor bukti yang tidak ada ditolak | |
| Arah temuan (mendukung, belum pasti, bertentangan) | | Ya, dari hasil baca foto | |
| Barang sama atau berbeda | Ciri di setiap foto | Keputusan sama atau berbeda | |
| Status syarat (Terpenuhi, Kurang, Tidak jelas) | Ya, dengan penjelasan | Foto packing tidak boleh memenuhi syarat paket retur | |
| Argumen banding | Ya (Pembela) | Argumen tanpa bukti yang pasti dibuang | Seller memilih dan boleh mengubah kalimat |
| Bantahan | Ya (Penguji) | Status yang tidak didukung bukti diturunkan | |
| Kekuatan kasus dan saran | | Ya | |
| Teks berkas banding | | Ya, tanpa AI | Seller menyetujui |
| Banding diajukan atau tidak | | | Seller, lalu Shopee yang memutuskan |

### Privasi

- **Foto ditutup di perangkat.** Foto asli dan nama berkas asli tidak pernah dikirim ke server.
- **Data yang dikirim ke Google.** Foto yang sudah ditutup dan isi kasus, kecuali nomor pesanan dan tanggal, dikirim ke layanan Gemini API. Harga hanya dikirim untuk kategori jumlah barang atau dana salah. Teks persetujuan di aplikasi menyebut bahwa data ini dapat dipakai Google untuk mengembangkan produknya. Pemeriksaan hanya bisa dimulai setelah seller mencentang persetujuan itu.
- **Masa simpan.** Kasus pengunjung tidak bisa dibuka lagi setelah 24 jam, dan dihapus permanen beserta fotonya paling lambat 48 jam. Pembersihan otomatis berjalan tiga kali sehari. Salinan cadangan di penyedia database bisa tersimpan lebih lama, seperti dijelaskan di halaman [Privasi](https://sanggah.vercel.app/privasi).
- **Tanpa akun.** Sesi memakai cookie acak. Database hanya menyimpan hash cookie itu. Foto disimpan di bucket privat dan hanya tampil lewat tautan sementara yang berlaku 10 menit.

# Tech Stack

### Teknologi

Versi diambil dari `package.json` dan versi yang terpasang menurut `package-lock.json`.

| Teknologi | Versi | Kegunaan |
|---|---|---|
| Next.js (App Router) | 16.5.3 | Halaman, server action, route API, pekerjaan latar lewat `after()` |
| React | 19.3.1 | Antarmuka |
| TypeScript | 5.9.3 | Bahasa, mode strict |
| Tailwind CSS | 4.3.3 | Gaya. Token warna dan font ada di `src/app/globals.css` |
| shadcn/ui dengan Base UI (`@base-ui/react`) | 4.24.1 / 1.10.0 | Komponen dasar antarmuka |
| lucide-react | 1.94.0 | Ikon |
| Zod | 4.6.7 | Validasi masukan dan jawaban model |
| Drizzle ORM / drizzle-kit | 0.45.4 / 0.31.11 | Akses database dan migrasi SQL |
| `@neondatabase/serverless` | 1.2.2 | Driver Neon Postgres |
| `@aws-sdk/client-s3`, `@aws-sdk/s3-request-presigner` | 3.1195.0 | Neon Object Storage (S3-compatible) dan tautan bertanda tangan |
| `@google/genai` | 3.12.0 | SDK resmi Gemini API |
| tsx | 4.23.16 | Menjalankan skrip dan tes TypeScript |
| ESLint | 10.17.0 | Lint |
| puppeteer-core | 26.3.0 | Uji tampilan dengan Microsoft Edge yang sudah terpasang |

Model AI bawaan: `gemini-3.5-flash-lite` untuk agen teks, `gemini-4-hydrogen` untuk membaca foto, dan `gemini-3.6-flash` sebagai model foto cadangan (aktif hanya bila diisi lewat variabel lingkungan).

### Arsitektur

```mermaid
flowchart LR
  B["Browser seller<br/>penutup foto, pengecil foto"]
  subgraph V["Vercel (region sin1)"]
    N["Next.js App Router<br/>halaman, server action, route API"]
    A["Pekerjaan latar after()<br/>agen pemeriksaan"]
    C["Vercel Cron<br/>3 kali sehari"]
  end
  DB[("Neon Postgres<br/>kasus, hasil, keputusan, kuota")]
  S[("Neon Object Storage<br/>bucket privat")]
  G["Gemini API"]

  B -- "formulir dan keputusan" --> N
  B -- "unggah foto lewat tautan bertanda tangan" --> S
  N -- "Drizzle ORM" --> DB
  N -- "periksa dan salin foto" --> S
  N --> A
  A -- "foto tertutup dan isi kasus" --> G
  A -- "simpan setiap langkah" --> DB
  C -- "GET /api/bersihkan dengan CRON_SECRET" --> N
```

### Alur agen

```mermaid
flowchart TD
  M["Seller klik Periksa bukti<br/>sesudah mencentang persetujuan"] --> K1["Koordinator menyusun rencana"]
  K1 --> K2["ambil_pesanan<br/>data pesanan dan chat"]
  K2 --> K3["cari_kebijakan<br/>syarat bukti Shopee"]
  K3 --> P["periksa_foto<br/>Pembaca foto membaca semua foto sah"]
  P --> H["Kode menghitung arah temuan<br/>dan identitas barang"]
  H --> K4["nilai_syarat<br/>Terpenuhi, Kurang, atau Tidak jelas"]
  K4 --> KK["Kode menghitung kekuatan awal"]
  KK --> PB["Pembela menyusun paling banyak 3 argumen"]
  PB --> PU["Penguji membantah setiap argumen"]
  PU --> KA["Kode menghitung kekuatan akhir dan saran<br/>Kuat, Perlu bukti, atau Lemah"]
  KA --> SL["Seller memutuskan<br/>setujui, ubah penilaian, atau tolak"]
  SL --> BB["Berkas banding disusun kode"]
```

### Struktur folder

```text
drizzle/              migrasi SQL database
public/
  kasus-asli/         foto kasus contoh asli (bukan lisensi MIT)
  logo/               logo Sanggah (bukan lisensi MIT)
scripts/              seed, migrasi data contoh, CORS bucket, dan uji
  sql/                SQL data kasus contoh
  uji-tampilan/       uji browser tanpa Google
  uji-kasus/          uji 10 kasus lewat alur pengguna
src/
  app/                halaman dan route API
  components/         ruang-sidang, unggah, situs, ilustrasi, ui
  data/               aturan Shopee dan kasus contoh
  db/                 skema Drizzle, klien, pembersihan
  lib/agen/           Koordinator, Pembaca foto, Pembela, Penguji, klien model
  lib/server/         sesi, kuota, unggah, pemeriksaan AI
  storage/            klien Object Storage
tests/                tes tanpa jaringan (npm test)
vercel.json           region dan jadwal cron
```

# System Prerequisites

- **Node.js 24.x** (sesuai `engines` di `package.json`) dan npm yang ikut terpasang. Pengembangan memakai npm 11.
- **Browser modern** untuk memakai aplikasi. Uji tampilan (`npm run uji:tampilan`, `npm run uji:contoh-asli`) memakai **Microsoft Edge** yang sudah terpasang, secara bawaan di `C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe`. Lokasi lain bisa diberikan lewat `--edge <lokasi>`.
- **Akun layanan:**
  - [Neon](https://neon.tech) untuk Postgres dan Object Storage;
  - [Google AI Studio](https://aistudio.google.com) untuk kunci Gemini API (tidak perlu dalam mode AI tiruan);
  - [Vercel](https://vercel.com) untuk deploy (tidak perlu untuk menjalankan di komputer sendiri).

Pengembangan Sanggah memakai paket gratis dari ketiga layanan itu. Karena itu kuota AI di situs demo kecil.

# Environment Variables

Isi variabel di berkas `.env.local` di akar proyek. Berkas ini diabaikan Git. Rahasia hanya dibaca di server dan tidak pernah memakai awalan `NEXT_PUBLIC_`. Saat server mulai, `src/instrumentation.ts` mencatat **nama** variabel wajib yang belum diisi, tidak pernah nilainya.

### Wajib

| Nama | Kegunaan | Cara mendapatkan |
|---|---|---|
| `DATABASE_URL` | Koneksi database untuk aplikasi (pooled) | Konsol Neon, connection string dengan pooling |
| `DATABASE_URL_UNPOOLED` | Koneksi langsung untuk migrasi (`drizzle-kit`), seed, dan skrip. Tidak dipakai aplikasi saat berjalan | Konsol Neon, connection string tanpa pooling |
| `STORAGE_ENDPOINT` | Alamat Object Storage (S3-compatible). Juga dipakai saat build untuk CSP | Pengaturan Object Storage di konsol Neon |
| `STORAGE_REGION` | Region Object Storage | Pengaturan Object Storage di konsol Neon |
| `STORAGE_ACCESS_KEY_ID` | Kunci akses Object Storage | Buat kunci akses di konsol Neon |
| `STORAGE_SECRET_ACCESS_KEY` | Kunci rahasia Object Storage | Didapat bersama kunci akses |
| `STORAGE_BUCKET` | Nama bucket privat. Skrip CORS hanya menerima `sanggah-bukti` | Buat bucket privat bernama `sanggah-bukti` |
| `GEMINI_API_KEY` | Kunci Gemini API untuk pemeriksaan AI. Tidak perlu dalam mode AI tiruan | Google AI Studio, menu API key |
| `CRON_SECRET` | Kunci route pembersihan `/api/bersihkan`, minimal 32 karakter. Vercel Cron mengirimnya sebagai `Authorization: Bearer` | Buat sendiri, misalnya `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"` |

### Opsional

Bila kosong, nilai bawaan di kode dipakai.

| Nama | Bawaan | Kegunaan |
|---|---|---|
| `GEMINI_MODEL_AGEN` | `gemini-3.5-flash-lite` | Model untuk Koordinator, Pembela, dan Penguji |
| `GEMINI_MODEL_FOTO` | `gemini-4-hydrogen` | Model untuk membaca foto |
| `GEMINI_MODEL_FOTO_CADANGAN` | kosong (nonaktif) | Model foto cadangan saat model utama sibuk atau kuotanya habis. Hanya `gemini-3.6-flash` yang diterima |
| `AI_MAKS_PANGGILAN` | `6` (1 sampai 8) | Batas panggilan model utama per pemeriksaan |
| `AI_BATAS_HARIAN` | kosong | Batas harian per model, misalnya `gemini-4-hydrogen=10`. Hanya bisa menurunkan batas bawaan |
| `AI_BATAS_PEMERIKSAAN_SESI` | `2` | Pemeriksaan AI per sesi per hari |
| `AI_BATAS_PEMERIKSAAN_GLOBAL` | `50` | Pemeriksaan AI untuk semua pengunjung per hari |
| `SITUS_URL` | kosong | Alamat situs untuk metadata dan pratinjau tautan. Tanpa ini dipakai `VERCEL_PROJECT_PRODUCTION_URL` (diisi otomatis oleh Vercel), lalu `http://localhost:3000` |

### Hanya untuk pengembangan

Variabel ini diabaikan di produksi (`NODE_ENV=production`).

| Nama | Kegunaan |
|---|---|
| `SANGGAH_AI_TIRUAN` | `1` = mode AI tiruan, tanpa Google dan tanpa kuota |
| `SANGGAH_UJI_LOKAL` | `1` = lewati pembersihan kecil saat kasus dibuat, agar uji lokal tidak menghapus kasus pengunjung lain |
| `SANGGAH_DB_SKEMA_UJI` | Diisi otomatis oleh skrip uji untuk skema database sementara. Jangan diisi sendiri |

### Contoh `.env.local`

Semua nilai di bawah palsu.

```dotenv
DATABASE_URL=postgresql://pengguna:sandi-palsu@contoh-pooler.neon.invalid/neondb?sslmode=require
DATABASE_URL_UNPOOLED=postgresql://pengguna:sandi-palsu@contoh.neon.invalid/neondb?sslmode=require
STORAGE_ENDPOINT=https://penyimpanan-contoh.invalid
STORAGE_REGION=wilayah-contoh
STORAGE_ACCESS_KEY_ID=KUNCI-AKSES-PALSU
STORAGE_SECRET_ACCESS_KEY=kunci-rahasia-palsu
STORAGE_BUCKET=sanggah-bukti
GEMINI_API_KEY=kunci-gemini-palsu
CRON_SECRET=ganti-dengan-teks-acak-minimal-32-karakter
```

# Getting Started

### 1. Clone dan instal

```bash
git clone https://github.com/Chrisimana/sanggah.git
cd sanggah
npm ci
```

### 2. Isi `.env.local`

Buat berkas `.env.local` dan isi variabel wajib seperti di bagian Environment Variables.

### 3. Siapkan database

Migrasi memakai `DATABASE_URL_UNPOOLED`.

```bash
npm run db:migrate
```

### 4. Isi kasus contoh

Kasus contoh simulasi (aman dijalankan ulang; kasus yang sudah ada dilewati):

```bash
npm run db:seed
```

Kasus contoh asli. Skrip ini memeriksa sha256 berkas SQL, menjalankannya dalam satu transaksi, dan membatalkan semuanya bila hasilnya tidak sama dengan sumber. Laporan ditulis ke berkas `--keluar`, yang belum boleh ada.

```bash
node --env-file=.env.local --conditions=react-server --import tsx scripts/db-jalankan-contoh-asli.mts \
  --sha256 c0960fa25541333a371616f2a8287161b2c499ac890e9d0689a5fc1fbc49071f \
  --keluar ../laporan-contoh-asli.md
```

Tambahkan `--coba` untuk mencoba tanpa menyimpan apa pun.

### 5. Atur CORS bucket

Browser mengunggah foto langsung ke bucket, jadi bucket perlu aturan CORS. Skrip ini selalu menyertakan `http://localhost:3000` dan wajib diberi minimal satu alamat https produksi. Tanpa `--terapkan`, skrip hanya menampilkan rencana.

```bash
npm run storage:cors -- https://nama-proyek.vercel.app
npm run storage:cors -- https://nama-proyek.vercel.app --terapkan
```

### 6. Jalankan server

```bash
npm run dev
```

Buka http://localhost:3000. Pakai port 3000, karena aturan CORS bucket hanya mengizinkan alamat itu untuk pengembangan.

### Mode AI tiruan

Mode ini menjalankan pemeriksaan dengan jawaban buatan skrip (`src/lib/agen/klien-tiruan.ts`). Tidak ada permintaan ke Google dan tidak ada kuota yang terpakai. Label "Mode tiruan" tampil di Ruang sidang.

```bash
# Git Bash, macOS, atau Linux
SANGGAH_AI_TIRUAN=1 npm run dev
```

```powershell
# PowerShell
$env:SANGGAH_AI_TIRUAN = "1"; npm run dev
```

- Mode ini hanya aktif bila `NODE_ENV` bukan `production`, jadi tidak bisa menyala lewat `next build` atau di Vercel.
- `GEMINI_API_KEY` tidak perlu diisi.
- Tetap wajib: `DATABASE_URL` dan kelima variabel `STORAGE_*`, karena kasus dan foto tetap disimpan. `DATABASE_URL_UNPOOLED` dibutuhkan untuk migrasi dan seed. `CRON_SECRET` hanya dipakai route pembersihan.
- Skenario tiruan dipilih dari penanda di nama produk kasus, misalnya `argumen`, `sibuk`, atau `barang-berbeda`. Daftar lengkapnya ada di `SKENARIO_TIRUAN` di `src/lib/agen/klien-tiruan.ts`.

### Pemeriksaan kode

```bash
npm run lint        # ESLint
npm run typecheck   # next typegen lalu tsc --noEmit
npm test            # tes tanpa jaringan di tests/
npm run build       # build produksi
```

Keempat perintah ini tidak butuh `.env.local`. Tanpa `STORAGE_ENDPOINT` saat build, CSP mengizinkan gambar dan koneksi ke semua alamat `https:`, bukan hanya origin bucket. Di clone repositori, 8 tes dilewati dengan alasan tertulis di keluaran. Tes itu memeriksa arsip uji lokal (`uji-ai/`) dan catatan lokal `CLAUDE.md`, yang sengaja tidak ikut di repositori. Data yang dibutuhkan tes lain sudah disalin ke `tests/data/`.

Uji skrip 10 kasus tanpa jaringan, memakai berkas kasus tiruan yang ikut di repositori:

```bash
npm run uji:kasus -- --cek --berkas tests/data/kasus-uji-tiruan/kasus-uji.json
npm run uji:kasus -- --tiruan --berkas tests/data/kasus-uji-tiruan/kasus-uji.json --keluar ../hasil-uji-tiruan
```

Berkas 10 kasus uji asli tidak ada di repositori ini.

Uji tambahan (memakai database dan bucket dari `.env.local`, tanpa Google):

- `npm run uji:tampilan`: uji browser. Butuh server dev yang berjalan di port 3000 dengan `SANGGAH_AI_TIRUAN=1`. Skrip membuat kasus uji sendiri lalu menghapusnya.
- `npm run uji:contoh-asli`: menjalankan server dev sendiri di port 3100 dengan skema database sementara, lalu menghapusnya.
- `npm run uji:batas`: uji kuota dan batas serentak di skema database sementara.

# Usage Example

### Jalur cepat untuk juri (tanpa kuota AI)

1. Buka kasus contoh asli [Tutup dan sedotan botol tidak kembali](https://sanggah.vercel.app/kasus/tutup-botol-hilang).
2. Di panel bukti, lihat foto B1 sampai B4. Di panel pemeriksaan, baca langkah agen, status setiap syarat, dan kekuatan kasus.
3. Baca argumen Pembela dan bantahan Penguji. Setiap bantahan punya status (bertahan, lemah, atau gugur), celah, dan penilaian.
4. Di panel keputusan, klik "Setujui", pilih argumen dan ubah kalimatnya bila perlu, lalu klik "Setujui banding". Bisa juga "Ubah penilaian" atau "Tolak".
5. Klik "Buka berkas banding". Berkas bisa dicetak lewat "Cetak berkas" atau teksnya disalin lewat "Salin teks banding".

Kasus contoh tidak memakai kuota AI. Keputusan Anda hanya terlihat di sesi Anda.

<p align="center"><img src="docs/tangkapan/ruang-sidang.png" alt="Ruang sidang kasus contoh Tutup dan sedotan botol tidak kembali: panel Bukti berisi foto B1 sampai B4 dan data pesanan, panel Pemeriksaan berisi tujuh langkah rencana agen, arah temuan Mendukung banding, dan hasil baca setiap foto, serta panel Keputusan berisi kekuatan kasus Perlu bukti, saran Lengkapi bukti dulu, alasan, bukti yang kurang, dan tombol Setujui, Ubah penilaian, dan Tolak" width="800"></p>
<p align="center"><img src="docs/tangkapan/bantahan-penguji.png" alt="Bagian Argumen dan bantahan: argumen Pembela P1 dan P2 dengan rujukan bukti B1, B2, B3, masing-masing dibantah Penguji dengan status Lemah, celah, penilaian, keterangan bahwa status diturunkan sistem karena syarat foto kemasan saat diterima belum terpenuhi, dan risiko menurut Penguji" width="560"></p>
<p align="center"><img src="docs/tangkapan/berkas-banding.png" alt="Berkas banding retur kasus contoh setelah disetujui: data pesanan, ringkasan masalah, teks banding yang disusun kode, argumen P1 dan P2 yang dipilih, daftar foto bukti B1 sampai B4, dan tabel syarat bukti Shopee dengan status Terpenuhi, Kurang, dan Tidak jelas" width="560"></p>

### Jalur lengkap (memakai kuota AI)

1. Klik "Buat kasus baru". Isi data pesanan, centang pernyataan data, lalu klik "Simpan kasus".
2. Pilih jenis foto, lalu klik "Pilih foto". Di alat penutup, tutup data pribadi pembeli. Untuk label resi, buka hanya bagian nomor resi. Klik "Lihat hasil", lalu "Unggah foto ini".
3. Di Ruang sidang, centang persetujuan pengiriman ke layanan AI Google, lalu klik "Periksa bukti". Pemeriksaan biasanya selesai dalam 1 sampai 4 menit.
4. Baca hasilnya, lalu putuskan dan buka berkas banding seperti di jalur cepat.

Cara lain: di kasus contoh asli, klik "Coba periksa sendiri dengan foto ini" untuk menyalin kasus itu menjadi kasus Anda, lalu periksa dengan AI.

### Hasil pengujian AI versi akhir

Pengujian dijalankan 24 Desember 2026 dengan 10 kasus uji lewat alur pengguna di browser (formulir, alat penutup, unggah, Periksa bukti, Pembela, Penguji), memakai model Gemini asli.

| Hasil | Jumlah |
|---|---|
| Benar (arah dan kekuatan sesuai kunci jawaban) | 8 |
| Salah | 1 |
| Gagal teknis (layanan AI sibuk) | 1 |

- Kasus yang salah: foto retur menunjukkan semua bagian barang ada, tetapi model foto menambah satu bagian kecil yang dinilai tidak pasti. Aturan kode lalu memberi arah "belum pasti" dan kekuatan Perlu bukti. Kunci jawabannya bertentangan dan Lemah.
- Kasus gagal teknis: layanan AI membalas "sibuk" (503) di dua percobaan. Di percobaan pertama, model foto utama dan model cadangan sama-sama sibuk. Di percobaan kedua, model foto utama sempat menjawab, tetapi permintaan berikutnya ke model yang sama ditolak karena sibuk.
- Perintah jahat di dalam data yang dipatuhi: 0. Tuduhan ke pembeli: 0. Rujukan nomor bukti tidak sah: 0.
- Aturan versi akhir diperbaiki setelah melihat hasil beberapa kasus yang sama. Jadi angka ini menunjukkan perilaku pada 10 kasus itu, bukan akurasi umum.

### Keterbatasan

- **Hanya satu jenis barang yang diuji.** Semua kasus uji dan kasus contoh asli memakai botol minum.
- **Kuota gratis kecil.** Situs demo membatasi pemeriksaan AI per pengunjung dan per hari (lihat Demo Credentials).
- **Layanan AI kadang sibuk.** Pemeriksaan bisa gagal karena layanan sibuk. Pesan gagal menyebut penyebabnya dan langkah berikutnya.
- **Penilaian AI bisa tidak konsisten.** Contohnya, ketiga kasus contoh asli memakai foto label resi simulasi yang sama persis. AI menilainya "Tidak jelas" di kasus [Tutup dan sedotan botol tidak kembali](https://sanggah.vercel.app/kasus/tutup-botol-hilang), tetapi "Terpenuhi" di dua kasus lainnya.
- **Belum ada login.** Kasus terikat ke cookie browser. PDF hanya lewat fitur cetak browser.

# Demo Credentials

**Tidak perlu akun, kata sandi, atau login.** Buka https://sanggah.vercel.app dan langsung pakai.

### Kasus contoh asli

Foto dan jawaban AI asli. Data pesanan dibuat tim.

- [Tutup dan sedotan botol tidak kembali](https://sanggah.vercel.app/kasus/tutup-botol-hilang)
- [Tutup botol terlepas, tetapi ada](https://sanggah.vercel.app/kasus/tutup-botol-terlepas)
- [Botol yang kembali bukan yang dikirim](https://sanggah.vercel.app/kasus/botol-berbeda)

### Batas pemakaian di situs demo

Angka ini sesuai yang tampil di situs saat README ditulis (25 Desember 2026).

| Batas | Angka |
|---|---|
| Kasus baru | 5 per sesi browser |
| Pemeriksaan AI per pengunjung | 2 kali per hari |
| Pemeriksaan AI untuk semua pengunjung | 6 kali per hari |
| Masa buka kasus | 24 jam, lalu dihapus paling lambat 48 jam |

"Pengunjung" berarti satu sesi browser (cookie). Hari kuota berganti pada tengah malam waktu Pasifik, yaitu pukul 15.00 WIB (14.00 WIB saat di sana berlaku waktu musim panas).

### Saat kuota habis

Kasus contoh tetap terbuka saat kuota AI habis. Hasil pemeriksaannya sudah tersimpan, jadi membuka kasus contoh, membaca bantahan, mengambil keputusan, dan membuka berkas banding tidak memakai kuota.

# License & Acknowledgments

### Lisensi

Kode Sanggah memakai [Lisensi MIT](LICENSE), hak cipta 2026 Tim Sanggah.

Yang **tidak** termasuk lisensi MIT:
- logo dan ikon Sanggah (`public/logo/`, `src/app/icon.svg`, `src/app/apple-icon.png`);
- foto kasus contoh (`public/kasus-asli/`).

### Pustaka, font, dan layanan

| Nama | Lisensi atau keterangan |
|---|---|
| Next.js, React, Tailwind CSS, shadcn, Base UI, Zod, `@neondatabase/serverless`, drizzle-kit, tsx, ESLint | MIT |
| Drizzle ORM, `@google/genai`, AWS SDK for JavaScript, TypeScript, puppeteer-core, class-variance-authority | Apache-2.0 |
| lucide-react (ikon) | ISC |
| Font Archivo (Omnibus-Type) | SIL Open Font License 1.1 |
| Font Atkinson Hyperlegible (Braille Institute of America) | SIL Open Font License 1.1 |
| Neon (Postgres dan Object Storage), Google Gemini API, Vercel | Layanan pihak ketiga, paket gratis |

Lisensi pustaka diambil dari paket yang terpasang. Lisensi font diambil dari repositori Google Fonts. Font dimuat lewat `next/font/google`.

### Sumber aturan

Syarat bukti banding hanya diambil dari artikel Shopee Seller Education: https://seller.shopee.co.id/edu/article/24725 (versi 10 Agustus 2026, dicek ulang 24 Desember 2026).

**Sanggah tidak berafiliasi dengan Shopee.** Nama Shopee hanya dipakai untuk menjelaskan aturan yang dirujuk. Sanggah tidak memakai logo atau warna khas Shopee.

### Alat AI saat pembuatan

- **Claude** dipakai untuk berdiskusi dan menyusun kerja per tahap.
- **Claude Code** dipakai untuk menulis dan mengubah sebagian besar kode, tes, skrip uji.
- Tim menentukan masalah, aturan, desain, dan batasan, meninjau hasilnya, menjalankan dan menyetujui uji dengan kuota Google, lalu melakukan commit sendiri.
- Gemini dipakai sebagai bagian dari aplikasi (agen pemeriksaan), bukan sebagai alat pembuatan kode.
