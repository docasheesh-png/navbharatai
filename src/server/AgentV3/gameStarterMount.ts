// ▶️ THE READY STARTER PLAYS FROM THE FIRST PREVIEW (owner priority 3a, 2026-12-05). The wave-1 starters (platformer, 2D runner,
// puzzle pack, rhythm, idle, zombie-wave arena, football, basketball, physics sandbox) were written to disk by the seed, but
// src/App.tsx still showed the "Hello World" starter until the builder mounted them — a weak builder often never did. The
// platform now mounts the ONE starter the seed laid down in src/App.tsx itself, the way the open-world starter is mounted,
// and only while src/App.tsx is still our untouched starter. Kill switch: AGENTV3_GAME_STARTER_AUTOMOUNT=off.
import { isOurStarterFile, starterTemplates } from './starterFragment';

export type StarterMountId =
  | 'platformer' | 'runner2d' | 'rhythm' | 'idle' | 'quiz' | 'spaceshooter' | 'archery' | 'farming' | 'hideseek'
  | 'sudoku' | '2048' | 'tetris' | 'snake' | 'flappy' | 'breakout'
  | 'zombie' | 'football' | 'basketball' | 'cricket' | 'physics' | 'horror' | 'busdriving' | 'trainsim' | 'flightsim' | 'voxel' | 'rts'
  | 'fighting' | 'towerdefense' | 'boardtable' | 'custom';

/** Default ON; only the exact word "off" switches it off. PURE (reads env). */
export function gameStarterAutoMountEnabled(env: Record<string, string | undefined> = process.env): boolean {
  return String(env.AGENTV3_GAME_STARTER_AUTOMOUNT ?? '').trim().toLowerCase() !== 'off';
}

interface FlatStarter { kind: 'flat'; path: string; mount: string; label: string }
interface ReactStarter { kind: 'react'; path: string; component: string; label: string }
type StarterEntry = FlatStarter | ReactStarter;

const PUZZLE_IDS = ['sudoku', '2048', 'tetris', 'snake', 'flappy', 'breakout'] as const;

/** Where each starter lives in the user's project and how it is put on screen (its own recipe instructions say the same). */
export const STARTER_MOUNTS: Readonly<Record<StarterMountId, StarterEntry>> = {
  platformer: { kind: 'flat', path: 'src/game/2d/PlatformerGame.ts', mount: 'mountPlatformerGame', label: 'platformer' },
  runner2d: { kind: 'flat', path: 'src/game/runner2d/Runner2DGame.ts', mount: 'mountRunner2DGame', label: '2D runner' },
  spaceshooter: { kind: 'flat', path: 'src/game/spaceshooter/SpaceShooterGame.ts', mount: 'mountSpaceShooterGame', label: 'space shooter' },
  archery: { kind: 'flat', path: 'src/game/archery/ArcheryGame.ts', mount: 'mountArcheryGame', label: 'archery' },
  hideseek: { kind: 'flat', path: 'src/game/hideseek/HideSeekGame.ts', mount: 'mountHideSeekGame', label: 'hide and seek' },
  rhythm: { kind: 'flat', path: 'src/game/rhythm/RhythmGame.ts', mount: 'mountRhythmGame', label: 'rhythm' },
  idle: { kind: 'flat', path: 'src/game/idle/IdleGame.ts', mount: 'mountIdleGame', label: 'idle' },
  quiz: { kind: 'flat', path: 'src/game/quiz/QuizGame.ts', mount: 'mountQuizGame', label: 'quiz' },
  farming: { kind: 'flat', path: 'src/game/farming/FarmingGame.ts', mount: 'mountFarmingGame', label: 'farming' },
  sudoku: { kind: 'flat', path: 'src/game/puzzle/sudoku.ts', mount: 'mountSudokuGame', label: 'Sudoku' },
  '2048': { kind: 'flat', path: 'src/game/puzzle/g2048.ts', mount: 'mountGame2048', label: '2048' },
  tetris: { kind: 'flat', path: 'src/game/puzzle/tetris.ts', mount: 'mountTetrisGame', label: 'Tetris' },
  snake: { kind: 'flat', path: 'src/game/puzzle/snake.ts', mount: 'mountSnakeGame', label: 'Snake' },
  flappy: { kind: 'flat', path: 'src/game/puzzle/flappy.ts', mount: 'mountFlappyGame', label: 'Flappy' },
  breakout: { kind: 'flat', path: 'src/game/puzzle/breakout.ts', mount: 'mountBreakoutGame', label: 'Breakout' },
  zombie: { kind: 'react', path: 'src/game/ZombieWavesGame.tsx', component: 'ZombieWavesGame', label: 'zombie-wave arena' },
  football: { kind: 'react', path: 'src/game/FootballGame.tsx', component: 'FootballGame', label: '3D football' },
  basketball: { kind: 'react', path: 'src/game/BasketballGame.tsx', component: 'BasketballGame', label: '3D basketball' },
  cricket: { kind: 'react', path: 'src/game/CricketGame.tsx', component: 'CricketGame', label: '3D cricket' },
  physics: { kind: 'react', path: 'src/game/PhysicsSandboxGame.tsx', component: 'PhysicsSandboxGame', label: 'physics sandbox' },
  horror: { kind: 'react', path: 'src/game/HorrorGame.tsx', component: 'HorrorGame', label: 'horror house' },
  trainsim: { kind: 'react', path: 'src/game/TrainSimGame.tsx', component: 'TrainSimGame', label: 'train simulator' },
  busdriving: { kind: 'react', path: 'src/game/BusDrivingGame.tsx', component: 'BusDrivingGame', label: 'bus driving simulator' },
  flightsim: { kind: 'react', path: 'src/game/FlightSimGame.tsx', component: 'FlightSimGame', label: 'flight simulator' },
  voxel: { kind: 'react', path: 'src/game/VoxelGame.tsx', component: 'VoxelGame', label: 'voxel sandbox' },
  rts: { kind: 'react', path: 'src/game/RtsGame.tsx', component: 'RtsGame', label: 'RTS' },
  fighting: { kind: 'flat', path: 'src/game/fighting/FightingGame.ts', mount: 'mountFightingGame', label: 'fighting' },
  towerdefense: { kind: 'flat', path: 'src/game/towerdefense/TowerDefenseGame.ts', mount: 'mountTowerDefenseGame', label: 'tower defense' },
  boardtable: { kind: 'flat', path: 'src/game/board/BoardTableGame.ts', mount: 'mountBoardTableGame', label: 'board table' },
  custom: { kind: 'flat', path: 'src/game/custom/CustomGame.ts', mount: 'mountCustomGame', label: 'custom game' },
};

/** The starters the seed asked its recipes to write for this request, read from the same recipe inputs the seed dispatches. PURE. */
export function starterMountsFromRecipeInputs(inputs: ReadonlyArray<Record<string, unknown> | undefined>): StarterMountId[] {
  const out: StarterMountId[] = [];
  const add = (id: StarterMountId) => { if (!out.includes(id)) out.push(id); };
  for (const input of inputs) {
    if (!input) continue;
    // The open-world starter mounts itself; a plan that carries it is not ours to mount over.
    if (input.mount === true) return [];
    if (input.platformerStarter === true) add('platformer');
    if (input.runner2DStarter === true) add('runner2d');
    if (input.spaceShooterStarter === true) add('spaceshooter');
    if (input.archeryStarter === true) add('archery');
    if (input.hideSeekStarter === true) add('hideseek');
    if (input.rhythmStarter === true) add('rhythm');
    if (input.idleStarter === true) add('idle');
    if (input.quizStarter === true) add('quiz');
    if (input.farmingStarter === true) add('farming');
    if (Array.isArray(input.puzzleStarters)) for (const p of input.puzzleStarters) if ((PUZZLE_IDS as readonly string[]).includes(String(p))) add(String(p) as StarterMountId);
    if (input.zombieWavesStarter === true) add('zombie');
    if (input.footballStarter === true) add('football');
    if (input.basketballStarter === true) add('basketball');
    if (input.cricketStarter === true) add('cricket');
    if (input.physicsSandboxStarter === true) add('physics');
    if (input.horrorStarter === true) add('horror');
    if (input.trainSimStarter === true) add('trainsim');
    if (input.busDrivingStarter === true) add('busdriving');
    if (input.flightSimStarter === true) add('flightsim');
    if (input.voxelStarter === true) add('voxel');
    if (input.rtsStarter === true) add('rts');
    if (input.fightingStarter === true) add('fighting');
    if (input.towerDefenseStarter === true) add('towerdefense');
    if (input.boardTableStarter === true) add('boardtable');
    if (input.customStarter === true) add('custom');
  }
  return out;
}

/** The shell modules that are ready starters of another kind (the racing road, the 3D lane runner). */
const SHELL_STARTER_MODULES = ['racingroadgame', 'lanerunnergame'];

/**
 * ONE STARTER PER GAME: exactly one starter the seed asked for, and no other kind's ready starter module in the shell.
 * A plain puzzle request gets sudoku, 2048 and tetris "to pick from" — several, so none is mounted. PURE.
 */
export function starterToMount(candidates: readonly StarterMountId[], shellInclude: readonly string[] | undefined, shellInPlan = true): StarterMountId | null {
  if (candidates.length !== 1) return null;
  // No module list = the whole shell, racing road and lane runner included.
  if (shellInPlan && (!shellInclude || shellInclude.some((m) => SHELL_STARTER_MODULES.includes(String(m).toLowerCase())))) return null;
  return candidates[0];
}

/** Is src/App.tsx still our untouched framework starter (the "Hello World" entry)? An older starter version counts too. PURE. */
export function appIsUntouchedStarter(app: string | null | undefined): boolean {
  if (typeof app !== 'string' || !app.trim()) return false;
  try { return isOurStarterFile('src/App.tsx', app, starterTemplates()); } catch { return false; }
}

const importPath = (path: string): string => './' + path.replace(/^src\//, '').replace(/\.tsx?$/, '');

const HEADER = '// ▶️ The ready starter NavBharatAI put here is already mounted: the game plays from the first preview. Make it the user\'s game\n'
  + '// by editing the starter or its options below; keep this file rendering it (or the game the user asks for instead).';

/** src/App.tsx that renders the starter. A flat starter is mounted into a full-size div in an effect and disposed on unmount
 *  (React StrictMode mounts, unmounts and mounts again in development). PURE. */
export function starterMountedAppSource(id: StarterMountId): string {
  const s = STARTER_MOUNTS[id];
  if (s.kind === 'react') {
    return [
      "import { " + s.component + " } from '" + importPath(s.path) + "';",
      '',
      HEADER,
      'export default function App() {',
      '  return <' + s.component + ' />;',
      '}',
      '',
    ].join('\n');
  }
  return [
    "import { useEffect, useRef } from 'react';",
    "import { " + s.mount + " } from '" + importPath(s.path) + "';",
    '',
    HEADER,
    'export default function App() {',
    '  const ref = useRef<HTMLDivElement>(null);',
    '  useEffect(() => {',
    '    const root = ref.current;',
    '    if (!root) return;',
    '    const game = ' + s.mount + '(root);',
    '    return () => { game.dispose(); };',
    '  }, []);',
    "  return <div ref={ref} style={{ position: 'fixed', inset: 0 }} />;",
    '}',
    '',
  ].join('\n');
}

/** What the builder is told: the starter is already on screen, do not mount it again. PURE. */
export function starterMountedHandoff(id: StarterMountId): string {
  const s = STARTER_MOUNTS[id];
  const how = s.kind === 'react' ? `<${s.component} />` : `${s.mount}(ref.current) in a useEffect`;
  return `▶️ THE GAME ALREADY PLAYS: src/App.tsx renders the ready ${s.label} starter (${s.path}, ${how}) — NavBharatAI mounted it, `
    + 'so the first preview is the playable game. Do not mount it a second time and do not write a second game beside it; '
    + 'change the starter or its options to make it the user\'s game.';
}
