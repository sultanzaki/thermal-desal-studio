# Dasar model: fondasi termal

Kode ada di `src/studio/thermo/`. Satuan: suhu °C, tekanan kPa, entalpi kJ/kg, laju alir kg/s, daya kW, salinitas sebagai fraksi massa (kg/kg; 0,035 = 35 g/kg).

## Sumber

| Besaran | Fungsi | Sumber | Rentang |
|---|---|---|---|
| Tekanan dan suhu jenuh air murni | `satPressure`, `satTemperature` | IAPWS-IF97, daerah 4 (R7-97, persamaan tertutup) | 0–200 °C |
| Entalpi cairan air murni, kalor laten | `liquidEnthalpy`, `latentHeat`, `vaporEnthalpy` | Sharqawy, Lienhard, Zubair (2010), korelasi air murni | entalpi 0–120 °C, kalor laten 0–200 °C |
| Densitas, kalor jenis air laut | `density`, `specificHeat` | Sharqawy dkk. (2010); Nayar dkk. (2016) | 0–180 °C, 0–150 g/kg |
| Entalpi air laut | `enthalpy` | idem | 0–120 °C, 0–120 g/kg |
| Kenaikan titik didih (BPE) | `bpe` | idem | 0–200 °C, 0–120 g/kg |
| Tekanan uap air laut, kalor laten brine | `vaporPressure`, `brineLatentHeat` | idem | 0–180 °C |
| Non-equilibrium allowance (NEA) | `nonEquilibriumAllowance` | El-Dessouky dan Ettouney (2002), *Fundamentals of Salt Water Desalination*: NEA = 33·ΔT^0,55 / T_v | korelasi literatur, belum divalidasi di sini |

Referensi lengkap:
- Sharqawy M.H., Lienhard J.H., Zubair S.M. (2010). Thermophysical properties of seawater: a review of existing correlations and data. *Desalination and Water Treatment* 16, 354–380.
- Nayar K.G., Sharqawy M.H., Banchik L.D., Lienhard J.H. (2016). Thermophysical properties of seawater: a review and new correlations that include pressure dependence. *Desalination* 390, 1–24.
- IAPWS R7-97(2012), Revised Release on the IAPWS Industrial Formulation 1997.
- IAPWS R13-08, Release on the IAPWS Formulation 2008 for the Thermodynamic Properties of Seawater.

Koefisien diambil dari persamaan terbitan di atas. Perangkat lunak MIT (SEAWATER v3.1.5) memiliki lisensi sendiri; repo ini hanya memuat persamaan terbitan yang ditulis ulang dalam TypeScript, bukan kode MATLAB-nya.

## Datum dan tekanan acuan
- Entalpi air laut, cairan jenuh, dan uap jenuh memakai datum yang sama (air cair murni di titik tripel = 0), sehingga neraca energi bisa langsung menjumlahkan aliran air laut dan uap.
- Sifat cairan dihitung pada tekanan acuan: yang lebih tinggi antara 1 atm dan tekanan jenuh. Pengaruh tekanan pada cairan di rentang ini kecil.
- Di luar rentang di atas fungsi melempar `RangeError`, tidak diam-diam mengekstrapolasi.

## Neraca dan blok bangun (`streams.ts`, `performance.ts`)
- `mix`: pencampuran adiabatik, menjaga massa, garam, dan entalpi.
- `flash`: penguapan adiabatik sampai suhu uap tertentu. Brine keluar pada suhu uap + BPE (+ NEA) dengan salinitas dari neraca garam. Hasilnya menutup neraca massa, garam, dan energi.
- `closure`: selisih masuk-keluar untuk memeriksa penutupan neraca tiap unit.
- `lmtd`, `area`: ukuran luas perpindahan panas. `gor`, `performanceRatio`, `specificThermalEnergy`: indikator kinerja. `distillateFromBlowdown`, `concentrationFactor`: hubungan recovery dan salinitas blowdown.

## Hasil verifikasi (`npm test`, `tests/thermo.test.ts`)
Angka di tabel adalah selisih maksimum yang terukur pada grid titik uji; tes memakai batas sedikit lebih longgar. Pembanding independen dibuat oleh `scripts/thermo-reference.py` (paket `iapws`: IAPWS-IF97 untuk uap, IAPWS-08 untuk air laut) dan disimpan di `tests/fixtures/thermo-reference.json`.

| Besaran | Selisih terhadap pembanding |
|---|---|
| Tekanan jenuh | < 0,001 % |
| Entalpi cairan / entalpi uap / kalor laten (10–120 °C) | 0,22 % / 0,007 % / 0,001 % |
| Densitas air laut (10–80 °C, di dalam rentang IAPWS-08) | 0,15 % |
| Kalor jenis air laut | 0,37 % |
| Entalpi air laut (10–80 °C) | 0,30 kJ/kg |
| BPE (30–70 °C, 35–120 g/kg) | 0,10 K (5,4 % pada 120 g/kg; kecil pada salinitas laut biasa) |

Titik 60–80 °C dengan salinitas ≥ 70 g/kg tidak dibandingkan untuk densitas: di sana IAPWS-08 sendiri keluar dari rentang kebergunaannya (selisih sampai 2,4 % pada 80 °C dan 120 g/kg), sedangkan korelasi MIT dibuat dari data pengukuran sampai 180 °C.

## Batasan yang perlu diketahui
- Properti uap di sini hanya uap jenuh. Uap panas lanjut, volume spesifik, dan entropi (untuk kompresor MVC dan ejector TVC) ditambahkan pada fase MVC/TVC.
- Viskositas, konduktivitas termal, dan koefisien perpindahan panas (U) ditambahkan bersama model MED/MSF, karena bergantung pada korelasi yang dipilih.
- Perhitungan dengan salinitas di atas 120 g/kg (mendekati jenuh) tidak didukung.
- NEA adalah korelasi literatur. Perlu dibandingkan dengan data plant sebelum dipakai untuk angka kontrak.
