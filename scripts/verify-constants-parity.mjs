import { readFile } from 'node:fs/promises';

const [constants, thai] = await Promise.all([
  readFile(new URL('../shared/game-config/snooker-constants.json', import.meta.url), 'utf8').then(JSON.parse),
  readFile(new URL('../shared/game-config/i18n-th.json', import.meta.url), 'utf8').then(JSON.parse)
]);

const checks = [
  ['playingWidthM', constants.table.playingWidthM === 1.778],
  ['playingLengthM', constants.table.playingLengthM === 3.569],
  ['ballRadiusM', constants.ball.radiusM === 0.02625],
  ['fixedTimestepSeconds', constants.physics.fixedTimestepSeconds === 1 / 120],
  ['thaiDefaultLanguage', thai.language === 'th']
];

const failures = checks.filter(([, passed]) => !passed).map(([name]) => name);
if (failures.length > 0) {
  console.error(`Parity verification failed: ${failures.join(', ')}`);
  process.exit(1);
}

console.log(`Parity verified: ${checks.map(([name]) => name).join(', ')}`);
