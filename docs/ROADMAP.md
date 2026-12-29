# Roadmap

Prinsip: satu fondasi termal bersama, lalu satu proses pada satu waktu. Setiap proses (fase 2 sampai 4) selesai dalam tiga bagian: engine dengan kasus acuan dan tes, dokumen dasar model (persamaan, sumber, batas), lalu UI/UX-nya: form input, diagram alir, tabel stream dan hasil, grafik profil suhu, peringatan batas desain, report PDF, dan tampilan HP.

## Fase 1: fondasi termal (`src/studio/thermo/`): selesai
Rincian sumber, rentang, dan hasil verifikasi: [THERMO_BASIS.md](THERMO_BASIS.md).
- Properti air laut: densitas, kalor jenis, entalpi, kenaikan titik didih (BPE), non-equilibrium allowance (NEA), dengan rentang berlaku yang jelas.
- Properti uap jenuh dan panas laten.
- Neraca massa dan energi generik untuk satu unit (efek, stage, kondensor), dengan pemeriksaan penutupan neraca.
- Ukuran dasar: luas perpindahan panas dari U dan LMTD; indikator kinerja (GOR, performance ratio, konsumsi energi spesifik).

## Fase 2: MED: selesai (versi pertama)
Engine, UI, dan report PDF ada. Rincian dan keterbatasan: [MED_BASIS.md](MED_BASIS.md). Sisa untuk versi berikutnya: pre-heater umpan, efek dengan luas sama, pembandingan dengan data plant. Opsi TVC dikerjakan di fase 4.
- Model efek berurutan (feed forward / parallel), kondensor akhir, pre-heater, opsi TVC.
- Batas desain: suhu brine teratas terhadap kerak, TTD, laju blowdown, rasio konsentrasi.

## Fase 3: MSF: selesai (versi pertama)
Engine, UI, dan report PDF ada untuk brine recirculation. Rincian dan keterbatasan: [MSF_BASIS.md](MSF_BASIS.md). Sisa: once-through, geometri stage, pembandingan dengan data plant.
- Model stage flash berurutan (once-through / brine recirculation), brine heater, heat rejection.
- Batas desain: top brine temperature, flash range per stage, rasio sirkulasi.

## Fase 4: MVC dan TVC: selesai (versi pertama)
Properti uap panas lanjut IF97, ejektor, MVC satu efek dan MED-TVC, dengan UI dan report. Rincian dan keterbatasan: [MVC_TVC_BASIS.md](MVC_TVC_BASIS.md). Sisa: MVC multi-efek, perilaku off-design ejektor, desuperheater, pembandingan dengan data plant.

## Fase 5: pembanding dan validasi: pembanding selesai, validasi menunggu data
- Pembandingan lintas proses (GOR, panas, listrik, biaya energi, luas) selesai, dengan UI dan PDF.
- Kerangka validasi selesai (`npm run validate`); belum ada benchmark karena data plant atau proyeksi pabrikan belum tersedia. Lihat [VALIDATION.md](VALIDATION.md).

## Yang bisa dibawa dari RO Studio bila diperlukan
Kerangka diagram alir (kamera zoom/pan, pipa menerus bersudut tajam, hop dan junction, detail menurut zoom, penelusuran stream), kerangka report PDF, dan tabel stream berada di repo sultanzaki/ro-zekindo dan dapat disalin setelah engine pertama ada.
