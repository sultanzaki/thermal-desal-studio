# Pengembangan

## Menjalankan lokal

```bash
npm install
cp .env.example .env.local        # isi DATABASE_URL dan SETUP_TOKEN
npm run db:migrate                # menerapkan supabase/migrations
npm run dev
```

Buka `http://localhost:3000/setup`, masukkan `SETUP_TOKEN`, buat admin pertama, lalu login di `/login`. Setelah itu hapus `SETUP_TOKEN` dari environment. Atau buat admin dari terminal:

```bash
printf "%s\n" "PASSWORD-ANDA-12+" | npm run admin:create -- admin@perusahaan.com
```

## Perintah

| Perintah | Fungsi |
|---|---|
| `npm run dev` / `build` / `start` | Server pengembangan, build produksi, jalankan hasil build |
| `npm run typecheck` | Pemeriksaan tipe TypeScript |
| `npm test` | Tes layanan (auth, project, versi, berbagi) dan, ke depan, tes engine tiap proses |
| `npm run e2e` | Build + E2E browser (Playwright) pada database lokal sekali pakai |
| `npm run db:migrate` | Menerapkan migrasi di `supabase/migrations` (aman diulang) |
| `npm run admin:create` | Membuat admin dari terminal |

## Tes
```bash
npm run typecheck
npm test        # tes layanan (butuh Postgres lokal, lihat DATABASE_URL_TEST)
npm run e2e     # build + E2E browser (Playwright) pada database lokal sekali pakai
```
`DATABASE_URL_TEST` default `postgresql://postgres@127.0.0.1:54329/tds_test`; tes menolak database non-lokal karena mereka menghapus skema `public`.
