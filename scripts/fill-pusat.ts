import type { Page } from '@playwright/test';
import {
  DEFAULT_PUSAT_CONFIG,
  PUSAT_DATA,
  PUSAT_FILES,
} from '../fixtures/pusat-data.ts';
import type {
  HasilPenilaianFinal,
  PusatHelperConfig,
} from '../fixtures/pusat-data.ts';
import {
  PROFILE_DIR_PUSAT,
  buildPusatFormUrl,
  createPrompt,
  ensureLoggedInAndOnUrl,
  getCliArg,
  launchPersistentBrowser,
} from './lib/browser.ts';
import {
  clickNextTabByButton,
  clickSimpanDraft,
  confirmYaSimpanModal,
  fillCKEditor,
  fillIfEmpty,
  fillMaskedInput,
  selectVueOption,
  uploadFile,
  uploadViaButtonTrigger,
  waitForVueSelectEnabled,
} from './lib/widgets.ts';

function parseConfigFromCli(): PusatHelperConfig {
  const idRencanaAksi = getCliArg('id', DEFAULT_PUSAT_CONFIG.idRencanaAksi)!;
  const idPelaksanaanPenilaian = getCliArg(
    'penilaian',
    DEFAULT_PUSAT_CONFIG.idPelaksanaanPenilaian
  );
  const customUrl = getCliArg('url');

  const kewajibanArg = (getCliArg('kewajiban') || '').toLowerCase();
  const statusKewajiban: PusatHelperConfig['statusKewajiban'] =
    kewajibanArg === 'tidak' || kewajibanArg === 'tidak-sesuai'
      ? 'Tidak Sesuai'
      : kewajibanArg === 'sesuai'
        ? 'Sesuai'
        : kewajibanArg === 'selang-seling' || kewajibanArg === 'mix'
          ? 'Selang-seling'
          : DEFAULT_PUSAT_CONFIG.statusKewajiban;

  const hasilArg = (getCliArg('hasil') || '').toLowerCase();
  let hasilPenilaian: HasilPenilaianFinal = DEFAULT_PUSAT_CONFIG.hasilPenilaian;
  if (hasilArg === 'patuh') hasilPenilaian = 'Patuh';
  else if (hasilArg === 'catatan' || hasilArg === 'patuh-catatan') {
    hasilPenilaian = 'Patuh dengan Catatan';
  } else if (hasilArg === 'tidak' || hasilArg === 'tidak-patuh') {
    hasilPenilaian = 'Tidak Patuh';
  }

  const indikasiArg = (getCliArg('indikasi') || '').toLowerCase();
  const indikasiPelanggaran: 'true' | 'false' =
    indikasiArg === 'ya' || indikasiArg === 'true'
      ? 'true'
      : indikasiArg === 'tidak' || indikasiArg === 'false'
        ? 'false'
        : DEFAULT_PUSAT_CONFIG.indikasiPelanggaran;

  const submitArg = getCliArg('submit');
  const autoSubmit =
    submitArg !== undefined
      ? submitArg.toLowerCase() === 'true'
      : DEFAULT_PUSAT_CONFIG.autoSubmit;

  return {
    ...DEFAULT_PUSAT_CONFIG,
    idRencanaAksi,
    idPelaksanaanPenilaian,
    customUrl,
    statusKewajiban,
    hasilPenilaian,
    indikasiPelanggaran,
    autoSubmit,
  };
}

async function selectVueIfEmpty(
  page: Page,
  containerId: string,
  targetText?: string
): Promise<string> {
  const container = page.locator(`#${containerId}`);
  const selected = container.locator('.vs__selected').first();
  if (await selected.isVisible().catch(() => false)) {
    const existing = (await selected.innerText()).trim();
    if (existing.length > 0) {
      return `${existing} (prefilled)`;
    }
  }
  return selectVueOption(page, containerId, targetText);
}

async function fillTab1Identitas(page: Page): Promise<void> {
  console.log('[Tab 1] Mengisi Identitas (mempertahankan data pre-filled)...');
  const d = PUSAT_DATA.tab1;

  await page.locator('#nomor-kkprl').waitFor({ state: 'visible', timeout: 20000 });

  await fillIfEmpty(page, '#nomor-kkprl', d.nomorKkprl, 'Nomor KKPRL');

  const jenis = await selectVueIfEmpty(page, 'jenis-kegiatan', d.jenisKegiatan);
  console.log(`  - Jenis Kegiatan: ${jenis}`);

  const currentNpwp = (await page.locator('#npwp').inputValue()).trim();
  if (!currentNpwp) {
    await fillMaskedInput(page, '#npwp', d.npwp);
    console.log(`  - NPWP: ${d.npwp}`);
  } else {
    console.log(`  - NPWP (prefilled): ${currentNpwp}`);
  }

  await fillIfEmpty(page, '#subjek-hukum', d.subjekHukum, 'Subjek Hukum');
  await fillIfEmpty(page, '#nib', d.nib, 'NIB');

  const prov = await selectVueIfEmpty(page, 'provinsi', d.provinsi);
  console.log(`  - Provinsi: ${prov}`);

  await fillIfEmpty(page, '#tanggal-terbit', d.tanggalTerbit, 'Tanggal Terbit');
  await fillIfEmpty(page, '#nama-kegiatan', d.namaKegiatan, 'Nama Kegiatan');
  await fillIfEmpty(page, '#nama-detail-kegiatan', d.namaDetailKegiatan, 'Nama Detail Kegiatan');
  await fillIfEmpty(page, '#luas', d.luas, 'Luas');
  await fillIfEmpty(page, '#panjang', d.panjang, 'Panjang');
  await fillIfEmpty(page, '#nama-perairan', d.namaPerairan, 'Nama Perairan');
  await fillIfEmpty(page, '#nama-kawasan-rtr', d.namaKawasanRtr, 'Nama Kawasan RTR');
  await fillIfEmpty(page, '#dasar-hukum-rtr', d.dasarHukumRtr, 'Dasar Hukum RTR');
  await fillIfEmpty(page, '#keterangan-realisasi', d.keteranganRealisasi, 'Keterangan Realisasi');

  // Upload Bukti Dukung PDF
  await uploadFile(page, '#bukti-dukung', PUSAT_FILES.pdf);
  console.log('  - Upload Bukti Dukung (PDF): OK');

  // Import Titik Koordinat jika belum ada titik
  // Wajib klik Simpan pada Tab Identitas terlebih dahulu sebelum bisa Import Titik
  const hapusSemuaBtn = page.getByRole('button', { name: /Hapus Semua Titik/i }).first();
  const isTitikEmpty = await hapusSemuaBtn.isDisabled().catch(() => true);
  if (isTitikEmpty) {
    console.log('  - Menyimpan draf Tab Identitas terlebih dahulu sebelum Import Titik...');
    await clickSimpanDraft(page);

    const importBtn = page.getByRole('button', { name: /Import Titik/i }).first();
    await importBtn.waitFor({ state: 'visible', timeout: 15000 });
    await page
      .waitForFunction(
        () => {
          const btns = Array.from(document.querySelectorAll('button'));
          const target = btns.find((b) => /Import Titik/i.test(b.textContent || ''));
          return Boolean(target && !target.disabled);
        },
        undefined,
        { timeout: 15000 }
      )
      .catch(() => {});

    await uploadViaButtonTrigger(page, importBtn, PUSAT_FILES.xlsx, { expectSwal: true });
    console.log('  - Import Titik Koordinat (XLSX): OK');
  } else {
    console.log('  - Titik Koordinat: sudah terisi, skip import');
  }

  console.log('[Tab 1] Selesai -> pindah ke Tab 2');
  const nextBtn = page
    .locator('button.btn-primary >> visible=true')
    .filter({ hasText: /^(Tab )?Selanjutnya$/ })
    .last();
  await clickNextTabByButton(page, nextBtn, 'select[id^="kategori-izin-"] >> visible=true');
}

async function fillTab2KemajuanPerizinan(page: Page): Promise<void> {
  console.log('[Tab 2] Mengisi Kemajuan Perizinan (minimal 2 Perizinan)...');
  const d = PUSAT_DATA.tab2;

  const kategoriSelects = page.locator('select[id^="kategori-izin-"] >> visible=true');
  const namaInputs = page.locator('input[id^="nama-izin-"] >> visible=true');
  const nomorInputs = page.locator('input[id^="nomor-izin-"] >> visible=true');
  const tanggalInputs = page.locator('input[id^="tanggal-terbit-izin-"] >> visible=true');
  const masaInputs = page.locator('input[id^="masa-berlaku-izin-"] >> visible=true');

  // Pastikan minimal ada 2 card Perizinan (pakai count, bukan hardcode id -2 karena ID bisa lompat)
  let currentCount = await kategoriSelects.count();
  while (currentCount < d.perizinan.length) {
    const addBtn = page.getByRole('button', { name: /Tambah Perizinan/i }).first();
    await addBtn.click();
    await page.waitForTimeout(300);
    currentCount = await kategoriSelects.count();
  }

  // Isi semua card Perizinan yang ada agar tidak ada field wajib yang kosong
  for (let idx = 0; idx < currentCount; idx++) {
    const item = d.perizinan[idx % d.perizinan.length];
    const suffix = idx >= d.perizinan.length ? `-${idx + 1}` : '';

    await kategoriSelects.nth(idx).selectOption(item.kategori);
    await namaInputs.nth(idx).fill(`${item.namaIzin}${suffix}`);
    await nomorInputs.nth(idx).fill(`${item.nomorIzin}${suffix}`);
    await tanggalInputs.nth(idx).fill(item.tanggalTerbit);
    await masaInputs.nth(idx).fill(item.masaBerlaku);
    console.log(`  - Perizinan ${idx + 1}/${currentCount}: ${item.kategori} (${item.nomorIzin}${suffix})`);
  }

  await page.locator('#jenis-area').selectOption(d.jenisArea);
  console.log(`  - Jenis Area: ${d.jenisArea}`);

  // Import Koordinat Perizinan Berusaha jika belum ada titik
  const hapusSemuaBtn = page
    .locator('button >> visible=true', { hasText: /Hapus Semua Titik/i })
    .first();
  const isKoordinatEmpty = await hapusSemuaBtn.isDisabled().catch(() => true);
  if (isKoordinatEmpty) {
    const importBtn = page
      .locator('button >> visible=true', { hasText: /Import Koordinat/i })
      .first();
    await uploadViaButtonTrigger(page, importBtn, PUSAT_FILES.xlsxPerizinan, { expectSwal: true });
    console.log('  - Import Koordinat Perizinan Berusaha (XLSX): OK');
  } else {
    console.log('  - Koordinat Perizinan Berusaha: sudah terisi, skip import');
  }

  console.log('[Tab 2] Selesai -> pindah ke Tab 3');
  const nextBtn = page
    .locator('button.btn-primary >> visible=true', { hasText: /^Tab Selanjutnya$/ })
    .last();
  await clickNextTabByButton(page, nextBtn, 'button[aria-controls^="kewajiban-pusat-"]');
}

async function fillTab3Kewajiban(
  page: Page,
  config: PusatHelperConfig
): Promise<void> {
  console.log(`[Tab 3] Mengisi 18 Accordion Kewajiban (${config.statusKewajiban})...`);

  const toggles = page.locator('button[aria-controls^="kewajiban-pusat-"] >> visible=true');
  const count = await toggles.count();
  console.log(`  - Ditemukan ${count} item kewajiban`);

  for (let i = 0; i < count; i++) {
    const toggle = toggles.nth(i);
    const panelId = await toggle.getAttribute('aria-controls');
    if (!panelId) continue;

    const expanded = await toggle.getAttribute('aria-expanded');
    if (expanded !== 'true') {
      await toggle.scrollIntoViewIfNeeded();
      await toggle.click();
    }

    const panel = page.locator(`#${panelId}`);
    await panel.waitFor({ state: 'visible', timeout: 10000 });

    // Tentukan status per nomor (Selang-seling: ganjil = Sesuai, genap = Tidak Sesuai)
    const itemStatus: 'Sesuai' | 'Tidak Sesuai' =
      config.statusKewajiban === 'Selang-seling'
        ? i % 2 === 0
          ? 'Sesuai'
          : 'Tidak Sesuai'
        : config.statusKewajiban;

    // Pilih radio "Sesuai" / "Tidak Sesuai" via label Bootstrap-Vue
    const exactStatusRegex = new RegExp(`^${itemStatus}$`, 'i');
    const radioLabel = panel.locator('label', { hasText: exactStatusRegex }).first();
    if (await radioLabel.isVisible().catch(() => false)) {
      await radioLabel.click();
    } else {
      await panel
        .locator(`input[type="radio"][value="${itemStatus}"]`)
        .first()
        .check({ force: true });
    }

    // Isi textarea catatan yang tidak disabled
    const catatan = panel.locator('textarea:not([disabled])').first();
    await catatan.waitFor({ state: 'visible', timeout: 5000 });
    await catatan.fill(PUSAT_DATA.tab3.buildCatatan(i + 1, itemStatus));

    console.log(`  - [${i + 1}/${count}] #${panelId} -> ${itemStatus}`);
  }

  console.log('[Tab 3] Selesai -> pindah ke Tab 4');
  const nextBtn = page
    .locator('button.btn-primary >> visible=true', { hasText: /^Tab Selanjutnya$/ })
    .last();
  await clickNextTabByButton(page, nextBtn, '#pelaku-usaha-tanggal-wawancara');
}

async function fillWawancaraSubTab(
  page: Page,
  prefix: 'pelaku-usaha' | 'masyarakat',
  data: typeof PUSAT_DATA.tab4.pelakuUsaha
): Promise<void> {
  console.log(`  [Sub-tab Wawancara: ${prefix}]`);

  await page.locator(`#${prefix}-tanggal-wawancara`).waitFor({ state: 'visible', timeout: 15000 });
  await page.locator(`#${prefix}-tanggal-wawancara`).fill(data.tanggal);
  await page.locator(`#${prefix}-waktu-mulai-wawancara`).fill(data.waktuMulai);
  await page.locator(`#${prefix}-waktu-selesai-wawancara`).fill(data.waktuSelesai);
  await page.locator(`#${prefix}-zona-waktu-wawancara`).selectOption(data.zonaWaktu);
  await page.locator(`#${prefix}-lokasi-wawancara`).fill(data.lokasi);

  const pewawancara = await selectVueIfEmpty(page, `${prefix}-pewawancara`, data.pewawancara);
  console.log(`    - Pewawancara: ${pewawancara}`);

  await page.locator(`#${prefix}-nama-narasumber`).fill(data.namaNarasumber);
  await page.locator(`#${prefix}-jabatan-narasumber`).fill(data.jabatanNarasumber);
  await page.locator(`#${prefix}-alamat-narasumber`).fill(data.alamatNarasumber);
  if (data.noSuratTugas) {
    await page.locator(`#${prefix}-no-surat-tugas-kuasa`).fill(data.noSuratTugas);
  }

  // 1. Isi semua dropdown jawaban (`select[id^="${prefix}-jawaban-"]`)
  const jawabanSelects = page.locator(`select[id^="${prefix}-jawaban-"] >> visible=true`);
  const selectCount = await jawabanSelects.count();
  for (let i = 0; i < selectCount; i++) {
    const sel = jawabanSelects.nth(i);
    const optionValues = await sel
      .locator('option')
      .evaluateAll((opts) => opts.map((o) => (o as HTMLOptionElement).value));

    if (optionValues.includes('Sesuai')) {
      await sel.selectOption('Sesuai');
    } else if (optionValues.includes('Sudah')) {
      await sel.selectOption('Sudah');
    } else {
      const firstValid = optionValues.find((v) => v.trim().length > 0);
      if (firstValid) await sel.selectOption(firstValid);
    }
  }

  // 2. Isi semua textarea jawaban (`persetujuan_lingkungan`, `perizinan_berusaha`, dll.)
  const jawabanTextareas = page.locator(`textarea[id^="${prefix}-jawaban-"] >> visible=true`);
  const jTxtCount = await jawabanTextareas.count();
  for (let i = 0; i < jTxtCount; i++) {
    await jawabanTextareas.nth(i).fill(data.jawabanTeks);
  }

  // 3. Isi semua textarea penjelasan
  const penjelasanAreas = page.locator(`textarea[id^="${prefix}-penjelasan-"] >> visible=true`);
  const pCount = await penjelasanAreas.count();
  for (let i = 0; i < pCount; i++) {
    const area = penjelasanAreas.nth(i);
    const aria = (await area.getAttribute('aria-label')) || `Item ${i + 1}`;
    await area.fill(`[Dummy Wawancara ${prefix}] Konfirmasi ${aria} berjalan sesuai ketentuan.`);
  }

  console.log(
    `    - Tabel Wawancara terisi (${selectCount} select, ${jTxtCount} jawaban teks, ${pCount} penjelasan)`
  );

  // 4. Catatan (CKEditor visible pada sub-tab aktif)
  await fillCKEditor(page, data.catatan);
}

async function fillTab4Wawancara(page: Page): Promise<void> {
  console.log('[Tab 4] Mengisi Wawancara (Pelaku Usaha + Masyarakat)...');

  // Sub-tab 1: Pelaku Usaha
  await fillWawancaraSubTab(page, 'pelaku-usaha', PUSAT_DATA.tab4.pelakuUsaha);

  // Pindah ke Sub-tab 2: Masyarakat
  const masyTab = page.locator('a[role="tab"] >> visible=true', { hasText: /^Masyarakat$/ }).first();
  await masyTab.scrollIntoViewIfNeeded();
  await masyTab.click();
  await page.locator('#masyarakat-tanggal-wawancara').waitFor({ state: 'visible', timeout: 15000 });

  await fillWawancaraSubTab(page, 'masyarakat', PUSAT_DATA.tab4.masyarakat);

  console.log('[Tab 4] Selesai -> pindah ke Tab 5');
  const nextBtn = page
    .locator('button.btn-primary >> visible=true', { hasText: /^Tab Selanjutnya$/ })
    .last();
  await clickNextTabByButton(page, nextBtn, '#tanggal-ba');
}

async function fillTab5BeritaAcara(page: Page): Promise<void> {
  console.log('[Tab 5] Mengisi Berita Acara (2 Penandatangan, 2 Dokumentasi, 2 Peta)...');
  const d = PUSAT_DATA.tab5;

  await page.locator('#tanggal-ba').fill(d.tanggalBa);
  await page.locator('#nomor-ba').fill(d.nomorBa);

  // Cascading Wilayah: Provinsi -> Kabupaten/Kota -> Kecamatan -> Kelurahan
  const prov = await selectVueOption(page, 'provinsi-ba', d.provinsi);
  console.log(`  - Provinsi BA: ${prov}`);

  await waitForVueSelectEnabled(page, 'kabupaten-ba');
  const kab = await selectVueOption(page, 'kabupaten-ba', d.kabupaten);
  console.log(`  - Kabupaten/Kota BA: ${kab}`);

  await waitForVueSelectEnabled(page, 'kecamatan-ba');
  const kec = await selectVueOption(page, 'kecamatan-ba', d.kecamatan);
  console.log(`  - Kecamatan BA: ${kec}`);

  await page.locator('#kelurahan-ba').fill(d.kelurahan);

  // Isi Berita Acara (CKEditor)
  await fillCKEditor(page, d.isiBeritaAcara);

  // Minimal 2 Penandatangan (pakai count agar aman walau ID melompat setelah hapus/tambah)
  const kategoriSelects = page.locator('select[id^="penandatangan-kategori-"] >> visible=true');
  const namaInputs = page.locator('input[id^="penandatangan-nama-"] >> visible=true');
  const jabatanInputs = page.locator('input[id^="penandatangan-jabatan-"] >> visible=true');
  const instansiInputs = page.locator('input[id^="penandatangan-instansi-"] >> visible=true');

  let penandatanganCount = await kategoriSelects.count();
  while (penandatanganCount < d.penandatangan.length) {
    const addBtn = page
      .locator('button >> visible=true', { hasText: /Tambah Penandatangan/i })
      .first();
    await addBtn.scrollIntoViewIfNeeded();
    await addBtn.click();
    await page.waitForTimeout(300);
    penandatanganCount = await kategoriSelects.count();
  }

  for (let idx = 0; idx < penandatanganCount; idx++) {
    const person = d.penandatangan[idx % d.penandatangan.length];
    await kategoriSelects.nth(idx).selectOption(person.kategori);
    await namaInputs.nth(idx).fill(person.nama);
    await jabatanInputs.nth(idx).fill(person.jabatan);
    await instansiInputs.nth(idx).fill(person.instansi);
    console.log(`  - Penandatangan ${idx + 1}/${penandatanganCount}: ${person.kategori} (${person.nama})`);
  }

  // Upload 2 Gambar Dokumentasi + 2 Gambar Lampiran Peta Penilaian
  const tambahGambarBtns = page.locator('button >> visible=true', {
    hasText: /Tambah Gambar/i,
  });
  const btnCount = await tambahGambarBtns.count();
  if (btnCount >= 1) {
    await uploadViaButtonTrigger(page, tambahGambarBtns.nth(0), PUSAT_FILES.image1);
    await uploadViaButtonTrigger(page, tambahGambarBtns.nth(0), PUSAT_FILES.image2);
    console.log('  - Dokumentasi: 2 gambar terunggah');
  }
  if (btnCount >= 2) {
    await uploadViaButtonTrigger(page, tambahGambarBtns.nth(1), PUSAT_FILES.image1);
    await uploadViaButtonTrigger(page, tambahGambarBtns.nth(1), PUSAT_FILES.image2);
    console.log('  - Lampiran Peta Penilaian: 2 gambar terunggah');
  }

  console.log('[Tab 5] Selesai -> pindah ke Tab 6');
  const nextBtn = page
    .locator('button.btn-primary >> visible=true', { hasText: /^Tab Selanjutnya$/ })
    .last();
  await clickNextTabByButton(page, nextBtn, '#tanggal-penilaian');
}

async function fillTab6Finalisasi(
  page: Page,
  config: PusatHelperConfig
): Promise<void> {
  console.log(`[Tab 6] Mengisi Finalisasi (Hasil: ${config.hasilPenilaian})...`);
  const d = PUSAT_DATA.tab6;

  await page.locator('#tanggal-penilaian').fill(d.tanggalPenilaian);
  await page.locator('#jam-mulai-penilaian').fill(d.jamMulai);
  await page.locator('#jam-selesai-penilaian').fill(d.jamSelesai);
  await page.locator('#zona-waktu-penilaian').selectOption(d.zonaWaktu);
  await page.locator('#lokasi-penilaian').fill(d.lokasiPenilaian);

  await page.locator('#persentase-realisasi').fill(d.persentaseRealisasi);
  await page.locator('#kriteria-realisasi').selectOption(d.kriteriaRealisasi);
  await page.locator('#kategori-realisasi').selectOption(d.kategoriRealisasi);
  await page.locator('#luas-area-infrastruktur').fill(d.luasAreaInfrastruktur);
  await page.locator('#persentase-area-infrastruktur').fill(d.persentaseAreaInfrastruktur);
  await page.locator('#luas-area-non-infrastruktur').fill(d.luasAreaNonInfrastruktur);
  await page.locator('#persentase-area-non-infrastruktur').fill(d.persentaseAreaNonInfrastruktur);

  await page.locator('#jenis-kegiatan-dalam-kkprl').selectOption(d.jenisKegiatanDalamKkprl);
  await page.locator('#realisasi-jenis-kegiatan').selectOption(d.realisasiJenisKegiatan);
  await page.locator('#kategori-jenis-kegiatan').selectOption(d.kategoriJenisKegiatan);

  await page.locator('#kriteria-subjek-hukum').selectOption(d.kriteriaSubjekHukum);
  await page.locator('#kategori-subjek-hukum').selectOption(d.kategoriSubjekHukum);
  await page.locator('#kriteria-persetujuan').selectOption(d.kriteriaPersetujuan);
  await page.locator('#kategori-persetujuan').selectOption(d.kategoriPersetujuan);
  await page.locator('#kriteria-kewajiban-kkprl').selectOption(d.kriteriaKewajibanKkprl);
  await page.locator('#kategori-kewajiban-kkprl').selectOption(d.kategoriKewajibanKkprl);

  // Pilih Hasil Penilaian (Patuh / Patuh dengan Catatan / Tidak Patuh)
  const hasilLabel = page
    .locator('label >> visible=true', {
      hasText: new RegExp(`^${config.hasilPenilaian}$`, 'i'),
    })
    .first();
  if (await hasilLabel.isVisible().catch(() => false)) {
    await hasilLabel.click();
  } else {
    await page
      .locator(`input[name="hasil-penilaian-finalisasi"][value="${config.hasilPenilaian}"]`)
      .check({ force: true });
  }
  console.log(`  - Hasil Penilaian: ${config.hasilPenilaian}`);

  // Indikasi Pelanggaran
  const indikasiSel = page.locator('#indikasi-pelanggaran');
  if (await indikasiSel.isVisible().catch(() => false)) {
    await indikasiSel.selectOption(config.indikasiPelanggaran);
    console.log(
      `  - Indikasi Pelanggaran: ${config.indikasiPelanggaran === 'true' ? 'Ya' : 'Tidak'}`
    );
  }

  // Catatan Akhir (CKEditor)
  await fillCKEditor(page, d.catatan);

  if (config.autoSubmit) {
    console.log('[Tab 6] autoSubmit=true -> Mengklik tombol Submit Penilaian...');
    const submitBtn = page
      .locator('button >> visible=true', { hasText: /Submit Penilaian/i })
      .first();
    await submitBtn.click();
    await confirmYaSimpanModal(page, 4000);
  } else {
    console.log('');
    console.log('==============================================================');
    console.log('SELESAI! Semua field Penilai Pusat Tab 1 - Tab 6 sudah terisi.');
    console.log('Silakan review dulu di browser, lalu klik "Simpan" / "Submit Penilaian" manual.');
    console.log('==============================================================');
  }
}

async function main() {
  const config = parseConfigFromCli();
  const targetUrl =
    config.customUrl ||
    buildPusatFormUrl(config.idRencanaAksi, config.idPelaksanaanPenilaian);

  console.log('Konfigurasi Helper Penilai Pusat:', config);

  const { context, page } = await launchPersistentBrowser(PROFILE_DIR_PUSAT);
  const rl = createPrompt();

  try {
    await ensureLoggedInAndOnUrl(page, targetUrl, '/pusat/form');

    await fillTab1Identitas(page);
    await fillTab2KemajuanPerizinan(page);
    await fillTab3Kewajiban(page, config);
    await fillTab4Wawancara(page);
    await fillTab5BeritaAcara(page);
    await fillTab6Finalisasi(page, config);

    await rl
      .question('\nTekan Enter di terminal ini kalau sudah selesai & mau tutup browser... ')
      .catch(() => '');
  } catch (err) {
    console.error('\n[error] Terjadi kendala saat mengisi form Penilai Pusat:', err);
    const debugInfo = await page
      .evaluate(() => {
        const isVis = (el: Element) => {
          const r = el.getBoundingClientRect();
          return r.width > 0 && r.height > 0;
        };
        const alerts = Array.from(
          document.querySelectorAll(
            '.text-danger, .invalid-feedback, .alert, .swal2-html-container, .modal.show'
          )
        )
          .filter(isVis)
          .map((el) => (el.textContent || '').replace(/\s+/g, ' ').trim())
          .filter(Boolean);
        const buttons = Array.from(document.querySelectorAll('button'))
          .filter(isVis)
          .slice(0, 20)
          .map((b) => ({
            id: b.id,
            text: (b.textContent || '').replace(/\s+/g, ' ').trim(),
            disabled: b.disabled,
          }));
        return { alerts, buttons };
      })
      .catch(() => ({ alerts: [], buttons: [] }));
    console.log('\n[debug] Alerts/validasi visible:', debugInfo.alerts);
    console.log('[debug] Buttons visible:', debugInfo.buttons);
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
