# E-SEA Pengendalian — Form Auto-Fill Helper (Playwright)

Helper automation berbasis **Playwright + Persistent Browser Profile** untuk mempercepat pengisian form penilaian pelaksanaan pada aplikasi **E-SEA Pengendalian** (`https://esea-pengendalian.mtg.co.id`).

Mendukung 2 role secara terpisah (masing-masing punya session login sendiri agar tidak saling menimpa):
1. **Pelaku Usaha** (Tab 1 – Tab 4, termasuk loop 18 halaman Pemenuhan Kewajiban)
2. **Penilai Pusat** (Tab 1 – Tab 6, termasuk 2 Perizinan, 18 Accordion Kewajiban, 2 sub-tab Wawancara, Berita Acara + gambar, dan Finalisasi)

---

## 1. Prasyarat & Setup Awal

- **Node.js v22.18+** *(project ini menggunakan native TypeScript stripping Node v22, jadi tidak perlu compile/install `tsx` atau `ts-node`)*
- Dependency & browser Playwright sudah terinstall:
  ```powershell
  npm install
  npx playwright install chromium
  ```

> **Tips Windows PowerShell:** Jika `npm run ...` terkena error execution policy (`AuthorizationManager check failed`), jalankan script langsung menggunakan `node scripts/...` seperti contoh di bawah.

---

## 2. Struktur Project

```text
pengendalian/
├── fixtures/
│   ├── form-data.ts                 # Data dummy & config default Role Pelaku Usaha
│   ├── pusat-data.ts                # Data dummy & config default Role Penilai Pusat
│   └── files/
│       ├── dummy.pdf                # Fixture PDF (< 1 KB)
│       ├── dummy-1.png              # Fixture gambar 1 (Tab 5 Berita Acara)
│       ├── dummy-2.png              # Fixture gambar 2 (Tab 5 Berita Acara)
│       ├── koordinat.xlsx           # Excel header: No, Bujur, Lintang, Observasi Titik Pengendalian
│       └── koordinat-perizinan.xlsx # Excel header: No, Nama Titik, Bujur, Lintang
├── scripts/
│   ├── fill-form.ts                 # Helper auto-fill Role Pelaku Usaha
│   ├── fill-pusat.ts                # Helper auto-fill Role Penilai Pusat
│   ├── inspect.ts                   # Inspector DOM Role Pelaku Usaha
│   ├── inspect-pusat.ts             # Inspector DOM Role Penilai Pusat
│   └── lib/
│       ├── browser.ts               # Persistent Chromium launcher & login wait
│       └── widgets.ts               # Handler vue-select, CKEditor, datepicker, upload, modal
├── .browser-profile/                # Session login Pelaku Usaha (otomatis dibuat, gitignored)
└── .browser-profile-pusat/          # Session login Penilai Pusat (otomatis dibuat, gitignored)
```

---

## 3. Cara Kerja Login (CAPTCHA & OTP)

Karena login membutuhkan **CAPTCHA dan OTP**, helper menggunakan **Persistent Browser Profile**:
1. Saat pertama kali dijalankan (atau saat session sudah expired), browser Chromium akan terbuka dan berhenti di halaman login.
2. Silakan isi **email, password, CAPTCHA, dan OTP secara manual** di browser.
3. Begitu berhasil masuk ke area `/app/...`, script otomatis mendeteksi dan langsung melanjutkan pengisian form.
4. Session tersimpan di folder `.browser-profile/` (Pelaku Usaha) atau `.browser-profile-pusat/` (Penilai Pusat), sehingga **run berikutnya tidak perlu login ulang** selama session server masih aktif.

---

## 4. Tutorial Role Pelaku Usaha

Target URL: `/app/penilaian-pelaksanaan/pelaku-usaha/form?id_rencana_aksi=<id>`

### Menjalankan Helper
```powershell
# Default: id=53, perizinan=Sudah, pertambangan=Ya (upload VMS), tanpa bukti dukung Tab 4, stop sebelum Simpan
node scripts/fill-form.ts --id=53
```

### Daftar Flag CLI (Opsional)
| Flag | Pilihan | Default | Keterangan |
| :--- | :--- | :--- | :--- |
| `--id` | angka | `53` | Nilai `id_rencana_aksi` pada URL form |
| `--perizinan` | `sudah` \| `belum` | `sudah` | Pilihan `a. persetujuan lingkungan` & `b. perizinan berusaha` |
| `--tambang` | `ya` \| `tidak` | `ya` | Jika `ya`, otomatis upload `koordinat.xlsx` pada field VMS |
| `--bukti` | `true` \| `false` | `false` | Upload `dummy.pdf` pada `Bukti Dukung` di Tab 4 (1–18) |
| `--submit` | `true` \| `false` | `false` | Jika `false`, berhenti di halaman 18 untuk review manual sebelum klik `Simpan` |

### Contoh Kombinasi
```powershell
# Persetujuan Lingkungan = Belum Terbit, Pertambangan = Tidak
node scripts/fill-form.ts --id=53 --perizinan=belum --tambang=tidak

# Ikut upload Bukti Dukung PDF di semua 18 halaman kewajiban
node scripts/fill-form.ts --id=53 --bukti=true

# Langsung klik Simpan di akhir
node scripts/fill-form.ts --id=53 --submit=true
```

### Alur yang Diisi Otomatis
- **Modal awal:** Otomatis klik **"Swasta"** jika muncul setelah login.
- **Tab 1 (`Identitas`):** Upload `SPTJM` & `Surat Kuasa`, pilih `Jenis Kegiatan`, isi `Nomor KKPRL`, `Tanggal Penerbitan`, pertahankan `Nama Pemegang` & `NPWP` jika sudah pre-filled, isi `NIB` (jika muncul), `No Telp`, `Email`, `Status Penanaman Modal`, `Alamat Kantor`, dan data Penanggung Jawab.
- **Tab 2 (`Kemajuan Perizinan`):** Upload `Dokumen KKPRL`, isi `a. persetujuan lingkungan`, isi `b. perizinan berusaha (bukan NIB)` (jika muncul), serta `Keterangan/Catatan lain` (CKEditor).
- **Tab 3 (`Realisasi Pemanfaatan Ruang Laut`):** Isi `Luas`, `Panjang`, `Kedalaman`, `Provinsi`, `Kode KBLI` (jika muncul), `Nama Perairan`, `Detail Kegiatan`, `Reklamasi`, `Waktu Realisasi`, `Pertambangan timah & pasir laut`, upload `Koordinat KKPRL` (`koordinat.xlsx`), `Dokumentasi` (`dummy.pdf`), `Koordinat VMS` (jika `ya`), dan `Link data drone`.
- **Tab 4 (`Pemenuhan Kewajiban`):** Loop otomatis halaman **1 s.d. 18**, mengisi teks dummy `5W + 1H` untuk tiap kewajiban, lalu berhenti di halaman 18 agar bisa direview dulu.
- **Modal antar tab:** Otomatis klik **"Ya, Simpan"** (dan **"OK"** jika muncul) saat berpindah tab.

---

## 5. Tutorial Role Penilai Pusat

Target URL: `/app/penilaian-pelaksanaan/pusat/form/<id_rencana_aksi>?id_pelaksanaan_penilaian=<penilaian>`

### Menjalankan Helper
```powershell
# Default: id=53, penilaian=17, kewajiban=Selang-seling, hasil="Patuh dengan Catatan", stop sebelum Submit Penilaian
node scripts/fill-pusat.ts --id=53 --penilaian=17
```

### Daftar Flag CLI (Opsional)
| Flag | Pilihan | Default | Keterangan |
| :--- | :--- | :--- | :--- |
| `--id` | angka | `53` | ID rencana aksi di path `/pusat/form/<id>` |
| `--penilaian` | angka | `17` | Query param `id_pelaksanaan_penilaian` |
| `--url` | full URL | *(otomatis)* | Override URL lengkap form jika formatnya berbeda |
| `--kewajiban` | `selang-seling` \| `sesuai` \| `tidak` | `selang-seling` | Penilaian 18 kewajiban di Tab 3 (ganjil `Sesuai`, genap `Tidak Sesuai`) |
| `--hasil` | `patuh` \| `catatan` \| `tidak` | `catatan` | Hasil Penilaian akhir di Tab 6 (`Patuh` / `Patuh dengan Catatan` / `Tidak Patuh`) |
| `--indikasi` | `ya` \| `tidak` | `tidak` | Dropdown `Indikasi Pelanggaran` di Tab 6 |
| `--submit` | `true` \| `false` | `false` | Jika `false`, berhenti di Tab 6 sebelum klik `Submit Penilaian` |

### Contoh Kombinasi
```powershell
# Semua kewajiban Sesuai + hasil akhir Patuh
node scripts/fill-pusat.ts --id=53 --penilaian=17 --kewajiban=sesuai --hasil=patuh

# Hasil akhir Tidak Patuh + Indikasi Pelanggaran = Ya
node scripts/fill-pusat.ts --id=53 --penilaian=17 --hasil=tidak --indikasi=ya

# Pakai URL langsung
node scripts/fill-pusat.ts --url="https://esea-pengendalian.mtg.co.id/app/penilaian-pelaksanaan/pusat/form/53?id_pelaksanaan_penilaian=17"
```

### Alur yang Diisi Otomatis
- **Tab 1 (`Identitas`):** Mempertahankan field yang sudah pre-filled, hanya mengisi field yang masih kosong, upload `Bukti Dukung (PDF)`, otomatis klik **`Simpan`** dulu, lalu `Import Titik` menggunakan `koordinat.xlsx` (dilewati jika titik sudah terisi).
- **Tab 2 (`Kemajuan Perizinan`):** Memastikan minimal **2 Perizinan** (`Persetujuan Lingkungan` + `Perizinan Berusaha/Nonberusaha`), mengisi seluruh card perizinan yang ada, memilih `Jenis Area`, dan `Import Koordinat` menggunakan `koordinat-perizinan.xlsx`.
- **Tab 3 (`Kewajiban`):** Membuka seluruh **18 accordion kewajiban**, memilih radio `Sesuai` / `Tidak Sesuai` (default selang-seling), dan mengisi `Catatan Penilaian`.
- **Tab 4 (`Wawancara`):** Mengisi penuh sub-tab **`Pelaku Usaha`** lalu otomatis pindah dan mengisi penuh sub-tab **`Masyarakat`** (header, narasumber, semua ~21 baris tabel wawancara, dan CKEditor catatan).
- **Tab 5 (`Berita Acara`):** Isi Tanggal & Nomor BA, cascading wilayah (`Provinsi` → `Kabupaten/Kota` → `Kecamatan` → `Kelurahan`), Isi Berita Acara (CKEditor), minimal **2 Penandatangan** (`Penilai` & `Penanggung Jawab Pemrakarsa`), **2 gambar Dokumentasi**, dan **2 gambar Lampiran Peta Penilaian**.
- **Tab 6 (`Finalisasi`):** Isi seluruh field penilaian, kriteria, kategori, pilih `Hasil Penilaian` (default `Patuh dengan Catatan`), `Indikasi Pelanggaran`, dan `Catatan` (CKEditor). Browser tetap terbuka untuk review sebelum klik `Submit Penilaian`.

---

## 6. Kustomisasi Data & File Fixture

- **Ubah teks dummy Pelaku Usaha:** edit [fixtures/form-data.ts](fixtures/form-data.ts)
- **Ubah teks dummy Penilai Pusat:** edit [fixtures/pusat-data.ts](fixtures/pusat-data.ts)
- **Ganti file upload:** timpa file di folder `fixtures/files/` dengan nama yang sama (`dummy.pdf`, `dummy-1.png`, `dummy-2.png`, `koordinat.xlsx`, `koordinat-perizinan.xlsx`).

---

## 7. Troubleshooting

- **Mau ganti akun atau session bermasalah:**
  Hapus folder `.browser-profile/` (untuk Pelaku Usaha) atau `.browser-profile-pusat/` (untuk Penilai Pusat), lalu jalankan ulang script untuk login dari awal.
- **Browser tertahan saat selesai:**
  Secara default (`--submit=false`), browser memang dibiarkan terbuka agar lo bisa review form sebelum klik `Simpan` / `Submit Penilaian`. Tekan **Enter** di terminal (atau `Ctrl+C`) untuk menutup browser.
- **Ada perubahan field/UI baru di aplikasi:**
  Gunakan inspector DOM untuk merekam selector terbaru ke `dom-dump/` atau `dom-dump-pusat/`:
  ```powershell
  node scripts/inspect.ts --id=53
  node scripts/inspect-pusat.ts --id=53 --penilaian=17
  ```
