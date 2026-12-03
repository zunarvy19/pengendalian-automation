import path from 'node:path';

const FILES_DIR = path.resolve(import.meta.dirname, 'files');

export const FIXTURE_FILES = {
  pdf: path.join(FILES_DIR, 'dummy.pdf'),
  xlsx: path.join(FILES_DIR, 'koordinat.xlsx'),
};

export interface FormHelperConfig {
  idRencanaAksi: string;
  /** 'Sudah' | 'Belum Terbit' */
  persetujuanLingkungan: 'Sudah' | 'Belum Terbit';
  /** 'Ya' | 'Tidak' (jika 'Ya', otomatis upload Koordinat Record Installment VMS) */
  pertambanganTimahPasir: 'Ya' | 'Tidak';
  /** Opsional upload PDF di Tab 4 (1-18) */
  uploadBuktiDukung: boolean;
  /** Opsional upload PDF di Tab 2 (jika persetujuan lingkungan = Sudah) */
  uploadDokumentasiPerizinan: boolean;
  /** true = klik tombol Simpan di halaman 18; false = stop untuk review manual */
  autoSubmit: boolean;
}

export const DEFAULT_CONFIG: FormHelperConfig = {
  idRencanaAksi: '53',
  persetujuanLingkungan: 'Sudah',
  pertambanganTimahPasir: 'Ya',
  uploadBuktiDukung: false,
  uploadDokumentasiPerizinan: true,
  autoSubmit: false,
};

export const FORM_DATA = {
  tab1: {
    /** Kosongkan ('') untuk otomatis pilih opsi pertama di dropdown */
    jenisKegiatan: '',
    nomorKkprl: 'KKPRL-2024-000153',
    /** Format dd/mm/yyyy */
    tanggalPenerbitan: '15/01/2024',
    namaPemegang: 'PT Samudra Nusantara Dummy',
    /** 16 digit (akan otomatis diformat mask ##.###.###.#-###.####) */
    npwp: '0123456789010000',
    /** Muncul saat Jenis Kegiatan = Berusaha (13 digit) */
    nib: '1234567890123',
    noTelepon: '0215551234',
    email: 'kontak.dummy@samudranusantara.co.id',
    /** Kosongkan ('') untuk otomatis pilih opsi pertama di dropdown */
    statusPenanamanModal: '',
    alamatKantor:
      'Jl. Pelabuhan Nusantara No. 12, Kel. Tanjung Priok, Kec. Tanjung Priok, Jakarta Utara 14310',
    namaPenanggungJawab: 'Budi Santoso',
    jabatanPenanggungJawab: 'Direktur Operasional',
    noHpPenanggungJawab: '081234567890',
    emailPenanggungJawab: 'budi.dummy@samudranusantara.co.id',
  },
  tab2: {
    nomorPerizinan: 'SK-KLHK-2024-00881',
    /** Format dd/mm/yyyy */
    tanggalTerbit: '20/03/2024',
    instansiPenerbit: 'Kementerian Lingkungan Hidup dan Kehutanan',
    masaBerlakuTahun: '5',
    /** Section b. perizinan berusaha (bukan NIB) - muncul saat Jenis Kegiatan = Berusaha */
    perizinanBerusaha: {
      nomor: 'PB-OSS-2024-00991',
      tanggalTerbit: '25/04/2024',
      instansiPenerbit: 'Kementerian Kelautan dan Perikanan',
      masaBerlakuTahun: '5',
    },
    keteranganLain:
      'Persetujuan lingkungan telah diproses sesuai ketentuan peraturan perundang-undangan yang berlaku (data dummy helper).',
  },
  tab3: {
    luasHa: '12',
    panjangKm: '3',
    kedalamanM: '15',
    /** Kosongkan ([]) untuk otomatis pilih opsi pertama; atau isi misal ['DKI Jakarta'] */
    provinsi: [] as string[],
    /** Muncul saat Jenis Kegiatan = Berusaha; kosongkan ('') untuk pilih opsi pertama */
    kodeKbli: '',
    namaPerairan: 'Perairan Teluk Jakarta',
    detailKegiatan: 'Pemanfaatan ruang laut untuk sarana penunjang operasional kegiatan usaha.',
    /** Kosongkan ('') untuk otomatis pilih opsi pertama di dropdown */
    reklamasi: '',
    /** Format YYYY-MM-DD (native input type="date") */
    waktuRealisasi: '2024-06-15',
    linkDataDrone: 'https://drive.google.com/drive/folders/dummy-drone-pemetaan-kkprl',
  },
};

export const DAFTAR_KEWAJIBAN: string[] = [
  'Memperhatikan keberlanjutan kehidupan dan penghidupan Masyarakat',
  'Memberikan akses untuk nelayan kecil yang sudah secara rutin melintas',
  'Menghormati kepentingan pihak lain yang melakukan kegiatan atau Pemanfaatan Ruang di sekitarnya',
  'Melakukan kegiatan secara ramah lingkungan',
  'Menjaga kelestarian ekosistem Laut dan melakukan rehabilitasi sumber daya yang mengalami kerusakan',
  'Menjaga kehidupan dan alur migrasi biota laut',
  'Memberikan akses/tempat berlindung kepada siapapun dalam kondisi darurat',
  'Melibatkan dan memberdayakan Masyarakat sekitar lokasi kegiatan/usaha',
  'Membongkar bangunan dan instalasi di Laut apabila masa berlaku telah habis dan kegiatan/usaha tidak dilanjutkan lagi',
  'Tidak menimbulkan konflik sosial',
  'Tidak menimbulkan gangguan bagi pelaksanaan kepentingan keselamatan, pertahanan keamanan, dan memperhatikan kepentingan nasional',
  'Menyampaikan laporan perolehan Perizinan Berusaha dan/atau Perizinan Non Berusaha',
  'Menyampaikan laporan secara tertulis setiap 1 (satu) tahun kepada Menteri',
  'Dalam hal kegiatan KKPRL yang pelaksanaannya menggunakan moda transportasi, selain menyampaikan laporan tahunan KKPRL sebagaimana dimaksud pada huruf m pemegang KKPRL wajib menyampaikan data pergerakan moda transportasi',
  'Bermitra dengan pengelola Kawasan Konservasi di Laut dalam rangka program kemitraan dan bina lingkungan dalam hal lokasi kegiatan berada dalam Kawasan Konservasi di Laut',
  'Melaporkan pendirian dan/atau penempatan Bangunan dan Instalasi di Laut kepada instansi yang menyelenggarakan urusan pemerintahan di bidang hidrografi dan oseanografi',
  'Menyediakan prasarana dan sarana pencegahan pencemaran dan pencegahan kerusakan sumber daya ikan serta lingkungannya',
  'Memberikan tanggung jawab sosial dan lingkungan sesuai dengan ketentuan peraturan perundang-undangan',
];

export function buildDummyDeskripsiKewajiban(nomor: number, judul: string): string {
  return [
    `[Dummy 5W+1H - Kewajiban ${nomor}]`,
    `What: Pelaksanaan kewajiban "${judul}".`,
    `Who: Dilaksanakan oleh tim operasional dan penanggung jawab KKPRL bersama pemangku kepentingan terkait.`,
    `When: Dilaksanakan secara berkala sejak kegiatan berjalan pada tahun 2024 hingga saat pelaporan.`,
    `Where: Di area pemanfaatan ruang laut lokasi kegiatan KKPRL dan wilayah pesisir sekitarnya.`,
    `Why: Untuk memenuhi ketentuan peraturan pemanfaatan ruang laut dan menjaga keberlanjutan ekosistem.`,
    `How: Melalui penerapan SOP internal, koordinasi rutin dengan masyarakat/instansi terkait, serta dokumentasi berkala.`,
  ].join('\n');
}
