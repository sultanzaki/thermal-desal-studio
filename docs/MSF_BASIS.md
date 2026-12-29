# Dasar model: MSF (brine recirculation)

Kode: `src/studio/msf/model.ts` (engine), `MsfView.tsx` (UI), `report.ts` (PDF). Bergantung pada fondasi termal ([THERMO_BASIS.md](THERMO_BASIS.md)) dan memakai korelasi U kondensor dari model MED.

## Masalah yang diselesaikan
Mode desain: untuk kapasitas distilat yang diminta, hitung aliran brine daur ulang, makeup, air laut pendingin, steam pemanas, dan luas tiap kondensor stage serta brine heater.

## Model
1. **Profil suhu brine tetap.** Dari TBT sampai suhu brine stage terakhir, turun dengan langkah sama.
2. **Flash per stage.** Brine mengalir dari stage ke stage. Di tiap stage, uap keluar pada `T_brine − BPE − NEA`; massa uap dari neraca energi dan neraca garam. NEA (non-equilibrium allowance) memakai korelasi El-Dessouky dan Ettouney (2002), dapat dimatikan.
3. **Kondensasi.** Uap kehilangan `lineLoss` K di demister, lalu mengembun pada bundel pipa. Distilat mengalir antar stage lewat flash box (neraca entalpi), sama seperti model MED.
4. **Bagian heat recovery.** Pipa membawa brine daur ulang R, berlawanan arah dengan brine yang menguap, memanaskannya dari suhu campuran sampai masuk brine heater. **Bagian reject**: pipa membawa air laut, yang naik dari suhu masuk sampai suhu keluar (`feedT`).
5. **Makeup dan daur ulang.** Makeup F diambil dari air laut keluar bagian reject. `F = D / (1 − Sf/Sb)` (distilat bebas garam). R = F + brine yang disirkulasikan ulang; salinitas R dari neraca garam. Brine stage terakhir dikurangi blowdown dicampur dengan makeup di ujung dingin.
6. **Brine heater.** Menaikkan R dari suhu keluar pipa stage 1 ke TBT; steam = beban / kalor laten.
7. **Menyelesaikan R.** Bisection pada R sampai jumlah uap seluruh stage sama dengan kapasitas. Aliran air laut dari neraca bagian reject; model menolak desain jika tidak cukup untuk makeup.
8. **Luas.** Stage: `A = Q / (U · LMTD)` dengan uap mengembun pada suhu tetap dan sisi pipa naik dari `Tin` ke `Tout`. U dari korelasi kondensor (El-Dessouky dan Ettouney, 2002) kecuali diisi pengguna.

## Perilaku yang perlu dipahami
Pada mode desain ini aliran R ditentukan oleh kapasitas dan rentang flash, dan suhu pipa ditentukan oleh neraca energi. Karena itu **rugi suhu (BPE, NEA, rugi demister) tidak menurunkan GOR; efeknya muncul sebagai gaya penggerak yang lebih kecil dan luas yang lebih besar**, dan sebagai kegagalan desain bila gaya penggerak habis. GOR dipengaruhi jumlah stage, jumlah stage heat recovery, dan suhu campuran di ujung dingin.

## Pemeriksaan
- Neraca seluruh pabrik (massa, garam, energi) tertutup sampai pembulatan, diuji untuk 9 konfigurasi (12–30 stage, berbagai TBT, salinitas, suhu air laut, NEA hidup dan mati).
- Neraca garam: salinitas brine stage terakhir sama dengan batas blowdown, salinitas R sesuai rumus.
- Peringatan: TBT di atas 110 °C, blowdown di atas 70 g/kg, rentang flash lebih dari 5 K per stage, TTD terkecil di bawah 1,5 K.
- Desain mustahil ditolak dengan alasan (tidak ada gaya penggerak di suatu stage, air laut tidak cukup untuk makeup, steam di bawah TBT).

## Kasus acuan dan keterbatasannya
- Kasus bawaan (20 stage, 17 recovery, TBT 108 °C, steam 116 °C, stage terakhir 40 °C, 20.000 m³/hari): GOR 5,6, rasio daur ulang 9,3 kali distilat, luas spesifik 2,2 m² per m³/hari, waktu hitung sekitar 0,1 detik.
- **Belum dibandingkan dengan contoh terhitung di buku atau data plant.** GOR model ini (sekitar 0,28 N) kemungkinan lebih rendah dari unit komersial yang melaporkan GOR 8–10, yang punya perbedaan desain (misalnya suhu masuk dan jumlah stage yang dioptimalkan, pemanfaatan panas lain). Selisih ini perlu ditelusuri dengan data pembanding sebelum angka dipakai.
- TBT dibatasi 115 °C dan steam 120 °C karena rentang kebergunaan korelasi entalpi air laut (sampai 120 °C).
- Korelasi U dan NEA ditulis dari literatur dan belum diverifikasi ke sumber aslinya.

## Yang belum dimodelkan
MSF once-through, gas tak terkondensasi dan venting, daya pompa, dosis kimia, geometri stage (lebar, tinggi brine, laju uap), pre-heating lain, biaya.
