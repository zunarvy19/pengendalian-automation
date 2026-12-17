import type { Locator, Page } from '@playwright/test';

/**
 * Memilih opsi pada komponen vue-select (`div.v-select`).
 * Jika `targetText` kosong, otomatis memilih opsi pertama yang tersedia.
 */
export async function selectVueOptionLocator(
  page: Page,
  container: Locator,
  targetText?: string
): Promise<string> {
  await container.waitFor({ state: 'visible', timeout: 15000 });

  const isMultiple = ((await container.getAttribute('class')) || '').includes('vs--multiple');

  // Cek apakah sudah terpilih nilai yang sama (untuk single select)
  if (!isMultiple && targetText) {
    const currentSelected = container.locator('.vs__selected').first();
    if (await currentSelected.isVisible().catch(() => false)) {
      const currentText = (await currentSelected.innerText()).trim();
      if (currentText.toLowerCase() === targetText.toLowerCase()) {
        return currentText;
      }
      // Bersihkan pilihan lama jika ada tombol clear
      const clearBtn = container.locator('button.vs__clear');
      if (await clearBtn.isVisible().catch(() => false)) {
        await clearBtn.click();
        await page.waitForTimeout(150);
      }
    }
  }

  // Untuk multi-select tanpa target spesifik, skip jika sudah ada pilihan
  if (isMultiple && !targetText) {
    const existingCount = await container.locator('.vs__selected').count();
    if (existingCount > 0) {
      const firstText = (await container.locator('.vs__selected').first().innerText()).trim();
      return `${firstText} (sudah terisi)`;
    }
  }

  const toggle = container.locator('.vs__dropdown-toggle');
  const searchInput = container.locator('input.vs__search');
  const listboxId = await searchInput.getAttribute('aria-controls');

  await toggle.click();

  const listbox = listboxId
    ? page.locator(`#${listboxId}`)
    : container.locator('ul.vs__dropdown-menu');

  // Tunggu listbox dan minimal satu opsi muncul
  const options = listbox.locator('li.vs__dropdown-option:not(.vs__dropdown-option--disabled)');
  await options.first().waitFor({ state: 'visible', timeout: 15000 });

  let chosenText = '';

  if (targetText && targetText.trim().length > 0) {
    const wanted = targetText.trim();
    const count = await options.count();

    // 1. Cari exact match (case-insensitive)
    let targetOption = null;
    for (let i = 0; i < count; i++) {
      const text = (await options.nth(i).innerText()).trim();
      if (text.toLowerCase() === wanted.toLowerCase()) {
        targetOption = options.nth(i);
        chosenText = text;
        break;
      }
    }

    // 2. Jika belum ketemu, cari partial match atau filter pakai search input
    if (!targetOption) {
      await searchInput.fill(wanted);
      await page.waitForTimeout(300);
      const filteredCount = await options.count();
      if (filteredCount > 0) {
        targetOption = options.first();
        chosenText = (await targetOption.innerText()).trim();
      } else {
        throw new Error(`Opsi "${wanted}" tidak ditemukan pada vue-select`);
      }
    }

    await targetOption.click();
  } else {
    // Pilih opsi pertama yang tersedia
    chosenText = (await options.first().innerText()).trim();
    await options.first().click();
  }

  // Untuk multi-select, tutup dropdown agar tidak menutupi field di bawahnya
  if (isMultiple) {
    await page.keyboard.press('Escape');
    await page.waitForTimeout(150);
  }

  return chosenText;
}

export async function selectVueOption(
  page: Page,
  containerId: string,
  targetText?: string
): Promise<string> {
  return selectVueOptionLocator(page, page.locator(`#${containerId}`), targetText);
}

/**
 * Cari elemen target di dalam container `div` terdalam yang membungkus `<label>` dan field-nya.
 */
export function findFieldByLabel(
  page: Page,
  labelPattern: RegExp,
  fieldSelector: string
): Locator {
  return page
    .locator('div')
    .filter({
      has: page.locator('label >> visible=true', { hasText: labelPattern }),
    })
    .filter({
      has: page.locator(`${fieldSelector} >> visible=true`),
    })
    .last()
    .locator(`${fieldSelector} >> visible=true`)
    .first();
}

/**
 * Mengisi input yang memakai v-mask / data-mask (misal NPWP, nomor telepon, angka 0 ha/km/m)
 * secara berurutan agar event masking Vue berjalan akurat tanpa menyisakan leading zero.
 */
export async function fillMaskedInputLocator(
  page: Page,
  input: Locator,
  value: string
): Promise<void> {
  await input.waitFor({ state: 'visible', timeout: 15000 });
  await input.click();
  await input.press('Control+a');
  // Langsung ketik menimpa teks terseleksi agar mask tidak reset jadi '0' sebelum angka masuk
  await input.pressSequentially(value, { delay: 15 });

  // Jika mask tetap menyisakan leading '0' (misal '012'), hapus digit '0' paling depan
  const current = (await input.inputValue()).trim();
  if (/^0\d+/.test(current) && !value.startsWith('0')) {
    await input.press('Home');
    await input.press('Delete');
  }
}

export async function fillMaskedInput(
  page: Page,
  selector: string,
  value: string
): Promise<void> {
  return fillMaskedInputLocator(page, page.locator(selector), value);
}

/**
 * Mengisi datepicker (`input[name="date"]`) dengan cepat tanpa delay panjang.
 */
export async function fillDatePickerLocator(
  page: Page,
  dateInput: Locator,
  valueDdMmYyyy: string
): Promise<void> {
  await dateInput.waitFor({ state: 'visible', timeout: 15000 });
  await dateInput.click();

  // Cek cepat (maks 400ms) apakah cell "today" di popup kalender langsung ketemu
  const todayCell = page
    .locator(
      '.mx-datepicker-popup td.cell.today:not(.disabled), .mx-calendar td.cell.today:not(.disabled), td.cell.today:not(.disabled)'
    )
    .first();

  if (
    await todayCell
      .waitFor({ state: 'visible', timeout: 400 })
      .then(() => true)
      .catch(() => false)
  ) {
    await todayCell.click();
  } else {
    // Langsung ketik + Enter (jauh lebih cepat dari nunggu timeout fallback)
    await dateInput.press('Control+a');
    await dateInput.press('Backspace');
    await dateInput.pressSequentially(valueDdMmYyyy, { delay: 10 });
    await dateInput.press('Enter');
  }

  await page.waitForTimeout(150);
  const filled = (await dateInput.inputValue()).trim();
  console.log(`  - Tanggal terisi: ${filled || '(kosong!)'}`);
}

export async function fillTextDatePicker(
  page: Page,
  valueDdMmYyyy: string,
  nthIndex = 0
): Promise<void> {
  const dateInput = page
    .locator('input[name="date"] >> visible=true')
    .nth(nthIndex);
  return fillDatePickerLocator(page, dateInput, valueDdMmYyyy);
}

/**
 * Mengisi CKEditor 5 (`contenteditable` div). Skip jika sudah ada isi agar tidak duplikat.
 */
export async function fillCKEditor(page: Page, text: string): Promise<void> {
  const editor = page
    .locator('.ck-editor__editable[role="textbox"] >> visible=true')
    .first();

  await editor.waitFor({ state: 'visible', timeout: 15000 });
  const existing = (await editor.innerText()).trim();
  if (existing.length > 0) {
    return;
  }
  await editor.click();
  await page.keyboard.insertText(text);
}

/**
 * Upload file ke `<input type="file">`.
 */
export async function uploadFile(
  page: Page,
  selector: string,
  filePath: string
): Promise<void> {
  const fileInput = page.locator(selector);
  await fileInput.waitFor({ state: 'attached', timeout: 15000 });
  await fileInput.setInputFiles(filePath);
  await page.waitForTimeout(350);
}

/**
 * Mengklik tombol "Ya, Simpan" jika modal konfirmasi muncul (Bootstrap modal / SweetAlert2).
 */
export async function confirmYaSimpanModal(page: Page, timeoutMs = 4000): Promise<boolean> {
  const confirmBtn = page
    .getByRole('button', { name: /Ya,\s*Simpan/i })
    .first();

  const appeared = await confirmBtn
    .waitFor({ state: 'visible', timeout: timeoutMs })
    .then(() => true)
    .catch(() => false);

  if (!appeared) return false;

  console.log('  - Modal konfirmasi terdeteksi -> klik "Ya, Simpan"');
  await confirmBtn.click();
  await page.waitForTimeout(500);

  // Jika setelah simpan muncul popup info "OK" (misal SweetAlert sukses)
  const okBtn = page
    .locator('.swal2-container button.swal2-confirm >> visible=true')
    .filter({ hasText: /^OK$|^Tutup$/i })
    .first();
  if (
    await okBtn
      .waitFor({ state: 'visible', timeout: 5000 })
      .then(() => true)
      .catch(() => false)
  ) {
    await okBtn.click();
    await page.waitForTimeout(300);
  }

  return true;
}

/**
 * Mengklik tombol "Simpan" (hijau) pada tab aktif, lalu menangani modal konfirmasi
 * "Ya, Simpan" dan/atau SweetAlert "OK" sampai selesai tersimpan.
 */
export async function clickSimpanDraft(page: Page): Promise<void> {
  const simpanBtn = page
    .locator('button.btn-success >> visible=true', { hasText: /^Simpan$/ })
    .first();
  await simpanBtn.waitFor({ state: 'visible', timeout: 15000 });
  await simpanBtn.scrollIntoViewIfNeeded();
  await simpanBtn.click();

  const confirmBtn = page.getByRole('button', { name: /Ya,\s*Simpan/i }).first();
  const okBtn = page
    .locator('.swal2-container button.swal2-confirm >> visible=true')
    .filter({ hasText: /^OK$|^Tutup$/i })
    .first();

  const confirmWait = confirmBtn
    .waitFor({ state: 'visible', timeout: 6000 })
    .then(() => 'confirm' as const)
    .catch(() => 'none' as const);
  const okWait = okBtn
    .waitFor({ state: 'visible', timeout: 6000 })
    .then(() => 'ok' as const)
    .catch(() => 'none' as const);

  const winner = await Promise.race([confirmWait, okWait]);

  if (winner === 'confirm') {
    await confirmYaSimpanModal(page, 2500);
  } else if (winner === 'ok') {
    await okBtn.click();
    await page.waitForTimeout(300);
  }

  await page.waitForLoadState('networkidle').catch(() => {});
  await page.waitForTimeout(300);
}

/**
 * Mengisi input teks/number/date hanya jika nilainya masih kosong (mempertahankan pre-filled).
 */
export async function fillIfEmpty(
  page: Page,
  selector: string,
  value: string,
  labelForLog?: string
): Promise<boolean> {
  const input = page.locator(selector);
  await input.waitFor({ state: 'visible', timeout: 15000 });
  if (await input.isDisabled().catch(() => false)) {
    return false;
  }
  const current = (await input.inputValue()).trim();
  if (current.length > 0 && current !== '0') {
    if (labelForLog) console.log(`  - ${labelForLog} (prefilled): ${current}`);
    return false;
  }
  await input.fill(value);
  if (labelForLog) console.log(`  - ${labelForLog}: ${value}`);
  return true;
}

/**
 * Menunggu komponen vue-select tidak lagi dalam keadaan disabled (untuk cascading dropdown wilayah).
 */
export async function waitForVueSelectEnabled(
  page: Page,
  containerId: string,
  timeoutMs = 15000
): Promise<void> {
  const container = page.locator(`#${containerId}`);
  await container.waitFor({ state: 'visible', timeout: timeoutMs });
  await page.waitForFunction(
    (id) => {
      const el = document.getElementById(id);
      if (!el) return false;
      const input = el.querySelector('input.vs__search') as HTMLInputElement | null;
      return !el.classList.contains('vs--disabled') && (!input || !input.disabled);
    },
    containerId,
    { timeout: timeoutMs }
  );
  await page.waitForTimeout(250);
}

/**
 * Menunggu komponen vue-select (by Locator) tidak lagi disabled.
 */
export async function waitForVueSelectLocatorEnabled(
  page: Page,
  container: Locator,
  timeoutMs = 15000
): Promise<void> {
  await container.waitFor({ state: 'visible', timeout: timeoutMs });
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    const cls = (await container.getAttribute('class').catch(() => '')) || '';
    const inputDisabled = await container
      .locator('input.vs__search')
      .first()
      .isDisabled()
      .catch(() => false);
    if (!cls.includes('vs--disabled') && !inputDisabled) {
      await page.waitForTimeout(250);
      return;
    }
    await page.waitForTimeout(150);
  }
  throw new Error('Timeout menunggu vue-select aktif (tidak disabled)');
}

/**
 * Memilih opsi pada vue-select (by Locator) hanya jika belum ada opsi terpilih.
 */
export async function selectVueLocatorIfEmpty(
  page: Page,
  container: Locator,
  targetText?: string
): Promise<string> {
  await container.waitFor({ state: 'visible', timeout: 15000 });
  const selected = container.locator('.vs__selected').first();
  if (await selected.isVisible().catch(() => false)) {
    const existing = (await selected.innerText()).trim();
    if (existing.length > 0) {
      return `${existing} (prefilled)`;
    }
  }
  return selectVueOptionLocator(page, container, targetText);
}

/**
 * Tutup popup SweetAlert2 ("OK" / "Tutup") jika muncul, lalu tunggu overlay benar-benar hilang.
 */
export async function dismissSwalOkIfVisible(
  page: Page,
  timeoutMs = 1000
): Promise<boolean> {
  const okBtn = page
    .locator('.swal2-container button.swal2-confirm >> visible=true')
    .first();

  const appeared = await okBtn
    .waitFor({ state: 'visible', timeout: timeoutMs })
    .then(() => true)
    .catch(() => false);

  if (!appeared) return false;

  await okBtn.click();
  await page
    .locator('.swal2-container')
    .first()
    .waitFor({ state: 'hidden', timeout: 5000 })
    .catch(() => {});
  await page.waitForTimeout(200);
  return true;
}

/**
 * Klik tombol yang membuka file dialog OS (`filechooser`) atau modal file upload.
 * Set `expectSwal = true` jika upload selalu memunculkan SweetAlert sukses ("OK") seperti Import Koordinat.
 */
export async function uploadViaButtonTrigger(
  page: Page,
  button: Locator,
  filePath: string,
  options?: { expectSwal?: boolean }
): Promise<void> {
  const swalTimeout = options?.expectSwal ? 10000 : 500;

  await button.waitFor({ state: 'visible', timeout: 15000 });
  await button.scrollIntoViewIfNeeded();

  const fileChooserPromise = page
    .waitForEvent('filechooser', { timeout: 3000 })
    .catch(() => null);

  await button.click();
  const fileChooser = await fileChooserPromise;

  if (fileChooser) {
    await fileChooser.setFiles(filePath);
    await dismissSwalOkIfVisible(page, swalTimeout);
    return;
  }

  // Fallback: jika klik tombol membuka Bootstrap modal yang berisi <input type="file">
  const modalFileInput = page
    .locator('.modal.show input[type="file"], [role="dialog"] input[type="file"]')
    .first();
  if (
    await modalFileInput
      .waitFor({ state: 'attached', timeout: 3000 })
      .then(() => true)
      .catch(() => false)
  ) {
    await modalFileInput.setInputFiles(filePath);
    await page.waitForTimeout(350);

    const submitModalBtn = page
      .locator('.modal.show button, [role="dialog"] button')
      .filter({ hasText: /Import|Unggah|Upload|Simpan|Proses/i })
      .first();
    if (await submitModalBtn.isVisible().catch(() => false)) {
      await submitModalBtn.click();
    }

    // Tunggu SweetAlert sukses ("Titik koordinat berhasil diimpor") muncul & tutup
    await dismissSwalOkIfVisible(page, options?.expectSwal ? 10000 : 5000);
    return;
  }

  throw new Error('Tidak ada filechooser maupun modal upload yang terbuka setelah klik tombol.');
}

/**
 * Klik tombol pindah tab di Penilai Pusat ("Selanjutnya" di Tab 1 atau "Tab Selanjutnya" di Tab 2-5),
 * konfirmasi modal "Ya, Simpan" + popup "OK", lalu tunggu elemen tab berikutnya visible.
 */
export async function clickNextTabByButton(
  page: Page,
  button: Locator,
  nextTabReadySelector: string
): Promise<void> {
  // Pengaman ekstra: pastikan tidak ada SweetAlert tersisa yang menghalangi klik
  await dismissSwalOkIfVisible(page, 300);

  await button.waitFor({ state: 'visible', timeout: 15000 });
  await button.scrollIntoViewIfNeeded();
  await button.click();

  const confirmBtn = page.getByRole('button', { name: /Ya,\s*Simpan/i }).first();
  const nextReady = page.locator(nextTabReadySelector).first();

  const modalWait = confirmBtn
    .waitFor({ state: 'visible', timeout: 6000 })
    .then(() => 'modal' as const)
    .catch(() => 'none' as const);
  const nextWait = nextReady
    .waitFor({ state: 'visible', timeout: 6000 })
    .then(() => 'next' as const)
    .catch(() => 'none' as const);

  const winner = await Promise.race([modalWait, nextWait]);

  if (winner === 'modal' || winner === 'none') {
    await confirmYaSimpanModal(page, 2500);
  }

  await nextReady.waitFor({ state: 'visible', timeout: 25000 });
}

/**
 * Klik "Tab Selanjutnya" (#btn_next), konfirmasi modal "Ya, Simpan" jika muncul,
 * lalu tunggu elemen pertama di tab berikutnya menjadi visible.
 */
export async function clickNextTab(
  page: Page,
  nextTabReadySelector: string
): Promise<void> {
  await page.locator('#btn_next').click();

  // Tunggu mana yang muncul lebih dulu: modal "Ya, Simpan" atau tab berikutnya
  const confirmBtn = page.getByRole('button', { name: /Ya,\s*Simpan/i }).first();
  const nextReady = page.locator(nextTabReadySelector).first();

  const modalWait = confirmBtn
    .waitFor({ state: 'visible', timeout: 6000 })
    .then(() => 'modal' as const)
    .catch(() => 'none' as const);
  const nextWait = nextReady
    .waitFor({ state: 'visible', timeout: 6000 })
    .then(() => 'next' as const)
    .catch(() => 'none' as const);

  const winner = await Promise.race([modalWait, nextWait]);

  if (winner === 'modal') {
    await confirmYaSimpanModal(page, 2000);
  } else if (winner === 'none') {
    // Cek sekali lagi kalau modal muncul sedikit lambat
    await confirmYaSimpanModal(page, 2000);
  }

  await nextReady.waitFor({ state: 'visible', timeout: 25000 });
}
