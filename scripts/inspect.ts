import fs from 'node:fs';
import path from 'node:path';
import type { Page } from '@playwright/test';
import {
  PROJECT_ROOT,
  createPrompt,
  ensureLoggedInAndOnForm,
  getCliArg,
  launchPersistentBrowser,
} from './lib/browser.ts';

const DUMP_DIR = path.join(PROJECT_ROOT, 'dom-dump');

async function dumpPageDom(page: Page, label: string): Promise<string> {
  const snapshot = await page.evaluate(() => {
    const cleanText = (s: string | null | undefined) =>
      (s || '').replace(/\s+/g, ' ').trim().slice(0, 160);

    const isVisible = (el: Element) => {
      const style = window.getComputedStyle(el);
      if (style.display === 'none' || style.visibility === 'hidden' || style.opacity === '0') {
        return false;
      }
      const rect = el.getBoundingClientRect();
      return rect.width > 0 && rect.height > 0;
    };

    const getDataAttrs = (el: Element) => {
      const out: Record<string, string> = {};
      for (const attr of Array.from(el.attributes)) {
        if (attr.name.startsWith('data-') || attr.name.startsWith('aria-') || attr.name === 'role') {
          out[attr.name] = attr.value;
        }
      }
      return out;
    };

    const findLabel = (el: Element): string => {
      const id = el.getAttribute('id');
      if (id) {
        const forLabel = document.querySelector(`label[for="${CSS.escape(id)}"]`);
        if (forLabel) return cleanText(forLabel.textContent);
      }
      const wrappingLabel = el.closest('label');
      if (wrappingLabel) return cleanText(wrappingLabel.textContent);

      // Cari label di container terdekat (row / col / form-group / div wrapper)
      let parent: Element | null = el.parentElement;
      for (let depth = 0; depth < 4 && parent; depth++) {
        const lbl = parent.querySelector(':scope > label, :scope > .form-label, :scope > div > label');
        if (lbl && !lbl.contains(el)) {
          const text = cleanText(lbl.textContent);
          if (text) return text;
        }
        const prev = parent.previousElementSibling;
        if (prev && (prev.tagName === 'LABEL' || prev.querySelector('label'))) {
          const text = cleanText(prev.textContent);
          if (text) return text;
        }
        parent = parent.parentElement;
      }
      return '';
    };

    const mainRoot = document.querySelector('main, .content, #app, form') || document.body;

    // 1. Tabs
    const tabs = Array.from(
      mainRoot.querySelectorAll('[role="tab"], .nav-link, .nav-tabs button, .nav-tabs a, .tab-item, button')
    )
      .filter((el) => {
        const t = cleanText(el.textContent);
        return (
          /Identitas|Kemajuan Perizinan|Realisasi Pemanfaatan|Pemenuhan Kewajiban/i.test(t) &&
          t.length < 60
        );
      })
      .map((el) => ({
        tag: el.tagName.toLowerCase(),
        text: cleanText(el.textContent),
        id: el.id || undefined,
        className: el.className?.toString() || undefined,
        attrs: getDataAttrs(el),
      }));

    // 2. Inputs, Selects, Textareas
    const formControls = Array.from(
      mainRoot.querySelectorAll('input, select, textarea')
    ).map((el, idx) => {
      const inputEl = el as HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement;
      const options =
        el.tagName === 'SELECT'
          ? Array.from((el as HTMLSelectElement).options).map((o) => ({
              value: o.value,
              text: cleanText(o.textContent),
            }))
          : undefined;

      return {
        index: idx,
        tag: el.tagName.toLowerCase(),
        type: (inputEl as HTMLInputElement).type || undefined,
        id: el.id || undefined,
        name: inputEl.name || undefined,
        placeholder: (inputEl as HTMLInputElement).placeholder || undefined,
        value: inputEl.type === 'file' ? undefined : inputEl.value || undefined,
        accept: (inputEl as HTMLInputElement).accept || undefined,
        label: findLabel(el) || undefined,
        visible: isVisible(el),
        disabled: inputEl.disabled || undefined,
        className: el.className?.toString() || undefined,
        attrs: getDataAttrs(el),
        options,
      };
    });

    // 3. Rich Text Editors & Custom Dropdowns
    const customWidgets = Array.from(
      mainRoot.querySelectorAll(
        '[contenteditable="true"], .ck-editor__editable, .v-select, .vs__dropdown-toggle, .multiselect, .select2, [role="combobox"], .react-select__control, .ant-select'
      )
    ).map((el) => ({
      tag: el.tagName.toLowerCase(),
      id: el.id || undefined,
      className: el.className?.toString() || undefined,
      label: findLabel(el) || undefined,
      text: cleanText(el.textContent) || undefined,
      visible: isVisible(el),
      attrs: getDataAttrs(el),
    }));

    // 4. Buttons
    const buttons = Array.from(
      mainRoot.querySelectorAll('button, input[type="submit"], a.btn')
    )
      .filter((el) => isVisible(el))
      .map((el) => ({
        tag: el.tagName.toLowerCase(),
        type: el.getAttribute('type') || undefined,
        id: el.id || undefined,
        text: cleanText(el.textContent || (el as HTMLInputElement).value),
        className: el.className?.toString() || undefined,
        disabled: (el as HTMLButtonElement).disabled || undefined,
        attrs: getDataAttrs(el),
      }));

    // 5. Headings & section markers (berguna buat Tab 4 pagination & judul kewajiban)
    const headings = Array.from(
      mainRoot.querySelectorAll('h1, h2, h3, h4, h5, h6, .card-title, p, span')
    )
      .filter((el) => {
        if (!isVisible(el)) return false;
        const t = cleanText(el.textContent);
        return (
          /^\d+\.\s+/.test(t) ||
          /\(\d+\/\d+\s+halaman\)/i.test(t) ||
          /^[a-z]\.\s+/i.test(t) ||
          /Identitas Pemegang|Identitas Penanggung|Kemajuan Perizinan|Realisasi Pemanfaatan|Pemenuhan Kewajiban/i.test(
            t
          )
        );
      })
      .map((el) => ({
        tag: el.tagName.toLowerCase(),
        text: cleanText(el.textContent),
        className: el.className?.toString() || undefined,
      }));

    return {
      url: window.location.href,
      capturedAt: new Date().toISOString(),
      tabs,
      headings,
      formControls,
      customWidgets,
      buttons,
    };
  });

  fs.mkdirSync(DUMP_DIR, { recursive: true });
  const safeName = label.replace(/[^a-zA-Z0-9_-]/g, '_');
  const outPath = path.join(DUMP_DIR, `${safeName}.json`);
  fs.writeFileSync(outPath, JSON.stringify(snapshot, null, 2), 'utf8');
  return outPath;
}

async function main() {
  const idRencanaAksi = getCliArg('id', '53')!;
  const { context, page } = await launchPersistentBrowser();
  const rl = createPrompt();

  try {
    await ensureLoggedInAndOnForm(page, idRencanaAksi);

    console.log('');
    console.log('=== MODE INSPECT DOM ===');
    console.log('Buka tab/kondisi yang mau direkam di browser, lalu ketik nama snapshot di sini:');
    console.log('Contoh urutan yang disarankan:');
    console.log('  1) tab1            (posisi Tab 1 Identitas)');
    console.log('  2) tab2-sudah      (Tab 2, pilih "Sudah")');
    console.log('  3) tab2-belum      (Tab 2, pilih "Belum Terbit")');
    console.log('  4) tab3-ya         (Tab 3, pilih Pertambangan = "Ya" biar field VMS kelihatan)');
    console.log('  5) tab4-p1         (Tab 4 halaman 1)');
    console.log('  6) tab4-p18        (Tab 4 halaman 18 biar tombol Simpan kelihatan)');
    console.log('Ketik "done" kalau sudah selesai.');
    console.log('');

    while (true) {
      const answer = (await rl.question('Nama snapshot (atau "done"): ')).trim();
      if (!answer || answer.toLowerCase() === 'done' || answer.toLowerCase() === 'exit') {
        break;
      }

      const filePath = await dumpPageDom(page, answer);
      console.log(`[saved] ${path.relative(PROJECT_ROOT, filePath)}`);
    }
  } finally {
    rl.close();
    await context.close();
    console.log('Selesai! Session login tersimpan di .browser-profile/');
  }
}

main().catch((err) => {
  console.error('[error]', err);
  process.exit(1);
});
