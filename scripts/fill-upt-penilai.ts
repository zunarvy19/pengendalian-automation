import {
  PROFILE_DIR_PENILAI_UPT,
  buildPenilaiUptFormUrl,
  getCliArg,
} from './lib/browser.ts';
import { parsePenilaiConfigFromCli, runPenilaiForm } from './lib/penilai-runner.ts';

async function main() {
  const config = parsePenilaiConfigFromCli({
    idRencanaAksi: '84',
    idPelaksanaanPenilaian: undefined,
  });
  const noKkprl = getCliArg('kkprl');

  const targetUrl =
    config.customUrl ||
    buildPenilaiUptFormUrl(config.idRencanaAksi, {
      noKkprl,
      idPelaksanaanPenilaian: config.idPelaksanaanPenilaian,
    });

  await runPenilaiForm({
    roleLabel: 'Penilai UPT',
    profileDir: PROFILE_DIR_PENILAI_UPT,
    targetUrl,
    expectedPathSegment: '/penilaian-pelaksanaan/upt/form',
    kewajibanPrefix: 'kewajiban-upt-',
    config,
  });
}

main();
