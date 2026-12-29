# Pengerakan (scale formation)

Kartu "Scale formation (PHREEQC)" ada di tab MED, MSF, MVC dan MED-TVC. Perhitungan berjalan di browser saat tombol **Check scaling** ditekan, memakai PHREEQC (WebAssembly) dan database **Pitzer** (`pitzer.dat`, USGS, domain publik). File WASM (1,5 MB) hanya diunduh saat tombol ditekan. Jika pengecekan sudah dijalankan untuk desain yang sedang tampil, hasilnya ikut masuk ke laporan PDF (bagian "Scale formation"); jika desain atau input berubah sesudahnya, bagian itu tidak disertakan sampai dihitung ulang.

## Metode

1. Titik yang diperiksa: suhu dan salinitas brine tiap effect/stage (MSF juga titik "Top", di keluaran brine heater; MVC satu titik evaporator).
2. Air umpan: **air laut standar** (mg/kg pada 35,17 g/kg: Na 10 783,7; Mg 1 283,7; Ca 411,9; K 399,1; Cl 19 352,4; SO₄ 2 712,3) atau **analisis air Anda** (Na, K, Mg, Ca, Cl, SO₄ dalam mg/kg, ditambah alkalinitas dan pH). Analisis ditolak bila neraca muatannya meleset lebih dari 10 %, dan diberi peringatan di atas 5 %. Semua ion dikalikan faktor konsentrasi (salinitas titik / salinitas umpan desain); tidak ada yang mengendap sepanjang jalan.
3. Sistem karbonat diatur pada 25 °C dengan pH dan alkalinitas umpan (alkalinitas ikut dikalikan), lalu dipanaskan ke suhu titik (`REACTION_TEMPERATURE`). PHREEQC memberi SI = log₁₀(IAP/Ksp) untuk gypsum, anhydrite, calcite, aragonite dan brucite Mg(OH)₂.
4. Dua kasus karbonat, keduanya ujung rentang: **closed** (tidak ada CO₂ yang lepas) dan **degassed** (CO₂ dibawa turun ke tekanan parsial tertentu, default 10^-3,4 atm seperti udara, di setiap titik). Pabrik nyata ada di antaranya, tergantung deaerator dan sistem vent.

## Peta suhu-salinitas

Kartu menggambar batas kelarutan kalsium sulfat (nilai terburuk dari gypsum dan anhydrite) pada bidang suhu brine terhadap salinitas (grid 30 sampai 130 °C dan 30 sampai 120 g/kg, dihitung dengan air umpan dan pH yang sama). Garis merah: SI sama dengan batas yang Anda terima. Garis amber: 0,3 di bawahnya. Titik desain digambar di atasnya, dan kartu menghitung selisih suhu (pada salinitas titik terdekat) ke kedua garis. Tanda ">" berarti garis keluar dari grid di atas 130 °C, jadi angkanya batas bawah. Batas diinterpolasi linear antar-grid (10 °C dan 10 g/kg), akurat sekitar beberapa derajat.

## Cara membaca

- SI < 0: tidak jenuh. SI > 0: lewat jenuh, mineral dapat terbentuk.
- **Vonis utama oleh kalsium sulfat**, karena itu yang membatasi suhu dan konsentrasi evaporator air laut. "Accepted calcium sulfate SI" (default 0) adalah batas yang Anda terima. Naikkan hanya jika pemasok antiscalant menjamin larutan lewat jenuh itu tetap aman; aplikasi tidak memodelkan antiscalant selain lewat angka ini. "Watch" berarti dalam 0,3 di bawah batas: dekat, dan hemihidrat (tidak ada di database, terbentuk lebih dulu dalam praktik) bisa sudah terbentuk.
- **Mg(OH)₂** relevan terutama pada kasus degassed, saat pH naik karena CO₂ lepas. Kasus degassed adalah ujung atas; nilai nyata tergantung seberapa banyak CO₂ yang benar-benar dibuang.
- Calcite dan aragonite sudah lewat jenuh pada air laut 25 °C. Pembentukannya dikendalikan pelepasan CO₂, pH, dan dosis asam atau antiscalant, jadi nilainya hanya informasi dan tidak menentukan vonis.

## Mengapa Pitzer

Untuk brine 55 sampai 100 g/kg, `phreeqc.dat` (Debye-Hückel yang diperluas) berada di luar rentang validnya dan memberi SI kalsium sulfat yang terlalu rendah. Contoh titik Top desain MSF bawaan (108 °C, 62,5 g/kg): anhydrite SI −0,15 di `phreeqc.dat` tetapi +0,18 di Pitzer. Pitzer juga memuat brucite, yang tidak ada di `phreeqc.dat`. Sebagai pemeriksaan kewajaran, gypsum pada air laut 25 °C jenuh pada faktor konsentrasi sekitar 3 (di tes), sejalan dengan angka yang lazim dilaporkan sekitar 3 sampai 4. Angka itu saya ingat dari literatur, bukan dikutip dari sumber tertentu.

## Batasan

- Termodinamika saja: laju pengerakan, kinetika, dan suhu dinding tabung (lebih panas dari brine) tidak dimodelkan.
- Tidak mencakup hemihidrat kalsium sulfat (tidak ada di `pitzer.dat`), silika, dan scale minor lain. Stronsium tidak dimasukkan.
- Parameter Pitzer dalam database dicocokkan sampai 200 °C, tetapi untuk brine panas dan pekat sebagian besar bertumpu pada data garam tunggal. Belum dibandingkan dengan data pabrik. Tes (`tests/scaling.test.ts`) memeriksa arah dan kewajaran saja: air laut 25 °C jenuh calcite dan tidak jenuh gypsum, SI kalsium sulfat naik terhadap suhu dan konsentrasi, analisis dengan Ca dan SO₄ lebih tinggi lebih cepat jenuh, dan CO₂ yang lepas menaikkan pH dan SI brucite.
- Analisis air Anda dianggap menggambarkan umpan desain; jika jumlah ionnya beda lebih dari 10 % dari salinitas umpan, aplikasi memberi peringatan.
