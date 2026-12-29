# Roadmap

Prinsip: satu fondasi termal bersama, lalu satu proses pada satu waktu. Setiap engine punya kasus acuan dari referensi tertulis, tes, dan dokumen dasar model (persamaan, sumber, batas) sebelum UI-nya dibangun.

## Fase 1: fondasi termal (`src/studio/thermo/`)
- Properti air laut: densitas, kalor jenis, entalpi, kenaikan titik didih (BPE), non-equilibrium allowance (NEA), dengan rentang berlaku yang jelas.
- Properti uap jenuh dan panas laten.
- Neraca massa dan energi generik untuk satu unit (efek, stage, kondensor), dengan pemeriksaan penutupan neraca.
- Ukuran dasar: luas perpindahan panas dari U dan LMTD; indikator kinerja (GOR, performance ratio, konsumsi energi spesifik).

## Fase 2: MED
- Model efek berurutan (feed forward / parallel), kondensor akhir, pre-heater, opsi TVC.
- Batas desain: suhu brine teratas terhadap kerak, TTD, laju blowdown, rasio konsentrasi.
- Diagram alir, tabel stream, peringatan pada unit, report PDF.

## Fase 3: MSF
- Model stage flash berurutan (once-through / brine recirculation), brine heater, heat rejection.
- Batas desain: top brine temperature, flash range per stage, rasio sirkulasi.

## Fase 4: MVC dan TVC
- MVC: kompresor, preheater, evaporator tunggal atau multi-efek; daya kompresor.
- TVC: ejector (entrainment ratio, kompresi) dengan uap penggerak; gabungan dengan MED.

## Fase 5: pembanding dan validasi
- Pembandingan skenario lintas proses (GOR, energi, biaya per m³).
- Validasi terhadap data plant atau proyeksi pabrikan; kriteria lulus disepakati sebelum mulai.

## Yang bisa dibawa dari RO Studio bila diperlukan
Kerangka diagram alir (kamera zoom/pan, pipa menerus bersudut tajam, hop dan junction, detail menurut zoom, penelusuran stream), kerangka report PDF, dan tabel stream berada di repo sultanzaki/ro-zekindo dan dapat disalin setelah engine pertama ada.
