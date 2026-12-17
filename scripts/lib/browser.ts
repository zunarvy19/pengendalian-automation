import path from 'node:path';
import readline from 'node:readline/promises';
import { stdin as input, stdout as output } from 'node:process';
import { chromium } from '@playwright/test';
import type { BrowserContext, Page } from '@playwright/test';

export const PROJECT_ROOT = path.resolve(import.meta.dirname, '..', '..');
export const PROFILE_DIR = path.join(PROJECT_ROOT, '.browser-profile');
export const PROFILE_DIR_PUSAT = path.join(PROJECT_ROOT, '.browser-profile-pusat');
export const PROFILE_DIR_VERIF_UPT = path.join(PROJECT_ROOT, '.browser-profile-verifikator-upt');
export const PROFILE_DIR_VERIF_PUSAT = path.join(PROJECT_ROOT, '.browser-profile-verifikator-pusat');
export const PROFILE_DIR_PENILAI_UPT = path.join(PROJECT_ROOT, '.browser-profile-penilai-upt');
export const BASE_URL = 'https://esea-pengendalian.mtg.co.id';

export function buildFormUrl(
  idRencanaAksi: string | number,
  opts?: { noKkprl?: string; idPersiapanPenilaian?: string | number }
): string {
  const params = new URLSearchParams({ id_rencana_aksi: String(idRencanaAksi) });
  if (opts?.noKkprl) params.set('no_kkprl', opts.noKkprl);
  if (opts?.idPersiapanPenilaian) {
    params.set('id_persiapan_penilaian', String(opts.idPersiapanPenilaian));
  }
  return `${BASE_URL}/app/penilaian-pelaksanaan/pelaku-usaha/form?${params.toString()}`;
}

export function buildPusatFormUrl(
  idRencanaAksi: string | number,
  idPelaksanaanPenilaian?: string | number
): string {
  const base = `${BASE_URL}/app/penilaian-pelaksanaan/pusat/form/${idRencanaAksi}`;
  return idPelaksanaanPenilaian
    ? `${base}?id_pelaksanaan_penilaian=${idPelaksanaanPenilaian}`
    : base;
}

export function buildRencanaAksiUptUrl(idRencanaAksi?: string | number): string {
  return idRencanaAksi
    ? `${BASE_URL}/app/rencana-aksi/upt/form/${idRencanaAksi}`
    : `${BASE_URL}/app/rencana-aksi/upt/form`;
}

export function buildPenilaiUptFormUrl(
  idRencanaAksi: string | number,
  opts?: { noKkprl?: string; idPelaksanaanPenilaian?: string | number }
): string {
  const base = `${BASE_URL}/app/penilaian-pelaksanaan/upt/form/${idRencanaAksi}`;
  const params = new URLSearchParams();
  if (opts?.noKkprl) params.set('no_kkprl', opts.noKkprl);
  if (opts?.idPelaksanaanPenilaian) {
    params.set('id_pelaksanaan_penilaian', String(opts.idPelaksanaanPenilaian));
  }
  const qs = params.toString();
  return qs ? `${base}?${qs}` : base;
}

export function getCliArg(name: string, fallback?: string): string | undefined {
  const prefix = `--${name}=`;
  const found = process.argv.slice(2).find((arg) => arg.startsWith(prefix));
  if (found) return found.slice(prefix.length);
  return fallback;
}

export async function launchPersistentBrowser(
  profileDir: string = PROFILE_DIR,
  opts?: { headless?: boolean }
): Promise<{
  context: BrowserContext;
  page: Page;
}> {
  const headless = opts?.headless ?? false;
  const context = await chromium.launchPersistentContext(profileDir, {
    headless,
    viewport: headless ? { width: 1440, height: 900 } : null,
    args: headless ? [] : ['--start-maximized'],
  });

  const existingPages = context.pages();
  const page = existingPages.length > 0 ? existingPages[0] : await context.newPage();
  return { context, page };
}

export async function handleSwastaModal(page: Page): Promise<void> {
  // Tunggu sebentar jika ada modal pemilihan role/jenis pelaku usaha ("Swasta") setelah login
  const swastaTarget = page
    .locator(
      '.modal.show button:has-text("Swasta"), .modal.show a:has-text("Swasta"), .modal.show label:has-text("Swasta"), .modal.show [role="button"]:has-text("Swasta"), [role="dialog"] button:has-text("Swasta"), [role="dialog"] label:has-text("Swasta"), .swal2-container button:has-text("Swasta")'
    )
    .first();

  try {
    await swastaTarget.waitFor({ state: 'visible', timeout: 2500 });
    console.log('[modal] Modal pilihan "Swasta" terdeteksi, mengklik "Swasta"...');
    await swastaTarget.click();
    await page.waitForTimeout(500);

    // Jika pilihan Swasta berupa radio/card dan masih ada tombol konfirmasi di modal
    const confirmBtn = page
      .locator(
        '.modal.show button:has-text("Pilih"), .modal.show button:has-text("Lanjut"), .modal.show button:has-text("Simpan"), .modal.show button:has-text("OK"), [role="dialog"] button:has-text("Pilih"), [role="dialog"] button:has-text("Lanjut")'
      )
      .first();
    if (await confirmBtn.isVisible().catch(() => false)) {
      console.log('[modal] Mengklik tombol konfirmasi modal...');
      await confirmBtn.click();
      await page.waitForTimeout(500);
    }
  } catch {
    // Tidak ada modal Swasta yang muncul, lanjut normal
  }
}

export async function ensureLoggedInAndOnForm(
  page: Page,
  idRencanaAksi: string | number,
  opts?: { noKkprl?: string; idPersiapanPenilaian?: string | number; customUrl?: string }
): Promise<void> {
  const targetUrl = opts?.customUrl || buildFormUrl(idRencanaAksi, opts);
  console.log(`[nav] Membuka ${targetUrl}`);
  await page.goto(targetUrl, { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(1500);

  await handleSwastaModal(page);

  const isOnForm = () => page.url().includes('/pelaku-usaha/form');

  if (!isOnForm()) {
    console.log('');
    console.log('==============================================================');
    console.log('Session belum login / expired.');
    console.log('Silakan login manual di browser (email, password, CAPTCHA, OTP).');
    console.log('Script otomatis lanjut begitu halaman masuk ke /app/...');
    console.log('==============================================================');
    console.log('');

    // Tunggu sampai URL masuk area /app/ (bukan halaman login)
    await page.waitForURL(
      (url) => url.pathname.startsWith('/app/') && !url.pathname.includes('login'),
      { timeout: 0 }
    );

    await page.waitForTimeout(1000);
    await handleSwastaModal(page);

    if (!isOnForm()) {
      console.log(`[nav] Login berhasil! Mengarahkan ke ${targetUrl}`);
      await page.goto(targetUrl, { waitUntil: 'domcontentloaded' });
      await page.waitForTimeout(1000);
      await handleSwastaModal(page);
    }
  }

  await page.waitForLoadState('networkidle').catch(() => {});
  console.log(`[ok] Halaman form siap: ${page.url()}`);
}

export async function ensureLoggedInAndOnUrl(
  page: Page,
  targetUrl: string,
  expectedPathSegment: string
): Promise<void> {
  console.log(`[nav] Membuka ${targetUrl}`);
  await page.goto(targetUrl, { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(1500);

  const isOnTarget = () => page.url().includes(expectedPathSegment);

  if (!isOnTarget()) {
    console.log('');
    console.log('==============================================================');
    console.log('Session belum login / expired.');
    console.log('Silakan login manual di browser (email, password, CAPTCHA, OTP).');
    console.log('Script otomatis lanjut begitu halaman masuk ke /app/...');
    console.log('==============================================================');
    console.log('');

    await page.waitForURL(
      (url) => url.pathname.startsWith('/app/') && !url.pathname.includes('login'),
      { timeout: 0 }
    );

    await page.waitForTimeout(1000);

    if (!isOnTarget()) {
      console.log(`[nav] Login berhasil! Mengarahkan ke ${targetUrl}`);
      await page.goto(targetUrl, { waitUntil: 'domcontentloaded' });
      await page.waitForTimeout(1000);
    }
  }

  await page.waitForLoadState('networkidle').catch(() => {});
  console.log(`[ok] Halaman siap: ${page.url()}`);
}

export function createPrompt() {
  return readline.createInterface({ input, output });
}
