import path from 'node:path';

const FILES_DIR = path.resolve(import.meta.dirname, 'files');

export const PUSAT_FILES = {
  pdf: path.join(FILES_DIR, 'dummy.pdf'),
  /** Header: No, Bujur, Lintang, Observasi Titik Pengendalian (Tab 1 Identitas) */
  xlsx: path.join(FILES_DIR, 'koordinat.xlsx'),
  /** Header: No, Nama Titik, Bujur, Lintang (Tab 2 Kemajuan Perizinan) */
  xlsxPerizinan: path.join(FILES_DIR, 'koordinat-perizinan.xlsx'),
  image1: path.join(FILES_DIR, 'dummy-1.png'),
  image2: path.join(FILES_DIR, 'dummy-2.png'),
};

export type HasilPenilaianFinal = 'Patuh' | 'Patuh dengan Catatan' | 'Tidak Patuh';

export type StatusKewajibanMode = 'Sesuai' | 'Tidak Sesuai' | 'Selang-seling';

export interface PusatHelperConfig {
  idRencanaAksi: string;
  idPelaksanaanPenilaian?: string;
  customUrl?: string;
  /** 'Selang-seling' (default: ganjil Sesuai, genap Tidak Sesuai) | 'Sesuai' | 'Tidak Sesuai' */
  statusKewajiban: StatusKewajibanMode;
  /** 'Patuh' | 'Patuh dengan Catatan' | 'Tidak Patuh' (default: Patuh dengan Catatan) */
  hasilPenilaian: HasilPenilaianFinal;
  /** 'true' (Ya) | 'false' (Tidak) */
  indikasiPelanggaran: 'true' | 'false';
  /** true = klik tombol Submit Penilaian di Tab 6; false = stop untuk review manual */
  autoSubmit: boolean;
}

export const DEFAULT_PUSAT_CONFIG: PusatHelperConfig = {
  idRencanaAksi: '53',
  idPelaksanaanPenilaian: '17',
  statusKewajiban: 'Selang-seling',
  hasilPenilaian: 'Patuh dengan Catatan',
  indikasiPelanggaran: 'false',
  autoSubmit: false,
};

export const PUSAT_DATA = {
  tab1: {
    /** Nilai fallback (hanya diisi jika field belum ter-prefill oleh sistem) */
    nomorKkprl: 'KKPRL-2024-000053',
    jenisKegiatan: 'Berusaha',
    npwp: '8695356580250000',
    subjekHukum: 'PT Samudra Nusantara Dummy',
    nib: '1234567890123',
    provinsi: '',
    tanggalTerbit: '2024-11-18',
    namaKegiatan: 'Pemanfaatan Ruang Laut Operasional',
    namaDetailKegiatan: 'Penempatan Hasil Keruk dan Sarana Penunjang',
    luas: '35',
    panjang: '2',
    namaPerairan: 'Selat Bengkalis',
    namaKawasanRtr: 'Kawasan Pemanfaatan Umum Zona Pelabuhan',
    dasarHukumRtr: 'Perda Provinsi Riau tentang RZWP3K / RTRW Provinsi',
    keteranganRealisasi:
      'Realisasi pemanfaatan ruang laut telah dilaksanakan sesuai koordinat dan batas area pada KKPRL terbit (data dummy helper).',
  },

  tab2: {
    perizinan: [
      {
        kategori: 'Persetujuan Lingkungan',
        namaIzin: 'SK Kelayakan Lingkungan Hidup (AMDAL)',
        nomorIzin: 'SK-KLHK-2024-00881',
        tanggalTerbit: '2024-03-20',
        masaBerlaku: '20',
      },
      {
        kategori: 'Perizinan Berusaha/Nonberusaha',
        namaIzin: 'Izin Pengoperasian Sarana Pemanfaatan Ruang Laut',
        nomorIzin: 'PB-KKP-2024-00992',
        tanggalTerbit: '2024-05-15',
        masaBerlaku: '10',
      },
    ],
    jenisArea: 'Luas',
  },

  tab3: {
    buildCatatan: (nomor: number, status: 'Sesuai' | 'Tidak Sesuai') =>
      status === 'Sesuai'
        ? `[Dummy Penilai Pusat] Hasil verifikasi lapangan dan dokumen untuk kewajiban ke-${nomor} dinyatakan sesuai ketentuan KKPRL.`
        : `[Dummy Penilai Pusat] Hasil verifikasi lapangan dan dokumen untuk kewajiban ke-${nomor} dinyatakan tidak sesuai dan perlu tindak lanjut perbaikan.`,
  },

  tab4: {
    pelakuUsaha: {
      tanggal: '2024-07-10',
      waktuMulai: '09:00',
      waktuSelesai: '11:00',
      zonaWaktu: 'WIB',
      lokasi: 'Kantor Operasional Lapangan Pemegang KKPRL',
      pewawancara: '',
      namaNarasumber: 'Budi Santoso',
      jabatanNarasumber: 'Manajer Operasional & Kepatuhan',
      alamatNarasumber: 'Jl. Pelabuhan Nusantara No. 12, Bengkalis, Riau',
      noSuratTugas: 'ST-PU-2024-010',
      jawabanTeks: 'Sudah diterbitkan dan aktif sesuai ketentuan peraturan perundang-undangan.',
      catatan:
        'Wawancara dengan perwakilan Pelaku Usaha berjalan lancar, seluruh dokumen pendukung telah dikonfirmasi (data dummy helper).',
    },
    masyarakat: {
      tanggal: '2024-07-10',
      waktuMulai: '13:00',
      waktuSelesai: '15:00',
      zonaWaktu: 'WIB',
      lokasi: 'Balai Pertemuan Nelayan Desa Pesisir',
      pewawancara: '',
      namaNarasumber: 'Hendra Wijaya',
      jabatanNarasumber: 'Ketua Kelompok Nelayan Setempat',
      alamatNarasumber: 'Desa Pesisir RT 02/RW 01, Kec. Bengkalis, Riau',
      noSuratTugas: '',
      jawabanTeks: 'Masyarakat telah memperoleh informasi terkait perizinan kegiatan melalui sosialisasi.',
      catatan:
        'Wawancara dengan perwakilan Masyarakat pesisir berjalan kondusif, akses melintas nelayan tetap terjaga (data dummy helper).',
    },
  },

  tab5: {
    tanggalBa: '2024-07-11',
    nomorBa: 'BA-PENILAIAN-KKPRL/2024/053',
    /** Kosongkan ('') untuk otomatis pilih opsi pertama di tiap level wilayah */
    provinsi: '',
    kabupaten: '',
    kecamatan: '',
    kelurahan: 'Kelurahan Rimba Sekampung',
    isiBeritaAcara:
      'Pada hari ini telah dilaksanakan penilaian pelaksanaan KKPRL oleh Tim Penilai Pusat bersama perwakilan pemegang KKPRL dengan hasil verifikasi lapangan dan dokumen sebagaimana terlampir (data dummy helper).',
    penandatangan: [
      {
        kategori: 'Penilai',
        nama: 'Dr. Andi Pratama, S.Pi., M.Si.',
        jabatan: 'Ketua Tim Penilai Pusat',
        instansi: 'Direktorat Pengendalian Pemanfaatan Ruang Laut - KKP',
      },
      {
        kategori: 'Penanggung Jawab Pemrakarsa',
        nama: 'Budi Santoso',
        jabatan: 'Direktur Operasional',
        instansi: 'PT Samudra Nusantara Dummy',
      },
    ],
  },

  tab6: {
    tanggalPenilaian: '2024-07-11',
    jamMulai: '09:00',
    jamSelesai: '12:00',
    zonaWaktu: 'WIB',
    lokasiPenilaian: 'Perairan Selat Bengkalis dan Kantor Operasional Pemegang KKPRL',
    persentaseRealisasi: '100',
    kriteriaRealisasi: 'Sesuai',
    kategoriRealisasi: 'Patuh',
    luasAreaInfrastruktur: '20',
    persentaseAreaInfrastruktur: '57',
    luasAreaNonInfrastruktur: '15',
    persentaseAreaNonInfrastruktur: '43',
    jenisKegiatanDalamKkprl: 'Sesuai',
    realisasiJenisKegiatan: 'Sesuai',
    kategoriJenisKegiatan: 'Patuh',
    kriteriaSubjekHukum: 'Sesuai',
    kategoriSubjekHukum: 'Patuh',
    kriteriaPersetujuan: 'Sesuai',
    kategoriPersetujuan: 'Patuh',
    kriteriaKewajibanKkprl: 'Dilaksanakan',
    kategoriKewajibanKkprl: 'Patuh',
    catatan:
      'Pelaksanaan pemanfaatan ruang laut secara umum telah sesuai ketentuan KKPRL dengan catatan agar pelaporan berkala dan dokumentasi lingkungan terus dipertahankan (data dummy helper).',
  },
};
