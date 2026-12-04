/**
 * Print the game-maker coverage scoreboard (src/server/AgentV3/gameCoverage.ts): how many of the fifty canonical games get a
 * starter, a rules engine or a genre kit, and which ones the builder still has to improvise. Planning only — no build runs.
 *
 *   npm run game:coverage
 */
import { CANONICAL_GAMES, coverageBoard, coverageSummary } from '../src/server/AgentV3/gameCoverage';
import { buildGenreSpec } from '../src/server/AgentV3/genreRegistry';
import { genreBotFor } from '../src/server/AgentV3/genrePlaytestBot';

const board = coverageBoard();
console.log(coverageSummary(board));
console.log('');
for (const [i, r] of board.entries()) {
  const g = CANONICAL_GAMES[i];
  // The genre FAMILY from the one genre spec (P1b): a finer name than the contract's genre (fps, rhythm, voxel …).
  const family = buildGenreSpec(g.prompt).family;
  // The genre playtest bot for that family (P2): which scripted bot would play it, or none yet.
  const bot = genreBotFor(family) ? 'bot' : '-';
  console.log(`${r.coverage.padEnd(10)} ${r.id.padEnd(18)} ${r.genre.padEnd(10)} ${family.padEnd(18)} ${bot.padEnd(4)} ${r.places.join('+').padEnd(16)} ${g.note ?? ''}`);
}
