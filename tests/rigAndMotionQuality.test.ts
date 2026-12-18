// PR 2 — RIG + MOTION QUALITY (NB-12):
// - Extended action roles (hips, rightHand, leftHand, rightFoot, leftFoot)
// - Smooth cubic + slerp interpolation with zero velocity jump & continuous loop wrap
// - Upper/lower-body layering (legs keep walk stride while waving/saluting)
// - Idle life (breathing, weight shift, micro head-look, natural blink) & foot grounding
// - Default-ON smoothMotion kill switch restores legacy playback cleanly
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { mkdirSync, writeFileSync, rmSync } from 'node:fs';
import { dirname, join } from 'node:path';
import * as THREE from 'three';
import { generateGame3D } from '../src/server/lib/Game3DGenerator';
import { generateGameRuntime } from '../src/server/lib/GameRuntimeGenerator';
import { generateGameShell } from '../src/server/lib/GameShellGenerator';
import { ACTION_ROLES, validateAction, GAME_ACTIONS } from '../src/server/lib/GameActionsGenerator';

const DIR = join(__dirname, `.tmp-rig-motion-${process.pid}`);
/* eslint-disable @typescript-eslint/no-explicit-any */
let H: any;
let ACT: any;

beforeAll(async () => {
  for (const r of [generateGame3D(), generateGameRuntime(), generateGameShell()]) {
    for (const [p, c] of Object.entries(r.files)) {
      const f = join(DIR, p);
      mkdirSync(dirname(f), { recursive: true });
      writeFileSync(f, c);
    }
  }
  const actPath = join(DIR, 'src/game/play/actions.ts');
  mkdirSync(dirname(actPath), { recursive: true });
  writeFileSync(actPath, GAME_ACTIONS);
  H = await import(join(DIR, 'src/game/three/humanoid.ts'));
  ACT = await import(actPath);
});
afterAll(() => { rmSync(DIR, { recursive: true, force: true }); });

describe('NB-12 PR 2 — rig + motion quality', () => {
  it('supports extended roles (hips, hands, feet) in ACTION_ROLES, validateAction, and kit humanoid joints', () => {
    for (const role of ['hips', 'rightHand', 'leftHand', 'rightFoot', 'leftFoot']) {
      expect(ACTION_ROLES).toContain(role);
    }
    const def = validateAction({
      name: 'tiptoe-wave',
      seconds: 1,
      keys: [
        { t: 0, pose: { hips: [0, 1, 0], rightHand: [0, 1, 0], leftFoot: [0, -1, 0.3], rightFoot: [0, -1, 0.3] } },
        { t: 1, pose: { hips: [0, 1, 0.1], rightHand: [-0.4, 1, 0], leftFoot: [0, -1, 0.5], rightFoot: [0, -1, 0.5] } },
      ],
    });
    expect(def).not.toBeNull();
    expect(Object.keys(def!.keys[0].pose)).toEqual(expect.arrayContaining(['hips', 'rightHand', 'leftFoot', 'rightFoot']));
    const p = H.createHumanoid({ height: 1.75 });
    expect(p.joints.leftFoot).toBeTruthy();
    expect(p.joints.rightFoot).toBeTruthy();
    expect(p.joints.leftHand).toBeTruthy();
    expect(p.joints.rightHand).toBeTruthy();
    expect(p.joints.hips).toBeTruthy();
  });

  it('classifies upper-body moves vs full-body moves and keeps walk stride under upper-body actions', () => {
    const waveDef = ACT.knownActions()['wave'];
    const jumpDef = ACT.knownActions()['jump'];
    expect(waveDef).toBeTruthy();
    expect(ACT.isUpperBodyAction(waveDef)).toBe(true);
    if (jumpDef) expect(ACT.isUpperBodyAction(jumpDef)).toBe(false);

    // Run wave while humanoid is actively walking: legs must still swing!
    const scene = new THREE.Scene();
    const hero = H.createHumanoid({ height: 1.75 });
    scene.add(hero.root);
    const ctx: any = {
      scene,
      player: { object: hero.root },
      humanoid: hero,
      particles: {},
    };
    hero.root.userData.actor = () => ({ kind: 'player', humanoid: hero });
    expect(ACT.performAction(ctx, 'wave')).toBe(true);
    expect(ACT.currentActionLayer(ctx)).toBe('upper');

    let legMoved = 0;
    const baseHipX = hero.joints.leftHip.rotation.x;
    for (let i = 0; i < 15; i++) {
      hero.update(1 / 30, 3.2, true);
      ACT.updateActions(ctx, 1 / 30);
      legMoved = Math.max(legMoved, Math.abs(hero.joints.leftHip.rotation.x - baseHipX));
    }
    expect(legMoved, 'legs keep walking stride during upper-body wave').toBeGreaterThan(0.2);
    ACT.stopAction(ctx);
  });

  it('adds idle breathing, weight shift, micro head-look, natural blink, and foot grounding', () => {
    H.setSmoothMotion(true);
    const p = H.createHumanoid({ height: 1.75 });
    let maxChestX = 0, maxHipX = 0, maxNeckY = 0, maxBlink = 0;
    for (let i = 0; i < 160; i++) {
      p.update(1 / 30, 0, true);
      maxChestX = Math.max(maxChestX, Math.abs(p.joints.chest.rotation.x));
      maxHipX = Math.max(maxHipX, Math.abs(p.joints.hips.position.x));
      maxNeckY = Math.max(maxNeckY, Math.abs(p.joints.neck.rotation.y));
      maxBlink = Math.max(maxBlink, p.blink());
    }
    expect(maxChestX, 'idle breathing expands chest').toBeGreaterThan(0.01);
    expect(maxHipX, 'idle weight shifts hips subtly').toBeGreaterThan(0.005);
    expect(maxNeckY, 'idle head looks gently').toBeGreaterThan(0.02);
    expect(maxBlink, 'periodic natural blink occurs within ~5s').toBeGreaterThan(0.5);

    // Foot grounding: pelvis drops slightly on wide stride and ankle pitches
    let maxFootPitch = 0;
    for (let i = 0; i < 30; i++) {
      p.update(1 / 30, 4.0, true);
      maxFootPitch = Math.max(maxFootPitch, Math.abs(p.joints.leftFoot.rotation.x));
    }
    expect(maxFootPitch, 'ankles pitch during walk stride').toBeGreaterThan(0.08);
  });

  it('respects smoothMotion kill switch (false restores legacy rigid idle & linear playback)', () => {
    H.setSmoothMotion(false);
    ACT.setSmoothMotion(false);
    try {
      expect(H.smoothMotionEnabled()).toBe(false);
      expect(ACT.smoothMotionEnabled()).toBe(false);
      const p = H.createHumanoid({ height: 1.75 });
      p.update(0.5, 0, true);
      expect(p.joints.chest.rotation.x).toBe(0);
      expect(p.joints.hips.position.x).toBe(0);
      expect(p.blink()).toBe(0);
    } finally {
      H.setSmoothMotion(true);
      ACT.setSmoothMotion(true);
    }
  });
});
