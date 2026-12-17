# E-SEA Pengendalian — Form Auto-Fill Helper (Playwright)

Helper automation berbasis **Playwright + Persistent Browser Profile** untuk mempercepat pengisian form penilaian pelaksanaan pada aplikasi **E-SEA Pengendalian** (`https://esea-pengendalian.mtg.co.id`).

Mendukung beberapa role secara terpisah (masing-masing punya folder session login sendiri agar tidak perlu logout/login bolak-balik):
1. **Pelaku Usaha / Pemrakarsa** (Tab 1 – Tab 4, termasuk loop 18 halaman Pemenuhan Kewajiban)
2. **Penilai Pusat** (Tab 1 – Tab 6, termasuk 2 Perizinan, 18 Accordion Kewajiban, 2 sub-tab Wawancara, Berita Acara + gambar, dan Finalisasi)
3. **Alur UPT (4 Tahap Multi-Akun):**
   - **Verifikator UPT** — Tambah Rencana Aksi UPT
   - **Verifikator Pusat** — Kelengkapan Dokumen Persiapan + KAK & Desk Study
   - **Pemrakarsa** — Input Data Kelengkapan Kewajiban (`fill-form.ts`)
   - **Penilai UPT** — Penilaian Pelaksanaan UPT (Tab 1 – Tab 6)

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
│   ├── pusat-data.ts                # Data dummy & config default Penilai Pusat & Penilai UPT
│   ├── upt-data.ts                  # Data dummy & config Verifikator UPT & Verifikator Pusat
│   └── files/
│       ├── dummy.pdf                # Fixture PDF (< 1 KB)
│       ├── dummy-1.png              # Fixture gambar 1 (Tab 5 Berita Acara)
│       ├── dummy-2.png              # Fixture gambar 2 (Tab 5 Berita Acara)
│       ├── koordinat.xlsx           # Excel header: No, Bujur, Lintang, Observasi Titik Pengendalian
│       └── koordinat-perizinan.xlsx # Excel header: No, Nama Titik, Bujur, Lintang
├── scripts/
│   ├── fill-form.ts                 # Helper auto-fill Pelaku Usaha / Pemrakarsa
│   ├── fill-pusat.ts                # Helper auto-fill Penilai Pusat
│   ├── fill-upt-rencana.ts          # Helper Tahap 1 UPT: Verifikator UPT (Tambah Rencana Aksi)
│   ├── fill-upt-verifikasi.ts       # Helper Tahap 2 UPT: Verifikator Pusat (Dokumen + KAK/Desk Study)
│   ├── fill-upt-penilai.ts          # Helper Tahap 4 UPT: Penilai UPT (Tab 1 - Tab 6)
│   ├── inspect.ts                   # Inspector DOM Pelaku Usaha
│   ├── inspect-pusat.ts             # Inspector DOM Penilai Pusat
│   ├── inspect-upt.ts               # Inspector DOM 3 role UPT (support --auto)
│   └── lib/
│       ├── browser.ts               # Persistent Chromium launcher & login wait
│       ├── penilai-runner.ts        # Engine bersama 6 tab Penilai Pusat & Penilai UPT
│       └── widgets.ts               # Handler vue-select, CKEditor, datepicker, upload, modal
├── .browser-profile/                # Session Pelaku Usaha / Pemrakarsa (gitignored)
├── .browser-profile-pusat/          # Session Penilai Pusat (gitignored)
├── .browser-profile-verifikator-upt/   # Session Verifikator UPT (gitignored)
├── .browser-profile-verifikator-pusat/ # Session Verifikator Pusat (gitignored)
└── .browser-profile-penilai-upt/       # Session Penilai UPT (gitignored)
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

## 6. Tutorial Alur UPT (4 Tahap Multi-Akun)

Semua tahap memakai folder session masing-masing sehingga **tidak perlu logout/login ulang** saat berpindah akun. Semua tahap default `--submit=false` (manual review & submit).

### Tahap 1 — Verifikator UPT (Tambah Rencana Aksi UPT)
Target URL: `/app/rencana-aksi/upt/form` | Session: `.browser-profile-verifikator-upt/`

```powershell
# Default: search Nomor KKPRL 3174061913030003, otomatis cari tahun penilaian yang belum dipakai, Tim Penilai = penilaiupt
node scripts/fill-upt-rencana.ts --kkprl=3174061913030003

# Opsi lain: pilih Tim Penilai spesifik & tahun awal tertentu
node scripts/fill-upt-rencana.ts --kkprl=3174061913030003 --tim=penilaiupt --tahun=2027
```
- Flag opsional: `--kkprl=<nomor>`, `--search=true|false` (default `true`), `--tim=<nama>` (default `penilaiupt`), `--tahun=2026` (otomatis geser ke tahun berikutnya yang kosong jika sudah ada di rencana aksi/penilaian existing), `--submit=true|false`.
- Review di browser lalu klik **Simpan** manual, kemudian catat **ID Rencana Aksi** yang terbentuk (misal `91`).

### Tahap 2 — Verifikator Pusat (Dokumen Persiapan + KAK & Desk Study)
Target URL: `/app/rencana-aksi/upt/form/<id>` | Session: `.browser-profile-verifikator-pusat/`

```powershell
# Default: buka Rencana Aksi id=91, upload 7 dokumen wajib + isi KAK & Desk Study
node scripts/fill-upt-verifikasi.ts --id=91

# Ikut upload dokumen opsional (Persyaratan Reklamasi)
node scripts/fill-upt-verifikasi.ts --id=91 --reklamasi=true
```
- Flag opsional: `--id=<id>`, `--reklamasi=true|false` (default `false`), `--url=<full_url>`, `--submit=true|false`.
- Mengisi Tab 2 (**Dokumen Persiapan**: set PDF + klik **Unggah** di tiap dokumen wajib) lalu Tab 3 (**KAK & Desk Study**: KAK, Data KKPRL + 2 titik koordinat, Hasil Desk Study + wilayah cascading + 2 titik koordinat, upload dokumen lokasi, jadwal Observasi/Wawancara/Kuisioner, catatan tambahan).
- Review lalu klik **Simpan** manual.

### Tahap 3 — Pemrakarsa / Pelaku Usaha (Input Kelengkapan Kewajiban)
Target URL: `/app/penilaian-pelaksanaan/pelaku-usaha/form?id_rencana_aksi=<id>&no_kkprl=<kkprl>&id_persiapan_penilaian=<persiapan>` | Session: `.browser-profile/`

```powershell
# Bisa pakai --id saja, atau sertakan --kkprl & --persiapan / --url lengkap
node scripts/fill-form.ts --id=91 --kkprl=3174061913030003 --persiapan=49
```
- Review lalu klik **Simpan** manual di halaman 18.

### Tahap 4 — Penilai UPT (Penilaian Pelaksanaan UPT — Tab 1 s.d. Tab 6)
Target URL: `/app/penilaian-pelaksanaan/upt/form/<id>?no_kkprl=<kkprl>&id_pelaksanaan_penilaian=<penilaian>` | Session: `.browser-profile-penilai-upt/`

```powershell
# Contoh untuk penilaian baru (belum ada id_pelaksanaan_penilaian)
node scripts/fill-upt-penilai.ts --id=91 --kkprl=3174061913030003

# Contoh jika sudah punya id_pelaksanaan_penilaian
node scripts/fill-upt-penilai.ts --id=84 --kkprl=3174061913030003 --penilaian=28

# Atau langsung paste URL lengkap
node scripts/fill-upt-penilai.ts --url="https://esea-pengendalian.mtg.co.id/app/penilaian-pelaksanaan/upt/form/84?no_kkprl=3174061913030003&id_pelaksanaan_penilaian=28"
```
- Mendukung semua flag Penilai yang sama dengan Penilai Pusat: `--kewajiban=selang-seling|sesuai|tidak`, `--hasil=catatan|patuh|tidak`, `--indikasi=tidak|ya`, `--submit=true|false`.

---

## 7. Kustomisasi Data & File Fixture

- **Ubah teks dummy Pelaku Usaha:** edit [fixtures/form-data.ts](fixtures/form-data.ts)
- **Ubah teks dummy Penilai Pusat & Penilai UPT:** edit [fixtures/pusat-data.ts](fixtures/pusat-data.ts)
- **Ubah teks dummy Verifikator UPT & Verifikator Pusat:** edit [fixtures/upt-data.ts](fixtures/upt-data.ts)
- **Ganti file upload:** timpa file di folder `fixtures/files/` dengan nama yang sama (`dummy.pdf`, `dummy-1.png`, `dummy-2.png`, `koordinat.xlsx`, `koordinat-perizinan.xlsx`).

---

## 8. Troubleshooting

- **Mau ganti akun atau session bermasalah:**
  Hapus folder `.browser-profile*` sesuai role yang bermasalah, lalu jalankan ulang script untuk login dari awal.
- **Browser tertahan saat selesai:**
  Secara default (`--submit=false`), browser memang dibiarkan terbuka agar lo bisa review form sebelum klik `Simpan` / `Submit Penilaian`. Tekan **Enter** di terminal (atau `Ctrl+C`) untuk menutup browser.
- **Ada perubahan field/UI baru di aplikasi:**
  Gunakan inspector DOM untuk merekam selector terbaru:
  ```powershell
  node scripts/inspect.ts --id=53
  node scripts/inspect-pusat.ts --id=53 --penilaian=17
  node scripts/inspect-upt.ts --auto
  ```
