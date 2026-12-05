/**
 * ✈️ THE FLIGHT SIMULATOR STARTER (game-maker plan P5, E5 #8).
 *
 * A ready, playable flight simulator, written by the game shell ONLY for a flight / plane simulator request: take off
 * from a runway in the kit's own aircraft (createAircraft), fly through a line of rings in the sky, then come back and land
 * on the runway. It uses the kit's own flight model (createFlightState / flightInput / flyAircraft: throttle, pitch, roll,
 * stall, gentle landing or crash). Rings passed and a good landing score; a crash costs. Built ON the 3D shell (GameCanvas:
 * start screen, chase camera) — no asset files, every shape is the kit's own procedural model.
 *
 * The starter reports rings passed and landings to the genre playtest through window.__nbGame.report({ score }).
 *
 * Plain TypeScript/TSX inside a template string (no backticks, no dollar-brace).
 */

export const FLIGHT_SIM_STARTER_PATH = 'src/game/FlightSimGame.tsx';

export const FLIGHT_SIM_STARTER = String.raw`import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { GameCanvas } from './GameCanvas';
import type { GameContext } from './Game';
import { state } from './core/state';
import { createAircraft, createFlightState, flightInput, flyAircraft, type FlightState } from './three/flight';

/** How the flight simulator starter plays. Every field is optional. */
export interface FlightSimGameProps {
  title?: string;
  subtitle?: string;
  /** Rings to fly through. Default 5. */
  rings?: number;
}

interface Hud { speed: number; altitude: number; throttle: number; ring: number; rings: number; score: number; prompt: string; done: boolean }

const RUNWAY_LENGTH = 900;
const RUNWAY_WIDTH = 40;
const RING_RADIUS = 16;

interface Ring { centre: THREE.Vector3; normal: THREE.Vector3; mesh: THREE.Mesh; passed: boolean }

function createFlightSim(props: FlightSimGameProps) {
  const ringCount = Math.max(1, Math.min(8, Math.floor(props.rings ?? 5)));
  let ctx: GameContext | null = null;
  let plane: THREE.Group | null = null;
  let flight: FlightState = createFlightState();
  let throttle = 0;
  const rings: Ring[] = [];
  let nextRing = 0;
  let score = 0;
  let tookOff = false;
  let landed = false;
  let prompt = '';
  let done = false;
  const prevPos = new THREE.Vector3();
  const listeners = new Set<() => void>();
  const notify = () => { for (const l of listeners) { try { l(); } catch { /* a listener's own error */ } } };

  const setup = (c: GameContext): THREE.Object3D[] => {
    ctx = c;
    const scene = c.scene;
    // Ground and a runway along +Z, with a dashed centre line.
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(6000, 6000), new THREE.MeshStandardMaterial({ color: 0x4d7c3a, roughness: 1 }));
    ground.rotation.x = -Math.PI / 2;
    ground.position.set(0, -0.05, 1500);
    ground.receiveShadow = true;
    scene.add(ground);
    const runway = new THREE.Mesh(new THREE.BoxGeometry(RUNWAY_WIDTH, 0.1, RUNWAY_LENGTH), new THREE.MeshStandardMaterial({ color: 0x3a3f45, roughness: 0.95 }));
    runway.position.set(0, 0, RUNWAY_LENGTH / 2 - 100);
    scene.add(runway);
    const paint = new THREE.MeshStandardMaterial({ color: 0xf5f5f0 });
    for (let z = -60; z < RUNWAY_LENGTH - 120; z += 40) {
      const dash = new THREE.Mesh(new THREE.BoxGeometry(1, 0.12, 18), paint);
      dash.position.set(0, 0, z);
      scene.add(dash);
    }
    for (const x of [-RUNWAY_WIDTH / 2 + 1, RUNWAY_WIDTH / 2 - 1]) {
      const edge = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.12, RUNWAY_LENGTH), paint);
      edge.position.set(x, 0, RUNWAY_LENGTH / 2 - 100);
      scene.add(edge);
    }

    plane = createAircraft({ kind: 'prop', colour: 0xe5e7eb });
    plane.position.set(0, 1.2, -60);
    scene.add(plane);
    flight = createFlightState();
    try { c.follow(plane); } catch { /* older shell */ }

    // Rings in the sky ahead, a gentle climb then a turn back toward the runway.
    const spots: Array<[number, number, number]> = [];
    for (let i = 0; i < ringCount; i++) {
      const t = i / Math.max(1, ringCount - 1);
      const z = 500 + i * 380;
      const x = Math.sin(t * Math.PI * 1.5) * 260;
      const y = 60 + Math.sin(t * Math.PI) * 90;
      spots.push([x, y, z]);
    }
    for (let i = 0; i < spots.length; i++) {
      const [x, y, z] = spots[i];
      const centre = new THREE.Vector3(x, y, z);
      const nxt = spots[i + 1] ?? [x, y, z + 100];
      const normal = new THREE.Vector3(nxt[0] - x, nxt[1] - y, nxt[2] - z).normalize();
      const mesh = new THREE.Mesh(new THREE.TorusGeometry(RING_RADIUS, 1.2, 10, 36), new THREE.MeshStandardMaterial({ color: 0xfacc15, emissive: 0xf59e0b, emissiveIntensity: 0.6 }));
      mesh.position.copy(centre);
      mesh.lookAt(centre.clone().add(normal));
      scene.add(mesh);
      rings.push({ centre, normal, mesh, passed: false });
    }
    return [];
  };

  const onRunway = (): boolean => {
    if (!plane) return false;
    return Math.abs(plane.position.x) <= RUNWAY_WIDTH / 2 && plane.position.z >= -100 && plane.position.z <= RUNWAY_LENGTH - 100;
  };

  const update = (c: GameContext, dt: number) => {
    if (!ctx) ctx = c;
    if (!plane) return;
    const playing = state.status === 'playing';
    if (playing && !done) {
      prevPos.copy(plane.position);
      const input = flightInput(c.input, throttle);
      throttle = input.throttle;
      const wasOnGround = flight.onGround;
      flight = flyAircraft(plane, flight, input, dt);
      if (wasOnGround && !flight.onGround) tookOff = true;
      // A ring is passed when the plane crosses its plane inside the ring.
      const r = rings[nextRing];
      if (r && tookOff) {
        const a = prevPos.clone().sub(r.centre).dot(r.normal);
        const b = plane.position.clone().sub(r.centre).dot(r.normal);
        if (a < 0 && b >= 0) {
          const hit = prevPos.clone().lerp(plane.position, a / (a - b || 1));
          if (hit.distanceTo(r.centre) <= RING_RADIUS) {
            r.passed = true;
            (r.mesh.material as THREE.MeshStandardMaterial).color.set(0x22c55e);
            (r.mesh.material as THREE.MeshStandardMaterial).emissive.set(0x16a34a);
            nextRing++;
            score += 100;
          }
        }
      }
      // Landing: back on the ground after take-off, and slowed down (on the runway or rolling off it).
      if (tookOff && flight.onGround && (!wasOnGround || flight.speed < 12)) {
        if (flight.crashed) { prompt = 'Crash! Restart to try again.'; done = true; }
        else if (onRunway() && flight.speed < 12) {
          landed = true;
          score += nextRing >= rings.length ? 300 : 100;
          done = true;
          prompt = nextRing >= rings.length ? 'Perfect flight! All rings and a safe landing.' : 'Landed safely.';
        }
      }
      if (flight.crashed && !done) { prompt = 'Crash! Restart to try again.'; done = true; }
    }

    let next = prompt;
    if (!done) {
      if (!tookOff) next = flight.speed * 3.6 < 120 ? 'Full throttle (Shift / Throttle) and pull up (W) at 125 km/h to take off' : 'Pull up (W) to take off';
      else if (nextRing < rings.length) next = 'Fly through the yellow ring ' + (nextRing + 1) + ' / ' + rings.length;
      else next = 'All rings passed: fly back and land gently on the runway';
    }
    if (next !== prompt) { prompt = next; notify(); }
    try { (window as unknown as { __nbGame?: { report?: (r: { score: number }) => void } }).__nbGame?.report?.({ score }); } catch { /* no hook */ }
  };

  const dispose = () => { listeners.clear(); };

  return {
    setup, update, dispose,
    hud: (): Hud => ({
      speed: Math.round(flight.speed * 3.6), altitude: Math.round(flight.altitude), throttle: Math.round(throttle * 100),
      ring: Math.min(nextRing + 1, ringCount), rings: ringCount, score, prompt, done,
    }),
    subscribe: (l: () => void) => { listeners.add(l); return () => { listeners.delete(l); }; },
  };
}

export function FlightSimGame(props: FlightSimGameProps = {}) {
  const game = useRef<ReturnType<typeof createFlightSim> | null>(null);
  if (!game.current) game.current = createFlightSim(props);
  const g = game.current;
  useEffect(() => () => { g.dispose(); }, [g]);
  const [hud, setHud] = useState<Hud>(() => g.hud());
  useEffect(() => { const id = setInterval(() => setHud(g.hud()), 100); return () => clearInterval(id); }, [g]);
  const options = {
    camera: 'chase' as const,
    playerBody: false,
    gameId: 'flight-sim-starter',
    touchControls: { buttons: [{ action: 'sprint', label: 'Throttle +' }, { action: 'brake', label: 'Throttle -' }] },
    startScreen: {
      title: props.title ?? 'Flight Simulator',
      subtitle: props.subtitle ?? 'Take off from the runway, fly through the rings and land safely.',
      controls: { touch: 'Stick to pitch and roll · Throttle + / -', keyboard: 'W / S pitch · A / D roll · Shift throttle up · Ctrl throttle down' },
    },
    setup: (ctx: GameContext) => g.setup(ctx),
    update: (ctx: GameContext, dt: number) => g.update(ctx, dt),
  };
  const chip = { background: '#0f172acc', color: 'white', borderRadius: 8, padding: '4px 10px', fontSize: 15, fontWeight: 600 } as const;
  return <>
    <GameCanvas options={options} />
    <div style={{ position: 'fixed', left: 12, top: 12, display: 'flex', flexDirection: 'column', gap: 6, pointerEvents: 'none', zIndex: 5 }}>
      <span style={chip}>✈️ {hud.speed} km/h</span>
      <span style={chip}>⛰️ Altitude {hud.altitude} m</span>
      <span style={chip}>🔥 Throttle {hud.throttle}%</span>
      <span style={chip}>⭕ Ring {hud.ring} / {hud.rings} · score {hud.score}</span>
    </div>
    {hud.prompt && <div style={{ position: 'fixed', bottom: '22%', left: 0, right: 0, textAlign: 'center', pointerEvents: 'none', zIndex: 5 }}>
      <span style={chip}>{hud.prompt}</span>
    </div>}
  </>;
}
`;

/** The starter as a recipe output, so the kit history (scripts/gameKitHistory.mjs) records every version it writes. */
export function generateFlightSimStarter(): { files: Record<string, string>; dependencies: Array<{ name: string; version: string }>; instructions: string } {
  return { files: { [FLIGHT_SIM_STARTER_PATH]: FLIGHT_SIM_STARTER }, dependencies: [], instructions: '' };
}
