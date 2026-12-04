// 🏏 THE BATTER STANDS IN FRONT OF HIS STUMPS AND PLAYS THE SHOT (admin 2026-11-23: the batter stood behind his
// stumps, the wickets were between bowler and batter, and the batter never played a shot). These run the REAL generated src/game/board/cricket.ts (the field) and three/humanoid.ts (the bat swing).
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import * as THREE from 'three';
import { mkdirSync, writeFileSync, rmSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { generateBoardGames } from '../src/server/lib/BoardGamesGenerator';
import { generateGame3D } from '../src/server/lib/Game3DGenerator';

const DIR = join(__dirname, `.tmp-cricket-field-${process.pid}`);
/* eslint-disable @typescript-eslint/no-explicit-any */
let K: any; let H: any;
beforeAll(async () => {
  const files = { ...generateBoardGames(['cricket']).files, ...generateGame3D().files };
  for (const [p, c] of Object.entries(files)) { const f = join(DIR, p); mkdirSync(dirname(f), { recursive: true }); writeFileSync(f, c as string); }
  K = await import(join(DIR, 'src/game/board/cricket.ts'));
  H = await import(join(DIR, 'src/game/three/humanoid.ts'));
}, 120_000);
afterAll(() => rmSync(DIR, { recursive: true, force: true }));

const d = (a: any, b: any) => Math.hypot(a.x - b.x, a.z - b.z);

describe('🏏 cricketLayout — the field a fan recognises', () => {
  for (const heading of [0, Math.PI / 2, Math.PI, -2.1]) {
    for (const leftHanded of [false, true]) {
      it(`heading ${heading.toFixed(2)}, ${leftHanded ? 'left' : 'right'}-hander: batter in front of his stumps, facing the bowler`, () => {
        const f = K.cricketLayout({ centre: { x: 30, z: -12 }, heading, leftHanded });
        expect(d(f.strikerStumps, f.bowlerStumps)).toBeCloseTo(K.PITCH_LENGTH, 6);
        // The batter is nearer the bowler than his own stumps are: the stumps are BEHIND him.
        expect(d(f.batter, f.bowler.release)).toBeLessThan(d(f.strikerStumps, f.bowler.release));
        expect(d(f.batter, f.strikerStumps)).toBeGreaterThan(0.6);
        expect(d(f.batter, f.strikerStumps)).toBeLessThan(K.POPPING_CREASE + 0.6);
        expect(K.checkCricketLayout({ batter: f.batter, strikerStumps: f.strikerStumps, bowler: f.bowler.release })).toEqual([]);
        // The keeper is behind the striker's stumps; the bowler releases from the other end.
        expect(d(f.keeper, f.bowlerStumps)).toBeGreaterThan(d(f.strikerStumps, f.bowlerStumps));
        expect(d(f.bowler.release, f.bowlerStumps)).toBeLessThan(2);
        expect(d(f.bowler.runUp, f.strikerStumps)).toBeGreaterThan(d(f.bowler.release, f.strikerStumps));
      });
    }
  }
  it('a right-hander stands on his leg side (his left as he faces the bowler), a left-hander on the other', () => {
    const r = K.cricketLayout({}), l = K.cricketLayout({ leftHanded: true });
    // heading 0: the bowler is towards +Z. In three.js (Y up) someone facing +Z has his RIGHT on −X (right = forward × up),
    // so his LEFT — a right-hander's leg side — is +X. (Until 2026-12-03 this pinned x < 0: the kit person's bat hand was on
    // his anatomical left, so the default batter was a consistent left-hander.)
    expect(r.batter.x).toBeGreaterThan(0);
    expect(l.batter.x).toBeLessThan(0);
    // The non-striker waits on the other side of the pitch from the bowler's delivery, never in his path.
    for (const f of [r, l]) expect(Math.sign(f.nonStriker.x - f.bowlerStumps.x)).not.toBe(Math.sign(f.bowler.release.x - f.bowlerStumps.x));
  });
  it('🔴 the REAL kit batter, at the layout\'s spot facing the bowler, holds the bat in his right hand — on the stumps line side of his body', () => {
    for (const heading of [0, Math.PI / 2, -2.1]) {
      const f = K.cricketLayout({ heading });
      const h = H.createHumanoid({ height: 1.75 });
      const bat = new THREE.Group(); bat.add(new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.86, 0.04)));
      h.hold(bat, 'cricket bat');
      h.root.position.set(f.batter.x, 0, f.batter.z); h.root.rotation.y = f.batter.yaw;
      h.update(1 / 60, 0, true); h.root.updateMatrixWorld(true);
      const hand = h.joints.rightHand.getWorldPosition(new THREE.Vector3());
      // Across the pitch, measured along the layout's TRUE right: the stumps line is at 0, a right-hander's body on his left.
      const across = (p: { x: number; z: number }) => (p.x - f.strikerStumps.x) * f.right.x + (p.z - f.strikerStumps.z) * f.right.z;
      expect(across(f.batter), `heading ${heading}: the batter on his leg side`).toBeLessThan(0);
      expect(across(hand), `heading ${heading}: the bat hand toward the stumps line`).toBeGreaterThan(across(f.batter) + 0.1);
    }
  });
});

describe('🏏 checkCricketLayout catches the reported wrong field', () => {
  const f = () => K.cricketLayout({});
  it('a batter behind his own stumps (the stumps between him and the bowler)', () => {
    const x = f();
    const behind = { x: x.strikerStumps.x, z: x.strikerStumps.z - 0.8, yaw: x.batter.yaw };
    expect(K.checkCricketLayout({ batter: behind, strikerStumps: x.strikerStumps, bowler: x.bowler.release }).join(' ')).toMatch(/behind/);
  });
  it('a batter facing away from the bowler', () => {
    const x = f();
    expect(K.checkCricketLayout({ batter: { ...x.batter, yaw: x.batter.yaw + Math.PI }, strikerStumps: x.strikerStumps, bowler: x.bowler.release }).join(' ')).toMatch(/face/);
  });
});

describe('🏏 deliveryPath — the ball reaches the bat, then the stumps', () => {
  it('released high, bounces before the batter, arrives at bat height when the shot is due, then hits the stumps line', () => {
    const f = K.cricketLayout({ heading: 0.7 });
    const p = K.deliveryPath(f, { speed: 25, lengthFromBatter: 5 });
    expect(p.bounceTime).toBeLessThan(p.batTime);
    expect(p.batTime).toBeLessThan(p.stumpsTime);
    expect(p.at(0).y).toBeGreaterThan(1.8);
    expect(p.at(p.bounceTime).y).toBeLessThan(0.1);
    const atBat = p.at(p.batTime);
    expect(atBat.y).toBeGreaterThan(0.25);
    expect(atBat.y).toBeLessThan(1.4);
    expect(d(p.at(p.stumpsTime), f.strikerStumps)).toBeLessThan(0.2);
  });
});

describe('🏏 the batter plays the shot', () => {
  it("act('bat') lifts the bat back, then drives it through — the arms reach forward and the shoulders turn", () => {
    expect(H.ACTION_SECONDS.bat).toBeGreaterThan(0.3);
    const h = H.createHumanoid(); const twin = H.createHumanoid();
    h.update(1 / 60, 0, true); twin.update(1 / 60, 0, true);
    h.act('bat');
    let minChest = 0, maxChest = 0, maxArmForward = 0;
    // How far the RIGHT shoulder is ahead of the twin's (the body faces +Z): back in the lift, through in the drive.
    const ahead = () => { h.root.updateMatrixWorld(true); twin.root.updateMatrixWorld(true); return h.joints.rightShoulder.getWorldPosition(new THREE.Vector3()).z - twin.joints.rightShoulder.getWorldPosition(new THREE.Vector3()).z; };
    for (let i = 0; i < Math.ceil(H.ACTION_SECONDS.bat * 60); i++) {
      h.update(1 / 60, 0, true); twin.update(1 / 60, 0, true);
      const dc = ahead();
      minChest = Math.min(minChest, dc); maxChest = Math.max(maxChest, dc);
      maxArmForward = Math.max(maxArmForward, -(h.joints.rightShoulder?.rotation.x ?? h.joints.shoulderR?.rotation.x ?? 0));
    }
    expect(minChest, 'the back-lift takes the right shoulder back').toBeLessThan(-0.03);
    expect(maxChest, 'the drive brings it through the shot').toBeGreaterThan(0.03);
    expect(maxArmForward, 'the arms lift and drive the bat through').toBeGreaterThan(0.5);
    expect(h.acting()).toBeNull();
  });
});

describe('🧭 right is right (#2543: a game took the layout\'s side for "right" and its batter moved the wrong way)', () => {
  for (const heading of [0, Math.PI / 2, -2.1]) {
    it(`heading ${heading.toFixed(2)}: f.right = along × up, the camera-behind-the-striker's screen right`, () => {
      const f = K.cricketLayout({ heading });
      expect(f.right.x).toBeCloseTo(-f.along.z, 9);    // along × (0,1,0) = (−along.z, 0, along.x)
      expect(f.right.z).toBeCloseTo(f.along.x, 9);
    });
  }
  it('heading 0: right is −X, exactly what a three.js camera looking down +Z calls screen-right', () => {
    const f = K.cricketLayout({});
    expect(f.right.x).toBeCloseTo(-1, 9);
    // The real three.js camera, not a belief about it: looking +Z, its local +X (screen right) points along world −X.
    const cam = new THREE.PerspectiveCamera(); cam.lookAt(0, 0, 1); cam.updateMatrixWorld(true);
    const screenRight = new THREE.Vector3().setFromMatrixColumn(cam.matrixWorld, 0);
    expect(screenRight.x).toBeCloseTo(f.right.x, 6);
    expect(screenRight.z).toBeCloseTo(f.right.z, 6);
  });
});

