/**
 * ▶️ Owner priority 3a (2026-12-05): the ready wave-1 starter the seed laid down is mounted in src/App.tsx by the platform,
 * so the built game plays from the first preview. Only the ONE starter of the game, only while src/App.tsx is still our
 * untouched starter, and only when the starter file is really on disk. Kill switch AGENTV3_GAME_STARTER_AUTOMOUNT=off.
 */
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  STARTER_MOUNTS, appIsUntouchedStarter, gameStarterAutoMountEnabled, starterMountedAppSource, starterMountedHandoff,
  starterMountsFromRecipeInputs, starterToMount, type StarterMountId,
} from '../src/server/AgentV3/gameStarterMount';
import { gameKitPlan, gameKitRecipeInput } from '../src/server/AgentV3/gameKitSeed';
import { seedMountedAPlayableApp } from '../src/server/AgentV3/seedPreview';
import { starterTemplates } from '../src/server/AgentV3/starterFragment';

const mountsFor = (text: string) => {
  const plan = gameKitPlan(text);
  const inputs = plan.map((r) => gameKitRecipeInput(r, plan, text));
  const shell = plan.includes('generate_game_shell') ? (inputs[plan.indexOf('generate_game_shell')] as { include?: string[] } | undefined)?.include : undefined;
  return starterToMount(starterMountsFromRecipeInputs(inputs), shell, plan.includes('generate_game_shell'));
};

describe('the ready starter is chosen for the first preview', () => {
  it('wave-1 starters are mounted', () => {
    expect(mountsFor('platformer game')).toBe('platformer');
    expect(mountsFor('endless runner 2d')).toBe('runner2d');
    expect(mountsFor('sudoku game')).toBe('sudoku');
    expect(mountsFor('snake game')).toBe('snake');
    expect(mountsFor('rhythm game')).toBe('rhythm');
    expect(mountsFor('idle game')).toBe('idle');
    expect(mountsFor('fps game')).toBe('zombie');
    expect(mountsFor('3d football game')).toBe('football');
    expect(mountsFor('3d basketball game')).toBe('basketball');
    expect(mountsFor('physics sandbox game')).toBe('physics');
    // The keyword-gap PR (#4689): plain sports / zombie games, English and Hindi.
    expect(mountsFor('football game')).toBe('football');
    expect(mountsFor('फुटबॉल गेम')).toBe('football');
    expect(mountsFor('zombie game')).toBe('zombie');
    expect(mountsFor('zombie game open world')).toBeNull();
    // The horror starter (P5, E5 #11) is mounted the same way.
    expect(mountsFor('horror game')).toBe('horror');
    expect(mountsFor('भूतिया गेम')).toBe('horror');
    expect(mountsFor('horror game open world')).toBeNull();
    // The train simulator (P5, E5 #8) is mounted the same way.
    expect(mountsFor('train simulator game')).toBe('trainsim');
    // The bus driving simulator (P5, E5 #8) is mounted the same way.
    expect(mountsFor('bus driving game')).toBe('busdriving');
    // The flight simulator (P5, E5 #8) is mounted the same way.
    expect(mountsFor('flight simulator game')).toBe('flightsim');
    // The voxel sandbox (P5, E5 #9) is mounted the same way.
    expect(mountsFor('voxel sandbox game')).toBe('voxel');
    // The RTS (P5, E5 #10) is mounted the same way.
    expect(mountsFor('rts game')).toBe('rts');
  });

  it('several starters, another kind of ready starter, the open world, or no starter: nothing is mounted', () => {
    expect(mountsFor('puzzle game')).toBeNull(); // sudoku, 2048 and tetris to pick from
    expect(mountsFor('racing game 3d')).toBeNull();
    expect(mountsFor('endless runner')).toBeNull();
    expect(mountsFor('gta open world game')).toBeNull();
    // The 3D cricket starter (P3, E5 #3) is mounted the same way.
    expect(mountsFor('cricket game')).toBe('cricket');
    expect(mountsFor('make a todo app')).toBeNull();
  });

  it('only one candidate, and no racing / lane-runner module in the shell', () => {
    expect(starterToMount(['idle'], [], false)).toBe('idle');
    expect(starterToMount(['idle'], ['game', 'racingroadgame'])).toBeNull();
    expect(starterToMount(['idle'], undefined, true)).toBeNull();
    expect(starterToMount(['idle', 'rhythm'], [], false)).toBeNull();
    expect(starterMountsFromRecipeInputs([{ mount: true, idleStarter: true }])).toEqual([]);
  });

  it('kill switch: default ON, only "off" switches it off', () => {
    expect(gameStarterAutoMountEnabled({})).toBe(true);
    expect(gameStarterAutoMountEnabled({ AGENTV3_GAME_STARTER_AUTOMOUNT: 'off' })).toBe(false);
    expect(gameStarterAutoMountEnabled({ AGENTV3_GAME_STARTER_AUTOMOUNT: 'OFF' })).toBe(false);
    expect(gameStarterAutoMountEnabled({ AGENTV3_GAME_STARTER_AUTOMOUNT: 'on' })).toBe(true);
  });
});

describe('src/App.tsx is replaced only while it is our untouched starter', () => {
  const starterApp = starterTemplates().map((t) => t['src/App.tsx']).find((a) => typeof a === 'string' && /Hello World/.test(a))!;

  it('the Hello World starter is ours; an edited App or a missing App is not', () => {
    expect(appIsUntouchedStarter(starterApp)).toBe(true);
    expect(appIsUntouchedStarter(starterApp.replace('Hello World', 'My Shop'))).toBe(false);
    expect(appIsUntouchedStarter(null)).toBe(false);
    expect(appIsUntouchedStarter('')).toBe(false);
  });

  it('an App the platform already mounted a starter in is not mounted again', () => {
    expect(appIsUntouchedStarter(starterMountedAppSource('idle'))).toBe(false);
    expect(appIsUntouchedStarter(starterMountedAppSource('zombie'))).toBe(false);
  });
});

describe('the mounted App source', () => {
  it('flat starters are mounted in an effect into a full-size div and disposed on unmount', () => {
    for (const id of ['platformer', 'runner2d', 'rhythm', 'idle', 'sudoku', '2048', 'tetris', 'snake', 'flappy', 'breakout'] as StarterMountId[]) {
      const src = starterMountedAppSource(id);
      const s = STARTER_MOUNTS[id] as { mount: string; path: string };
      expect(src, id).toContain(`import { ${s.mount} } from './${s.path.replace(/^src\//, '').replace(/\.ts$/, '')}';`);
      expect(src, id).toContain(`const game = ${s.mount}(root);`);
      expect(src, id).toContain('return () => { game.dispose(); };');
      expect(src, id).toContain("position: 'fixed', inset: 0");
    }
  });

  it('3D starters are rendered as React components', () => {
    for (const [id, c] of [['zombie', 'ZombieWavesGame'], ['football', 'FootballGame'], ['basketball', 'BasketballGame'], ['physics', 'PhysicsSandboxGame'], ['horror', 'HorrorGame'], ['busdriving', 'BusDrivingGame'], ['trainsim', 'TrainSimGame'], ['flightsim', 'FlightSimGame'], ['voxel', 'VoxelGame'], ['rts', 'RtsGame']] as Array<[StarterMountId, string]>) {
      const src = starterMountedAppSource(id);
      expect(src, id).toContain(`import { ${c} } from './game/${c}';`);
      expect(src, id).toContain(`return <${c} />;`);
    }
  });

  it('the builder is told the game already plays and not to mount it twice', () => {
    expect(starterMountedHandoff('platformer')).toMatch(/ALREADY PLAYS/);
    expect(starterMountedHandoff('platformer')).toMatch(/Do not mount it a second time/);
  });
});

describe('the route mounts the starter inside the kit seed, before the seed snapshot', () => {
  it('the mount call sits between the recipes and the preseededGolden / kitSeededFiles snapshot', () => {
    const route = readFileSync(join(__dirname, '../src/server/routes/agentv3.ts'), 'utf8');
    const recipes = route.indexOf('downgradeEmptyKitSeedSuccesses(kitResults, recipeFiles);');
    const mount = route.indexOf('starterMounted = await dispatcher.mountSeededStarter(');
    const snapshot = route.indexOf('for (const [kp, kc] of writtenFiles) {', recipes);
    expect(recipes).toBeGreaterThan(0);
    expect(mount).toBeGreaterThan(recipes);
    expect(snapshot).toBeGreaterThan(mount);
  });
});

describe('the preview comes up for a mounted starter too', () => {
  it('a mounted wave-1 starter counts as a playable app; the open-world rule is unchanged', () => {
    expect(seedMountedAPlayableApp([])).toBe(false);
    expect(seedMountedAPlayableApp(['generate_open_world'])).toBe(true);
    expect(seedMountedAPlayableApp(['generate_game_shell'], true)).toBe(true);
    expect(seedMountedAPlayableApp(['generate_game_shell'], false)).toBe(false);
  });
});
