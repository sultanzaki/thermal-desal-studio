# Dasar model: MED

Kode: `src/studio/med/model.ts` (engine), `MedView.tsx` (UI), `report.ts` (PDF). Bergantung pada fondasi termal ([THERMO_BASIS.md](THERMO_BASIS.md)).

## Masalah yang diselesaikan
Mode desain: untuk kapasitas distilat yang diminta, hitung aliran steam pemanas, aliran umpan dan air pendingin, serta luas perpindahan panas tiap efek dan kondensor akhir.

## Model
1. **Profil suhu tetap.** Suhu uap turun dengan langkah sama dari efek 1 sampai efek terakhir. Brine di efek *i* mendidih pada `Tv_i + BPE(Tv_i, S_i)`. Suhu brine efek 1 sama dengan top brine temperature (TBT), dicari dengan iterasi.
2. **Neraca per efek.** Tiap efek menutup neraca massa, garam, dan energi: panas kondensasi uap pemanas + entalpi brine dan umpan masuk = entalpi uap + brine keluar. Salinitas brine keluar dari neraca garam, lalu BPE dan suhu brine dari salinitas itu.
3. **Uap antar efek.** Uap dari efek *i* mengembun di efek *i+1* pada suhu `Tv_i − lineLoss` (rugi demister, pipa, dan kondensasi). Uap efek terakhir mengembun di kondensor akhir.
4. **Distilat.** Kondensat steam efek 1 kembali ke boiler dan bukan produk. Distilat dari efek 2 dan seterusnya mengalir lewat flash box tiap efek; uap kilatnya menambah uap pemanas efek berikutnya, dengan neraca entalpi.
5. **Umpan.** *Parallel*: umpan dibagi rata ke semua efek. *Forward*: semua umpan ke efek 1. Brine selalu mengalir berantai ke efek berikutnya dan menguap kilat di sana.
6. **Umpan = air pendingin keluar kondensor.** Tidak ada pre-heater umpan.
7. **Kapasitas.** Umpan `F = D / (1 − Sf/Sb)` dari neraca garam (distilat bebas garam). Aliran steam dicari dengan bisection sampai total distilat sama dengan kapasitas.
8. **Ukuran.** Luas efek `A = Q / (U · (Tc − Tb))`. Kondensor akhir memakai LMTD. U dari korelasi El-Dessouky dan Ettouney (2002) kecuali diisi pengguna.

## Indikator
GOR = distilat / steam. PR = distilat per 2326 kJ panas masuk. Energi termal spesifik dalam kWh/m³ distilat. Luas spesifik dalam m² per m³/hari.

## Pemeriksaan
- Neraca seluruh pabrik (massa, garam, energi) tertutup sampai pembulatan, diuji untuk 8 konfigurasi (parallel dan forward, 4–10 efek, berbagai suhu dan salinitas).
- Rancangan yang mustahil ditolak dengan alasan: tidak ada gaya penggerak di suatu efek, kondensor tidak bisa memanaskan air pendingin sampai suhu keluar yang diminta, air pendingin tidak cukup untuk umpan.
- Peringatan: TBT > 70 °C (kerak karbonat dan hidroksida), salinitas di suatu efek di atas batas blowdown (kerak sulfat), gaya penggerak terkecil < 1,5 K, luas antar efek berbeda lebih dari 60 %, steam kurang dari 3 K di atas TBT.

## Kasus acuan dan keterbatasannya
- Hasil untuk kasus bawaan (6 efek, TBT 63 °C, steam 66 °C, 8000 m³/hari, parallel): GOR 4,95 (0,82 N), luas spesifik 4,2 m² per m³/hari. Keduanya masuk akal untuk MED tanpa pre-heater (rule of thumb GOR sekitar 0,7–0,9 N dan luas spesifik sekitar 3–5 m² per m³/hari). Kisaran ini aturan praktis dari literatur umum, belum disitasi ke sumber tertentu; tes memakai batas yang lebih longgar (GOR 0,6–1,0 N, luas 2–6).
- **Belum ada pembandingan terhadap contoh terhitung di buku atau data plant.** Tes memeriksa kekonsistenan (neraca, tren, rentang), bukan kecocokan dengan satu plant tertentu. Validasi dengan data plant atau proyeksi pabrikan perlu dilakukan sebelum angka dipakai untuk penawaran atau kontrak.

## Yang belum dimodelkan
Pre-heater umpan, TVC (masuk fase MVC/TVC), gas tak terkondensasi dan venting, entrainment, pompa dan daya listrik, efek dengan area sama (profil suhu tidak merata), biaya, dan pengaruh fouling pada U.
