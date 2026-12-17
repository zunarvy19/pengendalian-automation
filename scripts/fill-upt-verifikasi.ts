import type { Page } from '@playwright/test';
import {
  DEFAULT_UPT_VERIFIKASI_CONFIG,
  UPT_DATA,
  UPT_FILES,
} from '../fixtures/upt-data.ts';
import type { UptVerifikasiConfig } from '../fixtures/upt-data.ts';
import {
  PROFILE_DIR_VERIF_PUSAT,
  buildRencanaAksiUptUrl,
  createPrompt,
  ensureLoggedInAndOnUrl,
  getCliArg,
  launchPersistentBrowser,
} from './lib/browser.ts';
import {
  clickNextTabByButton,
  confirmYaSimpanModal,
  dismissSwalOkIfVisible,
  fillIfEmpty,
  selectVueLocatorIfEmpty,
  waitForVueSelectLocatorEnabled,
} from './lib/widgets.ts';

function parseConfigFromCli(): UptVerifikasiConfig {
  const idRencanaAksi = getCliArg('id', DEFAULT_UPT_VERIFIKASI_CONFIG.idRencanaAksi)!;
  const reklArg = getCliArg('reklamasi');
  const uploadReklamasi =
    reklArg !== undefined
      ? reklArg.toLowerCase() === 'true'
      : DEFAULT_UPT_VERIFIKASI_CONFIG.uploadReklamasi;
  const submitArg = getCliArg('submit');
  const autoSubmit =
    submitArg !== undefined
      ? submitArg.toLowerCase() === 'true'
      : DEFAULT_UPT_VERIFIKASI_CONFIG.autoSubmit;
  const customUrl = getCliArg('url');

  return {
    idRencanaAksi,
    uploadReklamasi,
    autoSubmit,
    customUrl,
  };
}

async function moveFromTab1ToTab2(page: Page): Promise<void> {
  console.log('[Tab 1] Rencana Aksi (read-only) -> pindah ke Tab 2 Dokumen Persiapan...');

  // Jika tombol Tab Selanjutnya terlihat di Tab 1, klik langsung
  const nextBtn = page
    .locator('button.btn-primary >> visible=true', { hasText: /^Tab Selanjutnya$/ })
    .last();

  if (await nextBtn.isVisible().catch(() => false)) {
    await nextBtn.scrollIntoViewIfNeeded();
    await nextBtn.click();
    await page.waitForTimeout(800);
  } else {
    // Fallback klik header tab Dokumen Persiapan
    const tabHeader = page
      .locator('div, li, a, button')
      .filter({ hasText: /^\s*Dokumen Persiapan\s*\*?\s*$/i })
      .locator('visible=true')
      .last();
    await tabHeader.click();
    await page.waitForTimeout(800);
  }

  await page
    .getByText('Undangan Persiapan', { exact: false })
    .first()
    .waitFor({ state: 'visible', timeout: 15000 });
}

async function fillTab2DokumenPersiapan(
  page: Page,
  config: UptVerifikasiConfig
): Promise<void> {
  console.log('[Tab 2] Mengisi Dokumen Persiapan (Upload PDF + klik Unggah)...');

  const fileInputs = page.locator('input[type="file"]:not(.ck-hidden) >> visible=true');
  const count = await fileInputs.count();

  if (count === 0) {
    console.log('  - Tidak ada input file editable (kemungkinan dokumen sudah diunggah / read-only).');
  } else {
    console.log(`  - Ditemukan ${count} slot dokumen persiapan.`);
    for (let i = 0; i < count; i++) {
      const fileInput = fileInputs.nth(i);
      if (await fileInput.isDisabled().catch(() => false)) {
        continue;
      }

      // Cari label/teks blok dokumen ini untuk cek apakah opsional (Persyaratan Reklamasi)
      const block = fileInput
        .locator(
          'xpath=ancestor::div[.//button[contains(normalize-space(.), "Unggah")]][1]'
        )
        .first();
      const blockText = ((await block.innerText().catch(() => '')) || '')
        .replace(/\s+/g, ' ')
        .trim();
      const shortLabel = blockText.split('Format file')[0]?.trim() || `Dokumen #${i + 1}`;

      if (/opsional/i.test(blockText) && !config.uploadReklamasi) {
        console.log(`  - [skip opsional] ${shortLabel}`);
        continue;
      }

      await fileInput.setInputFiles(UPT_FILES.pdf);
      await page.waitForTimeout(250);

      const unggahBtn = block
        .locator('button >> visible=true', { hasText: /Unggah/i })
        .first();

      if (await unggahBtn.isVisible().catch(() => false)) {
        // Tunggu tombol Unggah aktif setelah file dipilih
        const enabled = await page
          .waitForFunction(
            (el) => Boolean(el && !(el as HTMLButtonElement).disabled),
            await unggahBtn.elementHandle(),
            { timeout: 3000 }
          )
          .then(() => true)
          .catch(() => false);

        if (enabled) {
          await unggahBtn.click();
          await page.waitForTimeout(400);
          await dismissSwalOkIfVisible(page, 2500);
          await page.waitForLoadState('networkidle').catch(() => {});
          await page.waitForTimeout(250);
          console.log(`  - [uploaded] ${shortLabel}`);
        } else {
          console.log(`  - [set file] ${shortLabel} (tombol Unggah disabled)`);
        }
      } else {
        console.log(`  - [set file] ${shortLabel}`);
      }
    }
  }

  console.log('[Tab 2] Selesai -> pindah ke Tab 3 KAK & Desk Study');
  const nextBtn = page
    .locator('button.btn-primary >> visible=true', { hasText: /^Tab Selanjutnya$/ })
    .last();

  if (await nextBtn.isEnabled().catch(() => false)) {
    await clickNextTabByButton(page, nextBtn, '#nomor_kak');
  } else {
    // Fallback klik header tab KAK & Desk Study jika tombol next masih disabled (misal read-only)
    const tabHeader = page
      .locator('div, li, a, button')
      .filter({ hasText: /^\s*KAK & Desk Study\s*\*?\s*$/i })
      .locator('visible=true')
      .last();
    await tabHeader.click();
    await page.locator('#nomor_kak').waitFor({ state: 'visible', timeout: 15000 });
  }
}

async function fillKoordinatTable(
  page: Page,
  tableIndex: number,
  points: Array<{ bujur: string; lintang: string }>,
  label: string
): Promise<void> {
  const tables = page.locator('table.b-table >> visible=true');
  const tambahBtns = page.locator('button >> visible=true', { hasText: /Tambah Titik/i });

  const tableCount = await tables.count();
  if (tableIndex >= tableCount) {
    console.log(`  - [warn] Tabel ${label} (index ${tableIndex}) tidak ditemukan`);
    return;
  }

  const table = tables.nth(tableIndex);
  const bujurInputs = table.locator('input[aria-label^="Bujur titik"]');
  const lintangInputs = table.locator('input[aria-label^="Lintang titik"]');

  let currentRows = await bujurInputs.count();
  if (currentRows >= points.length) {
    const firstVal = (await bujurInputs.first().inputValue().catch(() => '')).trim();
    if (firstVal.length > 0) {
      console.log(`  - ${label}: sudah terisi (${currentRows} titik), skip`);
      return;
    }
  }

  const tambahBtn = tambahBtns.nth(tableIndex);
  if (await tambahBtn.isDisabled().catch(() => true)) {
    console.log(`  - ${label}: tombol Tambah Titik disabled, skip`);
    return;
  }

  while (currentRows < points.length) {
    await tambahBtn.scrollIntoViewIfNeeded();
    await tambahBtn.click();
    await page.waitForTimeout(250);
    currentRows = await bujurInputs.count();
  }

  for (let i = 0; i < points.length; i++) {
    await bujurInputs.nth(i).fill(points[i].bujur);
    await lintangInputs.nth(i).fill(points[i].lintang);
  }
  console.log(`  - ${label}: ${points.length} titik koordinat terisi`);
}

async function selectIfEnabled(
  page: Page,
  selector: string,
  value: string
): Promise<void> {
  const el = page.locator(selector);
  if (await el.isDisabled().catch(() => true)) return;
  await el.selectOption(value);
}

async function fillTab3KakDeskStudy(
  page: Page,
  config: UptVerifikasiConfig
): Promise<void> {
  console.log('[Tab 3] Mengisi KAK & Desk Study...');
  const d = UPT_DATA.verifikasiTab3;

  await page.locator('#nomor_kak').waitFor({ state: 'visible', timeout: 15000 });

  // Kerangka Acuan Kerja (KAK)
  await fillIfEmpty(page, '#nomor_kak', d.buildNomorKak(config.idRencanaAksi), 'Nomor KAK');

  // Data KKPRL
  await fillIfEmpty(page, '#luas_ha', d.luasHa, 'Luas (ha)');
  await fillIfEmpty(page, '#panjang_km', d.panjangKm, 'Panjang (km)');
  await fillIfEmpty(
    page,
    '#jenis_kegiatan_desk_study',
    d.jenisKegiatanDeskStudy,
    'Jenis Kegiatan'
  );
  await fillKoordinatTable(page, 0, d.koordinatKkprl, 'Titik Koordinat Data KKPRL');

  // Data Hasil Desk Study
  await fillIfEmpty(
    page,
    '#aturan_pemanfaatan_ruang',
    d.aturanPemanfaatanRuang,
    'Aturan Pemanfaatan Ruang'
  );
  await fillIfEmpty(page, '#nama_perairan', d.namaPerairan, 'Nama Perairan');

  // Cascading Wilayah (3 visible .v-select di Tab 3: Provinsi -> Kab/Kota -> Kecamatan)
  const vSelects = page.locator('.v-select >> visible=true');
  const vsCount = await vSelects.count();
  if (vsCount >= 3) {
    const provSelect = vSelects.nth(0);
    const kabSelect = vSelects.nth(1);
    const kecSelect = vSelects.nth(2);

    if (!(await provSelect.locator('input.vs__search').isDisabled().catch(() => true))) {
      const prov = await selectVueLocatorIfEmpty(page, provSelect, d.provinsi);
      console.log(`  - Provinsi Desk Study: ${prov}`);

      await waitForVueSelectLocatorEnabled(page, kabSelect);
      const kab = await selectVueLocatorIfEmpty(page, kabSelect, d.kabupaten);
      console.log(`  - Kabupaten/Kota Desk Study: ${kab}`);

      await waitForVueSelectLocatorEnabled(page, kecSelect);
      const kec = await selectVueLocatorIfEmpty(page, kecSelect, d.kecamatan);
      console.log(`  - Kecamatan Desk Study: ${kec}`);
    }
  }

  await fillIfEmpty(page, '#kelurahan_desk_study', d.kelurahan, 'Kelurahan');
  await fillKoordinatTable(page, 1, d.koordinatDeskStudy, 'Titik Koordinat Hasil Desk Study');

  // Upload dokumen/peta hasil penilaian lokasi (jika input file visible & editable)
  const tab3FileInput = page.locator('input[type="file"]:not(.ck-hidden) >> visible=true').first();
  if (
    (await tab3FileInput.isVisible().catch(() => false)) &&
    !(await tab3FileInput.isDisabled().catch(() => true))
  ) {
    await tab3FileInput.setInputFiles(UPT_FILES.pdf);
    await page.waitForTimeout(350);
    const nearbyUnggah = tab3FileInput
      .locator(
        'xpath=ancestor::div[.//button[contains(normalize-space(.), "Unggah")]][1]//button[contains(normalize-space(.), "Unggah")]'
      )
      .first();
    if (
      (await nearbyUnggah.isVisible().catch(() => false)) &&
      (await nearbyUnggah.isEnabled().catch(() => false))
    ) {
      await nearbyUnggah.click();
      await dismissSwalOkIfVisible(page, 2500);
    }
    console.log('  - Upload Dokumen Hasil Penilaian Lokasi: OK');
  }

  // Rencana Kerja dan Jadwal Tentatif — Observasi
  await fillIfEmpty(page, '#tanggal_observasi', d.observasi.tanggal, 'Tanggal Observasi');
  await fillIfEmpty(page, '#waktu_observasi', d.observasi.waktu, 'Waktu Observasi');
  await selectIfEnabled(page, '#zona_waktu_observasi', d.observasi.zonaWaktu);
  await fillIfEmpty(page, '#lokasi_observasi', d.observasi.lokasi, 'Lokasi Observasi');
  await fillIfEmpty(page, '#peserta_observasi', d.observasi.peserta, 'Peserta Observasi');
  await fillIfEmpty(
    page,
    '#waktu_agenda_tentatif_observasi',
    d.observasi.agendaWaktu,
    'Waktu Agenda Observasi'
  );
  await selectIfEnabled(page, '#zona_waktu_agenda_tentatif_observasi', d.observasi.agendaZona);
  await fillIfEmpty(page, '#agenda_tentatif_observasi', d.observasi.agenda, 'Agenda Observasi');
  await fillIfEmpty(
    page,
    '#keterangan_agenda_tentatif_observasi',
    d.observasi.keterangan,
    'Keterangan Observasi'
  );

  // Rencana Kerja dan Jadwal Tentatif — Wawancara
  await fillIfEmpty(page, '#tanggal_wawancara', d.wawancara.tanggal, 'Tanggal Wawancara');
  await fillIfEmpty(page, '#waktu_wawancara', d.wawancara.waktu, 'Waktu Wawancara');
  await selectIfEnabled(page, '#zona_waktu_wawancara', d.wawancara.zonaWaktu);
  await fillIfEmpty(page, '#lokasi_wawancara', d.wawancara.lokasi, 'Lokasi Wawancara');
  await fillIfEmpty(page, '#peserta_wawancara', d.wawancara.peserta, 'Peserta Wawancara');
  await fillIfEmpty(page, '#pewawancara', d.wawancara.pewawancara, 'Pewawancara');
  await fillIfEmpty(
    page,
    '#waktu_agenda_tentatif_wawancara',
    d.wawancara.agendaWaktu,
    'Waktu Agenda Wawancara'
  );
  await selectIfEnabled(page, '#zona_waktu_agenda_tentatif_wawancara', d.wawancara.agendaZona);
  await fillIfEmpty(page, '#agenda_tentatif_wawancara', d.wawancara.agenda, 'Agenda Wawancara');
  await fillIfEmpty(
    page,
    '#keterangan_agenda_tentatif_wawancara',
    d.wawancara.keterangan,
    'Keterangan Wawancara'
  );

  // Rencana Kerja dan Jadwal Tentatif — Pengedaran Kuisioner
  await fillIfEmpty(
    page,
    '#tanggal_pengedaran_kuisioner',
    d.pengedaranKuisioner.tanggal,
    'Tanggal Pengedaran Kuisioner'
  );
  await fillIfEmpty(
    page,
    '#waktu_pengedaran_kuisioner',
    d.pengedaranKuisioner.waktu,
    'Waktu Pengedaran Kuisioner'
  );
  await selectIfEnabled(
    page,
    '#zona_waktu_pengedaran_kuisioner',
    d.pengedaranKuisioner.zonaWaktu
  );
  await fillIfEmpty(
    page,
    '#lokasi_pengedaran_kuisioner',
    d.pengedaranKuisioner.lokasi,
    'Lokasi Pengedaran Kuisioner'
  );
  await fillIfEmpty(
    page,
    '#calon_responden',
    d.pengedaranKuisioner.calonResponden,
    'Calon Responden'
  );
  await fillIfEmpty(
    page,
    '#waktu_agenda_tentatif_pengedaran_kuisioner',
    d.pengedaranKuisioner.agendaWaktu,
    'Waktu Agenda Kuisioner'
  );
  await selectIfEnabled(
    page,
    '#zona_waktu_agenda_tentatif_pengedaran_kuisioner',
    d.pengedaranKuisioner.agendaZona
  );
  await fillIfEmpty(
    page,
    '#agenda_tentatif_pengedaran_kuisioner',
    d.pengedaranKuisioner.agenda,
    'Agenda Kuisioner'
  );
  await fillIfEmpty(
    page,
    '#keterangan_agenda_tentatif_pengedaran_kuisioner',
    d.pengedaranKuisioner.keterangan,
    'Keterangan Kuisioner'
  );

  // Catatan Tambahan
  await fillIfEmpty(page, '#catatan_tambahan', d.catatanTambahan, 'Catatan Tambahan');

  if (config.autoSubmit) {
    console.log('[Tab 3] autoSubmit=true -> Mengklik tombol Simpan...');
    const simpanBtn = page
      .locator('button.btn-success >> visible=true', { hasText: /Simpan/i })
      .first();
    await simpanBtn.click();
    await confirmYaSimpanModal(page, 4000);
    await dismissSwalOkIfVisible(page, 4000);
  } else {
    console.log('');
    console.log('==============================================================');
    console.log('SELESAI! Dokumen Persiapan & KAK/Desk Study sudah terisi.');
    console.log('Silakan review dulu di browser, lalu klik "Simpan" manual.');
    console.log('Lanjut ke Tahap 3 (Pemrakarsa):');
    console.log(`  node scripts/fill-form.ts --id=${config.idRencanaAksi}`);
    console.log('==============================================================');
  }
}

async function main() {
  const config = parseConfigFromCli();
  const targetUrl = config.customUrl || buildRencanaAksiUptUrl(config.idRencanaAksi);

  console.log('Konfigurasi Helper Verifikator Pusat (Kelengkapan Rencana Aksi UPT):', config);

  const { context, page } = await launchPersistentBrowser(PROFILE_DIR_VERIF_PUSAT);
  const rl = createPrompt();

  try {
    await ensureLoggedInAndOnUrl(page, targetUrl, '/rencana-aksi/upt/form');

    await moveFromTab1ToTab2(page);
    await fillTab2DokumenPersiapan(page, config);
    await fillTab3KakDeskStudy(page, config);

    await rl
      .question('\nTekan Enter di terminal ini kalau sudah selesai & mau tutup browser... ')
      .catch(() => '');
  } catch (err) {
    console.error('\n[error] Terjadi kendala saat mengisi Verifikasi Rencana Aksi UPT:', err);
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
