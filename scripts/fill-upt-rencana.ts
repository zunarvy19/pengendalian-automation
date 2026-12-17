import type { Page } from '@playwright/test';
import { DEFAULT_UPT_RENCANA_CONFIG, UPT_DATA } from '../fixtures/upt-data.ts';
import type { UptRencanaConfig } from '../fixtures/upt-data.ts';
import {
  PROFILE_DIR_VERIF_UPT,
  buildRencanaAksiUptUrl,
  createPrompt,
  ensureLoggedInAndOnUrl,
  getCliArg,
  launchPersistentBrowser,
} from './lib/browser.ts';
import {
  confirmYaSimpanModal,
  dismissSwalOkIfVisible,
  fillCKEditor,
  fillIfEmpty,
  fillMaskedInput,
  findFieldByLabel,
  selectVueLocatorIfEmpty,
} from './lib/widgets.ts';

function parseConfigFromCli(): UptRencanaConfig {
  const nomorKkprl = getCliArg('kkprl', DEFAULT_UPT_RENCANA_CONFIG.nomorKkprl)!;
  const searchArg = getCliArg('search');
  const searchExistingKkprl =
    searchArg !== undefined
      ? searchArg.toLowerCase() !== 'false'
      : DEFAULT_UPT_RENCANA_CONFIG.searchExistingKkprl;
  const tahunPenilaian = getCliArg('tahun', DEFAULT_UPT_RENCANA_CONFIG.tahunPenilaian)!;
  const timPenilai = getCliArg('tim', DEFAULT_UPT_RENCANA_CONFIG.timPenilai)!;
  const submitArg = getCliArg('submit');
  const autoSubmit =
    submitArg !== undefined
      ? submitArg.toLowerCase() === 'true'
      : DEFAULT_UPT_RENCANA_CONFIG.autoSubmit;
  const customUrl = getCliArg('url');

  return {
    nomorKkprl,
    searchExistingKkprl,
    tahunPenilaian,
    timPenilai,
    autoSubmit,
    customUrl,
  };
}

interface CapturedApiAuth {
  apiOrigin: string;
  authorization: string;
}

async function resolveAvailableTahunPenilaian(
  page: Page,
  nomorKkprl: string,
  preferredTahun: string,
  apiAuth: CapturedApiAuth
): Promise<string> {
  const startYear = Number.parseInt(preferredTahun, 10) || new Date().getFullYear();

  if (!apiAuth.apiOrigin) {
    console.log(
      `  - [warn] API origin belum tertangkap, pakai Tahun Penilaian default: ${startYear}`
    );
    return String(startYear);
  }

  try {
    const cleanKkprl = nomorKkprl.trim();
    const url = `${apiAuth.apiOrigin}/api/rencana_aksi?filter=no_kkprl,=,${encodeURIComponent(
      cleanKkprl
    )}&limit=0`;
    const res = await page.request.get(url, {
      headers: apiAuth.authorization ? { Authorization: apiAuth.authorization } : {},
    });

    if (!res.ok()) {
      console.log(
        `  - [warn] Gagal cek rencana_aksi existing (HTTP ${res.status()}), pakai tahun: ${startYear}`
      );
      return String(startYear);
    }

    const json = (await res.json()) as {
      data?: Array<{ tahun_penilaian?: number | string | null }>;
    };
    const usedYears = new Set<number>();
    for (const row of json.data || []) {
      const y = Number.parseInt(String(row.tahun_penilaian ?? ''), 10);
      if (!Number.isNaN(y)) usedYears.add(y);
    }

    const sortedUsed = Array.from(usedYears).sort((a, b) => a - b);
    if (sortedUsed.length > 0) {
      console.log(
        `  - Tahun penilaian existing untuk KKPRL ${cleanKkprl}: [${sortedUsed.join(', ')}]`
      );
    }

    let candidate = startYear;
    while (usedYears.has(candidate)) {
      candidate += 1;
    }

    if (candidate !== startYear) {
      console.log(
        `  - Tahun ${startYear} sudah dipakai -> otomatis pilih tahun kosong: ${candidate}`
      );
    }

    return String(candidate);
  } catch (err) {
    console.log(
      `  - [warn] Gagal cek tahun existing (${(err as Error).message}), pakai tahun: ${startYear}`
    );
    return String(startYear);
  }
}

async function fillRencanaAksiUpt(
  page: Page,
  config: UptRencanaConfig,
  apiAuth: CapturedApiAuth
): Promise<void> {
  const d = UPT_DATA.rencanaAksi;

  console.log('[Tahap 1 - Verifikator UPT] Mengisi Form Tambah Rencana Aksi UPT...');
  const noKkprlInput = page.locator('#no_kkprl');
  await noKkprlInput.waitFor({ state: 'visible', timeout: 20000 });

  await noKkprlInput.fill(config.nomorKkprl);
  console.log(`  - Nomor KKPRL: ${config.nomorKkprl}`);

  if (config.searchExistingKkprl) {
    const searchBtn = page.locator('button[aria-label="Cari Nomor KKPRL"]').first();
    await page.waitForTimeout(300);
    if (await searchBtn.isEnabled().catch(() => false)) {
      console.log('  - Mengklik tombol Cari Nomor KKPRL untuk autofill data existing...');
      await searchBtn.click();
      await page.waitForTimeout(1200);
      await page.waitForLoadState('networkidle').catch(() => {});
      await dismissSwalOkIfVisible(page, 1500);
      await page.waitForTimeout(400);
    }
  }

  // Identitas KKPRL (hanya isi jika masih kosong setelah search autofill)
  const bentukSelect = page.locator('.v-select').filter({ has: page.locator('#bentuk_kkprl') }).first();
  if (!(await bentukSelect.locator('input.vs__search').isDisabled().catch(() => false))) {
    const bentuk = await selectVueLocatorIfEmpty(page, bentukSelect, d.bentukKkprl);
    console.log(`  - Bentuk KKPRL: ${bentuk}`);
  }

  const jenisSelect = page.locator('.v-select').filter({ has: page.locator('#jenis_kegiatan') }).first();
  if (!(await jenisSelect.locator('input.vs__search').isDisabled().catch(() => false))) {
    const jenis = await selectVueLocatorIfEmpty(page, jenisSelect, d.jenisKegiatan);
    console.log(`  - Jenis Kegiatan: ${jenis}`);
  }

  await fillIfEmpty(page, '#nama_pemegang', d.namaPemegang, 'Nama Pemegang');

  const npwpInput = page.locator('#npwp');
  if (!(await npwpInput.isDisabled().catch(() => false))) {
    const currentNpwp = (await npwpInput.inputValue()).trim();
    if (!currentNpwp) {
      await fillMaskedInput(page, '#npwp', d.npwp);
      console.log(`  - NPWP: ${d.npwp}`);
    } else {
      console.log(`  - NPWP (prefilled): ${currentNpwp}`);
    }
  }

  const nibInput = page.locator('#nib');
  if (await nibInput.isVisible().catch(() => false)) {
    await fillIfEmpty(page, '#nib', d.nib, 'NIB');
  }

  const provSelect = findFieldByLabel(page, /^Provinsi/i, '.v-select');
  if (!(await provSelect.locator('input.vs__search').isDisabled().catch(() => false))) {
    const prov = await selectVueLocatorIfEmpty(page, provSelect, d.provinsi);
    console.log(`  - Provinsi: ${prov}`);
  }

  await fillIfEmpty(page, '#tanggal_terbit', d.tanggalTerbit, 'Tanggal Terbit');

  // Bagian Rencana Aksi
  const jenisRencanaSelect = findFieldByLabel(page, /^Jenis Rencana Aksi/i, '.v-select');
  const jenisRencana = await selectVueLocatorIfEmpty(page, jenisRencanaSelect, d.jenisRencanaAksi);
  console.log(`  - Jenis Rencana Aksi: ${jenisRencana}`);

  const metodeSelect = findFieldByLabel(page, /^Metode Penilaian Pelaksanaan/i, '.v-select');
  const metode = await selectVueLocatorIfEmpty(page, metodeSelect, d.metodePenilaian);
  console.log(`  - Metode Penilaian Pelaksanaan: ${metode}`);

  await fillIfEmpty(page, '#tanggal_mulai_penilaian', d.tanggalMulai, 'Tanggal Mulai Penilaian');
  await fillIfEmpty(
    page,
    '#tanggal_selesai_penilaian',
    d.tanggalSelesai,
    'Tanggal Selesai Penilaian'
  );
  const tahunPenilaian = await resolveAvailableTahunPenilaian(
    page,
    config.nomorKkprl,
    config.tahunPenilaian,
    apiAuth
  );
  await fillIfEmpty(page, '#tahun_penilaian', tahunPenilaian, 'Tahun Penilaian');
  await fillIfEmpty(page, '#lokasi_penilaian', d.lokasiPenilaian, 'Lokasi Penilaian');

  const timSelect = findFieldByLabel(page, /^Tim Penilai/i, '.v-select');
  const tim = await selectVueLocatorIfEmpty(
    page,
    timSelect,
    config.timPenilai || undefined
  );
  console.log(`  - Tim Penilai: ${tim}`);

  await fillCKEditor(page, d.keterangan);
  console.log('  - Keterangan (CKEditor): terisi');

  if (config.autoSubmit) {
    console.log('[Tahap 1] autoSubmit=true -> Mengklik tombol Simpan...');
    const simpanBtn = page.locator('button.btn-success >> visible=true', { hasText: /Simpan/i }).first();
    await simpanBtn.click();
    await confirmYaSimpanModal(page, 4000);
    await dismissSwalOkIfVisible(page, 4000);
  } else {
    console.log('');
    console.log('==============================================================');
    console.log('SELESAI! Form Tambah Rencana Aksi UPT sudah terisi.');
    console.log('Silakan review dulu di browser, lalu klik "Simpan" manual.');
    console.log('Catat ID Rencana Aksi yang terbentuk untuk lanjut ke Tahap 2:');
    console.log('  node scripts/fill-upt-verifikasi.ts --id=<ID_RENCANA_AKSI>');
    console.log('==============================================================');
  }
}

async function main() {
  const config = parseConfigFromCli();
  const targetUrl = config.customUrl || buildRencanaAksiUptUrl();

  console.log('Konfigurasi Helper Verifikator UPT (Rencana Aksi):', config);

  const { context, page } = await launchPersistentBrowser(PROFILE_DIR_VERIF_UPT);
  const rl = createPrompt();
  const apiAuth: CapturedApiAuth = { apiOrigin: '', authorization: '' };

  page.on('request', (req) => {
    const reqUrl = req.url();
    if (reqUrl.includes('/api/')) {
      if (!apiAuth.apiOrigin) {
        try {
          apiAuth.apiOrigin = new URL(reqUrl).origin;
        } catch {
          // ignore
        }
      }
      if (!apiAuth.authorization) {
        const auth = req.headers()['authorization'];
        if (auth) apiAuth.authorization = auth;
      }
    }
  });

  try {
    await ensureLoggedInAndOnUrl(page, targetUrl, '/rencana-aksi/upt/form');
    await fillRencanaAksiUpt(page, config, apiAuth);

    await rl
      .question('\nTekan Enter di terminal ini kalau sudah selesai & mau tutup browser... ')
      .catch(() => '');
  } catch (err) {
    console.error('\n[error] Terjadi kendala saat mengisi Rencana Aksi UPT:', err);
    await rl
      .question('\nBrowser dibiarkan terbuka untuk dicek. Tekan Enter untuk menutup... ')
      .catch(() => '');
    process.exitCode = 1;
  } finally {
    rl.close();
    await context.close();
  }
}

main();
