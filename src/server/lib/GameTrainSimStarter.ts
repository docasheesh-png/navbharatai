/**
 * 🚆 THE TRAIN SIMULATOR STARTER (game-maker plan P5, E5 #8).
 *
 * A ready, playable train simulator, written by the game shell ONLY for a train / railway simulator request: drive a
 * train (a locomotive and two coaches, built from plain shapes) along the kit's railway line (createRailTrack) through a
 * line of stations, each with a platform and a signal. Stop at the platform mark and open the doors so the waiting
 * passengers get on and the ones for this station get off; the signal turns green when the station is served. Smooth stops
 * and passengers served score; running past a station or a red signal costs. Built ON the 3D shell (GameCanvas: start
 * screen, chase camera, touch pedals) — no asset files, every shape is procedural.
 *
 * The starter reports passengers served to the genre playtest through window.__nbGame.report({ score }).
 *
 * Plain TypeScript/TSX inside a template string (no backticks, no dollar-brace).
 */

export const TRAIN_SIM_STARTER_PATH = 'src/game/TrainSimGame.tsx';

export const TRAIN_SIM_STARTER = String.raw`import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { GameCanvas } from './GameCanvas';
import type { GameContext } from './Game';
import { state } from './core/state';
import { createRailTrack } from './three/objects';
import { createHumanoid } from './three/humanoid';

/** How the train simulator starter plays. Every field is optional. */
export interface TrainSimGameProps {
  title?: string;
  subtitle?: string;
  /** Stations along the line. Default 4. */
  stations?: number;
}

interface Hud { speed: number; station: number; stations: number; aboard: number; served: number; signal: string; prompt: string; done: boolean }

const LINE_LENGTH = 2400;
const STATION_GAP = 480;
const PLATFORM_LENGTH = 70;
const STOP_TOLERANCE = 12;               // metres along the line: inside the platform mark
const SLOW = 0.5;                        // m/s: "stopped"
const MAX_SPEED = 25;                    // m/s (90 km/h)
const ACCEL = 1.6;
const BRAKE = 3.2;
const COACH_GAP = 21;                    // metres between the centres of two vehicles

interface Station { z: number; waiting: number; people: THREE.Group[]; lamps: THREE.Mesh[]; done: boolean }

function createTrainSim(props: TrainSimGameProps) {
  const stationCount = Math.max(1, Math.min(6, Math.floor(props.stations ?? 4)));
  let ctx: GameContext | null = null;
  const train = new THREE.Group();
  const wheels: THREE.Mesh[] = [];
  let speed = 0;
  const stations: Station[] = [];
  let nextStation = 0;
  let aboard = 0;
  let served = 0;
  let prompt = '';
  let done = false;
  const listeners = new Set<() => void>();
  const notify = () => { for (const l of listeners) { try { l(); } catch { /* a listener's own error */ } } };

  // A locomotive (index 0) or a coach, from boxes and cylinders. The nose points to +Z.
  const vehicle = (loco: boolean): THREE.Group => {
    const g = new THREE.Group();
    const body = new THREE.MeshStandardMaterial({ color: loco ? 0x1d4ed8 : 0x1e3a8a, roughness: 0.5 });
    const cream = new THREE.MeshStandardMaterial({ color: 0xf1e9d2, roughness: 0.6 });
    const dark = new THREE.MeshStandardMaterial({ color: 0x1f2328, roughness: 0.8 });
    const glass = new THREE.MeshStandardMaterial({ color: 0x9fd3f0, roughness: 0.2, metalness: 0.3 });
    const lower = new THREE.Mesh(new THREE.BoxGeometry(3.0, 2.4, 19), body);
    lower.position.y = 2.1;
    const band = new THREE.Mesh(new THREE.BoxGeometry(3.04, 0.5, 19.02), cream);
    band.position.y = 2.2;
    const roof = new THREE.Mesh(new THREE.BoxGeometry(3.1, 0.25, 19.2), dark);
    roof.position.y = 3.4;
    const under = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.6, 17), dark);
    under.position.y = 0.75;
    g.add(lower, band, roof, under);
    for (const side of [-1, 1]) {
      for (let k = 0; k < (loco ? 2 : 6); k++) {
        const w = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.9, 1.3), glass);
        w.position.set(side * 1.52, 2.75, loco ? 6.2 - k * 1.8 : -7 + k * 2.8);
        g.add(w);
      }
    }
    if (loco) {
      const nose = new THREE.Mesh(new THREE.BoxGeometry(2.9, 1.6, 1.2), cream);
      nose.position.set(0, 1.7, 9.9);
      const lamp = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.3, 0.1), new THREE.MeshStandardMaterial({ color: 0xfff7cc, emissive: 0xfff1a8, emissiveIntensity: 0.8 }));
      lamp.position.set(0, 2.3, 10.55);
      g.add(nose, lamp);
    }
    const tyre = new THREE.MeshStandardMaterial({ color: 0x14161a, roughness: 0.9 });
    for (const z of [-6.5, -4.6, 4.6, 6.5]) {
      for (const side of [-1, 1]) {
        const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.5, 0.25, 14), tyre);
        wheel.rotation.z = Math.PI / 2;
        wheel.position.set(side * 0.9, 0.5, z);
        g.add(wheel);
        wheels.push(wheel);
      }
    }
    return g;
  };

  const setup = (c: GameContext): THREE.Object3D[] => {
    ctx = c;
    const scene = c.scene;
    const track = createRailTrack({ length: LINE_LENGTH });
    track.position.z = LINE_LENGTH / 2 - 60;
    scene.add(track);
    const grass = new THREE.MeshStandardMaterial({ color: 0x4d7c3a, roughness: 1 });
    for (const side of [-1, 1]) {
      const verge = new THREE.Mesh(new THREE.BoxGeometry(80, 0.2, LINE_LENGTH), grass);
      verge.position.set(side * 42, -0.1, LINE_LENGTH / 2 - 60);
      verge.receiveShadow = true;
      scene.add(verge);
    }
    // The train: a locomotive in front and two coaches behind it.
    for (let i = 0; i < 3; i++) {
      const v = vehicle(i === 0);
      v.position.z = -i * COACH_GAP;
      train.add(v);
    }
    scene.add(train);
    try { c.follow(train); } catch { /* older shell */ }

    for (let i = 0; i < stationCount; i++) {
      const z = 400 + i * STATION_GAP;
      // Platform on the right of the line, with a roof on pillars.
      const slab = new THREE.Mesh(new THREE.BoxGeometry(5, 0.8, PLATFORM_LENGTH), new THREE.MeshStandardMaterial({ color: 0xb8b2a6, roughness: 0.9 }));
      slab.position.set(4.6, 0.4, z);
      const roof = new THREE.Mesh(new THREE.BoxGeometry(5.6, 0.2, PLATFORM_LENGTH * 0.6), new THREE.MeshStandardMaterial({ color: 0x3b5b7a, roughness: 0.7 }));
      roof.position.set(4.8, 4.2, z);
      scene.add(slab, roof);
      for (const dz of [-PLATFORM_LENGTH * 0.25, PLATFORM_LENGTH * 0.25]) {
        const pillar = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 3.4, 8), new THREE.MeshStandardMaterial({ color: 0x6b7280 }));
        pillar.position.set(6.4, 2.5, z + dz);
        scene.add(pillar);
      }
      // The signal stands before the platform, on the left.
      const sig = new THREE.Group();
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 5, 8), new THREE.MeshStandardMaterial({ color: 0x444a52 }));
      pole.position.y = 2.5;
      const head = new THREE.Mesh(new THREE.BoxGeometry(0.7, 1.8, 0.4), new THREE.MeshStandardMaterial({ color: 0x111418 }));
      head.position.y = 5.2;
      sig.add(pole, head);
      const lamps: THREE.Mesh[] = [];
      for (const [k, color] of [[0, 0xff2a2a], [1, 0x22dd55]] as Array<[number, number]>) {
        const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.24, 10, 8), new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 0.1 }));
        lamp.position.set(0, 5.6 - k * 0.8, -0.22);
        sig.add(lamp);
        lamps.push(lamp);
      }
      sig.position.set(-3.6, 0, z - PLATFORM_LENGTH / 2 - 25);
      scene.add(sig);

      const waiting = 3 + ((i * 5) % 3);
      const people: THREE.Group[] = [];
      for (let k = 0; k < waiting; k++) {
        try {
          const p = createHumanoid({ shirt: [0xf59e0b, 0x2563eb, 0x16a34a, 0xdc2626, 0x9333ea][k % 5] });
          p.root.position.set(5.2 + (k % 2) * 0.9, 0.8, z - 3 + Math.floor(k / 2) * 1.2);
          p.root.rotation.y = -Math.PI / 2;
          scene.add(p.root);
          people.push(p.root);
        } catch { /* older rig */ }
      }
      stations.push({ z, waiting, people, lamps, done: false });
    }
    return [];
  };

  const atPlatform = (s: Station): boolean => Math.abs(train.position.z - s.z) <= STOP_TOLERANCE;

  const serveStation = () => {
    const s = stations[nextStation];
    if (!s) return;
    if (Math.abs(speed) > SLOW) { prompt = 'Stop the train at the platform first'; notify(); return; }
    if (!atPlatform(s)) { prompt = 'Stop at the platform mark'; notify(); return; }
    const off = Math.min(aboard, 1 + (nextStation % 2));
    aboard -= off;
    served += off;
    for (const p of s.people) p.visible = false;
    aboard += s.waiting;
    s.done = true;
    nextStation++;
    if (nextStation >= stations.length) {
      served += aboard;
      aboard = 0;
      done = true;
      prompt = 'Journey complete!';
    } else {
      prompt = 'Station served. The signal is green: drive on.';
    }
    notify();
  };

  const update = (c: GameContext, dt: number) => {
    if (!ctx) ctx = c;
    const playing = state.status === 'playing';
    if (playing && !done) {
      const axis = c.input.axis();
      const throttle = -axis.y; // up is −1 in the runtime; up means "go forward"
      if (throttle > 0.05) speed += ACCEL * throttle * dt;
      else if (throttle < -0.05) {
        // S brakes a moving train; once it stands, S reverses it slowly.
        if (speed > 0.05) speed -= BRAKE * -throttle * dt;
        else speed -= ACCEL * -throttle * dt;
      }
      else speed -= Math.sign(speed) * Math.min(Math.abs(speed), 0.25 * dt);
      speed = Math.max(-6, Math.min(MAX_SPEED, speed));
      train.position.z += speed * dt;
      train.position.x = 0;
      if (c.input.wasPressed('interact')) serveStation();
    }
    for (const w of wheels) w.rotation.x += (speed * dt) / 0.5;

    // Signals: red until its station is served, green after.
    for (let i = 0; i < stations.length; i++) {
      const s = stations[i];
      const green = s.done;
      (s.lamps[0].material as THREE.MeshStandardMaterial).emissiveIntensity = green ? 0.1 : 1.2;
      (s.lamps[1].material as THREE.MeshStandardMaterial).emissiveIntensity = green ? 1.2 : 0.1;
    }

    let next = prompt;
    const s = stations[nextStation];
    if (done) next = 'Journey complete! You served ' + served + ' passengers.';
    else if (s) {
      const ahead = s.z - train.position.z;
      if (atPlatform(s) && Math.abs(speed) <= SLOW) next = 'Press Use (E) to open the doors';
      else if (ahead < 150 && ahead > -STOP_TOLERANCE) next = 'Station ahead: slow down and stop at the platform mark';
      else if (ahead < -STOP_TOLERANCE) next = 'You passed the station: reverse back to the platform';
      else next = 'Next station in ' + Math.max(0, Math.round(ahead)) + ' m';
    }
    if (next !== prompt) { prompt = next; notify(); }
    try { (window as unknown as { __nbGame?: { report?: (r: { score: number }) => void } }).__nbGame?.report?.({ score: served }); } catch { /* no hook */ }
  };

  const dispose = () => { listeners.clear(); };

  return {
    setup, update, dispose,
    hud: (): Hud => {
      const s = stations[nextStation];
      return {
        speed: Math.round(Math.abs(speed) * 3.6), station: Math.min(nextStation + 1, stationCount), stations: stationCount,
        aboard, served, signal: s ? (s.done ? 'green' : 'red') : 'green', prompt, done,
      };
    },
    subscribe: (l: () => void) => { listeners.add(l); return () => { listeners.delete(l); }; },
  };
}

export function TrainSimGame(props: TrainSimGameProps = {}) {
  const game = useRef<ReturnType<typeof createTrainSim> | null>(null);
  if (!game.current) game.current = createTrainSim(props);
  const g = game.current;
  useEffect(() => () => { g.dispose(); }, [g]);
  const [hud, setHud] = useState<Hud>(() => g.hud());
  useEffect(() => { const id = setInterval(() => setHud(g.hud()), 100); return () => clearInterval(id); }, [g]);
  const options = {
    camera: 'chase' as const,
    playerBody: false,
    gameId: 'train-sim-starter',
    touchControls: { buttons: [{ action: 'interact', label: 'Doors' }] },
    startScreen: {
      title: props.title ?? 'Train Simulator',
      subtitle: props.subtitle ?? 'Drive the train, stop at every station and open the doors for the passengers.',
      controls: { touch: 'Pedals to drive and brake · Doors', keyboard: 'W drive · S brake / reverse · E open the doors' },
    },
    setup: (ctx: GameContext) => g.setup(ctx),
    update: (ctx: GameContext, dt: number) => g.update(ctx, dt),
  };
  const chip = { background: '#0f172acc', color: 'white', borderRadius: 8, padding: '4px 10px', fontSize: 15, fontWeight: 600 } as const;
  return <>
    <GameCanvas options={options} />
    <div style={{ position: 'fixed', left: 12, top: 12, display: 'flex', flexDirection: 'column', gap: 6, pointerEvents: 'none', zIndex: 5 }}>
      <span style={chip}>🚆 {hud.speed} km/h</span>
      <span style={chip}>🚉 Station {hud.station} / {hud.stations}</span>
      <span style={chip}>🧍 On board {hud.aboard} · served {hud.served}</span>
      <span style={chip}>🚦 Signal {hud.signal}</span>
    </div>
    {hud.prompt && <div style={{ position: 'fixed', bottom: '22%', left: 0, right: 0, textAlign: 'center', pointerEvents: 'none', zIndex: 5 }}>
      <span style={chip}>{hud.prompt}</span>
    </div>}
  </>;
}
`;

/** The starter as a recipe output, so the kit history (scripts/gameKitHistory.mjs) records every version it writes. */
export function generateTrainSimStarter(): { files: Record<string, string>; dependencies: Array<{ name: string; version: string }>; instructions: string } {
  return { files: { [TRAIN_SIM_STARTER_PATH]: TRAIN_SIM_STARTER }, dependencies: [], instructions: '' };
}
