import { PROFILE_DIR_PUSAT, buildPusatFormUrl } from './lib/browser.ts';
import { parsePenilaiConfigFromCli, runPenilaiForm } from './lib/penilai-runner.ts';

async function main() {
  const config = parsePenilaiConfigFromCli();
  const targetUrl =
    config.customUrl || buildPusatFormUrl(config.idRencanaAksi, config.idPelaksanaanPenilaian);

  await runPenilaiForm({
    roleLabel: 'Penilai Pusat',
    profileDir: PROFILE_DIR_PUSAT,
    targetUrl,
    expectedPathSegment: '/pusat/form',
    kewajibanPrefix: 'kewajiban-pusat-',
    config,
  });
}

main();
