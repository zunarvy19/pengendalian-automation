import fs from 'node:fs';
import path from 'node:path';
import type { Page } from '@playwright/test';
import {
  PROFILE_DIR_PUSAT,
  PROJECT_ROOT,
  buildPusatFormUrl,
  createPrompt,
  ensureLoggedInAndOnUrl,
  getCliArg,
  launchPersistentBrowser,
} from './lib/browser.ts';

const DUMP_DIR = path.join(PROJECT_ROOT, 'dom-dump-pusat');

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

    // Hanya ambil kontrol yang visible (plus input file meski hidden!) supaya dump ringkas & jelas
    const formControls = Array.from(
      mainRoot.querySelectorAll('input, select, textarea')
    )
      .filter((el) => isVisible(el) || (el as HTMLInputElement).type === 'file')
      .map((el, idx) => {
        const inputEl = el as HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement;
        const options =
          el.tagName === 'SELECT'
            ? Array.from((el as HTMLSelectElement).options)
                .slice(0, 15)
                .map((o) => ({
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
          checked:
            inputEl.type === 'radio' || inputEl.type === 'checkbox'
              ? (inputEl as HTMLInputElement).checked
              : undefined,
          accept: (inputEl as HTMLInputElement).accept || undefined,
          label: findLabel(el) || undefined,
          visible: isVisible(el),
          disabled: inputEl.disabled || undefined,
          readOnly: (inputEl as HTMLInputElement).readOnly || undefined,
          className: el.className?.toString() || undefined,
          attrs: getDataAttrs(el),
          options,
        };
      });

    // Custom widgets (vue-select, CKEditor, combobox) yang visible
    const customWidgets = Array.from(
      mainRoot.querySelectorAll(
        '[contenteditable="true"], .ck-editor__editable, .v-select, .vs__dropdown-toggle, [role="combobox"]'
      )
    )
      .filter((el) => isVisible(el))
      .map((el) => ({
        tag: el.tagName.toLowerCase(),
        id: el.id || undefined,
        className: el.className?.toString() || undefined,
        label: findLabel(el) || undefined,
        text: cleanText(el.textContent) || undefined,
        attrs: getDataAttrs(el),
      }));

    // Buttons & nav tabs yang visible
    const buttons = Array.from(
      mainRoot.querySelectorAll('button, a.btn, [role="tab"], .nav-link, .accordion-button')
    )
      .filter((el) => isVisible(el))
      .map((el) => ({
        tag: el.tagName.toLowerCase(),
        type: el.getAttribute('type') || undefined,
        id: el.id || undefined,
        text: cleanText(el.textContent),
        className: el.className?.toString() || undefined,
        disabled: (el as HTMLButtonElement).disabled || undefined,
        attrs: getDataAttrs(el),
      }));

    // Info tabel (berguna untuk Tab 4 Wawancara & Tab 1/2 Koordinat)
    const tables = Array.from(mainRoot.querySelectorAll('table'))
      .filter((el) => isVisible(el))
      .map((tbl) => {
        const headers = Array.from(tbl.querySelectorAll('thead th')).map((th) =>
          cleanText(th.textContent)
        );
        const rows = Array.from(tbl.querySelectorAll('tbody tr'));
        const sampleRows = rows.slice(0, 3).map((tr) => ({
          cells: Array.from(tr.querySelectorAll('td')).map((td) => ({
            text: cleanText(td.textContent),
            controls: Array.from(td.querySelectorAll('input, select, textarea, .v-select')).map(
              (c) => ({
                tag: c.tagName.toLowerCase(),
                id: c.id || undefined,
                name: (c as HTMLInputElement).name || undefined,
                className: c.className?.toString() || undefined,
              })
            ),
          })),
        }));
        return {
          className: tbl.className?.toString() || undefined,
          headers,
          rowCount: rows.length,
          sampleRows,
        };
      });

    // Accordion items (berguna untuk Tab 3 Kewajiban)
    const accordions = Array.from(
      mainRoot.querySelectorAll('.accordion-item, .card-header, [data-bs-toggle="collapse"]')
    )
      .filter((el) => isVisible(el))
      .slice(0, 5)
      .map((el) => ({
        tag: el.tagName.toLowerCase(),
        className: el.className?.toString() || undefined,
        text: cleanText(el.textContent),
        attrs: getDataAttrs(el),
      }));

    return {
      url: window.location.href,
      capturedAt: new Date().toISOString(),
      formControls,
      customWidgets,
      buttons,
      tables,
      accordions,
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
  const idPenilaian = getCliArg('penilaian', '17');
  const customUrl = getCliArg('url');
  const targetUrl = customUrl || buildPusatFormUrl(idRencanaAksi, idPenilaian);

  const { context, page } = await launchPersistentBrowser(PROFILE_DIR_PUSAT);
  const rl = createPrompt();

  try {
    await ensureLoggedInAndOnUrl(page, targetUrl, '/pusat/form');

    console.log('');
    console.log('=== MODE INSPECT DOM — PENILAI PUSAT ===');
    console.log('Profile tersimpan terpisah di .browser-profile-pusat/');
    console.log('Urutan snapshot yang disarankan:');
    console.log('  1) tab1            (Tab 1 Identitas)');
    console.log('  2) tab2            (Tab 2 Kemajuan Perizinan — klik "+ Tambah Perizinan" dulu biar kelihatan struktur 2 card)');
    console.log('  3) tab3            (Tab 3 Kewajiban — buka accordion no. 1 dulu biar radio & catatan kelihatan)');
    console.log('  4) tab4-pu         (Tab 4 Wawancara > sub-tab Pelaku Usaha)');
    console.log('  5) tab4-masy       (Tab 4 Wawancara > sub-tab Masyarakat)');
    console.log('  6) tab5            (Tab 5 Berita Acara — klik "+ Tambah Penandatangan" dulu biar kelihatan 2 penandatangan)');
    console.log('  7) tab6            (Tab 6 Finalisasi — klik "Patuh dengan Catatan" dulu biar field Indikasi Pelanggaran kelihatan)');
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
    console.log('Selesai! Session Penilai Pusat tersimpan di .browser-profile-pusat/');
  }
}

main().catch((err) => {
  console.error('[error]', err);
  process.exit(1);
});
