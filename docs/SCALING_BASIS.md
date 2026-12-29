# Pengerakan (scale formation)

Kartu "Scale formation (PHREEQC)" ada di tab MED, MSF, MVC dan MED-TVC. Jika pengecekan sudah dijalankan untuk desain yang sedang tampil, hasilnya ikut masuk ke laporan PDF (bagian "Scale formation"); jika desain berubah sesudahnya, bagian itu tidak disertakan sampai dihitung ulang. Perhitungan berjalan di browser saat tombol **Check scaling** ditekan, memakai PHREEQC (WebAssembly) dan database `phreeqc.dat`. File WASM (1,5 MB) hanya diunduh saat tombol ditekan.

## Metode

1. Titik yang diperiksa: suhu dan salinitas brine tiap effect/stage (MSF juga titik "Top", di keluaran brine heater; MVC satu titik evaporator).
2. Komposisi air laut standar (mg/kg larutan pada 35,17 g/kg: Na 10 783,7; Mg 1 283,7; Ca 411,9; K 399,1; Sr 7,9; Cl 19 352,4; SO₄ 2 712,3) diskalakan ke salinitas titik itu. Perbandingan antar-ion dianggap tetap.
3. Sistem karbonat tertutup pada 25 °C dengan pH dan alkalinitas umpan (default 8,1 dan 2,3 meq/kg, dapat diubah), alkalinitas ikut dikalikan faktor konsentrasi.
4. Larutan dipanaskan ke suhu titik (`REACTION_TEMPERATURE`) dan PHREEQC memberi indeks kejenuhan SI = log₁₀(IAP/Ksp) untuk gypsum, anhydrite, calcite dan aragonite.

## Peta suhu-salinitas

Selain SI per titik, kartu menggambar batas kelarutan kalsium sulfat pada bidang suhu brine terhadap salinitas (grid 30 sampai 130 °C dan 30 sampai 120 g/kg, dihitung PHREEQC dengan alkalinitas dan pH yang sama). Merah: SI ≥ 0. Amber: SI antara −0,3 dan 0. Titik desain digambar di atasnya, dan kartu menghitung selisih suhu (pada salinitas titik terdekat) ke garis waspada dan ke garis jenuh. Tanda ">" berarti garis keluar dari grid di atas 130 °C, jadi angkanya batas bawah. Batas diinterpolasi linear antar-grid (10 °C dan 10 g/kg), jadi akurat sekitar beberapa derajat.

## Cara membaca

- SI < 0: tidak jenuh, mineral tidak akan terbentuk. SI > 0: lewat jenuh, mineral dapat terbentuk.
- **Vonis ditentukan oleh kalsium sulfat** (gypsum/anhydrite), karena itulah yang membatasi suhu dan konsentrasi evaporator air laut. "Watch" berarti SI ≥ −0,3: dekat jenuh, dan hemihidrat (tidak ada di database, terbentuk lebih dulu dalam praktik) bisa sudah terbentuk. "Risk" berarti SI ≥ 0.
- Calcite dan aragonite sudah lewat jenuh pada air laut 25 °C. Pembentukannya dikendalikan pelepasan CO₂, pH dan antiscalant, jadi nilainya hanya ditampilkan sebagai informasi.

## Batasan

- Termodinamika saja: laju pengerakan, kinetika, dosis antiscalant, dan suhu dinding tabung (lebih panas dari brine) tidak dimodelkan.
- Tidak ada pelepasan CO₂ (kasus tertutup). Pada pabrik nyata, dekomposisi bikarbonat menggeser pH dan SI karbonat.
- Tidak mencakup Mg(OH)₂, silika, dan hemihidrat kalsium sulfat.
- Komposisi adalah air laut standar yang diskalakan, bukan analisis air Anda.
- Model aktivitas `phreeqc.dat` (Debye-Hückel yang diperluas) berada di batas rentangnya pada kekuatan ion > 1 mol/kg, yang terjadi pada brine ≳ 55 g/kg. Aplikasi memberi peringatan. Database Pitzer akan lebih tepat tetapi tidak disertakan.
- Belum dibandingkan dengan data pabrik atau literatur kelarutan. Tes (`tests/scaling.test.ts`) hanya memeriksa arah dan kewajaran: air laut 25 °C jenuh calcite dan tidak jenuh gypsum, dan SI kalsium sulfat naik terhadap suhu dan konsentrasi.
