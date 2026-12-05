/**
 * 🚌 THE BUS DRIVING SIMULATOR STARTER (game-maker plan P5, E5 #8).
 *
 * A ready, playable bus driving simulator, written by the game shell ONLY for a bus / city-bus driving request: drive the
 * kit's bus (src/game/three/objects.ts createBus) along a road through a line of bus stops, stop inside each stop's bay
 * and open the doors so the waiting passengers get on and the ones who want this stop get off. Smooth stops and
 * passengers served score; missing a stop or stopping badly costs. Built ON the 3D shell (GameCanvas: start screen, chase
 * camera, touch pedals) — no asset files, every shape is the kit's own procedural model.
 *
 * The starter reports passengers served to the genre playtest through window.__nbGame.report({ score }).
 *
 * Plain TypeScript/TSX inside a template string (no backticks, no dollar-brace).
 */

export const DRIVING_SIM_STARTER_PATH = 'src/game/BusDrivingGame.tsx';

export const DRIVING_SIM_STARTER = String.raw`import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { GameCanvas } from './GameCanvas';
import type { GameContext } from './Game';
import { state } from './core/state';
import { createBus, createRoad, createVehicleState, driveVehicle, rollWheels, type VehicleState } from './three/objects';
import { createHumanoid } from './three/humanoid';

/** How the bus driving starter plays. Every field is optional. */
export interface BusDrivingGameProps {
  title?: string;
  subtitle?: string;
  /** Bus stops along the route. Default 5. */
  stops?: number;
}

interface Hud { speed: number; stop: number; stops: number; aboard: number; served: number; prompt: string; doors: boolean; done: boolean }

const ROAD_LENGTH = 1400;
const ROAD_WIDTH = 10;
const STOP_GAP = 220;
const BAY_X = ROAD_WIDTH / 2 + 1.6;      // the bay is on the left kerb (India drives on the left, the bus doors are on +X)
const STOP_TOLERANCE = 7;                 // metres along the road: inside the bay
const SLOW = 0.6;                         // m/s: "stopped"

interface BusStop { z: number; waiting: number; sign: THREE.Group; people: THREE.Group[]; done: boolean }

function createBusDriving(props: BusDrivingGameProps) {
  const stopCount = Math.max(1, Math.min(8, Math.floor(props.stops ?? 5)));
  let ctx: GameContext | null = null;
  let bus: THREE.Group | null = null;
  let drive: VehicleState | null = null;
  const stops: BusStop[] = [];
  let nextStop = 0;
  let aboard = 0;
  let served = 0;
  let doors = false;
  let prompt = '';
  let done = false;
  const listeners = new Set<() => void>();
  const notify = () => { for (const l of listeners) { try { l(); } catch { /* a listener's own error */ } } };

  const busStopSign = (z: number): THREE.Group => {
    const g = new THREE.Group();
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 3, 8), new THREE.MeshStandardMaterial({ color: 0x555a60 }));
    pole.position.y = 1.5;
    const board = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.9, 0.08), new THREE.MeshStandardMaterial({ color: 0x1d4ed8, emissive: 0x0b2a7a, emissiveIntensity: 0.4 }));
    board.position.y = 2.7;
    const shelter = new THREE.Mesh(new THREE.BoxGeometry(4, 0.15, 2), new THREE.MeshStandardMaterial({ color: 0x9ca3af }));
    shelter.position.set(0, 3.1, -1.5);
    g.add(pole, board, shelter);
    g.position.set(BAY_X + 3.2, 0, z);
    g.name = 'bus-stop';
    return g;
  };

  const setup = (c: GameContext): THREE.Object3D[] => {
    ctx = c;
    const scene = c.scene;
    const road = createRoad({ length: ROAD_LENGTH, width: ROAD_WIDTH, lanes: 2 });
    road.position.z = ROAD_LENGTH / 2 - 40;
    scene.add(road);
    // Green verges either side.
    const grass = new THREE.MeshStandardMaterial({ color: 0x4d7c3a, roughness: 1 });
    for (const side of [-1, 1]) {
      const verge = new THREE.Mesh(new THREE.BoxGeometry(60, 0.2, ROAD_LENGTH), grass);
      verge.position.set(side * (ROAD_WIDTH / 2 + 30), -0.1, ROAD_LENGTH / 2 - 40);
      verge.receiveShadow = true;
      scene.add(verge);
    }
    // The bus: the kit's own bus, chased from behind.
    bus = createBus({ color: 0xd62828 });
    bus.position.set(2.2, 0, 0);
    scene.add(bus);
    drive = createVehicleState(bus, { maxSpeed: 18, startSpeed: 0, accel: 4, brake: 9 });
    try { c.follow(bus); } catch { /* older shell */ }

    for (let i = 0; i < stopCount; i++) {
      const z = 180 + i * STOP_GAP;
      const sign = busStopSign(z);
      scene.add(sign);
      const waiting = 2 + ((i * 7) % 3);
      const people: THREE.Group[] = [];
      for (let k = 0; k < waiting; k++) {
        try {
          const p = createHumanoid({ shirt: [0xf59e0b, 0x2563eb, 0x16a34a, 0xdc2626][k % 4] });
          p.root.position.set(BAY_X + 2.4 + (k % 2) * 0.9, 0, z - 1.2 + Math.floor(k / 2) * 1.0);
          p.root.rotation.y = -Math.PI / 2;
          scene.add(p.root);
          people.push(p.root);
        } catch { /* older rig */ }
      }
      stops.push({ z, waiting, sign, people, done: false });
    }
    return [];
  };

  const inBay = (s: BusStop): boolean => {
    if (!bus) return false;
    const dz = Math.abs(bus.position.z - s.z);
    return dz <= STOP_TOLERANCE && bus.position.x > ROAD_WIDTH / 2 - 2.5;
  };

  const serveStop = () => {
    const s = stops[nextStop];
    if (!s || !bus || !drive) return;
    if (Math.abs(drive.speed) > SLOW) { prompt = 'Stop the bus first'; notify(); return; }
    if (!inBay(s)) { prompt = 'Pull into the bus stop bay'; notify(); return; }
    doors = !doors;
    if (doors) {
      // Passengers who wanted this stop get off; the ones waiting get on.
      const off = Math.min(aboard, 1 + (nextStop % 2));
      aboard -= off;
      served += off;
      for (let k = 0; k < s.waiting; k++) if (s.people[k]) s.people[k].visible = false;
      aboard += s.waiting;
      s.done = true;
      nextStop++;
      if (nextStop >= stops.length) {
        served += aboard;
        aboard = 0;
        done = true;
        prompt = 'Route complete!';
      } else {
        prompt = 'Passengers on board. Close the doors and drive on.';
      }
    }
    notify();
  };

  const update = (c: GameContext, dt: number) => {
    if (!ctx) ctx = c;
    if (!bus || !drive) return;
    const playing = state.status === 'playing';
    if (playing && !done) {
      drive = driveVehicle(bus, drive, c.input.axis(), dt, { maxSpeed: 18, startSpeed: 0, accel: 4, brake: 9 });
      if (c.input.wasPressed('interact')) serveStop();
    }
    try { rollWheels(bus, drive.speed, dt); } catch { /* older kit */ }
    // Keep the bus on the road and its verges.
    bus.position.x = Math.max(-ROAD_WIDTH / 2 - 3, Math.min(BAY_X + 1.5, bus.position.x));

    let next = prompt;
    const s = stops[nextStop];
    if (done) next = 'Route complete! You served ' + served + ' passengers.';
    else if (s) {
      const ahead = s.z - bus.position.z;
      if (inBay(s) && Math.abs(drive.speed) <= SLOW) next = 'Press Use (E) to open the doors';
      else if (ahead < 60 && ahead > -STOP_TOLERANCE) next = 'Bus stop ahead: slow down and pull into the bay on the left';
      else if (ahead < -STOP_TOLERANCE) next = 'You passed the stop: reverse back into the bay';
      else next = 'Next stop in ' + Math.max(0, Math.round(ahead)) + ' m';
    }
    if (next !== prompt) { prompt = next; notify(); }
    try { (window as unknown as { __nbGame?: { report?: (r: { score: number }) => void } }).__nbGame?.report?.({ score: served }); } catch { /* no hook */ }
  };

  const dispose = () => { listeners.clear(); };

  return {
    setup, update, dispose,
    hud: (): Hud => ({ speed: drive ? Math.round(Math.abs(drive.speed) * 3.6) : 0, stop: Math.min(nextStop + 1, stopCount), stops: stopCount, aboard, served, prompt, doors, done }),
    subscribe: (l: () => void) => { listeners.add(l); return () => { listeners.delete(l); }; },
  };
}

export function BusDrivingGame(props: BusDrivingGameProps = {}) {
  const game = useRef<ReturnType<typeof createBusDriving> | null>(null);
  if (!game.current) game.current = createBusDriving(props);
  const g = game.current;
  useEffect(() => () => { g.dispose(); }, [g]);
  const [hud, setHud] = useState<Hud>(() => g.hud());
  useEffect(() => { const id = setInterval(() => setHud(g.hud()), 100); return () => clearInterval(id); }, [g]);
  const options = {
    camera: 'chase' as const,
    playerBody: false,
    gameId: 'bus-driving-starter',
    touchControls: { buttons: [{ action: 'interact', label: 'Doors' }] },
    startScreen: {
      title: props.title ?? 'Bus Driving Simulator',
      subtitle: props.subtitle ?? 'Drive the bus, stop at every bus stop and open the doors for the passengers.',
      controls: { touch: 'Pedals to drive · steer · Doors', keyboard: 'W / S drive and brake · A / D steer · E open the doors' },
    },
    setup: (ctx: GameContext) => g.setup(ctx),
    update: (ctx: GameContext, dt: number) => g.update(ctx, dt),
  };
  const chip = { background: '#0f172acc', color: 'white', borderRadius: 8, padding: '4px 10px', fontSize: 15, fontWeight: 600 } as const;
  return <>
    <GameCanvas options={options} />
    <div style={{ position: 'fixed', left: 12, top: 12, display: 'flex', flexDirection: 'column', gap: 6, pointerEvents: 'none', zIndex: 5 }}>
      <span style={chip}>🚌 {hud.speed} km/h</span>
      <span style={chip}>🚏 Stop {hud.stop} / {hud.stops}</span>
      <span style={chip}>🧍 On board {hud.aboard} · served {hud.served}</span>
    </div>
    {hud.prompt && <div style={{ position: 'fixed', bottom: '22%', left: 0, right: 0, textAlign: 'center', pointerEvents: 'none', zIndex: 5 }}>
      <span style={chip}>{hud.prompt}</span>
    </div>}
  </>;
}
`;

/** The starter as a recipe output, so the kit history (scripts/gameKitHistory.mjs) records every version it writes. */
export function generateDrivingSimStarter(): { files: Record<string, string>; dependencies: Array<{ name: string; version: string }>; instructions: string } {
  return { files: { [DRIVING_SIM_STARTER_PATH]: DRIVING_SIM_STARTER }, dependencies: [], instructions: '' };
}
