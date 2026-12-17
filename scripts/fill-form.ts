import type { Page } from '@playwright/test';
import {
  DAFTAR_KEWAJIBAN,
  DEFAULT_CONFIG,
  FIXTURE_FILES,
  FORM_DATA,
  buildDummyDeskripsiKewajiban,
} from '../fixtures/form-data.ts';
import type { FormHelperConfig } from '../fixtures/form-data.ts';
import {
  createPrompt,
  ensureLoggedInAndOnForm,
  getCliArg,
  launchPersistentBrowser,
} from './lib/browser.ts';
import {
  clickNextTab,
  confirmYaSimpanModal,
  fillCKEditor,
  fillDatePickerLocator,
  fillMaskedInput,
  fillMaskedInputLocator,
  fillTextDatePicker,
  findFieldByLabel,
  selectVueOption,
  selectVueOptionLocator,
  uploadFile,
} from './lib/widgets.ts';

function parseConfigFromCli(): FormHelperConfig {
  const idRencanaAksi = getCliArg('id', DEFAULT_CONFIG.idRencanaAksi)!;

  const perizinanArg = (getCliArg('perizinan') || '').toLowerCase();
  const persetujuanLingkungan: FormHelperConfig['persetujuanLingkungan'] =
    perizinanArg === 'belum' || perizinanArg === 'belum-terbit'
      ? 'Belum Terbit'
      : perizinanArg === 'sudah'
        ? 'Sudah'
        : DEFAULT_CONFIG.persetujuanLingkungan;

  const tambangArg = (getCliArg('tambang') || '').toLowerCase();
  const pertambanganTimahPasir: FormHelperConfig['pertambanganTimahPasir'] =
    tambangArg === 'tidak' || tambangArg === 'no'
      ? 'Tidak'
      : tambangArg === 'ya' || tambangArg === 'yes'
        ? 'Ya'
        : DEFAULT_CONFIG.pertambanganTimahPasir;

  const buktiArg = getCliArg('bukti');
  const uploadBuktiDukung =
    buktiArg !== undefined
      ? buktiArg.toLowerCase() === 'true'
      : DEFAULT_CONFIG.uploadBuktiDukung;

  const submitArg = getCliArg('submit');
  const autoSubmit =
    submitArg !== undefined
      ? submitArg.toLowerCase() === 'true'
      : DEFAULT_CONFIG.autoSubmit;

  return {
    ...DEFAULT_CONFIG,
    idRencanaAksi,
    persetujuanLingkungan,
    pertambanganTimahPasir,
    uploadBuktiDukung,
    autoSubmit,
  };
}

async function fillTab1Identitas(page: Page): Promise<void> {
  console.log('[Tab 1] Mengisi Identitas...');
  const d = FORM_DATA.tab1;

  await page.locator('#file_sptjm').waitFor({ state: 'visible', timeout: 20000 });

  await uploadFile(page, '#file_sptjm', FIXTURE_FILES.pdf);
  await uploadFile(page, '#file_surat_kuasa', FIXTURE_FILES.pdf);

  const jenis = await selectVueOption(page, 'jenis_kegiatan', d.jenisKegiatan);
  console.log(`  - Jenis Kegiatan: ${jenis}`);

  const currentKkprl = (await page.locator('#nomor_kkprl').inputValue()).trim();
  if (!currentKkprl) {
    await page.locator('#nomor_kkprl').fill(d.nomorKkprl);
  } else {
    console.log(`  - Nomor KKPRL (prefilled): ${currentKkprl}`);
  }
  await fillTextDatePicker(page, d.tanggalPenerbitan);

  // Nama Pemegang & NPWP bisa sudah terisi otomatis dari akun setelah pilih Swasta
  const currentNama = (await page.locator('#nama_pemegang').inputValue()).trim();
  if (!currentNama) {
    await page.locator('#nama_pemegang').fill(d.namaPemegang);
  } else {
    console.log(`  - Nama Pemegang (prefilled): ${currentNama}`);
  }

  const currentNpwp = (await page.locator('#npwp').inputValue()).trim();
  if (!currentNpwp) {
    await fillMaskedInput(page, '#npwp', d.npwp);
  } else {
    console.log(`  - NPWP (prefilled): ${currentNpwp}`);
  }

  // Field NIB muncul jika Jenis Kegiatan = Berusaha
  const nibInput = page.locator('#nib');
  if (await nibInput.isVisible().catch(() => false)) {
    const currentNib = (await nibInput.inputValue()).trim();
    if (!currentNib) {
      await fillMaskedInput(page, '#nib', d.nib);
      console.log(`  - NIB: ${d.nib}`);
    }
  }

  await fillMaskedInput(page, '#no_telepon', d.noTelepon);
  await page.locator('#email').fill(d.email);

  const statusModal = await selectVueOption(
    page,
    'status_penanaman_modal',
    d.statusPenanamanModal
  );
  console.log(`  - Status Penanaman Modal: ${statusModal}`);

  await page.locator('#alamat_kantor').fill(d.alamatKantor);

  // Identitas Penanggung Jawab
  await page.locator('#nama_penanggungjawab').fill(d.namaPenanggungJawab);
  await page.locator('#jabatan_penanggungjawab').fill(d.jabatanPenanggungJawab);
  await fillMaskedInput(page, '#no_hp_penanggungjawab', d.noHpPenanggungJawab);
  await page.locator('#email_penanggungjawab').fill(d.emailPenanggungJawab);

  console.log('[Tab 1] Selesai -> pindah ke Tab 2');
  await clickNextTab(page, '#file_perizinan_kkprl');
}

async function fillTab2KemajuanPerizinan(
  page: Page,
  config: FormHelperConfig
): Promise<void> {
  console.log(`[Tab 2] Mengisi Kemajuan Perizinan (${config.persetujuanLingkungan})...`);
  const d = FORM_DATA.tab2;

  await uploadFile(page, '#file_perizinan_kkprl', FIXTURE_FILES.pdf);

  const statusPerizinan = await selectVueOption(
    page,
    'a_persetujuan_lingkungan',
    config.persetujuanLingkungan
  );
  console.log(`  - a. persetujuan lingkungan: ${statusPerizinan}`);

  if (config.persetujuanLingkungan === 'Sudah') {
    await page.locator('#a_nomor_perizinan').waitFor({ state: 'visible', timeout: 10000 });
    await page.locator('#a_nomor_perizinan').fill(d.nomorPerizinan);
    await fillTextDatePicker(page, d.tanggalTerbit, 0);
    await page.locator('#a_instansi_penerbit').fill(d.instansiPenerbit);
    await fillMaskedInput(page, '#a_masa_berlaku', d.masaBerlakuTahun);

    if (config.uploadDokumentasiPerizinan) {
      await uploadFile(page, '#a_dokumentasi', FIXTURE_FILES.pdf);
    }
  }

  // Section b. perizinan berusaha (bukan NIB) — muncul saat Jenis Kegiatan = Berusaha
  const labelPerizinanBerusaha = page
    .locator('label >> visible=true', { hasText: /b\.\s*perizinan berusaha/i })
    .first();

  if (await labelPerizinanBerusaha.isVisible().catch(() => false)) {
    console.log('  - Section "b. perizinan berusaha (bukan NIB)" terdeteksi...');
    const pbSelect = findFieldByLabel(page, /b\.\s*perizinan berusaha/i, '.v-select');
    const pbStatus = await selectVueOptionLocator(
      page,
      pbSelect,
      config.persetujuanLingkungan
    );
    console.log(`  - b. perizinan berusaha: ${pbStatus}`);

    if (config.persetujuanLingkungan === 'Sudah') {
      const pb = d.perizinanBerusaha;
      const nomorPb = findFieldByLabel(page, /Nomor Perizinan Berusaha 1/i, 'input[type="text"]');
      await nomorPb.waitFor({ state: 'visible', timeout: 10000 });
      await nomorPb.fill(pb.nomor);

      const tglPb = findFieldByLabel(page, /Tanggal Terbit Perizinan Berusaha 1/i, 'input[name="date"]');
      await fillDatePickerLocator(page, tglPb, pb.tanggalTerbit);

      const instansiPb = findFieldByLabel(
        page,
        /Instansi Penerbit Perizinan Berusaha 1/i,
        'input[type="text"]'
      );
      await instansiPb.fill(pb.instansiPenerbit);

      const masaPb = findFieldByLabel(
        page,
        /Masa Berlaku Perizinan Berusaha 1/i,
        'input[type="text"]'
      );
      await fillMaskedInputLocator(page, masaPb, pb.masaBerlakuTahun);

      if (config.uploadDokumentasiPerizinan) {
        // Upload PDF untuk dokumentasi Perizinan Berusaha 1 (input file PDF terakhir yang visible di Tab 2)
        const visiblePdfInputs = page.locator('input[type="file"][accept*=".pdf"] >> visible=true');
        const pdfCount = await visiblePdfInputs.count();
        if (pdfCount >= 3) {
          await visiblePdfInputs.nth(pdfCount - 1).setInputFiles(FIXTURE_FILES.pdf);
          await page.waitForTimeout(350);
        }
      }
      console.log('  - Perizinan Berusaha 1: terisi');
    }
  }

  await fillCKEditor(page, d.keteranganLain);

  console.log('[Tab 2] Selesai -> pindah ke Tab 3');
  await clickNextTab(page, '#luas');
}

async function fillTab3Realisasi(
  page: Page,
  config: FormHelperConfig
): Promise<void> {
  console.log(
    `[Tab 3] Mengisi Realisasi Pemanfaatan Ruang Laut (Pertambangan: ${config.pertambanganTimahPasir})...`
  );
  const d = FORM_DATA.tab3;

  await fillMaskedInput(page, '#luas', d.luasHa);
  await fillMaskedInput(page, '#panjang', d.panjangKm);
  await fillMaskedInput(page, '#kedalaman', d.kedalamanM);

  if (d.provinsi.length > 0) {
    for (const prov of d.provinsi) {
      const picked = await selectVueOption(page, 'provinsi', prov);
      console.log(`  - Provinsi: ${picked}`);
    }
  } else {
    const picked = await selectVueOption(page, 'provinsi');
    console.log(`  - Provinsi: ${picked}`);
  }

  // Kode KBLI — muncul saat Jenis Kegiatan = Berusaha
  const labelKbli = page.locator('label >> visible=true', { hasText: /Kode KBLI/i }).first();
  if (await labelKbli.isVisible().catch(() => false)) {
    const kbliSelect = findFieldByLabel(page, /Kode KBLI/i, '.v-select');
    const kbli = await selectVueOptionLocator(page, kbliSelect, d.kodeKbli);
    console.log(`  - Kode KBLI: ${kbli}`);
  }

  await page.locator('#nama_perairan').fill(d.namaPerairan);
  await page.locator('#detail_kegiatan').fill(d.detailKegiatan);

  const reklamasi = await selectVueOption(page, 'reklamasi', d.reklamasi);
  console.log(`  - Reklamasi: ${reklamasi}`);

  await page.locator('#waktu_realisasi').fill(d.waktuRealisasi);

  const isVms = await selectVueOption(page, 'is_vms', config.pertambanganTimahPasir);
  console.log(`  - Pertambangan timah & pasir laut: ${isVms}`);

  await uploadFile(page, '#file_kordinat', FIXTURE_FILES.xlsx);
  await uploadFile(page, '#file_dokumentasi_kegiatan_bangunan', FIXTURE_FILES.pdf);

  if (config.pertambanganTimahPasir === 'Ya') {
    await page.locator('#file_dokumen_vms').waitFor({ state: 'visible', timeout: 10000 });
    await uploadFile(page, '#file_dokumen_vms', FIXTURE_FILES.xlsx);
    console.log('  - Upload Koordinat Record Installment VMS: OK');
  }

  await page.locator('#link_data_drone').fill(d.linkDataDrone);

  console.log('[Tab 3] Selesai -> pindah ke Tab 4');
  await clickNextTab(page, '#deskripsi');
}

async function fillTab4PemenuhanKewajiban(
  page: Page,
  config: FormHelperConfig
): Promise<void> {
  console.log('[Tab 4] Mengisi Pemenuhan Kewajiban (1 - 18)...');

  const totalPages = DAFTAR_KEWAJIBAN.length;
  const textarea = page.locator('#deskripsi');
  // Selector spesifik tombol pagination "Selanjutnya" (punya class .border-left, beda dari #btn_next)
  const nextPageBtn = page
    .locator('button.btn-primary.border-left >> visible=true')
    .first();
  const heading = page.locator('h5 >> visible=true').first();

  for (let nomor = 1; nomor <= totalPages; nomor++) {
    // Pastikan halaman aktif sudah sesuai nomor
    await page
      .locator(`button[aria-label="Buka halaman ${nomor}"].btn-primary`)
      .waitFor({ state: 'visible', timeout: 15000 });

    const headingText = (await heading.innerText().catch(() => '')).trim();
    const judul = DAFTAR_KEWAJIBAN[nomor - 1];
    const deskripsi = buildDummyDeskripsiKewajiban(nomor, judul);

    await textarea.click();
    await textarea.fill(deskripsi);
    await textarea.blur();
    await page.waitForTimeout(200);

    if (config.uploadBuktiDukung) {
      await uploadFile(page, '#bukti-dukung', FIXTURE_FILES.pdf);
    }

    console.log(`  - [${nomor}/${totalPages}] ${headingText || judul}`);

    if (nomor < totalPages) {
      await nextPageBtn.waitFor({ state: 'visible', timeout: 10000 });
      await nextPageBtn.scrollIntoViewIfNeeded();
      await nextPageBtn.click();

      // Cek apakah muncul modal konfirmasi "Ya, Simpan" saat klik Selanjutnya
      const nextActiveBtn = page.locator(
        `button[aria-label="Buka halaman ${nomor + 1}"].btn-primary`
      );
      const modalBtn = page.getByRole('button', { name: /Ya,\s*Simpan/i }).first();

      const moved = await nextActiveBtn
        .waitFor({ state: 'visible', timeout: 2500 })
        .then(() => true)
        .catch(() => false);

      if (!moved) {
        if (await modalBtn.isVisible().catch(() => false)) {
          await confirmYaSimpanModal(page, 2000);
        }
        await nextActiveBtn.waitFor({ state: 'visible', timeout: 15000 });
      }
    }
  }

  const simpanBtn = page.getByRole('button', { name: 'Simpan', exact: true });
  await simpanBtn.waitFor({ state: 'visible', timeout: 10000 });

  if (config.autoSubmit) {
    console.log('[Tab 4] autoSubmit=true -> Mengklik tombol Simpan...');
    await simpanBtn.click();
    await confirmYaSimpanModal(page, 4000);
  } else {
    console.log('');
    console.log('==============================================================');
    console.log('SELESAI! Semua field Tab 1 - Tab 4 (1..18) sudah terisi.');
    console.log('Silakan review dulu di browser, lalu klik "Simpan" manual.');
    console.log('==============================================================');
  }
}

async function main() {
  const config = parseConfigFromCli();
  const noKkprl = getCliArg('kkprl');
  const idPersiapanPenilaian = getCliArg('persiapan');
  const customUrl = getCliArg('url');
  console.log('Konfigurasi Helper:', { ...config, noKkprl, idPersiapanPenilaian, customUrl });

  const { context, page } = await launchPersistentBrowser();
  const rl = createPrompt();

  try {
    await ensureLoggedInAndOnForm(page, config.idRencanaAksi, {
      noKkprl,
      idPersiapanPenilaian,
      customUrl,
    });

    await fillTab1Identitas(page);
    await fillTab2KemajuanPerizinan(page, config);
    await fillTab3Realisasi(page, config);
    await fillTab4PemenuhanKewajiban(page, config);

    await rl
      .question('\nTekan Enter di terminal ini kalau sudah selesai & mau tutup browser... ')
      .catch(() => '');
  } catch (err) {
    console.error('\n[error] Terjadi kendala saat mengisi form:', err);
    const debugInfo = await page
      .evaluate(() => {
        const isVis = (el: Element) => {
          const r = el.getBoundingClientRect();
          return r.width > 0 && r.height > 0;
        };
        const alerts = Array.from(
          document.querySelectorAll('.text-danger, .invalid-feedback, .alert, .swal2-html-container, .modal.show')
        )
          .filter(isVis)
          .map((el) => (el.textContent || '').replace(/\s+/g, ' ').trim())
          .filter(Boolean);
        const buttons = Array.from(document.querySelectorAll('button'))
          .filter(isVis)
          .map((b) => ({
            id: b.id,
            text: (b.textContent || '').replace(/\s+/g, ' ').trim(),
            className: b.className,
            disabled: b.disabled,
            ariaLabel: b.getAttribute('aria-label'),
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
