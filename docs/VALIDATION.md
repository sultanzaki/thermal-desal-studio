# Validasi dan pembanding

## Pembanding proses (sudah ada)
Tab **Compare** menghitung MED, MSF, MVC, dan MED-TVC pada satu kapasitas, memakai input tersimpan tiap proses (hanya kapasitas yang disamakan). Hasil: GOR, panas, listrik, biaya energi, luas spesifik, jumlah peringatan, grafik batang, dan PDF. Kode: `src/studio/compare.ts`.

Batas yang harus dipahami saat membaca hasilnya:
- Biaya hanya **biaya energi** (panas dan listrik kompresor pada harga yang Anda isi). Modal, bahan kimia, tenaga kerja, dan pompa tidak ikut, kecuali pompa diisi lewat "auxiliary electricity". Ini peringkat energi, bukan harga air total.
- Harga bawaan (20 USD/MWh termal, 80 USD/MWh listrik) hanya tempat awal; ganti dengan nilai lokasi Anda.
- Panas dan listrik tidak setara: proses termal butuh sumber uap, MVC hanya butuh listrik. Tabel menampilkan keduanya terpisah.
- Proses yang tidak bisa dihitung ditampilkan dengan alasannya dan tidak menghentikan proses lain.

## Validasi terhadap data pembanding (kerangka sudah ada, datanya belum)
Model **belum divalidasi**. Satu-satunya verifikasi eksternal sejauh ini adalah properti termofisika terhadap paket `iapws` (lihat THERMO_BASIS.md dan MVC_TVC_BASIS.md); neraca massa, garam, dan energi menutup, tetapi itu hanya membuktikan konsistensi internal, bukan kecocokan dengan plant.

Kerangka: `src/studio/validation.ts`, dijalankan dengan `npm run validate` (atau `node --experimental-strip-types scripts/validate.ts berkas.json`) dan oleh tes `tests/validation.test.ts`. Berkas acuan: `tests/fixtures/benchmarks.json` (kini kosong). Setiap benchmark berisi:

```json
{
  "id": "plant-x-med-2024",
  "process": "med",
  "kind": "plant",
  "source": "Data uji penerimaan Plant X, Mei 2024, dokumen no. ...",
  "inputs": { "capacity": 12000, "effects": 8, "steamT": 70, "tbt": 65, "lastVaporT": 38, "seawaterT": 29, "coolingOutT": 36 },
  "expect": [
    { "metric": "gor", "value": 8.4, "tolerance": 0.10 },
    { "metric": "steam", "value": 16.2, "tolerance": 0.10 }
  ]
}
```
Aturan: `source` wajib, `tolerance` (deviasi relatif maksimum) wajib dan ditulis **sebelum** perbandingan dijalankan, nilai acuan tidak boleh nol. Metrik yang bisa dipakai: `gor`, `steam` (kg/s), `specificEnergy`, `electricPower` (MVC), `totalArea`, `specificArea`, `feed`, `cooling`, `recycle` (MSF), `entrainmentRatio` dan `motive` (TVC). Benchmark yang gagal membuat tes gagal, sehingga model tidak bisa diubah diam-diam sampai "cocok" tanpa terlihat di riwayat git.

## Yang dibutuhkan dari Anda
1. **Data acuan**: minimal satu kasus per proses yang ingin divalidasi, dari plant yang berjalan, proyeksi pabrikan, atau contoh hitung di buku/makalah yang bisa dikutip. Cukup input utama (kapasitas, suhu, jumlah efek/stage, salinitas) dan hasil yang diketahui (GOR, uap, luas, daya).
2. **Kriteria lulus** per metrik. Usulan awal untuk dibahas, bukan kesepakatan: GOR dan uap dalam 10 %, luas dalam 20 % (karena U berasal dari korelasi), daya kompresor MVC dalam 10 %.
Tanpa data itu saya sengaja tidak mengarang benchmark.

## Dugaan yang perlu diuji lebih dulu
- GOR MSF model lebih rendah dari laporan unit komersial (lihat MSF_BASIS.md).
- Energi listrik MVC bawaan lebih tinggi dari unit komersial besar (lihat MVC_TVC_BASIS.md).
- Korelasi U dan NEA ditulis dari ingatan literatur; periksa ke sumber aslinya.
