# Dasar model: MVC dan MED-TVC

Kode: `src/studio/mvc/` dan `src/studio/tvc/` (engine, UI, report PDF). Keduanya memakai fondasi uap baru di `src/studio/thermo/steam.ts` dan `ejector.ts`.

## Properti uap (baru di fase ini)
- **Uap panas lanjut (region 2) dan cairan jenuh (region 1)** dari IAPWS-IF97, koefisien dibaca dari paket `iapws` oleh `scripts/gen-if97-region2.py` lalu ditulis ke `if97-region2.ts` (file hasil generator, jangan diedit tangan).
- Fungsi: `steamAt(T,P)` (h, s, v), `satVapor`, `satLiquid`, `steamTemperatureFromH`, `entropyFromHP`, `enthalpyFromSP`, `isentropicCompression`.
- Diuji terhadap paket `iapws` (`tests/fixtures/thermo-reference.json`, dibuat ulang oleh `scripts/thermo-reference.py`): h, s, v uap panas lanjut dan hf, sf sampai 200 °C cocok dalam 1e-4 relatif; kompresi isentropik 4 kasus cocok dalam 1e-5.
- Rentang: 0–350 °C, tekanan 0,1–1500 kPa.

## MVC
Mode desain, evaporator satu efek, satu tahap kompresor, satu pre-heater lumped.
1. Brine mendidih pada `brineT` pada salinitas blowdown. Uap = air murni pada `brineT − BPE`. Umpan `F = D/(1 − Sf/Sb)`.
2. Uap masuk kompresor jenuh, `suctionLoss` K di bawah suhu uap. Kompresor menaikkan suhu jenuh sebesar `lift`. Kerja nyata = kerja isentropik / efisiensi isentropik (uap IF97). Daya listrik = daya poros / efisiensi listrik.
3. Uap tekan dikondensasikan pada suhu jenuh keluaran; gaya penggerak evaporator = suhu itu dikurangi `brineT`. Luas dari U korelasi El-Dessouky dan Ettouney (2002), atau nilai pengguna.
4. Neraca energi evaporator menentukan entalpi umpan yang dibutuhkan. Pre-heater lawan arah memanaskan umpan dari distilat dan blowdown; suhu keluar produk dari neraca pre-heater. Desain ditolak jika produk keluar kurang dari `minApproach` di atas air laut.
5. Neraca massa, garam, dan energi seluruh pabrik (umpan dan kerja poros masuk, produk keluar) tertutup di 1e-13 persen dari daya poros.

Hasil bawaan (1000 m³/hari, brine 65 °C, lift 5,5 K, η 0,75): sekitar 15,6 kWh/m³ listrik, rasio tekanan 1,28, luas spesifik 2,95 m² per m³/hari. Angka ini lebih tinggi dari unit komersial besar yang melaporkan sekitar 8–12 kWh/m³, karena model ini satu tahap dengan efisiensi 0,75 dan tanpa optimasi; belum dibandingkan dengan data plant.

Tidak dimodelkan: MVC multi-efek, gas tak terkondensasi dan venting, pompa, rugi panas, peta kompresor, tekanan lebih dari 100 °C jenuh keluaran.

## MED-TVC
MED yang pemanas efek 1-nya berasal dari ejektor uap (thermocompressor).
1. Bagian multi-efek adalah **model MED apa adanya** (`med/model.ts`), dengan suhu uap pemanas sebagai suhu jenuh keluaran ejektor.
2. **Ejektor** (`thermo/ejector.ts`): satu dimensi, tekanan konstan saat pencampuran. Nosel ekspansi isentropik dari tekanan motif ke tekanan hisap dengan efisiensi nosel; kecepatan nosel dari penurunan entalpi; pencampuran menjaga momentum dengan efisiensi mixing; diffuser memulihkan tekanan dengan efisiensi diffuser. Rasio entrainment dicari dengan bisection sampai diffuser tepat mencapai tekanan keluaran. Bentuk ini mengikuti perlakuan standar Keenan dan kawan-kawan (1950) dan Huang dan kawan-kawan (1999), yang saya tulis dari ingatan, bukan dari salinan makalah.
3. Uap yang dihisap diambil dari **efek terakhir** (tekanan jenuh pada `lastVaporT`). Uap pemanas total S dari model MED dipecah: `M = S/(1+Ra)` motif, `E = S − M` entrain.
4. Produk sama dengan model MED: uap yang dihisap mengembun di efek 1 sebagai distilat, sedangkan kondensat motif kembali ke boiler. Kondenser akhir kehilangan uap sebesar E dari bebannya (`duty − E·λ`), luasnya dihitung ulang, dan aliran air pendingin harus tetap cukup untuk umpan; jika tidak, desain ditolak dengan alasan.
5. `GOR = distilat / uap motif = GOR_MED × (1 + Ra)`, diuji.

Hasil bawaan (5000 m³/hari, 6 efek, uap pemanas 66 °C, motif 800 kPa): rasio entrainment 0,51, GOR sekitar 7,5 dibanding 4,95 tanpa ejektor.

Tidak dimodelkan: perilaku off-design ejektor (rasio entrainment dihitung pada titik desain), semprotan desuperheater (superheat keluaran ejektor, sekitar 40 K, dilaporkan tetapi tidak dikurangi), boiler, beberapa ejektor, uap hisap dari efek tengah, pre-heater umpan. Semua batasan model MED berlaku juga di sini.

## Peringatan dan penolakan
MVC: brine di atas 70 °C, blowdown di atas 70 g/kg, gaya penggerak evaporator di bawah 1,5 K, superheat keluaran di atas 40 K, rasio tekanan di atas 2,5. Ditolak: suhu jenuh keluaran di atas 100 °C, gaya penggerak habis, produk keluar terlalu dekat suhu air laut.
TVC: peringatan MED, entrainment di bawah 0,3, rasio kompresi di atas 6, superheat di atas 60 K. Ditolak: ejektor tidak bisa mencapai tekanan keluaran, uap yang akan dihisap melebihi uap efek terakhir, air pendingin tidak cukup untuk umpan.

## Perubahan kecil pada model MED
Peringatan salinitas MED kini membandingkan brine tiap efek dengan batas 70 g/kg (atau salinitas blowdown yang lebih tinggi), dan salinitas blowdown bawaan menjadi 65 g/kg. Sebelumnya desain bawaan sudah melanggar batasnya sendiri (efek pertama mencapai 76 g/kg pada umpan paralel).
