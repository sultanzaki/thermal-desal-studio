# Deploy

Aplikasi ini butuh Node 22+ dan database Postgres (Supabase). Ada tiga cara menjalankannya: Vercel, Docker di VPS, atau image Docker jadi. Variabel environment ada di `.env.example`.

## 1. Database (Supabase)

1. Pastikan project aktif (project gratis yang di-pause harus di-restore; batas akun gratis: 2 project aktif).
2. Terapkan skema: `npm run db:migrate` dengan `DATABASE_URL` Supabase, atau jalankan isi `supabase/migrations/*.sql` di SQL Editor.
3. `DATABASE_URL`: Dashboard → *Project Settings → Database → Connection string → Transaction pooler* (port 6543). Jangan memakai `anon`/`service_role` key; aplikasi hanya terhubung dari server.
4. Semua tabel memakai RLS tanpa policy dan hak `anon`/`authenticated` dicabut, jadi API publik Supabase tidak bisa membaca data ini.


## 2. Vercel
1. Import repo di Vercel (framework Next.js terdeteksi). `vercel.json` memilih region `bom1` (dekat Supabase ap-south-1); sesuaikan dengan region database Anda.
2. Environment variables: `DATABASE_URL` (pooler), dan sementara `SETUP_TOKEN` (32+ karakter acak) untuk admin pertama.
3. Deploy, buka `/setup`, buat admin, hapus `SETUP_TOKEN`, redeploy.


## 3. Docker (VPS)

Database tetap di Supabase; container hanya menjalankan aplikasi webnya.

```bash
cp .env.example .env        # isi DATABASE_URL dan SETUP_TOKEN
docker compose up -d --build
```

Aplikasi berjalan di port 3000. Migrasi dijalankan otomatis setiap container start (aman diulang; matikan dengan `RUN_MIGRATIONS=false`). Buat admin pertama di `/setup`, lalu hapus `SETUP_TOKEN` dari `.env` dan `docker compose up -d`.

- **HTTPS wajib untuk produksi.** Cookie sesi bertanda Secure, jadi login tidak akan bertahan lewat `http://` biasa. Letakkan reverse proxy (Caddy/Nginx/Traefik) di depan port 3000 yang meneruskan `Host` dan `X-Forwarded-Proto`. Untuk uji coba cepat lewat http saja, isi `COOKIE_SECURE=false` (jangan dipakai di produksi).
- **Koneksi Supabase dari VPS:** pakai connection string *pooler* (port 6543 atau session pooler 5432). Host koneksi langsung Supabase hanya IPv6 sehingga sering gagal di VPS.
- Update versi: `git pull && docker compose up -d --build`.

### Memakai image jadi (tanpa clone)

Image dibuild otomatis oleh GitHub Actions (`.github/workflows/docker-image.yml`) dan dipublikasikan ke `ghcr.io/sultanzaki/thermal-desal-studio`.

**Untuk penyedia (sekali per rilis):**
```bash
git tag v1.0.0 && git push origin v1.0.0
```
Atau jalankan workflow secara manual dari tab Actions. Setelah paket pertama muncul di GitHub (Packages), ubah visibilitasnya ke Public bila ingin dipakai orang tanpa login; kalau tetap Private, pengguna perlu `docker login ghcr.io` dengan token yang punya akses `read:packages`.

**Untuk pengguna:** simpan `docker-compose.image.yml` sebagai `docker-compose.yml`, buat `.env` (`DATABASE_URL` Supabase miliknya sendiri dan `SETUP_TOKEN`), lalu:
```bash
docker compose up -d
```
Update: `docker compose pull && docker compose up -d`. Pengguna tetap butuh project Supabase sendiri, HTTPS, dan membuat admin pertama di `/setup`.

