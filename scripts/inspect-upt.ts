import fs from 'node:fs';
import path from 'node:path';
import type { Page } from '@playwright/test';
import {
  PROFILE_DIR_PENILAI_UPT,
  PROFILE_DIR_VERIF_PUSAT,
  PROFILE_DIR_VERIF_UPT,
  PROJECT_ROOT,
  buildPenilaiUptFormUrl,
  buildRencanaAksiUptUrl,
  createPrompt,
  ensureLoggedInAndOnUrl,
  getCliArg,
  launchPersistentBrowser,
} from './lib/browser.ts';

const DUMP_DIR = path.join(PROJECT_ROOT, 'dom-dump-upt');

type UptInspectRole = 'verifikator-upt' | 'verifikator-pusat' | 'penilai-upt';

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

    const findSection = (el: Element): string => {
      let cur: Element | null = el.parentElement;
      for (let depth = 0; depth < 8 && cur; depth++) {
        const heading = cur.querySelector(
          ':scope > h1, :scope > h2, :scope > h3, :scope > h4, :scope > h5, :scope > h6, :scope > .card-header, :scope > .font-weight-bold, :scope > .fw-bold, :scope > strong'
        );
        if (heading && !heading.contains(el)) {
          const text = cleanText(heading.textContent);
          if (text && text.length > 1) return text;
        }
        cur = cur.parentElement;
      }
      return '';
    };

    const mainRoot = document.querySelector('main, .content, #app, form') || document.body;

    const formControls = Array.from(mainRoot.querySelectorAll('input, select, textarea'))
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
          section: findSection(el) || undefined,
          visible: isVisible(el),
          disabled: inputEl.disabled || undefined,
          readOnly: (inputEl as HTMLInputElement).readOnly || undefined,
          className: el.className?.toString() || undefined,
          attrs: getDataAttrs(el),
          options,
        };
      });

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
        section: findSection(el) || undefined,
        text: cleanText(el.textContent) || undefined,
        attrs: getDataAttrs(el),
      }));

    const buttons = Array.from(
      mainRoot.querySelectorAll('button, a.btn, [role="tab"], .nav-link, .accordion-button')
    )
      .filter((el) => isVisible(el))
      .map((el) => ({
        tag: el.tagName.toLowerCase(),
        type: el.getAttribute('type') || undefined,
        id: el.id || undefined,
        text: cleanText(el.textContent),
        section: findSection(el) || undefined,
        className: el.className?.toString() || undefined,
        disabled: (el as HTMLButtonElement).disabled || undefined,
        attrs: getDataAttrs(el),
      }));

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
          section: findSection(tbl) || undefined,
          className: tbl.className?.toString() || undefined,
          headers,
          rowCount: rows.length,
          sampleRows,
        };
      });

    const accordions = Array.from(
      mainRoot.querySelectorAll('.accordion-item, .card-header, [data-bs-toggle="collapse"]')
    )
      .filter((el) => isVisible(el))
      .slice(0, 10)
      .map((el) => ({
        tag: el.tagName.toLowerCase(),
        className: el.className?.toString() || undefined,
        text: cleanText(el.textContent),
        attrs: getDataAttrs(el),
      }));

    // Tangkap modal aktif kalau sedang terbuka (misal modal Import Titik)
    const modals = Array.from(
      document.querySelectorAll('.modal.show, [role="dialog"], .swal2-popup')
    )
      .filter((el) => isVisible(el))
      .map((m) => ({
        className: m.className?.toString() || undefined,
        text: cleanText(m.textContent),
        inputs: Array.from(m.querySelectorAll('input, select, textarea')).map((el) => ({
          tag: el.tagName.toLowerCase(),
          type: (el as HTMLInputElement).type || undefined,
          id: el.id || undefined,
          name: (el as HTMLInputElement).name || undefined,
          accept: (el as HTMLInputElement).accept || undefined,
        })),
        buttons: Array.from(m.querySelectorAll('button, a.btn')).map((b) => ({
          id: b.id || undefined,
          text: cleanText(b.textContent),
          className: b.className?.toString() || undefined,
        })),
      }));

    return {
      url: window.location.href,
      capturedAt: new Date().toISOString(),
      formControls,
      customWidgets,
      buttons,
      tables,
      accordions,
      modals: modals.length > 0 ? modals : undefined,
    };
  });

  fs.mkdirSync(DUMP_DIR, { recursive: true });
  const safeName = label.replace(/[^a-zA-Z0-9_-]/g, '_');
  const outPath = path.join(DUMP_DIR, `${safeName}.json`);
  fs.writeFileSync(outPath, JSON.stringify(snapshot, null, 2), 'utf8');
  return outPath;
}

function resolveRoleConfig(role: UptInspectRole) {
  const customUrl = getCliArg('url');
  const id = getCliArg('id');
  const penilaian = getCliArg('penilaian');
  const kkprl = getCliArg('kkprl');

  if (role === 'verifikator-upt') {
    return {
      title: 'VERIFIKATOR UPT — Tambah Rencana Aksi UPT',
      profileDir: PROFILE_DIR_VERIF_UPT,
      targetUrl: customUrl || buildRencanaAksiUptUrl(id),
      expectedSegment: '/rencana-aksi/upt/form',
      hints: [
        '1) verif-upt-form      (Halaman Tambah Rencana Aksi UPT)',
        '   (Kalau tombol search Nomor KKPRL buka modal/autofill, ketik snapshot lagi setelah klik search)',
      ],
    };
  }

  if (role === 'verifikator-pusat') {
    const idRencana = id || '91';
    return {
      title: 'VERIFIKATOR PUSAT — Detail Rencana Aksi UPT',
      profileDir: PROFILE_DIR_VERIF_PUSAT,
      targetUrl: customUrl || buildRencanaAksiUptUrl(idRencana),
      expectedSegment: '/rencana-aksi/upt/form',
      hints: [
        '1) verif-pusat-tab2    (Tab 2: Dokumen Persiapan)',
        '2) verif-pusat-tab3    (Tab 3: KAK & Desk Study)',
        '3) verif-pusat-import  (Opsional: buka modal Import Titik di Tab 3 biar kelihatan format header Excel-nya)',
      ],
    };
  }

  const idRencana = id || '84';
  return {
    title: 'PENILAI UPT — Detail Penilaian Pelaksanaan UPT',
    profileDir: PROFILE_DIR_PENILAI_UPT,
    targetUrl:
      customUrl ||
      buildPenilaiUptFormUrl(idRencana, {
        noKkprl: kkprl,
        idPelaksanaanPenilaian: penilaian,
      }),
    expectedSegment: '/penilaian-pelaksanaan/upt/form',
    hints: [
      'Cukup cek beberapa tab buat pastiin ID elemennya sama/beda dengan Penilai Pusat:',
      '1) penilai-upt-tab1    (Tab 1: Identitas)',
      '2) penilai-upt-tab2    (Tab 2: Kemajuan Perizinan)',
      '3) penilai-upt-tab3    (Tab 3: Kewajiban — buka accordion no. 1 dulu)',
      '4) penilai-upt-tab4    (Tab 4: Wawancara)',
      '5) penilai-upt-tab5    (Tab 5: Berita Acara)',
      '6) penilai-upt-tab6    (Tab 6: Finalisasi)',
    ],
  };
}

async function main() {
  const roleArg = (getCliArg('role', 'verifikator-upt') || 'verifikator-upt') as UptInspectRole;
  const validRoles: UptInspectRole[] = ['verifikator-upt', 'verifikator-pusat', 'penilai-upt'];

  if (!validRoles.includes(roleArg)) {
    console.error(`Role tidak dikenal: "${roleArg}". Pilih salah satu: ${validRoles.join(', ')}`);
    process.exit(1);
  }

  const cfg = resolveRoleConfig(roleArg);
  const { context, page } = await launchPersistentBrowser(cfg.profileDir);
  const rl = createPrompt();

  try {
    await ensureLoggedInAndOnUrl(page, cfg.targetUrl, cfg.expectedSegment);

    console.log('');
    console.log(`=== MODE INSPECT DOM — ${cfg.title} ===`);
    console.log(`Profile tersimpan di: ${path.basename(cfg.profileDir)}/`);
    console.log('Snapshot yang disarankan:');
    for (const h of cfg.hints) console.log(`  ${h}`);
    console.log('Ketik "done" kalau sudah selesai.');
    console.log('');

    while (true) {
      const answer = (
        await rl.question('Nama snapshot (atau "done"): ').catch(() => '')
      ).trim();
      if (!answer || answer.toLowerCase() === 'done' || answer.toLowerCase() === 'exit') {
        break;
      }

      const filePath = await dumpPageDom(page, answer);
      console.log(`[saved] ${path.relative(PROJECT_ROOT, filePath)}`);
    }
  } finally {
    rl.close();
    await context.close();
    console.log(`Selesai! Session tersimpan di ${path.basename(cfg.profileDir)}/`);
  }
}

main().catch((err) => {
  console.error('[error]', err);
  process.exit(1);
});
