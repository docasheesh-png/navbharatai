// ⚽🏀 THE 3D SPORTS STARTERS — a ready, playable 3D football match and a 3D basketball shooting game (game-maker plan P3,
// E5 #3). Each is one React component on the game shell, written into the user's app only for a request that asks for that
// sport drawn in 3D (gameKitSeed.ts, generate_game_shell). The football match plays by the India games pack's tested
// football rules (src/game/board/football.ts); the basketball game carries its own shot arc and hoop check.

export const FOOTBALL_STARTER_PATH = 'src/game/FootballGame.tsx';
export const BASKETBALL_STARTER_PATH = 'src/game/BasketballGame.tsx';

export const FOOTBALL_STARTER = String.raw`// ⚽ THE 3D FOOTBALL STARTER — a ready, playable football match on the game shell (NavBharatAI).
//
// A full-size pitch with real markings and goals, 5-a-side: you are a home player (the shell's character,
// third-person camera), your team-mates and the other team keep their shape and one of each team goes for the
// ball, each goalkeeper covers the angle. Run into the ball to dribble, Shoot (F / click / Shoot on a phone) to
// kick at the goal you attack, Pass (E / Pass) to a team-mate ahead. The ball rolls, bounces and goes in only
// between the posts and under the bar (the India games pack's tested football rules, src/game/board/football.ts);
// throw-ins, corners and goal kicks restart play; two halves on a match clock; full time ends the game.
//
//   <FootballGame title="Street Cup" />            (render it once from src/App.tsx)
//
// Props: title, subtitle, teams [home, away], players 5 | 7 | 11, minutesPerHalf (real minutes per half).
import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { GameCanvas } from './GameCanvas';
import type { GameContext } from './Game';
import { events } from './core/events';
import { state, setStatus } from './core/state';
import { Entities, type Entity } from './systems/entities';
import {
  footballLayout, pitchCoords, kickBall, stepBall, passTarget, keeperMove, shapeSpot, chaser,
  createFootballMatch, tickMatch, resume as resumeMatch, scoreGoal, scoreline, BALL_RADIUS,
  type Pitch, type Ball, type Team, type FootballMatch, type PlayerSpot,
} from './board/football';

/** How the football starter plays. Every field is optional. */
export interface FootballGameProps {
  title?: string;
  subtitle?: string;
  /** The two teams' names on the scoreboard. Default ['You', 'Rivals']. */
  teams?: [string, string];
  /** Players per side, including the keeper. Default 5. */
  players?: 5 | 7 | 11;
  /** Real minutes per half. Default 2. */
  minutesPerHalf?: number;
}

/** Read-only extras of the match, for the on-screen overlay. */
interface Hud { line: string; banner: string; hasBall: boolean; over: boolean }

type Role = 'you' | 'mate' | 'rival' | 'keeper-home' | 'keeper-away';

interface Footballer {
  /** Kick-off spot from the rules (formation, team, role). */
  spot: PlayerSpot;
  role: Role;
  entity: Entity | null; // null = the shell's player (you)
  pos(): { x: number; z: number };
  /** Seconds before this player can take the ball again after kicking it. */
  kickLock?: number;
  /** Seconds this computer player has held the ball. */
  holdBall?: number;
}

const HOME_KIT = { shirt: 0x1d4ed8, trousers: 0xf8fafc };
const AWAY_KIT = { shirt: 0xdc2626, trousers: 0x1f2937 };
const KEEPER_SHIRT = { home: 0x16a34a, away: 0xf59e0b };
const FOOTBALLER_SPEED = { speed: 3, chaseSpeed: 5.6, detectRadius: 0, loseRadius: 0, attackRadius: 0.5, separation: 1.2, separationRadius: 2, turnRate: 6 };

const dist2 = (a: { x: number; z: number }, b: { x: number; z: number }) => Math.hypot(a.x - b.x, a.z - b.z);

/** Pitch markings as one flat canvas texture (lines only, transparent elsewhere). */
function markingsTexture(p: Pitch): THREE.CanvasTexture | null {
  const ppm = 8; // pixels per metre
  const margin = 3;
  const w = Math.round((p.length + margin * 2) * ppm), h = Math.round((p.width + margin * 2) * ppm);
  const canvas = document.createElement('canvas');
  canvas.width = w; canvas.height = h;
  const g = canvas.getContext('2d');
  if (!g) return null;
  g.clearRect(0, 0, w, h);
  g.strokeStyle = 'rgba(255,255,255,0.92)';
  g.fillStyle = 'rgba(255,255,255,0.92)';
  g.lineWidth = 0.12 * ppm;
  // Pitch coordinates: a along the length (the home team attacks +a), s across. Canvas x = a, y = s.
  const X = (a: number) => (a + p.length / 2 + margin) * ppm;
  const Y = (s: number) => (s + p.width / 2 + margin) * ppm;
  const L = p.length / 2, W = p.width / 2;
  g.strokeRect(X(-L), Y(-W), p.length * ppm, p.width * ppm);
  g.beginPath(); g.moveTo(X(0), Y(-W)); g.lineTo(X(0), Y(W)); g.stroke();
  g.beginPath(); g.arc(X(0), Y(0), 9.15 * ppm, 0, Math.PI * 2); g.stroke();
  const dot = (a: number, s: number) => { g.beginPath(); g.arc(X(a), Y(s), 0.18 * ppm, 0, Math.PI * 2); g.fill(); };
  dot(0, 0);
  for (const end of [-1, 1] as const) {
    const box = (depth: number, wide: number) => g.strokeRect(Math.min(X(end * L), X(end * (L - depth))), Y(-wide / 2), depth * ppm, wide * ppm);
    box(16.5, 40.32);
    box(5.5, 18.32);
    dot(end * (L - 11), 0);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.anisotropy = 4;
  return tex;
}

function createFootball(props: FootballGameProps) {
  const perSide = props.players ?? 5;
  const pitch: Pitch = footballLayout({ players: perSide });
  let match: FootballMatch = createFootballMatch({ teams: props.teams ?? ['You', 'Rivals'], minutesPerHalf: props.minutesPerHalf ?? 2 });
  let ctx: GameContext | null = null;
  let people: Entities | null = null;
  let ballMesh: THREE.Mesh | null = null;
  let ball: Ball = { ...pitch.centreSpot, y: BALL_RADIUS, vx: 0, vy: 0, vz: 0 };
  let lastTouch: Team = 'home';
  let owner: Footballer | null = null; // who dribbles the ball
  let freeze = 0; // seconds of dead ball (kick-off, restart, goal celebration)
  let banner = '';
  let bannerFor = 0;
  let halfTimeShown = false;
  let over = false;
  const footballers: Footballer[] = [];
  const offs: Array<() => void> = [];
  let aiClock = 0;

  const say = (text: string, seconds = 2.2) => { banner = text; bannerFor = seconds; };

  const placeBall = (at: { x: number; z: number }) => {
    ball = { x: at.x, y: BALL_RADIUS, z: at.z, vx: 0, vy: 0, vz: 0 };
    owner = null;
  };

  const kickOff = (team: Team) => {
    for (const f of footballers) {
      if (f.entity) f.entity.controller.teleport(f.spot.x, 0, f.spot.z);
    }
    // You start just behind the centre circle in your own half.
    const you = footballers.find((f) => f.role === 'you');
    if (you && ctx) ctx.player.teleport(you.spot.x, 0, you.spot.z);
    placeBall(pitch.centreSpot);
    freeze = 1.2;
    lastTouch = team;
    say(team === 'home' ? 'Kick-off' : 'Their kick-off', 1.2);
  };

  const resetMatch = () => {
    match = createFootballMatch({ teams: props.teams ?? ['You', 'Rivals'], minutesPerHalf: props.minutesPerHalf ?? 2 });
    over = false;
    halfTimeShown = false;
    kickOff('home');
  };

  const addGoal = (scene: THREE.Scene, team: Team, solid: THREE.Object3D[]) => {
    const goal = pitch.goals[team];
    const post = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.5 });
    const gw = 7.32, gh = 2.44;
    const sideDir = pitch.side;
    for (const s of [-1, 1]) {
      const p = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, gh, 10), post);
      p.position.set(goal.centre.x + sideDir.x * s * gw / 2, gh / 2, goal.centre.z + sideDir.z * s * gw / 2);
      p.name = 'goal-post';
      scene.add(p);
      solid.push(p);
    }
    const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, gw + 0.2, 10), post);
    bar.position.set(goal.centre.x, gh, goal.centre.z);
    // The bar lies across the goal (across = side).
    bar.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(sideDir.x, 0, sideDir.z));
    bar.name = 'goal-crossbar';
    scene.add(bar);
    // Net: a see-through box behind the line.
    const back = 2;
    // Back posts and side bars hold the net up, so the goal reads as a goal from far away.
    const frame = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.6 });
    for (const s of [-1, 1]) {
      const bp = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, gh * 0.8, 8), frame);
      bp.position.set(goal.centre.x + sideDir.x * s * gw / 2 - goal.into.x * back, gh * 0.4, goal.centre.z + sideDir.z * s * gw / 2 - goal.into.z * back);
      bp.name = 'goal-back-post';
      scene.add(bp);
      const side = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, Math.hypot(back, gh * 0.2), 8), frame);
      side.position.set(goal.centre.x + sideDir.x * s * gw / 2 - goal.into.x * back / 2, gh * 0.9, goal.centre.z + sideDir.z * s * gw / 2 - goal.into.z * back / 2);
      side.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(-goal.into.x * back, -gh * 0.2, -goal.into.z * back).normalize());
      side.name = 'goal-side-bar';
      scene.add(side);
    }
    const net = new THREE.Mesh(
      new THREE.BoxGeometry(Math.abs(pitch.along.x) > 0.5 ? back : gw, gh, Math.abs(pitch.along.x) > 0.5 ? gw : back),
      new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.28, side: THREE.DoubleSide, depthWrite: false }),
    );
    net.position.set(goal.centre.x - goal.into.x * back / 2, gh / 2, goal.centre.z - goal.into.z * back / 2);
    net.name = 'goal-net';
    scene.add(net);
  };

  const setup = (c: GameContext): THREE.Object3D[] => {
    ctx = c;
    const scene = c.scene;
    // THE GROUND: a slab whose top is y = 0, returned from setup so everyone stands on it (a plain plane is no collider).
    // The pitch lies along z (heading 0): its LENGTH is the z side of the slab, its WIDTH the x side.
    const alongX = Math.abs(pitch.along.x) > 0.5;
    const ground = new THREE.Mesh(
      new THREE.BoxGeometry(alongX ? pitch.length + 16 : pitch.width + 16, 1, alongX ? pitch.width + 16 : pitch.length + 16),
      new THREE.MeshStandardMaterial({ color: 0x2f7d32, roughness: 1 }),
    );
    ground.position.y = -0.5;
    ground.receiveShadow = true;
    ground.name = 'pitch-ground';
    scene.add(ground);
    const tex = markingsTexture(pitch);
    if (tex) {
      const lines = new THREE.Mesh(
        new THREE.PlaneGeometry(alongX ? pitch.length + 6 : pitch.width + 6, alongX ? pitch.width + 6 : pitch.length + 6),
        new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false }),
      );
      lines.rotation.x = -Math.PI / 2;
      // The texture's x runs along the pitch length (a): turn the plane a quarter when the pitch lies along z.
      if (!alongX) lines.rotation.z = Math.PI / 2;
      lines.position.y = 0.01;
      lines.name = 'pitch-markings';
      scene.add(lines);
    }
    const solid: THREE.Object3D[] = [ground];
    // Invisible walls round the run-off, so nobody walks off the ground and falls.
    const wallX = (alongX ? pitch.length : pitch.width) / 2 + 7, wallZ = (alongX ? pitch.width : pitch.length) / 2 + 7;
    for (const [x, z, w, d] of [[0, -wallZ, wallX * 2 + 2, 1], [0, wallZ, wallX * 2 + 2, 1], [-wallX, 0, 1, wallZ * 2 + 2], [wallX, 0, 1, wallZ * 2 + 2]] as const) {
      const wall = new THREE.Mesh(new THREE.BoxGeometry(w, 6, d), new THREE.MeshBasicMaterial({ visible: false }));
      wall.position.set(x, 3, z);
      wall.name = 'pitch-boundary';
      scene.add(wall);
      solid.push(wall);
    }
    addGoal(scene, 'home', solid);
    addGoal(scene, 'away', solid);

    // THE BALL
    ballMesh = new THREE.Mesh(
      new THREE.SphereGeometry(0.22, 20, 14),
      new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.6 }),
    );
    ballMesh.castShadow = true;
    ballMesh.name = 'football';
    scene.add(ballMesh);

    // THE PLAYERS: you are a home outfield player; the others are kit people moved by the rules.
    people = new Entities(c);
    const home = pitch.players.filter((p) => p.team === 'home');
    const away = pitch.players.filter((p) => p.team === 'away');
    const youSpot = home.find((p) => p.role === 'FW') ?? home[home.length - 1];
    for (const spot of pitch.players) {
      const isYou = spot === youSpot;
      let role: Role;
      if (isYou) role = 'you';
      else if (spot.role === 'GK') role = spot.team === 'home' ? 'keeper-home' : 'keeper-away';
      else role = spot.team === 'home' ? 'mate' : 'rival';
      let entity: Entity | null = null;
      if (!isYou) {
        const kit = spot.team === 'home' ? HOME_KIT : AWAY_KIT;
        const shirt = spot.role === 'GK' ? KEEPER_SHIRT[spot.team] : kit.shirt;
        entity = people.spawn({
          x: spot.x, z: spot.z, kind: spot.team === 'home' ? 'teammate' : 'rival', hostile: false,
          ai: FOOTBALLER_SPEED, body: { shirt, trousers: kit.trousers },
        });
      }
      footballers.push({ spot, role, entity, pos: () => (entity ? entity.object.position : c.player.object.position) });
    }
    c.player.teleport(youSpot.x, 0, youSpot.z);
    kickOff('home');

    offs.push(events.on('GAME_STARTED', resetMatch));
    return solid;
  };

  const team = (t: Team) => footballers.filter((f) => f.spot.team === t);
  const spotOf = (f: Footballer): PlayerSpot => ({ ...f.spot, x: f.pos().x, z: f.pos().z });

  const facing = (): { x: number; z: number } => {
    const yaw = ctx?.hero ? ctx.hero.root.rotation.y : 0;
    return { x: Math.sin(yaw), z: Math.cos(yaw) };
  };

  const kick = (f: Footballer, target: { x: number; z: number }, power: number, loft: number) => {
    ball = kickBall({ ...ball, x: f.pos().x + (target.x - f.pos().x) / (dist2(f.pos(), target) || 1) * 0.6, z: f.pos().z + (target.z - f.pos().z) / (dist2(f.pos(), target) || 1) * 0.6 }, target, { power, loft });
    lastTouch = f.spot.team;
    owner = null;
    f.kickLock = 0.35;
  };

  const restart = (at: { x: number; z: number }, forTeam: Team, label: string) => {
    placeBall(at);
    freeze = 1;
    lastTouch = forTeam;
    say(label, 1.2);
  };

  const update = (c: GameContext, dt: number) => {
    if (!ctx) return;
    if (bannerFor > 0) { bannerFor -= dt; if (bannerFor <= 0) banner = ''; }
    try { (window as unknown as { __nbGame?: { report?: (r: { ball: { x: number; y: number; z: number } }) => void } }).__nbGame?.report?.({ ball: { x: ball.x, y: ball.y, z: ball.z } }); } catch { /* no hook: an older shell */ }
    if (ballMesh) {
      ballMesh.position.set(ball.x, ball.y, ball.z);
      const sp = Math.hypot(ball.vx, ball.vz);
      if (sp > 0.05) ballMesh.rotateOnWorldAxis(new THREE.Vector3(ball.vz / sp, 0, -ball.vx / sp), (sp * dt) / 0.22);
    }
    if (state.status !== 'playing') return;

    // HALF TIME / FULL TIME (the rules' clock).
    if (match.phase === 'half-time') {
      if (!halfTimeShown) { halfTimeShown = true; say('Half time', 3); }
      freeze -= dt;
      if (freeze <= 0 && bannerFor <= 0) { match = resumeMatch(match); kickOff(match.kickOff); }
      return;
    }
    if (over) return;

    for (const f of footballers) if (f.kickLock) f.kickLock = Math.max(0, f.kickLock - dt);

    if (freeze > 0) {
      freeze -= dt;
      return;
    }
    match = tickMatch(match, dt);
    if (match.phase === 'half-time') { freeze = 3.2; return; }
    if (match.phase === 'full-time') {
      over = true;
      say(match.result ?? 'Full time', 60);
      setStatus(match.score.home >= match.score.away ? 'won' : 'gameover');
      return;
    }

    // DRIBBLING: a player running into the ball takes it along at his feet.
    const speed = Math.hypot(ball.vx, ball.vy, ball.vz);
    if (speed < 9) {
      let nearest: Footballer | null = null, nd = 1.15;
      for (const f of footballers) {
        if (f.kickLock) continue;
        const d = dist2(f.pos(), ball);
        if (d < nd) { nd = d; nearest = f; }
      }
      owner = nearest;
    } else owner = null;
    if (owner) {
      const p = owner.pos();
      const dir = owner.role === 'you' ? facing() : { x: ball.x - p.x, z: ball.z - p.z };
      const dl = Math.hypot(dir.x, dir.z) || 1;
      const tx = p.x + (dir.x / dl) * 0.9, tz = p.z + (dir.z / dl) * 0.9;
      ball = { ...ball, x: ball.x + (tx - ball.x) * Math.min(1, dt * 10), z: ball.z + (tz - ball.z) * Math.min(1, dt * 10) };
      if (owner.role !== 'keeper-home' && owner.role !== 'keeper-away') lastTouch = owner.spot.team;
    }

    // YOUR KICKS: Shoot (attack) at the goal you attack; Pass (interact) to the most open team-mate ahead.
    const you = footballers.find((f) => f.role === 'you');
    if (you && dist2(you.pos(), ball) < 2.2) {
      if (c.input.wasPressed('attack')) {
        const goal = pitch.goals.away;
        const aimS = (Math.random() - 0.5) * 4.5;
        const target = { x: goal.centre.x + pitch.side.x * aimS, z: goal.centre.z + pitch.side.z * aimS };
        const d = dist2(you.pos(), goal.centre);
        kick(you, target, Math.min(0.95, 0.55 + d / 90), d > 22 ? 0.18 : 0.05);
      } else if (c.input.wasPressed('interact')) {
        const mates = team('home').map(spotOf);
        const rivals = team('away').map((f) => f.pos());
        const to = passTarget(pitch, spotOf(you), mates, rivals);
        if (to) kick(you, to, 0.45, 0);
        else { const fdir = facing(); kick(you, { x: you.pos().x + fdir.x * 12, z: you.pos().z + fdir.z * 12 }, 0.45, 0); }
      }
    }

    // THE OTHERS: keep the team's shape; one of each team goes for the ball; keepers cover the angle.
    aiClock -= dt;
    if (aiClock <= 0) {
      aiClock = 0.25;
      for (const t of ['home', 'away'] as Team[]) {
        const spots = team(t).map(spotOf);
        const chase = chaser(pitch, spots, t, ball);
        for (const f of team(t)) {
          if (!f.entity) continue;
          if (f.role === 'keeper-home' || f.role === 'keeper-away') {
            const k = keeperMove(pitch, t, ball);
            f.entity.goTo(k.to);
            continue;
          }
          if (chase && chase.number === f.spot.number && chase.team === f.spot.team) { f.entity.goTo({ x: ball.x, z: ball.z }); continue; }
          f.entity.goTo(shapeSpot(pitch, f.spot, ball));
        }
      }
    }
    // A computer player with the ball plays it: shoot when close to the goal it attacks, else pass or dribble on.
    if (owner && owner.entity && !owner.kickLock && owner.role !== 'keeper-home' && owner.role !== 'keeper-away') {
      owner.holdBall = (owner.holdBall ?? 0) + dt;
      if (owner.holdBall > 0.9) {
        owner.holdBall = 0;
        const goal = owner.spot.team === 'home' ? pitch.goals.away : pitch.goals.home;
        const d = dist2(owner.pos(), goal.centre);
        if (d < 24) kick(owner, goal.centre, 0.7, 0.08);
        else {
          const mates = team(owner.spot.team).map(spotOf);
          const rivals = team(owner.spot.team === 'home' ? 'away' : 'home').map((f) => f.pos());
          const to = passTarget(pitch, spotOf(owner), mates, rivals);
          if (to) kick(owner, to, 0.45, 0);
          else kick(owner, goal.centre, 0.4, 0);
        }
      }
    } else if (owner) owner.holdBall = 0;
    // Keepers holding the ball clear it up the pitch.
    if (owner && (owner.role === 'keeper-home' || owner.role === 'keeper-away')) {
      owner.holdBall = (owner.holdBall ?? 0) + dt;
      if (owner.holdBall > 1.2) {
        owner.holdBall = 0;
        const ahead = owner.spot.team === 'home' ? 1 : -1;
        kick(owner, { x: pitch.centre.x + pitch.along.x * ahead * 30, z: pitch.centre.z + pitch.along.z * ahead * 30 }, 0.7, 0.5);
      }
    }

    // THE BALL: physics, goals and restarts from the rules.
    const steps = Math.max(1, Math.ceil(dt / 0.033));
    for (let i = 0; i < steps; i++) {
      const r = stepBall(ball, dt / steps, pitch, lastTouch);
      ball = r.ball;
      // Goal posts: the ball bounces off a post.
      for (const t of ['home', 'away'] as Team[]) {
        const goal = pitch.goals[t];
        for (const post of [goal.leftPost, goal.rightPost]) {
          const d = dist2(ball, post);
          if (d < 0.28 && ball.y < 2.5) {
            const nx = (ball.x - post.x) / (d || 1), nz = (ball.z - post.z) / (d || 1);
            const dot = ball.vx * nx + ball.vz * nz;
            if (dot < 0) ball = { ...ball, vx: ball.vx - 1.6 * dot * nx, vz: ball.vz - 1.6 * dot * nz };
          }
        }
      }
      if (r.goal) {
        match = scoreGoal(match, r.goal, r.goal === 'home' ? 'You' : '');
        const next = match.kickOff;
        say((r.goal === 'home' ? 'GOAL! ' : 'Goal for ' + match.teams.away + '! ') + scoreline(match), 2.6);
        // Kick-off after the celebration.
        for (const f of footballers) if (f.entity) f.entity.controller.teleport(f.spot.x, 0, f.spot.z);
        const me = footballers.find((f) => f.role === 'you');
        if (me) c.player.teleport(me.spot.x, 0, me.spot.z);
        placeBall(pitch.centreSpot);
        freeze = 2.6;
        lastTouch = next;
        break;
      }
      if (r.out) {
        const label = r.out.kind === 'throw-in' ? 'Throw-in' : r.out.kind === 'corner' ? 'Corner' : 'Goal kick';
        restart(r.out.at, r.out.team, label + ' · ' + match.teams[r.out.team]);
        break;
      }
    }
  };

  const hud = (): Hud => ({
    line: scoreline(match),
    banner,
    hasBall: !!owner && owner.role === 'you',
    over,
  });

  const dispose = () => {
    for (const off of offs.splice(0)) off();
    people?.dispose();
  };

  return { setup, update, hud, dispose };
}

/** The ready 3D football match: <FootballGame title="Street Cup" />. */
export function FootballGame(props: FootballGameProps = {}) {
  const game = useRef<ReturnType<typeof createFootball> | null>(null);
  if (!game.current) game.current = createFootball(props);
  const turned = useRef(false);
  const g = game.current;
  useEffect(() => () => { g.dispose(); }, [g]);
  const [hud, setHud] = useState<Hud>(() => g.hud());
  useEffect(() => { const id = setInterval(() => setHud(g.hud()), 150); return () => clearInterval(id); }, [g]);
  const options = {
    camera: 'third-person' as const,
    lighting: 'day' as const,
    gameId: 'football-starter',
    crosshair: false,
    // A sports view is turned by dragging; capturing the mouse on a click would pause the match when the lock is lost.
    pointerLock: false,
    touchControls: { buttons: [{ action: 'attack', label: 'Shoot' }, { action: 'interact', label: 'Pass' }, { action: 'sprint', label: 'Run' }] },
    startScreen: {
      title: props.title ?? 'Football',
      subtitle: props.subtitle ?? 'Score more goals than the other team before full time.',
      controls: { touch: 'Left thumb to move · Shoot · Pass · Run', keyboard: 'WASD to move · F or click to shoot · E to pass · Shift to run · Esc to pause' },
    },
    setup: (ctx: GameContext) => g.setup(ctx),
    update: (ctx: GameContext, dt: number) => g.update(ctx, dt),
  };
  const chip = { background: '#0f172acc', color: 'white', borderRadius: 8, padding: '4px 12px', fontSize: 16, fontWeight: 700 } as const;
  return <>
    <GameCanvas options={options} onReady={(shell) => {
      // The kit's third-person camera rests on the +Z side of the player, looking toward −Z (the goal the home team
      // defends). Turn it half a circle so it looks up the pitch at the goal you attack, and W runs that way.
      try {
        if (!turned.current) {
          turned.current = true;
          shell.rig.look(Math.PI / 0.0025, 0);
        }
      } catch { /* an older rig: the player turns the view by hand */ }
    }} />
    <div style={{ position: 'fixed', top: 10, left: 0, right: 0, display: 'flex', justifyContent: 'center', pointerEvents: 'none', zIndex: 5 }}>
      <span style={chip}>⚽ {hud.line}</span>
    </div>
    {hud.hasBall && !hud.banner && <div style={{ position: 'fixed', bottom: 14, left: 0, right: 0, textAlign: 'center', color: 'white', fontSize: 15, pointerEvents: 'none', zIndex: 5, textShadow: '0 1px 4px #000' }}>
      You have the ball · Shoot (F) · Pass (E)
    </div>}
    {hud.banner && <div style={{ position: 'fixed', top: '24%', left: 0, right: 0, textAlign: 'center', color: '#fde68a', fontSize: 34, fontWeight: 800, pointerEvents: 'none', zIndex: 5, textShadow: '0 2px 6px #000' }}>
      {hud.banner}
    </div>}
  </>;
}`;

export const BASKETBALL_STARTER = String.raw`// 🏀 THE 3D BASKETBALL STARTER — a ready, playable basketball shooting game on the game shell (NavBharatAI).
//
// A half court with real markings and a hoop 3.05 m high. You (the shell's character, third-person camera) have the
// ball: it bounces at your side while you dribble. Shoot (hold F / click / Shoot on a phone to charge the power, let go
// to shoot) sends the ball on an arc to the hoop; it scores when it drops through the ring (2 points, 3 from behind the
// arc), bounces off the ring and the backboard otherwise. After every shot the ball comes back to you. A shot clock
// (default 60 s) ends the round; your best score is kept.
//
//   <BasketballGame title="Street Hoops" />        (render it once from src/App.tsx)
//
// Props: title, subtitle, seconds (the round length), target (a score to reach to win, 0 = just beat your best).
import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { GameCanvas } from './GameCanvas';
import type { GameContext } from './Game';
import { events } from './core/events';
import { state, addScore, setStatus } from './core/state';

/** How the basketball starter plays. Every field is optional. */
export interface BasketballGameProps {
  title?: string;
  subtitle?: string;
  /** Seconds in a round. Default 60. */
  seconds?: number;
  /** Reach this score to win. Default 0: the round ends on the clock, and the best score is kept. */
  target?: number;
}

interface Hud { time: number; shots: number; made: number; power: number; charging: boolean; banner: string; best: number }

// Real sizes (FIBA): court 15 m wide × 14 m long (half), ring 3.05 m high, 0.45 m across, three-point arc 6.75 m.
const COURT_HALF_WIDTH = 7.5;
const HALF_LENGTH = 14;
const HOOP_HEIGHT = 3.05;
const RING_RADIUS = 0.225;
const BALL_RADIUS = 0.12;
const BACKBOARD_FROM_END = 1.2;
const THREE_POINT = 6.75;
const GRAVITY = 9.81;

interface Vec { x: number; y: number; z: number }

function courtTexture(): THREE.CanvasTexture | null {
  const ppm = 40;
  const w = Math.round(COURT_HALF_WIDTH * 2 * ppm), h = Math.round(HALF_LENGTH * ppm);
  const canvas = document.createElement('canvas');
  canvas.width = w; canvas.height = h;
  const g = canvas.getContext('2d');
  if (!g) return null;
  g.fillStyle = '#c8894a';
  g.fillRect(0, 0, w, h);
  // The key (painted area) at the basket end (top of the canvas).
  g.fillStyle = '#9a4f2a';
  g.fillRect(w / 2 - 2.45 * ppm, 0, 4.9 * ppm, 5.8 * ppm);
  g.strokeStyle = 'rgba(255,255,255,0.95)';
  g.lineWidth = 0.05 * ppm;
  g.strokeRect(2, 2, w - 4, h - 4);
  g.strokeRect(w / 2 - 2.45 * ppm, 0, 4.9 * ppm, 5.8 * ppm);
  // Free-throw circle and the three-point arc, centred on the basket (1.575 m from the end line).
  const bx = w / 2, bz = 1.575 * ppm;
  g.beginPath(); g.arc(bx, 5.8 * ppm, 1.8 * ppm, 0, Math.PI * 2); g.stroke();
  g.beginPath(); g.arc(bx, bz, THREE_POINT * ppm, 0.1, Math.PI - 0.1); g.stroke();
  const tex = new THREE.CanvasTexture(canvas);
  tex.anisotropy = 4;
  return tex;
}

function createBasketball(props: BasketballGameProps) {
  const roundSeconds = Math.max(10, props.seconds ?? 60);
  const target = Math.max(0, props.target ?? 0);
  // The basket is at −Z: the end line z = −HALF_LENGTH, the hoop 1.575 m in front of it.
  const hoop: Vec = { x: 0, y: HOOP_HEIGHT, z: -HALF_LENGTH + 1.575 };
  let ctx: GameContext | null = null;
  let ballMesh: THREE.Mesh | null = null;
  let ball: Vec & { vx: number; vy: number; vz: number } = { x: 0, y: BALL_RADIUS, z: 0, vx: 0, vy: 0, vz: 0 };
  let mode: 'held' | 'flight' | 'loose' = 'held';
  let shotFrom: Vec = { x: 0, y: 0, z: 0 };
  let scoredThisShot = false;
  let charge = 0;
  let charging = false;
  let time = roundSeconds;
  let shots = 0;
  let made = 0;
  let banner = '';
  let bannerFor = 0;
  let over = false;
  let best = 0;
  let bounceClock = 0;
  let looseFor = 0;
  const offs: Array<() => void> = [];
  const bestKey = 'nbg-basketball-best';

  try { best = Number(localStorage.getItem(bestKey)) || 0; } catch { /* no storage: no best kept */ }

  const say = (text: string, seconds = 1.6) => { banner = text; bannerFor = seconds; };

  const playerPos = (): Vec => (ctx ? ctx.player.object.position : { x: 0, y: 0, z: 0 });
  const facing = (): { x: number; z: number } => {
    const yaw = ctx?.hero ? ctx.hero.root.rotation.y : Math.PI;
    return { x: Math.sin(yaw), z: Math.cos(yaw) };
  };

  const giveBall = () => {
    mode = 'held';
    scoredThisShot = false;
  };

  const resetRound = () => {
    time = roundSeconds;
    shots = 0;
    made = 0;
    over = false;
    charge = 0;
    charging = false;
    giveBall();
    if (ctx) ctx.player.teleport(0, 0, -HALF_LENGTH + 8);
  };

  const setup = (c: GameContext): THREE.Object3D[] => {
    ctx = c;
    const scene = c.scene;
    const solid: THREE.Object3D[] = [];
    // THE FLOOR: a slab whose top is y = 0, returned from setup so the player stands on it.
    const floor = new THREE.Mesh(new THREE.BoxGeometry(COURT_HALF_WIDTH * 2 + 8, 1, HALF_LENGTH + 12), new THREE.MeshStandardMaterial({ color: 0x8a5a36, roughness: 1 }));
    floor.position.set(0, -0.5, -1);
    floor.receiveShadow = true;
    floor.name = 'court-floor';
    scene.add(floor);
    solid.push(floor);
    const tex = courtTexture();
    const court = new THREE.Mesh(
      new THREE.PlaneGeometry(COURT_HALF_WIDTH * 2, HALF_LENGTH),
      tex ? new THREE.MeshStandardMaterial({ map: tex, roughness: 0.8 }) : new THREE.MeshStandardMaterial({ color: 0xc8894a }),
    );
    court.rotation.x = -Math.PI / 2;
    court.position.set(0, 0.01, -HALF_LENGTH / 2);
    court.receiveShadow = true;
    court.name = 'basketball-court';
    scene.add(court);

    // THE HOOP: pole behind the end line, backboard, ring and net.
    const metal = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.5, metalness: 0.4 });
    const pole = new THREE.Mesh(new THREE.BoxGeometry(0.2, 3.9, 0.2), metal);
    pole.position.set(0, 1.95, -HALF_LENGTH - BACKBOARD_FROM_END + 0.3);
    pole.name = 'hoop-pole';
    scene.add(pole);
    const board = new THREE.Mesh(new THREE.BoxGeometry(1.8, 1.05, 0.05), new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.3, transparent: true, opacity: 0.85 }));
    board.position.set(0, 3.35, -HALF_LENGTH - BACKBOARD_FROM_END + 0.8);
    board.name = 'backboard';
    scene.add(board);
    const square = new THREE.Mesh(new THREE.PlaneGeometry(0.59, 0.45), new THREE.MeshBasicMaterial({ color: 0x111827 }));
    const inner = new THREE.Mesh(new THREE.PlaneGeometry(0.53, 0.39), new THREE.MeshBasicMaterial({ color: 0xf8fafc }));
    square.position.set(0, 3.2, board.position.z + 0.03);
    inner.position.set(0, 3.2, board.position.z + 0.035);
    scene.add(square, inner);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(RING_RADIUS, 0.02, 8, 32), new THREE.MeshStandardMaterial({ color: 0xf97316, roughness: 0.4 }));
    ring.rotation.x = Math.PI / 2;
    ring.position.set(hoop.x, hoop.y, hoop.z);
    ring.name = 'hoop-ring';
    scene.add(ring);
    const net = new THREE.Mesh(new THREE.CylinderGeometry(RING_RADIUS, RING_RADIUS * 0.7, 0.4, 16, 1, true), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.45, side: THREE.DoubleSide, depthWrite: false }));
    net.position.set(hoop.x, hoop.y - 0.2, hoop.z);
    net.name = 'hoop-net';
    scene.add(net);

    // Invisible walls round the court so nobody walks off it.
    for (const [x, z, w, d] of [[0, -HALF_LENGTH - 3.5, COURT_HALF_WIDTH * 2 + 10, 1], [0, 4, COURT_HALF_WIDTH * 2 + 10, 1], [-COURT_HALF_WIDTH - 3.5, -HALF_LENGTH / 2, 1, HALF_LENGTH + 10], [COURT_HALF_WIDTH + 3.5, -HALF_LENGTH / 2, 1, HALF_LENGTH + 10]] as const) {
      const wall = new THREE.Mesh(new THREE.BoxGeometry(w, 6, d), new THREE.MeshBasicMaterial({ visible: false }));
      wall.position.set(x, 3, z);
      wall.name = 'court-boundary';
      scene.add(wall);
      solid.push(wall);
    }

    ballMesh = new THREE.Mesh(new THREE.SphereGeometry(BALL_RADIUS, 20, 14), new THREE.MeshStandardMaterial({ color: 0xea580c, roughness: 0.7 }));
    ballMesh.castShadow = true;
    ballMesh.name = 'basketball';
    scene.add(ballMesh);

    c.player.teleport(0, 0, -HALF_LENGTH + 8);
    offs.push(events.on('GAME_STARTED', resetRound));
    return solid;
  };

  /**
   * Launch the ball from the player's hands on an arc that drops through the hoop when the power is right (about half).
   * The flight time grows with the distance; the power scales the launch, so too soft falls short and too hard goes long.
   */
  const shoot = (power: number) => {
    const p = playerPos();
    const start = { x: p.x, y: 2.1, z: p.z };
    const dx = hoop.x - start.x, dz = hoop.z - start.z;
    const dist = Math.hypot(dx, dz);
    // Solved for the descending crossing of the ring's height: vy² = 2g(apex − start), apex above the ring.
    const apex = hoop.y + 1.1;
    const vyIdeal = Math.sqrt(2 * GRAVITY * (apex - start.y));
    const tDown = (vyIdeal + Math.sqrt(Math.max(0, vyIdeal * vyIdeal - 2 * GRAVITY * (hoop.y - start.y)))) / GRAVITY;
    const k = 0.9 + power * 0.2;
    ball = {
      ...start,
      vx: (dx / tDown) * k,
      vz: (dz / tDown) * k,
      vy: vyIdeal * (0.97 + power * 0.06),
    };
    mode = 'flight';
    shotFrom = { ...p };
    shots++;
    scoredThisShot = false;
  };

  const scoreShot = () => {
    const three = Math.hypot(shotFrom.x - hoop.x, shotFrom.z - hoop.z) > THREE_POINT;
    const pts = three ? 3 : 2;
    made++;
    addScore(pts);
    say(three ? 'THREE! +3' : 'BUCKET! +2');
    if (state.score > best) {
      best = state.score;
      try { localStorage.setItem(bestKey, String(best)); } catch { /* no storage */ }
    }
    if (target > 0 && state.score >= target) {
      over = true;
      setStatus('won');
    }
  };

  const update = (c: GameContext, dt: number) => {
    if (!ctx) return;
    if (bannerFor > 0) { bannerFor -= dt; if (bannerFor <= 0) banner = ''; }
    const playing = state.status === 'playing' && !over;
    const p = playerPos();

    if (playing) {
      time -= dt;
      if (time <= 0) {
        time = 0;
        over = true;
        say(target > 0 ? 'Time! ' : 'Time! Score ' + state.score, 60);
        setStatus(target > 0 ? 'gameover' : 'won');
      }
    }

    // SHOOT: hold to charge, let go to shoot.
    if (playing && mode === 'held') {
      if (c.input.isDown('attack')) { charging = true; charge = Math.min(1, charge + dt / 1.1); }
     
      else if (charging) { charging = false; shoot(charge); charge = 0; }
    } else if (charging) { charging = false; charge = 0; }

    if (mode === 'held') {
      // Dribble at the player's side.
      bounceClock += dt * 7;
      const f = facing();
      const side = { x: f.z, z: -f.x };
      const h = BALL_RADIUS + Math.abs(Math.sin(bounceClock)) * 0.7;
      ball = { x: p.x + side.x * 0.45 + f.x * 0.3, y: h, z: p.z + side.z * 0.45 + f.z * 0.3, vx: 0, vy: 0, vz: 0 };
    } else {
      // Ball in the air / on the floor.
      const steps = 4;
      for (let i = 0; i < steps; i++) {
        const h = dt / steps;
        const before = { ...ball };
        ball.vy -= GRAVITY * h;
        ball.x += ball.vx * h; ball.y += ball.vy * h; ball.z += ball.vz * h;
        // Through the ring from above: a score (checked before the rim, so a clean swish is never a rim hit).
        if (!scoredThisShot && before.y >= hoop.y && ball.y < hoop.y && ball.vy < 0) {
          const t = (before.y - hoop.y) / (before.y - ball.y || 1);
          const cx = before.x + (ball.x - before.x) * t, cz = before.z + (ball.z - before.z) * t;
          if (Math.hypot(cx - hoop.x, cz - hoop.z) < RING_RADIUS - BALL_RADIUS * 0.5) { scoredThisShot = true; scoreShot(); }
        }
        // The ring itself: bounce off the rim.
        const rimD = Math.hypot(ball.x - hoop.x, ball.z - hoop.z);
        // Only the ring's tube: a ball dropping through the middle of the ring (rimD well under RING_RADIUS) is not touched.
        const tube = Math.hypot(rimD - RING_RADIUS, ball.y - hoop.y);
        // The ring's tube is thin (2 cm); the ball's own 12 cm radius is already in the ring radius it must pass.
        if (tube < 0.032 && !scoredThisShot) {
          ball.vy = Math.abs(ball.vy) * 0.45;
          ball.vx *= 0.6; ball.vz *= 0.6;
          ball.y = hoop.y + BALL_RADIUS + 0.02;
        }
        // The backboard.
        const boardZ = -HALF_LENGTH - BACKBOARD_FROM_END + 0.8 + 0.03;
        if (ball.z - BALL_RADIUS < boardZ && before.z - BALL_RADIUS >= boardZ && Math.abs(ball.x) < 0.9 + BALL_RADIUS && ball.y > 2.8 && ball.y < 3.9) {
          ball.z = boardZ + BALL_RADIUS;
          ball.vz = Math.abs(ball.vz) * 0.5;
        }
        // Floor.
        if (ball.y < BALL_RADIUS) {
          ball.y = BALL_RADIUS;
          ball.vy = Math.abs(ball.vy) > 1.2 ? Math.abs(ball.vy) * 0.62 : 0;
          ball.vx *= 0.8; ball.vz *= 0.8;
          mode = 'loose';
        }
      }
      if (mode === 'loose') {
        looseFor += dt;
        const slow = Math.hypot(ball.vx, ball.vz) < 0.6 && ball.vy === 0;
        if (looseFor > 1.2 || (slow && looseFor > 0.6) || Math.hypot(ball.x - p.x, ball.z - p.z) < 0.8) {
          if (!scoredThisShot && playing) say('Miss', 0.9);
          looseFor = 0;
          giveBall();
        }
      }
    }
    if (ballMesh) {
      ballMesh.position.set(ball.x, ball.y, ball.z);
      ballMesh.rotation.x += dt * 3;
    }
  };

  const hud = (): Hud => ({ time, shots, made, power: charge, charging, banner, best });

  const dispose = () => {
    for (const off of offs.splice(0)) off();
  };

  return { setup, update, hud, dispose };
}

/** The ready 3D basketball shooting game: <BasketballGame title="Street Hoops" />. */
export function BasketballGame(props: BasketballGameProps = {}) {
  const game = useRef<ReturnType<typeof createBasketball> | null>(null);
  if (!game.current) game.current = createBasketball(props);
  const g = game.current;
  useEffect(() => () => { g.dispose(); }, [g]);
  const [hud, setHud] = useState<Hud>(() => g.hud());
  useEffect(() => { const id = setInterval(() => setHud(g.hud()), 100); return () => clearInterval(id); }, [g]);
  const options = {
    camera: 'third-person' as const,
    lighting: 'day' as const,
    gameId: 'basketball-starter',
    crosshair: false,
    pointerLock: false,
    touchControls: { buttons: [{ action: 'attack', label: 'Shoot' }, { action: 'sprint', label: 'Run' }] },
    startScreen: {
      title: props.title ?? 'Basketball',
      subtitle: props.subtitle ?? 'Score as many baskets as you can before the clock runs out.',
      controls: { touch: 'Left thumb to move · hold Shoot to charge, let go to shoot', keyboard: 'WASD to move · hold F or click to charge, let go to shoot · Shift to run · Esc to pause' },
    },
    setup: (ctx: GameContext) => g.setup(ctx),
    update: (ctx: GameContext, dt: number) => g.update(ctx, dt),
  };
  const chip = { background: '#0f172acc', color: 'white', borderRadius: 8, padding: '4px 12px', fontSize: 16, fontWeight: 700 } as const;
  return <>
    <GameCanvas options={options} />
    <div style={{ position: 'fixed', top: 10, left: 0, right: 0, display: 'flex', justifyContent: 'center', gap: 8, pointerEvents: 'none', zIndex: 5 }}>
      <span style={chip}>🏀 {Math.ceil(hud.time)}s</span>
      <span style={chip}>Shots {hud.made} / {hud.shots}</span>
      {hud.best > 0 && <span style={chip}>Best {hud.best}</span>}
    </div>
    {hud.charging && <div style={{ position: 'fixed', bottom: 60, left: '50%', transform: 'translateX(-50%)', width: 220, height: 16, background: '#0f172acc', borderRadius: 8, pointerEvents: 'none', zIndex: 5 }}>
      <div style={{ width: (hud.power * 100) + '%', height: '100%', background: hud.power > 0.4 && hud.power < 0.62 ? '#22c55e' : '#f59e0b', borderRadius: 8 }} />
    </div>}
    {hud.banner && <div style={{ position: 'fixed', top: '24%', left: 0, right: 0, textAlign: 'center', color: '#fed7aa', fontSize: 34, fontWeight: 800, pointerEvents: 'none', zIndex: 5, textShadow: '0 2px 6px #000' }}>
      {hud.banner}
    </div>}
  </>;
}`;

export const CRICKET_STARTER_PATH = 'src/game/CricketGame.tsx';

export const CRICKET_STARTER = String.raw`// 🏏 THE 3D CRICKET STARTER — a ready, playable cricket batting game on the game shell (NavBharatAI).
//
// A cricket ground: the pitch with its creases, the stumps at both ends, the boundary rope, the stands. You are the
// batter, standing IN FRONT of your stumps at the popping crease and facing the bowler (every place comes from the India
// games pack's cricketLayout()). The bowler bowls; tap Shot (F / click / Shot on a phone) as the ball reaches
// the bat. The timing decides the shot — the India games pack's tested play (createCricketPlay, src/game/board/cricket.ts)
// measures the tap against the moment THIS ball reaches the bat, sends a scoring shot off the bat (a four along the
// ground, a six over the rope), and scores the ball by itself. You bat the first innings; then you bat the chase. The
// match's length and difficulty are the game's own file, src/game/cricketRules.ts (CRICKET_RULES).
//
//   <CricketGame title="Gully Cup" />               (render it once from src/App.tsx)
//
// Props: title, subtitle.
import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { GameCanvas } from './GameCanvas';
import type { GameContext } from './Game';
import { events } from './core/events';
import { state, addScore, setStatus } from './core/state';
import { Entities } from './systems/entities';
import { holdItem } from './play/playerBody';
import {
  cricketLayout, createCricketPlay, summary, checkCricketLayout,
  STUMPS_HEIGHT, STUMPS_WIDTH, PITCH_WIDTH,
  type CricketPlay,
} from './board/cricket';
import { CRICKET_RULES } from './cricketRules';

/** How the cricket starter plays. Every field is optional. */
export interface CricketGameProps {
  title?: string;
  subtitle?: string;
}

interface Hud { line: string; banner: string; cue: string; over: boolean }

const BALL_RADIUS = 0.036;
function groundTexture(boundary: number): THREE.CanvasTexture | null {
  const size = 1024;
  const canvas = document.createElement('canvas');
  canvas.width = size; canvas.height = size;
  const g = canvas.getContext('2d');
  if (!g) return null;
  const ppm = size / (boundary * 2 + 30);
  const c = size / 2;
  g.fillStyle = '#3f8f3a';
  g.fillRect(0, 0, size, size);
  // Mowing stripes.
  g.fillStyle = 'rgba(255,255,255,0.05)';
  for (let i = 0; i < 16; i += 2) g.fillRect(0, (i * size) / 16, size, size / 16);
  // The boundary rope.
  g.strokeStyle = '#f8fafc';
  g.lineWidth = 0.35 * ppm;
  g.beginPath(); g.arc(c, c, boundary * ppm, 0, Math.PI * 2); g.stroke();
  // The 30-yard circle.
  g.strokeStyle = 'rgba(255,255,255,0.55)';
  g.lineWidth = 0.12 * ppm;
  g.setLineDash([1.2 * ppm, 0.9 * ppm]);
  g.beginPath(); g.arc(c, c, 27.4 * ppm, 0, Math.PI * 2); g.stroke();
  g.setLineDash([]);
  const tex = new THREE.CanvasTexture(canvas);
  tex.anisotropy = 4;
  return tex;
}

function pitchTexture(): THREE.CanvasTexture | null {
  const ppm = 60;
  const w = Math.round((PITCH_WIDTH + 0.6) * ppm), h = Math.round(24 * ppm);
  const canvas = document.createElement('canvas');
  canvas.width = w; canvas.height = h;
  const g = canvas.getContext('2d');
  if (!g) return null;
  g.fillStyle = '#c9a96e';
  g.fillRect(0, 0, w, h);
  // Creases at both ends: the bowling crease (through the stumps) and the popping crease 1.22 m in front of it.
  g.strokeStyle = '#f8fafc';
  g.lineWidth = 0.05 * ppm;
  for (const end of [0, 1]) {
    const stumpsZ = end === 0 ? 12 - 10.06 : 12 + 10.06;
    const popZ = end === 0 ? stumpsZ + 1.22 : stumpsZ - 1.22;
    g.beginPath(); g.moveTo(0, stumpsZ * ppm); g.lineTo(w, stumpsZ * ppm); g.stroke();
    g.beginPath(); g.moveTo(0, popZ * ppm); g.lineTo(w, popZ * ppm); g.stroke();
  }
  return new THREE.CanvasTexture(canvas);
}

function stumps(scene: THREE.Scene, at: { x: number; z: number }, name: string) {
  const group = new THREE.Group();
  const wood = new THREE.MeshStandardMaterial({ color: 0xf1e3b8, roughness: 0.6 });
  const gap = STUMPS_WIDTH / 2;
  for (const s of [-gap, 0, gap]) {
    const stump = new THREE.Mesh(new THREE.CylinderGeometry(0.0175, 0.0175, STUMPS_HEIGHT, 8), wood);
    stump.position.set(s, STUMPS_HEIGHT / 2, 0);
    stump.castShadow = true;
    group.add(stump);
  }
  for (const b of [-gap / 2, gap / 2]) {
    const bail = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.006, gap + 0.01, 6), wood);
    bail.rotation.z = Math.PI / 2;
    bail.position.set(b, STUMPS_HEIGHT + 0.006, 0);
    group.add(bail);
  }
  group.position.set(at.x, 0, at.z);
  group.name = name;
  scene.add(group);
  return group;
}

function batMesh(): THREE.Object3D {
  const bat = new THREE.Group();
  const blade = new THREE.Mesh(new THREE.BoxGeometry(0.108, 0.56, 0.04), new THREE.MeshStandardMaterial({ color: 0xe8d3a1, roughness: 0.6 }));
  blade.position.y = -0.34;
  const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.017, 0.017, 0.3, 8), new THREE.MeshStandardMaterial({ color: 0x1f2937, roughness: 0.8 }));
  handle.position.y = 0.09;
  bat.add(blade, handle);
  bat.userData.nbSubject = 'cricket bat';
  return bat;
}

function createCricket(props: CricketGameProps) {
  const boundary = Number.isFinite(CRICKET_RULES.boundary) ? CRICKET_RULES.boundary : 65;
  const layout = cricketLayout({ boundary });
  let play: CricketPlay = createCricketPlay({
    layout, overs: CRICKET_RULES.overs, wickets: CRICKET_RULES.wickets, teams: CRICKET_RULES.teams,
    difficulty: CRICKET_RULES.difficulty, speed: CRICKET_RULES.speed,
  });
  let ctx: GameContext | null = null;
  let ballMesh: THREE.Mesh | null = null;
  let banner = '';
  let bannerFor = 0;
  let bowlIn = 1.2;
  let ended = false;
  const offs: Array<() => void> = [];

  const say = (text: string, seconds = 1.6) => { banner = text; bannerFor = seconds; };

  const standAtTheCrease = () => {
    if (!ctx) return;
    // Only when the batter moved (a movement pad, a restart): teleport resets the walking state, so not every frame.
    const at = ctx.player.object.position;
    if (Math.hypot(at.x - layout.batter.x, at.z - layout.batter.z) > 0.05) {
      try { ctx.player.teleport(layout.batter.x, 0, layout.batter.z); } catch { /* older shell */ }
    }
    if (ctx.hero) ctx.hero.root.rotation.y = layout.batter.yaw;
    ctx.player.object.rotation.y = layout.batter.yaw;
  };

  const resetMatch = () => {
    play = createCricketPlay({
      layout, overs: CRICKET_RULES.overs, wickets: CRICKET_RULES.wickets, teams: CRICKET_RULES.teams,
      difficulty: CRICKET_RULES.difficulty, speed: CRICKET_RULES.speed,
    });
    play.onBall = onBall;
    ended = false;
    bowlIn = 1.2;
    banner = '';
    standAtTheCrease();
  };

  const onBall = (ball: { runs: number; out: string | null; shot: string }) => {
    if (ball.out) say('OUT! ' + ball.out, 1.6);
    else if (ball.runs === 6) say('SIX!', 1.6);
    else if (ball.runs === 4) say('FOUR!', 1.6);
    else if (ball.runs > 0) say(ball.runs + (ball.runs === 1 ? ' run' : ' runs'), 1.2);
    else say('Dot ball', 1.0);
    if (ball.runs > 0) addScore(ball.runs);
  };

  const setup = (c: GameContext): THREE.Object3D[] => {
    ctx = c;
    const scene = c.scene;
    const solid: THREE.Object3D[] = [];
    // THE GROUND: a slab whose top is y = 0, returned from setup so the players stand on it.
    const floor = new THREE.Mesh(new THREE.BoxGeometry(boundary * 2 + 40, 1, boundary * 2 + 40), new THREE.MeshStandardMaterial({ color: 0x3f8f3a, roughness: 1 }));
    floor.position.y = -0.5;
    floor.receiveShadow = true;
    floor.name = 'cricket-ground';
    scene.add(floor);
    solid.push(floor);
    const tex = groundTexture(boundary);
    if (tex) {
      const grass = new THREE.Mesh(new THREE.PlaneGeometry(boundary * 2 + 30, boundary * 2 + 30), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.9 }));
      grass.rotation.x = -Math.PI / 2;
      grass.position.y = 0.005;
      grass.receiveShadow = true;
      grass.name = 'cricket-grass';
      scene.add(grass);
    }
    const pt = pitchTexture();
    const pitch = new THREE.Mesh(
      new THREE.PlaneGeometry(PITCH_WIDTH + 0.6, 24),
      pt ? new THREE.MeshStandardMaterial({ map: pt, roughness: 0.9 }) : new THREE.MeshStandardMaterial({ color: 0xc9a96e, roughness: 0.9 }),
    );
    pitch.rotation.x = -Math.PI / 2;
    pitch.position.y = 0.012;
    pitch.receiveShadow = true;
    pitch.name = 'cricket-pitch';
    scene.add(pitch);

    stumps(scene, layout.strikerStumps, 'striker-stumps');
    stumps(scene, layout.bowlerStumps, 'bowler-stumps');

    // Stands round the ground, outside the rope.
    const standMat = new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.9 });
    for (let i = 0; i < 24; i++) {
      const a = (i / 24) * Math.PI * 2;
      const stand = new THREE.Mesh(new THREE.BoxGeometry(2 * (boundary + 9) * Math.sin(Math.PI / 24) + 1, 6 + (i % 3), 8), standMat);
      stand.position.set(Math.sin(a) * (boundary + 9), 3, Math.cos(a) * (boundary + 9));
      stand.rotation.y = a;
      stand.name = 'stand';
      scene.add(stand);
    }

    // The other players: the bowler at his release, the wicketkeeper and the umpire, all kit people.
    const people = new Entities(c);
    const still = { speed: 0, chaseSpeed: 0, detectRadius: 0, loseRadius: 0, attackRadius: 0, separation: 0, separationRadius: 0, turnRate: 0, patrolRadius: 0 };
    const place = (spot: { x: number; z: number; yaw: number }, kind: string, shirt: number) => {
      const e = people.spawn({ x: spot.x, z: spot.z, kind, hostile: false, patrolRadius: 0, ai: still, body: { shirt, trousers: 0xf8fafc } });
      if (e) e.object.rotation.y = spot.yaw;
    };
    place(layout.bowler.release, 'bowler', 0x1d4ed8);
    place(layout.keeper, 'keeper', 0x1d4ed8);
    place(layout.umpire, 'umpire', 0xf8fafc);
    place(layout.nonStriker, 'non-striker', 0xdc2626);

    ballMesh = new THREE.Mesh(new THREE.SphereGeometry(BALL_RADIUS, 16, 12), new THREE.MeshStandardMaterial({ color: 0xb91c1c, roughness: 0.5 }));
    ballMesh.castShadow = true;
    ballMesh.name = 'cricket-ball';
    scene.add(ballMesh);

    // You are the batter: at the crease, in front of your stumps, facing the bowler, bat in hand.
    standAtTheCrease();
    try { holdItem(c, batMesh(), 'right'); } catch { /* no hand to hold it: the batter plays without a visible bat */ }

    play.onBall = onBall;
    offs.push(events.on('GAME_STARTED', resetMatch));
    return solid;
  };

  const update = (c: GameContext, dt: number) => {
    if (!ctx) return;
    if (bannerFor > 0) { bannerFor -= dt; if (bannerFor <= 0) banner = ''; }
    const playing = state.status === 'playing';
    standAtTheCrease();

    if (playing && !ended) {
      // THE SHOT: one tap per ball, measured by the rules against the moment the ball reaches the bat.
      if (c.input.wasPressed('attack')) {
        const shot = play.swing(false);
        if (shot) { try { c.hero?.act('bat'); } catch { /* no pose: the shot still counts */ } }
      }
      play.update(dt);
      if (play.phase === 'ready') {
        bowlIn -= dt;
        if (bowlIn <= 0) { play.bowlNext(); bowlIn = 1.4; }
      }
      if (play.phase === 'over' && !ended) {
        ended = true;
        // You batted both innings, so the match ending is the end of your game, whichever team the result names.
        say(play.match.result ?? 'Match over', 60);
        setStatus('won');
      }
    }

    if (ballMesh) {
      const b = play.ball();
      ballMesh.position.set(b.x, b.y, b.z);
    }
    try {
      (window as unknown as { __nbGame?: { report?: (r: { ball: { x: number; y: number; z: number } }) => void } }).__nbGame?.report?.({ ball: play.ball() });
    } catch { /* no hook: an older shell */ }
  };

  const hud = (): Hud => {
    const until = play.untilBat();
    const cue = play.phase === 'bowling' && until < 0.6 && until > -0.15 ? 'Shot!' : '';
    return { line: summary(play.match), banner, cue, over: ended };
  };

  const dispose = () => {
    for (const off of offs.splice(0)) off();
  };

  return { setup, update, hud, dispose, layout };
}

/** The ready 3D cricket batting game: <CricketGame title="Gully Cup" />. */
export function CricketGame(props: CricketGameProps = {}) {
  const game = useRef<ReturnType<typeof createCricket> | null>(null);
  if (!game.current) game.current = createCricket(props);
  const g = game.current;
  useEffect(() => () => { g.dispose(); }, [g]);
  const [hud, setHud] = useState<Hud>(() => g.hud());
  useEffect(() => { const id = setInterval(() => setHud(g.hud()), 100); return () => clearInterval(id); }, [g]);
  const turned = useRef(false);
  const options = {
    camera: 'third-person' as const,
    lighting: 'day' as const,
    gameId: 'cricket-starter',
    crosshair: false,
    pointerLock: false,
    touchControls: { buttons: [{ action: 'attack', label: 'Shot' }] },
    startScreen: {
      title: props.title ?? 'Cricket',
      subtitle: props.subtitle ?? 'Tap Shot as the ball reaches your bat. Time it well for fours and sixes.',
      controls: { touch: 'Tap Shot as the ball reaches the bat', keyboard: 'F or click: Shot · Esc to pause' },
    },
    setup: (ctx: GameContext) => g.setup(ctx),
    update: (ctx: GameContext, dt: number) => g.update(ctx, dt),
  };
  const chip = { background: '#0f172acc', color: 'white', borderRadius: 8, padding: '4px 12px', fontSize: 16, fontWeight: 700 } as const;
  return <>
    <GameCanvas options={options} onReady={(shell) => {
      // The kit's third-person camera rests on the +Z side of the player. The bowler is towards +Z, so turn the camera
      // half a circle: it stands behind the batter and looks down the pitch at the bowler.
      try {
        if (!turned.current) {
          turned.current = true;
          shell.rig.look(Math.PI / 0.0025, 0);
        }
      } catch { /* an older rig: the player turns the view by hand */ }
    }} />
    <div style={{ position: 'fixed', top: 10, left: 0, right: 0, display: 'flex', justifyContent: 'center', gap: 8, pointerEvents: 'none', zIndex: 5 }}>
      <span style={chip}>🏏 {hud.line}</span>
    </div>
    {hud.cue && !hud.banner && <div style={{ position: 'fixed', top: '62%', left: 0, right: 0, textAlign: 'center', color: '#fef08a', fontSize: 30, fontWeight: 800, pointerEvents: 'none', zIndex: 5, textShadow: '0 2px 6px #000' }}>
      {hud.cue}
    </div>}
    {hud.banner && <div style={{ position: 'fixed', top: '24%', left: 0, right: 0, textAlign: 'center', color: '#fde68a', fontSize: 34, fontWeight: 800, pointerEvents: 'none', zIndex: 5, textShadow: '0 2px 6px #000' }}>
      {hud.banner}
    </div>}
  </>;
}
`;

export interface SportsStarterFiles {
  files: Record<string, string>;
  dependencies: Array<{ name: string; version: string }>;
  instructions: string;
}

/** The starters as recipe output, so the kit history (scripts/gameKitHistory.mjs) records every version it writes. */
export function generateSportsStarters(): SportsStarterFiles {
  return {
    files: { [FOOTBALL_STARTER_PATH]: FOOTBALL_STARTER, [BASKETBALL_STARTER_PATH]: BASKETBALL_STARTER, [CRICKET_STARTER_PATH]: CRICKET_STARTER },
    dependencies: [],
    instructions: '',
  };
}
