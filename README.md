# Thermal Desal Studio

Aplikasi web untuk desain dan proyeksi desalinasi termal: **MED**, **MSF**, dan **MVC/TVC**.
Nama produk masih sementara; ubah di `src/lib/brand.ts`.

## Status

Kerangka aplikasi sudah jalan: login dan setup admin, manajemen pengguna, project (simpan, riwayat versi, berbagi, salin, impor/ekspor), PostgreSQL dengan migrasi, Docker, CI, dan tes. Halaman kerja (`src/studio/`) baru memuat dokumen project (proses, debit umpan, salinitas, suhu air laut). Fondasi termal (`src/studio/thermo/`: properti air laut dan uap, BPE, pencampuran dan flash dengan neraca tertutup, indikator kinerja) sudah ada dan teruji, lihat [docs/THERMO_BASIS.md](docs/THERMO_BASIS.md). Model **MED** (mode desain, parallel/forward feed) lengkap dengan UI, diagram alir, profil suhu, tabel efek, neraca pabrik, dan report PDF: [docs/MED_BASIS.md](docs/MED_BASIS.md). Model **MSF** (brine recirculation) dengan UI dan report yang sejenis: [docs/MSF_BASIS.md](docs/MSF_BASIS.md). Model **MVC** (satu efek) dan **MED-TVC** (ejektor uap) dengan UI dan report yang sama: [docs/MVC_TVC_BASIS.md](docs/MVC_TVC_BASIS.md).
- [SCALING_BASIS.md](docs/SCALING_BASIS.md): pengerakan dengan PHREEQC

Dasar kerangka ini diambil dari proyek RO Studio (sultanzaki/ro-zekindo), tanpa kode perhitungan, monitoring, maupun akses per fitur.

## Rencana

Lihat [docs/ROADMAP.md](docs/ROADMAP.md).

## Menjalankan

Lihat [docs/DEVELOPMENT.md](docs/DEVELOPMENT.md) dan [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md). Singkatnya:

```bash
cp .env.example .env   # isi DATABASE_URL dan SETUP_TOKEN
npm ci
npm run db:migrate
npm run dev
```

Buka `/setup` untuk membuat administrator pertama.

## Struktur

| Lokasi | Isi |
|---|---|
| `src/app` | Halaman dan API (Next.js App Router) |
| `src/lib` | Auth, sesi, project, versi, berbagi, akses, database |
| `src/studio` | Model dokumen project dan halaman kerja; engine tiap proses ditambahkan di sini |
| `supabase/migrations` | Skema database |
| `tests` | Tes layanan dan E2E browser | Tab **Compare** membandingkan keempat proses dan ada kerangka validasi: [docs/VALIDATION.md](docs/VALIDATION.md).
