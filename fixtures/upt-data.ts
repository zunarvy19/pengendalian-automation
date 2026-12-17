import path from 'node:path';

export interface UptRencanaConfig {
  nomorKkprl: string;
  searchExistingKkprl: boolean;
  tahunPenilaian: string;
  timPenilai: string;
  autoSubmit: boolean;
  customUrl?: string;
}

export interface UptVerifikasiConfig {
  idRencanaAksi: string;
  uploadReklamasi: boolean;
  autoSubmit: boolean;
  customUrl?: string;
}

export const DEFAULT_UPT_RENCANA_CONFIG: UptRencanaConfig = {
  nomorKkprl: '3174061913030003',
  searchExistingKkprl: true,
  tahunPenilaian: '2026',
  timPenilai: 'penilaiupt',
  autoSubmit: false,
};

export const DEFAULT_UPT_VERIFIKASI_CONFIG: UptVerifikasiConfig = {
  idRencanaAksi: '91',
  uploadReklamasi: false,
  autoSubmit: false,
};

export const UPT_FILES = {
  pdf: path.resolve(import.meta.dirname, 'files', 'dummy.pdf'),
  xlsx: path.resolve(import.meta.dirname, 'files', 'koordinat.xlsx'),
  xlsxPerizinan: path.resolve(import.meta.dirname, 'files', 'koordinat-perizinan.xlsx'),
};

export const UPT_DATA = {
  rencanaAksi: {
    bentukKkprl: 'Persetujuan',
    jenisKegiatan: 'Berusaha',
    namaPemegang: 'PT Arvy',
    npwp: '1231231231231231',
    nib: '191202',
    provinsi: 'Laut di atas 12 mil',
    tanggalTerbit: '2026-12-01',
    jenisRencanaAksi: 'Utama',
    metodePenilaian: 'Lapangan',
    tanggalMulai: '2026-12-12',
    tanggalSelesai: '2026-12-20',
    lokasiPenilaian: 'Perairan Utara Jawa dan Kantor Pemrakarsa',
    keterangan:
      'Rencana aksi penilaian pelaksanaan KKPRL oleh Tim Penilai UPT (data dummy helper Playwright).',
  },
  verifikasiTab3: {
    buildNomorKak: (id: string) => `KAK-${id.padStart(3, '0')}/UPT-KKPRL/XII/2026`,
    luasHa: '12',
    panjangKm: '30',
    jenisKegiatanDeskStudy: 'Pemasangan dan Pengoperasian Kabel Bawah Laut',
    koordinatKkprl: [
      { bujur: '107.2771', lintang: '-5.7' },
      { bujur: '107.25', lintang: '-5.7' },
    ],
    aturanPemanfaatanRuang:
      'Peraturan Pemerintah Nomor 32 Tahun 2019 tentang Rencana Tata Ruang Laut (Zona Alur Laut - Subzona Alur Kabel Bawah Laut)',
    namaPerairan: 'Perairan Utara Jawa',
    provinsi: 'JAWA BARAT',
    kabupaten: 'KAB. TASIKMALAYA',
    kecamatan: 'SINGAPARNA',
    kelurahan: 'Singaparna',
    koordinatDeskStudy: [
      { bujur: '107.2771', lintang: '-5.7' },
      { bujur: '107.25', lintang: '-5.7' },
    ],
    observasi: {
      tanggal: '2026-12-21',
      waktu: '08:00',
      zonaWaktu: 'WIB',
      lokasi: 'Perairan Utara Jawa (Koridor Jalur Kabel Bawah Laut)',
      peserta: 'Tim Penilai UPT dan Perwakilan Pemrakarsa',
      agendaWaktu: '10:00',
      agendaZona: 'WIB',
      agenda: 'Observasi Lapangan Titik Koordinat dan Infrastruktur KKPRL',
      keterangan: 'Pengecekan kesesuaian titik koordinat dan kondisi perairan di lapangan.',
    },
    wawancara: {
      tanggal: '2026-12-22',
      waktu: '08:00',
      zonaWaktu: 'WIB',
      lokasi: 'Kantor Pemrakarsa dan Lokasi Masyarakat Pesisir',
      peserta: 'Perwakilan Pelaku Usaha dan Kelompok Nelayan Setempat',
      pewawancara: 'Tim Penilai UPT',
      agendaWaktu: '09:30',
      agendaZona: 'WIB',
      agenda: 'Konfirmasi Kepatuhan Perizinan dan Pemenuhan Kewajiban PKKPRL',
      keterangan:
        'Menggali informasi pelaksanaan kewajiban ruang laut dari pelaku usaha dan dampak terhadap nelayan setempat.',
    },
    pengedaranKuisioner: {
      tanggal: '2026-12-23',
      waktu: '10:00',
      zonaWaktu: 'WIB',
      lokasi: 'Desa Pesisir Sekitar Lokasi Kegiatan',
      calonResponden: 'Nelayan kecil, tokoh masyarakat pesisir, dan perangkat desa setempat',
      agendaWaktu: '10:00',
      agendaZona: 'WIB',
      agenda: 'Penyebaran dan Pengisian Kuisioner Persepsi Masyarakat Pesisir',
      keterangan:
        'Pengumpulan data terkait akses melaut, kelestarian lingkungan perairan, dan sosialisasi kegiatan.',
    },
    catatanTambahan:
      'Dokumen KAK dan Desk Study diisi melalui helper Playwright untuk verifikasi rencana aksi UPT.',
  },
};
