// The 3D layer — where a generated game stops looking like a school project.
//
// PHASE 2 of game building (phase 1 was the runtime: GameRuntimeGenerator.ts).
//
// THE THING EVERYONE GETS WRONG. Ask why an AI-generated three.js scene looks bad and the answer comes
// back "the models are too simple". Usually it is not. The same low-poly geometry can look deliberate
// and expensive or flat and unfinished, and the difference is almost entirely in four settings that
// have nothing to do with assets:
//
//   1. COLOUR MANAGEMENT. three.js renders linear by default. Without `outputColorSpace = SRGBColorSpace`
//      and a filmic tone map, every scene is either washed out or blown out — the single most common
//      reason a WebGL scene "looks wrong" in a way people cannot name.
//   2. LIGHTING SHAPE. One light gives you flat shading and black shadows. A hemisphere (sky/ground)
//      + a directional key + a soft fill is the difference between "3D shapes" and "a place".
//   3. SHADOW FITTING. A directional light's shadow camera defaults to a box that rarely matches the
//      scene, so shadows come out blocky, missing, or crawling with acne. It has to be fitted, and the
//      bias tuned, or shadows are worse than none.
//   4. RESTRAINT IN POST. A little bloom and vignette reads as cinematic; the default strength reads as
//      amateur. Bloom is the classic tell of a first WebGL project.
//
// So this file is mostly craft knowledge, not code volume. Get these right and simple geometry looks
// intentional; get them wrong and no asset library will save the scene.
//
// PERFORMANCE IS A DESIGN CONSTRAINT, NOT A LATER PASS. Most Indian users are on mid-range Android.
// Uncapped `devicePixelRatio` on a 3x phone screen renders NINE times the pixels of a 1x desktop and
// tanks the frame rate before a single model loads — so it is capped here, by default, forever.
// Scatter uses InstancedMesh because a thousand separate trees is a thousand draw calls.
//
// PURE builder → the caller writes the files. The generated code imports three; the generator does not.

import { GAME_DENTS, GAME_DENTS_PATH } from './GameDentsGenerator';
import { GAME_HUMAN_ATLAS, GAME_HUMAN_ATLAS_PATH } from './GameHumanAtlasGenerator';
import { GAME_HUMAN_MESH, GAME_HUMAN_MESH_PATH } from './GameHumanMeshGenerator';
import { GAME_BUILDINGS } from './GameBuildingGenerator';
import { GAME_REALISM, GAME_REALISM_PATH } from './GameRealismGenerator';
import { GAME_ROOMS, GAME_ROOMS_PATH } from './GameRoomsGenerator';
import { GAME_CITY } from './GameCityGenerator';
import { GAME_CITY_TRAFFIC } from './GameCityTrafficGenerator';
import { GAME_CITY_PEOPLE } from './GameCityPeopleGenerator';
import { GAME_PHYSICS, GAME_PHYSICS_VERSION } from './GamePhysicsGenerator';
import { kitTypeContract } from './kitTypeContract';
import { GAME_WORLD_COLLIDER_KEY } from './GameAssetRuntimeGenerator';
import { GROUND_CONTACT_SOURCE } from './groundContact';
// L3 is emitted only by acknowledged build-time acquisition, never by the default procedural kit.
export { GAME_ASSET_MODELS_PATH, generateGameAssetRuntime, upgradeAssetModelLoader } from './GameAssetRuntimeGenerator';

export interface Game3DResult {
  files: Record<string, string>;
  dependencies: Array<{ name: string; version: string }>;
  instructions: string;
}

const RENDERER = `import * as THREE from 'three';
import { softwareRenderer } from './surfaces';

/**
 * The renderer, set up the way a scene actually needs — not the defaults.
 *
 * COLOUR MANAGEMENT FIRST. three.js works in linear space; a texture and a colour written as sRGB must
 * be converted, and the final image tone-mapped. Skip this and everything is washed out or blown out,
 * which is the most common reason a WebGL scene "looks wrong" in a way nobody can name. ACES Filmic is
 * the film-industry curve: it rolls highlights off instead of clipping them to white.
 *
 * PIXEL RATIO IS CAPPED. A 3x phone screen would otherwise render nine times the pixels of a 1x
 * desktop — the frame rate is gone before a single model loads. 2 is the point past which almost
 * nobody can see a difference.
 */
export interface RendererOptions {
  canvas?: HTMLCanvasElement;
  /** Cap for devicePixelRatio. Lower to 1 on a weak device; never uncap it. */
  maxPixelRatio?: number;
  antialias?: boolean;
  shadows?: boolean;
}

/** The pixel ratio on a software renderer: half the pixels of 1x in each direction is a quarter of the shading. */
export const SOFTWARE_PIXEL_RATIO = 0.5;

export function createRenderer(options: RendererOptions = {}): THREE.WebGLRenderer {
  // No GPU (a software renderer — see surfaces.ts softwareRenderer): every pixel is shaded by the CPU, so draw fewer
  // of them and skip multisampling. Measured on the 61279465 train scene: this is what turns 2 frames a second into a
  // playable game in the build sandbox's browser and on a device without a GPU. A real GPU is unaffected.
  const software = softwareRenderer();
  const renderer = new THREE.WebGLRenderer({
    canvas: options.canvas,
    antialias: software ? false : (options.antialias ?? true),
    powerPreference: 'high-performance',
    // Only ask for alpha when it is really needed: a transparent canvas costs blending every frame.
    alpha: false,
  });
  renderer.setPixelRatio(software ? SOFTWARE_PIXEL_RATIO : Math.min(window.devicePixelRatio || 1, options.maxPixelRatio ?? 2));
  // A canvas the page already sizes (style width and height, e.g. 100% of the game's box — what Game.ts gives its own)
  // keeps that size: setSize's default writes the window's size in px onto the style, and from then on the canvas stayed
  // that size whatever its box became. Going full screen grew the box, the drawing buffer followed (handleResize) and the
  // picture was drawn into the old, shorter canvas with the page showing below it (admin's iPhone screenshot, 2026-11-26).
  const styled = !!options.canvas?.style.width && !!options.canvas?.style.height;
  renderer.setSize(window.innerWidth, window.innerHeight, !styled);

  // The four lines that decide whether the scene looks right.
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.0;

  if (options.shadows !== false) {
    renderer.shadowMap.enabled = true;
    // PCF-soft is the best quality/cost trade on the web. Hard shadows read as cheap.
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  }
  return renderer;
}

/**
 * Keep the canvas correct through rotation, window resize AND layout changes. Returns a disposer.
 *
 * PASS THE CONTAINER whenever the game is not the whole page. Sizing to window.innerWidth is right for
 * a fullscreen game and wrong for every embedded one — the canvas overflows its panel and the view is
 * stretched. And a window 'resize' event never fires when a sidebar collapses or a flex sibling grows,
 * so a window-only listener misses the most common layout change there is; ResizeObserver catches it.
 */
export function handleResize(
  renderer: THREE.WebGLRenderer,
  camera: THREE.PerspectiveCamera,
  container?: HTMLElement | null,
): () => void {
  const measure = () => {
    if (container) {
      const r = container.getBoundingClientRect();
      // A container collapsed to zero (display:none, an unopened tab) would make aspect NaN and blank
      // the canvas permanently — keep the last good size instead.
      if (r.width > 0 && r.height > 0) return { w: r.width, h: r.height };
      return null;
    }
    return { w: window.innerWidth, h: window.innerHeight };
  };

  const onResize = () => {
    const size = measure();
    if (!size) return;
    camera.aspect = size.w / size.h;
    // Without this the view stays stretched after a rotate — the most visible mobile bug there is.
    camera.updateProjectionMatrix();
    // updateStyle=false when embedded: the CSS size is the layout's business, not the renderer's.
    renderer.setSize(size.w, size.h, !container);
  };

  onResize(); // size correctly on the first frame, not only after the first resize

  window.addEventListener('resize', onResize);
  window.addEventListener('orientationchange', onResize);

  let observer: ResizeObserver | null = null;
  if (container && typeof ResizeObserver !== 'undefined') {
    observer = new ResizeObserver(onResize);
    observer.observe(container);
  }

  return () => {
    window.removeEventListener('resize', onResize);
    window.removeEventListener('orientationchange', onResize);
    observer?.disconnect();
  };
}
`;

const LIGHTING = `import * as THREE from 'three';

/**
 * Lighting presets — the biggest single lever on how a scene FEELS.
 *
 * Each preset is a hemisphere light (sky colour above, bounced ground colour below), a directional key
 * with fitted shadows, and fog whose colour MATCHES the background. That last detail is what makes a
 * world feel like it continues past the draw distance instead of ending at a visible edge.
 *
 * One light is what a first attempt uses, and it is why the result looks like shaded geometry rather
 * than a place: no bounce, no sky contribution, and shadows that go pure black.
 */
export type LightingPresetName =
  | 'day' | 'sunset' | 'night' | 'overcast' | 'horror' | 'desert' | 'forest' | 'underwater' | 'neon';

export interface LightingPreset {
  background: number;
  fog: { color: number; near: number; far: number };
  hemisphere: { sky: number; ground: number; intensity: number };
  key: { color: number; intensity: number; position: [number, number, number] };
  ambient: number;
  exposure: number;
}

export const LIGHTING_PRESETS: Record<LightingPresetName, LightingPreset> = {
  day:        { background: 0x87ceeb, fog: { color: 0x87ceeb, near: 40, far: 220 }, hemisphere: { sky: 0xbfe3ff, ground: 0x6b5a3e, intensity: 0.9 }, key: { color: 0xfff4e0, intensity: 2.2, position: [60, 90, 40] }, ambient: 0.15, exposure: 1.0 },
  sunset:     { background: 0xff9a56, fog: { color: 0xff9a56, near: 25, far: 160 }, hemisphere: { sky: 0xffb877, ground: 0x4a2c17, intensity: 0.7 }, key: { color: 0xff7b3d, intensity: 2.6, position: [-80, 22, 30] }, ambient: 0.18, exposure: 1.05 },
  night:      { background: 0x0a0f1e, fog: { color: 0x0a0f1e, near: 12, far: 90 },  hemisphere: { sky: 0x2a3b5c, ground: 0x05070d, intensity: 0.45 }, key: { color: 0xaac4ff, intensity: 0.55, position: [40, 70, -30] }, ambient: 0.08, exposure: 1.15 },
  overcast:   { background: 0xb8c0c8, fog: { color: 0xb8c0c8, near: 30, far: 150 }, hemisphere: { sky: 0xd4dce4, ground: 0x6e6a62, intensity: 1.1 }, key: { color: 0xdfe6ee, intensity: 0.9, position: [30, 80, 20] }, ambient: 0.25, exposure: 0.95 },
  horror:     { background: 0x05060a, fog: { color: 0x05060a, near: 4,  far: 42 },  hemisphere: { sky: 0x141a24, ground: 0x000000, intensity: 0.25 }, key: { color: 0x8fa8c8, intensity: 0.3, position: [10, 40, -20] }, ambient: 0.04, exposure: 1.25 },
  desert:     { background: 0xf2d6a2, fog: { color: 0xf2d6a2, near: 50, far: 300 }, hemisphere: { sky: 0xffe9bd, ground: 0xa87d4a, intensity: 1.0 }, key: { color: 0xfff1cf, intensity: 2.8, position: [50, 110, 30] }, ambient: 0.2, exposure: 0.95 },
  forest:     { background: 0x5d7a52, fog: { color: 0x5d7a52, near: 18, far: 110 }, hemisphere: { sky: 0x9dc48a, ground: 0x2f3d22, intensity: 0.8 }, key: { color: 0xe8f5c8, intensity: 1.6, position: [40, 95, 25] }, ambient: 0.14, exposure: 1.0 },
  underwater: { background: 0x0b3b52, fog: { color: 0x0b3b52, near: 6,  far: 55 },  hemisphere: { sky: 0x1e6f92, ground: 0x04202e, intensity: 0.7 }, key: { color: 0x7fd4f0, intensity: 0.9, position: [20, 80, 10] }, ambient: 0.16, exposure: 1.1 },
  neon:       { background: 0x0a0416, fog: { color: 0x0a0416, near: 15, far: 120 }, hemisphere: { sky: 0x3a1a6b, ground: 0x0a0416, intensity: 0.5 }, key: { color: 0xff3fb4, intensity: 1.1, position: [-30, 50, 40] }, ambient: 0.1, exposure: 1.2 },
};

export interface AppliedLighting {
  key: THREE.DirectionalLight;
  hemisphere: THREE.HemisphereLight;
  ambient: THREE.AmbientLight;
  preset: LightingPreset;
}

/**
 * Apply a preset to a scene.
 *
 * \`shadowRadius\` fits the key light's shadow camera to the area that actually matters. The default box
 * almost never matches the scene: too big and shadows are blocky mush, too small and they vanish at the
 * edges. The bias values remove shadow acne without introducing peter-panning — those two numbers are
 * the difference between shadows that help and shadows that look broken.
 */
export function applyLighting(
  scene: THREE.Scene,
  renderer: THREE.WebGLRenderer,
  name: LightingPresetName = 'day',
  shadowRadius = 60,
): AppliedLighting {
  const preset = LIGHTING_PRESETS[name] ?? LIGHTING_PRESETS.day;

  scene.background = new THREE.Color(preset.background);
  // Fog colour MUST match the background or the world ends at a visible seam.
  scene.fog = new THREE.Fog(preset.fog.color, preset.fog.near, preset.fog.far);
  renderer.toneMappingExposure = preset.exposure;

  const hemisphere = new THREE.HemisphereLight(preset.hemisphere.sky, preset.hemisphere.ground, preset.hemisphere.intensity);
  scene.add(hemisphere);

  const ambient = new THREE.AmbientLight(0xffffff, preset.ambient);
  scene.add(ambient);

  const key = new THREE.DirectionalLight(preset.key.color, preset.key.intensity);
  key.position.set(...preset.key.position);
  key.castShadow = true;
  key.shadow.mapSize.set(2048, 2048);
  const cam = key.shadow.camera as THREE.OrthographicCamera;
  cam.left = -shadowRadius; cam.right = shadowRadius;
  cam.top = shadowRadius; cam.bottom = -shadowRadius;
  cam.near = 0.5; cam.far = shadowRadius * 6;
  cam.updateProjectionMatrix();
  key.shadow.bias = -0.0005;      // kills acne
  key.shadow.normalBias = 0.02;   // without this, thin geometry self-shadows into stripes
  scene.add(key);
  scene.add(key.target);

  return { key, hemisphere, ambient, preset };
}

/** Move the key light so its shadow box follows the player — shadows stay sharp on a big map. */
export function followShadow(key: THREE.DirectionalLight, target: THREE.Vector3): void {
  const offset = key.position.clone().sub(key.target.position);
  key.target.position.copy(target);
  key.position.copy(target).add(offset);
  key.target.updateMatrixWorld();
}
`;

const MATERIALS = `import * as THREE from 'three';

/**
 * Material presets and a shared palette.
 *
 * ART DIRECTION IS CONSISTENCY, NOT DETAIL. A scene where every object was given its own hand-picked
 * colour and roughness looks like a parts bin, however good each part is. A scene drawn from ONE small
 * palette with a few disciplined material types reads as designed — which is exactly why low-poly
 * games look deliberate rather than unfinished.
 *
 * Roughness/metalness are kept in believable ranges on purpose. Real dielectrics are metalness 0; only
 * actual metal is 1. Everything at 0.5/0.5 — the default many generators emit — is the plastic look
 * that makes a scene feel cheap.
 */
export const PALETTES = {
  indianVillage: [0xd9a066, 0x8f563b, 0xc8b88a, 0x6a8f3c, 0x4e6b25, 0xe8d5a8, 0xa63d2f, 0xf2e7d0],
  forest:        [0x3f5c2a, 0x6b8f3c, 0x2d4a1c, 0x8a6b3f, 0x5c4423, 0xa8c47a, 0x1f3312, 0xd4e0b8],
  desert:        [0xe6c288, 0xc9a05e, 0xa87d42, 0xf2dfb0, 0x8a6535, 0xd9b877, 0x6b4f28, 0xfff2d6],
  neon:          [0xff3fb4, 0x00e5ff, 0x7b2fff, 0x1a0a2e, 0xff9500, 0x00ffa3, 0x2d1b4e, 0xffffff],
  monochrome:    [0x1a1a1a, 0x333333, 0x4d4d4d, 0x666666, 0x999999, 0xcccccc, 0xe6e6e6, 0xffffff],
  pastel:        [0xffd6e0, 0xc1e7e3, 0xfff3b0, 0xd4c5f9, 0xffe5b4, 0xb8e0d2, 0xf6c6ea, 0xfdfdfd],
} as const;

export type PaletteName = keyof typeof PALETTES;

export type MaterialKind =
  | 'ground' | 'rock' | 'wood' | 'foliage' | 'metal' | 'plaster' | 'fabric'
  | 'glass' | 'water' | 'emissive' | 'toon';

/** Believable roughness/metalness per kind — this is what stops everything looking like plastic. */
export function makeMaterial(kind: MaterialKind, color: number): THREE.Material {
  switch (kind) {
    case 'ground':   return new THREE.MeshStandardMaterial({ color, roughness: 0.95, metalness: 0 });
    case 'rock':     return new THREE.MeshStandardMaterial({ color, roughness: 0.85, metalness: 0, flatShading: true });
    case 'wood':     return new THREE.MeshStandardMaterial({ color, roughness: 0.7, metalness: 0 });
    case 'foliage':  return new THREE.MeshStandardMaterial({ color, roughness: 0.8, metalness: 0, flatShading: true, side: THREE.DoubleSide });
    case 'metal':    return new THREE.MeshStandardMaterial({ color, roughness: 0.35, metalness: 1 });
    case 'plaster':  return new THREE.MeshStandardMaterial({ color, roughness: 0.9, metalness: 0 });
    case 'fabric':   return new THREE.MeshStandardMaterial({ color, roughness: 1, metalness: 0 });
    case 'glass':    return new THREE.MeshPhysicalMaterial({ color, roughness: 0.05, metalness: 0, transmission: 0.9, thickness: 0.5, transparent: true });
    case 'water':    return new THREE.MeshPhysicalMaterial({ color, roughness: 0.1, metalness: 0, transmission: 0.6, thickness: 1, transparent: true, opacity: 0.85 });
    // Emissive must NOT also be lit, or it reads as a grey object with a glow stuck on it.
    case 'emissive': return new THREE.MeshBasicMaterial({ color });
    case 'toon':     return new THREE.MeshToonMaterial({ color });
    default:         return new THREE.MeshStandardMaterial({ color, roughness: 0.8, metalness: 0 });
  }
}

/**
 * A deterministic colour from a palette.
 *
 * Deterministic so the same seed rebuilds the same world — a scene that reshuffles its colours on every
 * reload cannot be art-directed, and a bug in it cannot be reproduced.
 */
export function paletteColor(palette: PaletteName, index: number): number {
  const list = PALETTES[palette] ?? PALETTES.indianVillage;
  return list[Math.abs(Math.floor(index)) % list.length];
}

/**
 * SHARE materials across objects that look the same.
 *
 * A thousand trees with a thousand material instances is a thousand shader programs to bind. One cached
 * material per (kind, colour) is the difference between a scene that runs on a phone and one that does
 * not.
 */
const cache = new Map<string, THREE.Material>();
export function sharedMaterial(kind: MaterialKind, color: number): THREE.Material {
  const key = kind + ':' + color;
  let mat = cache.get(key);
  if (!mat) { mat = makeMaterial(kind, color); cache.set(key, mat); }
  return mat;
}

export function disposeMaterials(): void {
  for (const mat of cache.values()) mat.dispose();
  cache.clear();
}
`;

const CAMERA = `import * as THREE from 'three';
import { damp } from '../core/feel';
import { vehicleAt, isVehicle } from './objects';
import { groundHeightAt, getGround } from './surfaces';
import { worldColliders } from './collision';

/**
 * Camera rigs.
 *
 * Every rig damps toward its target with \`damp()\` rather than a per-frame lerp, because
 * \`a + (b - a) * 0.1\` moves twice as fast at 120 fps as at 60 — the camera literally feels different
 * on different monitors, which is the kind of bug nobody thinks to look for.
 *
 * The third-person rig casts a ray back from the player and pulls in on a hit. Without that, walking
 * against a wall puts the camera inside it and the player sees the inside of the level.
 *
 * ONE MEANING OF YAW IN EVERY MODE: the camera looks along (−sin yaw, 0, −cos yaw). At yaw 0 that is −Z,
 * so the third-person offset sits at +Z of its target — which is IN FRONT of every model, since they all
 * face +Z (objects.ts, MODEL_FORWARD). For a character that does not matter (it turns to face where it
 * walks); for a vehicle it is the whole bug — see update().
 */
export type CameraKind = 'third-person' | 'first-person' | 'top-down' | 'side-scroller' | 'orbit' | 'fixed' | 'chase' | 'cinematic';

/**
 * How much of a LONG vehicle the chase view frames, in metres behind its pivot (a train, a bus convoy).
 * Past this the camera rides ABOVE the trailing units instead of behind the last one, so the lead unit
 * stays big enough to read while the first coaches and the track ahead stay in view.
 */
export const CHASE_FRAME_MAX = 40;
/** How far ahead of a vehicle's nose the ground first shows over its roof in the chase view, in metres. */
export const CHASE_SIGHT_M = 30;

/**
 * 🎯 ONE FRAMING of the on-foot third-person view: how far behind the pivot (metres), how far to the side of it (+ is the
 * player's right), how high the pivot stands above the target's feet, and the field of view as a multiple of the
 * camera's own. The rig damps between framings (walk ↔ aim ↔ freefall), so no change ever jumps.
 */
export interface CameraFraming { distance: number; side: number; height: number; fov: number }

/**
 * OVER-THE-SHOULDER framing — a third-person shooter's camera (Kadam 4 camera kit, 2026-11-27). The hero stands left of
 * centre so the crosshair in the middle of the screen sees past them; holding Aim (right mouse / left trigger) moves in
 * closer, further to the side, and narrows the view. Every value is optional (metres; aimFov multiplies the FOV).
 */
export interface ShoulderOptions {
  distance?: number;
  /** To the hero's right; negative for the left shoulder. */
  side?: number;
  height?: number;
  aimDistance?: number;
  aimSide?: number;
  aimFov?: number;
}
export const SHOULDER_DEFAULTS: Required<ShoulderOptions> = { distance: 3.7, side: 0.6, height: 1.6, aimDistance: 2.3, aimSide: 0.75, aimFov: 0.82 };

/** How the view sits while the target is in the air: walking framing, a long fall, or a slow drop under a canopy. */
export type AirMode = 'ground' | 'freefall' | 'parachute';
/** What freefall and parachute ADD to the walking framing (metres further back, metres higher). false = no change. */
export interface AirFramingOptions {
  freefall?: { distance?: number; height?: number } | false;
  parachute?: { distance?: number; height?: number } | false;
}
export const AIR_FRAMING_DEFAULTS = { freefall: { distance: 4, height: 1.5 }, parachute: { distance: 2.5, height: 1 } };
/** Falling faster than this (m/s) for FREEFALL_HOLD_S is freefall; a jump never gets there. */
export const FREEFALL_SPEED = 8;
export const FREEFALL_HOLD_S = 0.35;
/** In the air this long (s) and still coming down, slower than FREEFALL_SPEED, is a parachute drop. */
export const PARACHUTE_AIR_S = 1.6;
/** The camera stays this far IN FRONT of the wall its ray met (metres) — the near plane never cuts into it. */
export const CAMERA_WALL_GAP = 0.3;
/** …and at least this far above the ground under it (metres), so a view looking up never goes under the terrain. */
export const CAMERA_GROUND_GAP = 0.4;

/** What a rig frames: a point, or the object itself — which also tells it which way the object faces. */
export type CameraTarget = THREE.Vector3 | THREE.Object3D;

const isObject3D = (t: CameraTarget): t is THREE.Object3D => (t as THREE.Object3D).isObject3D === true;

export interface CameraRigOptions {
  kind?: CameraKind;
  distance?: number;
  height?: number;
  /** Higher = snappier. 6–10 feels responsive; 2–4 feels cinematic. */
  stiffness?: number;
  fov?: number;
  /** Meshes the camera must not pass through (third-person only). */
  collidables?: THREE.Object3D[];
  /** Over-the-shoulder framing on foot (see ShoulderOptions). Off by default; the shell turns it on for a hero holding a gun. */
  shoulder?: boolean | ShoulderOptions;
  /** Farther and higher while the target falls or drops under a parachute (see AirFramingOptions). On by default; false = off. */
  air?: AirFramingOptions | false;
}

export class CameraRig {
  readonly camera: THREE.PerspectiveCamera;
  private kind: CameraKind;
  private readonly distance: number;
  private readonly height: number;
  private readonly stiffness: number;
  private collidables: THREE.Object3D[];
  private collisionScene: THREE.Object3D | null = null;
  private readonly ray = new THREE.Raycaster();
  private yawAngle = 0;
  private pitch = -0.2;
  private readonly desired = new THREE.Vector3();
  private readonly followPos = new THREE.Vector3();
  private readonly followQuat = new THREE.Quaternion();
  private readonly followFwd = new THREE.Vector3();
  private readonly targetPos = new THREE.Vector3();
  /** A bare point chased by 'chase': which way it last travelled. MODEL_FORWARD (+Z) until it moves. */
  private readonly travelFwd = new THREE.Vector3(0, 0, 1);
  private readonly travelLast = new THREE.Vector3();
  private travelSeen = false;
  private travelKnown = false;
  /** Each framed object's extent in its own heading frame (+Z forward, metres), refreshed as it changes. */
  private readonly extents = new WeakMap<THREE.Object3D, { box: THREE.Box3 | null; parts: number; age: number }>();
  private cinematicAngle = 0.6;
  /** Over-the-shoulder framing, or null (the centred view). */
  private shoulder: Required<ShoulderOptions> | null = null;
  private aimingNow = false;
  private air: { freefall: { distance: number; height: number } | null; parachute: { distance: number; height: number } | null };
  private airForced: AirMode | null = null;
  private airMode: AirMode = 'ground';
  /** What the game says about the target's feet (setGrounded); null = it never said, so only speed is read. */
  private groundedHint: boolean | null = null;
  private airLastY = NaN;
  private airDy = 0;
  private fallSpeed = 0;
  private fastFall = 0;
  private slowFall = 0;
  private airTime = 0;
  /** The framing the view is at NOW, damped toward framingFor(); null until the first frame. */
  private now: CameraFraming | null = null;
  /** The scope's magnification (setZoom), applied with the framing's FOV in one place. */
  private zoomBy = 1;
  private lensScale = 1;
  private lensBase = 60;
  private framedNow = false;

  constructor(options: CameraRigOptions = {}) {
    this.kind = options.kind ?? 'third-person';
    this.distance = options.distance ?? 7;
    this.height = options.height ?? 2.2;
    this.stiffness = options.stiffness ?? 7;
    this.collidables = options.collidables ?? [];
    this.camera = new THREE.PerspectiveCamera(options.fov ?? 60, window.innerWidth / window.innerHeight, 0.1, 1000);
    this.air = { freefall: null, parachute: null };
    this.setAirFraming(options.air ?? {});
    if (options.shoulder) this.setShoulder(options.shoulder);
  }

  /**
   * 🎯 OVER-THE-SHOULDER framing on foot (a shooter): behind and above the hero, to its right, so the centre of the screen
   * looks past it. true = SHOULDER_DEFAULTS; an object tunes them; false = the centred view. The change is damped.
   */
  setShoulder(on: boolean | ShoulderOptions): void {
    if (!on) { this.shoulder = null; this.aimingNow = false; return; }
    const o = on === true ? {} : on;
    const pick = (v: number | undefined, d: number, lo: number, hi: number) => (typeof v === 'number' && Number.isFinite(v) ? Math.max(lo, Math.min(hi, v)) : d);
    const d = SHOULDER_DEFAULTS;
    this.shoulder = {
      distance: pick(o.distance, d.distance, 0.5, 50), side: pick(o.side, d.side, -5, 5), height: pick(o.height, d.height, 0, 20),
      aimDistance: pick(o.aimDistance, d.aimDistance, 0.5, 50), aimSide: pick(o.aimSide, d.aimSide, -5, 5), aimFov: pick(o.aimFov, d.aimFov, 0.2, 1.5),
    };
  }

  /** Aim mode (Aim held): closer, further to the side, a narrower view. Only with the shoulder framing, only on the ground. */
  setAiming(on: boolean): void { this.aimingNow = !!on && this.shoulder !== null; }
  /** Is the view aiming now (Aim held, shoulder framing, on the ground)? The ONE answer the body's aim pose follows too. */
  get aiming(): boolean { return this.aimingOnGround; }

  private get aimingOnGround(): boolean { return this.aimingNow && this.airNow === 'ground'; }

  private setAirFraming(options: AirFramingOptions | false): void {
    const o = options === false ? { freefall: false as const, parachute: false as const } : options;
    const one = (v: { distance?: number; height?: number } | false | undefined, d: { distance: number; height: number }) => {
      if (v === false) return null;
      const n = (x: number | undefined, dx: number) => (typeof x === 'number' && Number.isFinite(x) ? Math.max(-20, Math.min(100, x)) : dx);
      return { distance: n(v?.distance, d.distance), height: n(v?.height, d.height) };
    };
    this.air = { freefall: one(o.freefall, AIR_FRAMING_DEFAULTS.freefall), parachute: one(o.parachute, AIR_FRAMING_DEFAULTS.parachute) };
  }
  /** Say whether the target's feet are on the ground (the shell does, every frame). Without it only a fast fall is read. */
  setGrounded(grounded: boolean): void { this.groundedHint = !!grounded; }
  /** Force a framing ('freefall', 'parachute', 'ground'); null goes back to reading it from the fall. */
  forceAirMode(mode: AirMode | null): void { this.airForced = mode === 'ground' || mode === 'freefall' || mode === 'parachute' ? mode : null; }
  private get airNow(): AirMode { return this.airForced ?? this.airMode; }
  /** The framing the view is at this frame (damped), its air mode, and whether it is aiming. */
  get framing(): CameraFraming & { air: AirMode; aiming: boolean } {
    return { ...(this.now ?? this.framingFor()), air: this.airNow, aiming: this.aimingOnGround };
  }

  /**
   * The scope's magnification (1, 2, 4, 8). The rig owns the field of view: zoom and aim are applied together here, so
   * neither overwrites the other. A game that sets camera.fov itself keeps it while neither is in use.
   */
  setZoom(zoom: number): void { this.zoomBy = typeof zoom === 'number' && Number.isFinite(zoom) && zoom >= 1 ? zoom : 1; }

  /**
   * The character controller needs this so movement is CAMERA-RELATIVE: pressing forward must go where
   * the player is looking, not along a fixed world axis. Without it, turning the camera makes the
   * controls feel inverted and unusable.
   */
  get yaw(): number {
    // Movement follows the view the player actually sees, not the orbit's eventual destination.
    // While damping a half-turn those headings can be opposite for several frames.
    this.camera.getWorldDirection(this.followFwd);
    return Math.hypot(this.followFwd.x, this.followFwd.z) > 1e-8
      ? Math.atan2(-this.followFwd.x, -this.followFwd.z) : this.yawAngle;
  }

  /**
   * The world is usually built AFTER the rig exists, so colliders cannot only be a constructor option —
   * otherwise third-person camera collision silently never works and the view clips through walls.
   */
  setCollidables(list: THREE.Object3D[]): void {
    this.collidables = list;
    // Raycasts read WORLD matrices, which three.js refreshes only when it renders — and the world is
    // built before the first render. Same class as CharacterController.setColliders.
    for (const c of list) c.updateMatrixWorld(true);
  }

  setCollisionScene(scene: THREE.Object3D): void { this.collisionScene = scene; }

  /** Switch view at run time (a "camera" button: 'chase' ↔ 'first-person' ↔ 'cinematic'). */
  setKind(kind: CameraKind): void { this.kind = kind; }
  get currentKind(): CameraKind { return this.kind; }

  /** Feed the frame's look delta (Input.lookX/lookY). */
  look(dx: number, dy: number, sensitivity = 0.0025): void {
    this.yawAngle -= dx * sensitivity;
    this.pitch -= dy * sensitivity;
    // Clamped just short of straight up/down: at exactly ±90° the view flips over.
    this.pitch = Math.max(-1.45, Math.min(1.45, this.pitch));
  }

  /**
   * Move the camera for this frame. \`target\` is a point (\`player.object.position\`) or the object itself.
   *
   * 🔴 A VEHICLE IS ALWAYS FRAMED FROM BEHIND, WHATEVER THE KIND (admin 2026-10-11, build 46e2d74b:
   * "racing game me car ulti chal rahi hai" — the player saw the car's HEADLIGHTS, and LEFT turned it
   * RIGHT). Those were one defect: the resting offset below sits at +Z of the target, IN FRONT of every
   * +Z model, and seen face-on the driver's left is the screen's right. So:
   *   • 'chase' chases what it is given — an object by its own heading (follow()), a bare point by the
   *     way it travels. It used to have NO branch here and fell into the front view;
   *   • any other kind handed a vehicle — the car, or its own \`car.position\` — that createVehicleState()
   *     or driveVehicle() has seen chases it as well ('first-person' looks out over its bonnet). Only
   *     'top-down' and 'side-scroller' keep their genre's fixed view. A free orbit around a driven car is
   *     not offered: it is exactly the view that showed the car's face.
   * A character on foot is unchanged — its yaw is the player's to turn.
   */
  update(target: CameraTarget, delta: number): void {
    this.framedNow = false;
    this.place(target, delta);
    this.settleLens(delta);
  }

  private place(target: CameraTarget, delta: number): void {
    const object = isObject3D(target) ? target : vehicleAt(target);
    if (this.kind === 'cinematic' && object) { this.cinematic(object, delta); return; }
    if (this.kind === 'chase' || this.kind === 'cinematic') {
      if (object) this.followObject(object, delta);
      else this.chasePoint(target as THREE.Vector3, delta);
      return;
    }
    const vehicle = object && isVehicle(object) ? object : null;
    if (vehicle && this.kind === 'first-person') { this.cockpit(vehicle); return; }
    if (vehicle && this.kind !== 'top-down' && this.kind !== 'side-scroller') { this.followObject(vehicle, delta); return; }
    // A point is used as given (the old contract); an object is framed at its WORLD position.
    if (isObject3D(target)) target = target.getWorldPosition(this.targetPos);

    if (this.kind === 'first-person') {
      this.camera.position.copy(target).add(new THREE.Vector3(0, this.height * 0.8, 0));
      this.camera.rotation.set(this.pitch, this.yawAngle, 0, 'YXZ');
      return;
    }
    if (this.kind === 'top-down') {
      this.desired.set(target.x, target.y + this.distance * 1.6, target.z + this.distance * 0.35);
      this.dampTo(this.desired, delta);
      this.camera.lookAt(target);
      return;
    }
    if (this.kind === 'side-scroller') {
      this.desired.set(target.x, target.y + this.height, target.z + this.distance);
      this.dampTo(this.desired, delta);
      this.camera.lookAt(target.x, target.y + this.height * 0.5, target.z);
      return;
    }

    // third-person / orbit — at the framing of this moment (walk, shoulder, aim, freefall, parachute), damped.
    this.readAir(target, delta);
    const f = this.stepFraming(delta);
    const offset = new THREE.Vector3(
      Math.sin(this.yawAngle) * Math.cos(this.pitch),
      -Math.sin(this.pitch),
      Math.cos(this.yawAngle) * Math.cos(this.pitch),
    ).multiplyScalar(f.distance);

    // The focus is the hero's own head — never inside a wall — so every collision ray starts there. The shoulder moves
    // the camera to the hero's RIGHT (the view's right is (cos yaw, 0, −sin yaw)) and the ray still runs from the head,
    // so a wall at the hero's shoulder pulls the camera in instead of letting it stand inside the wall.
    const focus = target.clone().add(new THREE.Vector3(0, f.height, 0));
    const pivot = focus.clone().add(new THREE.Vector3(Math.cos(this.yawAngle), 0, -Math.sin(this.yawAngle)).multiplyScalar(f.side));
    let wanted = pivot.clone().add(offset);

    const collidables = this.collisionScene ? worldColliders(this.collisionScene, this.collidables, object ?? undefined) : this.collidables;
    if (collidables.length > 0) {
      const dir = wanted.clone().sub(focus);
      const dist = dir.length();
      this.ray.set(focus, dir.normalize());
      this.ray.far = dist;
      const hit = this.ray.intersectObjects(collidables, !this.collisionScene)[0];
      // Pull in slightly PAST the hit so the near plane does not clip into the wall.
      if (hit) wanted = focus.clone().add(dir.multiplyScalar(Math.max(0, hit.distance - CAMERA_WALL_GAP)));
    }

    // A fall carries the camera down WITH the hero: damping alone trails a 40 m/s drop by v ÷ stiffness (≈6 m), and the
    // hero slides out of the bottom of the frame.
    if (this.airNow !== 'ground' && Number.isFinite(this.airDy)) this.camera.position.y += this.airDy;
    this.dampTo(wanted, delta);
    // Damping from an old exterior pose must not leave the camera behind a wall.
    const actualDirection = this.camera.position.clone().sub(focus);
    const actualDistance = actualDirection.length();
    if (collidables.length && actualDistance > 0) {
      this.ray.set(focus, actualDirection.normalize()); this.ray.far = actualDistance;
      const hit = this.ray.intersectObjects(collidables, !this.collisionScene)[0];
      if (hit) this.camera.position.copy(focus).addScaledVector(actualDirection, Math.max(0, hit.distance - CAMERA_WALL_GAP));
    }
    // 🌍 NEVER UNDER THE GROUND. Looking up swings the camera low behind the hero; on a hill the terrain behind rises
    // above it. The ground the movers follow (getGround — null in a world with none) is the floor the camera keeps to.
    const ground = getGround();
    if (ground) {
      const g = ground(this.camera.position.x, this.camera.position.z);
      if (Number.isFinite(g) && this.camera.position.y < g + CAMERA_GROUND_GAP) this.camera.position.y = g + CAMERA_GROUND_GAP;
    }
    // Centred: look at the head (the view it always had). Off the shoulder: look the way the view points, past the
    // pivot, so the hero stays left of centre and the crosshair sees what is ahead of them.
    if (Math.abs(f.side) < 1e-4) this.camera.lookAt(focus);
    else this.camera.lookAt(pivot.addScaledVector(offset, -10 / Math.max(1e-6, f.distance)));
  }

  /** The framing the view should be at now: walk, shoulder or aim on the ground; farther and higher in the air. */
  private framingFor(): CameraFraming {
    const s = this.shoulder;
    const f: CameraFraming = s
      ? (this.aimingOnGround ? { distance: s.aimDistance, side: s.aimSide, height: s.height, fov: s.aimFov } : { distance: s.distance, side: s.side, height: s.height, fov: 1 })
      : { distance: this.distance, side: 0, height: this.height, fov: 1 };
    const mode = this.airNow;
    const add = mode === 'freefall' ? this.air.freefall : mode === 'parachute' ? this.air.parachute : null;
    // In the air the view centres and widens again: there is nothing to aim past, and the ground below is what matters.
    if (add) return { distance: Math.max(0.5, f.distance + add.distance), side: 0, height: Math.max(0, f.height + add.height), fov: 1 };
    return f;
  }

  /** Damp the framing toward framingFor() — the first frame starts there, so a game never opens on a swoop. */
  private stepFraming(delta: number): CameraFraming {
    this.framedNow = true;
    const want = this.framingFor();
    if (!this.now) { this.now = { ...want }; return this.now; }
    const n = this.now;
    for (const key of ['distance', 'side', 'height', 'fov'] as const) {
      const v = Number.isFinite(delta) && delta > 0 ? damp(n[key], want[key], 10, delta) : n[key];
      n[key] = Math.abs(v - want[key]) < 1e-3 ? want[key] : v;
    }
    return n;
  }

  /**
   * 🪂 Read the fall from the target's own height, frame to frame: falling faster than FREEFALL_SPEED for FREEFALL_HOLD_S
   * is freefall; airborne longer than PARACHUTE_AIR_S and still coming down slower than that is a parachute (only when
   * the game said the feet are off the ground — setGrounded; walking down a slope is not a drop). A jump is neither. A
   * height change of more than 25 m in one frame is a respawn, not a fall.
   */
  private readAir(target: THREE.Vector3, delta: number): void {
    const dt = Number.isFinite(delta) && delta > 0 ? delta : 0;
    const dy = target.y - this.airLastY;
    this.airLastY = target.y;
    this.airDy = Number.isFinite(dy) && Math.abs(dy) <= 25 ? dy : 0;
    if (!dt || !Number.isFinite(dy) || Math.abs(dy) > 25) { this.fallSpeed = 0; this.fastFall = this.slowFall = this.airTime = 0; this.airMode = 'ground'; return; }
    this.fallSpeed = damp(this.fallSpeed, -dy / dt, 12, dt);
    const grounded = this.groundedHint === true || (this.groundedHint === null && this.fallSpeed < 1);
    if (grounded) { this.fastFall = this.slowFall = this.airTime = 0; this.airMode = 'ground'; return; }
    this.airTime += dt;
    this.fastFall = this.fallSpeed > FREEFALL_SPEED ? this.fastFall + dt : 0;
    this.slowFall = this.fallSpeed > 0.5 && this.fallSpeed <= FREEFALL_SPEED * 0.75 ? this.slowFall + dt : 0;
    if (this.fastFall >= FREEFALL_HOLD_S) this.airMode = 'freefall';
    else if (this.airMode === 'freefall' && this.fallSpeed > FREEFALL_SPEED * 0.75) this.airMode = 'freefall';
    else if (this.groundedHint === false && this.airTime >= PARACHUTE_AIR_S && this.slowFall >= 0.3) this.airMode = 'parachute';
    else if (this.airMode === 'parachute' && this.fallSpeed > 0.2) this.airMode = 'parachute';
    else this.airMode = 'ground';
  }

  /**
   * 🔭 THE ONE PLACE THE FIELD OF VIEW IS WRITTEN for aim and zoom: the framing's FOV ÷ the scope's zoom, times the FOV the
   * camera had when neither was in use. Untouched while both are at 1, so a game's own camera.fov stands.
   */
  private settleLens(delta: number): void {
    // Any view but the on-foot third-person one (a seat, first person, top-down) still settles the framing — an aim
    // held while getting into a car must not leave the narrow FOV behind.
    if (!this.framedNow) { this.airMode = 'ground'; this.airLastY = NaN; this.stepFraming(delta); }
    const raw = (this.now?.fov ?? 1) / this.zoomBy;
    const scale = Math.abs(raw - 1) < 1e-3 ? 1 : raw;
    if (scale === 1 && this.lensScale === 1) return;
    if (this.lensScale === 1) this.lensBase = this.camera.fov;
    const fov = this.lensBase * scale;
    if (this.camera.fov !== fov) { this.camera.fov = fov; this.camera.updateProjectionMatrix(); }
    this.lensScale = scale;
  }

  /**
   * CHASE — sit BEHIND a vehicle (or any model), whichever way it is pointing, and look past it.
   *
   * 🔴 USE THIS FOR ANYTHING YOU DRIVE OR RIDE, never update(car.position). Every model in objects.ts
   * faces its local +Z (MODEL_FORWARD). update() places the camera from the rig's own yaw, which starts
   * at +Z of the target — that is IN FRONT of a +Z-facing car. Games built that way showed the car's FACE,
   * drove it toward the camera, and every control felt reversed (admin 2026-10-05: "gadi ka front side
   * dikhta hai, jisse button ulte kaam karte hai… backside dikhna chahiye"). follow() reads the object's
   * real heading every frame, so the camera stays at its BACK through every turn, and the rig's yaw is
   * kept in step so camera-relative movement elsewhere (motor.ts cameraRelative) agrees with the screen.
   * Since 2026-10-11 update() routes here by itself for the 'chase' kind and for any vehicle, so a game
   * that never calls follow() still gets this view.
   */
  follow(object: THREE.Object3D, delta: number, lookAhead = 4): void {
    this.framedNow = false;
    this.followObject(object, delta, lookAhead);
    this.settleLens(delta);
  }

  private followObject(object: THREE.Object3D, delta: number, lookAhead = 4): void {
    object.getWorldPosition(this.followPos);
    this.chaseFrom(this.followPos, this.headingOf(object), delta, lookAhead, object);
  }

  /**
   * 📐 THE OBJECT'S REAL SIZE, in its own heading frame: +Z forward, +Y up, metres (world scale kept, its
   * rotation removed). min.z < 0 is how far it reaches BEHIND its pivot, max.y how tall it stands.
   *
   * 🔴 WHY (admin 2026-11-04, train build 61279465: "the third-person camera is positioned inside the
   * train"). The chase view sat a FIXED 7 m behind and 2.2 m above the pivot — right for a 4.5 m car,
   * and INSIDE a 20 m locomotive, whose own body then filled the screen. The offset now comes from this
   * box, so a car, a bus, a plane and a 90 m train are each framed from outside their own geometry.
   * Refreshed when its part count changes (a coach coupled on) and every 30 frames otherwise.
   */
  extentOf(object: THREE.Object3D): THREE.Box3 | null {
    let parts = 0;
    object.traverse(() => { parts++; });
    const seen = this.extents.get(object);
    if (seen && seen.parts === parts && seen.age++ < 30) return seen.box;
    object.updateMatrixWorld(true);
    object.getWorldPosition(this.targetPos);
    object.getWorldQuaternion(this.followQuat);
    const frame = new THREE.Matrix4().compose(this.targetPos, this.followQuat, new THREE.Vector3(1, 1, 1)).invert();
    const box = new THREE.Box3();
    const part = new THREE.Box3();
    const m = new THREE.Matrix4();
    object.traverse((o) => {
      const mesh = o as THREE.Mesh;
      if (!mesh.isMesh || !mesh.visible || !mesh.geometry || (o as THREE.InstancedMesh).isInstancedMesh) return;
      if (!mesh.geometry.boundingBox) mesh.geometry.computeBoundingBox();
      const b = mesh.geometry.boundingBox;
      if (!b || b.isEmpty()) return;
      box.union(part.copy(b).applyMatrix4(m.multiplyMatrices(frame, mesh.matrixWorld)));
    });
    const out = box.isEmpty() || ![box.min.x, box.min.y, box.min.z, box.max.x, box.max.y, box.max.z].every(Number.isFinite) ? null : box;
    this.extents.set(object, { box: out, parts, age: 0 });
    return out;
  }

  /** Is a world point inside the object's own box (grown by \`margin\`)? The penetration test every view uses. */
  insideOf(object: THREE.Object3D, point: THREE.Vector3, margin = 0.25): boolean {
    const box = this.extentOf(object);
    if (!box) return false;
    object.getWorldPosition(this.targetPos);
    object.getWorldQuaternion(this.followQuat);
    const local = point.clone().sub(this.targetPos).applyQuaternion(this.followQuat.clone().invert());
    return box.clone().expandByScalar(margin).containsPoint(local);
  }

  /** CINEMATIC — a slow drifting three-quarter view from outside the vehicle, for menus and replays. */
  private cinematic(object: THREE.Object3D, delta: number): void {
    const fwd = this.headingOf(object).clone();
    object.getWorldPosition(this.followPos);
    const box = this.extentOf(object);
    const len = box ? box.max.z - box.min.z : 4;
    const top = box ? Math.max(0, box.max.y) : this.height;
    this.cinematicAngle += delta * 0.15;
    const a = 0.6 + Math.sin(this.cinematicAngle) * 0.5;
    const dir = fwd.clone().negate().applyAxisAngle(new THREE.Vector3(0, 1, 0), a);
    const r = Math.max(this.distance * 1.3, Math.min(len, CHASE_FRAME_MAX) * 0.9 + 6);
    const wanted = this.followPos.clone().addScaledVector(dir, r);
    wanted.y += Math.max(this.height * 1.4, top * 1.5);
    this.keepClear(object, wanted);
    if (!this.cameraUsable(object, wanted, r)) this.camera.position.copy(wanted);
    else this.camera.position.set(
      damp(this.camera.position.x, wanted.x, 2, delta),
      damp(this.camera.position.y, wanted.y, 2, delta),
      damp(this.camera.position.z, wanted.z, 2, delta),
    );
    this.camera.lookAt(this.followPos.x, this.followPos.y + top * 0.5, this.followPos.z);
  }

  /**
   * The camera may not end up inside the vehicle it frames, nor under the ground. Pushes \`wanted\` up
   * over the object's roof, and above the terrain, in place.
   */
  private keepClear(object: THREE.Object3D | null, wanted: THREE.Vector3): void {
    if (object && this.insideOf(object, wanted, 0.3)) {
      const box = this.extentOf(object);
      object.getWorldPosition(this.targetPos);
      if (box) wanted.y = this.targetPos.y + box.max.y + 0.8;
    }
    const ground = groundHeightAt(wanted.x, wanted.z);
    if (Number.isFinite(ground) && wanted.y < ground + 0.5) wanted.y = ground + 0.5;
  }

  /**
   * Can the camera be damped from where it is, or must it be put straight at \`wanted\`? Not when its
   * position is not a number, when it sits inside the object (a fresh rig at the origin, a respawn
   * onto it), or when it is far further away than any chase would leave it (a teleport).
   */
  private cameraUsable(object: THREE.Object3D | null, wanted: THREE.Vector3, reach: number): boolean {
    const p = this.camera.position;
    if (![p.x, p.y, p.z].every(Number.isFinite)) return false;
    if (object && this.insideOf(object, p, 0.05)) return false;
    return p.distanceTo(wanted) < Math.max(12, reach * 3);
  }

  /** The object's forward (its local +Z) in the world, flattened onto the ground. */
  private headingOf(object: THREE.Object3D): THREE.Vector3 {
    object.getWorldQuaternion(this.followQuat);
    const fwd = this.followFwd.set(0, 0, 1).applyQuaternion(this.followQuat);
    fwd.y = 0;
    if (fwd.lengthSq() < 1e-8) fwd.set(0, 0, 1);
    return fwd.normalize();
  }

  /**
   * 'chase' handed a bare point: chase it by the way it TRAVELS (+Z, MODEL_FORWARD, until it first
   * moves). Reversing does not turn the camera — a car backing up must not swing the view round to its
   * face — and a jump of 10 m in one frame is a respawn, not travel.
   */
  private chasePoint(point: THREE.Vector3, delta: number): void {
    if (this.travelSeen) {
      const dx = point.x - this.travelLast.x;
      const dz = point.z - this.travelLast.z;
      const d = Math.hypot(dx, dz);
      const forwardish = !this.travelKnown || dx * this.travelFwd.x + dz * this.travelFwd.z > 0;
      if (d > 1e-4 && d < 10 && forwardish) { this.travelFwd.set(dx / d, 0, dz / d); this.travelKnown = true; }
    }
    this.travelLast.copy(point);
    this.travelSeen = true;
    this.chaseFrom(this.travelLast.clone(), this.travelFwd, delta, 4, null);
  }

  /** Inside a vehicle ('first-person'): eye height, looking where the vehicle points, pitch still the player's. */
  private cockpit(vehicle: THREE.Object3D): void {
    const fwd = this.headingOf(vehicle).clone();
    const box = this.extentOf(vehicle);
    vehicle.getWorldPosition(this.followPos);
    this.camera.position.copy(this.followPos).add(new THREE.Vector3(0, this.height * 0.8, 0));
    // A LONG vehicle (a train, a bus) is driven from its front cab, not from its middle: at the pivot the
    // driver's eye would sit 10 m back inside a locomotive, looking at the inside of its own body.
    if (box && box.max.z - box.min.z > 8) {
      this.camera.position.copy(this.followPos).addScaledVector(fwd, Math.max(0, box.max.z - 1.2));
      this.camera.position.y = this.followPos.y + Math.max(1.2, box.max.y * 0.72);
    }
    this.yawAngle = Math.atan2(-fwd.x, -fwd.z);
    this.camera.rotation.set(this.pitch, this.yawAngle, 0, 'YXZ');
  }

  /**
   * The one chase view: behind \`pos\` along \`fwd\`, above it, looking past its FRONT.
   *
   * 📐 SIZED BY THE OBJECT (see extentOf). \`distance\` and \`height\` are the MINIMUM for a car-sized
   * target; a bigger one pushes them out to clear its own rear and roof, so the camera never starts in,
   * or damps through, the thing it is following. A target longer than CHASE_FRAME_MAX behind its pivot is
   * framed over its trailing units. A portrait phone sees less sideways, so the view backs off a little.
   */
  private chaseFrom(pos: THREE.Vector3, fwd: THREE.Vector3, delta: number, lookAhead: number, object: THREE.Object3D | null): void {
    fwd = fwd.clone();
    const box = object ? this.extentOf(object) : null;
    const behindExt = box ? Math.max(0, -box.min.z) : 0;
    const frontExt = box ? Math.max(0, box.max.z) : 0;
    const top = box ? Math.max(0, box.max.y) : 0;
    const framed = Math.min(behindExt, CHASE_FRAME_MAX);
    const portrait = this.camera.aspect > 0 && this.camera.aspect < 1 ? 1 + (1 - this.camera.aspect) * 0.35 : 1;
    let dist = this.distance;
    let height = this.height;
    if (box) {
      dist = Math.max(this.distance, framed + Math.max(3, Math.min(behindExt + frontExt, CHASE_FRAME_MAX) * 0.25)) * portrait;
      // The sightline over the roof's FRONT edge must reach the ground CHASE_SIGHT_M ahead of the nose, so
      // the track or road in front is in view instead of hidden behind the vehicle's own body.
      height = Math.max(this.height, top * 1.2 + Math.min(behindExt + frontExt, CHASE_FRAME_MAX) * 0.08,
        top + (top / CHASE_SIGHT_M) * (dist + frontExt));
      if (behindExt > framed) height = Math.max(height, top + 2.5);
    }

    const focus = pos.clone();
    focus.y += box ? Math.max(this.height * 0.5, top * 0.6) : this.height * 0.5;
    let wanted = pos.clone().addScaledVector(fwd, -dist);
    wanted.y += height;

    const collidables = this.collisionScene ? worldColliders(this.collisionScene, this.collidables, object ?? undefined) : this.collidables;
    if (collidables.length > 0) {
      const dir = wanted.clone().sub(focus);
      const span = dir.length();
      this.ray.set(focus, dir.normalize());
      this.ray.far = span;
      // 🔴 ITS OWN BODY IS NOT AN OBSTACLE. A game that lists the train among its colliders made the ray
      // hit the inside of the locomotive at once — and pulled the camera INTO it, the reported defect.
      const hit = this.ray.intersectObjects(collidables, !this.collisionScene).find((h) => !object || !this.isPartOf(h.object, object));
      if (hit) wanted = focus.clone().add(dir.multiplyScalar(Math.max(0.6, hit.distance - 0.3)));
    }
    this.keepClear(object, wanted);

    // A new target, respawn or sharp turn can leave the old camera IN FRONT. Damping from there
    // would show headlights and mirror steering until it caught up. Never render that hemisphere —
    // nor from inside the vehicle, nor from a position that is not a number.
    const behind = this.camera.position.clone().sub(pos).dot(fwd) < -0.001;
    if (behind && this.cameraUsable(object, wanted, dist)) this.dampTo(wanted, delta);
    else this.camera.position.copy(wanted);
    // A damped step may still pass through the body on a sharp turn: never render a frame from inside it.
    if (object && this.insideOf(object, this.camera.position, 0.05)) this.camera.position.copy(wanted);
    const look = pos.clone().addScaledVector(fwd, frontExt + lookAhead);
    look.y += box ? Math.max(this.height * 0.35, top * 0.5) : this.height * 0.35;
    this.camera.lookAt(look);
    // The yaw whose third-person offset (sin yaw, cos yaw) points BEHIND the object: offset = -fwd.
    this.yawAngle = Math.atan2(-fwd.x, -fwd.z);
  }

  private isPartOf(o: THREE.Object3D, root: THREE.Object3D): boolean {
    for (let p: THREE.Object3D | null = o; p; p = p.parent) if (p === root) return true;
    return false;
  }

  private dampTo(wanted: THREE.Vector3, delta: number): void {
    this.camera.position.set(
      damp(this.camera.position.x, wanted.x, this.stiffness, delta),
      damp(this.camera.position.y, wanted.y, this.stiffness, delta),
      damp(this.camera.position.z, wanted.z, this.stiffness, delta),
    );
  }

  /** Apply GameFeel.shake() — offsets the camera without disturbing the rig's own target. */
  applyShake(shake: { x: number; y: number; roll: number }): void {
    this.camera.position.x += shake.x * 0.02;
    this.camera.position.y += shake.y * 0.02;
    this.camera.rotation.z += shake.roll;
  }
}
`;

const WORLD = `import * as THREE from 'three';
import { sharedMaterial, paletteColor, type PaletteName } from './materials';
import { surfaceMaterial, enableAO, getDetailLevel, resolveDetail, mergeGeometries, registerTerrain, shapedHeight, type Detail, type SurfaceKind } from './surfaces';
import { markWorldCollider } from './collision';
export { groundHeightAt, syncGround } from './surfaces';

/**
 * Procedural world building — an environment with no asset library.
 *
 * Terrain is value noise, not \`Math.random\` per vertex: random heights give you television static,
 * while smoothly interpolated noise gives you hills. Everything is SEEDED, so the same world rebuilds
 * identically — required for art direction, for save files, and for reproducing a bug.
 *
 * Scatter uses InstancedMesh. A thousand separate tree meshes is a thousand draw calls and a scene that
 * stutters on a phone; a thousand instances is ONE.
 */
export function makeRng(seed = 1): () => number {
  let s = seed >>> 0 || 1;
  return () => { s ^= s << 13; s ^= s >>> 17; s ^= s << 5; return (s >>> 0) / 0xffffffff; };
}

/** Smooth value noise — the reason terrain looks like hills instead of static. */
export function valueNoise2D(seed = 1) {
  const rng = makeRng(seed);
  const table = new Float32Array(256);
  for (let i = 0; i < 256; i++) table[i] = rng();
  const at = (x: number, y: number) => table[(((x * 73856093) ^ (y * 19349663)) >>> 0) % 256];
  const smooth = (t: number) => t * t * (3 - 2 * t); // smoothstep
  return (x: number, y: number): number => {
    const xi = Math.floor(x), yi = Math.floor(y);
    const xf = x - xi, yf = y - yi;
    const u = smooth(xf), v = smooth(yf);
    const a = at(xi, yi), b = at(xi + 1, yi), c = at(xi, yi + 1), d = at(xi + 1, yi + 1);
    return (a * (1 - u) + b * u) * (1 - v) + (c * (1 - u) + d * u) * v;
  };
}

export interface TerrainOptions {
  size?: number;
  segments?: number;
  amplitude?: number;
  frequency?: number;
  seed?: number;
  palette?: PaletteName;
  flat?: boolean;
  /** Override the tier set with setDetailLevel(). */
  detail?: Detail;
  /** What the ground is made of in the \`real\` tier. Defaults from the palette (grass, sand, …). */
  surface?: SurfaceKind;
}

/** The ground a palette implies: a desert is sand, a village or a forest is grass. */
function groundSurface(palette: PaletteName): SurfaceKind {
  if (palette === 'desert') return 'sand';
  if (palette === 'neon' || palette === 'monochrome') return 'tile';
  return 'grass';
}

/** A terrain mesh. flat:true gives a plane — right for a village or a city, where hills fight the buildings. */
export function createTerrain(options: TerrainOptions = {}): THREE.Mesh {
  const size = options.size ?? 200;
  // Segment count is the whole cost of the terrain; 128 is plenty at this size and safe on a phone.
  const segments = Math.min(options.segments ?? 128, 256);
  const geo = new THREE.PlaneGeometry(size, size, segments, segments);
  geo.rotateX(-Math.PI / 2);

  // 🔒 ONE HEIGHT FUNCTION. The vertices are set from terrainHeightFn() and the surface sampler reads
  // the SAME vertex heights back, triangle by triangle, so what the car stands on is exactly what is drawn.
  const field = terrainHeightFn(options);
  const pos = geo.attributes.position as THREE.BufferAttribute;
  if (!options.flat) {
    for (let i = 0; i < pos.count; i++) pos.setY(i, field(pos.getX(i), pos.getZ(i)));
    pos.needsUpdate = true;
    // Without recomputed normals the lighting is flat and the hills are invisible.
    geo.computeVertexNormals();
  }

  // PATCHES. A field is never one green: broad, soft light-and-dark patches (two octaves of the same
  // noise) are what the eye reads as ground rather than a painted board — in BOTH tiers, at no runtime
  // cost (a vertex colour, multiplied in by the GPU).
  const palette = options.palette ?? 'indianVillage';
  const patch = valueNoise2D((options.seed ?? 1) + 101);
  const posAttr = geo.attributes.position as THREE.BufferAttribute;
  const colors = new Float32Array(posAttr.count * 3);
  for (let i = 0; i < posAttr.count; i++) {
    const x = posAttr.getX(i), z = posAttr.getZ(i);
    const n = patch(x * 0.035, z * 0.035) * 0.7 + patch(x * 0.12, z * 0.12) * 0.3; // 0..1
    const k = 0.82 + n * 0.3; // 0.82..1.12 — visible, never blotchy
    colors[i * 3] = k; colors[i * 3 + 1] = k; colors[i * 3 + 2] = k * 0.97;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));

  // 🔴 THE REAL TIER IS TEXTURED. This used to be a flat palette colour in every tier, so after
  // setDetailLevel('real') the car, the road and the trees were textured and the ground under all of
  // them — the largest thing on screen — was not. One texel per ~3 m reads as grass, not as a pattern.
  const detail = resolveDetail(options.detail ?? getDetailLevel());
  let material: THREE.Material;
  if (detail === 'real') {
    const m = surfaceMaterial(options.surface ?? groundSurface(palette), { repeat: Math.max(8, Math.round(size / 3)) });
    m.vertexColors = true;
    enableAO(geo);
    material = m;
  } else {
    const base = sharedMaterial('ground', paletteColor(palette, 4)) as THREE.MeshStandardMaterial;
    const m = base.clone(); // its own copy: vertexColors on the SHARED material would tint everything else
    m.vertexColors = true;
    material = m;
  }
  const mesh = new THREE.Mesh(geo, material);
  mesh.receiveShadow = true;
  const heightAt = surfaceSampler(pos, size, segments, mesh);
  mesh.userData.heightAt = heightAt;
  // Every driveVehicle(), groundScene() and createRoad() now follows these hills — no opt-in to forget.
  // rebuild() re-cuts the ground under roads declared before OR after this terrain.
  registerTerrain({
    base: field, drawn: heightAt, step: size / segments, flat: !!options.flat,
    rebuild: () => {
      if (options.flat) return;
      for (let i = 0; i < pos.count; i++) pos.setY(i, shapedHeight(pos.getX(i) + mesh.position.x, pos.getZ(i) + mesh.position.z) - mesh.position.y);
      pos.needsUpdate = true;
      geo.computeVertexNormals();
      geo.computeBoundingSphere();
      geo.computeBoundingBox();
    },
  });
  return markWorldCollider(mesh, 'ground');
}

/**
 * The analytic height field createTerrain() displaces its vertices with (0 everywhere when flat). Two
 * octaves: a broad shape plus a finer detail pass. One octave looks like rolling blobs.
 */
export function terrainHeightFn(options: TerrainOptions = {}): (x: number, z: number) => number {
  if (options.flat) return () => 0;
  const noise = valueNoise2D(options.seed ?? 1);
  const amp = options.amplitude ?? 6;
  const freq = options.frequency ?? 0.02;
  return (x, z) => noise(x * freq, z * freq) * amp + noise(x * freq * 3.7, z * freq * 3.7) * amp * 0.25;
}

/**
 * The height of the DRAWN surface at world (x, z): the grid's vertex heights interpolated over the same
 * two triangles per cell PlaneGeometry draws (diagonal from (ix, iz+1) to (ix+1, iz)). Follows the mesh
 * if the game moves it. Outside the terrain it clamps to the edge.
 */
function surfaceSampler(pos: THREE.BufferAttribute, size: number, segments: number, mesh: THREE.Object3D) {
  const n = segments + 1;
  const step = size / segments;
  const half = size / 2;
  const hAt = (ix: number, iz: number) => pos.getY(iz * n + ix);
  return (wx: number, wz: number): number => {
    const x = wx - mesh.position.x, z = wz - mesh.position.z;
    const gx = Math.min(segments - 1e-6, Math.max(0, (x + half) / step));
    const gz = Math.min(segments - 1e-6, Math.max(0, (z + half) / step));
    const ix = Math.floor(gx), iz = Math.floor(gz);
    const fx = gx - ix, fz = gz - iz;
    const a = hAt(ix, iz), b = hAt(ix, iz + 1), c = hAt(ix + 1, iz + 1), d = hAt(ix + 1, iz);
    const h = fx + fz <= 1 ? a + (d - a) * fx + (b - a) * fz : c + (b - c) * (1 - fx) + (d - c) * (1 - fz);
    return h * mesh.scale.y + mesh.position.y;
  };
}

export interface ScatterOptions {
  count?: number;
  area?: number;
  seed?: number;
  minScale?: number;
  maxScale?: number;
  /** Return false to reject a position — keep props off roads and out of the play space. */
  accept?: (x: number, z: number) => boolean;
  heightAt?: (x: number, z: number) => number;
}

const scatterColliders = new WeakMap<THREE.BufferGeometry, THREE.BufferGeometry>();

/**
 * Scatter one geometry many times as a SINGLE draw call.
 *
 * accept() matters more than it looks: unconditional scatter puts trees through buildings and rocks in
 * the middle of the road, which is the tell of a procedurally generated world nobody art-directed.
 */
export function scatterInstances(
  geometry: THREE.BufferGeometry,
  material: THREE.Material,
  options: ScatterOptions = {},
): THREE.InstancedMesh {
  const count = Math.max(0, Math.min(options.count ?? 200, 5000));
  const area = options.area ?? 180;
  const rng = makeRng(options.seed ?? 7);
  const mesh = new THREE.InstancedMesh(geometry, material, count);
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const scale = new THREE.Vector3();
  const pos = new THREE.Vector3();

  let placed = 0;
  let attempts = 0;
  // Bounded attempts: a strict accept() with no cap would spin forever on a full map.
  while (placed < count && attempts < count * 12) {
    attempts++;
    const x = (rng() - 0.5) * area;
    const z = (rng() - 0.5) * area;
    if (options.accept && !options.accept(x, z)) continue;
    const y = options.heightAt ? options.heightAt(x, z) : 0;
    const s = (options.minScale ?? 0.8) + rng() * ((options.maxScale ?? 1.4) - (options.minScale ?? 0.8));
    pos.set(x, y, z);
    q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), rng() * Math.PI * 2);
    scale.set(s, s * (0.9 + rng() * 0.3), s);
    m.compose(pos, q, scale);
    mesh.setMatrixAt(placed++, m);
  }
  mesh.count = placed; // never draw uninitialised instances — they render at the origin as a spike
  mesh.instanceMatrix.needsUpdate = true;
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  const collider = scatterColliders.get(geometry);
  if (collider === geometry) markWorldCollider(mesh);
  else if (collider) {
    const trunks = new THREE.InstancedMesh(collider, new THREE.MeshBasicMaterial(), placed);
    trunks.instanceMatrix = mesh.instanceMatrix;
    trunks.visible = false;
    mesh.add(markWorldCollider(trunks));
  }
  return mesh;
}

/** A low-poly tree — cone on a cylinder. Simple ON PURPOSE: it reads as a style, not as a shortfall. */
export function treeGeometry(): THREE.BufferGeometry {
  const trunk = new THREE.CylinderGeometry(0.16, 0.22, 1.6, 6);
  trunk.translate(0, 0.8, 0);
  const crown = new THREE.ConeGeometry(1.1, 2.6, 7);
  crown.translate(0, 2.6, 0);
  const geometry = mergeGeometries([trunk, crown]);
  scatterColliders.set(geometry, trunk);
  return geometry;
}

/** A simple building block — the unit an Indian village or a town street is composed from. */
export function buildingGeometry(width = 4, height = 3, depth = 4): THREE.BufferGeometry {
  const base = new THREE.BoxGeometry(width, height, depth);
  base.translate(0, height / 2, 0);
  const roof = new THREE.ConeGeometry(Math.max(width, depth) * 0.78, height * 0.5, 4);
  roof.rotateY(Math.PI / 4);
  roof.translate(0, height + height * 0.25, 0);
  const geometry = mergeGeometries([base, roof]);
  scatterColliders.set(geometry, geometry);
  return geometry;
}
`;

// ─────────────────────────────────────────────────────────────────────────────────────────────────
// SURFACES — the reason "realistic" scenes still looked like coloured cardboard (admin 2026-08-26).
//
// The lighting in this file was already right: sRGB output, ACES tone mapping, a three-light rig with
// a fitted shadow camera. And a realistic-3D request STILL came back looking flat, which is the
// interesting part — correct lighting on featureless geometry is exactly what "not so realistic"
// looks like. `makeMaterial` gave every surface ONE FLAT COLOUR: no normal map, no roughness
// variation, no ambient occlusion. A brick wall was a solid brown rectangle. Light it perfectly and
// it is still a solid brown rectangle.
//
// So this module makes surfaces, not settings. Every map is generated on a canvas at runtime from
// seeded noise — no downloads, no licences, no CDN that can move, nothing to 404 in a published app.
//
// 🔒 COLOUR SPACE IS THE TRAP HERE, and getting it backwards is worse than having no maps at all.
// A COLOUR map is sRGB data; a NORMAL/ROUGHNESS/AO map is raw numbers that must NOT be gamma-decoded.
// Tag them all sRGB (the easy mistake) and normals push the wrong way and roughness goes glossy —
// a scene that looks worse than the flat colours it replaced.
// ─────────────────────────────────────────────────────────────────────────────────────────────────
const SURFACES = `import * as THREE from 'three';
import { restOriginY } from './groundContact';

export type Detail = 'real' | 'lite';

/**
 * The tier every builder uses when not told otherwise. Set ONCE at start-up from what the user asked
 * for — the game should not be deciding this per object.
 *
 * It lives HERE, in the module every textured thing already imports, so the ground (world.ts) and the
 * objects (objects.ts) read ONE setting. It used to live in objects.ts, which world.ts never imported —
 * so after setDetailLevel('real') every car, tree and road was textured and the ground under them stayed
 * a flat colour, the exact "flat colour" the realism checklist forbids.
 */
let DEFAULT_DETAIL: Detail = 'lite';
export function setDetailLevel(detail: Detail): void { DEFAULT_DETAIL = detail; }
export function getDetailLevel(): Detail { return resolveDetail(DEFAULT_DETAIL); }

/**
 * 🖥️ A BROWSER WITH NO GPU DRAWS THE LITE TIER (autopsy 61279465). The train game asked for 'real' — textured,
 * normal-mapped materials shaded per pixel — and in a software renderer (SwiftShader, llvmpipe: the build sandbox's
 * browser, and a device with no usable GPU) that drew 2.5 frames a second; the lite tier drew 6.5 and the playtest
 * then had time to play it. Measured on that scene, not guessed. A phone or laptop WITH a GPU is unaffected.
 */
let SOFTWARE_GL: boolean | null = null;
export function softwareRenderer(): boolean {
  if (SOFTWARE_GL !== null) return SOFTWARE_GL;
  SOFTWARE_GL = false;
  try {
    const c = document.createElement('canvas');
    const gl = (c.getContext('webgl2') || c.getContext('webgl')) as WebGLRenderingContext | null;
    if (gl && typeof gl.getParameter === 'function') {
      const info = gl.getExtension('WEBGL_debug_renderer_info');
      const name = String(gl.getParameter(info ? info.UNMASKED_RENDERER_WEBGL : gl.RENDERER) ?? '');
      SOFTWARE_GL = /swiftshader|llvmpipe|softpipe|software|basic render/i.test(name);
      gl.getExtension('WEBGL_lose_context')?.loseContext();
    }
  } catch { SOFTWARE_GL = false; }
  return SOFTWARE_GL;
}
/** The tier a request for \`d\` really gets on this device. */
export function resolveDetail(d: Detail): Detail { return d === 'real' && softwareRenderer() ? 'lite' : d; }

/**
 * 🏙️ HOW MUCH GEOMETRY A BIG WORLD MAY DRAW ON THIS DEVICE (queue Q-2698). The open-world city drew 1–4 frames a second in the
 * build's software renderer, and a weak phone hits the same wall: the limit there is GEOMETRY (draw calls and triangles), not
 * pixels. 'light' builds the same city with fewer of both (windows painted on one facade panel instead of one box each, each
 * moving vehicle one mesh, fewer cars and people) — the streets, buildings and colliders are identical, so nothing that can be
 * walked into or driven on changes. 'full' is what a device with a real GPU always drew, unchanged.
 * Auto: a software renderer, or a phone that says it is small (a coarse pointer with at most 4 cores AND at most 4 GB — a
 * browser that does not say how much memory it has keeps 'full'). The player's Settings win: Auto quality off with Graphics
 * 'low' is light, any other Graphics choice with Auto off is full. Read when a city is built.
 */
export type GeometryTier = 'full' | 'light';
export function geometryTier(choice?: { quality?: string; autoQuality?: boolean } | null): GeometryTier {
  if (choice && choice.autoQuality === false) return choice.quality === 'low' ? 'light' : 'full';
  if (softwareRenderer()) return 'light';
  try {
    if (typeof window === 'undefined' || typeof navigator === 'undefined') return 'full';
    const nav = navigator as Navigator & { deviceMemory?: number };
    const coarse = typeof window.matchMedia === 'function' && window.matchMedia('(pointer: coarse)').matches;
    const cores = nav.hardwareConcurrency ?? 0;
    if (coarse && cores > 0 && cores <= 4 && typeof nav.deviceMemory === 'number' && nav.deviceMemory <= 4) return 'light';
  } catch { /* unknown device: full */ }
  return 'full';
}

// ── THE GROUND (2026-11-02, "car zameen me dhas jaati hai") ──────────────────────────────────────
// 🔴 createTerrain() pushed its vertices up into hills, but the height lived ONLY in the mesh: nothing
// else could ask "how high is the ground here?", and driveVehicle() moved x and z and never touched y.
// So every car in every racing game drove at the y it was born at (ROAD_SURFACE_Y) — straight through
// the first hill. The ONE height registry lives here, where world.ts (which builds the hills) and
// objects.ts (which drives on them) both already import from. createTerrain() registers itself, so a
// game never has to opt in.
//
// 🔴 ROOT CAUSE 2 (admin, same day): createRoad() laid a FLAT strip at ROAD_SURFACE_Y while the terrain
// rose into hills around and over it — grass above the asphalt, and a car on the road read as sunk.
// Roads, tracks and rails are now CORRIDORS declared here: the terrain is cut/filled under each one to a
// smooth road profile (blended at the shoulders), the strip drapes onto that same profile, and movers
// read the road surface from the same registry. Order-free: a road made before the terrain, or moved
// after it, re-drapes on the next syncGround() (called by the terrain, the road's own render, every
// driven vehicle and the shell's groundScene).
export type GroundHeight = (x: number, z: number) => number;
/** A strip the ground is shaped to: a road, a rail track, a path. Its centre line is the object's local Z. */
export interface Corridor {
  obj: THREE.Object3D;
  halfWidth: number;
  /** Straight corridors: half their length along local Z. Path corridors: set from the path. */
  halfLength: number;
  /** Metres over which the cut/fill blends back into the natural terrain. */
  shoulder: number;
  /** Height of the DRIVABLE surface above the profile (asphalt 0.03, rail top 0.53). */
  surfaceOffset: number;
  /** How far the terrain is dug below the profile under the corridor, so no grass pokes through. */
  dig: number;
  /** 'road' wins over 'rail' where they cross (a level crossing): vehicles stay on the asphalt. */
  kind?: 'road' | 'rail' | 'path';
  /** A curved or closed centre line in the object's local x/z (createRoad({ path })). Absent: straight along Z. */
  path?: CorridorPath;
  /** An explicit height profile along s (a hill, a bridge deck, a ramp into a lake). Default: the smoothed land. */
  profile?: (s: number) => number;
  /** Under a bridge the land is not cut up to the deck: it drops this far below it instead (a valley). */
  valley?: number;
  /** Re-lay the corridor's own meshes on the profile. */
  drape?: () => void;
  sig?: string;
}
export interface CorridorPath { pts: Array<{ x: number; z: number }>; cum: number[]; total: number; closed: boolean; box: [number, number, number, number] }
/** Build a corridor path from points (already smooth — createRoad samples a spline every 2 m). */
export function corridorPath(points: Array<{ x: number; z: number }>, closed = false): CorridorPath {
  const pts = points.map((p) => ({ x: p.x, z: p.z }));
  if (closed && pts.length > 2) pts.push({ ...pts[0] });
  const cum = [0];
  let minX = Infinity, minZ = Infinity, maxX = -Infinity, maxZ = -Infinity;
  for (let i = 0; i < pts.length; i++) {
    if (i > 0) cum.push(cum[i - 1] + Math.hypot(pts[i].x - pts[i - 1].x, pts[i].z - pts[i - 1].z));
    minX = Math.min(minX, pts[i].x); maxX = Math.max(maxX, pts[i].x); minZ = Math.min(minZ, pts[i].z); maxZ = Math.max(maxZ, pts[i].z);
  }
  return { pts, cum, total: cum[cum.length - 1], closed, box: [minX, minZ, maxX, maxZ] };
}
/** Point and unit tangent at distance s along a path (local coordinates). */
export function pathPose(p: CorridorPath, s: number): { x: number; z: number; tx: number; tz: number } {
  let t = p.closed ? ((s % p.total) + p.total) % p.total : Math.max(0, Math.min(p.total, s));
  let i = 1;
  while (i < p.cum.length - 1 && p.cum[i] < t) i++;
  const a = p.pts[i - 1], b = p.pts[i];
  const len = Math.max(1e-9, p.cum[i] - p.cum[i - 1]);
  t = (t - p.cum[i - 1]) / len;
  return { x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t, tx: (b.x - a.x) / len, tz: (b.z - a.z) / len };
}
interface TerrainReg { base: GroundHeight; drawn: GroundHeight; step: number; flat: boolean; rebuild: () => void }
let OVERRIDE: GroundHeight | null = null;
let TERRAIN: TerrainReg | null = null;
const CORRIDORS: Corridor[] = [];
let DIRTY = true;
let TERRAIN_SIG = 0;

/** Force a ground (tests, a custom world). null clears EVERYTHING: terrain, corridors and the override. */
/**
 * bodiesOnly: groundScene lifts only BODIES (userData.nbBody — what world.place, a vehicle or a kit system put down — or a single
 * mesh), never a plain container group. The open world sets it (admin 2026-11-26, failedbr #2586–#2597: "main city ko chhod ke baaki sabhi city me
 * cars hawa me ud rahi hai"): there the ground is tens of metres high, and a group at y = 0 holding correctly placed cars was
 * lifted to the ground's height at its own origin — every car in it rose into the air with it.
 */
let BODIES_ONLY = false;
export function setGround(heightAt: GroundHeight | null, options: { bodiesOnly?: boolean } = {}): void {
  OVERRIDE = heightAt;
  BODIES_ONLY = !!heightAt && options.bodiesOnly === true;
  if (!heightAt) { TERRAIN = null; CORRIDORS.length = 0; }
  DIRTY = true;
}
/** Does groundScene lift only bodies (see setGround)? */
export function groundBodiesOnly(): boolean { return BODIES_ONLY; }
/** createTerrain() (or a track stream) registers itself here; a game never calls this. */
export function registerTerrain(t: TerrainReg | null): void { TERRAIN = t; TERRAIN_SIG++; DIRTY = true; syncGround(); }
/** Declare a road / track / path corridor. createRoad() and createRailTrack() do this themselves. */
export function declareCorridor(c: Corridor): Corridor { CORRIDORS.push(c); DIRTY = true; syncGround(); return c; }
export function removeCorridor(c: Corridor): void { const i = CORRIDORS.indexOf(c); if (i >= 0) { CORRIDORS.splice(i, 1); DIRTY = true; syncGround(); } }
/** How many corridors are live — a streamed track must keep this bounded (tests read it). */
export function corridorCount(): number { return CORRIDORS.length; }

/** World centre and heading of an object placed by position + rotation.y (through its parents). */
function frameOf(o: THREE.Object3D): { x: number; y: number; z: number; a: number } {
  let x = 0, y = 0, z = 0, a = 0;
  for (let n: THREE.Object3D | null = o; n; n = n.parent) {
    const r = n.rotation.y, c = Math.cos(r), sn = Math.sin(r);
    const nx = c * x + sn * z, nz = -sn * x + c * z;
    x = nx + n.position.x; z = nz + n.position.z; y += n.position.y; a += r;
  }
  return { x, y, z, a };
}
/** A corridor-local point to world x/z. */
function toWorld(c: Corridor, lx: number, lz: number) {
  const f = frameOf(c.obj), cs = Math.cos(f.a), sn = Math.sin(f.a);
  return { x: f.x + cs * lx + sn * lz, z: f.z - sn * lx + cs * lz };
}
/**
 * Where a world point is relative to a corridor: s along it, lat across it (+ is the corridor's local
 * +X side), and out = how far past an OPEN end it is (0 inside the length).
 */
function localOf(c: Corridor, x: number, z: number): { s: number; lat: number; out: number } {
  const f = frameOf(c.obj);
  const dx = x - f.x, dz = z - f.z, sn = Math.sin(f.a), cs = Math.cos(f.a);
  const lx = dx * cs - dz * sn, lz = dx * sn + dz * cs;
  const p = c.path;
  if (!p) return { s: lz, lat: lx, out: Math.max(0, Math.abs(lz) - c.halfLength) };
  let best = Infinity, bs = 0, blat = 0, bout = 0;
  const n = p.pts.length;
  for (let i = 1; i < n; i++) {
    const a = p.pts[i - 1], b = p.pts[i];
    const ex = b.x - a.x, ez = b.z - a.z;
    const len2 = ex * ex + ez * ez || 1e-9, len = Math.sqrt(len2);
    const raw = ((lx - a.x) * ex + (lz - a.z) * ez) / len2;
    const t = Math.max(0, Math.min(1, raw));
    const fx = a.x + ex * t, fz = a.z + ez * t;
    const d2 = (lx - fx) * (lx - fx) + (lz - fz) * (lz - fz);
    if (d2 < best) {
      best = d2;
      bs = p.cum[i - 1] + t * len;
      // +X of a corridor whose tangent is (tx, tz) is (tz, -tx), as createRoad lays its lanes.
      blat = ((lx - a.x) * ez - (lz - a.z) * ex) / len;
      bout = !p.closed && ((i === 1 && raw < 0) || (i === n - 1 && raw > 1)) ? Math.abs(raw < 0 ? raw : raw - 1) * len : 0;
    }
  }
  return { s: bs, lat: blat, out: bout };
}
const inside = (c: Corridor, x: number, z: number, pad: number): boolean => {
  if (!c.path) return true;
  const f = frameOf(c.obj);
  const dx = x - f.x, dz = z - f.z, sn = Math.sin(f.a), cs = Math.cos(f.a);
  const lx = dx * cs - dz * sn, lz = dx * sn + dz * cs;
  const [a, b, cc, d] = c.path.box;
  return lx >= a - pad && lx <= cc + pad && lz >= b - pad && lz <= d + pad;
};
/** World point at distance s along the corridor's centre line. */
function centreAt(c: Corridor, s: number): { x: number; z: number } {
  if (c.path) { const q = pathPose(c.path, s); return toWorld(c, q.x, q.z); }
  return toWorld(c, 0, Math.max(-c.halfLength, Math.min(c.halfLength, s)));
}
/**
 * The corridor's height profile at distance s: its explicit profile, or the natural terrain averaged over
 * ±12 m of centre line (a road climbs a hill as a gradient, not as every bump); 0 with no terrain. A RAIL
 * that crosses a road is lowered (blended over 10 m) so its rail top is flush with the asphalt: a level
 * crossing, never a ramp a car jumps.
 */
export function corridorProfile(c: Corridor, s: number): number {
  let h: number;
  if (c.profile) h = c.profile(s);
  else if (!TERRAIN || TERRAIN.flat) h = 0;
  else {
    let sum = 0;
    for (let k = -4; k <= 4; k++) { const q = centreAt(c, s + k * 3); sum += TERRAIN.base(q.x, q.z); }
    h = sum / 9;
  }
  if (c.kind === 'rail') {
    const q = centreAt(c, s);
    const x = crossingAt(q.x, q.z, 10);
    if (x) {
      const w = 1 - smoothstep(x.dist / 10);
      h += (x.surface + 0.01 - c.surfaceOffset - h) * w;
    }
  }
  return h;
}
/**
 * At a level crossing the asphalt may slope ACROSS the rail, so a rail vertex is made flush with the road
 * surface at its OWN position, not just the centre line's: returns the lift to add to a vertex of corridor
 * \`c\` at corridor-local (lx, lz) whose height above the profile is \`above\` (0 when no road is near).
 */
export function crossingLift(c: Corridor, lx: number, lz: number, profileH: number): number {
  if (c.kind !== 'rail') return 0;
  const w0 = toWorld(c, lx, lz);
  const x = crossingAt(w0.x, w0.z, 10);
  if (!x) return 0;
  const w = 1 - smoothstep(x.dist / 10);
  return (x.surface + 0.01 - c.surfaceOffset - profileH) * w;
}
/** The nearest ROAD within \`reach\` metres of its edge: its surface height there and the distance. */
function crossingAt(x: number, z: number, reach: number): { surface: number; dist: number } | null {
  let best: { surface: number; dist: number } | null = null;
  for (const r of CORRIDORS) {
    if (r.kind !== 'road' || !inside(r, x, z, r.halfWidth + reach)) continue;
    const l = localOf(r, x, z);
    const dist = Math.hypot(Math.max(0, Math.abs(l.lat) - r.halfWidth), l.out);
    if (dist > reach) continue;
    if (!best || dist < best.dist) best = { surface: corridorProfile(r, l.s) + r.surfaceOffset, dist };
  }
  return best;
}
const coreMargin = () => (TERRAIN && !TERRAIN.flat ? 1.5 * TERRAIN.step + 0.5 : 0);
const smoothstep = (t: number) => { const u = Math.max(0, Math.min(1, t)); return u * u * (3 - 2 * u); };

/** The height the TERRAIN is drawn at: natural hills, cut/filled under every corridor (roads win ties). */
export function shapedHeight(x: number, z: number): number {
  if (!TERRAIN) return 0;
  const b = TERRAIN.base(x, z);
  if (TERRAIN.flat) return b;
  let h = b, bestW = 0, bestRoad = false, bestT = Infinity;
  for (const c of CORRIDORS) {
    if (!inside(c, x, z, c.halfWidth + coreMargin() + c.shoulder)) continue;
    const { s, lat, out } = localOf(c, x, z);
    const ds = Math.max(0, Math.abs(lat) - (c.halfWidth + coreMargin()));
    const dist = Math.hypot(ds, out);
    if (dist >= c.shoulder) continue;
    const w = 1 - smoothstep(dist / c.shoulder);
    const target = corridorProfile(c, s) - (c.valley ?? c.dig);
    // Two corridors both fully over this point (a level crossing): dig to the LOWER one, so grass never
    // covers the rail bed beside the road nor the road itself.
    if (w >= 0.999 && bestW >= 0.999) { if (target < bestT) { bestT = target; h = target; } continue; }
    const road = c.kind === 'road';
    if (w < bestW || (w === bestW && (bestRoad || !road))) continue;
    bestW = w; bestRoad = road; bestT = target;
    h = b + (target - b) * w;
  }
  return h;
}
/** The drivable surface of a corridor under (x, z), or null off every corridor. A road wins over a rail. */
export function corridorSurfaceAt(x: number, z: number): number | null {
  let best: number | null = null, bestRoad = false;
  for (const c of CORRIDORS) {
    if (!inside(c, x, z, c.halfWidth)) continue;
    const { s, lat, out } = localOf(c, x, z);
    if (Math.abs(lat) > c.halfWidth || out > 0) continue;
    const h = corridorProfile(c, s) + c.surfaceOffset;
    const road = c.kind === 'road';
    if (best === null || (road && !bestRoad) || (road === bestRoad && h > best)) { best = h; bestRoad = road; }
  }
  return best;
}
const GROUND_FN: GroundHeight = (x, z) => {
  const road = CORRIDORS.length ? corridorSurfaceAt(x, z) : null;
  if (road !== null) return road;
  return TERRAIN ? TERRAIN.drawn(x, z) : 0;
};
/**
 * The ground every mover follows: the road/rail surface on a corridor, the DRAWN terrain elsewhere.
 * null when the world has neither (a space game, an arena you floored yourself).
 */
export function getGround(): GroundHeight | null {
  if (OVERRIDE) return OVERRIDE;
  return TERRAIN || CORRIDORS.length ? GROUND_FN : null;
}
/** Ground height at (x, z) for anything a game places — 0 when there is no ground. */
export function groundHeightAt(x: number, z: number): number { const g = getGround(); return g ? g(x, z) : 0; }
/**
 * Bring terrain and corridors into agreement after either was created or moved. Cheap when nothing
 * changed (a signature per corridor). Returns true when it re-shaped anything.
 */
export function syncGround(): boolean {
  let changed = DIRTY;
  for (const c of CORRIDORS) {
    const f = frameOf(c.obj);
    const sig = [f.x.toFixed(3), f.y.toFixed(3), f.z.toFixed(3), f.a.toFixed(4), TERRAIN_SIG].join('|');
    if (sig !== c.sig) { c.sig = sig; changed = true; }
  }
  if (!changed) return false;
  DIRTY = false;
  TERRAIN?.rebuild();
  for (const c of CORRIDORS) c.drape?.();
  return true;
}

// WATER IS THE ONLY PLACE A THING MAY GO BELOW THE GROUND, and only where a game SAYS there is water.
const WATER: Array<(x: number, z: number) => boolean> = [];
/** Declare a water region (a lake, a river course): groundScene() lets objects over it sink or float. */
export function addWater(isWater: (x: number, z: number) => boolean): () => void {
  WATER.push(isWater);
  return () => { const i = WATER.indexOf(isWater); if (i >= 0) WATER.splice(i, 1); };
}
export function clearWater(): void { WATER.length = 0; }
export function isWaterAt(x: number, z: number): boolean { return WATER.some((w) => w(x, z)); }

/**
 * 🔒 NOTHING SINKS (admin 2026-11-02, t311u): keep ONE object's origin at or above the ground under it
 * (plus userData.groundOffset, default 0). Opt-outs are explicit: userData.ground = false (a bird, a
 * plane, a projectile, a hand-placed bridge deck), or a declared water region under it.
 */
/**
 * Local Y of the mesh's lowest vertex, relative to this object's origin, ignoring the object's own
 * pitch and roll (those are how it sits on a slope, not part of its shape). Cached until the
 * children or the scale change. An empty object is 0 — its origin is the point that sits on the ground.
 */
export function localLowestY(obj: THREE.Object3D): number {
  const ud = obj.userData as { nbLowest?: number; nbLowestN?: number; nbLowestS?: number };
  const n = obj.children.length;
  const s = obj.scale.x;
  if (typeof ud.nbLowest === 'number' && ud.nbLowestN === n && ud.nbLowestS === s) return ud.nbLowest;
  obj.updateWorldMatrix(true, true);
  const inv = obj.matrixWorld.clone().invert();
  const box = new THREE.Box3();
  const corner = new THREE.Vector3();
  let any = false;
  obj.traverse((node) => {
    const mesh = node as THREE.Mesh;
    if (!mesh.isMesh || !mesh.geometry) return;
    const geo = mesh.geometry;
    if (!geo.boundingBox) geo.computeBoundingBox();
    const bb = geo.boundingBox;
    if (!bb) return;
    mesh.updateWorldMatrix(true, false);
    const local = inv.clone().multiply(mesh.matrixWorld);
    for (const x of [bb.min.x, bb.max.x]) for (const y of [bb.min.y, bb.max.y]) for (const z of [bb.min.z, bb.max.z]) {
      corner.set(x, y, z).applyMatrix4(local);
      if (!any) { box.min.copy(corner); box.max.copy(corner); any = true; }
      else box.expandByPoint(corner);
    }
  });
  const y = any ? box.min.y : 0;
  ud.nbLowest = y; ud.nbLowestN = n; ud.nbLowestS = s;
  return y;
}

/** Put this object on the ground: its lowest point, not its origin, meets the surface. */
export function standOnGround<T extends THREE.Object3D>(obj: T, lift = 0): T {
  obj.userData.nbBody = true;
  const ground = getGround();
  obj.updateWorldMatrix(true, false);
  const world = obj.getWorldPosition(new THREE.Vector3());
  const surface = ground ? ground(world.x, world.z) : 0;
  const target = restOriginY(surface, localLowestY(obj), lift + (Number(obj.userData.groundOffset) || 0));
  if (obj.parent) {
    world.y = target;
    obj.parent.updateWorldMatrix(true, false);
    obj.parent.worldToLocal(world);
    obj.position.copy(world);
  } else obj.position.y = target;
  return obj;
}

export function groundObject(obj: THREE.Object3D, ground: GroundHeight | null = getGround()): boolean {
  if (!ground || obj.userData.ground === false || obj.userData.heightAt) return false;
  const values = Object.values(obj.userData);
  if (values.includes('ground')) return false;
  obj.updateWorldMatrix(true, false);
  const world = obj.getWorldPosition(new THREE.Vector3());
  if (WATER.length && isWaterAt(world.x, world.z)) return false;
  const lift = Number(obj.userData.groundOffset) || 0;
  const lowest = obj.userData.nbBody === true ? localLowestY(obj) : 0;
  const floor = restOriginY(ground(world.x, world.z), lowest, lift);
  if (world.y >= floor - 1e-4) return false;
  world.y = floor;
  const parent = obj.parent;
  if (parent) { parent.updateWorldMatrix(true, false); parent.worldToLocal(world); obj.position.copy(world); }
  else obj.position.y = floor;
  return true;
}

/**
 * Ground every top-level dynamic thing in a scene — vehicles, the player, NPCs, animals, props, trains —
 * after each fixed step. The game shell calls this itself, so a game cannot forget it. Lights, cameras,
 * particle systems, instanced batches (already placed per instance) and the terrain itself are skipped.
 * Returns how many objects were lifted out of the ground this step.
 */
export function groundScene(root: THREE.Object3D, ground: GroundHeight | null = getGround()): number {
  syncGround();
  if (!ground) return 0;
  let lifted = 0;
  const consider = (obj: THREE.Object3D) => {
    const o = obj as THREE.Object3D & { isLight?: boolean; isCamera?: boolean; isPoints?: boolean; isInstancedMesh?: boolean; isSprite?: boolean; isLine?: boolean };
    if (o.isLight || o.isCamera || o.isPoints || o.isInstancedMesh || o.isSprite || o.isLine) return;
    if (groundObject(o, ground)) lifted++;
  };
  // On a ground set with bodiesOnly (the open world), a top-level object is lifted only when it is a body: marked (nbBody), or one
  // piece of geometry (a crate a game added, theShellNeverLiftsTheWorldItself). A bare group is a container whose children are
  // already placed — lifting it to the ground at its own origin lifts every one of them into the air (failedbr #2586–#2597).
  for (const obj of root.children) if (!BODIES_ONLY || obj.userData.nbBody === true || (obj as THREE.Mesh).isMesh === true) consider(obj);
  // A vehicle nested in a city is still a body. Its lowest point is clamped every frame; the city
  // group itself is not, so a street grid is never lifted by one deep foundation.
  root.traverse((obj) => { if (obj.userData.nbBody === true && obj.parent !== root) consider(obj); });
  return lifted;
}

export type SurfaceKind =
  | 'brick' | 'plaster' | 'wood' | 'bark' | 'stone' | 'asphalt'
  | 'soil' | 'grass' | 'metal' | 'fabric' | 'tile' | 'sand';

export interface SurfaceMaps {
  map: THREE.Texture;
  normalMap: THREE.Texture;
  roughnessMap: THREE.Texture;
  aoMap: THREE.Texture;
}

/** Deterministic value noise — the same seed rebuilds the same wall, so a scene is reproducible. */
function makeRng(seed: number): () => number {
  let t = (seed >>> 0) || 1;
  return () => {
    t += 0x6d2b79f5;
    let x = Math.imul(t ^ (t >>> 15), 1 | t);
    x ^= x + Math.imul(x ^ (x >>> 7), 61 | x);
    return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Value noise that TILES. 🔴 The lattice used to be (cells + 1)² independent values, so the last row and
 * column were unrelated to the first — every texture built on it had a hard seam at its edge, and since
 * every surface is drawn REPEATED (grass ×100 across a field, plaster ×2 across a wall), that seam
 * became a visible grid of squares over the whole scene (seen in a real render, 2026-10-05). The lattice
 * now wraps (the cell after the last is the first), so the right edge continues into the left exactly.
 */
function smoothNoise(size: number, cells: number, rng: () => number): Float32Array {
  const grid = new Float32Array(cells * cells);
  for (let i = 0; i < grid.length; i++) grid[i] = rng();
  const out = new Float32Array(size * size);
  const step = size / cells;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const gx = x / step, gy = y / step;
      const x0 = Math.floor(gx), y0 = Math.floor(gy);
      const fx = gx - x0, fy = gy - y0;
      // Smoothstep, so cell boundaries do not show as a visible grid.
      const sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy);
      const xa = x0 % cells, xb = (x0 + 1) % cells, ya = y0 % cells, yb = (y0 + 1) % cells;
      const a = grid[ya * cells + xa];
      const b = grid[ya * cells + xb];
      const c = grid[yb * cells + xa];
      const d = grid[yb * cells + xb];
      out[y * size + x] = (a * (1 - sx) + b * sx) * (1 - sy) + (c * (1 - sx) + d * sx) * sy;
    }
  }
  return out;
}

/** Several octaves of noise — one octave is a blur, several is a material. */
function fbm(size: number, seed: number, octaves = 4): Float32Array {
  const out = new Float32Array(size * size);
  let amp = 1, total = 0, cells = 4;
  for (let o = 0; o < octaves; o++) {
    const layer = smoothNoise(size, cells, makeRng(seed + o * 7919));
    for (let i = 0; i < out.length; i++) out[i] += layer[i] * amp;
    total += amp;
    amp *= 0.5;
    cells *= 2;
  }
  for (let i = 0; i < out.length; i++) out[i] /= total;
  return out;
}

function canvasOf(size: number): { canvas: HTMLCanvasElement; ctx: CanvasRenderingContext2D } {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('2D canvas unavailable');
  return { canvas, ctx };
}

/**
 * A height field per surface kind. Everything else — colour, normal, roughness, AO — is derived from
 * this ONE field, which is why the maps agree with each other: a mortar groove is dark in the colour
 * map, dented in the normal map, rougher, and occluded, all from the same number.
 */
function heightField(kind: SurfaceKind, size: number, seed: number): Float32Array {
  const h = fbm(size, seed, kind === 'plaster' || kind === 'fabric' ? 5 : 4);
  const out = new Float32Array(size * size);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const i = y * size + x;
      let v = h[i];
      if (kind === 'brick' || kind === 'tile') {
        // Courses of bricks with staggered joints; the groove is what the eye actually reads.
        const rowH = size / 8;
        const row = Math.floor(y / rowH);
        const offset = kind === 'brick' && row % 2 === 1 ? size / 16 : 0;
        const colW = size / 8;
        const inRow = ((x + offset) % colW) / colW;
        const inCol = (y % rowH) / rowH;
        const joint = Math.min(inRow, 1 - inRow, inCol, 1 - inCol);
        v = v * 0.35 + (joint < 0.06 ? 0 : 0.85);
      } else if (kind === 'wood' || kind === 'bark') {
        // Grain: rings along one axis, warped by noise so it is not a barcode.
        const warp = h[i] * (kind === 'bark' ? 26 : 9);
        const rings = Math.sin((x / size) * Math.PI * (kind === 'bark' ? 30 : 14) + warp);
        v = 0.5 + rings * (kind === 'bark' ? 0.42 : 0.22);
      } else if (kind === 'asphalt' || kind === 'stone' || kind === 'soil') {
        v = Math.pow(v, kind === 'asphalt' ? 1.6 : 1.2);
      } else if (kind === 'grass') {
        v = v * 0.6 + (h[(y * size + ((x * 7) % size))] * 0.4);
      } else if (kind === 'metal') {
        // Brushed: stretched along one axis so highlights streak the way metal does.
        v = h[y * size + ((x / 6) | 0)] * 0.8 + v * 0.2;
      } else if (kind === 'fabric') {
        const weave = (Math.sin((x / size) * Math.PI * 90) + Math.sin((y / size) * Math.PI * 90)) * 0.25;
        v = 0.5 + weave * 0.5 * (0.6 + v * 0.4);
      }
      out[i] = Math.max(0, Math.min(1, v));
    }
  }
  return out;
}

/** Per-kind look: the two base colours the height field mixes between, and the roughness window. */
const SURFACE_LOOK: Record<SurfaceKind, { low: [number, number, number]; high: [number, number, number]; rough: [number, number]; metal: number; bump: number }> = {
  brick:   { low: [96, 84, 78],   high: [166, 84, 62],  rough: [0.72, 0.95], metal: 0,   bump: 1.4 },
  plaster: { low: [196, 190, 178], high: [232, 228, 216], rough: [0.82, 0.96], metal: 0,  bump: 0.5 },
  wood:    { low: [92, 60, 32],   high: [162, 112, 62], rough: [0.5, 0.78],  metal: 0,   bump: 0.7 },
  bark:    { low: [48, 36, 24],   high: [104, 82, 56],  rough: [0.85, 1.0],  metal: 0,   bump: 1.8 },
  stone:   { low: [92, 92, 88],   high: [156, 154, 146], rough: [0.7, 0.94], metal: 0,   bump: 1.2 },
  asphalt: { low: [38, 38, 40],   high: [78, 78, 82],   rough: [0.78, 0.98], metal: 0,   bump: 0.9 },
  soil:    { low: [58, 42, 28],   high: [122, 94, 62],  rough: [0.88, 1.0],  metal: 0,   bump: 1.1 },
  grass:   { low: [42, 72, 32],   high: [104, 148, 62], rough: [0.85, 1.0],  metal: 0,   bump: 0.8 },
  metal:   { low: [104, 108, 114], high: [188, 194, 202], rough: [0.18, 0.45], metal: 1, bump: 0.35 },
  fabric:  { low: [72, 68, 92],   high: [132, 126, 158], rough: [0.9, 1.0],   metal: 0,  bump: 0.5 },
  tile:    { low: [188, 192, 196], high: [236, 240, 244], rough: [0.12, 0.4], metal: 0,  bump: 0.8 },
  sand:    { low: [166, 136, 90], high: [226, 200, 152], rough: [0.86, 1.0],  metal: 0,  bump: 0.6 },
};

function textureFromRGB(size: number, write: (i: number, px: Uint8ClampedArray, o: number) => void, srgb: boolean): THREE.Texture {
  const { canvas, ctx } = canvasOf(size);
  const img = ctx.createImageData(size, size);
  for (let i = 0; i < size * size; i++) write(i, img.data, i * 4);
  ctx.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  // 🔒 THE COLOUR-SPACE RULE. Only the COLOUR map is sRGB. Normal/roughness/AO are raw numbers, and
  // gamma-decoding them pushes normals the wrong way and turns rough surfaces glossy.
  tex.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.anisotropy = 4;
  return tex;
}

/**
 * Build the full PBR map set for a surface. Cached by kind+seed+size: a scene with forty brick walls
 * must generate the brick maps ONCE, or texture memory and startup time both multiply by forty.
 */
const surfaceCache = new Map<string, SurfaceMaps>();

export function surfaceMaps(kind: SurfaceKind, opts: { seed?: number; size?: number } = {}): SurfaceMaps {
  const size = opts.size ?? 256;
  const seed = opts.seed ?? 1337;
  const cacheKey = kind + ':' + seed + ':' + size;
  const hit = surfaceCache.get(cacheKey);
  if (hit) return hit;

  const look = SURFACE_LOOK[kind] ?? SURFACE_LOOK.stone;
  const h = heightField(kind, size, seed);

  const map = textureFromRGB(size, (i, px, o) => {
    const t = h[i];
    px[o] = look.low[0] + (look.high[0] - look.low[0]) * t;
    px[o + 1] = look.low[1] + (look.high[1] - look.low[1]) * t;
    px[o + 2] = look.low[2] + (look.high[2] - look.low[2]) * t;
    px[o + 3] = 255;
  }, true);

  // Normals by central difference on the height field — the standard, and cheap.
  const normalMap = textureFromRGB(size, (i, px, o) => {
    const x = i % size, y = (i / size) | 0;
    const at = (xx: number, yy: number) => h[((yy + size) % size) * size + ((xx + size) % size)];
    const dx = (at(x + 1, y) - at(x - 1, y)) * look.bump;
    const dy = (at(x, y + 1) - at(x, y - 1)) * look.bump;
    let nx = -dx, ny = -dy, nz = 1;
    const len = Math.sqrt(nx * nx + ny * ny + nz * nz) || 1;
    nx /= len; ny /= len; nz /= len;
    px[o] = (nx * 0.5 + 0.5) * 255;
    px[o + 1] = (ny * 0.5 + 0.5) * 255;
    px[o + 2] = (nz * 0.5 + 0.5) * 255;
    px[o + 3] = 255;
  }, false);

  const roughnessMap = textureFromRGB(size, (i, px, o) => {
    const r = look.rough[0] + (look.rough[1] - look.rough[0]) * (1 - h[i]);
    const v = r * 255;
    px[o] = v; px[o + 1] = v; px[o + 2] = v; px[o + 3] = 255;
  }, false);

  // Cheap AO: low points in the height field sit in their own shadow. Not a ray trace, but it is what
  // stops a mortar groove reading as a painted line.
  const aoMap = textureFromRGB(size, (i, px, o) => {
    const v = (0.55 + 0.45 * h[i]) * 255;
    px[o] = v; px[o + 1] = v; px[o + 2] = v; px[o + 3] = 255;
  }, false);

  const maps: SurfaceMaps = { map, normalMap, roughnessMap, aoMap };
  surfaceCache.set(cacheKey, maps);
  return maps;
}

/**
 * A ready PBR material for a surface. \`repeat\` is in tiles across the face — a wall wants more
 * repeats than a pebble, and one setting for everything is what makes textures look pasted on.
 *
 * ⚠️ aoMap needs a SECOND uv set. Geometry that has none gets no AO rather than a broken lookup, so
 * call \`enableAO(geometry)\` on anything you want occlusion on.
 */
export function surfaceMaterial(
  kind: SurfaceKind | 'glass',
  opts: { color?: number; repeat?: number; seed?: number; size?: number } = {},
): THREE.MeshStandardMaterial {
  // 🔴 ONE WORD, TWO VOCABULARIES (autopsy 61279465). MaterialKind has 'glass' and SurfaceKind did not, so a
  // train's windows asked for as glass failed the typecheck twice and cost two repair turns.
  // Glass has no grain to texture, so it is answered here, plainly — the word works in both places.
  if (kind === 'glass') {
    return new THREE.MeshStandardMaterial({ color: opts.color ?? 0x9ec9e8, roughness: 0.06, metalness: 0, transparent: true, opacity: 0.38, envMapIntensity: 1.2 });
  }
  const repeat = opts.repeat ?? 4;
  const maps = repeatedMaps(kind, repeat, opts);
  const look = SURFACE_LOOK[kind] ?? SURFACE_LOOK.stone;
  return new THREE.MeshStandardMaterial({
    map: maps.map,
    normalMap: maps.normalMap,
    roughnessMap: maps.roughnessMap,
    aoMap: maps.aoMap,
    aoMapIntensity: 0.85,
    metalness: look.metal,
    roughness: 1,
    ...(opts.color !== undefined ? { color: opts.color } : {}),
  });
}

/**
 * The maps at ONE repeat. 🔴 \`repeat\` used to be set on the CACHED textures themselves, so every
 * material of a kind shared one repeat — whichever was asked for LAST. A road (asphalt ×40) followed by
 * anything else asphalt (×4) silently rescaled the road's grain tenfold. A clone shares the image (no
 * new pixels are generated or uploaded twice) and owns its own repeat.
 */
const repeatCache = new Map<string, SurfaceMaps>();
function repeatedMaps(kind: SurfaceKind, repeat: number, opts: { seed?: number; size?: number }): SurfaceMaps {
  const key = kind + ':' + (opts.seed ?? '') + ':' + (opts.size ?? '') + ':' + repeat;
  let maps = repeatCache.get(key);
  if (!maps) {
    const base = surfaceMaps(kind, { seed: opts.seed, size: opts.size });
    const at = (t: THREE.Texture) => { const c = t.clone(); c.repeat.set(repeat, repeat); c.needsUpdate = true; return c; };
    maps = { map: at(base.map), normalMap: at(base.normalMap), roughnessMap: at(base.roughnessMap), aoMap: at(base.aoMap) };
    repeatCache.set(key, maps);
  }
  return maps;
}

/** Copy uv → uv2 so aoMap works. three.js reads AO from the second uv set and silently ignores it otherwise. */
export function enableAO(geometry: THREE.BufferGeometry): THREE.BufferGeometry {
  const uv = geometry.getAttribute('uv');
  if (uv && !geometry.getAttribute('uv2')) geometry.setAttribute('uv2', uv.clone());
  return geometry;
}

/**
 * THE ONE MERGE for every 3D module (world, objects, humanoid) — without pulling in BufferGeometryUtils,
 * which keeps the generated app's import surface small. A Mesh in the list is merged AT ITS POSE (its
 * position/rotation/scale are applied to its vertices), so small details that share a material become
 * one mesh: one draw call instead of one each, which is what keeps a scene of ten cars smooth on a phone.
 *
 * 🔴 UVs TRAVEL WITH THE MESH. An earlier copy of this copied only positions and normals, so every merged
 * shape came out with NO uv set: a brick or plaster surfaceMaterial then had nothing to map its texture
 * with and rendered as one flat colour, and enableAO() (which copies uv) silently did nothing. A part
 * without uvs gets zeros rather than shifting the rest.
 */
export function mergeGeometries(list: Array<THREE.BufferGeometry | THREE.Mesh>): THREE.BufferGeometry {
  const positions: number[] = [];
  const normals: number[] = [];
  const uvs: number[] = [];
  for (const item of list) {
    let g: THREE.BufferGeometry;
    if ((item as THREE.Mesh).isMesh) {
      const m = item as THREE.Mesh;
      m.updateMatrix();
      g = m.geometry.clone().applyMatrix4(m.matrix);
    } else {
      g = item as THREE.BufferGeometry;
    }
    const flat = g.index ? g.toNonIndexed() : g;
    const p = flat.attributes.position.array as ArrayLike<number>;
    const n = flat.attributes.normal.array as ArrayLike<number>;
    const uv = flat.attributes.uv?.array as ArrayLike<number> | undefined;
    for (let i = 0; i < p.length; i++) positions.push(p[i]);
    for (let i = 0; i < n.length; i++) normals.push(n[i]);
    const vertices = p.length / 3;
    for (let i = 0; i < vertices * 2; i++) uvs.push(uv ? uv[i] : 0);
  }
  const merged = new THREE.BufferGeometry();
  merged.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  merged.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  merged.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  return merged;
}
`;

// ─────────────────────────────────────────────────────────────────────────────────────────────────
// ENVIRONMENT — why "realistic metal" came out looking like grey plastic (admin 2026-08-26).
//
// A PBR material is mostly a description of what it REFLECTS. With `metalness: 1` and no environment,
// a metal surface has nothing to reflect and renders near-black or dead grey; glass has nothing to
// refract; every glossy thing looks like painted plastic. The materials in this file were already
// physically correct — they were being asked to reflect an empty room.
//
// This builds a real image-based light from a procedural sky (no HDRI download, no CDN, nothing to
// 404 in a published app) and hands it to the scene. It is the single change that improves EVERY
// material in EVERY scene at once, which is why it is worth its ~100 lines.
//
// 🔒 PMREM IS EXPENSIVE AND MUST BE DISPOSED. Generating it every frame — or per material — is the
// classic leak that turns a smooth scene into a stutter after two minutes. It is generated ONCE per
// preset and cached, and `disposeEnvironment()` exists so a scene teardown can actually free it.
// ─────────────────────────────────────────────────────────────────────────────────────────────────
const ENVIRONMENT = `import * as THREE from 'three';

export type SkyPreset = 'day' | 'sunset' | 'night' | 'overcast' | 'horror' | 'desert' | 'forest' | 'underwater' | 'neon';

interface SkyLook { top: number; horizon: number; ground: number; sun: number; sunSize: number; sunStrength: number }

/** Sky colours per preset, matched to the lighting presets so the reflections agree with the lights. */
const SKY: Record<SkyPreset, SkyLook> = {
  day:        { top: 0x2f6ecb, horizon: 0xbfd9f2, ground: 0x6b5a3e, sun: 0xfff6e0, sunSize: 0.035, sunStrength: 9 },
  sunset:     { top: 0x2a2b6b, horizon: 0xff9a56, ground: 0x3a2418, sun: 0xff7b3d, sunSize: 0.06,  sunStrength: 7 },
  night:      { top: 0x030614, horizon: 0x16233d, ground: 0x05070d, sun: 0xaac4ff, sunSize: 0.02,  sunStrength: 1.2 },
  overcast:   { top: 0x9aa7b4, horizon: 0xd4dce4, ground: 0x6e6a62, sun: 0xdfe6ee, sunSize: 0.25,  sunStrength: 1.6 },
  horror:     { top: 0x020306, horizon: 0x0b1018, ground: 0x000000, sun: 0x8fa8c8, sunSize: 0.02,  sunStrength: 0.6 },
  desert:     { top: 0x4a86c8, horizon: 0xf2d6a2, ground: 0xa87d4a, sun: 0xfff1cf, sunSize: 0.03,  sunStrength: 11 },
  forest:     { top: 0x3d6b8a, horizon: 0x9dc48a, ground: 0x2f3d22, sun: 0xe8f5c8, sunSize: 0.05,  sunStrength: 5 },
  underwater: { top: 0x04202e, horizon: 0x1e6f92, ground: 0x02141d, sun: 0x7fd4f0, sunSize: 0.12,  sunStrength: 2.5 },
  neon:       { top: 0x0a0416, horizon: 0x3a1a6b, ground: 0x0a0416, sun: 0xff3fb4, sunSize: 0.08,  sunStrength: 3 },
};

/**
 * A sky dome drawn in a shader — a vertical gradient plus a sun disc. Rendered from the INSIDE
 * (BackSide) and unlit, so it is the light source rather than something the lights have to reach.
 */
function skyScene(look: SkyLook, sunDirection: THREE.Vector3): THREE.Scene {
  const scene = new THREE.Scene();
  const geometry = new THREE.SphereGeometry(100, 32, 16);
  const material = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: {
      uTop: { value: new THREE.Color(look.top) },
      uHorizon: { value: new THREE.Color(look.horizon) },
      uGround: { value: new THREE.Color(look.ground) },
      uSun: { value: new THREE.Color(look.sun) },
      uSunDir: { value: sunDirection.clone().normalize() },
      uSunSize: { value: look.sunSize },
      uSunStrength: { value: look.sunStrength },
    },
    vertexShader: [
      'varying vec3 vDir;',
      'void main() {',
      '  vDir = normalize(position);',
      '  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);',
      '}',
    ].join('\\n'),
    fragmentShader: [
      'uniform vec3 uTop; uniform vec3 uHorizon; uniform vec3 uGround; uniform vec3 uSun;',
      'uniform vec3 uSunDir; uniform float uSunSize; uniform float uSunStrength;',
      'varying vec3 vDir;',
      'void main() {',
      '  vec3 d = normalize(vDir);',
      '  float h = d.y;',
      // Above the horizon: horizon → top. Below: horizon → ground. A hard split reads as a seam,
      // so both sides ease with a power curve.
      '  vec3 sky = h > 0.0 ? mix(uHorizon, uTop, pow(clamp(h, 0.0, 1.0), 0.55))',
      '                     : mix(uHorizon, uGround, pow(clamp(-h, 0.0, 1.0), 0.4));',
      '  float sun = pow(max(dot(d, normalize(uSunDir)), 0.0), 1.0 / max(uSunSize, 0.001));',
      '  gl_FragColor = vec4(sky + uSun * sun * uSunStrength, 1.0);',
      '}',
    ].join('\\n'),
  });
  scene.add(new THREE.Mesh(geometry, material));
  return scene;
}

const envCache = new Map<string, THREE.Texture>();

export interface EnvironmentOptions {
  /** Also paint the sky as the scene background, not just as reflections. Default true. */
  asBackground?: boolean;
  /** Where the sun is, so reflections agree with the key light. Pass the same vector you lit with. */
  sunDirection?: THREE.Vector3;
}

/**
 * Give the scene a real image-based light. Returns the environment texture (already assigned).
 *
 * Call this ONCE per scene, AFTER the renderer exists. Every MeshStandardMaterial/MeshPhysicalMaterial
 * in the scene picks it up automatically — no per-material wiring, which is exactly why this is the
 * cheapest large visual win available.
 */
export function applyEnvironment(
  scene: THREE.Scene,
  renderer: THREE.WebGLRenderer,
  preset: SkyPreset = 'day',
  options: EnvironmentOptions = {},
): THREE.Texture {
  const look = SKY[preset] ?? SKY.day;
  const sunDirection = options.sunDirection ?? new THREE.Vector3(0.5, 0.75, 0.35);
  const cacheKey = preset + ':' + sunDirection.toArray().map((n) => n.toFixed(2)).join(',');

  let texture = envCache.get(cacheKey);
  if (!texture) {
    const pmrem = new THREE.PMREMGenerator(renderer);
    pmrem.compileEquirectangularShader();
    const sky = skyScene(look, sunDirection);
    texture = pmrem.fromScene(sky, 0.04).texture;
    // The temporary sky scene has done its job; its geometry and shader are not needed again.
    sky.traverse((o) => {
      const mesh = o as THREE.Mesh;
      if (mesh.geometry) mesh.geometry.dispose();
      const m = mesh.material as THREE.Material | undefined;
      if (m && typeof m.dispose === 'function') m.dispose();
    });
    pmrem.dispose();
    envCache.set(cacheKey, texture);
  }

  scene.environment = texture;
  if (options.asBackground !== false) scene.background = texture;
  return texture;
}

/** Free every cached environment. Call on teardown — PMREM textures are large and do not GC themselves. */
export function disposeEnvironment(): void {
  for (const t of envCache.values()) t.dispose();
  envCache.clear();
}

/**
 * How strongly the environment lights the scene. 1 is physically neutral; below 1 for a scene that
 * should feel enclosed (an interior, a horror level), above 1 only for a deliberately airy look.
 */
export function setEnvironmentIntensity(scene: THREE.Scene, intensity: number): void {
  scene.environmentIntensity = Math.max(0, intensity);
}
`;

// ─────────────────────────────────────────────────────────────────────────────────────────────────
// HUMANOID — the capsule problem (admin 2026-08-26: the character in a "realistic" game was a shape).
//
// 🔒 THE HONEST BOUNDARY, STATED IN CODE SO NOBODY OVERSELLS IT. There is no way to turn a text
// prompt into a photorealistic rigged human here — that needs scanned assets, and inventing one would
// be exactly the fake feature this codebase forbids. What IS achievable, and is a large visible jump
// from a capsule, is a correctly PROPORTIONED, correctly JOINTED figure that moves like a body:
// segmented limbs on a real hierarchy, driven by procedural locomotion. Stylised, not photoreal —
// and it reads as a character rather than a shape.
//
// PROPORTION IS THE WHOLE TRICK. Bodies are read by ratio, not detail: head ≈ 1/7.5 of height, arm
// span ≈ height, elbow at the waist, knee at mid-thigh-to-floor. Get them wrong with a beautiful mesh
// and it reads as a toy. Proportion is necessary but NOT sufficient: built from plain boxes, even the
// right ratios read as stacked blocks (Phase 2, 2026-10-05 — the admin's "FAIL" bar). So the parts are
// rounded and tapered too; see createHumanoid.
// ─────────────────────────────────────────────────────────────────────────────────────────────────
const MARKERS = `import * as THREE from 'three';

/**
 * WHAT THE MINIMAP SHOWS (admin 2026-11-19 game-gap audit: "3D minimap nahi"). Put a marker on anything the player
 * should find — an enemy, the goal, a pickup, a friend — and the kit's Hud minimap draws it around the player, turning
 * with the camera; a goal beyond its reach stays pinned to the edge, pointing the way.
 *
 *   const off = addMapMarker(enemy.mesh, 'enemy');   …   off();   // when it is gone
 */
export type MarkerKind = 'enemy' | 'goal' | 'pickup' | 'friend';
export interface MapMarker { object: THREE.Object3D; kind: MarkerKind }

const markers = new Set<MapMarker>();

export function addMapMarker(object: THREE.Object3D, kind: MarkerKind = 'goal'): () => void {
  const m: MapMarker = { object, kind };
  markers.add(m);
  return () => { markers.delete(m); };
}

/** Every live marker's world position (x, z) — hidden or removed objects are left out. */
export function mapMarkers(): Array<{ x: number; z: number; kind: MarkerKind }> {
  const out: Array<{ x: number; z: number; kind: MarkerKind }> = [];
  const p = new THREE.Vector3();
  for (const m of markers) {
    if (!m.object.parent || !m.object.visible) continue;
    m.object.getWorldPosition(p);
    out.push({ x: p.x, z: p.z, kind: m.kind });
  }
  return out;
}

export function clearMapMarkers(): void { markers.clear(); }
`;

const RACE = `import * as THREE from 'three';
import { events } from '../core/events';
import { setStatus } from '../core/state';
import { createCar, type TrackStream } from './objects';

/** The last finished race's results — the kit's game-over screen lists them. */
export let lastRaceResults: RaceResult[] | null = null;

/**
 * A RACE ON THE STREAMED ROAD (admin 2026-11-19 game-gap audit: racing had no countdown, no rivals, no position, no lap
 * timer and no finish). Rivals drive the same road (TrackStream.poseAt) in their own lanes; a 3-2-1 countdown holds
 * everyone at the line; the player's place and time are announced; and an optional finish line ends the race with
 * results. The library road stays endless unless finishDistance is given (owner 2026-11-18: the road never ends).
 *
 *   const race = createRace(scene, { stream, opponents: 3, finishDistance: 3000 });
 *   // every update: if (race.canDrive()) drive = driveVehicle(car, drive, ctx.input.axis(), dt);
 *   //               const s = stream.update(car); race.update(dt, s.distance);
 * Events (the kit Hud shows them): RACE_COUNTDOWN { n }, RACE_STARTED, RACE_STATUS { position, total, time,
 * distance, finish } 5 times a second, RACE_FINISHED { position, time, results }.
 * Rivals are ghosts: they do not collide with the player (said, not hidden).
 */
export interface RaceOptions {
  /** What the rivals drive along: the streamed road, or the user's own track model (play/raceCustom.ts) — only poseAt is read. */
  stream: Pick<TrackStream, 'poseAt'> & { reset?: () => void };
  /** Rival cars, 0 to 7. Default 3. */
  opponents?: number;
  /** Where the race ends, in metres from the start line; null (default) is an endless race with a live position. */
  finishDistance?: number | null;
  /** Seconds of countdown before GO; 0 starts at once. Default 3. */
  countdown?: number;
  /** How fast the rivals are, 0.6 (easy) to 1 (hard). Default 0.82. */
  skill?: number;
  /** The rivals' top speed in m/s. Default 24. */
  maxSpeed?: number;
  names?: string[];
  colors?: number[];
}

export interface Rival { name: string; car: THREE.Group; distance: number; speed: number; lane: number; pace: number; finishTime: number | null }
export interface RaceResult { name: string; time: number | null; player: boolean }
export interface RaceStatus {
  phase: 'countdown' | 'racing' | 'finished';
  /** Seconds of countdown left. */
  countdown: number;
  /** The player's place, 1 = leading. */
  position: number;
  total: number;
  /** Seconds since GO. */
  time: number;
  playerDistance: number;
  finishDistance: number | null;
  results: RaceResult[] | null;
}
export interface Race {
  readonly rivals: readonly Rival[];
  /** False during the countdown and after the finish — do not drive the player's car then. */
  canDrive: () => boolean;
  update: (dt: number, playerDistance: number) => RaceStatus;
  status: () => RaceStatus;
  dispose: () => void;
}

const NAMES = ['Arjun', 'Meera', 'Kabir', 'Zoya', 'Vikram', 'Anaya', 'Rohan'];
const COLORS = [0x2563eb, 0xf59e0b, 0x16a34a, 0x9333ea, 0xdb2777, 0x0891b2, 0x65a30d];

export function createRace(scene: THREE.Object3D, options: RaceOptions): Race {
  const stream = options.stream;
  const count = Math.max(0, Math.min(7, Math.floor(options.opponents ?? 3)));
  const finish = options.finishDistance != null && options.finishDistance > 0 ? options.finishDistance : null;
  const skill = Math.max(0.6, Math.min(1, options.skill ?? 0.82));
  const top = Math.max(5, options.maxSpeed ?? 24);
  let left = Math.max(0, options.countdown ?? 3);
  let phase: RaceStatus['phase'] = left > 0 ? 'countdown' : 'racing';
  let time = 0, playerDistance = 0, lastShown = Math.ceil(left), statusClock = 0, lastPosition = 0;
  let results: RaceResult[] | null = null;
  const rivals: Rival[] = [];
  for (let i = 0; i < count; i++) {
    const car = createCar({ color: (options.colors ?? COLORS)[i % (options.colors ?? COLORS).length], detail: 'lite' });
    car.name = 'rival';
    // A grid behind the line: two lanes, a car length apart. The player starts at the line itself.
    rivals.push({ name: (options.names ?? NAMES)[i % (options.names ?? NAMES).length], car, distance: -6 - Math.floor(i / 2) * 7, speed: 0,
      lane: i % 2 === 0 ? -2.4 : 2.4, pace: 0.94 + ((i * 37) % 11) / 100, finishTime: null });
    scene.add(car);
  }
  const place = (r: Rival): void => {
    const pose = stream.poseAt(Math.max(0, r.distance));
    r.car.visible = pose !== null;
    if (!pose) return;
    // The driver's LEFT of a +Z car is +X, turned by the heading.
    r.car.position.set(pose.x + Math.cos(pose.heading) * r.lane, pose.y, pose.z - Math.sin(pose.heading) * r.lane);
    r.car.rotation.y = pose.heading;
  };
  for (const r of rivals) place(r);
  const startCountdown = (): void => {
    left = Math.max(0, options.countdown ?? 3); phase = left > 0 ? 'countdown' : 'racing'; lastShown = Math.ceil(left);
    if (phase === 'countdown') events.emit('RACE_COUNTDOWN', { n: lastShown }); else events.emit('RACE_STARTED', {});
  };
  startCountdown();
  // Play again after a finish runs the SAME race again from the grid (the game puts its own car back at
  // stream.startPose on GAME_STARTED).
  const offRestart = events.on('GAME_STARTED', () => {
    if (phase !== 'finished') return;
    // The course itself starts again too (a streamed road lays its first piece again at distance 0), BEFORE the rivals
    // are put on it — without this a race with a finish line ended at GO on Play again.
    stream.reset?.();
    time = 0; playerDistance = 0; results = null; lastRaceResults = null; lastPosition = 0;
    rivals.forEach((r, i) => { r.distance = -6 - Math.floor(i / 2) * 7; r.speed = 0; r.finishTime = null; place(r); });
    startCountdown();
  });

  const position = (): number => {
    let ahead = 0;
    for (const r of rivals) {
      if (phase === 'finished') { if (r.finishTime !== null && (results?.find((x) => x.player)?.time ?? Infinity) > r.finishTime) ahead++; }
      else if (r.finishTime !== null || r.distance > playerDistance) ahead++;
    }
    return ahead + 1;
  };
  const status = (): RaceStatus => ({ phase, countdown: Math.max(0, left), position: position(), total: count + 1, time, playerDistance, finishDistance: finish, results });

  return {
    rivals,
    canDrive: () => phase === 'racing',
    status,
    update(dt, distance) {
      playerDistance = Number.isFinite(distance) ? distance : playerDistance;
      if (phase === 'countdown') {
        left -= dt;
        const shown = Math.max(0, Math.ceil(left));
        if (shown !== lastShown) { lastShown = shown; events.emit('RACE_COUNTDOWN', { n: shown }); }
        if (left <= 0) { phase = 'racing'; events.emit('RACE_STARTED', {}); }
        for (const r of rivals) place(r);
        return status();
      }
      if (phase === 'racing') {
        time += dt;
        for (const r of rivals) {
          if (r.finishTime !== null) { r.speed *= Math.max(0, 1 - dt * 0.8); r.distance += r.speed * dt; place(r); continue; }
          // Rubber band: a rival far behind finds a little pace, one far ahead eases — the race stays a race.
          const gap = playerDistance - r.distance;
          const target = top * skill * r.pace * Math.max(0.85, Math.min(1.15, 1 + gap / 400));
          r.speed += Math.sign(target - r.speed) * Math.min(Math.abs(target - r.speed), 6 * dt);
          const before = r.distance;
          r.distance += r.speed * dt;
          if (finish !== null && before < finish && r.distance >= finish) r.finishTime = time - dt * ((r.distance - finish) / Math.max(1e-6, r.distance - before));
          place(r);
        }
        if (finish !== null && playerDistance >= finish) {
          phase = 'finished';
          const all: RaceResult[] = [{ name: 'You', time, player: true }, ...rivals.map((r) => ({ name: r.name, time: r.finishTime, player: false }))];
          all.sort((a, b) => (a.time ?? Infinity) - (b.time ?? Infinity));
          results = all;
          lastRaceResults = all;
          const p = all.findIndex((x) => x.player) + 1;
          events.emit('RACE_FINISHED', { position: p, time, results: all });
          // The race is the round: winning is a win, any other place ends it (the game-over screen lists the results).
          setStatus(p === 1 ? 'won' : 'gameover');
        }
        statusClock += dt;
        const pos = position();
        if (statusClock >= 0.2 || pos !== lastPosition) {
          statusClock = 0; lastPosition = pos;
          events.emit('RACE_STATUS', { position: pos, total: count + 1, time, distance: playerDistance, finish });
        }
      }
      return status();
    },
    dispose() { offRestart(); for (const r of rivals) { r.car.removeFromParent(); r.car.userData.disposeOwnedMaterials?.(); } rivals.length = 0; },
  };
}
`;

const HEALTH_BAR = `import * as THREE from 'three';

/**
 * HEALTH BARS OVER ENEMIES (admin 2026-11-19 game-gap audit: "enemy health bars nahi"). A thin bar that floats above an
 * enemy, always faces the camera, empties as it is hurt and hides at full health (a field of full bars is noise) and
 * at zero. One shared geometry; the shell calls updateHealthBars(camera) every frame, so a game only attaches them.
 *
 *   const bar = attachHealthBar(enemy.mesh, () => enemy.hp.fraction);   // Health.fraction from systems/combat.ts
 *   // when the enemy is removed: bar.dispose();
 */
export interface HealthBarOptions {
  /** Height above the target's origin, in world units. Default: just above its bounding box. */
  height?: number;
  /** Bar width in world units. Default 1. */
  width?: number;
  /** Show even at full health (a boss, a friendly). Default false. */
  always?: boolean;
}

export interface HealthBar { readonly group: THREE.Group; dispose: () => void }

interface Entry { target: THREE.Object3D; read: () => number; group: THREE.Group; fill: THREE.Mesh; always: boolean; mats: THREE.Material[] }

const bars = new Set<Entry>();
let plane: THREE.PlaneGeometry | null = null;

export function attachHealthBar(target: THREE.Object3D, read: () => number, options: HealthBarOptions = {}): HealthBar {
  plane = plane ?? new THREE.PlaneGeometry(1, 1);
  const width = options.width ?? 1;
  let height = options.height;
  if (height === undefined) {
    const box = new THREE.Box3().setFromObject(target);
    height = Number.isFinite(box.max.y) ? box.max.y - target.getWorldPosition(new THREE.Vector3()).y + 0.35 : 2;
  }
  const back = new THREE.MeshBasicMaterial({ color: 0x111111, transparent: true, opacity: 0.6, depthTest: false });
  const front = new THREE.MeshBasicMaterial({ color: 0x4ade80, depthTest: false });
  const group = new THREE.Group();
  group.name = 'healthBar';
  const bg = new THREE.Mesh(plane, back); bg.scale.set(width, 0.12, 1); bg.renderOrder = 998;
  const fill = new THREE.Mesh(plane, front); fill.scale.set(width * 0.94, 0.08, 1); fill.position.z = 0.001; fill.renderOrder = 999;
  group.add(bg, fill);
  group.position.y = height;
  target.add(group);
  const entry: Entry = { target, read, group, fill, always: options.always === true, mats: [back, front] };
  bars.add(entry);
  return {
    group,
    dispose: () => { if (!bars.delete(entry)) return; group.removeFromParent(); for (const m of entry.mats) m.dispose(); },
  };
}

/** Called every frame by the shell: face the camera, size the fill, colour it by how hurt the enemy is. */
export function updateHealthBars(camera: THREE.Camera): void {
  const q = new THREE.Quaternion();
  for (const e of bars) {
    let f = 0;
    try { f = Math.max(0, Math.min(1, Number(e.read()) || 0)); } catch { f = 0; }
    e.group.visible = f > 0 && (e.always || f < 1) && e.target.visible;
    if (!e.group.visible) continue;
    const width = e.group.children[0].scale.x;
    e.fill.scale.x = Math.max(0.0001, width * 0.94 * f);
    e.fill.position.x = -(width * 0.94 * (1 - f)) / 2;
    (e.fill.material as THREE.MeshBasicMaterial).color.setHex(f > 0.5 ? 0x4ade80 : f > 0.25 ? 0xfacc15 : 0xf87171);
    // Face the camera: undo the parent's rotation, then take the camera's.
    e.target.getWorldQuaternion(q).invert();
    e.group.quaternion.copy(q.multiply(camera.quaternion));
  }
}

/** How many bars are live (tests and debugging). */
export function healthBarCount(): number { return bars.size; }
`;

const HUMANOID = `import * as THREE from 'three';
import { geometryTier, mergeGeometries } from './surfaces';
import { getHumanAtlas, type HumanAge, type HumanFacialHair, type HumanGender, type HumanHairStyle, type HumanHeadwear, type HumanOutfit } from './humanAtlas';
import { getHumanBodyShape } from './humanMesh';

export type { HumanAge, HumanFacialHair, HumanGender, HumanHairStyle, HumanHeadwear, HumanOutfit };

/** Kill switch: realistic sculpted + PBR textured human is default ON; pass realistic: false or setRealisticHuman(false) for legacy body. */
let REALISTIC_HUMAN_ON = true;
export function setRealisticHuman(on: boolean): void { REALISTIC_HUMAN_ON = !!on; }
export function realisticHumanEnabled(): boolean { return REALISTIC_HUMAN_ON; }
let _smoothMotion = true;
export function setSmoothMotion(on: boolean): void { _smoothMotion = !!on; }
export function smoothMotionEnabled(): boolean { return _smoothMotion; }

export interface HumanoidOptions {
  /** Total height in world units. Everything else is derived from it. Default 1.8 (an adult). */
  height?: number;
  skin?: number;
  shirt?: number;
  trousers?: number;
  shoes?: number;
  hair?: number;
  /** Slimmer or heavier build. 1 is average; 0.85 slight, 1.2 heavy. */
  build?: number;
  gender?: HumanGender;
  age?: HumanAge;
  hairStyle?: HumanHairStyle;
  facialHair?: HumanFacialHair;
  outfit?: HumanOutfit;
  eyeColor?: number;
  headwear?: HumanHeadwear;
  /** Default true (realistic sculpted + textured 1-draw-call body); false restores the legacy flat-colour body. */
  realistic?: boolean;
}

export interface Humanoid {
  root: THREE.Group;
  /** Named joints, so gameplay code can aim a head or raise an arm without hunting the hierarchy. */
  joints: {
    hips: THREE.Group; spine: THREE.Group; chest: THREE.Group; neck: THREE.Group; head: THREE.Group;
    leftShoulder: THREE.Group; leftElbow: THREE.Group;
    rightShoulder: THREE.Group; rightElbow: THREE.Group;
    leftHip: THREE.Group; leftKnee: THREE.Group; leftFoot: THREE.Group;
    rightHip: THREE.Group; rightKnee: THREE.Group; rightFoot: THREE.Group;
    /** Where a held object goes — the palm, at the end of each forearm. */
    leftHand: THREE.Group; rightHand: THREE.Group;
  };
  /**
   * Put an object in the right hand: a weapon from createWeapon(), a library pistol, a bat, a ball. subject (or the item's
   * userData.nbSubject) says what it is, so it is held the way people hold it (gripFor / gripFrame / holdPose): a gun along
   * the forearm with the other hand on a rifle's fore-grip, a handle through the fist, a ball in the palm. Pass null to
   * empty the hand.
   */
  hold: (item: THREE.Object3D | null, subject?: string | null) => void;
  /** Raise the arms to aim what the right hand holds, straight ahead, while the legs keep walking. */
  aim: (on: boolean) => void;
  /** Is the body in the aim pose now? */
  aiming: () => boolean;
  /** A gun or a bow in the right hand? (The shell keeps an armed hero facing the aim.) */
  armed: () => boolean;
  /** Stepping backwards (the last update() had a negative speed)? */
  backwards: () => boolean;
  /** Drive the pose. dt in seconds; speed in world units/second (negative: a step back); grounded false while airborne. */
  update: (dt: number, speed: number, grounded?: boolean) => void;
  /**
   * Play a one-shot ACTION pose over the walk, so the body visibly does what the button did: 'punch', 'swing'
   * (a melee weapon), 'fire' (a gun's recoil), 'kick', 'throw', 'jump' (the launch), 'land' (the squash, also
   * automatic after a fall), 'hit' (a flinch), 'use' (a reach), 'bat' (a cricket or baseball shot: both hands lift
   * the bat back, then drive it through the line of the ball and follow through), 'dive' / 'dive-left' (a goalkeeper's
   * full-length dive to his own right / left, arms stretched). Call it on the frame the action happens; keep
   * calling update() every frame. strength 0–1.5 scales it (default 1).
   */
  act: (action: HumanoidAction, strength?: number) => void;
  /** The action pose playing now, or null. */
  acting: () => HumanoidAction | null;
  /**
   * Fall down and stay down (a death the player can SEE): the body topples from the hips over ~0.6 s — backward when hit
   * from the front (fromFront = true, the default), forward when hit from behind — knees buckle, arms fling out.
   */
  die: (fromFront?: boolean) => void;
  /** Stand back up at once (a respawn, a new round). */
  revive: () => void;
  /** It has fallen (or is falling). */
  isDown: () => boolean;
  /** Current natural blink amount (0 = eyes open, 1 = closed). */
  blink: () => number;
  dispose: () => void;
}

/**
 * 🫱 THE PERSON'S RIGHT, ONE NUMBER (2026-12-03). A kit body faces +Z with +Y up, so its RIGHT is −X: right = forward × up,
 * and a camera behind it sees −X on the screen's right. The kit person used to build its 'right' arm on +X — its anatomical
 * LEFT — so every batsman, gunner and swordsman read as left-handed. Every lateral number in createHumanoid (which arm and
 * leg sit where, the twist of a punch, the rifle's carry, the fall) is written as PERSON_RIGHT_X × the amount toward the
 * right; a body or pose that picks a side reads it from here, never from a bare ±1. The move library (GameActionsGenerator,
 * "-X its right") and a model character's bones (playerBody.ts) use the same frame.
 */
export const PERSON_RIGHT_X = -1;

/** The one-shot action poses a humanoid can play (see Humanoid.act). */
export type HumanoidAction = 'punch' | 'swing' | 'fire' | 'kick' | 'throw' | 'jump' | 'land' | 'hit' | 'use' | 'bat' | 'dive' | 'dive-left';

/** How long each action pose lasts, in seconds — short enough to never delay the next press. */
export const ACTION_SECONDS: Readonly<Record<HumanoidAction, number>> = {
  punch: 0.3, swing: 0.45, fire: 0.16, kick: 0.45, throw: 0.5, jump: 0.25, land: 0.24, hit: 0.32, use: 0.4, bat: 0.55,
  dive: 0.8, 'dive-left': 0.8,
};

/**
 * A rounded limb segment hanging DOWN from its joint at y = 0: a lathed capsule that tapers from r0 at
 * the joint to r1 at the far end. The joint at the top is what makes a rotated group swing the limb from
 * the shoulder or hip instead of from its middle — the difference between a walk and a puppet flailing.
 * Rounded and tapered is the difference between an arm and a stack of blocks.
 */
function segment(r0: number, r1: number, length: number, material: THREE.Material, radial = 12): THREE.Mesh {
  const pts: THREE.Vector2[] = [];
  const cap = 5;
  // Caps are held to 45% of the length each, so a short thick piece can never fold through itself.
  const h0 = Math.min(r0, length * 0.45), h1 = Math.min(r1, length * 0.45);
  for (let i = 0; i <= cap; i++) {                     // the far end's rounded cap, from its pole up
    const a = -Math.PI / 2 + (i / cap) * (Math.PI / 2);
    pts.push(new THREE.Vector2(Math.cos(a) * r1, -length + h1 + Math.sin(a) * h1));
  }
  for (let i = 0; i <= cap; i++) {                     // the joint end's cap, up to its pole
    const a = (i / cap) * (Math.PI / 2);
    pts.push(new THREE.Vector2(Math.cos(a) * r0, -h0 + Math.sin(a) * h0));
  }
  pts[0].x = 0; pts[pts.length - 1].x = 0;
  const m = new THREE.Mesh(new THREE.LatheGeometry(pts, radial), material);
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
}

/** An ellipsoid: heads, hands, shoulders, the pelvis. */
function blob(rx: number, ry: number, rz: number, material: THREE.Material, w = 14, h = 10): THREE.Mesh {
  const g = new THREE.SphereGeometry(1, w, h);
  g.scale(rx, ry, rz);
  const m = new THREE.Mesh(g, material);
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
}

// 🧍 ONE PERSON, ONE DRAW CALL (Q-3814, 2026-12-13). A kit person was 16 meshes, each with a geometry of its own: 20 people
// were 320 draw calls, over the budget-phone limit (300) before any world was drawn, and three walked, projected and sorted
// every one of them every frame. The parts are now welded into ONE skinned mesh whose bones are the joints themselves — the
// same groups the pose code turns — so nothing about the animation changes. Every vertex follows exactly one joint (a rigid
// weld, as the separate meshes were). The colours are per vertex; people of one height and build share the vertex data.
interface BodyShape {
  position: THREE.BufferAttribute; normal: THREE.BufferAttribute; skinIndex: THREE.BufferAttribute; skinWeight: THREE.BufferAttribute;
  index: THREE.BufferAttribute; slot: Uint8Array; boxes: Array<{ bone: number; box: THREE.Box3 }>; bounds: THREE.Box3;
}
const BODY_SHAPES = new Map<string, BodyShape>();
const hitRay = new THREE.Ray(), hitInverse = new THREE.Matrix4(), hitPoint = new THREE.Vector3();

function weldBody(root: THREE.Group, bones: THREE.Object3D[], colours: THREE.Color[], materials: THREE.Material[], key: string, H: number): THREE.SkinnedMesh {
  root.updateWorldMatrix(true, true);
  const parts: THREE.Mesh[] = [];
  root.traverse((o) => { if ((o as THREE.Mesh).isMesh) parts.push(o as THREE.Mesh); });
  let shape = BODY_SHAPES.get(key);
  if (!shape) {
    const toRoot = new THREE.Matrix4().copy(root.matrixWorld).invert();
    const position: number[] = [], normal: number[] = [], skin: number[] = [], weight: number[] = [], index: number[] = [], slot: number[] = [];
    const boxes: BodyShape['boxes'] = [];
    const bounds = new THREE.Box3();
    for (const part of parts) {
      let owner: THREE.Object3D | null = part.parent;
      while (owner && bones.indexOf(owner) < 0) owner = owner.parent;
      const bone = owner ? bones.indexOf(owner) : 0;
      // The part in its joint's own frame (for the hit boxes), then in the body's frame (for the weld).
      const inBone = new THREE.Matrix4().copy(bones[bone].matrixWorld).invert().multiply(part.matrixWorld);
      boxes.push({ bone, box: new THREE.Box3().setFromBufferAttribute(part.geometry.clone().applyMatrix4(inBone).getAttribute('position') as THREE.BufferAttribute) });
      const g = part.geometry.clone().applyMatrix4(new THREE.Matrix4().multiplyMatrices(toRoot, part.matrixWorld));
      const p = g.getAttribute('position'), n = g.getAttribute('normal');
      const base = position.length / 3;
      const s = Math.max(0, materials.indexOf(part.material as THREE.Material));
      for (let i = 0; i < p.count; i++) {
        position.push(p.getX(i), p.getY(i), p.getZ(i));
        normal.push(n.getX(i), n.getY(i), n.getZ(i));
        skin.push(bone, 0, 0, 0); weight.push(1, 0, 0, 0); slot.push(s);
      }
      const ix = g.getIndex();
      if (ix) for (let i = 0; i < ix.count; i++) index.push(base + ix.getX(i));
      else for (let i = 0; i < p.count; i++) index.push(base + i);
      g.dispose();
    }
    shape = {
      position: new THREE.Float32BufferAttribute(position, 3), normal: new THREE.Float32BufferAttribute(normal, 3),
      skinIndex: new THREE.Uint16BufferAttribute(skin, 4), skinWeight: new THREE.Float32BufferAttribute(weight, 4),
      index: position.length / 3 > 65535 ? new THREE.Uint32BufferAttribute(index, 1) : new THREE.Uint16BufferAttribute(index, 1),
      slot: Uint8Array.from(slot), boxes, bounds: bounds.setFromArray(position),
    };
    if (BODY_SHAPES.size >= 24) BODY_SHAPES.clear();          // a game with a hundred different heights keeps the last few
    BODY_SHAPES.set(key, shape);
  }
  for (const part of parts) { part.removeFromParent(); part.geometry.dispose(); }
  // Floats, not bytes: a colour here is linear, and a dark shoe or hair is a fraction of one byte.
  const colour = new Float32Array(shape.slot.length * 3);
  for (let i = 0; i < shape.slot.length; i++) {
    const c = colours[shape.slot[i]] || colours[0];
    colour[i * 3] = c.r; colour[i * 3 + 1] = c.g; colour[i * 3 + 2] = c.b;
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', shape.position); geometry.setAttribute('normal', shape.normal);
  geometry.setAttribute('skinIndex', shape.skinIndex); geometry.setAttribute('skinWeight', shape.skinWeight);
  geometry.setAttribute('color', new THREE.BufferAttribute(colour, 3));
  geometry.setIndex(shape.index);
  // Any pose — a dive, a body lying flat — stays inside this, so the camera never culls a person who is on the screen.
  geometry.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, H / 2, 0), H * 1.3);
  geometry.boundingBox = shape.bounds.clone();
  const body = new THREE.SkinnedMesh(geometry, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.82, metalness: 0 }));
  body.name = 'body';
  body.castShadow = true; body.receiveShadow = true;
  body.boundingSphere = geometry.boundingSphere.clone();
  body.boundingBox = geometry.boundingBox.clone();
  root.add(body);
  body.bind(new THREE.Skeleton(bones as unknown as THREE.Bone[]));
  // A ray (a bullet, the aim, the camera) meets the box of each part where the joint has it NOW: sixteen box tests, where
  // three's own skinned raycast would pose every triangle of the body on the CPU for every ray that passes near.
  const boxes = shape.boxes;
  body.raycast = (raycaster: THREE.Raycaster, hits: THREE.Intersection[]) => {
    let best = Infinity;
    for (const b of boxes) {
      const joint = bones[b.bone];
      hitRay.copy(raycaster.ray).applyMatrix4(hitInverse.copy(joint.matrixWorld).invert());
      if (!hitRay.intersectBox(b.box, hitPoint)) continue;
      const d = hitPoint.applyMatrix4(joint.matrixWorld).distanceTo(raycaster.ray.origin);
      if (d < best) best = d;
    }
    if (best === Infinity || best < raycaster.near || best > raycaster.far) return;
    const point = raycaster.ray.at(best, new THREE.Vector3());
    const toBody = new THREE.Matrix3().setFromMatrix4(hitInverse.copy(body.matrixWorld).invert());
    const facing = raycaster.ray.direction.clone().negate().applyMatrix3(toBody).normalize();
    hits.push({ distance: best, point, object: body, face: { a: 0, b: 0, c: 0, normal: facing, materialIndex: 0 } });
  };
  return body;
}

function buildRealisticBody(
  root: THREE.Group,
  bones: THREE.Object3D[],
  metrics: Parameters<typeof getHumanBodyShape>[0],
  atlasSpec: Parameters<typeof getHumanAtlas>[0],
): THREE.SkinnedMesh {
  const shape = getHumanBodyShape(metrics);
  const atlas = getHumanAtlas(atlasSpec);
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', shape.position);
  geometry.setAttribute('normal', shape.normal);
  geometry.setAttribute('uv', shape.uv);
  geometry.setAttribute('color', shape.color);
  geometry.setAttribute('skinIndex', shape.skinIndex);
  geometry.setAttribute('skinWeight', shape.skinWeight);
  geometry.setIndex(shape.index);
  geometry.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, metrics.H / 2, 0), metrics.H * 1.3);
  geometry.boundingBox = shape.bounds.clone();
  const material = new THREE.MeshStandardMaterial({
    map: atlas.map,
    normalMap: atlas.normalMap,
    normalScale: new THREE.Vector2(0.75, 0.75),
    roughnessMap: atlas.roughnessMap,
    roughness: 1.0,
    metalness: 0.04,
    vertexColors: true,
  });
  const body = new THREE.SkinnedMesh(geometry, material);
  body.name = 'body';
  body.castShadow = true;
  body.receiveShadow = true;
  body.boundingSphere = geometry.boundingSphere.clone();
  body.boundingBox = geometry.boundingBox.clone();
  root.add(body);
  body.bind(new THREE.Skeleton(bones as unknown as THREE.Bone[]));
  const boxes = shape.boxes;
  body.raycast = (raycaster: THREE.Raycaster, hits: THREE.Intersection[]) => {
    let best = Infinity;
    for (const b of boxes) {
      const joint = bones[b.bone];
      hitRay.copy(raycaster.ray).applyMatrix4(hitInverse.copy(joint.matrixWorld).invert());
      if (!hitRay.intersectBox(b.box, hitPoint)) continue;
      const d = hitPoint.applyMatrix4(joint.matrixWorld).distanceTo(raycaster.ray.origin);
      if (d < best) best = d;
    }
    if (best === Infinity || best < raycaster.near || best > raycaster.far) return;
    const point = raycaster.ray.at(best, new THREE.Vector3());
    const toBody = new THREE.Matrix3().setFromMatrix4(hitInverse.copy(body.matrixWorld).invert());
    const facing = raycaster.ray.direction.clone().negate().applyMatrix3(toBody).normalize();
    hits.push({ distance: best, point, object: body, face: { a: 0, b: 0, c: 0, normal: facing, materialIndex: 0 } });
  };
  return body;
}

// ✋ HOLDING THINGS THE WAY PEOPLE DO (admin 2026-11-27: "character apne hath me gun theek se nahi pakadta … jab bhi koi
// user apne hath me koi object hold kare, to woh style ek dam natural honi chahiye jaisa duniya me normal log pakadte hai").
// A held thing used to be hung from the hand by its own origin, at a third of the person's height, in whatever direction
// its model happened to face: a library pistol half a metre long, through the wrist, pointing sideways. Now every hold goes
// through these four steps, one implementation for the kit person and for a model character:
//   1. gripFor(subject)  — what it is: its real size and how people hold it (a pistol grip, a rifle with a support hand,
//                          a handle such as a bat, a sword or a racket, a ball or a phone in the palm, a bow, a shield);
//   2. gripFrame(item)   — where on THIS model the hand goes, read from its shape: the long axis, the grip that hangs
//                          under a gun's barrel, the thinner end of a handle; the grip point becomes the origin, the
//                          barrel or blade +Z, the top +Y; a second hold point for the support hand when it takes two;
//   3. holdPose(frame)   — how it sits in a fist: a gun's barrel along the forearm, a handle through the fist past the
//                          thumb, a ball in the palm;
//   4. reachWith(arm)    — the other hand on a rifle's fore-grip, solved every frame (two-bone IK).
export type GripStyle = 'pistol' | 'rifle' | 'handle' | 'twoHand' | 'palm' | 'shield' | 'bow';
export interface GripSpec { style: GripStyle; length: number; handleAt?: number }
const g = (style: GripStyle, length: number, handleAt?: number): GripSpec => (handleAt === undefined ? { style, length } : { style, length, handleAt });
/** What people hold, at its real size (the longest side in metres, for a 1.75 m person) and how they hold it. */
export const GRIPS: Readonly<Record<string, GripSpec>> = {
  pistol: g('pistol', 0.2), handgun: g('pistol', 0.2), gun: g('pistol', 0.21), revolver: g('pistol', 0.26), glock: g('pistol', 0.19),
  'desert eagle': g('pistol', 0.27), 'flare gun': g('pistol', 0.25), 'water gun': g('pistol', 0.3), taser: g('pistol', 0.18), blaster: g('pistol', 0.3),
  rifle: g('rifle', 0.95), 'assault rifle': g('rifle', 0.9), ak: g('rifle', 0.88), 'ak 47': g('rifle', 0.88), akm: g('rifle', 0.88), m4: g('rifle', 0.84),
  m416: g('rifle', 0.85), m16: g('rifle', 1.0), scar: g('rifle', 0.9), sniper: g('rifle', 1.2), awm: g('rifle', 1.2), kar98: g('rifle', 1.1), kar98k: g('rifle', 1.1),
  shotgun: g('rifle', 1.05), smg: g('rifle', 0.6), uzi: g('rifle', 0.47), 'machine gun': g('rifle', 1.1), lmg: g('rifle', 1.1), 'rocket launcher': g('rifle', 1.2),
  rpg: g('rifle', 1.0), crossbow: g('rifle', 0.8), carbine: g('rifle', 0.85), musket: g('rifle', 1.4),
  bat: g('twoHand', 0.86, 0.08), 'cricket bat': g('twoHand', 0.86, 0.08), 'baseball bat': g('twoHand', 0.84, 0.08), 'hockey stick': g('twoHand', 1.5, 0.1),
  'golf club': g('twoHand', 1.1, 0.08), katana: g('twoHand', 1.0, 0.1), spear: g('twoHand', 2.0, 0.4), staff: g('twoHand', 1.6, 0.4), lathi: g('twoHand', 1.5, 0.3),
  broom: g('twoHand', 1.3, 0.45), shovel: g('twoHand', 1.1, 0.08), 'fishing rod': g('twoHand', 2.0, 0.08), axe: g('handle', 0.7, 0.12), sledgehammer: g('twoHand', 0.9, 0.08),
  sword: g('handle', 0.95, 0.1), knife: g('handle', 0.25, 0.2), dagger: g('handle', 0.3, 0.18), machete: g('handle', 0.6, 0.12), hammer: g('handle', 0.33, 0.2),
  wrench: g('handle', 0.3, 0.15), crowbar: g('handle', 0.6, 0.12), pan: g('handle', 0.45, 0.15), 'frying pan': g('handle', 0.45, 0.15), racket: g('handle', 0.68, 0.1),
  'tennis racket': g('handle', 0.68, 0.1), 'badminton racket': g('handle', 0.67, 0.1), paddle: g('handle', 0.26, 0.2), 'table tennis bat': g('handle', 0.26, 0.2),
  stick: g('handle', 1.0, 0.15), cane: g('handle', 0.9, 0.05), umbrella: g('handle', 0.9, 0.05), torch: g('handle', 0.25, 0.35), flashlight: g('handle', 0.25, 0.35),
  wand: g('handle', 0.35, 0.15), microphone: g('handle', 0.2, 0.3), mic: g('handle', 0.2, 0.3), bottle: g('handle', 0.28, 0.4), candle: g('handle', 0.2, 0.3),
  flag: g('handle', 1.2, 0.3), whip: g('handle', 1.2, 0.08), trophy: g('handle', 0.35, 0.3), mace: g('handle', 0.7, 0.1), club: g('handle', 0.7, 0.1),
  ball: g('palm', 0.07), 'cricket ball': g('palm', 0.072), 'tennis ball': g('palm', 0.067), baseball: g('palm', 0.075), football: g('palm', 0.22), soccer: g('palm', 0.22),
  basketball: g('palm', 0.24), volleyball: g('palm', 0.21), grenade: g('palm', 0.11), phone: g('palm', 0.15), mobile: g('palm', 0.15), smartphone: g('palm', 0.15),
  cup: g('palm', 0.1), mug: g('palm', 0.11), glass: g('palm', 0.12), apple: g('palm', 0.08), book: g('palm', 0.24), can: g('palm', 0.12), coin: g('palm', 0.025),
  key: g('palm', 0.06), card: g('palm', 0.09), egg: g('palm', 0.06), stone: g('palm', 0.1), rock: g('palm', 0.12), food: g('palm', 0.12), burger: g('palm', 0.11),
  shield: g('shield', 0.7), bow: g('bow', 1.5),
};
/** The grip for a subject ("pistol", "AK-47", "cricket bat", "red ball"), by its longest known name. Null when unknown. PURE. */
export function gripFor(subject: string | null | undefined): GripSpec | null {
  const words = ' ' + String(subject || '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim() + ' ';
  let best: string | null = null;
  for (const key of Object.keys(GRIPS)) if (words.indexOf(' ' + key + ' ') >= 0 && (!best || key.length > best.length)) best = key;
  return best ? GRIPS[best] : null;
}

/**
 * Points ON THE SURFACE of a model, in its own root's frame (about 6000), for reading its shape. Spread by area over every
 * triangle — not only the corners: a low-poly gun is a few boxes whose corners say nothing about where its grip is.
 * Deterministic (no randomness): the same model is always read the same way.
 */
function shapePoints(root: THREE.Object3D): THREE.Vector3[] {
  root.updateWorldMatrix(true, true);
  const inv = new THREE.Matrix4().copy(root.matrixWorld).invert();
  const tris: Array<[THREE.Vector3, THREE.Vector3, THREE.Vector3, number]> = [];
  let area = 0;
  root.traverse((o) => {
    const mesh = o as THREE.Mesh;
    const geo = mesh.isMesh ? mesh.geometry : null;
    const p = geo ? geo.getAttribute('position') as THREE.BufferAttribute | undefined : undefined;
    if (!geo || !p) return;
    const m = new THREE.Matrix4().multiplyMatrices(inv, mesh.matrixWorld);
    const index = geo.getIndex();
    const count = index ? index.count : p.count;
    const step = Math.max(1, Math.ceil(count / 3 / 20000)) * 3;
    const vtx = (i: number) => new THREE.Vector3().fromBufferAttribute(p, index ? index.getX(i) : i).applyMatrix4(m);
    for (let i = 0; i + 2 < count; i += step) {
      const a = vtx(i), b = vtx(i + 1), c = vtx(i + 2);
      if (!Number.isFinite(a.x + a.y + a.z + b.x + b.y + b.z + c.x + c.y + c.z)) continue;
      const t = new THREE.Vector3().subVectors(b, a).cross(new THREE.Vector3().subVectors(c, a)).length() / 2;
      tris.push([a, b, c, t]); area += t;
    }
  });
  const out: THREE.Vector3[] = [];
  let k = 0;
  for (const [a, b, c, t] of tris) {
    out.push(a, b, c);
    const n = area > 0 ? Math.floor((t / area) * 6000) : 0;
    for (let j = 0; j < n; j++, k++) {
      let u = (k * 0.6180339887) % 1, v = (k * 0.7548776662) % 1;
      if (u + v > 1) { u = 1 - u; v = 1 - v; }
      out.push(new THREE.Vector3().copy(a).addScaledVector(new THREE.Vector3().subVectors(b, a), u).addScaledVector(new THREE.Vector3().subVectors(c, a), v));
    }
    if (out.length > 30000) break;
  }
  return out;
}

const AXES = [new THREE.Vector3(1, 0, 0), new THREE.Vector3(0, 1, 0), new THREE.Vector3(0, 0, 1)];
const comp = (v: THREE.Vector3, i: number): number => (i === 0 ? v.x : i === 1 ? v.y : v.z);

/**
 * Wrap a held thing in a GRIP FRAME: a group whose origin is where the hand closes, whose +Z points along the barrel, blade
 * or shaft, and whose +Y is the thing's top. lengthM sizes it (its longest side); null keeps its size. A model the kit made
 * already in this frame (createWeapon: userData.nbGripFrame) is only wrapped. A support point for the other hand is left
 * in userData.nbSupport when the thing takes two hands. Never throws: a model with nothing to read is held at its centre.
 */
export function gripFrame(item: THREE.Object3D, spec: GripSpec | null, lengthM: number | null = null): THREE.Group {
  const frame = new THREE.Group();
  frame.name = 'grip';
  const style: GripStyle = spec ? spec.style : 'handle';
  frame.userData.nbGrip = style;
  frame.add(item);
  const support = (z: number, y: number) => { const s = new THREE.Object3D(); s.name = 'support grip'; s.position.set(0, y, z); frame.add(s); frame.userData.nbSupport = s; };
  try {
    if (item.userData.nbGripFrame) {
      // The kit's own weapon: grip at its origin, barrel +Z, real size. Its fore-grip is about 0.35 of its length ahead.
      if (lengthM && lengthM > 0) {
        const size = new THREE.Box3().setFromObject(item).getSize(new THREE.Vector3());
        const longest = Math.max(size.x, size.y, size.z);
        if (longest > 1e-6) item.scale.multiplyScalar(lengthM / longest);
      }
      if (style === 'rifle') { const len = new THREE.Box3().setFromObject(item).getSize(new THREE.Vector3()).z; support(len * 0.38, -0.02); }
      return frame;
    }
    item.position.set(0, 0, 0); item.quaternion.identity();
    const pts = shapePoints(item);
    if (pts.length < 4) return frame;
    const box = new THREE.Box3().setFromPoints(pts), size = box.getSize(new THREE.Vector3());
    const ext = [size.x, size.y, size.z];
    const a = ext.indexOf(Math.max(...ext));
    const rest = [0, 1, 2].filter((i) => i !== a);
    const h = ext[rest[0]] >= ext[rest[1]] ? rest[0] : rest[1];
    const L = ext[a];
    if (!(L > 1e-6)) return frame;
    const lo = comp(box.min, a);
    // Ten slices along the long axis: how tall (or how thick) the model is in each.
    const N = 10, slices: THREE.Vector3[][] = Array.from({ length: N }, () => []);
    for (const p of pts) slices[Math.min(N - 1, Math.max(0, Math.floor(((comp(p, a) - lo) / L) * N)))].push(p);
    const spread = (s: THREE.Vector3[], i: number) => (s.length ? Math.max(...s.map((p) => comp(p, i))) - Math.min(...s.map((p) => comp(p, i))) : 0);
    const thick = (s: THREE.Vector3[]) => Math.max(...rest.map((i) => spread(s, i)));
    const ends = (fn: (s: THREE.Vector3[]) => number) => ({ low: (fn(slices[0]) + fn(slices[1])) / 2, high: (fn(slices[N - 1]) + fn(slices[N - 2])) / 2 });
    let fwd = 1, up = 1, gripAlong = 0.5, gripH = (comp(box.min, h) + comp(box.max, h)) / 2;
    const gripW = (comp(box.min, 3 - a - h) + comp(box.max, 3 - a - h)) / 2;
    let supportAlong = -1, supportH = 0;
    if (style === 'pistol' || style === 'rifle') {
      // The muzzle is the slimmer end; the barrel line is the middle of the muzzle's slices; the grip hangs below it.
      const e = ends((s) => spread(s, h));
      fwd = e.high <= e.low ? 1 : -1;
      const muzzle = fwd > 0 ? slices.slice(N - 3) : slices.slice(0, 3);
      const mh = muzzle.flat().map((p) => comp(p, h)).sort((x, y) => x - y);
      const barrel = mh.length ? mh[Math.floor(mh.length / 2)] : gripH;
      const rear = fwd > 0 ? slices.slice(0, 6).flat() : slices.slice(N - 6).flat();
      const above = Math.max(0, ...rear.map((p) => comp(p, h) - barrel)), below = Math.max(0, ...rear.map((p) => barrel - comp(p, h)));
      up = below >= above ? 1 : -1;                                  // the grip hangs on the side away from the top
      // Where the grip is: for a pistol, the middle of what hangs below the barrel at the rear; for a rifle (whose magazine
      // hangs too) a third of the way from the stock. The fist closes a little over half-way down it.
      const depth = (p: THREE.Vector3) => (barrel - comp(p, h)) * up;
      const deepRear = Math.max(0, ...rear.map(depth));
      const hanging = rear.filter((p) => depth(p) > deepRear * 0.5);
      const fromRear = style === 'pistol' ? 0.22 : 0.34;
      gripAlong = style === 'pistol' && hanging.length && deepRear > L * 0.05
        ? (hanging.reduce((sum, p) => sum + comp(p, a), 0) / hanging.length - lo) / L
        : fwd > 0 ? fromRear : 1 - fromRear;
      const near = pts.filter((p) => Math.abs((comp(p, a) - lo) / L - gripAlong) < 0.08);
      const deepest = near.length ? Math.max(0, ...near.map(depth)) : L * 0.1;
      gripH = barrel - up * deepest * 0.55;
      if (style === 'rifle') { supportAlong = fwd > 0 ? 0.62 : 0.38; supportH = barrel - up * L * 0.03; }
    } else if (style === 'palm') {
      gripAlong = 0.5;
    } else {
      // A handle: the thinner end is the one in the hand.
      const e = ends(thick);
      fwd = e.low <= e.high ? 1 : -1;
      const at = spec && spec.handleAt !== undefined ? spec.handleAt : 0.12;
      gripAlong = fwd > 0 ? at : 1 - at;
      const slice = pts.filter((p) => Math.abs((comp(p, a) - lo) / L - gripAlong) < 0.05);
      if (slice.length) gripH = slice.reduce((sum, p) => sum + comp(p, h), 0) / slice.length;
      if (style === 'twoHand') { const s2 = at + (spec && spec.length > 1.4 ? 0.25 : 0.12); supportAlong = fwd > 0 ? s2 : 1 - s2; supportH = gripH; }
    }
    const grip = new THREE.Vector3();
    grip.setComponent(a, lo + gripAlong * L); grip.setComponent(h, gripH); grip.setComponent(3 - a - h, gripW);
    // The item turned so its long axis is the frame's +Z and its top +Y, sized, and moved so the grip is the origin.
    const F = AXES[a].clone().multiplyScalar(fwd), U = AXES[h].clone().multiplyScalar(up), R = new THREE.Vector3().crossVectors(U, F);
    const basis = new THREE.Matrix4().makeBasis(R, U, F);
    const q = new THREE.Quaternion().setFromRotationMatrix(basis).invert();
    const k = lengthM && lengthM > 0 ? lengthM / L : 1;
    item.scale.multiplyScalar(k);
    item.quaternion.copy(q);
    item.position.copy(grip.clone().multiply(item.scale).applyQuaternion(q).negate());
    if (supportAlong >= 0) {
      const s = new THREE.Vector3(); s.setComponent(a, lo + supportAlong * L); s.setComponent(h, supportH); s.setComponent(3 - a - h, gripW);
      const sp = s.multiply(item.scale).applyQuaternion(q).add(item.position);
      support(sp.z, sp.y);
    }
  } catch { /* the thing is held at its own origin */ }
  return frame;
}

/**
 * Seat a grip frame in a hand. down: the direction from the wrist out through the fist (along the forearm), thumb: the
 * direction the thumb points; both in the HAND's own frame. palm: where the fist closes, in the hand's frame.
 * A gun lies along the forearm with its top toward the thumb; a handle runs through the fist past the thumb; a ball sits
 * in the palm.
 */
export function holdPose(frame: THREE.Object3D, down: THREE.Vector3, thumb: THREE.Vector3, palm: THREE.Vector3 = new THREE.Vector3()): void {
  const style = String(frame.userData.nbGrip || 'handle');
  const d = down.clone().normalize();
  const t = thumb.clone().sub(d.clone().multiplyScalar(thumb.dot(d)));
  if (t.lengthSq() < 1e-8) t.copy(Math.abs(d.y) < 0.9 ? new THREE.Vector3(0, 1, 0) : new THREE.Vector3(0, 0, 1)).sub(d.clone().multiplyScalar(d.y));
  t.normalize();
  let F: THREE.Vector3, U: THREE.Vector3;
  if (style === 'pistol' || style === 'rifle' || style === 'shield') { F = d.clone().add(t.clone().multiplyScalar(0.1)).normalize(); U = t.clone().sub(F.clone().multiplyScalar(t.dot(F))).normalize(); }
  else { F = t.clone(); U = d.clone().negate(); }
  const R = new THREE.Vector3().crossVectors(U, F);
  frame.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(R, U, F));
  frame.position.copy(palm);
}

const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _c = new THREE.Vector3(), _q = new THREE.Quaternion(), _pq = new THREE.Quaternion();
/** Turn obj by a rotation given in WORLD space (axis, angle), keeping its parent. */
function turnWorld(obj: THREE.Object3D, axis: THREE.Vector3, angle: number): void {
  if (!(Math.abs(angle) > 1e-6) || axis.lengthSq() < 1e-12) return;
  obj.updateWorldMatrix(true, false);
  const world = obj.getWorldQuaternion(new THREE.Quaternion());
  const parent = obj.parent ? obj.parent.getWorldQuaternion(_pq) : _pq.identity();
  _q.setFromAxisAngle(axis.clone().normalize(), angle);
  obj.quaternion.copy(parent.clone().invert().multiply(_q).multiply(world));
  obj.updateWorldMatrix(false, true);
}
/**
 * Two-bone reach: bend the elbow and swing the shoulder so the hand (end) arrives at target (world). Works on any chain —
 * a model's upper arm, fore arm and hand, or the kit person's shoulder, elbow and grip. pole (world): which way the elbow
 * bends when the arm starts straight. Never throws.
 */
export function reachWith(upper: THREE.Object3D, lower: THREE.Object3D, end: THREE.Object3D, target: THREE.Vector3, pole?: THREE.Vector3): void {
  try {
    upper.updateWorldMatrix(true, true);
    upper.getWorldPosition(_a); lower.getWorldPosition(_b); end.getWorldPosition(_c);
    const l1 = _a.distanceTo(_b), l2 = _b.distanceTo(_c);
    if (!(l1 > 1e-6 && l2 > 1e-6) || !Number.isFinite(target.x + target.y + target.z)) return;
    const d = Math.min(l1 + l2 - 1e-4, Math.max(Math.abs(l1 - l2) + 1e-4, _a.distanceTo(target)));
    // 1. The elbow: the angle at it that makes shoulder-to-hand exactly d.
    const ba = _a.clone().sub(_b), bc = _c.clone().sub(_b);
    const now = ba.angleTo(bc);
    const want = Math.acos(Math.min(1, Math.max(-1, (l1 * l1 + l2 * l2 - d * d) / (2 * l1 * l2))));
    let n = new THREE.Vector3().crossVectors(ba, bc);
    if (n.lengthSq() < 1e-10) n = new THREE.Vector3().crossVectors(ba, pole ? pole.clone().sub(_b) : new THREE.Vector3(0, 0, -1));
    if (n.lengthSq() < 1e-10) n.set(1, 0, 0);
    turnWorld(lower, n, want - now);
    // 2. The shoulder: the whole arm swung so the hand lies on the line to the target.
    upper.getWorldPosition(_a); end.getWorldPosition(_c);
    const from = _c.clone().sub(_a), to = target.clone().sub(_a);
    if (from.lengthSq() > 1e-10 && to.lengthSq() > 1e-10) turnWorld(upper, new THREE.Vector3().crossVectors(from, to), from.angleTo(to));
  } catch { /* the arm stays as the animation left it */ }
}

/**
 * Build a proportioned, jointed figure. Pure geometry + groups — no loaders, no network, so it can
 * never fail to arrive.
 *
 * 🔒 ROUNDED ANATOMY, NOT BLOCKS (admin 2026-10-05, Phase 2: "if the human still looks like stacked
 * blocks: FAIL"). Every part is a lathed or ellipsoid shape: a torso that narrows at the waist and widens
 * at the chest, flattened front-to-back; tapered capsule limbs; round shoulders, hands, a head with ears,
 * eyes, a nose and a hair cap; shoes with a heel and a toe. The joints and the gait are unchanged.
 */
export function createHumanoid(options: HumanoidOptions = {}): Humanoid {
  const H = options.height ?? 1.8;
  const build = options.build ?? 1;
  const useRealistic = options.realistic !== undefined ? options.realistic : REALISTIC_HUMAN_ON;
  const gender: HumanGender = options.gender ?? 'male';
  const age: HumanAge = options.age ?? (H < 1.38 ? 'child' : 'adult');
  const hairStyle: HumanHairStyle = options.hairStyle ?? (gender === 'female' ? 'long' : 'short');
  const facialHair: HumanFacialHair = options.facialHair ?? 'none';
  const outfit: HumanOutfit = options.outfit ?? 'jacket';
  const headwear: HumanHeadwear = options.headwear ?? 'none';
  const eyeColor = options.eyeColor ?? 0x3b2616;
  const light = geometryTier() === 'light';
  const disposables: Array<{ dispose: () => void }> = [];

  const mat = (color: number, roughness: number) => {
    const m = new THREE.MeshStandardMaterial({ color, roughness, metalness: 0 });
    disposables.push(m);
    return m;
  };
  const skinM = mat(options.skin ?? 0xc99a6b, 0.72);
  const shirtM = mat(options.shirt ?? 0x35506b, 0.86);
  const trouserM = mat(options.trousers ?? 0x2a2f3a, 0.9);
  const shoeM = mat(options.shoes ?? 0x14161a, 0.7);
  const hairM = mat(options.hair ?? 0x1b1410, 0.85);
  const eyeM = mat(0x1a1410, 0.4);
  const keep = <T extends THREE.Mesh>(m: T): T => { disposables.push(m.geometry); return m; };
  // Parts of one joint that share a material become ONE mesh (one draw call): a crowd of figures at
  // ~16 draw calls each instead of ~27 is the difference on a phone.
  const baked = (parts: THREE.Mesh[], material: THREE.Material): THREE.Mesh => {
    const m = keep(new THREE.Mesh(mergeGeometries(parts), material));
    m.castShadow = true;
    m.receiveShadow = true;
    return m;
  };

  // The ratios. These numbers are the character. torsoH is crotch → base of the neck: with the neck
  // and the head on top it lands the crown at H (it was 0.30·H, which left a 1.8 m figure 1.66 m tall).
  const headH = useRealistic && age === 'child' ? H / 5.8 : H / 7.5;
  let legH = H * 0.47;
  let thighH = legH * 0.52;
  let shinH = legH - thighH;
  let torsoH = H * 0.35;
  let neckLen = headH * 0.18;
  let armH = H * 0.44;
  let upperArmH = armH * 0.47;
  let foreArmH = armH - upperArmH;
  const shoulderW = H * 0.115 * build;
  const hipW = H * 0.085 * build;
  const limbT = H * 0.055 * build;
  // A child's head is larger (H/5.8). With the adult leg and torso the sculpted crown lands above H.
  // Shorten the body under the head so the bald crown stays at 0.99·H and hair still fits the 3% band.
  if (useRealistic && age === 'child') {
    const baldCrown = legH + torsoH * 1.05 + neckLen + headH * 0.97;
    const target = H * 0.99;
    if (baldCrown > target) {
      const body = legH + torsoH * 1.05 + neckLen;
      const fitted = Math.max(0.2 * H, target - headH * 0.97);
      const s = fitted / body;
      legH *= s; thighH *= s; shinH *= s; torsoH *= s; neckLen *= s;
      armH *= s; upperArmH *= s; foreArmH *= s;
    }
  }

  const root = new THREE.Group();
  const hips = new THREE.Group();
  hips.position.y = legH;
  root.add(hips);

  const spine = new THREE.Group();
  hips.add(spine);
  const chest = new THREE.Group();
  chest.position.y = torsoH * 0.55;
  spine.add(chest);

  // Torso: lathed from a side profile — hips, a narrower waist, a broad chest, sloping shoulders into
  // the neck — then flattened front-to-back, because a body is not round.
  const t = torsoH;
  const torsoProfile = [
    [0, -0.6 * t], [hipW * 1.42, -0.58 * t], [hipW * 1.5, -0.45 * t], [shoulderW * 0.68, -0.12 * t],
    [shoulderW * 0.78, 0.1 * t], [shoulderW * 0.84, 0.28 * t], [shoulderW * 0.8, 0.4 * t],
    [shoulderW * 0.5, 0.48 * t], [headH * 0.2, 0.51 * t], [0, 0.52 * t],
  ].map(([r, y]) => new THREE.Vector2(r, y));
  const torsoGeo = new THREE.LatheGeometry(torsoProfile, 18);
  torsoGeo.scale(1, 1, 0.58);
  const torso = keep(new THREE.Mesh(torsoGeo, shirtM));
  torso.castShadow = true;
  torso.receiveShadow = true;
  chest.add(torso);
  // Pelvis in the trouser colour, so the legs grow out of a body rather than out of the shirt hem.
  const pelvis = keep(blob(hipW * 1.42, t * 0.15, hipW * 0.95, trouserM));
  pelvis.position.y = -0.02 * H;
  hips.add(pelvis);

  const neck = new THREE.Group();
  neck.position.y = torsoH * 0.5;
  chest.add(neck);
  const neckMesh = keep(segment(headH * 0.18, headH * 0.2, headH * 0.5, skinM, 10));
  neckMesh.position.y = neckLen + headH * 0.32;
  neck.add(neckMesh);
  const head = new THREE.Group();
  head.position.y = neckLen;       // a visible neck: the head sits ON it, not sunk into the shoulders
  neck.add(head);

  // Head: an egg, wider at the cranium than the jaw, deeper than it is wide. Face on +Z.
  const hw = headH * 0.38, hh = headH * 0.52, hd = headH * 0.44;
  const skull = blob(hw, hh, hd, skinM, 18, 14);
  skull.position.y = headH * 0.5;
  const jaw = blob(hw * 0.78, hh * 0.46, hd * 0.8, skinM, 14, 8);
  jaw.position.set(0, headH * 0.3, hd * 0.06);
  const nose = blob(hw * 0.13, hh * 0.17, hd * 0.2, skinM, 8, 6);
  nose.position.set(0, headH * 0.47, hd * 0.98);
  const face: THREE.Mesh[] = [skull, jaw, nose];
  const eyes: THREE.Mesh[] = [];
  for (const side of [-1, 1]) {
    const ear = blob(hw * 0.12, hh * 0.22, hd * 0.2, skinM, 8, 6);
    ear.position.set(side * hw * 0.98, headH * 0.5, 0);
    face.push(ear);
    const eye = blob(hw * 0.11, hw * 0.11, hw * 0.06, eyeM, 8, 6);
    eye.position.set(side * hw * 0.38, headH * 0.58, hd * 0.9);
    eyes.push(eye);
  }
  head.add(baked(face, skinM));
  head.add(baked(eyes, eyeM));
  // Hair: a cap over the crown and the back of the head, leaving the face open.
  const hairGeo = new THREE.SphereGeometry(1, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.56);
  hairGeo.scale(hw * 1.08, hh * 1.04, hd * 1.1);
  const hair = keep(new THREE.Mesh(hairGeo, hairM));
  hair.position.set(0, headH * 0.53, -hd * 0.06);
  hair.rotation.x = -0.32;
  hair.castShadow = true;
  head.add(hair);

  const arm = (side: number) => {
    const shoulder = new THREE.Group();
    shoulder.position.set(side * shoulderW, torsoH * 0.38, 0);
    chest.add(shoulder);
    const deltoid = blob(limbT * 0.56, limbT * 0.5, limbT * 0.54, shirtM, 12, 8);
    deltoid.position.set(-side * limbT * 0.12, -limbT * 0.08, 0);
    shoulder.add(baked([deltoid, segment(limbT * 0.55, limbT * 0.46, upperArmH + limbT * 0.2, shirtM)], shirtM));
    const elbow = new THREE.Group();
    elbow.position.y = -upperArmH;
    shoulder.add(elbow);
    // A hand: a flattened mitten with a thumb, palm turned in toward the thigh.
    const hand = blob(limbT * 0.3, limbT * 0.62, limbT * 0.45, skinM, 10, 8);
    hand.position.y = -foreArmH - limbT * 0.35;
    const thumb = blob(limbT * 0.13, limbT * 0.28, limbT * 0.13, skinM, 6, 5);
    thumb.position.set(-side * limbT * 0.05, -foreArmH - limbT * 0.2, limbT * 0.32);
    thumb.rotation.x = 0.5;
    elbow.add(baked([segment(limbT * 0.43, limbT * 0.33, foreArmH, skinM), hand, thumb], skinM));
    const grip = new THREE.Group();
    grip.position.y = -foreArmH - limbT * 0.35;
    elbow.add(grip);
    return { shoulder, elbow, grip };
  };

  const leg = (side: number) => {
    const hip = new THREE.Group();
    hip.position.set(side * hipW, 0, 0);
    hips.add(hip);
    hip.add(keep(segment(limbT * 0.72, limbT * 0.52, thighH + limbT * 0.3, trouserM)));
    const knee = new THREE.Group();
    knee.position.y = -thighH;
    hip.add(knee);
    knee.add(keep(segment(limbT * 0.52, limbT * 0.4, shinH, trouserM)));
    // Shoe: a side profile — heel, low instep, rounded toe — extruded and bevelled. Toe on +Z.
    const fl = limbT * 2.3, fh = limbT * 0.78, fw = limbT * 0.95, fb = limbT * 0.12;
    const shoeShape = new THREE.Shape();
    const sp = [[-0.3, 0], [0.62, 0], [0.74, 0.14], [0.72, 0.36], [0.5, 0.52], [0.12, 0.8], [-0.18, 1], [-0.32, 0.7]];
    shoeShape.moveTo(sp[0][0] * fl, sp[0][1] * fh);
    for (let i = 1; i < sp.length; i++) shoeShape.lineTo(sp[i][0] * fl, sp[i][1] * fh);
    shoeShape.closePath();
    const shoeGeo = new THREE.ExtrudeGeometry(shoeShape, {
      depth: fw - 2 * fb, bevelEnabled: true, bevelThickness: fb, bevelSize: fb, bevelSegments: 2, curveSegments: 1,
    });
    shoeGeo.translate(0, 0, -(fw - 2 * fb) / 2);
    shoeGeo.rotateY(-Math.PI / 2);
    const footJoint = new THREE.Group();
    footJoint.position.set(0, -shinH, 0);
    knee.add(footJoint);
    const foot = keep(new THREE.Mesh(shoeGeo, shoeM));
    foot.position.set(0, -limbT * 0.08 + fb, 0);
    foot.castShadow = true;
    footJoint.add(foot);
    return { hip, knee, foot: footJoint };
  };

  // The person's right arm and leg on the person's right (PERSON_RIGHT_X: −X for a body facing +Z), never on a bare +1.
  const RIGHT = PERSON_RIGHT_X;
  const left = arm(-RIGHT), right = arm(RIGHT);
  const leftLeg = leg(-RIGHT), rightLeg = leg(RIGHT);

  const bones = [hips, spine, chest, neck, head, left.shoulder, left.elbow, right.shoulder, right.elbow, leftLeg.hip, leftLeg.knee, rightLeg.hip, rightLeg.knee];
  let body: THREE.SkinnedMesh;
  if (useRealistic) {
    // Discard temporary legacy meshes before binding the single sculpted anatomical SkinnedMesh (1 draw call).
    const legacyParts: THREE.Mesh[] = [];
    root.traverse((o) => { if ((o as THREE.Mesh).isMesh) legacyParts.push(o as THREE.Mesh); });
    for (const part of legacyParts) { part.removeFromParent(); part.geometry.dispose(); }
    root.updateWorldMatrix(true, true);
    body = buildRealisticBody(
      root,
      bones,
      { H, build, gender, age, hairStyle, headwear, outfit, rightX: RIGHT, light, headH, legH, thighH, shinH, torsoH, neckLen, upperArmH, foreArmH, shoulderW, hipW, limbT },
      { skin: options.skin ?? 0xc99a6b, hair: options.hair ?? 0x1b1410, shirt: options.shirt ?? 0x35506b, trousers: options.trousers ?? 0x2a2f3a, shoes: options.shoes ?? 0x14161a, eyeColor, gender, age, hairStyle, facialHair, outfit, headwear, size: light ? 256 : 512 },
    );
  } else {
    // Every part above becomes one skinned mesh on these joints (weldBody): one draw call for the whole person.
    const partMaterials = [skinM, shirtM, trouserM, shoeM, hairM, eyeM];
    body = weldBody(root, bones, partMaterials.map((m) => m.color), partMaterials, H + '|' + build, H);
  }
  disposables.push(body.geometry, body.material as THREE.Material, body.skeleton);

  let phase = 0;
  let lifeTime = 0;
  let smoothSpeed = 0;
  let blinkAmount = 0;
  let aiming = false;
  // The last speed and footing update() was given: aim() re-poses with them, never with a made-up "standing on the ground"
  // (that told a body in mid-air it had landed, and a long jump played the landing squash the moment the player aimed).
  let lastSpeed = 0;
  let lastGrounded = true;
  let held: THREE.Object3D | null = null;
  let heldStyle = '';   // gripFrame's style of what the right hand holds: it decides the carry pose and the support hand
  // 🎬 THE ACTION LAYER (admin 2026-11-19: "fire button press kiya goli chalne lagi par character goli chalate huye
  // dikha nahi, character same position me khada raha"). A one-shot pose laid OVER the walk, so the body visibly does
  // what the button did: a jab, a sword sweep, a gun kicking back, a kick, a throw, a crouch-launch, a landing squash,
  // a flinch, a reach. It runs in the air too, and the base pose takes back over when it ends.
  let action: { name: HumanoidAction; t: number; dur: number; strength: number } | null = null;
  let grounded0 = true;
  let airTime = 0;
  // 💀 A DEATH THE PLAYER CAN SEE (admin 2026-11-19 game-gap audit: a body that "died" kept standing, or vanished).
  let down: { t: number; dir: 1 | -1 } | null = null;
  const FALL_SECONDS = 0.6;
  const act = (name: HumanoidAction, strength = 1) => {
    const dur = ACTION_SECONDS[name];
    if (dur === undefined) return;
    hips.rotation.z = 0;                                  // a dive cut short does not leave the body tipped
    action = { name, t: 0, dur, strength: Math.max(0, Math.min(1.5, strength)) };
  };
  // Move a joint angle toward a target by weight w (0 = the walk's own pose, 1 = the action's).
  const mix = (o: THREE.Euler, axis: 'x' | 'y' | 'z', target: number, w: number) => { o[axis] += (target - o[axis]) * w; };
  const applyAction = (dt: number) => {
    if (!action) return;
    action.t += dt;
    const u = Math.min(1, action.t / action.dur);
    const k = action.strength;
    // strike: snaps in over the first quarter, then eases home. pulse: rises and falls. kick: instant, then recovers.
    const strike = (u < 0.25 ? u / 0.25 : 1 - (u - 0.25) / 0.75) * k;
    const pulse = Math.sin(Math.PI * u) * k;
    const RS = right.shoulder.rotation, RE = right.elbow.rotation, LS = left.shoulder.rotation, LE = left.elbow.rotation;
    switch (action.name) {
      case 'punch':
        mix(RS, 'x', -1.5, strike); mix(RE, 'x', -0.05, strike);
        mix(LS, 'x', -0.7, strike); mix(LE, 'x', -1.7, strike);
        chest.rotation.y += RIGHT * -0.45 * strike; spine.rotation.x += 0.08 * strike;   // the punching shoulder comes forward
        break;
      case 'swing': {
        // Wind up overhead for the first 35%, then sweep down and across the body.
        const wind = u < 0.35 ? u / 0.35 : 0;
        const sweep = u < 0.35 ? 0 : 1 - (u - 0.35) / 0.65;
        mix(RS, 'x', -2.7, wind * k); mix(RE, 'x', -1.0, wind * k);
        mix(RS, 'x', -0.9, sweep * k); mix(RS, 'z', RIGHT * 0.65, sweep * k); mix(RE, 'x', -0.15, sweep * k);
        chest.rotation.y += RIGHT * (0.4 * wind - 0.55 * sweep) * k;
        break;
      }
      case 'bat': {
        // 🏏 admin 2026-11-23 (failedbr #2504: "batsman bowl ko hit karne ka action hi nahi kar raha"). Both hands on the
        // handle: the back-lift (first 35%), then the bat comes down and THROUGH the line of the ball — level, in front of
        // the body, not the sword's overhead chop — and the shoulders turn into the follow-through.
        const lift = u < 0.35 ? u / 0.35 : 0;
        const drive = u < 0.35 ? 0 : 1 - (u - 0.35) / 0.65;
        mix(RS, 'x', -1.75, lift * k); mix(RE, 'x', -1.25, lift * k); mix(RS, 'z', RIGHT * 0.35, lift * k);
        mix(LS, 'x', -1.45, lift * k); mix(LE, 'x', -1.35, lift * k); mix(LS, 'z', RIGHT * 0.55, lift * k);
        mix(RS, 'x', -1.2, drive * k); mix(RE, 'x', -0.2, drive * k); mix(RS, 'z', RIGHT * -0.25, drive * k);
        mix(LS, 'x', -1.35, drive * k); mix(LE, 'x', -0.15, drive * k); mix(LS, 'z', RIGHT * 0.15, drive * k);
        // The back-lift takes the right shoulder back, the drive brings it through.
        chest.rotation.y += RIGHT * (0.55 * lift - 0.85 * drive) * k; spine.rotation.x += (0.06 * lift + 0.16 * drive) * k;
        break;
      }
      case 'fire': {
        // Both arms aim the weapon, and the shot kicks the gun arm up and the chest back.
        const recoil = (1 - u) * k;
        mix(RS, 'x', -Math.PI / 2 - 0.35 * recoil, Math.min(1, 4 * (1 - u))); mix(RE, 'x', 0, Math.min(1, 4 * (1 - u)));
        mix(LS, 'x', -Math.PI / 2 + 0.15, Math.min(1, 4 * (1 - u))); mix(LE, 'x', -0.35, Math.min(1, 4 * (1 - u)));
        spine.rotation.x += -0.07 * recoil; chest.rotation.y *= 1 - Math.min(1, 4 * (1 - u));
        break;
      }
      case 'kick':
        mix(rightLeg.hip.rotation, 'x', -1.45, strike); mix(rightLeg.knee.rotation, 'x', 0.15, strike);
        mix(leftLeg.knee.rotation, 'x', 0.25, strike); mix(LS, 'z', RIGHT * -0.6, strike); mix(RS, 'z', RIGHT * 0.4, strike);
        spine.rotation.x += -0.16 * strike;
        break;
      case 'throw': {
        const back = u < 0.4 ? u / 0.4 : 0;
        const forward = u < 0.4 ? 0 : 1 - (u - 0.4) / 0.6;
        mix(RS, 'x', 1.0, back * k); mix(RE, 'x', -1.4, back * k);
        mix(RS, 'x', -1.9, forward * k); mix(RE, 'x', -0.1, forward * k);
        chest.rotation.y += RIGHT * (0.35 * back - 0.45 * forward) * k; spine.rotation.x += 0.12 * forward * k;
        break;
      }
      case 'jump':
        // The launch: arms thrown up and legs straight, before the airborne tuck takes over.
        mix(RS, 'x', -2.6, pulse); mix(LS, 'x', -2.6, pulse); mix(RE, 'x', -0.1, pulse); mix(LE, 'x', -0.1, pulse);
        mix(leftLeg.knee.rotation, 'x', 0, pulse); mix(rightLeg.knee.rotation, 'x', 0, pulse);
        break;
      case 'land':
        // Squash: knees give, hips drop, arms come forward for balance.
        hips.position.y -= 0.075 * H * pulse;
        mix(leftLeg.hip.rotation, 'x', -0.55, pulse); mix(rightLeg.hip.rotation, 'x', -0.55, pulse);
        mix(leftLeg.knee.rotation, 'x', 1.0, pulse); mix(rightLeg.knee.rotation, 'x', 1.0, pulse);
        mix(RS, 'x', -0.5, pulse); mix(LS, 'x', -0.5, pulse); spine.rotation.x += 0.22 * pulse;
        break;
      case 'hit':
        spine.rotation.x += -0.35 * pulse; neck.rotation.x = -0.3 * pulse;
        mix(LS, 'z', RIGHT * -0.55, pulse); mix(RS, 'z', RIGHT * 0.55, pulse); mix(LS, 'x', -0.4, pulse); mix(RS, 'x', -0.4, pulse);
        break;
      case 'dive':
      case 'dive-left': {
        // A keeper's dive: the body lays out sideways toward the ball, both arms reach past the head, then he gets up.
        const side = action.name === 'dive' ? 1 : -1;            // 'dive' is to his own right, 'dive-left' to his left
        const out = (u < 0.3 ? u / 0.3 : u < 0.7 ? 1 : 1 - (u - 0.7) / 0.3) * k;
        hips.rotation.z = -RIGHT * side * 1.2 * out;               // rotation.z > 0 tips the body toward −X
        hips.position.y -= 0.35 * H * out;
        mix(RS, 'x', -2.9, out); mix(LS, 'x', -2.9, out); mix(RE, 'x', -0.05, out); mix(LE, 'x', -0.05, out);
        mix(leftLeg.knee.rotation, 'x', 0.2, out); mix(rightLeg.knee.rotation, 'x', 0.2, out);
        if (u >= 1) hips.rotation.z = 0;
        break;
      }
      case 'use':
        mix(RS, 'x', -1.25, pulse); mix(LS, 'x', -1.25, pulse); mix(RE, 'x', -0.45, pulse); mix(LE, 'x', -0.45, pulse);
        spine.rotation.x += 0.1 * pulse;
        break;
    }
    if (u >= 1) { action = null; neck.rotation.x = 0; }
  };
  const update = (dt: number, speed: number, grounded = true) => {
    if (down) {
      // Fallen: no walk, no actions — the topple plays out once and the body stays where it fell.
      down.t = Math.min(FALL_SECONDS, down.t + Math.max(0, dt));
      const u = down.t / FALL_SECONDS;
      const e = u * u * (3 - 2 * u);                      // ease in and out: a collapse, not a hinge
      hips.rotation.x = -down.dir * (Math.PI / 2) * e;    // backward (from the front) or forward
      hips.rotation.y = 0; hips.rotation.z = 0;
      hips.position.y = legH - (legH - 0.12 * H) * e;     // down to the ground
      leftLeg.knee.rotation.x = 0.9 * e; rightLeg.knee.rotation.x = 0.6 * e;
      leftLeg.hip.rotation.x = 0.3 * e; rightLeg.hip.rotation.x = 0.1 * e;
      left.shoulder.rotation.z = RIGHT * -1.2 * e; right.shoulder.rotation.z = RIGHT * 1.2 * e;   // flung out to each side
      left.shoulder.rotation.x = 0; right.shoulder.rotation.x = 0;
      neck.rotation.x = -down.dir * 0.3 * e;
      action = null;
      return;
    }
    lastSpeed = speed; lastGrounded = grounded;
    // 🔫 A NEGATIVE SPEED IS A STEP BACKWARDS (admin 2026-12-09: "hath me gun hai to character backword move hona chahiye
    // joystick piche khichne se"). A hero holding a gun keeps facing the target while the joystick pulls it away, so the
    // shell passes the speed signed by which way it moves against where it faces: the same stride, played in reverse.
    const backwards = speed < 0;
    const rawSpeed = Math.abs(speed);
    if (_smoothMotion && dt > 0) {
      smoothSpeed += (rawSpeed - smoothSpeed) * Math.min(1, dt * 10);
      lifeTime += dt;
    } else {
      smoothSpeed = rawSpeed;
    }
    const effSpeed = _smoothMotion ? smoothSpeed : rawSpeed;
    const moving = effSpeed > 0.05;
    // Stride frequency rises with speed but saturates — a sprint is a faster stride, not a blur.
    const freq = Math.min(2.2 + effSpeed * 0.85, 9);
    phase += dt * (moving ? (backwards ? -freq : freq) : 2.0);

    // Natural periodic blink (~3.7 s cycle, 140 ms smooth close/open)
    if (_smoothMotion) {
      const bc = lifeTime % 3.7;
      blinkAmount = bc > 3.56 ? Math.sin(((bc - 3.56) / 0.14) * Math.PI) : 0;
      root.userData.blink = blinkAmount;
    } else {
      blinkAmount = 0;
      root.userData.blink = 0;
    }

    const moveBlend = _smoothMotion ? Math.min(1, Math.max(0, (effSpeed - 0.05) / 0.45)) : (moving ? 1 : 0);
    const swing = moving ? Math.min(0.42 + effSpeed * 0.06, 0.95) * (0.35 + 0.65 * moveBlend) : 0.06;
    const s = Math.sin(phase);
    const c = Math.sin(phase + Math.PI);

    if (!grounded) {
      // Airborne: tuck. A body in the air does not keep walking, which is the tell in most AI games.
      leftLeg.hip.rotation.x = -0.5; rightLeg.hip.rotation.x = 0.25;
      leftLeg.knee.rotation.x = 0.9; rightLeg.knee.rotation.x = 0.4;
      leftLeg.foot.rotation.x = 0.25; rightLeg.foot.rotation.x = 0.2;
      left.shoulder.rotation.x = -1.9; right.shoulder.rotation.x = -1.9;
      left.elbow.rotation.x = -0.3; right.elbow.rotation.x = -0.3;
      hips.position.x = 0; hips.rotation.z = 0;
    } else {
      leftLeg.hip.rotation.x = s * swing;
      rightLeg.hip.rotation.x = c * swing;
      // A knee only bends one way. Clamping to >= 0 is what stops the classic backwards-knee look.
      leftLeg.knee.rotation.x = Math.max(0, -s * swing * 1.5);
      rightLeg.knee.rotation.x = Math.max(0, -c * swing * 1.5);
      // Natural ankle pitch: heel-strike dorsiflexion forward, toe-off plantarflexion behind.
      if (_smoothMotion) {
        leftLeg.foot.rotation.x = moving ? -s * swing * 0.28 : 0;
        rightLeg.foot.rotation.x = moving ? -c * swing * 0.28 : 0;
      } else {
        leftLeg.foot.rotation.x = 0; rightLeg.foot.rotation.x = 0;
      }

      // Arms swing OPPOSITE the legs — the thing everyone forgets, and the thing that makes it read.
      left.shoulder.rotation.x = c * swing * 0.8;
      right.shoulder.rotation.x = s * swing * 0.8;
      left.elbow.rotation.x = -Math.abs(c) * swing * 0.5 - 0.12;
      right.elbow.rotation.x = -Math.abs(s) * swing * 0.5 - 0.12;

      // Small counter-rotations: the body twists against the stride and bobs twice per cycle. Tiny
      // numbers, and they are most of the difference between "animated" and "alive".
      if (aiming) {
        // Gun arm straight out in front, the other hand supporting it; the torso stops twisting.
        right.shoulder.rotation.x = -Math.PI / 2; right.elbow.rotation.x = 0;
        left.shoulder.rotation.x = -Math.PI / 2 + 0.15; left.elbow.rotation.x = -0.35;
        left.shoulder.rotation.z = RIGHT * -0.45;
      } else {
        left.shoulder.rotation.z = 0;
      }
      right.shoulder.rotation.z = 0;
      // ✋ CARRIED THE WAY PEOPLE CARRY IT: a rifle at the low ready across the body with both hands on it (the support hand
      // is placed on its fore-grip below), a pistol close with a bent elbow, never swung at arm's length like an empty hand.
      if (heldStyle === 'rifle') {
        // The gun hand close to the body (at the hip at the low ready, at the chest when aiming); the wrist, not the arm,
        // points the rifle (below), so the support hand can reach its fore-grip.
        if (aiming) { right.shoulder.rotation.set(-1.0, RIGHT * -0.35, RIGHT * 0.35); right.elbow.rotation.set(-1.55, 0, 0); }
        else { right.shoulder.rotation.set(-0.3 + s * swing * 0.05, 0, RIGHT * 0.12); right.elbow.rotation.set(-1.2, 0, 0); }
        left.shoulder.rotation.set(-0.6, 0, RIGHT * -0.2); left.elbow.rotation.set(-1.2, 0, 0);
      } else if (!aiming && heldStyle === 'pistol') {
        right.shoulder.rotation.x = s * swing * 0.3; right.elbow.rotation.x = -0.45;
      } else if (!aiming && (heldStyle === 'twoHand' || heldStyle === 'handle')) {
        right.shoulder.rotation.x = s * swing * 0.4; right.elbow.rotation.x = -0.3;
      }
      const breath = _smoothMotion ? Math.sin(lifeTime * 1.65) : 0;
      const idleWeight = _smoothMotion && !moving ? Math.sin(lifeTime * 0.72) : 0;
      chest.rotation.y = aiming ? 0 : RIGHT * -s * swing * 0.18;
      chest.rotation.x = _smoothMotion ? breath * 0.022 : 0;
      hips.rotation.y = RIGHT * s * swing * 0.1;
      hips.rotation.z = _smoothMotion ? (moving ? RIGHT * s * swing * 0.055 : idleWeight * 0.028) : 0;
      hips.position.x = _smoothMotion && !moving ? idleWeight * 0.012 * H : 0;
      // Foot grounding: drop pelvis slightly with cos(stride) so stance foot stays planted at y = 0 during wide strides.
      const strideDrop = _smoothMotion && moving ? (1 - Math.cos(Math.abs(s) * swing * 0.65)) * legH * 0.32 : 0;
      hips.position.y = legH - strideDrop + (moving ? Math.abs(Math.sin(phase * 2)) * 0.018 * (1 + effSpeed * 0.08) : Math.sin(phase) * 0.005 + breath * 0.004 * H);
      // Stepping back, the body leans back a touch instead of into a stride it is not taking.
      spine.rotation.x = (moving ? (backwards ? -0.03 : Math.min(0.02 + effSpeed * 0.012, 0.16)) : 0.01) + breath * 0.012;
      spine.rotation.y = _smoothMotion && !aiming ? RIGHT * -s * swing * 0.06 : 0;
      if (_smoothMotion && !aiming && !action) {
        neck.rotation.y = !moving ? Math.sin(lifeTime * 0.43) * 0.09 : 0;
        neck.rotation.x = !moving ? Math.sin(lifeTime * 0.61) * 0.03 : 0;
      }
    }
    // A landing after a real fall is SEEN: the body squashes, unless it is mid-action.
    if (grounded && !grounded0 && airTime > 0.18 && !action) act('land', Math.min(1, airTime / 0.6));
    airTime = grounded ? 0 : airTime + dt;
    grounded0 = grounded;
    applyAction(dt);
    // The other hand on a rifle's fore-grip (or a two-handed thing while aiming), wherever the gun hand and the pose put it.
    if (held && held.parent !== right.grip) { held = null; heldStyle = ''; }   // taken out of the hand by the game
    const sup = held && held.userData.nbSupport as THREE.Object3D | undefined;
    if (held && heldStyle === 'rifle' && !action && !down) {
      // The gun hand where people keep it (at the right hip at the low ready, at the chest under the cheek when aiming), and
      // the wrist points the rifle: straight ahead when aiming, across the body and a little down at the low ready.
      root.updateWorldMatrix(true, true);
      const hand = aiming ? new THREE.Vector3(RIGHT * 0.085 * H, 0.83 * H, 0.17 * H) : new THREE.Vector3(RIGHT * 0.1 * H, 0.56 * H, 0.17 * H);
      reachWith(right.shoulder, right.elbow, right.grip, root.localToWorld(hand), root.localToWorld(new THREE.Vector3(RIGHT * 0.3, 0.6 * H, -0.3)));
      const F = aiming ? new THREE.Vector3(0, 0, 1) : new THREE.Vector3(RIGHT * -0.55, -0.12, 0.83).normalize();   // across the body, toward the left
      const U = new THREE.Vector3(0, 1, 0).sub(F.clone().multiplyScalar(F.y)).normalize();
      const want = root.getWorldQuaternion(new THREE.Quaternion()).multiply(new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(new THREE.Vector3().crossVectors(U, F), U, F)));
      held.quaternion.copy(right.grip.getWorldQuaternion(new THREE.Quaternion()).invert().multiply(want));
      held.updateWorldMatrix(false, true);
    }
    if (sup && !action && !down && (heldStyle === 'rifle' || aiming)) {
      root.updateWorldMatrix(true, true);
      reachWith(left.shoulder, left.elbow, left.grip, sup.getWorldPosition(new THREE.Vector3()), root.localToWorld(new THREE.Vector3(RIGHT * -0.3, 0.6, -0.4)));
    }
  };

  update(0, 0, true);

  return {
    root,
    joints: {
      hips, spine, chest, neck, head,
      leftShoulder: left.shoulder, leftElbow: left.elbow,
      rightShoulder: right.shoulder, rightElbow: right.elbow,
      leftHip: leftLeg.hip, leftKnee: leftLeg.knee, leftFoot: leftLeg.foot,
      rightHip: rightLeg.hip, rightKnee: rightLeg.knee, rightFoot: rightLeg.foot,
      leftHand: left.grip, rightHand: right.grip,
    },
    hold: (item: THREE.Object3D | null, subject?: string | null) => {
      if (held) right.grip.remove(held);
      held = null; heldStyle = '';
      if (item) {
        // Held the way people hold it: the grip found on the model, sized for this person (unless the kit made it at
        // real size), seated in the fist — the hand's -Y runs out through the fist, its +Z is where the thumb points.
        const spec = gripFor(subject ?? (item.userData.nbSubject as string | undefined) ?? (item.userData.nbGripFrame as string | undefined));
        const frame = item.userData.nbGrip ? item : gripFrame(item, spec, spec && !item.userData.nbGripFrame ? spec.length * (H / 1.75) : null);
        holdPose(frame, new THREE.Vector3(0, -1, 0), new THREE.Vector3(0, 0, 1));
        right.grip.add(frame);
        held = frame; heldStyle = String(frame.userData.nbGrip || '');
      }
    },
    // Called every step by the shell with the camera's aim (Game.ts): only a CHANGE re-poses, so holding Aim costs nothing.
    aim: (on: boolean) => { if (aiming === !!on) return; aiming = !!on; update(0, lastSpeed, lastGrounded); },
    aiming: () => aiming,
    // A gun or a bow in the hand: the shell keeps such a hero facing where the camera aims (Game.ts).
    armed: () => !!held && (heldStyle === 'pistol' || heldStyle === 'rifle' || heldStyle === 'bow'),
    backwards: () => lastSpeed < 0,
    update,
    act,
    acting: () => action?.name ?? null,
    die: (fromFront = true) => { if (!down) down = { t: 0, dir: fromFront ? 1 : -1 }; },
    revive: () => {
      if (!down) return;
      down = null;
      hips.rotation.x = 0; neck.rotation.x = 0; left.shoulder.rotation.z = 0; right.shoulder.rotation.z = 0;
      update(0, 0, true);
    },
    isDown: () => down !== null,
    blink: () => blinkAmount,
    dispose: () => { for (const d of disposables) d.dispose(); },
  };
}
`;

// ─────────────────────────────────────────────────────────────────────────────────────────────────
// OBJECTS — the actual things a world is made of (admin 2026-08-27).
//
// Admin, verbatim: "sabhi objects asli (real) chahiye — car, tree, river, pahad, sky, registan,
// animal, road … agar user bole real/asli/100% to ek dam hu-ba-hu real object banane hai. agar user
// sirf 3d bol raha hai to lite se kaam chal jayega."
//
// So every builder here takes a DETAIL TIER and there are genuinely two builds, not one build with a
// slider. `lite` is the fast, phone-friendly shape. `real` is the one that has to survive being looked
// at closely.
//
// 🔒 WHAT MAKES AN OBJECT READ AS REAL, AND IT IS NOT POLYGON COUNT. It is SILHOUETTE and PROPORTION.
// A car is not a box with wheels: it is a bonnet line, a raked windscreen, a roof, a boot, and wheels
// sunk into arches — get that outline wrong in twelve thousand triangles and it stays a shape. (The
// first version drew the right outline in twelve boxes, and the render still read as boxes: since Phase
// 2, 2026-10-05, the outline is the SHAPE itself — an extruded side profile, lathed limbs and bodies.) Every builder below is written to that rule, which
// is also why they stay cheap enough to run on a mid-range Android.
//
// 🔒 THE HONEST CEILING, IN CODE SO NOBODY OVERSELLS IT. This produces objects that unmistakably READ
// as a car, a tree, a mountain — with real materials, reflections and shadows. It does NOT produce a
// photograph. A scanned-quality asset comes from a scanner, and inventing one here would be the fake
// feature this codebase forbids. Say "real-looking", never "photorealistic".
// ─────────────────────────────────────────────────────────────────────────────────────────────────
const COLLISION = `import * as THREE from 'three';
import { Capsule } from 'three/addons/math/Capsule.js';
import { Octree } from 'three/addons/math/Octree.js';

export type WorldColliderKind = 'solid' | 'ground' | 'none';
const COLLIDER = ${JSON.stringify(GAME_WORLD_COLLIDER_KEY)};

/** A mesh or group that belongs to the physical world. The mark survives Object3D.clone(). */
export function markWorldCollider<T extends THREE.Object3D>(object: T, kind: WorldColliderKind = 'solid'): T {
  if (object.userData[COLLIDER] !== kind) { object.userData[COLLIDER] = kind; touchSceneGraph(); }
  return object;
}

type SceneRegistration = { objects: readonly THREE.Object3D[]; attached: WeakSet<THREE.Object3D> };
const manual = new WeakMap<THREE.Object3D, SceneRegistration>();

/** Register custom geometry returned by the shell's setup() for all the game's movers. */
export function setSceneColliders(scene: THREE.Object3D, objects: readonly THREE.Object3D[]): void {
  const attached = new WeakSet(objects.filter((object) => collisionRoot(object) === scene));
  manual.set(scene, { objects, attached });
  touchSceneGraph();
}

export function collisionRoot(object: THREE.Object3D): THREE.Object3D | null {
  let root = object.parent;
  while (root?.parent) root = root.parent;
  return root;
}

// ─── THE WORLD IS READ ONCE, NOT ONCE PER MOVER PER FRAME (admin 2026-12-13: "game hang hota hai … bade se bada game bhi
// hang na kare"). Measured on a generated open-world game at phone CPU speed: every character, the camera, every vehicle and
// the physics each walked the WHOLE scene graph on every step to collect the colliders, and the doors, the roofs and the
// actions each walked it again — so the cost of a frame grew with the size of the world times the number of things moving
// in it. Now the scene graph carries a version (bumped by every add / remove / clear and by every collider mark), the
// collected lists are kept until it changes, and the world matrices of the colliders are refreshed once per step.
let graph = 1;
/** The scene-graph version: changes whenever any object is added to or removed from any parent, or a collider is marked. */
export function sceneGraphVersion(): number { return graph; }
/** Say the scene changed in a way add / remove cannot see (a flag set on an object that is already in the scene). */
export function touchSceneGraph(): void { graph++; }
const PATCHED = '__nbGraphVersion';
{
  const proto = THREE.Object3D.prototype as unknown as Record<string, unknown>;
  if (!proto[PATCHED]) {
    proto[PATCHED] = true;
    for (const name of ['add', 'remove', 'clear']) {
      const original = proto[name] as (this: THREE.Object3D, ...args: unknown[]) => unknown;
      proto[name] = function (this: THREE.Object3D, ...args: unknown[]) { graph++; return original.apply(this, args); };
    }
  }
}
/** A list kept this long at most even when nothing was seen to change (a flag set by hand on a placed object). */
const LIST_KEEP_MS = 250;
const nowMs = (): number => (typeof performance !== 'undefined' ? performance.now() : Date.now());

type FoundList = { version: number; at: number; list: THREE.Object3D[] };
const found = new WeakMap<THREE.Object3D, Map<string, FoundList>>();
/**
 * Every object under root that passes test, kept until the scene graph changes — for the things a game looks up every
 * frame (doors, enterable houses, characters). key names the question; one test per key. Do not change the returned list.
 */
export function sceneObjects(root: THREE.Object3D, key: string, test: (object: THREE.Object3D) => boolean): readonly THREE.Object3D[] {
  let byKey = found.get(root);
  if (!byKey) { byKey = new Map(); found.set(root, byKey); }
  const kept = byKey.get(key);
  const at = nowMs();
  if (kept && kept.version === graph && at - kept.at < LIST_KEEP_MS) return kept.list;
  const list: THREE.Object3D[] = [];
  root.traverse((object) => { if (test(object)) list.push(object); });
  byKey.set(key, { version: graph, at, list });
  return list;
}

let step = 1;
/** The shell calls this once per logic step: collider world matrices are refreshed on the first read after it. */
export function collisionStep(): void { step++; }
type ColliderList = { version: number; at: number; meshes: THREE.Mesh[]; set: Set<THREE.Mesh>; freshStep: number; freshAt: number };
type ColliderVariant = { exclude: THREE.Object3D | undefined; explicit: readonly THREE.Object3D[]; explicitCount: number; includeGround: boolean; list: ColliderList };
const baseLists = new WeakMap<THREE.Object3D, [ColliderList | null, ColliderList | null]>();
const variants = new WeakMap<THREE.Object3D, ColliderVariant[]>();
const NO_ROOT = new THREE.Object3D();
const MAX_VARIANTS = 96;

function collect(root: THREE.Object3D | null, explicit: readonly THREE.Object3D[], exclude: THREE.Object3D | undefined, includeGround: boolean): Set<THREE.Mesh> {
  const meshes = new Set<THREE.Mesh>();
  const visit = (object: THREE.Object3D, inherited?: WorldColliderKind): void => {
    if (object === exclude) return;
    const kind = (object.userData[COLLIDER] as WorldColliderKind | undefined) ?? inherited;
    if (kind === 'none') return;
    const mesh = object as THREE.Mesh;
    if (mesh.isMesh && (kind === 'solid' || (includeGround && kind === 'ground'))) meshes.add(mesh);
    for (const child of object.children) visit(child, kind);
  };
  if (root) {
    visit(root);
    const registered = manual.get(root);
    if (registered) for (const object of registered.objects) {
      if (collisionRoot(object) === root) registered.attached.add(object);
      else if (registered.attached.has(object)) continue;
      visit(object, 'solid');
    }
  }
  for (const object of explicit) visit(object, 'solid');
  return meshes;
}
const listOf = (set: Set<THREE.Mesh>, at: number): ColliderList => ({ version: graph, at, meshes: Array.from(set), set, freshStep: 0, freshAt: -1e9 });
const stale = (list: ColliderList | null | undefined, at: number): boolean => !list || list.version !== graph || at - list.at >= LIST_KEEP_MS;
/** World matrices once per logic step (or every 8 ms for a game that runs its own loop), not once per reader. */
function refresh(list: ColliderList, at: number): THREE.Mesh[] {
  if (list.freshStep !== step || at - list.freshAt >= 8) {
    for (const mesh of list.meshes) mesh.updateWorldMatrix(true, false);
    list.freshStep = step; list.freshAt = at;
  }
  return list.meshes;
}

/**
 * Collect current scene geometry, including nested, streamed and asynchronously loaded objects. The list is kept until the
 * scene graph changes (see sceneGraphVersion) — do not change the returned array.
 */
export function worldColliders(
  root: THREE.Object3D | null,
  explicit: readonly THREE.Object3D[] = [],
  exclude?: THREE.Object3D,
  includeGround = true,
): THREE.Mesh[] {
  const at = nowMs();
  const owner = root ?? NO_ROOT;
  // The whole world, read once for everyone.
  let pair = baseLists.get(owner);
  if (!pair) { pair = [null, null]; baseLists.set(owner, pair); }
  const slot = includeGround ? 1 : 0;
  let base = pair[slot];
  if (stale(base, at)) { base = listOf(collect(root, [], undefined, includeGround), at); pair[slot] = base; }
  if (!exclude && explicit.length === 0) return refresh(base!, at);
  // One reader's view of it: without its own body, with the colliders it was handed.
  let mine = variants.get(owner);
  if (!mine) { mine = []; variants.set(owner, mine); }
  let own = mine.find((v) => v.exclude === exclude && v.explicit === explicit && v.includeGround === includeGround);
  if (!own || own.explicitCount !== explicit.length || stale(own.list, at) || own.list.at < base!.at) {
    let set: Set<THREE.Mesh>;
    if (explicit.length === 0 && exclude) {
      // Only the reader's own body can differ from the shared list: walk that, not the world.
      let hidden: Set<THREE.Mesh> | null = null;
      if (base!.set.size) exclude.traverse((object) => { if (base!.set.has(object as THREE.Mesh)) (hidden ??= new Set()).add(object as THREE.Mesh); });
      set = hidden ? new Set(base!.meshes.filter((mesh) => !hidden!.has(mesh))) : base!.set;
    } else set = collect(root, explicit, exclude, includeGround);
    const list = set === base!.set ? base! : listOf(set, at);
    if (own) { own.list = list; own.explicitCount = explicit.length; }
    else { own = { exclude, explicit, explicitCount: explicit.length, includeGround, list }; mine.push(own); if (mine.length > MAX_VARIANTS) mine.shift(); }
  }
  return refresh(own.list, at);
}

export function hasWorldGround(colliders: readonly THREE.Mesh[], root: THREE.Object3D | null): boolean {
  return !!(root && manual.get(root)?.objects.length) || colliders.some((mesh) => mesh.userData[COLLIDER] === 'ground');
}

export function uprightCapsule(feet: THREE.Vector3, radius: number, height: number): Capsule {
  const r = Math.max(0.01, Math.min(radius, height / 2));
  return new Capsule(
    feet.clone().add(new THREE.Vector3(0, r, 0)),
    feet.clone().add(new THREE.Vector3(0, height - r, 0)),
    r,
  );
}

/** Bounds in the model's own frame, independent of its scene placement and heading. */
export function colliderLocalBounds(root: THREE.Object3D): THREE.Box3 {
  root.updateWorldMatrix(true, true);
  const inverse = root.matrixWorld.clone().invert();
  const bounds = new THREE.Box3();
  root.traverseVisible((object) => {
    const mesh = object as THREE.Mesh;
    if (!mesh.isMesh) return;
    const shape = geometryShape(mesh.geometry);
    if (shape) bounds.union(shape.bounds.clone().applyMatrix4(inverse.clone().multiply(mesh.matrixWorld)));
  });
  return bounds;
}

type GeometryShape = {
  version: number;
  positions: THREE.BufferAttribute | THREE.InterleavedBufferAttribute;
  index: THREE.BufferAttribute | null;
  indexVersion: number;
  bounds: THREE.Box3;
};
const geometryShapes = new WeakMap<THREE.BufferGeometry, GeometryShape>();
type ColliderShape = { mesh: THREE.Mesh; geometry: GeometryShape; pose: THREE.Matrix4; bounds: THREE.Box3; tree?: Octree };
const colliderShapes = new WeakMap<THREE.Mesh, Map<number, ColliderShape>>();
type InstanceShapes = { geometry: GeometryShape; pose: THREE.Matrix4; version: number; shapes: ColliderShape[] };
const instanceShapes = new WeakMap<THREE.InstancedMesh, InstanceShapes>();

function geometryShape(geometry: THREE.BufferGeometry): GeometryShape | null {
  const positions = geometry.getAttribute('position');
  if (!positions?.count) return null;
  const version = 'data' in positions ? positions.data.version : positions.version;
  const index = geometry.getIndex();
  const indexVersion = index?.version ?? 0;
  let shape = geometryShapes.get(geometry);
  if (!shape || shape.positions !== positions || shape.version !== version || shape.index !== index || shape.indexVersion !== indexVersion) {
    geometry.computeBoundingBox();
    shape = { version, positions, index, indexVersion, bounds: geometry.boundingBox!.clone() };
    geometryShapes.set(geometry, shape);
  }
  return shape;
}

function shapeAt(mesh: THREE.Mesh, geometry: GeometryShape, pose: THREE.Matrix4, index: number): ColliderShape {
  let entries = colliderShapes.get(mesh);
  if (!entries) { entries = new Map(); colliderShapes.set(mesh, entries); }
  let shape = entries.get(index);
  if (!shape || shape.geometry !== geometry || !shape.pose.equals(pose)) {
    shape = { mesh, geometry, pose: pose.clone(), bounds: geometry.bounds.clone().applyMatrix4(pose) };
    entries.set(index, shape);
  }
  return shape;
}

function shapesFor(mesh: THREE.Mesh, geometry: GeometryShape): readonly ColliderShape[] {
  const batch = mesh as THREE.InstancedMesh;
  if (!batch.isInstancedMesh) return [shapeAt(mesh, geometry, mesh.matrixWorld, 0)];
  const version = batch.instanceMatrix.version;
  const cached = instanceShapes.get(batch);
  if (cached && cached.geometry === geometry && cached.version === version
    && cached.shapes.length === batch.count && cached.pose.equals(mesh.matrixWorld)) return cached.shapes;
  const shapes: ColliderShape[] = [];
  const pose = new THREE.Matrix4();
  for (let i = 0; i < batch.count; i++) {
    batch.getMatrixAt(i, pose);
    shapes.push(shapeAt(mesh, geometry, pose.premultiply(mesh.matrixWorld), i));
  }
  instanceShapes.set(batch, { geometry, pose: mesh.matrixWorld.clone(), version, shapes });
  return shapes;
}

function nearbyShapes(colliders: readonly THREE.Mesh[], swept: THREE.Box3): ColliderShape[] {
  const shapes: ColliderShape[] = [];
  for (const mesh of colliders) {
    const geometry = geometryShape(mesh.geometry);
    if (!geometry) continue;
    for (const shape of shapesFor(mesh, geometry)) {
      if (shape.bounds.intersectsBox(swept)) shapes.push(shape);
    }
  }
  return shapes;
}

function shapeTree(shape: ColliderShape): Octree {
  if (!shape.tree) {
    const proxy = new THREE.Mesh(shape.mesh.geometry, shape.mesh.material);
    proxy.matrixAutoUpdate = false;
    proxy.matrix.copy(shape.pose);
    // r185: updateWorldMatrix skips a manual matrix unless this flag is set, so the
    // octree would be built at the origin and cars, houses and the player miss it.
    proxy.matrixWorldNeedsUpdate = true;
    const tree = new Octree();
    // Fractional maxima can round below a top triangle when Octree subdivides.
    // Pad broadphase only; exact narrowphase geometry remains unchanged.
    const magnitude = Math.max(1, ...shape.bounds.min.toArray().map(Math.abs), ...shape.bounds.max.toArray().map(Math.abs));
    tree.bounds.copy(shape.bounds).expandByScalar(magnitude * 1e-7);
    shape.tree = tree.fromGraphNode(proxy);
  }
  return shape.tree;
}

export interface WorldFloorContact { y: number; normal: THREE.Vector3; mesh: THREE.Mesh }

/** Ground probes share the sweep's spatial index, so a step does not scan an entire terrain mesh. */
export function worldFloorAt(origin: THREE.Vector3, reach: number, colliders: readonly THREE.Mesh[]): WorldFloorContact | null {
  const ray = new THREE.Ray(origin, new THREE.Vector3(0, -1, 0));
  const bounds = new THREE.Box3().setFromPoints([origin, ray.at(reach, new THREE.Vector3())]);
  const triangles: THREE.Triangle[] = [];
  const point = new THREE.Vector3();
  const normal = new THREE.Vector3();
  let floor: WorldFloorContact | null = null;
  let distance = reach;
  for (const shape of nearbyShapes(colliders, bounds)) {
    triangles.length = 0;
    shapeTree(shape).getRayTriangles(ray, triangles);
    const mirrored = shape.pose.determinant() < 0;
    for (const { a, b, c } of triangles) {
      if (!ray.intersectTriangle(a, mirrored ? c : b, mirrored ? b : c, true, point)) continue;
      const drop = origin.y - point.y;
      if (drop > distance || (floor && drop === distance)) continue;
      THREE.Triangle.getNormal(a, mirrored ? c : b, mirrored ? b : c, normal);
      if (normal.y <= 1e-4) continue;
      distance = drop;
      floor = { y: point.y, normal: normal.clone(), mesh: shape.mesh };
    }
  }
  return floor;
}

/** Closest segment-to-triangle contact. Checking the edges catches tapered trunks and thin corners. */
function triangleContact(direction: THREE.Vector3): (body: Capsule, triangle: THREE.Triangle) => boolean {
  const axis = new THREE.Vector3();
  const edge = new THREE.Vector3();
  const offset = new THREE.Vector3();
  const difference = new THREE.Vector3();
  const closest = new THREE.Vector3();
  const point = new THREE.Vector3();
  const normal = new THREE.Vector3();
  const ray = new THREE.Ray();
  const clamp = (t: number) => THREE.MathUtils.clamp(t, 0, 1);
  return (body, triangle) => {
    axis.subVectors(body.end, body.start);
    const axisLengthSq = axis.lengthSq();
    if (axisLengthSq > 1e-12) {
      ray.set(body.start, normal.copy(axis).normalize());
      const hit = ray.intersectTriangle(triangle.a, triangle.b, triangle.c, false, point);
      if (hit && point.distanceToSquared(body.start) <= axisLengthSq) {
        triangle.getNormal(normal);
        const side = difference.copy(body.start).addScaledVector(axis, 0.5).sub(triangle.a).dot(normal);
        const toward = normal.dot(direction);
        return Math.abs(side) < 1e-8 ? Math.abs(toward) > 1e-5 : toward * Math.sign(side) < -1e-5;
      }
    }

    triangle.closestPointToPoint(body.start, point);
    closest.subVectors(body.start, point);
    triangle.closestPointToPoint(body.end, point);
    difference.subVectors(body.end, point);
    if (difference.lengthSq() < closest.lengthSq()) closest.copy(difference);

    const checkEdge = (a: THREE.Vector3, b: THREE.Vector3) => {
      edge.subVectors(b, a);
      const edgeLengthSq = edge.lengthSq();
      if (edgeLengthSq <= 1e-12) return;
      offset.subVectors(body.start, a);
      const axisEdge = axis.dot(edge), alongAxis = axis.dot(offset), alongEdge = edge.dot(offset);
      const denominator = axisLengthSq * edgeLengthSq - axisEdge * axisEdge;
      let s = denominator > 1e-12 ? clamp((axisEdge * alongEdge - alongAxis * edgeLengthSq) / denominator) : 0;
      const t = clamp((axisEdge * s + alongEdge) / edgeLengthSq);
      if (axisLengthSq > 1e-12) s = clamp((axisEdge * t - alongAxis) / axisLengthSq);
      difference.copy(offset).addScaledVector(axis, s).addScaledVector(edge, -t);
      if (difference.lengthSq() < closest.lengthSq()) closest.copy(difference);
    };
    checkEdge(triangle.a, triangle.b);
    checkEdge(triangle.b, triangle.c);
    checkEdge(triangle.c, triangle.a);
    return closest.lengthSq() < body.radius * body.radius - 1e-8 && closest.dot(direction) < -1e-5;
  };
}

/** Return the safe fraction of a translation. Substeps stay smaller than the smallest body radius. */
export function sweepWorldCapsules(
  bodies: readonly Capsule[],
  delta: THREE.Vector3,
  colliders: readonly THREE.Mesh[],
  support?: { mesh: THREE.Object3D; slopeLimit: number },
): number {
  const distance = delta.length();
  if (!distance || !bodies.length || !colliders.length) return 1;
  const bounds = new THREE.Box3();
  let radius = Infinity;
  for (const body of bodies) {
    bounds.expandByPoint(body.start).expandByPoint(body.end);
    bounds.expandByPoint(body.start.clone().add(delta)).expandByPoint(body.end.clone().add(delta));
    radius = Math.min(radius, body.radius);
  }
  const shapes = nearbyShapes(colliders, bounds.expandByScalar(Math.max(...bodies.map((body) => body.radius))));
  if (!shapes.length) return 1;
  const movement = new THREE.Vector3();
  const probe = new Capsule();
  const blocks = triangleContact(delta.clone().divideScalar(distance));
  const triangles: THREE.Triangle[] = [];
  const normal = new THREE.Vector3();
  const blocked = (fraction: number): boolean => {
    movement.copy(delta).multiplyScalar(fraction);
    for (const body of bodies) {
      probe.copy(body).translate(movement);
      for (const shape of shapes) {
        if (!probe.intersectsBox(shape.bounds)) continue;
        triangles.length = 0;
        shapeTree(shape).getCapsuleTriangles(probe, triangles);
        for (const triangle of triangles) {
          if (support && support.mesh === shape.mesh && triangle.getNormal(normal).y >= support.slopeLimit) continue;
          if (blocks(probe, triangle)) return true;
        }
      }
    }
    return false;
  };
  const stride = Math.min(1, Math.max(0.005, radius * 0.4) / distance);
  const steps = Math.min(128, Math.ceil(1 / stride));
  let safe = 0;
  for (let i = 1; i <= steps; i++) {
    const next = Math.min(1, i * stride);
    if (!blocked(next)) { safe = next; continue; }
    let hit = next;
    for (let j = 0; j < 8; j++) {
      const mid = (safe + hit) / 2;
      if (blocked(mid)) hit = mid; else safe = mid;
    }
    return safe;
  }
  return safe;
}

/** One moving thing for keepApart: its object, how wide it is (a circle on the ground) and whether it may be pushed. */
export interface Mover { object: THREE.Object3D; radius: number; fixed?: boolean }

/**
 * NOTHING PASSES THROUGH ANYTHING ELSE (admin 2026-11-22: "jab bhi 2 object takrayenge to ek dusre ke aar paar nahi jane
 * chahiye, takkar honi chahiye"). Call once per frame with every moving thing - the player, cars, enemies, animals, balls:
 * two that overlap on the ground are pushed apart along the line between them (a fixed one does not move; two free ones
 * share the push). Works whatever their parents are: positions are compared in world space and written back in each
 * object's own parent frame. Returns how many pairs touched, so a game can play a bump sound or take damage on contact.
 */
export function keepApart(movers: readonly Mover[]): number {
  const at = movers.map((m) => m.object.getWorldPosition(new THREE.Vector3()));
  const push = movers.map(() => new THREE.Vector3());
  let touched = 0;
  for (let i = 0; i < movers.length; i++) {
    for (let j = i + 1; j < movers.length; j++) {
      const a = movers[i], b = movers[j];
      if (a.fixed && b.fixed) continue;
      let dx = at[j].x - at[i].x, dz = at[j].z - at[i].z;
      const reach = a.radius + b.radius, d = Math.hypot(dx, dz);
      if (d >= reach) continue;
      if (d < 1e-6) { dx = 1; dz = 0; } else { dx /= d; dz /= d; }
      const overlap = reach - d, shareA = a.fixed ? 0 : b.fixed ? 1 : 0.5, shareB = 1 - shareA;
      push[i].x -= dx * overlap * shareA; push[i].z -= dz * overlap * shareA;
      push[j].x += dx * overlap * shareB; push[j].z += dz * overlap * shareB;
      touched++;
    }
  }
  movers.forEach((m, k) => {
    if (!push[k].x && !push[k].z) return;
    const target = at[k].add(push[k]);
    if (m.object.parent) { m.object.parent.updateWorldMatrix(true, false); m.object.parent.worldToLocal(target); }
    m.object.position.x = target.x; m.object.position.z = target.z;
  });
  return touched;
}
`;

const OBJECTS = `import * as THREE from 'three';
import { createEnterableHouse, projectGameSeed, type GameSeedChoice } from './buildings';
export { createEnterableHouse, houseDoor } from './buildings';
import { surfaceMaterial, enableAO, getDetailLevel, setDetailLevel, resolveDetail, mergeGeometries, getGround, addWater, declareCorridor, removeCorridor, corridorProfile, crossingLift, corridorPath, pathPose, registerTerrain, shapedHeight, syncGround, groundHeightAt, localLowestY, type Corridor, type CorridorPath, type SurfaceKind, type Detail } from './surfaces';
import { restOriginY } from './groundContact';
import { colliderLocalBounds, collisionRoot, markWorldCollider, sweepWorldCapsules, worldColliders } from './collision';
import { Capsule } from 'three/addons/math/Capsule.js';

// The detail tier lives in surfaces.ts so the ground reads the same setting as the objects; it is
// re-exported here so \`import { setDetailLevel } from './objects'\` keeps working everywhere.
export { setDetailLevel, getDetailLevel };
export { groundHeightAt, syncGround, pathPose, corridorPath };
export type { Detail };

interface BaseOpts { detail?: Detail; seed?: number }
const tier = (o?: BaseOpts): Detail => resolveDetail(o?.detail ?? getDetailLevel());

function rng(seed: number): () => number {
  let t = (seed >>> 0) || 1;
  return () => {
    t += 0x6d2b79f5;
    let x = Math.imul(t ^ (t >>> 15), 1 | t);
    x ^= x + Math.imul(x ^ (x >>> 7), 61 | x);
    return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
  };
}

/** Shared per-kind materials — a hundred trees must not build a hundred bark materials. */
const matCache = new Map<string, THREE.Material>();
function shared(kind: SurfaceKind, detail: Detail, color?: number, repeat = 3): THREE.Material {
  const key = kind + ':' + detail + ':' + (color ?? 'x') + ':' + repeat;
  let m = matCache.get(key);
  if (!m) {
    m = detail === 'real'
      ? surfaceMaterial(kind, { color, repeat })
      // The light tier deliberately skips the texture maps: on a phone the generation cost and the
      // texture memory are the whole budget, and a plain colour is what "just 3D" asked for.
      : new THREE.MeshStandardMaterial({ color: color ?? 0x9aa0a6, roughness: 0.85, metalness: kind === 'metal' ? 1 : 0 });
    matCache.set(key, m);
  }
  return m;
}
export function disposeObjectMaterials(): void {
  for (const m of matCache.values()) m.dispose();
  matCache.clear();
}

function mesh(geo: THREE.BufferGeometry, mat: THREE.Material, detail: Detail): THREE.Mesh {
  if (detail === 'real') enableAO(geo);
  const m = new THREE.Mesh(geo, mat);
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
}

// ── VEHICLE PARTS — one implementation every vehicle shares ──────────────────────────────────────
// The car grew these first; the rickshaw, bus, truck and tractor use the SAME ones, so a fix to a wheel
// or a body is a fix to every vehicle (four private copies is how a bug gets fixed in one of them).

/** A closed outline from (z, y) points. */
function outlineShape(pts: number[][]): THREE.Shape {
  const sh = new THREE.Shape();
  sh.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i++) sh.lineTo(pts[i][0], pts[i][1]);
  sh.closePath();
  return sh;
}

/**
 * A side profile drawn in (z = length, y = height), front at +z, extruded across the width with a rounded
 * bevel. This is how every vehicle body here is made — the outline IS the vehicle, never a box on a box.
 */
function extrudeProfile(pts: number[][], width: number, bevel: number, real: boolean): THREE.BufferGeometry {
  const depth = Math.max(0.01, width - 2 * bevel);
  const g = new THREE.ExtrudeGeometry(outlineShape(pts), {
    depth, bevelEnabled: bevel > 0, bevelThickness: bevel, bevelSize: bevel,
    bevelSegments: real ? 4 : 1, curveSegments: 1,
  });
  g.translate(0, 0, -depth / 2);
  g.rotateY(-Math.PI / 2);          // profile z → model +Z (the front), extrusion → model X
  g.computeVertexNormals();
  return g;
}

/**
 * The arch of a wheel well cut into a sill at height \`sill\`, over a wheel of radius \`wheelR\` at z = cz.
 * Points run rear foot → over the top → front foot, so a profile drawn along its bottom from the back to
 * the front simply includes them in order.
 */
function wellArc(cz: number, wheelR: number, sill: number, wellR: number, real: boolean): number[][] {
  const a = Math.asin(Math.max(-1, Math.min(1, (wheelR - sill) / wellR)));
  const out: number[][] = [];
  const n = real ? 14 : 6;
  for (let i = 0; i <= n; i++) {
    const t = Math.PI + a - ((Math.PI + 2 * a) * i) / n;
    out.push([cz + Math.cos(t) * wellR, wheelR + Math.sin(t) * wellR]);
  }
  return out;
}

interface WheelMaterials { tyre: THREE.Material; rim: THREE.Material; rimInner: THREE.Material }

/**
 * A road wheel, as a group named 'wheel' — rollWheels() and driveVehicle() spin exactly those. A tyre
 * lathed from its rounded cross-section, a rim, and at the real tier a spoked face on the OUTER side
 * (\`side\` = +1 for a wheel on the +X side) so a rolling wheel visibly turns. Never a torus inside it:
 * that is what the old floating arch was, and the arch test keeps wheel groups free of them.
 */
function roadWheel(radius: number, width: number, side: number, d: Detail, mats: WheelMaterials, spokes = 5): THREE.Group {
  const real = d === 'real';
  const r = radius, h = width / 2;
  const k = r / 0.3225;              // the car's wheel is the reference size for the small parts
  const seg = real ? 28 : 12;
  const rimR = r * 0.64;
  const wheel = new THREE.Group();
  const profile = [[rimR, -h], [r * 0.9, -h], [r * 0.97, -h * 0.86], [r, -h * 0.55], [r, h * 0.55],
    [r * 0.97, h * 0.86], [r * 0.9, h], [rimR, h], [rimR, -h]].map(([a, b]) => new THREE.Vector2(a, b));
  const tyre = mesh(new THREE.LatheGeometry(profile, seg), mats.tyre, d);
  tyre.rotation.z = Math.PI / 2;
  wheel.add(tyre);
  const rim = mesh(new THREE.CylinderGeometry(rimR, rimR, width * 0.8, seg), real ? mats.rimInner : mats.rim, d);
  rim.rotation.z = Math.PI / 2;
  wheel.add(rim);
  if (real) {
    const face = side * width * 0.42;
    const faceParts: THREE.Mesh[] = [];
    const hub = new THREE.Mesh(new THREE.CylinderGeometry(rimR * 0.28, rimR * 0.28, 0.03 * k, 12));
    hub.rotation.z = Math.PI / 2;
    hub.position.x = face;
    faceParts.push(hub);
    const lip = new THREE.Mesh(new THREE.RingGeometry(rimR * 0.84, rimR, seg));
    lip.rotation.y = (side * Math.PI) / 2;
    lip.position.x = face + side * 0.012 * k;
    faceParts.push(lip);
    for (let i = 0; i < spokes; i++) {
      const a = (i / spokes) * Math.PI * 2;
      const spoke = new THREE.Mesh(new THREE.BoxGeometry(0.03 * k, rimR * 0.8, 0.045 * k));
      spoke.position.set(face, Math.cos(a) * rimR * 0.5, Math.sin(a) * rimR * 0.5);
      spoke.rotation.x = a;
      faceParts.push(spoke);
    }
    wheel.add(mesh(mergeGeometries(faceParts), mats.rim, d));
  }
  wheel.name = 'wheel';
  return wheel;
}

/** Paint that reads as paint: clearcoat at the real tier, plain at lite. */
function vehiclePaint(color: number, d: Detail): THREE.Material {
  return d === 'real'
    ? new THREE.MeshPhysicalMaterial({ color, roughness: 0.32, metalness: 0.6, clearcoat: 1, clearcoatRoughness: 0.1 })
    : new THREE.MeshStandardMaterial({ color, roughness: 0.5, metalness: 0.25 });
}

function vehicleGlass(d: Detail): THREE.Material {
  return d === 'real'
    ? new THREE.MeshPhysicalMaterial({ color: 0x0b0f13, roughness: 0.04, metalness: 0.2, clearcoat: 1, clearcoatRoughness: 0.02 })
    : new THREE.MeshStandardMaterial({ color: 0x10151a, roughness: 0.2, metalness: 0.3 });
}

/** A posed box, for baking small parts into one mesh (one draw call per material). */
function partBox(w: number, h: number, dd: number, x: number, y: number, z: number, rx = 0, ry = 0, rz = 0): THREE.Mesh {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, dd));
  m.position.set(x, y, z);
  m.rotation.set(rx, ry, rz);
  return m;
}

/** A posed cylinder along Y (a post, a stack), for baking. */
function partRod(r: number, len: number, x: number, y: number, z: number, rx = 0, rz = 0, seg = 8): THREE.Mesh {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, len, seg));
  m.position.set(x, y, z);
  m.rotation.set(rx, 0, rz);
  return m;
}

/** A lamp that EMITS. An unlit "light" is a coloured sticker. */
function lamp(color: number, w: number, h: number, x: number, y: number, z: number): THREE.Mesh {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, 0.03), new THREE.MeshBasicMaterial({ color }));
  m.position.set(x, y, z);
  return m;
}

// ── CAR ──────────────────────────────────────────────────────────────────────────────────────────
export interface CarOptions extends BaseOpts { color?: number; length?: number }

/**
 * A car built from its real silhouette, at real proportions: ~4.3 m long, 1.8 m wide, 1.45 m tall,
 * 2.6 m wheelbase, 0.32 m wheel radius. Those five numbers are most of why it reads as a car.
 *
 * 🔒 THE BODY IS A PROFILE, NOT BOXES (admin 2026-10-05, Phase 2: "if the player vehicle still looks like
 * a box: FAIL"). The side outline — nose, bonnet, raked windscreen, curved roof, backlight, boot, and the
 * two wheel wells cut out of the sill — is drawn once and extruded across the width with a rounded bevel.
 * Both tiers get that shape; \`real\` adds what you only notice up close: door seams and handles, spoked
 * rims, grilles, a plate, dark well liners, clearcoat paint. Locked by tests/aHeroObjectIsNotABox.test.ts.
 */
export function createCar(options: CarOptions = {}): THREE.Group {
  const d = tier(options);
  const L = options.length ?? 4.3;
  const s = L / 4.3;                 // every number below is metres on a 4.3 m saloon, scaled by s
  const W = L * 0.42;
  const paint = options.color ?? 0xb42b2b;
  const real = d === 'real';
  const group = new THREE.Group();
  const ownedMaterials = new Set<THREE.Material>();
  const own = <T extends THREE.Material>(mat: T): T => { ownedMaterials.add(mat); return mat; };
  group.userData.disposeOwnedMaterials = () => { for (const mat of ownedMaterials) mat.dispose(); ownedMaterials.clear(); };

  const bodyMat = real
    ? own(new THREE.MeshPhysicalMaterial({ color: paint, roughness: 0.28, metalness: 0.85, clearcoat: 1, clearcoatRoughness: 0.08 }))
    : own(new THREE.MeshStandardMaterial({ color: paint, roughness: 0.5, metalness: 0.3 }));
  // Glass is DARK and REFLECTIVE, not see-through: the greenhouse is a solid volume, so transmission
  // would show the sky through the whole cabin and read as a glass brick.
  const glassMat = real
    ? own(new THREE.MeshPhysicalMaterial({ color: 0x0b0f13, roughness: 0.04, metalness: 0.2, clearcoat: 1, clearcoatRoughness: 0.02 }))
    : own(new THREE.MeshStandardMaterial({ color: 0x10151a, roughness: 0.2, metalness: 0.3 }));
  const trimMat = own(new THREE.MeshStandardMaterial({ color: 0x15181c, roughness: 0.6, metalness: 0.5 }));
  const tyreMat = shared('fabric', d, 0x14161a, 2);
  const rimMat = own(new THREE.MeshStandardMaterial({ color: 0xc6ccd4, roughness: 0.25, metalness: 1 }));

  const wheelR = L * 0.075;
  const axleZ = 1.3 * s;             // 2.6 m wheelbase
  const wellR = 0.41 * s;            // the cut-out the tyre sits in, a little larger than the tyre
  const sill = 0.2 * s;              // ground clearance under the doors

  // A side profile is the car. It is drawn in (z = length, y = height), front at +z, then extruded
  // across the width with a bevel so every edge is rounded — never a box with a box on top.
  const scaled = (pts: number[][]) => pts.map(([z, y]) => [z * s, y * s]);
  const extrudeAcross = (pts: number[][], width: number, bevel: number) => extrudeProfile(pts, width, bevel, real);

  // Body: nose, bonnet, shoulder line, boot deck, tail — with the two wheel wells cut out of the sill.
  const bodyPts = [
    ...scaled([[2.02, 0.22], [2.12, 0.3], [2.16, 0.42], [2.15, 0.56], [2.1, 0.66], [1.98, 0.74],
      [1.6, 0.8], [1.2, 0.85], [0.92, 0.88], [0, 0.9], [-1, 0.93], [-1.5, 0.95], [-1.85, 0.96],
      [-2.05, 0.93], [-2.13, 0.86], [-2.17, 0.72], [-2.17, 0.5], [-2.12, 0.32], [-2.04, 0.22]]),
    ...wellArc(-axleZ, wheelR, sill, wellR, real),
    ...wellArc(axleZ, wheelR, sill, wellR, real),
  ];
  const bodyBevel = 0.05 * s;
  group.add(mesh(extrudeAcross(bodyPts, W, bodyBevel), bodyMat, d));

  // Greenhouse: raked windscreen, curved roof, sloping backlight — narrower than the body, so the
  // glass sits on a shoulder the way it does on every real car.
  const Wg = W * 0.8;
  const glassBevel = 0.06 * s;
  group.add(mesh(extrudeAcross(scaled([[0.98, 0.86], [0.12, 1.36], [-0.1, 1.41], [-0.5, 1.43], [-0.9, 1.4],
    [-1.05, 1.36], [-1.62, 0.92], [-1.6, 0.86]]), Wg, glassBevel), glassMat, d));
  // Roof skin in paint over the top of the glass.
  group.add(mesh(extrudeAcross(scaled([[0.16, 1.3], [0.16, 1.33], [0.1, 1.375], [-0.1, 1.425], [-0.5, 1.445],
    [-0.9, 1.415], [-1.07, 1.355], [-1.07, 1.3]]), Wg + 0.02 * s, glassBevel), bodyMat, d));

  // Small parts that share a material are BAKED into one mesh per material: a car of 70 separate
  // meshes is 70 draw calls, and ten of them in a scene is what makes a mid-range phone stutter.
  const paintParts: THREE.Mesh[] = [];
  const trimParts: THREE.Mesh[] = [];
  const chromeParts: THREE.Mesh[] = [];
  const box = (w: number, h: number, dd: number, x: number, y: number, z: number, rx = 0) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, dd));
    m.position.set(x, y, z);
    m.rotation.x = rx;
    return m;
  };
  // A thin box laid along a line of the profile, on one side of the car.
  const strut = (z0: number, y0: number, z1: number, y1: number, x: number, thick: number) => {
    const dz = (z1 - z0) * s, dy = (y1 - y0) * s;
    return box(0.09 * s, thick * s, Math.hypot(dz, dy), x, ((y0 + y1) / 2) * s, ((z0 + z1) / 2) * s, Math.atan2(-dy, dz));
  };
  // A pillar WRAPS the greenhouse's rounded corner (0.09 m deep, its outer face just proud of the side
  // glass). A thin strip on the side face left the curved glass beside it, so it read as a loose fin.
  const glassSide = Wg / 2 + glassBevel - 0.042 * s;
  const bodySide = W / 2;
  for (const side of [-1, 1]) {
    // Pillars frame the glass into a windscreen, side windows and a backlight.
    paintParts.push(strut(0.98, 0.88, 0.2, 1.32, side * glassSide, 0.07));
    paintParts.push(strut(-0.3, 0.9, -0.34, 1.37, side * glassSide, 0.09));
    paintParts.push(strut(-1.02, 1.32, -1.56, 0.95, side * glassSide, 0.1));
    // Wing mirror on a stalk, at the front of the door.
    paintParts.push(box(0.1 * s, 0.09 * s, 0.17 * s, side * (bodySide + 0.09 * s), 1.0 * s, 0.8 * s));
    trimParts.push(box(0.1 * s, 0.03 * s, 0.05 * s, side * (bodySide + 0.03 * s), 0.96 * s, 0.82 * s));
    // Black sill between the wheels.
    trimParts.push(box(0.03 * s, 0.09 * s, 1.75 * s, side * (bodySide + 0.01 * s), 0.25 * s, 0));
    if (real) {
      // Door shut-lines and handles: what makes a painted surface read as a door.
      for (const [z, y0, y1] of [[0.93, 0.62, 0.9], [-0.3, 0.3, 0.92], [-1.04, 0.74, 0.95]]) {
        trimParts.push(box(0.006 * s, (y1 - y0) * s, 0.014 * s, side * (bodySide + 0.002 * s), ((y0 + y1) / 2) * s, z * s));
      }
      for (const z of [0.15, -0.95]) chromeParts.push(box(0.025 * s, 0.03 * s, 0.16 * s, side * (bodySide + 0.012 * s), 0.8 * s, z * s));
    }
  }
  if (real) {
    // Grilles and diffuser: dark breaks that stop the nose and tail reading as a slab.
    trimParts.push(box(W * 0.56, 0.13 * s, 0.03 * s, 0, 0.4 * s, 2.215 * s));
    trimParts.push(box(W * 0.36, 0.07 * s, 0.03 * s, 0, 0.6 * s, 2.19 * s));
    trimParts.push(box(W * 0.7, 0.1 * s, 0.03 * s, 0, 0.29 * s, -2.21 * s));
    const plate = mesh(new THREE.BoxGeometry(0.52 * s, 0.11 * s, 0.03 * s), own(new THREE.MeshStandardMaterial({ color: 0xe8e6df, roughness: 0.6 })), d);
    plate.position.set(0, 0.52 * s, -2.225 * s);
    group.add(plate);
  }
  group.add(mesh(mergeGeometries(paintParts), bodyMat, d));
  group.add(mesh(mergeGeometries(trimParts), trimMat, d));
  if (chromeParts.length) group.add(mesh(mergeGeometries(chromeParts), rimMat, d));

  // Lights that EMIT, laid on the nose and tail surfaces. An unlit "light" is a coloured sticker.
  for (const side of [-1, 1]) {
    const head = new THREE.Mesh(new THREE.BoxGeometry(W * 0.24, 0.12 * s, 0.025 * s), own(new THREE.MeshBasicMaterial({ color: 0xfff3d0 })));
    head.position.set(side * W * 0.31, 0.722 * s, 2.098 * s);
    head.rotation.x = -0.985;
    group.add(head);
    const tail = new THREE.Mesh(new THREE.BoxGeometry(W * 0.27, 0.09 * s, 0.025 * s), own(new THREE.MeshBasicMaterial({ color: 0xd82b1e })));
    tail.position.set(side * W * 0.3, 0.8 * s, -2.215 * s);
    group.add(tail);
  }

  // Wheels: a rounded tyre on a spoked rim (roadWheel, shared by every vehicle), sitting IN the wells.
  const tyreW = 0.22 * s;
  const linerMat = own(new THREE.MeshStandardMaterial({ color: 0x0b0c0e, roughness: 0.95, side: THREE.DoubleSide }));
  for (const sx of [-1, 1]) {
    for (const sz of [1, -1]) {
      const wheel = roadWheel(wheelR, tyreW, sx, d, { tyre: tyreMat, rim: rimMat, rimInner: trimMat });
      const h = tyreW / 2;
      if (real) {
        // 🔴 THE ARCH BELONGS TO THE BODY, NOT THE WHEEL (a child of the wheel group spun with it and,
        // offset twice, floated a car-width outside the body). It is the dark liner of the wheel well,
        // fixed to the body over the wheel's own centre, so the well reads as a hole, not painted metal.
        // Its radius is the well's AFTER the body bevel (the bevel grows the outline into the well).
        const linerR = wellR - bodyBevel - 0.01 * s;
        const arch = mesh(new THREE.CylinderGeometry(linerR, linerR, 0.5 * s, 18, 1, true, -0.35, Math.PI + 0.7), linerMat, d);
        arch.rotation.z = Math.PI / 2;
        arch.position.set(sx * (bodySide - 0.25 * s), wheelR, sz * axleZ);
        arch.name = 'wheel-arch';
        group.add(arch);
      }
      wheel.position.set(sx * (bodySide - h - 0.01 * s), wheelR, sz * axleZ);
      group.add(wheel);
    }
  }
  return markVehicleBody(group);
}

/**
 * Spin the wheels. Call with the vehicle's speed each frame — still wheels on a moving car is the tell.
 *
 * ONE OWNER FOR WHICH WAY A WHEEL TURNS. A positive rotation.x carries the top of a wheel toward +Z, the
 * direction every model drives, so forward speed always ADDS. The motorcycle once rolled its own wheels
 * with the opposite sign — they spun backwards as the bike rode forwards — and, driven by driveVehicle,
 * only its rear wheel (a direct child) turned at all, because the front one sits inside the steering
 * assembly. So every 'wheel' group in the model is found, however deep (never looking inside a wheel),
 * and a wheel that knows its own radius (userData.radius) turns at exactly that rate; the car's road
 * wheels keep the rate they always had.
 */
const wheelsOf = new WeakMap<THREE.Object3D, THREE.Object3D[]>();
export function rollWheels(vehicle: THREE.Object3D, speed: number, dt: number): void {
  let wheels = wheelsOf.get(vehicle);
  if (!wheels) {
    const found: THREE.Object3D[] = [];
    const walk = (o: THREE.Object3D) => { for (const c of o.children) { if (c.name === 'wheel') found.push(c); else walk(c); } };
    walk(vehicle);
    wheels = found;
    wheelsOf.set(vehicle, found); // a model's wheels are built with it; looked up once, not every frame
  }
  for (const w of wheels) {
    const radius = typeof w.userData.radius === 'number' && w.userData.radius > 0 ? w.userData.radius : 1 / 3.2;
    w.rotation.x += (speed * dt) / radius;
  }
}

// ── INDIA'S ROADS: AUTO-RICKSHAW, BUS, TRUCK, TRACTOR ────────────────────────────────────────────
// The object catalogue described all four (objectCatalog.ts: dimensions, parts, the one "tell" that makes
// each read as itself) but had no builder for any of them, so a game asked for an auto or a bus got
// whatever the model improvised — the box-with-wheels the admin's Phase 2 brief calls a FAIL. Each is
// built here from its own side profile at its real size, with the shared wheel and body helpers above,
// faces +Z like every model, and rolls with rollWheels() / driveVehicle().

export interface AutoRickshawOptions extends BaseOpts {
  /** Delhi CNG green-and-yellow, or Mumbai black-and-yellow. */
  livery?: 'delhi' | 'mumbai';
  color?: number;
  length?: number;
}

/**
 * An auto-rickshaw: 2.6 m long, 1.3 m wide, 1.7 m tall, THREE wheels (one front under the cowl, two at
 * the back), handlebar steering, a canvas roof on thin posts — and OPEN sides, so you can see straight
 * through it. That see-through stance is what no car has, and it is the whole silhouette.
 */
export function createAutoRickshaw(options: AutoRickshawOptions = {}): THREE.Group {
  const d = tier(options);
  const real = d === 'real';
  const s = (options.length ?? 2.6) / 2.6;
  const mumbai = options.livery === 'mumbai';
  const body = vehiclePaint(options.color ?? (mumbai ? 0x1b1b1b : 0x1f8f3c), d);
  const canopyMat = new THREE.MeshStandardMaterial({ color: mumbai ? 0xf2c230 : 0xf5c518, roughness: 0.9, metalness: 0, side: THREE.DoubleSide });
  const seatMat = new THREE.MeshStandardMaterial({ color: 0x23201d, roughness: 0.7, metalness: 0.05 });
  const trim = new THREE.MeshStandardMaterial({ color: 0x1a1c1f, roughness: 0.5, metalness: 0.6 });
  const chrome = new THREE.MeshStandardMaterial({ color: 0xc6ccd4, roughness: 0.25, metalness: 1 });
  const wm = { tyre: shared('fabric', d, 0x14161a, 2), rim: chrome, rimInner: trim };
  const g = new THREE.Group();
  const sc = (pts: number[][]) => pts.map(([z, y]) => [z * s, y * s]);
  const r = 0.2 * s, sill = 0.28 * s;
  const frontZ = 0.95 * s, rearZ = -0.75 * s, rearX = 0.55 * s;

  // The driver's cowl — narrow, with the front wheel under it and the dashboard on top.
  g.add(mesh(extrudeProfile([
    ...sc([[0.62, 0.3]]), ...wellArc(frontZ, r, sill, 0.26 * s, real),
    ...sc([[1.3, 0.3], [1.34, 0.56], [1.28, 0.96], [1.1, 1.04], [0.92, 1.0], [0.84, 0.62], [0.66, 0.56]]),
  ], 0.78 * s, 0.05 * s, real), body, d));
  // The floor and the passengers' tub, full width, with the rear wheel wells in its sill.
  g.add(mesh(extrudeProfile([
    ...sc([[-1.25, 0.28]]), ...wellArc(rearZ, r, sill, 0.27 * s, real),
    ...sc([[0.75, 0.28], [0.75, 0.42], [-0.4, 0.42], [-0.46, 0.78], [-1.16, 0.82], [-1.27, 1.05], [-1.33, 1.0], [-1.33, 0.36]]),
  ], 1.3 * s, 0.05 * s, real), body, d));
  // The canvas roof, curved, dropping down at the back like the real drape.
  g.add(mesh(extrudeProfile(sc([
    [1.08, 1.55], [1.0, 1.66], [0.5, 1.72], [-0.5, 1.72], [-1.1, 1.68], [-1.33, 1.5], [-1.36, 1.05],
    [-1.3, 1.05], [-1.27, 1.48], [-1.06, 1.63], [-0.5, 1.67], [0.5, 1.67], [0.98, 1.61], [1.03, 1.53],
  ]), 1.36 * s, 0.03 * s, real), canopyMat, d));

  // Posts, handlebar and the seats' frames — baked, one draw call.
  const metal: THREE.Mesh[] = [
    partRod(0.018 * s, 0.62 * s, 0.5 * s, 1.3 * s, 1.0 * s), partRod(0.018 * s, 0.62 * s, -0.5 * s, 1.3 * s, 1.0 * s),
    partRod(0.02 * s, 0.9 * s, 0.63 * s, 1.24 * s, -0.42 * s), partRod(0.02 * s, 0.9 * s, -0.63 * s, 1.24 * s, -0.42 * s),
    partRod(0.016 * s, 0.62 * s, 0, 1.08 * s, 0.82 * s, 0, Math.PI / 2),           // the handlebar
    partRod(0.03 * s, 0.32 * s, 0, 0.92 * s, 0.86 * s, -0.5),                       // its column
  ];
  g.add(mesh(mergeGeometries(metal), trim, d));
  g.add(mesh(mergeGeometries([
    partBox(0.46 * s, 0.12 * s, 0.36 * s, 0, 0.62 * s, 0.32 * s),                  // driver's seat
    partBox(0.3 * s, 0.18 * s, 0.3 * s, 0, 0.5 * s, 0.32 * s),
    partBox(1.12 * s, 0.14 * s, 0.46 * s, 0, 0.88 * s, -0.86 * s),                 // passengers' bench
    partBox(1.12 * s, 0.42 * s, 0.1 * s, 0, 1.12 * s, -1.16 * s, -0.12),
  ]), seatMat, d));
  const glass = mesh(new THREE.BoxGeometry(0.86 * s, 0.52 * s, 0.025 * s), vehicleGlass(d), d);
  glass.position.set(0, 1.27 * s, 1.02 * s);
  glass.rotation.x = -0.16;
  g.add(glass);
  if (real) {
    // Grips and mirrors: the details you only see up close.
    g.add(mesh(mergeGeometries([
      partRod(0.024 * s, 0.1 * s, 0.32 * s, 1.08 * s, 0.82 * s, 0, Math.PI / 2), partRod(0.024 * s, 0.1 * s, -0.32 * s, 1.08 * s, 0.82 * s, 0, Math.PI / 2),
      partBox(0.12 * s, 0.07 * s, 0.03 * s, 0.46 * s, 1.36 * s, 1.03 * s), partBox(0.12 * s, 0.07 * s, 0.03 * s, -0.46 * s, 1.36 * s, 1.03 * s),
    ]), seatMat, d));
  }
  g.add(lamp(0xfff3d0, 0.16 * s, 0.12 * s, 0, 0.84 * s, 1.36 * s));
  g.add(lamp(0xd82b1e, 0.14 * s, 0.08 * s, 0.5 * s, 0.62 * s, -1.37 * s));
  g.add(lamp(0xd82b1e, 0.14 * s, 0.08 * s, -0.5 * s, 0.62 * s, -1.37 * s));

  const front = roadWheel(r, 0.12 * s, 1, d, wm);
  front.position.set(0, r, frontZ);
  g.add(front);
  for (const sx of [-1, 1]) {
    const w = roadWheel(r, 0.13 * s, sx, d, wm);
    w.position.set(sx * rearX, r, rearZ);
    g.add(w);
  }
  return markVehicleBody(g);
}

export interface BusOptions extends BaseOpts { color?: number; stripe?: number; length?: number }

/**
 * A bus: 11 m long, 2.5 m wide, 3.2 m tall, 5.6 m wheelbase, 0.5 m wheels (dual at the back). The
 * window band running the whole length at one height is what makes it a bus rather than a large van; the
 * lit destination board and the doors on the KERB side (the driver's left, +X — India drives on the left)
 * make it a working one.
 */
export function createBus(options: BusOptions = {}): THREE.Group {
  const d = tier(options);
  const real = d === 'real';
  const s = (options.length ?? 11) / 11;
  const W = 2.5 * s;
  const paint = vehiclePaint(options.color ?? 0xc62828, d);
  const stripeMat = new THREE.MeshStandardMaterial({ color: options.stripe ?? 0xf4efe1, roughness: 0.5 });
  const glassMat = vehicleGlass(d);
  const trim = new THREE.MeshStandardMaterial({ color: 0x15181c, roughness: 0.6, metalness: 0.5 });
  const chrome = new THREE.MeshStandardMaterial({ color: 0xc6ccd4, roughness: 0.25, metalness: 1 });
  const wm = { tyre: shared('fabric', d, 0x14161a, 2), rim: chrome, rimInner: trim };
  const g = new THREE.Group();
  const sc = (pts: number[][]) => pts.map(([z, y]) => [z * s, y * s]);
  const r = 0.5 * s, sill = 0.36 * s, wellR = 0.6 * s;
  const frontAxle = 3.2 * s, rearAxle = -2.4 * s;

  g.add(mesh(extrudeProfile([
    ...sc([[-5.4, 0.36]]), ...wellArc(rearAxle, r, sill, wellR, real), ...wellArc(frontAxle, r, sill, wellR, real),
    ...sc([[5.42, 0.36], [5.5, 0.6], [5.52, 1.4], [5.46, 2.95], [5.3, 3.16], [-5.3, 3.16], [-5.46, 3.0], [-5.5, 0.55]]),
  ], W, 0.08 * s, real), paint, d));

  // The window band down both sides, the pillars that divide it, and a stripe under it.
  const side = W / 2 + 0.008 * s;
  const glassParts: THREE.Mesh[] = [];
  const pillarParts: THREE.Mesh[] = [];
  const stripeParts: THREE.Mesh[] = [];
  for (const sx of [-1, 1]) {
    glassParts.push(partBox(0.02 * s, 1.0 * s, 9.6 * s, sx * side, 2.1 * s, -0.15 * s));
    stripeParts.push(partBox(0.02 * s, 0.16 * s, 10.7 * s, sx * (side + 0.004 * s), 1.42 * s, 0));
    for (let z = -4.8; z <= 4.6; z += 1.34) pillarParts.push(partBox(0.03 * s, 1.02 * s, 0.1 * s, sx * (side + 0.008 * s), 2.1 * s, z * s));
  }
  // Windscreen and back window.
  glassParts.push(partBox(W * 0.86, 1.3 * s, 0.03 * s, 0, 2.05 * s, 5.53 * s, -0.04));
  glassParts.push(partBox(W * 0.8, 0.8 * s, 0.03 * s, 0, 2.3 * s, -5.52 * s));
  // Doors on the kerb side (+X): dark glass panels, front and middle.
  for (const z of [4.1, -0.8]) glassParts.push(partBox(0.025 * s, 2.3 * s, 1.0 * s, side + 0.006 * s, 1.55 * s, z * s));
  g.add(mesh(mergeGeometries(glassParts), glassMat, d));
  g.add(mesh(mergeGeometries(pillarParts), paint, d));
  g.add(mesh(mergeGeometries(stripeParts), stripeMat, d));
  const trimParts = [
    partBox(W * 1.02, 0.34 * s, 0.12 * s, 0, 0.55 * s, 5.5 * s), partBox(W * 1.02, 0.34 * s, 0.12 * s, 0, 0.55 * s, -5.5 * s),
    partBox(0.04 * s, 0.14 * s, 9.6 * s, side, 0.42 * s, 0), partBox(0.04 * s, 0.14 * s, 9.6 * s, -side, 0.42 * s, 0),
  ];
  if (real) {
    // Wipers, mirrors on stalks, a roof hatch line.
    trimParts.push(partBox(0.04 * s, 0.7 * s, 0.03 * s, 0.4 * s, 1.75 * s, 5.56 * s, 0, 0, 0.5), partBox(0.04 * s, 0.7 * s, 0.03 * s, -0.4 * s, 1.75 * s, 5.56 * s, 0, 0, 0.5));
    for (const sx of [-1, 1]) {
      // Mirrors reach about a quarter-metre past the body, as on a real bus — not half a metre.
      trimParts.push(partBox(0.26 * s, 0.05 * s, 0.05 * s, sx * (W / 2 + 0.1 * s), 2.75 * s, 5.35 * s));
      trimParts.push(partBox(0.06 * s, 0.38 * s, 0.2 * s, sx * (W / 2 + 0.22 * s), 2.5 * s, 5.35 * s));
    }
  }
  g.add(mesh(mergeGeometries(trimParts), trim, d));
  // The destination board is LIT — it is a screen, not paint.
  g.add(lamp(0xffb300, W * 0.7, 0.28 * s, 0, 2.86 * s, 5.55 * s));
  for (const sx of [-1, 1]) {
    g.add(lamp(0xfff3d0, 0.32 * s, 0.18 * s, sx * W * 0.36, 0.86 * s, 5.55 * s));
    g.add(lamp(0xd82b1e, 0.22 * s, 0.4 * s, sx * W * 0.4, 1.0 * s, -5.55 * s));
  }

  const tw = 0.3 * s;
  for (const sx of [-1, 1]) {
    const f = roadWheel(r, tw, sx, d, wm, 8);
    f.position.set(sx * (W / 2 - tw / 2 - 0.03 * s), r, frontAxle);
    g.add(f);
    // Dual rear wheels: an outer and an inner tyre on each side, the way every loaded bus runs.
    const outer = roadWheel(r, tw, sx, d, wm, 8);
    outer.position.set(sx * (W / 2 - tw / 2 - 0.03 * s), r, rearAxle);
    const inner = roadWheel(r, tw, sx, d, wm, 8);
    inner.position.set(sx * (W / 2 - tw * 1.55 - 0.03 * s), r, rearAxle);
    g.add(outer, inner);
  }
  return markVehicleBody(g);
}

export interface TruckOptions extends BaseOpts { color?: number; cargoColor?: number; length?: number }

/**
 * A truck: 8.5 m long, 2.5 m wide, 3.4 m tall, 0.52 m wheels, the rear ones doubled. The GAP between the
 * cab and the load body is the defining line — one continuous box is a bus. Dressed as India's trucks
 * are: a high wooden body painted in bands, a decorated crown over the cab, mudflaps and a tall stack.
 */
export function createTruck(options: TruckOptions = {}): THREE.Group {
  const d = tier(options);
  const real = d === 'real';
  const s = (options.length ?? 8.5) / 8.5;
  const W = 2.5 * s;
  const cab = vehiclePaint(options.color ?? 0xe65100, d);
  const cargo = new THREE.MeshStandardMaterial({ color: options.cargoColor ?? 0xf9a825, roughness: 0.75 });
  const bandMats = [0xc62828, 0x1565c0, 0x2e7d32].map((c) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.7 }));
  const glassMat = vehicleGlass(d);
  const trim = new THREE.MeshStandardMaterial({ color: 0x15181c, roughness: 0.6, metalness: 0.5 });
  const chrome = new THREE.MeshStandardMaterial({ color: 0xc6ccd4, roughness: 0.25, metalness: 1 });
  const wm = { tyre: shared('fabric', d, 0x14161a, 2), rim: chrome, rimInner: trim };
  const g = new THREE.Group();
  const sc = (pts: number[][]) => pts.map(([z, y]) => [z * s, y * s]);
  const r = 0.52 * s, sill = 0.6 * s;
  const frontAxle = 3.3 * s, rearAxle = -2.2 * s;

  // The cab: tall, flat-nosed, the front wheels under it.
  g.add(mesh(extrudeProfile([
    ...sc([[2.6, 0.6]]), ...wellArc(frontAxle, r, sill, 0.62 * s, real),
    ...sc([[4.22, 0.6], [4.3, 1.2], [4.24, 2.75], [4.02, 3.05], [2.68, 3.1], [2.6, 2.9]]),
  ], W * 0.96, 0.08 * s, real), cab, d));
  g.add(mesh(mergeGeometries([
    partBox(W * 0.84, 0.86 * s, 0.03 * s, 0, 2.3 * s, 4.29 * s, -0.08),
    partBox(0.02 * s, 0.7 * s, 0.9 * s, W * 0.49, 2.35 * s, 3.55 * s), partBox(0.02 * s, 0.7 * s, 0.9 * s, -W * 0.49, 2.35 * s, 3.55 * s),
  ]), glassMat, d));

  // The load body: floor, sides, front wall and tailgate — a high wooden box, painted in bands — with
  // a gap behind the cab and a decorated crown arching over it.
  const top = 3.0 * s, floorY = 1.3 * s, z0 = 2.3 * s, z1 = -4.05 * s, len = z0 - z1, mid = (z0 + z1) / 2;
  const t = 0.09 * s;
  g.add(mesh(mergeGeometries([
    partBox(W, 0.14 * s, len, 0, floorY, mid),
    partBox(t, top - floorY, len, W / 2 - t / 2, (top + floorY) / 2, mid), partBox(t, top - floorY, len, -W / 2 + t / 2, (top + floorY) / 2, mid),
    partBox(W, top - floorY + 0.35 * s, t, 0, (top + 0.35 * s + floorY) / 2, z0),
    partBox(W, top - floorY, t, 0, (top + floorY) / 2, z1),
  ]), cargo, d));
  g.add(mesh(extrudeProfile(sc([[2.36, 3.25], [2.36, 3.46], [2.33, 3.56], [2.28, 3.46], [2.28, 3.25]]), W * 0.9, 0.02 * s, real), cargo, d));
  bandMats.forEach((m, i) => {
    const y = (1.65 + i * 0.32) * s;
    g.add(mesh(mergeGeometries([
      partBox(0.012 * s, 0.14 * s, len, W / 2 + 0.006 * s, y, mid), partBox(0.012 * s, 0.14 * s, len, -W / 2 - 0.006 * s, y, mid),
      partBox(W, 0.14 * s, 0.012 * s, 0, y, z1 - t / 2 - 0.006 * s),
    ]), m, d));
  });
  // Chassis rails, bumper, mudflaps, the stack beside the cab.
  const trimParts: THREE.Mesh[] = [
    partBox(0.18 * s, 0.24 * s, 8.0 * s, 0.45 * s, 0.82 * s, 0.1 * s), partBox(0.18 * s, 0.24 * s, 8.0 * s, -0.45 * s, 0.82 * s, 0.1 * s),
    partBox(W * 1.02, 0.32 * s, 0.16 * s, 0, 0.62 * s, 4.32 * s),
    partBox(0.5 * s, 0.6 * s, 0.03 * s, W * 0.33, 0.45 * s, rearAxle - 0.7 * s), partBox(0.5 * s, 0.6 * s, 0.03 * s, -W * 0.33, 0.45 * s, rearAxle - 0.7 * s),
    partRod(0.07 * s, 2.3 * s, W / 2 - 0.12 * s, 2.25 * s, 2.45 * s),
  ];
  if (real) {
    for (const sx of [-1, 1]) trimParts.push(partBox(0.08 * s, 0.4 * s, 0.22 * s, sx * (W / 2 + 0.2 * s), 2.55 * s, 4.05 * s));
  }
  g.add(mesh(mergeGeometries(trimParts), trim, d));
  for (const sx of [-1, 1]) {
    g.add(lamp(0xfff3d0, 0.3 * s, 0.2 * s, sx * W * 0.34, 1.05 * s, 4.33 * s));
    g.add(lamp(0xd82b1e, 0.22 * s, 0.16 * s, sx * W * 0.4, 1.0 * s, z1 - 0.1 * s));
  }

  const tw = 0.3 * s;
  for (const sx of [-1, 1]) {
    const f = roadWheel(r, tw, sx, d, wm, 8);
    f.position.set(sx * (W / 2 - tw / 2 - 0.04 * s), r, frontAxle);
    g.add(f);
    const outer = roadWheel(r, tw, sx, d, wm, 8);
    outer.position.set(sx * (W / 2 - tw / 2 - 0.04 * s), r, rearAxle);
    const inner = roadWheel(r, tw, sx, d, wm, 8);
    inner.position.set(sx * (W / 2 - tw * 1.55 - 0.04 * s), r, rearAxle);
    g.add(outer, inner);
  }
  return markVehicleBody(g);
}

export interface TractorOptions extends BaseOpts { color?: number; length?: number }

/**
 * A tractor: 3.6 m long, 2.0 m wide, 2.6 m tall, REAR wheels of 0.75 m radius and front ones of 0.40 m.
 * The huge-rear, small-front mismatch IS the tractor — equal wheels make it a truck — with a deep
 * chevron tread, a narrow bonnet, the exhaust stack in front of the driver and the open seat above the
 * rear axle.
 */
export function createTractor(options: TractorOptions = {}): THREE.Group {
  const d = tier(options);
  const real = d === 'real';
  const s = (options.length ?? 3.6) / 3.6;
  const paint = vehiclePaint(options.color ?? 0xc62828, d);
  const dark = new THREE.MeshStandardMaterial({ color: 0x1d1f22, roughness: 0.6, metalness: 0.5 });
  const seatMat = new THREE.MeshStandardMaterial({ color: 0x2a2420, roughness: 0.8 });
  const chrome = new THREE.MeshStandardMaterial({ color: 0xd0d4d8, roughness: 0.3, metalness: 1 });
  const rimPaint = new THREE.MeshStandardMaterial({ color: 0xe0b100, roughness: 0.5, metalness: 0.3 });
  const tyreMat = shared('fabric', d, 0x141518, 2);
  const g = new THREE.Group();
  const sc = (pts: number[][]) => pts.map(([z, y]) => [z * s, y * s]);
  const rr = 0.75 * s, fr = 0.4 * s;
  const rearZ = -0.75 * s, frontZ = 1.25 * s;

  // Bonnet and engine — narrow, rising slightly toward the driver.
  g.add(mesh(extrudeProfile(sc([[1.8, 0.62], [1.82, 1.36], [1.72, 1.48], [0.1, 1.52], [-0.12, 1.56], [-0.16, 0.62]]), 0.76 * s, 0.05 * s, real), paint, d));
  // Transmission housing under the seat.
  g.add(mesh(extrudeProfile(sc([[-0.1, 0.62], [-0.1, 1.05], [-1.05, 1.05], [-1.12, 0.62]]), 0.9 * s, 0.04 * s, real), dark, d));
  // Mudguards over the big rear wheels: half shells in the body colour, with a flat top to sit a hand on.
  for (const sx of [-1, 1]) {
    const guard = mesh(new THREE.CylinderGeometry(rr + 0.08 * s, rr + 0.08 * s, 0.5 * s, real ? 20 : 10, 1, true, -0.25, Math.PI * 0.7), paint, d);
    guard.rotation.z = Math.PI / 2;
    guard.position.set(sx * 0.82 * s, rr, rearZ);
    g.add(guard);
  }
  g.add(mesh(mergeGeometries([
    partBox(0.5 * s, 0.1 * s, 0.45 * s, 0, 1.36 * s, -0.86 * s),                     // the seat
    partBox(0.5 * s, 0.38 * s, 0.08 * s, 0, 1.58 * s, -1.1 * s, -0.15),
  ]), seatMat, d));
  const dash: THREE.Mesh[] = [
    partRod(0.05 * s, 0.9 * s, 0.22 * s, 1.95 * s, 0.9 * s),                          // the stack, in front of the driver
    partRod(0.025 * s, 0.5 * s, 0, 1.68 * s, -0.12 * s, -0.6),                        // steering column
    partBox(0.62 * s, 0.32 * s, 0.05 * s, 0, 1.0 * s, 1.83 * s),                      // grille
  ];
  g.add(mesh(mergeGeometries(dash), dark, d));
  const steer = mesh(new THREE.TorusGeometry(0.18 * s, 0.018 * s, 6, real ? 20 : 10), dark, d);
  steer.position.set(0, 1.86 * s, -0.27 * s);
  steer.rotation.x = -Math.PI / 2 + 0.6;
  g.add(steer);
  if (real) g.add(mesh(mergeGeometries([partRod(0.06 * s, 0.08 * s, 0.22 * s, 2.42 * s, 0.9 * s)]), chrome, d));
  for (const sx of [-1, 1]) g.add(lamp(0xfff3d0, 0.14 * s, 0.12 * s, sx * 0.24 * s, 1.0 * s, 1.85 * s));

  for (const sx of [-1, 1]) {
    // At the real tier the chevron lugs ARE the outer 4.5 cm of the tyre: the carcass is smaller by that
    // much and the lugs end exactly at the wheel's radius, so the tread meets the road instead of sinking in.
    const lugDepth = real ? 0.045 * s : 0;
    const rear = roadWheel(rr - lugDepth, 0.42 * s, sx, d, { tyre: tyreMat, rim: rimPaint, rimInner: rimPaint }, 6);
    if (real) {
      // The chevron tread: angled lugs round the tyre, two per step, rolling with the wheel.
      const lugs: THREE.Mesh[] = [];
      const n = 22;
      for (let i = 0; i < n; i++) {
        const a = (i / n) * Math.PI * 2;
        for (const half of [-1, 1]) {
          const lug = partBox(0.2 * s, lugDepth + 0.02 * s, 0.11 * s, half * 0.1 * s, Math.cos(a) * (rr - (lugDepth + 0.02 * s) / 2), Math.sin(a) * (rr - (lugDepth + 0.02 * s) / 2), a, half * 0.45);
          lugs.push(lug);
        }
      }
      rear.add(mesh(mergeGeometries(lugs), tyreMat, d));
    }
    rear.position.set(sx * 0.82 * s, rr, rearZ);
    g.add(rear);
    const front = roadWheel(fr, 0.2 * s, sx, d, { tyre: tyreMat, rim: rimPaint, rimInner: rimPaint }, 5);
    front.position.set(sx * 0.66 * s, fr, frontZ);
    g.add(front);
  }
  return markVehicleBody(g);
}

// ── WEAPONS (models) ─────────────────────────────────────────────────────────────────────────────
export type WeaponModelKind = 'pistol' | 'rifle' | 'smg' | 'shotgun' | 'sniper' | 'sword' | 'axe' | 'bow';
export interface WeaponModelOptions extends BaseOpts { kind?: WeaponModelKind }
export interface WeaponModel {
  root: THREE.Group;
  /** The barrel tip (or arrow rest, or blade tip). Read its world position to fire from it. */
  muzzle: THREE.Object3D;
  kind: WeaponModelKind;
  /**
   * Bow only: draw it, 0 (at rest) to 1 (full draw). The limbs bend back, the string pulls into a V and an
   * arrow sits on it while it is drawn. Drive it from the trigger: \`model.setDraw?.(held ? 1 : 0)\` — or ease
   * toward it for a slow, tense draw.
   */
  setDraw?: (amount: number) => void;
}

/**
 * A hand-held weapon at real size, built from its own side profile like the vehicles — a gun is a stock,
 * a receiver, a magazine and a grip, not a box with a cylinder on it. The GRIP is at the origin and the
 * barrel points along +Z, so humanoid.hold(weapon.root) puts it in the hand pointing where the arm points.
 * Pair it with the Weapon / MeleeWeapon systems (generate_game_systems, weapon.ts) for how it fires.
 */
export function createWeapon(options: WeaponModelOptions = {}): WeaponModel {
  const d = tier(options);
  const real = d === 'real';
  const kind = options.kind ?? 'rifle';
  const root = new THREE.Group();
  // Already in the grip frame (grip at the origin, barrel or blade +Z, real size): humanoid.hold only seats it (gripFrame).
  root.userData.nbGripFrame = kind === 'pistol' || kind === 'rifle' || kind === 'bow' ? kind : kind === 'shotgun' || kind === 'smg' || kind === 'sniper' ? 'rifle' : 'sword';
  const gunmetal = new THREE.MeshStandardMaterial({ color: 0x23262b, roughness: 0.45, metalness: 0.8 });
  const polymer = new THREE.MeshStandardMaterial({ color: 0x15171a, roughness: 0.7, metalness: 0.1 });
  const wood = shared('wood', d, 0x7a4a26, 1);
  const steel = new THREE.MeshStandardMaterial({ color: 0xd5d9de, roughness: 0.2, metalness: 1 });
  const muzzle = new THREE.Object3D();
  muzzle.name = 'muzzle';
  const barrel = (r: number, z0: number, z1: number, y: number, mat: THREE.Material) => {
    const b = mesh(new THREE.CylinderGeometry(r, r, z1 - z0, real ? 12 : 6), mat, d);
    b.rotation.x = Math.PI / 2;
    b.position.set(0, y, (z0 + z1) / 2);
    root.add(b);
  };
  const body = (pts: number[][], width: number, mat: THREE.Material) => root.add(mesh(extrudeProfile(pts, width, Math.min(0.006, width / 4), real), mat, d));

  if (kind === 'pistol') {
    body([[-0.05, 0.0], [-0.06, 0.06], [0.15, 0.06], [0.15, 0.01], [0.02, 0.0], [0.0, -0.1], [-0.045, -0.11], [-0.03, 0.0]], 0.03, gunmetal);
    barrel(0.008, 0.15, 0.165, 0.04, polymer);
    muzzle.position.set(0, 0.04, 0.165);
  } else if (kind === 'rifle' || kind === 'smg') {
    const k = kind === 'smg' ? 0.62 : 1;
    // Stock, receiver, handguard, the magazine curving forward and the pistol grip — one outline.
    body([[-0.42 * k, -0.12], [-0.42 * k, 0.03], [-0.15, 0.06], [0.36 * k, 0.06], [0.36 * k, -0.02], [0.1, -0.02],
      [0.1, -0.2], [0.04, -0.2], [0.03, -0.03], [-0.02, -0.03], [-0.05, -0.12], [-0.1, -0.12], [-0.08, -0.03], [-0.16, -0.03], [-0.3 * k, -0.12]], 0.045, polymer);
    barrel(0.011, 0.36 * k, 0.58 * k, 0.035, gunmetal);
    if (real) root.add(mesh(mergeGeometries([partBox(0.02, 0.03, 0.12, 0, 0.08, 0.0), partBox(0.012, 0.035, 0.02, 0, 0.078, 0.33 * k)]), gunmetal, d));
    muzzle.position.set(0, 0.035, 0.58 * k);
  } else if (kind === 'shotgun') {
    body([[-0.45, -0.13], [-0.45, 0.02], [-0.18, 0.05], [0.05, 0.05], [0.05, -0.03], [-0.06, -0.03], [-0.1, -0.12], [-0.15, -0.12], [-0.13, -0.03], [-0.25, -0.05]], 0.045, wood);
    barrel(0.016, 0.05, 0.62, 0.035, gunmetal);
    // The pump: a wooden fore-end round the magazine tube.
    const pump = mesh(new THREE.CylinderGeometry(0.024, 0.024, 0.2, real ? 12 : 6), wood, d);
    pump.rotation.x = Math.PI / 2;
    pump.position.set(0, 0.0, 0.32);
    root.add(pump);
    muzzle.position.set(0, 0.035, 0.62);
  } else if (kind === 'sniper') {
    body([[-0.5, -0.13], [-0.5, 0.03], [-0.2, 0.05], [0.3, 0.05], [0.3, -0.03], [-0.04, -0.03], [-0.08, -0.13], [-0.14, -0.13], [-0.12, -0.03], [-0.3, -0.06]], 0.05, new THREE.MeshStandardMaterial({ color: 0x4b5340, roughness: 0.7 }));
    barrel(0.012, 0.3, 0.85, 0.035, gunmetal);
    barrel(0.024, -0.12, 0.16, 0.11, polymer);   // the scope
    muzzle.position.set(0, 0.035, 0.85);
  } else if (kind === 'sword') {
    // A blade that tapers to a point, a crossguard, a wrapped grip and a pommel.
    // The blade is LOFTED, not extruded: a diamond section at every station, so it thins toward the point
    // AND toward both edges and its faces catch the light as a ground bevel. An extruded slab of one
    // thickness reads as a ruler.
    const stations: number[][] = [];
    for (let k = 0; k <= 8; k++) { const t = k / 8; stations.push([0.1 + 0.72 * t, 0.024 - 0.006 * t, 0.0045 - 0.0017 * t]); }
    stations.push([0.92, 0.0004, 0.0004]);
    const ring = (st: number[]) => [[0, st[1], st[0]], [st[2], 0, st[0]], [0, -st[1], st[0]], [-st[2], 0, st[0]]];
    const tri: number[] = [];
    for (let k = 0; k + 1 < stations.length; k++) {
      const a = ring(stations[k]), c = ring(stations[k + 1]);
      for (let f = 0; f < 4; f++) {
        const g = (f + 1) % 4;
        tri.push(...a[f], ...a[g], ...c[g], ...a[f], ...c[g], ...c[f]);
      }
    }
    const base = ring(stations[0]);
    tri.push(...base[0], ...base[2], ...base[1], ...base[0], ...base[3], ...base[2]);
    const blade = new THREE.BufferGeometry();
    blade.setAttribute('position', new THREE.Float32BufferAttribute(tri, 3));
    blade.computeVertexNormals();      // non-indexed: every facet keeps its own normal — a crisp bevel
    const bladeMesh = mesh(blade, steel, d);
    bladeMesh.name = 'blade';
    root.add(bladeMesh);
    root.add(mesh(mergeGeometries([partBox(0.03, 0.2, 0.03, 0, 0, 0.09)]), gunmetal, d));
    barrel(0.016, -0.1, 0.08, 0, new THREE.MeshStandardMaterial({ color: 0x3b2416, roughness: 0.8 }));
    const pommel = mesh(new THREE.SphereGeometry(0.025, 10, 8), gunmetal, d);
    pommel.position.z = -0.11;
    root.add(pommel);
    muzzle.position.set(0, 0, 0.92);
  } else if (kind === 'axe') {
    barrel(0.018, -0.15, 0.6, 0, wood);
    // The head: a flared bit on one side, a poll on the other.
    body([[0.5, 0.0], [0.62, 0.0], [0.66, 0.18], [0.46, 0.2], [0.52, 0.05]], 0.03, steel);
    muzzle.position.set(0, 0.1, 0.66);   // the leading edge of the bit
  } else {
    // Bow, held upright: two limbs sweeping forward from a wrapped grip at the origin, 1.5 m tip to tip,
    // the string 0.2 m behind the grip at rest (the brace height). Each limb pivots at the grip, so a draw
    // bends both back; the string is two segments meeting at the nock, and the arrow rides on it.
    const R = 1.5, half = 0.75, brace = 0.2, DRAW = 0.55, lean = 0.13;
    const sweep = Math.asin(half / R);
    const limbs: THREE.Group[] = [];
    const tips: THREE.Vector3[] = [];
    for (const side of [1, -1]) {
      const pts: THREE.Vector3[] = [];
      for (let i = 0; i <= 8; i++) {
        const a = 0.04 + ((sweep - 0.04) * i) / 8;
        pts.push(new THREE.Vector3(0, side * (R * Math.sin(a) - 0.06), -(R - R * Math.cos(a))));
      }
      const limb = new THREE.Group();
      limb.position.y = side * 0.06;
      limb.add(mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), real ? 24 : 8, 0.014, real ? 8 : 5), wood, d));
      root.add(limb);
      limbs.push(limb);
      tips.push(pts[pts.length - 1].clone());
    }
    const grip = mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.14, real ? 10 : 6), new THREE.MeshStandardMaterial({ color: 0x3b2416, roughness: 0.85 }), d);
    root.add(grip);
    const cord = new THREE.MeshStandardMaterial({ color: 0xe8e2d0, roughness: 0.6 });
    const strings = [0, 1].map(() => { const s = mesh(new THREE.CylinderGeometry(0.0025, 0.0025, 1, 4), cord, d); root.add(s); return s; });
    // The arrow: shaft, head and fletching, its nock end at the group's origin, pointing +Z.
    const arrow = new THREE.Group();
    const shaft = mesh(new THREE.CylinderGeometry(0.004, 0.004, 0.72, real ? 6 : 4), wood, d);
    shaft.rotation.x = Math.PI / 2; shaft.position.z = 0.36;
    const head = mesh(new THREE.ConeGeometry(0.01, 0.04, real ? 6 : 4), steel, d);
    head.rotation.x = Math.PI / 2; head.position.z = 0.74;
    arrow.add(shaft, head);
    for (let k = 0; k < 3; k++) {
      const vane = mesh(new THREE.BoxGeometry(0.001, 0.014, 0.08), new THREE.MeshStandardMaterial({ color: 0xc0392b, roughness: 0.7 }), d);
      const a = (k * Math.PI * 2) / 3;
      vane.position.set(Math.sin(a) * 0.009, Math.cos(a) * 0.009, 0.07);
      vane.rotation.z = -a;
      arrow.add(vane);
    }
    root.add(arrow);
    const up = new THREE.Vector3(0, 1, 0), tip = new THREE.Vector3(), nock = new THREE.Vector3(), seg = new THREE.Vector3();
    const setDraw = (amount: number) => {
      const t = Math.max(0, Math.min(1, amount));
      const nockZ = -brace - DRAW * t;
      nock.set(0, 0, nockZ);
      limbs.forEach((limb, k) => {
        const side = k === 0 ? 1 : -1;
        limb.rotation.x = -side * lean * t;
        tip.copy(tips[k]).applyEuler(limb.rotation).add(limb.position);
        seg.subVectors(nock, tip);
        const s = strings[k];
        s.position.copy(tip).addScaledVector(seg, 0.5);
        s.scale.y = seg.length();
        s.quaternion.setFromUnitVectors(up, seg.normalize());
      });
      arrow.visible = t > 0.02;
      arrow.position.z = nockZ;
    };
    setDraw(0);
    muzzle.position.set(0, 0.02, 0.03);   // the arrow rest, just above the grip
    root.add(muzzle);
    return { root, muzzle, kind, setDraw };
  }
  root.add(muzzle);
  return { root, muzzle, kind };
}

// ── TRAFFIC ──────────────────────────────────────────────────────────────────────────────────────
export type TrafficKind = 'car' | 'auto' | 'bus' | 'truck' | 'tractor';

export interface TrafficOptions extends BaseOpts {
  /** The road it runs on — createRoad's own length and width. Lanes are its two halves. */
  road?: { length?: number; width?: number };
  count?: number;
  kinds?: TrafficKind[];
  /** Multiplies every vehicle's cruising speed. */
  speed?: number;
}

export interface TrafficVehicle {
  object: THREE.Group;
  kind: TrafficKind;
  /** +1 drives toward +Z in the +X lane; −1 drives toward −Z in the −X lane (India keeps LEFT). */
  dir: 1 | -1;
  speed: number;
  cruise: number;
  length: number;
}

export interface Traffic {
  root: THREE.Group;
  vehicles: TrafficVehicle[];
  /**
   * Advance the traffic. \`avoid\` is what it must never drive into — the player, the player's car: a
   * vehicle with one of them ahead in its lane slows and stops behind it.
   */
  update: (dt: number, avoid?: THREE.Object3D[]) => void;
}

/** City cruising speeds, m/s (a car ≈ 47 km/h, a tractor ≈ 22). */
export const TRAFFIC_CRUISE: Readonly<Record<TrafficKind, number>> = { car: 13, auto: 9, bus: 10, truck: 9, tractor: 6 };
/** Gap kept to the vehicle ahead: a standstill margin plus a time headway. */
export const TRAFFIC_GAP = { standstill: 2.5, headway: 1.2 } as const;

/**
 * LIVE TRAFFIC on a road — what makes a driving or city game feel inhabited rather than staged. Vehicles
 * keep LEFT (India), cruise at their own kind's speed, keep a safe time-gap to whatever is ahead in their
 * lane (so a car behind a tractor slows to the tractor's pace instead of driving through it), stop for
 * the player, and loop round at the road's end without spawning into one another. Same seed, same traffic.
 */
export function createTraffic(options: TrafficOptions = {}): Traffic {
  const d = tier(options);
  const L = options.road?.length ?? 300;
  const W = options.road?.width ?? 8;
  const count = Math.max(1, Math.round(options.count ?? 8));
  const kinds = options.kinds && options.kinds.length ? options.kinds : (['car', 'auto', 'bus', 'truck', 'car', 'auto', 'tractor', 'car'] as TrafficKind[]);
  const pace = options.speed ?? 1;
  const rand = rng(options.seed ?? 7);
  const root = new THREE.Group();
  const paints = [0xb42b2b, 0x1d4ed8, 0xf3f4f6, 0x111827, 0x9ca3af, 0x0f766e];
  const build = (k: TrafficKind): THREE.Group => {
    if (k === 'auto') return createAutoRickshaw({ detail: d, livery: rand() < 0.5 ? 'delhi' : 'mumbai' });
    if (k === 'bus') return createBus({ detail: d });
    if (k === 'truck') return createTruck({ detail: d });
    if (k === 'tractor') return createTractor({ detail: d });
    return createCar({ detail: d, color: paints[Math.floor(rand() * paints.length)] });
  };
  const lengthOf = (o: THREE.Object3D) => { o.updateMatrixWorld(true); return new THREE.Box3().setFromObject(o).getSize(new THREE.Vector3()).z; };

  const vehicles: TrafficVehicle[] = [];
  const perLane: Record<string, number> = { '1': 0, '-1': 0 };
  for (let i = 0; i < count; i++) {
    const kind = kinds[i % kinds.length];
    const dir: 1 | -1 = i % 2 === 0 ? 1 : -1;
    const object = build(kind);
    const length = lengthOf(object);
    const cruise = TRAFFIC_CRUISE[kind] * pace * (0.88 + rand() * 0.24);
    vehicles.push({ object, kind, dir, speed: cruise, cruise, length });
    perLane[String(dir)] += 1;
  }
  // Spread each lane's vehicles evenly along the road, so the first frame has no pile-up.
  const placed: Record<string, number> = { '1': 0, '-1': 0 };
  for (const v of vehicles) {
    const n = perLane[String(v.dir)];
    const k = placed[String(v.dir)]++;
    const along = -L / 2 + ((k + 0.5) / n) * L;
    v.object.position.set(v.dir * (W / 4), ROAD_SURFACE_Y, along * v.dir);
    v.object.rotation.y = v.dir === 1 ? 0 : Math.PI;
    root.add(v.object);
  }
  root.userData.ground = false;   // each vehicle is grounded on its own, below — not the group's origin
  // ON the road surface wherever the road climbs, not at a flat ROAD_SURFACE_Y under the hills.
  const settle = (o: THREE.Object3D) => {
    const lowest = o.userData.nbBody === true ? localLowestY(o) : 0;
    if (!getGround()) { o.position.y = restOriginY(ROAD_SURFACE_Y, lowest, 0); return; }
    root.updateMatrixWorld(true);
    const w = o.getWorldPosition(new THREE.Vector3());
    o.position.y += restOriginY(groundHeightAt(w.x, w.z), lowest, 0) - w.y;
  };
  for (const v of vehicles) settle(v.object);

  /** Distance along v's direction of travel from v's nose to the nearest obstacle's tail in its lane. */
  const gapAhead = (v: TrafficVehicle, avoid: THREE.Object3D[]): { gap: number; speed: number } => {
    let best = Infinity, bestSpeed = 0;
    const s = v.object.position.z * v.dir;
    for (const o of vehicles) {
      if (o === v || o.dir !== v.dir) continue;
      let ahead = o.object.position.z * o.dir - s;
      if (ahead <= 0) ahead += L;                       // the lane loops: the leader may be round the end
      const gap = ahead - (v.length + o.length) / 2;
      if (gap < best) { best = gap; bestSpeed = o.speed; }
    }
    for (const a of avoid) {
      const p = a.position;
      if (Math.abs(p.x - v.object.position.x) > W / 4 + 0.6) continue;   // not in this lane
      const ahead = p.z * v.dir - s;
      if (ahead <= 0 || ahead > 60) continue;
      const gap = ahead - v.length / 2 - 0.8;
      if (gap < best) { best = gap; bestSpeed = 0; }
    }
    return { gap: best, speed: bestSpeed };
  };

  const update = (dt: number, avoid: THREE.Object3D[] = []) => {
    const step = Math.min(0.1, Math.max(0, dt));
    for (const v of vehicles) {
      const { gap, speed: leaderSpeed } = gapAhead(v, avoid);
      const wanted = TRAFFIC_GAP.standstill + v.speed * TRAFFIC_GAP.headway;
      let target = v.cruise;
      if (gap < wanted) {
        // Match the leader's pace, scaled down the tighter the gap gets; stop at the standstill margin.
        const room = Math.max(0, (gap - TRAFFIC_GAP.standstill) / Math.max(0.1, wanted - TRAFFIC_GAP.standstill));
        target = Math.min(v.cruise, leaderSpeed + (v.cruise - leaderSpeed) * room * 0.5) * Math.min(1, room + 0.2);
        if (gap <= TRAFFIC_GAP.standstill * 0.5) target = 0;
      }
      const accel = target > v.speed ? 2.5 : 7;          // gentle away, firm braking
      v.speed += Math.sign(target - v.speed) * Math.min(Math.abs(target - v.speed), accel * step);
      // Never move further than the room there is: two vehicles can never overlap, whatever the step.
      const move = Math.min(v.speed * step, Math.max(0, gap - 0.3));
      if (move < v.speed * step) v.speed = move / Math.max(1e-6, step);
      v.object.position.z += move * v.dir;
      // Round the end of the road, back on at the start of its own lane.
      const along = v.object.position.z * v.dir;
      if (along > L / 2) v.object.position.z = (along - L) * v.dir;
      settle(v.object);
      rollWheels(v.object, v.speed, step);
    }
  };

  return { root, vehicles, update };
}

// ── DRIVING ──────────────────────────────────────────────────────────────────────────────────────
/**
 * THE ONE FORWARD. Every model in this file — car, motorcycle, bicycle, animal, house — faces its local
 * +Z (headlights, handlebars, head and front door are all on +Z). Drive, aim and place by THIS, and put
 * the camera behind it with CameraRig.follow(). Want a car to drive "into the screen" (−Z)? Turn it:
 * car.rotation.y = Math.PI — never mirror a model or flip a control to fake it.
 */
export const MODEL_FORWARD = new THREE.Vector3(0, 0, 1);

/**
 * WHAT A CAMERA NEEDS TO KNOW ABOUT A VEHICLE IS THAT IT IS ONE. createVehicleState() and driveVehicle()
 * record every object they are handed, keyed by that object's own position vector — so a camera given
 * the car OR \`car.position\` can tell it is framing something with a front (camera.ts,
 * CameraRig.update), and the game shell can tell that the game drives a vehicle (Game.ts) — without the
 * game having to remember to say so.
 *
 * 🔴 WHY (admin 2026-10-11, build 46e2d74b: "racing game me car ulti chal rahi hai" — the player's car
 * showed its HEADLIGHTS, and LEFT turned it RIGHT; "every game built now does this"). Those are ONE
 * defect. Every model faces +Z; the rig's resting offset sits at +Z of its target, which is IN FRONT of a
 * +Z car, and seen face-on the driver's left is the screen's right — so steering that is correct reads
 * as mirrored. The 2026-10-05 fix made the right camera AVAILABLE (follow, ctx.follow) but left the wrong
 * one the DEFAULT: every path that forgot the opt-in call — the 'chase' kind through update(), the
 * shell without ctx.follow, the kit's own examples — still framed the car from the front. Recording the
 * vehicle here is what lets the default itself be right.
 */
const vehicleByPosition = new WeakMap<THREE.Vector3, THREE.Object3D>();
/** Told about each vehicle, with the axis it was driven by (null when it was only given a state). */
export type VehicleListener = (vehicle: THREE.Object3D, axis: { x: number; y: number } | null) => void;
let vehicleListener: VehicleListener | null = null;

function noteVehicle(vehicle: THREE.Object3D, axis: { x: number; y: number } | null): void {
  if (vehicleByPosition.get(vehicle.position) !== vehicle) vehicleByPosition.set(vehicle.position, vehicle);
  markVehicleBody(vehicle);   // a hand-built car the game drives is an obstacle for other cars too
  vehicleListener?.(vehicle, axis);
}

/** The vehicle whose LIVE position vector this is (\`car.position\` → car), or null — a clone is not it. */
export function vehicleAt(position: THREE.Vector3): THREE.Object3D | null {
  return vehicleByPosition.get(position) ?? null;
}

/** Has createVehicleState() or driveVehicle() been handed this object? */
export function isVehicle(object: THREE.Object3D): boolean {
  return vehicleByPosition.get(object.position) === object;
}

/**
 * Run \`fn\`, telling \`listener\` about every vehicle createVehicleState() / driveVehicle() is handed while
 * it runs, and the axis driveVehicle() drove it with. The game shell wraps the game's setup() and
 * update() in this, so it knows which vehicle the PLAYER drives (the one driven by its own input) without
 * being told. Nested calls restore the outer listener.
 */
export function watchVehicles<T>(listener: VehicleListener, fn: () => T): T {
  const outer = vehicleListener;
  vehicleListener = listener;
  try { return fn(); } finally { vehicleListener = outer; }
}

export interface VehicleTuning {
  /** Top speed, m/s (≈ 25 = 90 km/h). */
  maxSpeed?: number;
  reverseSpeed?: number;
  /** Acceleration, m/s². */
  accel?: number;
  brake?: number;
  /** Fraction of speed lost per second when coasting. */
  drag?: number;
  /** Turn rate at full lock, radians per second. */
  steerRate?: number;
  /** Speed at start. NOT zero: a racing/driving game whose car sits still reads as broken. */
  startSpeed?: number;
  /**
   * The ground to drive on: a height function, or false for none (a boat, a plane, a track you place
   * yourself). Default: the last createTerrain(), so a car follows the hills with no extra call.
   */
  ground?: ((x: number, z: number) => number) | false;
  /** Height of the model's origin above the ground (createCar's origin is at the tyres: default 0). */
  rideHeight?: number;
  /** Wheelbase and track used to read the slope under the car (pitch and roll), metres. */
  length?: number;
  width?: number;
}
export interface VehicleState {
  speed: number; heading: number; pitch?: number; roll?: number;
  /** The direction the car is actually MOVING; it lags the nose while drifting. */
  course?: number;
  /** The angle between the nose and the direction of travel (radians) — the size of the drift. */
  slip?: number;
  drifting?: boolean;
}

// 🏁 DRIFT (admin 2026-11-19: "attack, ya dript … action hota hua dikhata nahi"). The shell tells the kit whether the
// player holds Drift (Space, or the Drift touch button) and which axis objects are the player's, so the player's car
// drifts without a line of game code; a game can also pass { drift } to driveVehicle for any car.
let driftHeld = false;
const playerAxes = new WeakSet<object>();
const driftListeners = new Set<(at: THREE.Vector3, vehicle: THREE.Object3D) => void>();
/** The shell sets this every step from the 'drift' action. */
export function setDriftInput(held: boolean): void { driftHeld = held; }
/** The shell marks every axis object ctx.input.axis() hands out, so the player's car is known. */
export function notePlayerAxis(axis: object): void { playerAxes.add(axis); }
/** Hear a drifting car (about 16 times a second, at its rear wheels) — the shell puts tyre smoke there. */
export function onVehicleDrift(handler: (at: THREE.Vector3, vehicle: THREE.Object3D) => void): () => void {
  driftListeners.add(handler);
  return () => { driftListeners.delete(handler); };
}

/**
 * Put a vehicle ON the ground under it: y follows the surface with a soft suspension on the way DOWN
 * (never below it on the way up — a car does not sink into a hill), and the body pitches and rolls to
 * the slope read under its four corners. Returns the new pitch and roll, or null with no ground.
 */
export function settleOnGround(
  vehicle: THREE.Object3D,
  heading: number,
  dt: number,
  tuning: VehicleTuning = {},
  prev: { pitch?: number; roll?: number } = {},
): { pitch: number; roll: number } | null {
  if (tuning.ground === undefined) syncGround();
  const ground = tuning.ground === false ? null : (tuning.ground ?? getGround());
  if (!ground) return null;
  // The ground already IS the asphalt (or rail top) on a corridor, so the tyres sit ON it: 0.
  const ride = tuning.rideHeight ?? 0;
  const lowest = vehicle.userData.nbBody === true ? localLowestY(vehicle) : 0;
  const L = (tuning.length ?? 2.6) / 2, W = (tuning.width ?? 1.6) / 2;
  // World position, not the local one. A car parented to a town outside the main map has local x,z near 0,
  // which is the MAIN map's ground — the car then floats or sinks in that town.
  vehicle.updateWorldMatrix(true, false);
  const world = vehicle.getWorldPosition(new THREE.Vector3());
  const x = world.x, z = world.z;
  const fx = Math.sin(heading), fz = Math.cos(heading);   // the nose (+Z of the model)
  const lx = Math.cos(heading), lz = -Math.sin(heading);  // the driver's left (+X of the model)
  const fl = ground(x + fx * L + lx * W, z + fz * L + lz * W), fr = ground(x + fx * L - lx * W, z + fz * L - lz * W);
  const bl = ground(x - fx * L + lx * W, z - fz * L + lz * W), br = ground(x - fx * L - lx * W, z - fz * L - lz * W);
  const hF = (fl + fr) / 2, hB = (bl + br) / 2, hLft = (fl + bl) / 2, hRgt = (fr + br) / 2;
  const floor = restOriginY(Math.max(ground(x, z), (hF + hB) / 2), lowest, ride);
  const k = 1 - Math.exp(-14 * Math.max(0, dt));
  // Up is instant (the tyres are ON the surface); down is sprung — never below the floor.
  const y = world.y;
  const next = y <= floor ? floor : Math.max(floor, y + (floor - y) * k);
  world.y = next;
  const parent = vehicle.parent;
  if (parent) { parent.updateWorldMatrix(true, false); parent.worldToLocal(world); vehicle.position.y = world.y; }
  else vehicle.position.y = next;
  // Positive rotation.x tips +Z DOWN: a nose higher than the tail is a NEGATIVE pitch.
  const pitchT = Math.atan2(hB - hF, 2 * L);
  // Positive rotation.z lifts +X (the driver's left): left side higher is a POSITIVE roll.
  const rollT = Math.atan2(hLft - hRgt, 2 * W);
  const p0 = prev.pitch ?? pitchT, r0 = prev.roll ?? rollT;
  const pitch = p0 + (pitchT - p0) * k;
  const roll = r0 + (rollT - r0) * k;
  vehicle.rotation.order = 'YXZ';   // heading first, then the slope — pitch is about the CAR's own axis
  vehicle.rotation.x = pitch;
  vehicle.rotation.z = roll;
  return { pitch, roll };
}

/**
 * The vehicle's state, starting from where the model already points (its rotation.y). It also marks the
 * object as a vehicle, so every camera frames it from BEHIND from the very first frame — including a
 * start screen where the game has not begun driving it yet.
 */
export function createVehicleState(vehicle: THREE.Object3D, tuning: VehicleTuning = {}): VehicleState {
  assertVehicle(vehicle, 'createVehicleState');
  noteVehicle(vehicle, null);
  const heading = vehicle.rotation.y;
  // Start ON the ground, wherever the game put it (a car born at y = 0.03 on a 4 m hill is inside it).
  const slope = settleOnGround(vehicle, heading, 1, tuning);
  const state: VehicleState = { speed: tuning.startSpeed ?? 5, heading, ...(slope ?? {}) };
  issuedStates.add(state);
  heldState.set(vehicle, { state, lastForeign: null });
  return state;
}

/**
 * 🔴 THE CAR KEEPS ITS OWN STATE (autopsy 8701aaa1 / 7aa2fe7c / c71e56de, 2026-11-02; admin: "jab bhi koi
 * vehicle game banaya jaye, to vehicle chalni chahiye — 50% vehicles chalti hi nahi hai").
 *
 * driveVehicle used to be a pure function: speed only grew if the game wrote the result back into a
 * variable that outlived the frame. Every way of getting that wrong froze the car, silently:
 *   • the return value discarded — driveVehicle(car, drive, axis, dt) with no "drive =";
 *   • a fresh state every frame — "const s = (ctx as any).vehicleState || { speed: 0, heading: 0 }" (the
 *     reported build: speed went 0 → 0.15 → back to 0, so the car crept a few millimetres and stopped);
 *   • no state at all — driveVehicle(car, undefined, …) threw "reading 'speed'" every frame.
 * Now the kit holds each vehicle's state. The state object the game passes is UPDATED IN PLACE and
 * returned, so a discarded return still accumulates; a missing state uses the vehicle's own; and a
 * literal re-made with the same values frame after frame (which can only be a lost state) is replaced
 * by the vehicle's own. A state the game sets ONCE (a respawn, a crash stop) is still obeyed.
 */
const issuedStates = new WeakSet<object>();
const heldState = new WeakMap<THREE.Object3D, { state: VehicleState; lastForeign: { speed: number; heading: number } | null }>();
const warnedNoState = new WeakSet<THREE.Object3D>();

function assertVehicle(vehicle: unknown, fn: string): asserts vehicle is THREE.Object3D {
  const v = vehicle as THREE.Object3D | null | undefined;
  if (!v || !v.position || !v.rotation) {
    // A clear, actionable error instead of "Cannot read properties of undefined (reading 'rotation')".
    throw new Error(fn + '() was given no vehicle (got ' + String(vehicle) + '). Keep the car in a variable '
      + 'declared OUTSIDE setup() — "let car; let drive;" next to the game — set it in setup() and use it in update().');
  }
}

/** The state to drive from this frame — see the block above. */
function resolveState(vehicle: THREE.Object3D, state: VehicleState | null | undefined, tuning: VehicleTuning): VehicleState {
  const held = heldState.get(vehicle);
  if (state && typeof state === 'object' && issuedStates.has(state)) {
    if (held) { held.state = state; held.lastForeign = null; } else heldState.set(vehicle, { state, lastForeign: null });
    return state;
  }
  if (!state || typeof state !== 'object' || typeof state.speed !== 'number' || typeof state.heading !== 'number') {
    if (!warnedNoState.has(vehicle)) {
      warnedNoState.add(vehicle);
      console.warn('driveVehicle() was given no vehicle state — driving from the state the car already has. Write "drive = driveVehicle(car, drive, ctx.input.axis(), dt)" with "let drive = createVehicleState(car)" outside update().');
    }
    if (held) return held.state;
    return createVehicleState(vehicle, tuning);
  }
  // A state the kit never handed out. The same values as the last one, frame after frame, is a state
  // re-made from scratch every frame (it never remembers what the kit returned): drive from the car's own.
  const prev = held?.lastForeign;
  const remade = !!held && !!prev && prev.speed === state.speed && prev.heading === state.heading;
  const snapshot = { speed: state.speed, heading: state.heading };
  if (remade && held) { held.lastForeign = snapshot; return held.state; }
  // Otherwise the game set it on purpose (a respawn, a crash stop): obey it, and keep it from now on.
  issuedStates.add(state);
  heldState.set(vehicle, { state, lastForeign: snapshot });
  return state;
}

const vehicleBounds = new WeakMap<THREE.Object3D, THREE.Box3>();

// 🚗 VEHICLES ARE OBSTACLES TO EACH OTHER (admin 2026-11-20 engine audit). The sweep below only ever saw SCENERY, and
// no vehicle model is scenery, so the player's car drove straight through a parked car, the traffic and every rival
// at full speed. Every vehicle the kit builds (and every model driveVehicle moves) is now an obstacle for the others.
const vehicleBodies = new Set<THREE.Object3D>();
const vehicleWasPlaced = new WeakSet<THREE.Object3D>();
/** Mark a model as a vehicle body: other vehicles stop at it. The kit's vehicle factories do this themselves. */
export function markVehicleBody<T extends THREE.Object3D>(vehicle: T): T {
  vehicle.userData.nbBody = true;
  vehicleBodies.add(vehicle);
  return vehicle;
}

/** Meshes of vehicles currently in this scene. Bullets stop on them; the vehicle's own sweep still ignores itself. */
export function vehicleBulletMeshes(scene: THREE.Object3D): THREE.Mesh[] {
  const meshes: THREE.Mesh[] = [];
  for (const vehicle of vehicleBodies) {
    let inScene = false;
    for (let node: THREE.Object3D | null = vehicle; node; node = node.parent) if (node === scene) inScene = true;
    if (!inScene) continue;
    vehicle.traverse((object) => { const mesh = object as THREE.Mesh; if (mesh.isMesh) meshes.push(mesh); });
  }
  return meshes;
}

function carries(outer: THREE.Object3D, inner: THREE.Object3D): boolean {
  for (let o: THREE.Object3D | null = inner.parent; o; o = o.parent) if (o === outer) return true;
  return false;
}

/** The other vehicles in this vehicle's scene. One that has left its scene is forgotten (no leak). */
function otherVehicles(vehicle: THREE.Object3D, root: THREE.Object3D | null): THREE.Object3D[] {
  const out: THREE.Object3D[] = [];
  if (!root) return out;
  for (const other of vehicleBodies) {
    if (other === vehicle) continue;
    const r = collisionRoot(other);
    if (!r) { if (vehicleWasPlaced.has(other)) vehicleBodies.delete(other); continue; }
    vehicleWasPlaced.add(other);
    // A trailer this vehicle pulls, or the transporter carrying it, is not something it crashes into.
    if (r !== root || !other.visible || carries(other, vehicle) || carries(vehicle, other)) continue;
    out.push(other);
  }
  return out;
}

/** The vehicle as three capsules side by side, in world space — the same body for the sweep and for other cars. */
function vehicleCapsules(vehicle: THREE.Object3D, tuning: VehicleTuning): Capsule[] {
  let bounds = vehicleBounds.get(vehicle);
  if (!bounds) {
    bounds = colliderLocalBounds(vehicle);
    if (!bounds.isEmpty()) vehicleBounds.set(vehicle, bounds);
  }
  const size = bounds.getSize(new THREE.Vector3());
  const center = bounds.getCenter(new THREE.Vector3());
  if (bounds.isEmpty()) {
    size.set(tuning.width ?? 1.6, 1.4, tuning.length ?? 2.6);
    center.y = size.y / 2;
  }
  const scale = vehicle.getWorldScale(new THREE.Vector3());
  const sx = Math.max(0.001, Math.abs(scale.x));
  const sz = Math.max(0.001, Math.abs(scale.z));
  const radius = Math.max(0.05, Math.min(size.x * sx / 3, size.y * Math.abs(scale.y) / 2));
  const side = Math.max(0, size.x / 2 - radius / sx);
  const end = Math.max(0, size.z / 2 - radius / sz);
  return [-side, 0, side].map((x) => new Capsule(
    new THREE.Vector3(center.x + x, center.y, center.z - end).applyMatrix4(vehicle.matrixWorld),
    new THREE.Vector3(center.x + x, center.y, center.z + end).applyMatrix4(vehicle.matrixWorld),
    radius,
  ));
}

/** Closest distance between segments p1-q1 and p2-q2. */
function segmentDistance(p1: THREE.Vector3, q1: THREE.Vector3, p2: THREE.Vector3, q2: THREE.Vector3): number {
  const d1 = q1.clone().sub(p1), d2 = q2.clone().sub(p2), r = p1.clone().sub(p2);
  const a = d1.dot(d1), e = d2.dot(d2), f = d2.dot(r);
  let s = 0, t = 0;
  if (a <= 1e-12 && e <= 1e-12) return r.length();
  if (a <= 1e-12) t = Math.min(1, Math.max(0, f / e));
  else {
    const c = d1.dot(r);
    if (e <= 1e-12) s = Math.min(1, Math.max(0, -c / a));
    else {
      const b = d1.dot(d2), denom = a * e - b * b;
      s = denom > 1e-12 ? Math.min(1, Math.max(0, (b * f - c * e) / denom)) : 0;
      t = (b * s + f) / e;
      if (t < 0) { t = 0; s = Math.min(1, Math.max(0, -c / a)); }
      else if (t > 1) { t = 1; s = Math.min(1, Math.max(0, (b - c) / a)); }
    }
  }
  return p1.clone().addScaledVector(d1, s).distanceTo(p2.clone().addScaledVector(d2, t));
}

/** How far apart two capsule bodies are (negative = overlapping), with the first one moved by offset. */
function bodyGap(a: readonly Capsule[], offset: THREE.Vector3, b: readonly Capsule[]): number {
  let gap = Infinity;
  for (const ca of a) {
    const s = ca.start.clone().add(offset), e = ca.end.clone().add(offset);
    for (const cb of b) gap = Math.min(gap, segmentDistance(s, e, cb.start, cb.end) - ca.radius - cb.radius);
  }
  return gap;
}

/** The fraction of movement this body can make before touching another vehicle (1 = free). */
function vehicleFraction(bodies: readonly Capsule[], movement: THREE.Vector3, others: readonly THREE.Object3D[]): number {
  if (!others.length || !bodies.length) return 1;
  const reach = movement.length() + Math.max(...bodies.map((c) => c.start.distanceTo(c.end) / 2 + c.radius)) * 2 + 8;
  const centre = bodies[1 % bodies.length].getCenter(new THREE.Vector3());
  const near = others.filter((o) => o.getWorldPosition(new THREE.Vector3()).distanceTo(centre) < reach + 12)
    .map((o) => vehicleCapsules(o, {}));
  if (!near.length) return 1;
  const gap = (t: number) => Math.min(...near.map((b) => bodyGap(bodies, movement.clone().multiplyScalar(t), b)));
  if (gap(1) > 0) return 1;
  const start = gap(0);
  // Already touching (a rival that placed itself into this car, a car spawned against another): any move that does
  // not push further in is allowed — backing away, or driving out alongside — so two cars can never lock together.
  if (start <= 0) return gap(1) >= start - 1e-6 ? 1 : 0;
  let lo = 0, hi = 1;
  for (let i = 0; i < 12; i++) { const mid = (lo + hi) / 2; if (gap(mid) > 0) lo = mid; else hi = mid; }
  return lo;
}

/** Sweep the whole vehicle, including its nose and tail, against scenery AND other vehicles in its own scene. */
function vehicleTravel(vehicle: THREE.Object3D, movement: THREE.Vector3, tuning: VehicleTuning): number {
  if (movement.lengthSq() === 0) return 1;
  const root = collisionRoot(vehicle);
  const colliders = worldColliders(root, [], vehicle, false);
  const others = otherVehicles(vehicle, root);
  if (!colliders.length && !others.length) return 1;
  const bodies = vehicleCapsules(vehicle, tuning);
  const worldMovement = movement.clone();
  if (vehicle.parent) {
    const parent = vehicle.parent.matrixWorld;
    worldMovement.applyMatrix4(parent).sub(new THREE.Vector3().setFromMatrixPosition(parent));
  }
  const scenery = colliders.length ? sweepWorldCapsules(bodies, worldMovement, colliders) : 1;
  return Math.min(scenery, vehicleFraction(bodies, worldMovement, others));
}

/** Told about every crash: where (the nose), which vehicle, and how much speed it lost (m/s). */
export type VehicleCrashListener = (at: THREE.Vector3, vehicle: THREE.Object3D, impact: number) => void;
const crashListeners = new Set<VehicleCrashListener>();
/** Hear a vehicle crash into a wall or another vehicle (losing more than 3 m/s at once). The shell makes it felt. */
export function onVehicleCrash(handler: VehicleCrashListener): () => void {
  crashListeners.add(handler);
  return () => { crashListeners.delete(handler); };
}

/**
 * Drive a vehicle from the RAW input axis — \`input.axis()\` exactly as the runtime gives it — so the
 * signs are decided here, once, and cannot be got wrong in a game:
 *   • up / W (axis.y = −1) → accelerate TOWARD THE FRONT (+Z of the model); down / S brakes, then reverses;
 *   • left / A (axis.x = −1) → turn to the DRIVER'S left; right / D → the driver's right — which, with
 *     the camera behind (CameraRig.follow), is also the left and right of the SCREEN.
 * Steering follows the direction of travel, so reversing steers like a real car, and it fades in with
 * speed, so a parked car does not spin on the spot. Wheels roll if the model has them (createCar).
 *
 * 🔴 WHY THIS EXISTS (admin 2026-10-05, "button ulte kaam karte hai"): the runtime's up key is −1, and a
 * game that used axis.y as throttle drove BACKWARDS on W; with the camera in front of the car on top of
 * that, every control felt mirrored. Call this; never hand-write a car's movement.
 */
export function driveVehicle(
  vehicle: THREE.Object3D,
  state: VehicleState,
  axis: { x: number; y: number },
  dt: number,
  tuning: VehicleTuning = {},
  controls: { drift?: boolean } = {},
): VehicleState {
  assertVehicle(vehicle, 'driveVehicle');
  state = resolveState(vehicle, state, tuning);
  const maxSpeed = tuning.maxSpeed ?? 25;
  const reverseSpeed = tuning.reverseSpeed ?? 6;
  const accel = tuning.accel ?? 9;
  const brake = tuning.brake ?? 18;
  const drag = tuning.drag ?? 0.35;
  const steerRate = tuning.steerRate ?? 1.6;

  const throttle = -axis.y; // up is −1 in the runtime; here up means "go forward"
  let speed = state.speed;
  if (throttle > 0.05) {
    speed += accel * throttle * dt;
  } else if (throttle < -0.05) {
    if (speed > 0.5) speed -= brake * -throttle * dt;            // braking first…
    else speed -= accel * 0.6 * -throttle * dt;                   // …then reversing
  } else {
    speed -= speed * drag * dt;                                   // coasting
  }
  speed = Math.max(-reverseSpeed, Math.min(maxSpeed, speed));

  // Positive rotation.y turns +Z toward +X, the DRIVER'S LEFT — so a right turn lowers the heading.
  const grip = Math.min(1, Math.abs(speed) / 4);
  // DRIFTING: the nose turns faster than the car can follow, so the car slides sideways along its old course and
  // scrubs speed. Only at speed and going forward — a parked car does not drift.
  const drifting = (controls.drift ?? (playerAxes.has(axis) && driftHeld)) && speed > 6;
  const heading = state.heading - axis.x * steerRate * (drifting ? 1.9 : 1) * grip * Math.sign(speed) * dt;
  let course = state.course ?? heading;
  const lag = Math.atan2(Math.sin(heading - course), Math.cos(heading - course));
  course += lag * Math.min(1, (drifting ? 1.6 : 14) * dt);
  const slip = Math.atan2(Math.sin(heading - course), Math.cos(heading - course));
  if (drifting) speed -= speed * 0.22 * dt;

  vehicle.rotation.y = heading;
  const movement = new THREE.Vector3(Math.sin(course) * speed * dt, 0, Math.cos(course) * speed * dt);
  const travel = vehicleTravel(vehicle, movement, tuning);
  vehicle.position.x += movement.x * travel;
  vehicle.position.z += movement.z * travel;
  // 🧱 SLIDE, DO NOT STICK (admin 2026-11-20 engine audit): a car that clipped a wall at an angle used to stop dead
  // and stay glued to it. Now the part of the move that runs ALONG what it hit goes on, and keeps that share of the
  // speed; a head-on hit has nothing left to slide and stops, as before.
  let keep = 1;
  if (travel < 1) {
    const rest = movement.clone().multiplyScalar(1 - travel);
    const restLength = rest.length();
    vehicle.updateMatrixWorld(true);
    let best: THREE.Vector3 | null = null;
    for (const along of [new THREE.Vector3(rest.x, 0, 0), new THREE.Vector3(0, 0, rest.z)]) {
      if (along.lengthSq() < 1e-10) continue;
      const f = vehicleTravel(vehicle, along, tuning);
      if (f > 0 && (!best || along.length() * f > best.length())) best = along.multiplyScalar(f);
    }
    keep = best && restLength > 1e-9 ? best.length() / restLength : 0;
    if (keep < 0.15) keep = 0;
    else if (best) { vehicle.position.x += best.x; vehicle.position.z += best.z; }
  }
  // The speed lost at the moment of contact is paid ONCE; scraping along the same wall after that only rubs a little
  // off (otherwise the cut compounded every frame and a glancing hit still ended glued to the wall).
  const contact = vehicle.userData as { nbScraping?: boolean };
  if (keep > 0 && contact.nbScraping) keep = 1 - Math.min(0.5, 1.2 * dt);
  contact.nbScraping = travel < 1 && keep > 0;
  // 🔴 FOLLOW THE GROUND. This used to stop at x/z, so y stayed wherever the car was born and every
  // racing game drove into its first hill. settleOnGround reads the same heights the terrain is drawn from.
  const slope = settleOnGround(vehicle, heading, dt, tuning, state);
  rollWheels(vehicle, speed * travel, dt);   // every wheel of a car, a bike or a cycle — a no-op for a horse
  noteVehicle(vehicle, axis);
  // IN PLACE: the game's own state object now holds the new values, whether or not it keeps the return.
  const impact = Math.abs(speed) * (1 - keep);
  state.speed = travel < 1 ? speed * keep : speed;
  const crashClock = vehicle.userData as { nbCrashClock?: number };
  crashClock.nbCrashClock = Math.max(0, (crashClock.nbCrashClock ?? 0) - dt);
  if (travel < 1 && impact > 3 && crashClock.nbCrashClock === 0 && crashListeners.size > 0) {
    crashClock.nbCrashClock = 0.3;   // one crash, not one per frame while the bumper rests on the wall
    const nose = new THREE.Vector3(Math.sin(course), 0, Math.cos(course)).multiplyScalar(Math.sign(speed) * (tuning.length ?? 2.6) / 2);
    const at = vehicle.position.clone().add(nose).add(new THREE.Vector3(0, 0.6, 0));
    for (const listener of crashListeners) listener(at, vehicle, impact);
  }
  state.heading = heading;
  if (slope) { state.pitch = slope.pitch; state.roll = slope.roll; }
  // A slide is SEEN: the body leans to the outside of the slide, and smoke pours from the rear tyres.
  const lean = Math.max(-0.12, Math.min(0.12, -slip * 0.3));
  vehicle.rotation.order = 'YXZ';
  vehicle.rotation.z = (slope ? slope.roll : (state.roll ?? 0)) + lean;
  state.course = course;
  state.slip = slip;
  state.drifting = drifting && Math.abs(slip) > 0.08;
  if (state.drifting && driftListeners.size > 0) {
    const ud = vehicle.userData as { nbDriftClock?: number };
    ud.nbDriftClock = (ud.nbDriftClock ?? 0) + dt;
    if (ud.nbDriftClock >= 0.06) {
      ud.nbDriftClock = 0;
      const rear = new THREE.Vector3(0, 0.25, -(tuning.length ?? 2.6) / 2).applyAxisAngle(new THREE.Vector3(0, 1, 0), heading).add(vehicle.position);
      for (const listener of driftListeners) listener(rear, vehicle);
    }
  }
  return state;
}

// ── TREE ─────────────────────────────────────────────────────────────────────────────────────────
export interface TreeOptions extends BaseOpts { height?: number; leafColor?: number }

/**
 * A tree with a TAPERED, root-flared trunk and real recursive branches, with leaves in clusters at the
 * BRANCH ENDS.
 *
 * The classic AI tree is a cylinder with a green sphere on top, and the reason it looks wrong is not
 * detail — it is that real trunks taper and flare, and real leaves grow where the branches end.
 */
export function createTree(options: TreeOptions = {}): THREE.Group {
  const d = tier(options);
  const H = options.height ?? 6;
  const r = rng(options.seed ?? 7);
  const group = new THREE.Group();
  const barkMat = shared('bark', d, 0x6b5236, 2);
  const leafMat = d === 'real'
    ? new THREE.MeshStandardMaterial({ color: options.leafColor ?? 0x4c7a2e, roughness: 0.9, metalness: 0, side: THREE.DoubleSide })
    : new THREE.MeshStandardMaterial({ color: options.leafColor ?? 0x4c7a2e, roughness: 0.9, flatShading: true });

  const trunkH = H * 0.45;
  // Taper: the top radius is a third of the base. Root flare is the wider disc at the ground.
  const trunk = mesh(new THREE.CylinderGeometry(H * 0.026, H * 0.075, trunkH, d === 'real' ? 12 : 6), barkMat, d);
  trunk.position.y = trunkH / 2;
  group.add(markWorldCollider(trunk));
  if (d === 'real') {
    const flare = mesh(new THREE.CylinderGeometry(H * 0.075, H * 0.11, H * 0.06, 12), barkMat, d);
    flare.position.y = H * 0.03;
    group.add(markWorldCollider(flare));
  }

  const branches = d === 'real' ? 6 : 3;
  const leafGeo = d === 'real'
    ? new THREE.IcosahedronGeometry(H * 0.16, 1)
    : new THREE.IcosahedronGeometry(H * 0.2, 0);

  for (let i = 0; i < branches; i++) {
    const angle = (i / branches) * Math.PI * 2 + r() * 0.6;
    // Branches leave the trunk at 30-50 degrees, thinner than it, and higher ones are shorter.
    const t = 0.55 + (i / branches) * 0.4;
    const len = H * (0.32 - t * 0.12) * (0.8 + r() * 0.4);
    const lift = Math.PI / 2 - (0.55 + r() * 0.35);
    const b = mesh(new THREE.CylinderGeometry(H * 0.012, H * 0.024, len, d === 'real' ? 8 : 5), barkMat, d);
    const pivot = new THREE.Group();
    pivot.position.y = trunkH * t;
    pivot.rotation.y = angle;
    pivot.rotation.z = lift - Math.PI / 2;
    b.position.y = len / 2;
    pivot.add(b);
    // Leaves at the END of the branch, which is where they actually grow.
    const cluster = mesh(leafGeo.clone(), leafMat, d);
    cluster.scale.setScalar(0.7 + r() * 0.5);
    cluster.position.y = len * (d === 'real' ? 0.95 : 0.85);
    pivot.add(cluster);
    group.add(pivot);
  }
  // A crown so the canopy closes over the middle instead of leaving a bald trunk top.
  const crown = mesh(leafGeo.clone(), leafMat, d);
  crown.scale.setScalar(d === 'real' ? 1.25 : 1.5);
  crown.position.y = trunkH + H * 0.12;
  group.add(crown);
  return group;
}

// ── MOUNTAIN ─────────────────────────────────────────────────────────────────────────────────────
export interface MountainOptions extends BaseOpts { size?: number; height?: number; snow?: boolean }

/**
 * A mountain built by displacing a plane along RIDGES, with a snow line by altitude.
 *
 * A cone is not a mountain. What the eye reads is ridge lines running down from the peak and the
 * valleys between them, plus snow that starts at a height rather than being painted on the top.
 */
export function createMountain(options: MountainOptions = {}): THREE.Mesh {
  const d = tier(options);
  const size = options.size ?? 120;
  const H = options.height ?? 45;
  const seg = d === 'real' ? 96 : 32;
  const r = rng(options.seed ?? 31);
  const offsets = Array.from({ length: 8 }, () => r() * Math.PI * 2);

  const geo = new THREE.PlaneGeometry(size, size, seg, seg);
  geo.rotateX(-Math.PI / 2);
  const pos = geo.attributes.position as THREE.BufferAttribute;
  const colors = new Float32Array(pos.count * 3);
  const rock = new THREE.Color(0x6d6a63);
  const snow = new THREE.Color(0xf2f5f8);
  const grass = new THREE.Color(0x4a5c35);

  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), z = pos.getZ(i);
    const dist = Math.sqrt(x * x + z * z) / (size / 2);
    // A dome that falls off to nothing at the edge — no cliff at the boundary of the tile.
    const base = Math.max(0, 1 - dist) ** 1.7;
    const theta = Math.atan2(z, x);
    // RIDGES: several angular waves, each sharpened with abs() so they crease instead of rolling.
    let ridge = 0;
    for (let k = 0; k < (d === 'real' ? 5 : 2); k++) {
      ridge += (1 - Math.abs(Math.sin(theta * (2 + k * 1.7) + offsets[k]))) / (k + 1.6);
    }
    const detail = d === 'real' ? (Math.sin(x * 0.35 + offsets[5]) * Math.cos(z * 0.31 + offsets[6])) * 0.06 : 0;
    const y = H * base * (0.55 + ridge * 0.5) + H * detail * base;
    pos.setY(i, y);

    const alt = y / H;
    const c = options.snow !== false && alt > 0.62 ? snow : alt < 0.12 ? grass : rock;
    // Blend across the snow line rather than a hard edge, which is what makes it look painted on.
    const mix = options.snow !== false && alt > 0.5 && alt <= 0.62 ? (alt - 0.5) / 0.12 : 0;
    const col = mix > 0 ? rock.clone().lerp(snow, mix) : c;
    colors[i * 3] = col.r; colors[i * 3 + 1] = col.g; colors[i * 3 + 2] = col.b;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geo.computeVertexNormals();

  const mat = d === 'real'
    ? surfaceMaterial('stone', { repeat: 14 })
    : new THREE.MeshStandardMaterial({ roughness: 0.95, metalness: 0, flatShading: true });
  mat.vertexColors = true;
  const m = mesh(geo, mat, d);
  m.castShadow = false; // A whole mountain casting into the shadow map eats the resolution.
  return markWorldCollider(m);
}

// ── RIVER ────────────────────────────────────────────────────────────────────────────────────────
export interface RiverOptions extends BaseOpts { length?: number; width?: number }
export interface River { mesh: THREE.Mesh; update: (t: number) => void }

/**
 * A river that MOVES. Still water is the fastest way to make a scene look like a screenshot, so the
 * surface scrolls two normal-ish waves against each other and the material is transmissive.
 */
/** Mean water level above the ground plane. Waves never dip below ground (amplitude is 0.1 m). */
export const RIVER_SURFACE_Y = 0.14;

export function createRiver(options: RiverOptions = {}): River {
  const d = tier(options);
  const L = options.length ?? 200;
  const W = options.width ?? 14;
  const segL = d === 'real' ? 200 : 60;
  const geo = new THREE.PlaneGeometry(W, L, d === 'real' ? 12 : 4, segL);
  geo.rotateX(-Math.PI / 2);
  const pos = geo.attributes.position as THREE.BufferAttribute;
  const base = new Float32Array(pos.count * 2);
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), z = pos.getZ(i);
    base[i * 2] = x; base[i * 2 + 1] = z;
    // The course MEANDERS. A straight river is a canal, and the eye knows the difference.
    pos.setX(i, x + Math.sin(z * 0.03) * W * 0.9 + Math.sin(z * 0.011) * W * 1.6);
  }
  geo.computeVertexNormals();

  const mat = new THREE.MeshPhysicalMaterial({
    color: d === 'real' ? 0x2d5f74 : 0x2f6f8a,
    roughness: d === 'real' ? 0.08 : 0.3,
    metalness: 0,
    transmission: d === 'real' ? 0.65 : 0,
    thickness: 2.2,
    transparent: true,
    opacity: d === 'real' ? 0.82 : 0.9,
  });
  const m = new THREE.Mesh(geo, mat);
  m.receiveShadow = true;

  const update = (t: number) => {
    const p = m.geometry.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < p.count; i++) {
      const x = base[i * 2], z = base[i * 2 + 1];
      // Two waves at different speeds and angles — one wave reads as a flag, two read as water.
      // 🔴 Around RIVER_SURFACE_Y, never around 0. The waves used to swing ±10 cm through the ground's
      // own plane, so wherever a trough dipped under y = 0 the grass covered the water and the river
      // rendered as scattered blue scraps (seen in a real render, 2026-10-05 — the road's bug again).
      p.setY(i, RIVER_SURFACE_Y + Math.sin(z * 0.35 + t * 1.7) * 0.06 + Math.sin(x * 0.5 - t * 1.1) * 0.04);
    }
    p.needsUpdate = true;
    m.geometry.computeVertexNormals();
  };
  update(0);
  m.userData.ground = false;   // the water surface is placed by the river itself
  // Its meandering course is WATER: the one place groundScene() lets a thing go below the grass.
  addWater((x, z) => {
    const lz = z - m.position.z;
    if (Math.abs(lz) > L / 2) return false;
    const cx = m.position.x + Math.sin(lz * 0.03) * W * 0.9 + Math.sin(lz * 0.011) * W * 1.6;
    return Math.abs(x - cx) < W / 2;
  });
  return { mesh: m, update };
}

// ── DESERT ───────────────────────────────────────────────────────────────────────────────────────
export interface DesertOptions extends BaseOpts { size?: number }

/**
 * Dunes with a real wind shape: a long gentle windward slope and a SHORT STEEP slip face — sand
 * collapses at about 34 degrees, and that asymmetry is what separates a desert from bumpy ground.
 */
export function createDesert(options: DesertOptions = {}): THREE.Mesh {
  const d = tier(options);
  const size = options.size ?? 300;
  const seg = d === 'real' ? 128 : 40;
  const geo = new THREE.PlaneGeometry(size, size, seg, seg);
  geo.rotateX(-Math.PI / 2);
  const pos = geo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), z = pos.getZ(i);
    const wave = Math.sin(x * 0.045) * 0.5 + 0.5;
    // Skew the wave so its rise is long and its fall is short: the slip face.
    const skew = Math.pow(wave, 0.55);
    let y = skew * 5.5 + Math.sin(z * 0.02 + x * 0.01) * 1.8;
    if (d === 'real') y += Math.sin(x * 0.7 + z * 0.25) * 0.08; // wind ripples
    pos.setY(i, y);
  }
  geo.computeVertexNormals();
  const mat = d === 'real'
    ? surfaceMaterial('sand', { repeat: 30 })
    : new THREE.MeshStandardMaterial({ color: 0xd9b877, roughness: 0.95, metalness: 0 });
  const m = mesh(geo, mat, d);
  m.castShadow = false;
  return markWorldCollider(m, 'ground');
}

// ── ROAD ─────────────────────────────────────────────────────────────────────────────────────────
export interface RoadOptions extends BaseOpts {
  length?: number;
  width?: number;
  lanes?: number;
  /**
   * A CURVED road: control points [x, z] (or {x, z}) it passes through, smoothed into a spline. With
   * closed: true it is a circuit. The terrain is cut to it and it drapes on the hills like a straight one.
   */
  path?: Array<[number, number] | { x: number; z: number }>;
  closed?: boolean;
  /** An explicit height along the road (a designed hill, a ramp). Default: the smoothed land under it. */
  profile?: (s: number) => number;
  /** A bridge deck: the land under it drops this far below the road instead of being filled up to it. */
  valley?: number;
}

/**
 * How high the road's surface sits above the ground plane (y = 0). Place a vehicle's wheels on it.
 *
 * 🔴 IT USED TO BE 0, and that was the worst-looking bug in the whole layer: the asphalt sat in exactly
 * the same plane as the ground, so the depth buffer could not decide which was in front and the road
 * flickered into black zebra stripes over the grass the moment the camera moved (seen in a real render,
 * 2026-10-05). Three centimetres is invisible to a player and is many depth steps at any distance a game
 * draws. Markings sit above the asphalt the same way, never in its plane.
 */
export const ROAD_SURFACE_Y = 0.03;

/**
 * Asphalt with the markings that make it a road rather than a grey strip: a dashed centre line, solid
 * edge lines and kerbs on BOTH sides. \`real\` also adds the darker worn tracks where wheels actually run.
 */
export function createRoad(options: RoadOptions = {}): THREE.Group {
  if (options.path && options.path.length >= 2) return createCurvedRoad(options);
  const d = tier(options);
  const L = options.length ?? 300;
  const W = options.width ?? 8;
  const lanes = options.lanes ?? 2;
  const group = new THREE.Group();
  // 🔴 SEGMENTED, so it can bend over a hill: one vertex row every 2 m along the road.
  const seg = Math.max(1, Math.ceil(L / 2));

  const surface = mesh(strip(W, L, seg, 0, 0), shared('asphalt', d, 0x3a3c40, d === 'real' ? 40 : 1), d);
  surface.userData.drape = ROAD_SURFACE_Y;
  surface.castShadow = false;
  group.add(markWorldCollider(surface, 'ground'));

  // polygonOffset pulls the paint toward the camera in DEPTH as well as lifting it, so a mark never
  // fights the asphalt under it even at a grazing angle far down the road.
  const paint = new THREE.MeshStandardMaterial({ color: 0xe8e4d8, roughness: 0.75, metalness: 0, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  // Dashed centre line — 3 m mark, 6 m gap is close to the real Indian standard.
  const dashes = Math.floor(L / 9);
  for (let i = 0; i < dashes; i++) {
    const dash = new THREE.Mesh(strip(0.14, 3, 2, 0, -L / 2 + i * 9 + 4.5), paint);
    dash.userData.drape = ROAD_SURFACE_Y + 0.008;
    group.add(dash);
  }
  // BOTH sides. This loop used to end in \`break\` after the first pass, so a road had one edge line and
  // one kerb — and that kerb, at (side * W) / 2 + 0.15, sat INSIDE the asphalt on the left.
  for (const side of [-1, 1]) {
    const edge = new THREE.Mesh(strip(0.12, L, seg, side * (W / 2 - 0.35), 0), paint);
    edge.userData.drape = ROAD_SURFACE_Y + 0.008;
    group.add(edge);
    if (d === 'real') {
      const kg = new THREE.BoxGeometry(0.3, 0.16, L, 1, 1, seg);
      kg.translate(side * (W / 2 + 0.15), 0, 0);
      const kerb = mesh(kg, shared('stone', d, 0xb9b3a6, 20), d);
      kerb.userData.drape = 0.08;
      group.add(markWorldCollider(kerb));
    }
  }
  if (d === 'real') {
    // Worn wheel tracks — two slightly darker, slightly smoother bands per lane, built once (not once
    // per side) and sharing ONE material instead of a new one per band.
    const wearMat = new THREE.MeshStandardMaterial({ color: 0x303237, roughness: 0.72, metalness: 0, transparent: true, opacity: 0.3, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 });
    for (let lane = 0; lane < lanes; lane++) {
      const laneCentre = -W / 2 + (W / lanes) * (lane + 0.5);
      for (const off of [-0.75, 0.75]) {
        const wear = new THREE.Mesh(strip(0.55, L, seg, laneCentre + off, 0), wearMat);
        wear.userData.drape = ROAD_SURFACE_Y + 0.004;
        group.add(wear);
      }
    }
  }
  layOnGround(group, surface, { halfWidth: W / 2 + (d === 'real' ? 0.3 : 0), halfLength: L / 2, surfaceOffset: ROAD_SURFACE_Y, kind: 'road', profile: options.profile, valley: options.valley });
  return group;
}

/** Sample a smooth centre line every \`step\` metres through the given control points. */
export function samplePath(points: Array<[number, number] | { x: number; z: number }>, closed = false, step = 2): Array<{ x: number; z: number }> {
  const v = points.map((p) => (Array.isArray(p) ? new THREE.Vector3(p[0], 0, p[1]) : new THREE.Vector3(p.x, 0, p.z)));
  if (v.length === 2 && !closed) {
    const n = Math.max(1, Math.ceil(v[0].distanceTo(v[1]) / step));
    return Array.from({ length: n + 1 }, (_, i) => ({ x: v[0].x + (v[1].x - v[0].x) * (i / n), z: v[0].z + (v[1].z - v[0].z) * (i / n) }));
  }
  const curve = new THREE.CatmullRomCurve3(v, closed, 'centripetal');
  const n = Math.max(2, Math.ceil(curve.getLength() / step));
  const out = curve.getSpacedPoints(n).map((q) => ({ x: q.x, z: q.z }));
  if (closed) out.pop();   // corridorPath closes it again
  return out;
}

/**
 * A ribbon along a path: for each [s0, s1] interval, a strip \`width\` wide whose centre sits \`lat\` to the
 * path's +X side. Carries a 'trackS' attribute (distance along the road) so it drapes on any profile.
 */
export function ribbonGeometry(path: CorridorPath, lat: number, width: number, spans: Array<[number, number]>, step = 2): THREE.BufferGeometry {
  const pos: number[] = [], sAttr: number[] = [], uv: number[] = [], idx: number[] = [];
  for (const [s0, s1] of spans) {
    const n = Math.max(1, Math.ceil((s1 - s0) / step));
    const first = pos.length / 3;
    for (let i = 0; i <= n; i++) {
      const sv = s0 + ((s1 - s0) * i) / n;
      const q = pathPose(path, sv);
      const nx = q.tz, nz = -q.tx;   // +X of the road
      for (const side of [-1, 1]) {
        const o = lat + (side * width) / 2;
        pos.push(q.x + nx * o, 0, q.z + nz * o);
        sAttr.push(sv);
        uv.push(side < 0 ? 0 : 1, sv / Math.max(1, width));
      }
      if (i > 0) { const a = first + (i - 1) * 2; idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setAttribute('trackS', new THREE.Float32BufferAttribute(sAttr, 1));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

/** A road along a spline (createRoad({ path })): asphalt, dashed centre line, edge lines, all draped. */
function createCurvedRoad(options: RoadOptions): THREE.Group {
  const d = tier(options);
  const W = options.width ?? 8;
  const path = corridorPath(samplePath(options.path!, !!options.closed), !!options.closed);
  const L = path.total;
  const group = new THREE.Group();
  const surface = mesh(ribbonGeometry(path, 0, W, [[0, L]]), shared('asphalt', d, 0x3a3c40, d === 'real' ? 40 : 1), d);
  surface.userData.drape = ROAD_SURFACE_Y;
  surface.castShadow = false;
  group.add(markWorldCollider(surface, 'ground'));
  const paint = new THREE.MeshStandardMaterial({ color: 0xe8e4d8, roughness: 0.75, metalness: 0, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  let paintDisposed = false;
  group.userData.disposeOwnedMaterials = () => { if (!paintDisposed) { paintDisposed = true; paint.dispose(); } };
  const spans: Array<[number, number]> = [];
  for (let s0 = 3; s0 + 3 <= L; s0 += 9) spans.push([s0, s0 + 3]);
  if (spans.length) { const dash = new THREE.Mesh(ribbonGeometry(path, 0, 0.14, spans, 1.5), paint); dash.userData.drape = ROAD_SURFACE_Y + 0.008; group.add(dash); }
  for (const side of [-1, 1]) {
    const edge = new THREE.Mesh(ribbonGeometry(path, side * (W / 2 - 0.35), 0.12, [[0, L]]), paint);
    edge.userData.drape = ROAD_SURFACE_Y + 0.008;
    group.add(edge);
  }
  layOnGround(group, surface, { halfWidth: W / 2, halfLength: L / 2, surfaceOffset: ROAD_SURFACE_Y, kind: 'road', path, profile: options.profile, valley: options.valley });
  group.userData.path = path;
  return group;
}

/** A flat strip along local Z (width across X), centred at (x, z), \`seg\` rows along its length. */
function strip(width: number, length: number, seg: number, x: number, z: number): THREE.BufferGeometry {
  const g = new THREE.PlaneGeometry(width, length, 1, seg);
  g.rotateX(-Math.PI / 2);
  g.translate(x, 0, z);
  return g;
}

/**
 * 🔒 Declare \`group\` as a corridor and drape every child mesh that has userData.drape (its height above
 * the profile) onto the corridor's profile — vertex by vertex, along the group's local Z. The terrain
 * under it is cut/filled to the same profile, so asphalt, rails and grass always agree. \`anchor\`
 * re-syncs on render, so a road moved after creation re-drapes without the game doing anything.
 */
function layOnGround(group: THREE.Group, anchor: THREE.Mesh, o: { halfWidth: number; halfLength: number; surfaceOffset: number; kind: 'road' | 'rail' | 'path'; path?: CorridorPath; profile?: (s: number) => number; valley?: number }): void {
  group.userData.ground = false;   // laid by its corridor, never lifted by its origin
  for (const m of group.children as THREE.Mesh[]) {
    if (m.userData.drape === undefined || !m.geometry) continue;
    const p = m.geometry.attributes.position as THREE.BufferAttribute;
    const base = new Float32Array(p.count);
    for (let i = 0; i < p.count; i++) base[i] = p.getY(i);
    m.userData.baseY = base;
  }
  const corridor: Corridor = {
    obj: group, halfWidth: o.halfWidth, halfLength: o.halfLength, shoulder: o.valley ? 24 : 10, surfaceOffset: o.surfaceOffset, dig: 0.06,
    kind: o.kind, path: o.path, profile: o.profile, valley: o.valley,
    drape: () => {
      for (const m of group.children as THREE.Mesh[]) {
        const base = m.userData.baseY as Float32Array | undefined;
        if (!base) continue;
        const p = m.geometry.attributes.position as THREE.BufferAttribute;
        const sA = m.geometry.attributes.trackS as THREE.BufferAttribute | undefined;   // a curved strip knows its s
        for (let i = 0; i < p.count; i++) {
          const sv = sA ? sA.getX(i) : p.getZ(i) + m.position.z;
          const ph = corridorProfile(corridor, sv);
          const lift = corridor.kind === 'rail' ? crossingLift(corridor, p.getX(i) + m.position.x, sv, ph) : 0;
          p.setY(i, base[i] + ph + lift + Number(m.userData.drape) - m.position.y);
        }
        p.needsUpdate = true;
        m.geometry.computeVertexNormals();
        m.geometry.computeBoundingSphere();   // or frustum culling hides a road that climbed out of its old box
        m.geometry.computeBoundingBox();
      }
    },
  };
  declareCorridor(corridor);   // drapes it now, and again whenever the terrain or the road moves
  group.userData.corridor = corridor;
  anchor.onBeforeRender = () => { syncGround(); };
}

/** Rail top above the track profile: a train's wheels (and getGround() on the track) sit here. */
export const RAIL_TOP_Y = 0.53;
export interface RailTrackOptions extends BaseOpts { length?: number; gauge?: number }

/**
 * A RAILWAY LINE that lies ON the land: a ballast bed, sleepers every 0.65 m and two steel rails, all
 * draped on one smooth profile with the terrain cut and filled under it (the same corridor a road uses).
 * Runs along local Z. A train on it: train.position.y = groundHeightAt(x, z) — that is the rail top.
 */
export function createRailTrack(options: RailTrackOptions = {}): THREE.Group {
  const d = tier(options);
  const L = options.length ?? 300;
  const gauge = options.gauge ?? 1.676;   // Indian broad gauge
  const seg = Math.max(1, Math.ceil(L / 2));
  const group = new THREE.Group();
  const bg = new THREE.BoxGeometry(3.2, 0.3, L, 1, 1, seg);
  const ballast = mesh(bg, shared('stone', d, 0x7a746b, 30), d);
  ballast.userData.drape = 0.15;
  group.add(ballast);
  const n = Math.floor(L / 0.65);
  const sleeperList: THREE.BufferGeometry[] = [];
  for (let i = 0; i < n; i++) { const g = new THREE.BoxGeometry(2.6, 0.08, 0.24); g.translate(0, 0, -L / 2 + (i + 0.5) * 0.65); sleeperList.push(g); }
  if (sleeperList.length) {
    const sleepers = mesh(mergeGeometries(sleeperList), shared('wood', d, 0x5a4632, 4), d);
    sleepers.userData.drape = 0.34;
    group.add(sleepers);
  }
  const steel = new THREE.MeshStandardMaterial({ color: 0x8d9299, metalness: 0.85, roughness: 0.35 });
  for (const side of [-1, 1]) {
    const rg = new THREE.BoxGeometry(0.07, 0.15, L, 1, 1, seg);
    rg.translate(side * gauge / 2, 0, 0);
    const rail = new THREE.Mesh(rg, steel);
    rail.userData.drape = RAIL_TOP_Y - 0.075;
    group.add(rail);
  }
  layOnGround(group, ballast, { halfWidth: 1.6, halfLength: L / 2, surfaceOffset: RAIL_TOP_Y, kind: 'rail' });
  return group;
}

// ── TRACKS: A PLAN THE USER DESCRIBED, STREAMED FOREVER OR ENDED WHERE THEY SAID ─────────────────
// (admin 2026-11-02, t315u: "kuch der baad road khatam ho, aage ja kar paani aa jaye … user ke anusar
// game bane"). A racing / endless world is a TRACK PLAN — an ordered list of pieces — not one hand-built
// road. createTrackStream() lays the pieces end to end (each one starts EXACTLY where the last ended:
// position, heading, height and width), keeps a few ahead of the player, recycles the ones behind, moves
// a chunk of terrain with each piece, rebases the origin so a long drive never loses float precision,
// and counts distance and laps. loop: 'infinite' repeats the pieces (A..L, A..L, …), 'none' ends the
// track (an 'end' barrier or a 'water' shore are terminal), 'circuit' closes it into a loop, and
// loopFrom: k plays pieces 0..k-1 once and loops the rest. DERIVE THE PLAN FROM THE USER'S WORDS; the
// default (DEFAULT_TRACK_PLAN, infinite) is only for a user who said nothing about the course.
export type TrackPieceKind = 'straight' | 'curve' | 'hill' | 'bridge' | 'tunnel' | 'checkpoint' | 'finish' | 'water' | 'end';
export type TrackScenery = 'village' | 'city' | 'forest' | 'field' | 'desert';
export interface TrackPiece {
  kind: TrackPieceKind;
  /** Metres along the road (a curve's length is its arc). */
  length?: number;
  /** Curves: total turn in radians, + = to the LEFT of the driver. */
  angle?: number;
  /** Hills: how high the crest rises above the start (m). */
  rise?: number;
  scenery?: TrackScenery;
  name?: string;
  /** Library map identity/progress; absent on custom user-authored plans. */
  mapId?: number;
  mapLengthMetres?: number;
  mapOffsetMetres?: number;
}
export interface TrackPlan {
  pieces: TrackPiece[];
  loop?: 'infinite' | 'none' | 'circuit';
  /** With loop 'infinite': pieces before this index are played once, the rest loop for ever. */
  loopFrom?: number;
  width?: number;
  /** Pieces kept ahead of / behind the player. */
  ahead?: number;
  behind?: number;
  seed?: number;
  /** Rolling land around the track. */
  amplitude?: number;
  frequency?: number;
  /** Distance from the origin at which the world is shifted back (floating origin). */
  rebaseAt?: number;
  /** Coins and cones per piece; they change every loop (more cones each lap). false = none. */
  pickups?: boolean;
}
/** Original reusable road catalog. A map is a long route, NOT one giant mesh. */
export interface RacingRoadMap {
  id: number;
  name: string;
  lengthKm: number;
  scenery: TrackScenery;
  lighting: 'day' | 'night';
}
export const RACING_ROAD_MAPS: readonly Readonly<RacingRoadMap>[] = Object.freeze([
  { id: 1, name: 'Highway Straight', lengthKm: 10, scenery: 'field', lighting: 'day' },
  { id: 2, name: 'Left Sweep', lengthKm: 15, scenery: 'field', lighting: 'day' },
  { id: 3, name: 'Right Sweep', lengthKm: 20, scenery: 'forest', lighting: 'day' },
  { id: 4, name: 'S Bends', lengthKm: 25, scenery: 'field', lighting: 'day' },
  { id: 5, name: 'Ghat Crests', lengthKm: 30, scenery: 'forest', lighting: 'day' },
  { id: 6, name: 'Valley Dips', lengthKm: 35, scenery: 'field', lighting: 'day' },
  { id: 7, name: 'City Arterial', lengthKm: 40, scenery: 'city', lighting: 'day' },
  { id: 8, name: 'Underpasses', lengthKm: 45, scenery: 'city', lighting: 'day' },
  { id: 9, name: 'River Bridges', lengthKm: 50, scenery: 'field', lighting: 'day' },
  { id: 10, name: 'Desert Highway', lengthKm: 60, scenery: 'desert', lighting: 'day' },
  { id: 11, name: 'Forest Cut', lengthKm: 80, scenery: 'forest', lighting: 'day' },
  { id: 12, name: 'Night Market', lengthKm: 100, scenery: 'village', lighting: 'night' },
].map(m => Object.freeze(m as RacingRoadMap)));
export const RACING_ROAD_CHUNK_METRES = 200;
/** The twelve maps in 1..12 order, starting at startMap (default 1) and wrapping round (5..12, 1..4).
 * Explicit user plans still go directly to createTrackStream unchanged.
 * lengthsKm overrides must contain exactly twelve finite lengths in [10,100].
 * At most 6000 small DATA entries; only ahead/current/behind chunks get geometry.
 */
export function createRacingRoadPlan(lengthsKm: readonly number[] = RACING_ROAD_MAPS.map(m => m.lengthKm), startMap = 1): TrackPlan {
  if (lengthsKm.length !== 12 || Array.from(lengthsKm).some(km => !Number.isFinite(km) || km < 10 || km > 100)) {
    throw new RangeError('Provide twelve road lengths between 10 and 100 km');
  }
  const first = Number.isInteger(startMap) && startMap >= 1 && startMap <= 12 ? startMap : 1;
  const pieces: TrackPiece[] = [];
  for (const map of [...RACING_ROAD_MAPS.slice(first - 1), ...RACING_ROAD_MAPS.slice(0, first - 1)]) {
    const total = lengthsKm[map.id - 1] * 1000;
    const count = Math.ceil(total / RACING_ROAD_CHUNK_METRES);
    const length = total / count;
    for (let n = 0; n < count; n++) {
      // Gentle short bends, never a 100 km curve winding over itself. Hills return to
      // the same height with zero slope at each join. Bridge/tunnel entries are flat.
      let kind: TrackPieceKind = 'straight', angle = 0, rise = 0;
      const phase = n % 8;
      if (map.id === 2 || map.id === 3 || map.id === 4 || map.id === 11) {
        kind = 'curve';
        angle = Math.sin(2 * Math.PI * (phase + 0.5) / Math.min(8, count - 8 * Math.floor(n / 8))) * (map.id === 3 ? -1 : 1) * (map.id === 4 ? 0.10 : 0.06);
      } else if (map.id === 5 || map.id === 6) {
        kind = 'hill'; rise = map.id === 5 ? 3 : -3;
      } else if (map.id === 8 && phase === 3) kind = 'tunnel';
      else if (map.id === 9 && phase === 3) kind = 'bridge';
      pieces.push({ kind, length, angle, rise, scenery: map.scenery, name: map.name,
        mapId: map.id, mapLengthMetres: total, mapOffsetMetres: n * length });
    }
  }
  return { pieces, loop: 'infinite', loopFrom: 0, width: 9, ahead: 3, behind: 1, rebaseAt: 800 };
}
/** Default only when the user has NOT supplied a course: twelve 10–100 km maps. */
export const DEFAULT_TRACK_PLAN: TrackPlan = createRacingRoadPlan();
/**
 * The race road THIS game starts on when no course is given: the map it starts on and its land come from the game's own
 * src/game/gameSeed.ts (GAME_SEED.roadStart, GAME_SEED.road — written once by NavBharatAI, so six new races do not open on
 * the same straight and an edit never moves the road). A game without that file gets DEFAULT_TRACK_PLAN, exactly as before.
 */
export function projectRoadPlan(own: GameSeedChoice = projectGameSeed()): TrackPlan {
  const start = Math.floor(Number(own.roadStart)), seed = Math.floor(Number(own.road));
  const plan = Number.isFinite(start) && start >= 1 && start <= 12 ? createRacingRoadPlan(undefined, start) : DEFAULT_TRACK_PLAN;
  return Number.isFinite(seed) && seed > 0 ? { ...plan, seed } : plan;
}
export interface TrackPose { x: number; z: number; heading: number; y: number }
export interface TrackSegment {
  piece: TrackPiece;
  /** Index in the plan, the loop it belongs to, and its order in the stream. */
  index: number;
  loop: number;
  serial: number;
  start: TrackPose;
  end: TrackPose;
  /** Distance along the whole track where this piece begins. */
  startDistance: number;
  length: number;
  road: THREE.Group;
  ground: THREE.Mesh;
  extras: THREE.Group;
  pickups: THREE.Object3D[];
  terminal: boolean;
  dispose: () => void;
}
export interface TrackStatus { distance: number; lap: number; segment: TrackSegment | null; ended: boolean; rebased: THREE.Vector3 | null }
export interface TrackStream {
  root: THREE.Group;
  plan: TrackPlan;
  segments: TrackSegment[];
  /** Where a vehicle should start: on the first piece, facing along it. */
  startPose: TrackPose;
  /** Call every frame with the player's object: streams pieces, rebases the origin (moving the player and \`carry\`). */
  update: (player: THREE.Object3D, carry?: THREE.Object3D[]) => TrackStatus;
  /**
   * Change the course at any time — any number of pieces, any order, any loop mode. The new plan continues
   * seamlessly from the road already laid; { now: true } also replaces the pieces ahead of the player. Returns
   * false for an empty plan or a terminal piece already under/behind the player. A sealed road
   * ahead can be replaced with { now: true }. Constructor terrain/window settings require a new stream.
   */
  setPlan: (plan: TrackPlan, options?: { now?: boolean }) => boolean;
  /** Pieces ever created (for a lap / variety HUD) and pieces alive now. */
  stats: () => { created: number; alive: number };
  /**
   * The road's centre at a distance along the track (the same geometry the road is built from), facing along it, in
   * the CURRENT world coordinates (after any origin shift). null where no piece is alive (far behind or not yet laid)
   * — how rivals (three/race.ts), traffic or a ghost car are put on the road.
   */
  poseAt: (distance: number) => TrackPose | null;
  /**
   * Lay the course again from its first piece, at distance 0, with the origin back at 0 — what Play again needs: without
   * it the next race began where the last one finished, so a race with a finish line was over at GO. startPose is the
   * start again afterwards; put the player's vehicle there.
   */
  reset: () => void;
  /** Called after reset(), once the first pieces are laid again — put the player's vehicle back on startPose here. */
  onReset?: () => void;
  dispose: () => void;
  /** Called for every new piece — spawn your own traffic, coins or scenery with the per-loop rng. */
  onSegment?: (segment: TrackSegment, rand: () => number) => void;
  onCheckpoint?: (segment: TrackSegment, lap: number) => void;
}

/**
 * The rolling land around a streamed track: two octaves of seeded value noise (the same recipe as
 * createTerrain, kept here so objects.ts stays free of a world.ts import).
 */
function rollingLand(amp: number, freq: number, seed: number): (x: number, z: number) => number {
  const r = rng(seed);
  const table = new Float32Array(256);
  for (let i = 0; i < 256; i++) table[i] = r();
  const at = (x: number, y: number) => table[(((x * 73856093) ^ (y * 19349663)) >>> 0) % 256];
  const sm = (t: number) => t * t * (3 - 2 * t);
  const noise = (x: number, y: number) => {
    const xi = Math.floor(x), yi = Math.floor(y), u = sm(x - xi), v = sm(y - yi);
    return (at(xi, yi) * (1 - u) + at(xi + 1, yi) * u) * (1 - v) + (at(xi, yi + 1) * (1 - u) + at(xi + 1, yi + 1) * u) * v;
  };
  return (x, z) => noise(x * freq, z * freq) * amp + noise(x * freq * 3.7, z * freq * 3.7) * amp * 0.25;
}

/** Centre-line points of one piece from a pose, every 2 m. Pure geometry, so joins are exact. */
function piecePoints(piece: TrackPiece, start: TrackPose): { pts: Array<{ x: number; z: number }>; end: TrackPose; length: number } {
  const L = Math.max(10, piece.length ?? (piece.kind === 'end' ? 40 : piece.kind === 'water' ? 70 : 120));
  const turn = piece.kind === 'curve' ? (piece.angle ?? Math.PI / 3) : 0;
  const n = Math.max(2, Math.ceil(L / 2));
  const pts: Array<{ x: number; z: number }> = [];
  let x = start.x, z = start.z, h = start.heading;
  pts.push({ x, z });
  for (let i = 1; i <= n; i++) {
    const ds = L / n;
    // Midpoint rule: heading changes evenly along the arc; + turn is to the driver's LEFT (+X of a +Z car).
    const hm = h + (turn / n) / 2;
    x += Math.sin(hm) * ds; z += Math.cos(hm) * ds;
    h += turn / n;
    pts.push({ x, z });
  }
  return { pts, end: { x, z, heading: h, y: start.y }, length: L };
}

/** The road height along one piece, from its start height. Every piece returns to y0 except the terminal ones. */
function pieceProfile(piece: TrackPiece, y0: number, L: number): (s: number) => number {
  if (piece.kind === 'hill') { const rise = piece.rise ?? 7; return (s) => y0 + rise * Math.sin(Math.PI * Math.max(0, Math.min(1, s / L))) ** 2; }
  if (piece.kind === 'water') return (s) => y0 - 4.5 * Math.max(0, Math.min(1, s / L)) ** 2;   // a slipway into the lake
  return () => y0;
}

export function createTrackStream(planIn: TrackPlan = projectRoadPlan(), options: BaseOpts = {}): TrackStream {
  const d = tier(options);
  let plan: TrackPlan = { ...DEFAULT_TRACK_PLAN, ...planIn, pieces: planIn.pieces && planIn.pieces.length ? planIn.pieces : DEFAULT_TRACK_PLAN.pieces };
  const W = plan.width ?? 9;
  const ahead = Math.max(1, plan.ahead ?? 3);
  const behind = Math.max(0, plan.behind ?? 1);
  const rebaseAt = plan.rebaseAt ?? 800;
  const seed = plan.seed ?? 11;
  const root = new THREE.Group();
  root.userData.ground = false;
  // The land: rolling noise in WORLD coordinates (origin-shift aware), cut to every piece by the registry.
  const origin = { x: 0, z: 0 };
  const field = rollingLand(plan.amplitude ?? 5, plan.frequency ?? 0.015, seed);
  const base = (x: number, z: number) => field(x + origin.x, z + origin.z);
  const groundColors: Record<TrackScenery, number> = { field: 0x5a7d3a, forest: 0x355a35, desert: 0xb9a065, city: 0x77756d, village: 0x8e8057 };
  const groundMaterials = new Map<TrackScenery, THREE.MeshStandardMaterial>();
  const groundMaterial = (scenery: TrackScenery) => {
    let mat = groundMaterials.get(scenery);
    if (!mat) { mat = new THREE.MeshStandardMaterial({ color: groundColors[scenery], roughness: 0.95, metalness: 0 }); groundMaterials.set(scenery, mat); }
    return mat;
  };
  const segments: TrackSegment[] = [];
  registerTerrain({ base, drawn: shapedHeight, step: 2, flat: false, rebuild: () => { for (const sg of segments) rebuildGround(sg.ground); } });

  function rebuildGround(m: THREE.Mesh): void {
    const p = m.geometry.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < p.count; i++) p.setY(i, shapedHeight(p.getX(i) + m.position.x, p.getZ(i) + m.position.z));
    p.needsUpdate = true;
    m.geometry.computeVertexNormals();
    m.geometry.computeBoundingSphere();
  }
  /** A strip of land ±60 m around the piece; its first row IS the previous strip's last row (seamless). */
  function groundChunk(path: CorridorPath, scenery: TrackScenery = 'field'): THREE.Mesh {
    const cols = 30, rows = Math.max(1, Math.ceil(path.total / 2));
    const pos: number[] = [], idx: number[] = [];
    for (let r = 0; r <= rows; r++) {
      const q = pathPose(path, (path.total * r) / rows);
      for (let c = 0; c <= cols; c++) { const o = -60 + (120 * c) / cols; pos.push(q.x + q.tz * o, 0, q.z - q.tx * o); }
      if (r > 0) for (let c = 0; c < cols; c++) { const a = (r - 1) * (cols + 1) + c, b = a + cols + 1; idx.push(a, b, a + 1, a + 1, b, b + 1); }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setIndex(idx);
    const m = new THREE.Mesh(geo, groundMaterial(scenery));
    m.receiveShadow = true;
    m.userData.ground = false;
    rebuildGround(m);
    return markWorldCollider(m, 'ground');
  }

  let pose: TrackPose = { x: 0, z: 0, heading: 0, y: 0 };
  let cursor = 0, loop = 0, serial = 0, distance = 0, ended = false, created = 0;
  let loopFrom = Math.max(0, Math.min(plan.pieces.length - 1, plan.loopFrom ?? 0));
  /** The piece the player was last on (its serial), so setPlan({ now }) keeps it and replaces only what is ahead. */
  let currentSerial = -1, sealedAt = -1;
  const stream: TrackStream = {
    root, plan, segments, startPose: { ...pose },
    update: () => ({ distance: 0, lap: 0, segment: null, ended: false, rebased: null }),
    setPlan: () => false,
    reset: () => undefined,
    stats: () => ({ created, alive: segments.length }),
    poseAt: (distance) => {
      for (const sg of segments) {
        if (!Number.isFinite(distance) || distance < sg.startDistance || distance > sg.startDistance + sg.length) continue;
        const s = distance - sg.startDistance;
        const geom = piecePoints(sg.piece, sg.start);
        const n = geom.pts.length - 1;
        const f = Math.max(0, Math.min(n, (s / geom.length) * n));
        const i = Math.min(n - 1, Math.floor(f)), t = f - i;
        const a = geom.pts[i], b = geom.pts[i + 1];
        return { x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t, heading: Math.atan2(b.x - a.x, b.z - a.z), y: pieceProfile(sg.piece, sg.start.y, geom.length)(s) };
      }
      return null;
    },
    dispose: () => { while (segments.length) segments.shift()!.dispose(); for (const mat of groundMaterials.values()) mat.dispose(); groundMaterials.clear(); registerTerrain(null); },
  };

  function nextPiece(): { piece: TrackPiece; index: number } | null {
    if (ended) return null;
    if (cursor >= plan.pieces.length) {
      if (plan.loop === 'infinite') { cursor = loopFrom; loop++; } else return null;
    }
    const index = cursor++;
    return { piece: plan.pieces[index], index };
  }

  // NOTHING ABOUT THE COURSE IS FIXED (owner 2026-11-18: "12 par takna nahi hai … user jab chahe map ko badlao
  // karwa sake, flexibility maximum ho, kuch bhi hard-core nahi"). Any number of pieces, any order, any loop mode,
  // swapped while the game runs: the new plan starts exactly where the road laid so far ends, so the join stays
  // seamless. { now: true } also replaces the pieces already laid AHEAD of the player (never the one under the
  // car). The road width, the land seed and how far ahead it streams stay as created — they are what keeps every
  // join exact. A sealed piece still ahead can be removed with { now: true }; a terminal under the car
  // requires a new stream. Seed, terrain and window changes also require a new stream.
  stream.setPlan = (next, opts = {}) => {
    if (!next || !Array.isArray(next.pieces) || next.pieces.length === 0) return false;
    const keep = Math.max(currentSerial, segments[0]?.serial ?? -1);
    // A terminal spawned in the ahead window is not a completed drive. It can
    // be removed safely, but never reopen a barrier/lake already under the car.
    if (ended) {
      const seal = segments.find((seg) => seg.serial === sealedAt);
      if (!opts.now || !seal || seal.serial <= keep) return false;
      ended = false; sealedAt = -1;
    }
    plan = { ...plan, ...next, width: W, ahead, behind, rebaseAt, seed,
      amplitude: plan.amplitude ?? 5, frequency: plan.frequency ?? 0.015, pieces: next.pieces.slice() };
    stream.plan = plan;
    loopFrom = Math.max(0, Math.min(plan.pieces.length - 1, plan.loopFrom ?? 0));
    cursor = 0;
    if (opts.now && segments.length > 0) {
      const keep = Math.max(currentSerial, segments[0].serial);
      while (segments.length > 1 && segments[segments.length - 1].serial > keep) {
        const dropped = segments.pop()!;
        distance -= dropped.length;
        pose = { ...dropped.start };
        dropped.dispose();
      }
    }
    return true;
  };

  function spawn(): boolean {
    const next = nextPiece();
    if (!next) return false;
    const { piece, index } = next;
    const geom = piecePoints(piece, pose);
    const path = corridorPath(geom.pts);
    const profile = pieceProfile(piece, pose.y, geom.length);
    const terminal = piece.kind === 'end' || piece.kind === 'water';
    const road = createRoad({ path: geom.pts.map((q) => [q.x, q.z] as [number, number]), width: W, detail: d, profile, valley: piece.kind === 'bridge' ? 7 : undefined });
    const extras = new THREE.Group(); extras.userData.ground = false;
    const removers: Array<() => void> = [];
    const ownedMaterials = new Set<THREE.Material>();
    const own = <T extends THREE.Material>(mat: T): T => { ownedMaterials.add(mat); return mat; };
    const mid = pathPose(path, geom.length / 2);
    if (piece.kind === 'bridge') {
      // A river runs in the valley under the deck: WATER, declared — the one place a thing may go below.
      const water = new THREE.Mesh(new THREE.PlaneGeometry(26, 200), own(new THREE.MeshStandardMaterial({ color: 0x2f6f8f, roughness: 0.2, metalness: 0.1, transparent: true, opacity: 0.9 })));
      water.rotation.x = -Math.PI / 2; water.rotation.z = Math.atan2(mid.tx, mid.tz) + Math.PI / 2;
      water.position.set(mid.x, pose.y - 5.5, mid.z); water.userData.ground = false; extras.add(water);
      const mx = mid.x, mz = mid.z, tx = mid.tx, tz = mid.tz;
      removers.push(addWater((x, z) => Math.abs((x - mx) * tx + (z - mz) * tz) < 13 && Math.hypot(x - mx, z - mz) < 100));
      const stone = shared('stone', d, 0xb9b3a6, 6);
      for (const k of [-1, 1]) for (const side of [-1, 1]) {
        const q = pathPose(path, geom.length / 2 + k * 9);
        const pillar = new THREE.Mesh(new THREE.BoxGeometry(1.2, 8, 1.2), stone);
        pillar.position.set(q.x + q.tz * side * (W / 2 - 0.8), pose.y - 4, q.z - q.tx * side * (W / 2 - 0.8)); extras.add(pillar);
      }
      for (const side of [-1, 1]) {
        const rail = new THREE.Mesh(ribbonGeometry(path, side * (W / 2 + 0.1), 0.25, [[0, geom.length]]), stone);
        rail.position.y = pose.y + 0.9; extras.add(rail);
      }
    }
    if (piece.kind === 'tunnel') {
      const arch = new THREE.Mesh(new THREE.CylinderGeometry(W * 0.75, W * 0.75, geom.length, 20, 1, true, -Math.PI / 2, Math.PI), shared('stone', d, 0x8b8378, 8));
      (arch.material as THREE.Material).side = THREE.DoubleSide;
      arch.rotation.x = Math.PI / 2; arch.rotation.order = 'YXZ'; arch.rotation.y = Math.atan2(mid.tx, mid.tz);
      arch.position.set(mid.x, pose.y, mid.z); extras.add(arch);
    }
    if (piece.kind === 'checkpoint' || piece.kind === 'finish' || piece.kind === 'end') {
      const q = pathPose(path, piece.kind === 'end' ? geom.length - 1 : geom.length / 2);
      const col = piece.kind === 'end' ? 0xd12b2b : piece.kind === 'finish' ? 0xffffff : 0xf2b705;
      const mat = own(new THREE.MeshStandardMaterial({ color: col, roughness: 0.5 }));
      const gate = new THREE.Group();
      if (piece.kind === 'end') gate.add(new THREE.Mesh(new THREE.BoxGeometry(W + 2, 1.2, 0.6), mat)).children[0].position.set(0, 0.6, 0);
      else {
        for (const side of [-1, 1]) { const post = new THREE.Mesh(new THREE.BoxGeometry(0.4, 5, 0.4), mat); post.position.set(side * (W / 2 + 0.6), 2.5, 0); gate.add(post); }
        const beam = new THREE.Mesh(new THREE.BoxGeometry(W + 1.6, 0.8, 0.4), mat); beam.position.y = 5; gate.add(beam);
      }
      gate.position.set(q.x, profile(piece.kind === 'end' ? geom.length - 1 : geom.length / 2), q.z); gate.rotation.y = Math.atan2(q.tx, q.tz);
      gate.userData.ground = false; extras.add(gate);
    }
    if (piece.kind === 'water') {
      // The road runs down a slipway into a lake: the far half is declared WATER (a boat floats, a car sinks).
      const q = pathPose(path, geom.length * 0.8);
      const lake = new THREE.Mesh(new THREE.CircleGeometry(70, 40), own(new THREE.MeshStandardMaterial({ color: 0x2f6f8f, roughness: 0.15, metalness: 0.1, transparent: true, opacity: 0.92 })));
      lake.rotation.x = -Math.PI / 2; lake.position.set(q.x + q.tx * 50, pose.y - 1.5, q.z + q.tz * 50); lake.userData.ground = false; extras.add(lake);
      const cx = lake.position.x, cz = lake.position.z;
      removers.push(addWater((x, z) => Math.hypot(x - cx, z - cz) < 70));
    }
    const ground = groundChunk(path, piece.scenery ?? 'field');
    root.add(road, ground, extras);
    // Per-loop variation: the same piece gets different coins and more cones every lap.
    const rand = rng(seed * 7919 + loop * 104729 + index * 131);
    const pickups: THREE.Object3D[] = [];
    if (plan.pickups !== false && !terminal) {
      const coinMat = own(new THREE.MeshStandardMaterial({ color: 0xffc83d, metalness: 0.8, roughness: 0.3, emissive: 0x3a2a00 }));
      const coneMat = own(new THREE.MeshStandardMaterial({ color: 0xff6a00, roughness: 0.6 }));
      const coins = 4 + Math.floor(rand() * 6), cones = Math.min(8, loop + Math.floor(rand() * 2));
      for (let i = 0; i < coins + cones; i++) {
        const sv = 8 + rand() * (geom.length - 16);
        const lane = (Math.floor(rand() * 3) - 1) * (W / 3);
        const q = pathPose(path, sv);
        const isCoin = i < coins;
        const o = isCoin ? new THREE.Mesh(new THREE.TorusGeometry(0.45, 0.12, 8, 16), coinMat) : new THREE.Mesh(new THREE.ConeGeometry(0.35, 0.8, 10), coneMat);
        o.position.set(q.x + q.tz * lane, profile(sv) + ROAD_SURFACE_Y + (isCoin ? 1 : 0.4), q.z - q.tx * lane);
        o.userData.kind = isCoin ? 'coin' : 'cone';
        o.userData.groundOffset = isCoin ? 1 : 0.4;
        extras.add(o); pickups.push(o);
      }
    }
    const seg: TrackSegment = {
      piece, index, loop, serial: serial++, start: { ...pose }, end: { ...geom.end, y: profile(geom.length) },
      startDistance: distance, length: geom.length, road, ground, extras, pickups, terminal,
      dispose: () => {
        for (const r of removers) r();
        for (const mat of ownedMaterials) mat.dispose();
        ownedMaterials.clear();
        removeCorridor(road.userData.corridor as Corridor);
        road.userData.disposeOwnedMaterials?.();
        for (const g of [road, ground, extras]) {
          g.traverse((o) => { const m = o as THREE.Mesh; if (m.geometry) m.geometry.dispose(); });
          root.remove(g);
        }
      },
    };
    distance += geom.length;
    pose = seg.end;
    segments.push(seg);
    created++;
    if (terminal) { ended = true; sealedAt = seg.serial; }
    if (plan.loop === 'circuit' && cursor >= plan.pieces.length) {
      ended = true;
      closeCircuit();
      if (!terminal) sealedAt = segments[segments.length - 1].serial;
    }
    stream.onSegment?.(seg, rand);
    return true;
  }

  /** A circuit: one closing spline from the last piece's end back to the first piece's start, tangent at both. */
  function closeCircuit(): void {
    const a = pose, b = stream.startPose;
    const gap = Math.hypot(b.x - a.x, b.z - a.z);
    if (gap < 1) return;
    const k = Math.min(gap / 3, 60);
    const ctrl: Array<[number, number]> = [
      [a.x, a.z], [a.x + Math.sin(a.heading) * k, a.z + Math.cos(a.heading) * k],
      [b.x - Math.sin(b.heading) * k, b.z - Math.cos(b.heading) * k], [b.x, b.z],
    ];
    const pts = samplePath(ctrl);
    const path = corridorPath(pts);
    const y0 = a.y, y1 = b.y;
    const road = createRoad({ path: ctrl, width: W, detail: d, profile: (s) => y0 + (y1 - y0) * smoothT(s / Math.max(1, path.total)) });
    const ground = groundChunk(path);
    const extras = new THREE.Group();
    root.add(road, ground, extras);
    segments.push({
      piece: { kind: 'straight', name: 'circuit closer' }, index: -1, loop, serial: serial++, start: { ...a }, end: { ...b },
      startDistance: distance, length: path.total, road, ground, extras, pickups: [], terminal: false,
      dispose: () => { removeCorridor(road.userData.corridor as Corridor);
        road.userData.disposeOwnedMaterials?.(); for (const g of [road, ground, extras]) { g.traverse((o) => { const m = o as THREE.Mesh; if (m.geometry) m.geometry.dispose(); }); root.remove(g); } },
    });
    distance += path.total;
  }
  const smoothT = (t: number) => { const u = Math.max(0, Math.min(1, t)); return u * u * (3 - 2 * u); };

  /** Which live piece is the player on, and how far along it. */
  function locate(p: THREE.Vector3): { seg: TrackSegment; s: number } | null {
    let best: { seg: TrackSegment; s: number; d: number } | null = null;
    for (const sg of segments) {
      const path = sg.road.userData.path as CorridorPath;
      let bd = Infinity, bs = 0;
      for (let i = 0; i < path.pts.length; i++) {
        const dd = (path.pts[i].x + sg.road.position.x - p.x) ** 2 + (path.pts[i].z + sg.road.position.z - p.z) ** 2;
        if (dd < bd) { bd = dd; bs = path.cum[i]; }
      }
      if (!best || bd <= best.d) best = { seg: sg, s: bs, d: bd };   // at a join the NEXT piece wins
    }
    if (!best) return null;
    // At (or a hair before) a piece's end, the player is at the START of the next one.
    const i = segments.indexOf(best.seg);
    if (best.s >= best.seg.length - 0.25 && i < segments.length - 1) return { seg: segments[i + 1], s: 0 };
    return { seg: best.seg, s: best.s };
  }

  // The first pieces exist before the first frame, so the start screen shows a road.
  for (let i = 0; i < ahead + 1; i++) if (!spawn()) break;
  let lastCheckpoint = -1;
  const firstStart = { ...stream.startPose };
  stream.reset = () => {
    while (segments.length) segments.shift()!.dispose();
    origin.x = 0; origin.z = 0;
    pose = { x: 0, z: 0, heading: 0, y: 0 };
    cursor = 0; loop = 0; serial = 0; distance = 0; ended = false;
    currentSerial = -1; sealedAt = -1; lastCheckpoint = -1;
    loopFrom = Math.max(0, Math.min(plan.pieces.length - 1, plan.loopFrom ?? 0));
    stream.startPose = { ...firstStart };
    syncGround();
    for (let i = 0; i < ahead + 1; i++) if (!spawn()) break;
    stream.onReset?.();
  };

  stream.update = (player, carry = []) => {
    let rebased: THREE.Vector3 | null = null;
    // FLOATING ORIGIN: far from 0 a float32 loses centimetres (jitter); shift the WORLD back, keep the land.
    if (Math.hypot(player.position.x, player.position.z) > rebaseAt) {
      const sx = player.position.x, sz = player.position.z;
      origin.x += sx; origin.z += sz;
      for (const c of root.children) { c.position.x -= sx; c.position.z -= sz; }
      for (const o of [player, ...carry]) { o.position.x -= sx; o.position.z -= sz; }
      // Every piece is a child of root and was just moved; its path is LOCAL to its group, so the
      // corridors, the land (world-noise + origin) and the drape all agree after one sync.
      pose = { ...pose, x: pose.x - sx, z: pose.z - sz };
      for (const sg of segments) for (const q of [sg.start, sg.end]) { q.x -= sx; q.z -= sz; }
      stream.startPose = { ...stream.startPose, x: stream.startPose.x - sx, z: stream.startPose.z - sz };
      syncGround();
      rebased = new THREE.Vector3(sx, 0, sz);
    }
    const here = locate(player.position);
    if (!here) return { distance: 0, lap: 0, segment: null, ended, rebased };
    currentSerial = here.seg.serial;
    const at = segments.indexOf(here.seg);
    while (segments.length - 1 - at < ahead && spawn()) { /* stream ahead */ }
    while (segments.indexOf(here.seg) > behind) segments.shift()!.dispose();
    if ((here.seg.piece.kind === 'checkpoint' || here.seg.piece.kind === 'finish') && here.s > here.seg.length / 2 && lastCheckpoint !== here.seg.serial) {
      lastCheckpoint = here.seg.serial;
      stream.onCheckpoint?.(here.seg, here.seg.loop);
    }
    return { distance: here.seg.startDistance + here.s, lap: here.seg.loop, segment: here.seg, ended, rebased };
  };
  return stream;
}

// ── HOUSE ────────────────────────────────────────────────────────────────────────────────────────
export interface HouseOptions extends BaseOpts {
  /** Opt-in explorable floor plan and operable door. Flat roof only. */
  enterable?: boolean;
  width?: number;
  depth?: number;
  /** 1 or 2. Each storey is 3 m. */
  storeys?: number;
  /** Wall colour. Defaults to one of the washes Indian houses are actually painted in. */
  wallColor?: number;
  /** 'flat' — RCC roof with a parapet and a water tank (towns, most villages). 'tiled' — sloped clay tiles. */
  /** 'tile' is accepted as 'tiled' — the SurfaceKind spelling a builder reaches for (autopsy 61279465: TS2820). */
  roof?: 'flat' | 'tiled' | 'tile';
  roofColor?: number;
  sideDoor?: 'left' | 'right';
}

/** The colours houses in an Indian village or town are really washed in — not white boxes. */
export const HOUSE_WASHES: readonly number[] = [0xe9c46a, 0xf4a6a6, 0x9ec9e6, 0xf1e3c8, 0xc7e0b4, 0xe8b07a, 0xd7c3e6];

/**
 * A HOUSE, not a box with a hat. What makes a building read as a home is the stuff on its face: a door
 * you could walk through, windows with frames and a sun-shade over them, a darker plinth where the wall
 * meets the ground, and a roof line — here the flat RCC roof with a parapet and a black water tank that
 * is on nearly every house in India, or sloped clay tiles. Front face is +Z; place it facing the road.
 *
 * Walls are textured plaster in \`real\` (the same plaster everywhere, tinted, so a street of ten houses
 * builds the texture ONCE). Returns a Group whose origin is the centre of the footprint at ground level.
 */
export function createHouse(options: HouseOptions = {}): THREE.Group {
  if (options.enterable) return createEnterableHouse({ width: options.width, depth: options.depth, storeys: options.storeys, roofColor: options.roofColor, sideDoor: options.sideDoor });
  const d = tier(options);
  const r = rng(options.seed ?? 11);
  const W = options.width ?? 6 + r() * 3;
  const D = options.depth ?? 5 + r() * 2;
  const storeys = Math.max(1, Math.min(2, Math.round(options.storeys ?? 1)));
  const H = storeys * 3;
  const wash = options.wallColor ?? HOUSE_WASHES[Math.floor(r() * HOUSE_WASHES.length)];
  const roofKind = options.roof === 'tile' ? 'tiled' : options.roof ?? (r() < 0.7 ? 'flat' : 'tiled');
  const group = new THREE.Group();

  const wall = shared('plaster', d, wash, 2);
  // Tints are chosen to read right in BOTH tiers: in \`lite\` the tint IS the colour, in \`real\` it is
  // MULTIPLIED by the texture's own colour — a dark tint on a dark texture goes black (the first render
  // of this house had a black plinth, black sun-shades and a black door).
  const plinthMat = shared('stone', d, 0xb8b0a4, 3);
  const concreteMat = shared('plaster', d, 0xd6d1c7, 2);
  const woodMat = shared('wood', d, 0xc08a5a, 1);
  const frameMat = new THREE.MeshStandardMaterial({ color: 0xf2efe8, roughness: 0.6, metalness: 0 });
  const glassMat = new THREE.MeshStandardMaterial({ color: 0x1d2a33, roughness: 0.15, metalness: 0.2 });

  const body = mesh(new THREE.BoxGeometry(W, H, D), wall, d);
  body.position.y = H / 2;
  group.add(markWorldCollider(body));
  const plinth = mesh(new THREE.BoxGeometry(W + 0.12, 0.45, D + 0.12), plinthMat, d);
  plinth.position.y = 0.225;
  group.add(markWorldCollider(plinth));

  // Door — centred on the front, 2.1 m, with a frame so it is a door and not a brown rectangle.
  const doorW = 1.0;
  const door = mesh(new THREE.BoxGeometry(doorW, 2.1, 0.08), woodMat, d);
  door.position.set(0, 0.45 + 1.05, D / 2 + 0.03);
  group.add(door);
  const doorFrame = mesh(new THREE.BoxGeometry(doorW + 0.2, 2.2, 0.05), frameMat, d);
  doorFrame.position.set(0, 0.45 + 1.1, D / 2 + 0.01);
  group.add(doorFrame);
  const step = mesh(new THREE.BoxGeometry(doorW + 0.6, 0.18, 0.5), plinthMat, d);
  step.position.set(0, 0.09, D / 2 + 0.3);
  group.add(markWorldCollider(step));

  // Windows: front (either side of the door, each storey) and both sides. Frame + glass + chhajja.
  const addWindow = (x: number, y: number, z: number, rotY: number) => {
    const win = new THREE.Group();
    const frame = mesh(new THREE.BoxGeometry(1.1, 1.2, 0.06), frameMat, d);
    win.add(frame);
    const glass = mesh(new THREE.BoxGeometry(0.92, 1.02, 0.07), glassMat, d);
    glass.position.z = 0.01;
    win.add(glass);
    const bar = mesh(new THREE.BoxGeometry(0.05, 1.02, 0.08), frameMat, d);
    bar.position.z = 0.02;
    win.add(bar);
    // The chhajja — the concrete sun-shade over every Indian window. It is what throws the shadow line.
    const shade = mesh(new THREE.BoxGeometry(1.4, 0.07, 0.45), concreteMat, d);
    shade.position.set(0, 0.72, 0.22);
    win.add(shade);
    win.position.set(x, y, z);
    win.rotation.y = rotY;
    group.add(win);
  };
  for (let s2 = 0; s2 < storeys; s2++) {
    const y = s2 * 3 + 1.75;
    const fx = Math.min(W / 2 - 0.9, doorW / 2 + 1.1);
    for (const side of [-1, 1]) {
      if (s2 > 0 || W > 4.5) addWindow(side * fx, y, D / 2 + 0.04, 0);
      addWindow(side * (W / 2 + 0.04), y, 0, side * Math.PI / 2);
    }
  }

  if (roofKind === 'flat') {
    // RCC slab overhang, a parapet you can see over the edge of, and the black Sintex-style tank.
    const slab = mesh(new THREE.BoxGeometry(W + 0.5, 0.18, D + 0.5), concreteMat, d);
    slab.position.y = H + 0.09;
    group.add(markWorldCollider(slab));
    const t = 0.15;
    for (const [w2, d2, x, z] of [[W, t, 0, D / 2 - t / 2], [W, t, 0, -D / 2 + t / 2], [t, D, W / 2 - t / 2, 0], [t, D, -W / 2 + t / 2, 0]] as const) {
      const parapet = mesh(new THREE.BoxGeometry(w2, 0.9, d2), wall, d);
      parapet.position.set(x, H + 0.18 + 0.45, z);
      group.add(markWorldCollider(parapet));
    }
    const tank = mesh(new THREE.CylinderGeometry(0.55, 0.6, 1.1, d === 'real' ? 20 : 10), new THREE.MeshStandardMaterial({ color: 0x1b1c1e, roughness: 0.55, metalness: 0 }), d);
    tank.position.set(W / 2 - 1.1, H + 0.18 + 0.55, -D / 2 + 1.1);
    group.add(tank);
  } else {
    // Sloped clay tiles: two pitched planes with an overhang, terracotta, ridge along the width.
    const tileMat = shared('tile', d, 0xb5532f, 3);
    const pitch = 0.5;
    const run = D / 2 + 0.5;
    const len = run / Math.cos(pitch);
    for (const side of [-1, 1]) {
      const plane = mesh(new THREE.BoxGeometry(W + 0.8, 0.12, len), tileMat, d);
      // Centred so the slope crosses the wall line (|z| = D/2) exactly at the wall top and the ridge meets
      // the gable apex — the overhang then dips below the wall top instead of leaving a gap above it.
      plane.position.set(0, H + Math.tan(pitch) * (run / 2 - 0.5), side * run / 2);
      plane.rotation.x = side * pitch;
      group.add(markWorldCollider(plane));
    }
    // Gable ends so the roof is closed, not two boards balanced on a box.
    const gableShape = new THREE.Shape();
    gableShape.moveTo(-D / 2, 0); gableShape.lineTo(D / 2, 0); gableShape.lineTo(0, Math.tan(pitch) * (D / 2)); gableShape.closePath();
    for (const side of [-1, 1]) {
      const gable = mesh(new THREE.ShapeGeometry(gableShape), wall, d);
      gable.position.set(side * (W / 2), H, 0);
      gable.rotation.y = side * Math.PI / 2;
      group.add(markWorldCollider(gable));
    }
  }
  return group;
}

// ── ANIMAL ───────────────────────────────────────────────────────────────────────────────────────
export type AnimalKind = 'deer' | 'dog' | 'cow' | 'horse' | 'goat' | 'tiger';
export interface AnimalOptions extends BaseOpts { height?: number; color?: number; kind?: AnimalKind }
export interface Animal { root: THREE.Group; update: (dt: number, speed: number) => void }

/** Height to the top of the head, in metres, by kind. The built animal is scaled to land exactly on it. */
export const ANIMAL_HEIGHT: Readonly<Record<AnimalKind, number>> = { dog: 0.62, goat: 0.95, tiger: 1.05, deer: 1.25, cow: 1.5, horse: 1.75 };

/**
 * A rounded, tapered piece rising from y = 0 to y = len (r0 at the base, r1 at the tip).
 * 🔴 The end caps are capped at 45% of the length each: with round caps, a piece shorter than r0 + r1
 * folded back through itself and rendered as a flat disc (a dog's short thick neck did exactly that).
 */
function taperGeo(r0: number, r1: number, len: number, radial: number): THREE.BufferGeometry {
  const pts: THREE.Vector2[] = [];
  const cap = 4;
  const h0 = Math.min(r0, len * 0.45), h1 = Math.min(r1, len * 0.45);
  for (let i = 0; i <= cap; i++) {
    const a = -Math.PI / 2 + (i / cap) * (Math.PI / 2);
    pts.push(new THREE.Vector2(Math.cos(a) * r0, h0 + Math.sin(a) * h0));
  }
  for (let i = 0; i <= cap; i++) {
    const a = (i / cap) * (Math.PI / 2);
    pts.push(new THREE.Vector2(Math.cos(a) * r1, len - h1 + Math.sin(a) * h1));
  }
  pts[0].x = 0; pts[pts.length - 1].x = 0;
  return new THREE.LatheGeometry(pts, radial);
}

function ellipsoid(rx: number, ry: number, rz: number, d: Detail): THREE.BufferGeometry {
  const g = d === 'real' ? new THREE.SphereGeometry(1, 16, 12) : new THREE.SphereGeometry(1, 9, 6);
  g.scale(rx, ry, rz);
  return g;
}

/**
 * Anatomy per kind, in units of the animal's own height (the whole rig is scaled to ANIMAL_HEIGHT
 * afterwards). These numbers ARE the animal: a horse is a long neck carried high on long legs, a cow is
 * a deep barrel on short legs with its head forward, a deer is slender legs and a small head held up, a
 * dog is a short body, a snout and a tail that curls up.
 */
const ANATOMY = {
  horse: { bL: 0.9, bR: 0.165, bW: 0.78, bY: 0.6, legR: 0.03, neckL: 0.4, neckTilt: 0.62, neckR: 0.075, headL: 0.3, headR: 0.06, snout: 0.62, droop: 0.78, ear: 'up', tail: 'hair', mane: true, horns: 'none', antlers: false, hump: false, paw: false, stripes: false, beard: false },
  cow:   { bL: 0.95, bR: 0.2, bW: 0.86, bY: 0.62, legR: 0.046, neckL: 0.22, neckTilt: 1.0, neckR: 0.095, headL: 0.27, headR: 0.075, snout: 0.85, droop: 0.75, ear: 'side', tail: 'tuft', mane: false, horns: 'cow', antlers: false, hump: true, paw: false, stripes: false, beard: false },
  deer:  { bL: 0.72, bR: 0.12, bW: 0.74, bY: 0.6, legR: 0.022, neckL: 0.34, neckTilt: 0.42, neckR: 0.05, headL: 0.2, headR: 0.05, snout: 0.5, droop: 0.95, ear: 'big', tail: 'short', mane: false, horns: 'none', antlers: true, hump: false, paw: false, stripes: false, beard: false },
  dog:   { bL: 0.92, bR: 0.17, bW: 0.78, bY: 0.55, legR: 0.045, neckL: 0.26, neckTilt: 0.6, neckR: 0.1, headL: 0.36, headR: 0.12, snout: 0.45, droop: 0.6, ear: 'up', tail: 'curl', mane: false, horns: 'none', antlers: false, hump: false, paw: true, stripes: false, beard: false },
  // Thin legs under a light body, horns swept BACK, a beard and a flicking tail — never a small cow.
  goat:  { bL: 0.9, bR: 0.15, bW: 0.74, bY: 0.62, legR: 0.03, neckL: 0.28, neckTilt: 0.45, neckR: 0.06, headL: 0.25, headR: 0.068, snout: 0.55, droop: 0.9, ear: 'side', tail: 'flick', mane: false, horns: 'goat', antlers: false, hump: false, paw: false, stripes: false, beard: true },
  // The catalogue's own tell: the shoulders are the highest point, the tail is nearly the body's length,
  // the broad head is carried LOW and level, and the paws are large. A deer with stripes is not a tiger.
  tiger: { bL: 1.3, bR: 0.21, bW: 0.86, bY: 0.6, legR: 0.058, neckL: 0.18, neckTilt: 1.2, neckR: 0.14, headL: 0.3, headR: 0.15, snout: 0.62, droop: 0.25, ear: 'round', tail: 'long', mane: false, horns: 'none', antlers: false, hump: false, paw: true, stripes: true, beard: false },
} as const;

/**
 * A quadruped with real anatomy and a real GAIT.
 *
 * 🔒 SILHOUETTE, NOT BOXES (admin 2026-10-05, Phase 2). The body is a lathed barrel, deeper at the chest
 * than the rump; legs are tapered, thick at the shoulder and fine at the cannon, ending in hooves or paws;
 * the neck rises from the chest and the head tapers to a muzzle with eyes, ears and a dark nose. Each kind
 * carries what identifies it at a glance: a horse's mane and hair tail, an Indian cow's hump and horns, a
 * deer's antlers and white scut, a dog's snout and curled tail.
 *
 * The gait is the other half: a four-legged animal moves DIAGONAL pairs together (front-left with
 * rear-right). Move all four in phase and it reads as a toy being dragged.
 */
export function createAnimal(options: AnimalOptions = {}): Animal {
  const d = tier(options);
  const real = d === 'real';
  const kind = options.kind ?? 'deer';
  // 🔴 SIZE BY KIND. Every kind used to default to 1.4 m, so a dog stood as tall as a horse — the four
  // animals rendered as one animal four times. Real heights to the top of the head, roughly.
  const H = options.height ?? ANIMAL_HEIGHT[kind];
  const A = ANATOMY[kind] ?? ANATOMY.deer;
  const col = options.color ?? (kind === 'cow' ? 0xd8cfc2 : kind === 'dog' ? 0x9a6b3f : kind === 'tiger' ? 0xd2782a : kind === 'goat' ? 0x5a463a : 0x8a5f38);
  // The hide is the near-white PLASTER grain, so the tint IS the animal's colour. It used to be 'fabric',
  // whose own texture is blue-grey: multiplied by a tint it turned a white cow purple and browns black.
  const hide = shared('plaster', d, col, 3);
  const dark = new THREE.MeshStandardMaterial({ color: 0x2a211a, roughness: 0.8, metalness: 0 });
  const hair = new THREE.MeshStandardMaterial({ color: kind === 'horse' ? 0x2b1d14 : 0x3a2c22, roughness: 0.95, metalness: 0 });
  const radial = real ? 14 : 7;
  const root = new THREE.Group();
  const rig = new THREE.Group();   // built at unit height, then scaled so the head lands on H
  root.add(rig);
  const torso = new THREE.Group(); // body, neck and tail move together; the legs stay planted
  rig.add(torso);

  // Body: a barrel lathed along its length — rounded rump, deepest at the chest.
  const prof = [[0, -0.5], [0.55, -0.48], [0.86, -0.4], [0.95, -0.2], [0.93, 0], [0.98, 0.2], [1, 0.32], [0.82, 0.44], [0.45, 0.49], [0, 0.5]];
  const bodyGeo = new THREE.LatheGeometry(prof.map(([r, y]) => new THREE.Vector2(r * A.bR, y * A.bL)), radial + 4);
  bodyGeo.rotateX(Math.PI / 2);          // length along +Z, chest at the front
  bodyGeo.scale(A.bW, 1, 1);
  const body = mesh(bodyGeo, hide, d);
  body.position.y = A.bY;
  torso.add(body);
  if (A.hump) {
    // The zebu hump over the shoulders — the Indian cow's silhouette.
    const hump = mesh(ellipsoid(A.bR * 0.42, A.bR * 0.4, A.bR * 0.55, d), hide, d);
    hump.position.set(0, A.bY + A.bR * 0.82, A.bL * 0.3);
    torso.add(hump);
  }

  if (A.stripes) {
    // A tiger's stripes: dark bands over the back and flanks, following the barrel's own curve.
    const rAt = (f: number) => {
      for (let i = 1; i < prof.length; i++) {
        const [r1, y1] = prof[i], [r0, y0] = prof[i - 1];
        if (f <= y1) return (r0 + ((f - y0) / Math.max(1e-6, y1 - y0)) * (r1 - r0)) * A.bR;
      }
      return A.bR;
    };
    const bands: THREE.Mesh[] = [];
    for (let i = 0; i < 8; i++) {
      const f = -0.38 + i * 0.1;
      const rr = rAt(f) * 1.015;
      const geo = new THREE.CylinderGeometry(rr, rr, A.bL * 0.035, 14, 1, true, Math.PI / 2 + 0.25, Math.PI - 0.5);
      geo.rotateX(Math.PI / 2);
      geo.scale(A.bW, 1, 1);
      const band = new THREE.Mesh(geo);
      band.position.set(0, A.bY, f * A.bL);
      band.rotation.z = (i % 2 ? 1 : -1) * 0.08;
      bands.push(band);
    }
    const stripeMat = new THREE.MeshStandardMaterial({ color: 0x1a1410, roughness: 0.9, side: THREE.DoubleSide });
    torso.add(mesh(mergeGeometries(bands), stripeMat, d));
  }

  // Neck: rises from the top of the chest, leaning forward by neckTilt.
  const neck = new THREE.Group();
  neck.position.set(0, A.bY + A.bR * 0.45, A.bL * 0.38);
  neck.rotation.x = A.neckTilt;
  torso.add(neck);
  const neckMesh = mesh(taperGeo(A.neckR * 1.35, A.neckR, A.neckL, radial), hide, d);
  neckMesh.scale.x = 0.8;
  neck.add(neckMesh);
  if (A.mane) {
    const mane = mesh(taperGeo(A.neckR * 0.5, A.neckR * 0.35, A.neckL * 1.02, radial), hair, d);
    mane.scale.set(0.35, 1, 1);
    mane.position.z = -A.neckR * 0.75;
    neck.add(mane);
  }

  // Head: tapers from the cranium to the muzzle, carried forward and tipped down by droop.
  const head = new THREE.Group();
  head.position.y = A.neckL;
  head.rotation.x = A.droop - A.neckTilt;
  neck.add(head);
  const headGeo = taperGeo(A.headR, A.headR * A.snout, A.headL, radial);
  headGeo.rotateX(Math.PI / 2);           // its length along +Z
  headGeo.translate(0, 0, -A.headR * 0.7);
  // The head's parts are baked into one mesh per material — a head of eight pieces is one draw call
  // for the hide, one for the dark nose and eyes, one for horns or antlers.
  const part = (geo: THREE.BufferGeometry) => new THREE.Mesh(geo);
  const headMesh = part(headGeo);
  headMesh.scale.set(0.82, 1, 1);
  const hideParts: THREE.Mesh[] = [headMesh];
  const darkParts: THREE.Mesh[] = [];
  const hornParts: THREE.Mesh[] = [];
  const tipZ = A.headL - A.headR * 0.7;
  const nose = part(ellipsoid(A.headR * A.snout * 0.75, A.headR * A.snout * 0.6, A.headR * 0.25, d));
  nose.position.set(0, 0, tipZ - A.headR * 0.12);
  darkParts.push(nose);
  for (const side of [-1, 1]) {
    if (real) {
      const eye = part(ellipsoid(A.headR * 0.16, A.headR * 0.16, A.headR * 0.12, d));
      eye.position.set(side * A.headR * 0.68, A.headR * 0.35, A.headR * 0.15);
      darkParts.push(eye);
    }
    // Ears: upright and pointed (horse, dog), big and spread (deer), out to the side (cow).
    const earLen = A.ear === 'big' ? A.headR * 1.7 : A.ear === 'side' ? A.headR * 1.0 : A.ear === 'round' ? A.headR * 0.5 : A.headR * 0.95;
    const ear = part(taperGeo(A.headR * 0.28, A.headR * 0.06, earLen, real ? 8 : 5));
    ear.scale.z = 0.45;
    ear.position.set(side * A.headR * 0.5, A.headR * 0.65, -A.headR * 0.35);
    ear.rotation.z = -side * (A.ear === 'side' ? 1.35 : A.ear === 'big' ? 0.75 : A.ear === 'round' ? 0.4 : 0.25);
    hideParts.push(ear);
    if (A.horns !== 'none') {
      // A cow's horns rise and spread; a goat's sweep straight back over its neck.
      const goat = A.horns === 'goat';
      const horn = part(taperGeo(A.headR * (goat ? 0.2 : 0.22), A.headR * 0.05, A.headR * (goat ? 1.6 : 1.3), real ? 8 : 5));
      horn.position.set(side * A.headR * (goat ? 0.3 : 0.45), A.headR * 0.8, -A.headR * (goat ? 0.3 : 0.45));
      horn.rotation.set(goat ? -1.15 : -0.35, 0, -side * (goat ? 0.18 : 0.55));
      hornParts.push(horn);
    }
    if (A.antlers) {
      // A main beam sweeping up and back, with two tines off it (posed in the beam's frame, then
      // carried into the head's frame so the whole rack bakes into one mesh).
      const beam = part(taperGeo(A.headR * 0.18, A.headR * 0.09, A.headR * 4, real ? 6 : 4));
      beam.position.set(side * A.headR * 0.4, A.headR * 0.8, -A.headR * 0.4);
      beam.rotation.set(-0.45, 0, -side * 0.45);
      beam.updateMatrix();
      hornParts.push(beam);
      for (const [at, tilt] of [[0.35, 0.9], [0.7, 0.7]]) {
        const tine = part(taperGeo(A.headR * 0.12, A.headR * 0.05, A.headR * 1.6, real ? 6 : 4));
        tine.position.y = A.headR * 4 * at;
        tine.rotation.x = tilt;
        tine.updateMatrix();
        tine.matrix.premultiply(beam.matrix);
        tine.matrix.decompose(tine.position, tine.quaternion, tine.scale);
        hornParts.push(tine);
      }
    }
  }
  if (A.beard) {
    const beard = part(taperGeo(A.headR * 0.22, A.headR * 0.05, A.headR * 0.9, real ? 6 : 4));
    beard.position.set(0, -A.headR * 0.55, tipZ - A.headR * 0.75);
    beard.rotation.x = Math.PI - 0.15;
    darkParts.push(beard);
  }
  head.add(mesh(mergeGeometries(hideParts), hide, d));
  head.add(mesh(mergeGeometries(darkParts), dark, d));
  if (hornParts.length) {
    const hornColor = A.antlers ? 0x6b5338 : 0xcfc3a8;
    head.add(mesh(mergeGeometries(hornParts), new THREE.MeshStandardMaterial({ color: hornColor, roughness: 0.7 }), d));
  }

  // Legs: tapered, thick at the top, fine at the cannon, ending in a hoof or a paw.
  const hipY = A.bY - A.bR * 0.25;
  const footH = A.paw ? A.legR * 1.2 : A.legR * 1.6;
  const upperL = (hipY - footH) * 0.52;
  const lowerL = hipY - footH - upperL;
  const legs: Array<{ hip: THREE.Group; knee: THREE.Group }> = [];
  for (const sz of [1, -1]) {
    for (const sx of [-1, 1]) {
      const hip = new THREE.Group();
      // Inside the barrel's footprint: the top of a leg belongs to the body, it is not bolted beside it.
      hip.position.set(sx * A.bR * A.bW * 0.45, hipY, sz * A.bL * 0.33);
      rig.add(hip);
      const thick = sz < 0 ? 1.6 : 1.35;   // the hindquarters carry the bigger muscle
      const upper = mesh(taperGeo(A.legR * thick, A.legR * 1.05, upperL + A.legR, radial), hide, d);
      upper.rotation.x = Math.PI;          // hangs down from the hip
      upper.position.y = A.legR;
      hip.add(upper);
      const knee = new THREE.Group();
      knee.position.y = -upperL;
      hip.add(knee);
      const lower = mesh(taperGeo(A.legR * 1.0, A.legR * 0.8, lowerL + A.legR * 0.5, radial), hide, d);
      lower.rotation.x = Math.PI;
      lower.position.y = A.legR * 0.5;
      knee.add(lower);
      const foot = A.paw
        ? mesh(ellipsoid(A.legR * 1.15, footH * 0.55, A.legR * 1.6, d), hide, d)
        : mesh(new THREE.CylinderGeometry(A.legR * 0.95, A.legR * 1.2, footH, radial), dark, d);
      foot.position.set(0, -lowerL - footH * 0.5, A.paw ? A.legR * 0.5 : 0);
      knee.add(foot);
      legs.push({ hip, knee });
    }
  }

  // Tail: a long hair tail (horse), a thin tail with a tuft (cow), a white scut (deer), a curl (dog).
  const tail = new THREE.Group();
  tail.position.set(0, A.bY + A.bR * 0.55, -A.bL * 0.47);
  torso.add(tail);
  if (A.tail === 'hair') {
    const t = mesh(taperGeo(A.legR * 1.4, A.legR * 0.6, A.bY * 0.75, radial), hair, d);
    t.rotation.x = Math.PI + 0.3;      // down and BACK, away from the rump
    tail.add(t);
  } else if (A.tail === 'tuft') {
    const len = A.bY * 0.7, lean = 0.12;
    const t = mesh(taperGeo(A.legR * 0.45, A.legR * 0.35, len, real ? 6 : 4), hide, d);
    t.rotation.x = Math.PI + lean;
    tail.add(t);
    // The tuft sits ON the tail's tip, wherever the lean puts it.
    const tuft = mesh(ellipsoid(A.legR * 0.7, A.legR * 2.2, A.legR * 0.7, d), hair, d);
    tuft.position.set(0, -Math.cos(lean) * len, -Math.sin(lean) * len);
    tail.add(tuft);
  } else if (A.tail === 'long') {
    // Nearly the body's length, heavy at the root, hanging back and lifting at the tip.
    const t = mesh(taperGeo(A.legR * 0.75, A.legR * 0.45, A.bL * 0.82, radial), hide, d);
    t.rotation.x = Math.PI + 1.05;
    tail.add(t);
  } else if (A.tail === 'flick') {
    const t = mesh(taperGeo(A.legR * 0.7, A.legR * 0.3, A.bR * 0.6, real ? 6 : 4), hide, d);
    t.rotation.x = -0.5;
    tail.add(t);
  } else if (A.tail === 'short') {
    const t = mesh(ellipsoid(A.bR * 0.25, A.bR * 0.4, A.bR * 0.18, d), new THREE.MeshStandardMaterial({ color: 0xece6da, roughness: 0.9 }), d);
    t.position.z = -A.bR * 0.05;
    tail.add(t);
  } else {
    const t = mesh(taperGeo(A.legR * 0.9, A.legR * 0.45, A.bL * 0.38, radial), hide, d);
    t.rotation.x = -0.6;                 // up and back: a dog's tail is carried, not dragged
    tail.add(t);
  }

  let phase = 0;
  const update = (dt: number, speed: number) => {
    const moving = speed > 0.05;
    phase += dt * (moving ? Math.min(2.5 + speed * 1.1, 11) : 1.6);
    const swing = moving ? Math.min(0.3 + speed * 0.05, 0.75) : 0.03;
    // DIAGONAL PAIRS: legs 0 (front-left) and 3 (rear-right) share a phase.
    const pair = [0, 1, 1, 0];
    for (let i = 0; i < legs.length; i++) {
      const s = Math.sin(phase + pair[i] * Math.PI);
      legs[i].hip.rotation.x = s * swing;
      legs[i].knee.rotation.x = Math.max(0, -s * swing * 1.3);
    }
    torso.position.y = moving ? Math.abs(Math.sin(phase * 2)) * 0.012 : 0;
    neck.rotation.x = A.neckTilt + (moving ? 0.05 + swing * 0.1 : Math.sin(phase * 0.5) * 0.04);
    tail.rotation.x = Math.sin(phase * 0.8) * 0.14;
  };
  update(0, 0);
  // Land the top of the head on H exactly, whatever the anatomy table adds up to.
  rig.updateMatrixWorld(true);
  const top = new THREE.Box3().setFromObject(rig).max.y;
  rig.scale.setScalar(H / (top > 0 ? top : 1));
  return { root, update };
}

// ── MOTORCYCLE ───────────────────────────────────────────────────────────────────────────────────
export interface MotorcycleOptions extends BaseOpts { color?: number; length?: number; kind?: 'sport' | 'commuter' | 'cruiser' }
export interface Motorcycle {
  root: THREE.Group;
  /** Attach a rider here — createHumanoid().root goes straight in, already seated and facing forward. */
  seat: THREE.Object3D;
  /** Lean into a corner (radians, + is the rider's RIGHT). A bike that corners flat reads as a prop on rails. */
  lean: (radians: number) => void;
  /**
   * Turn the bars (radians, + is the rider's LEFT — +Z turned toward +X). Moves the forks, wheel,
   * mudguard and headlight together, as one assembly.
   */
  steer: (radians: number) => void;
  /**
   * Spin the wheels from speed in m/s (forward speed turns them forward). Still wheels under a moving
   * bike is the oldest tell there is. driveVehicle(bike.root, …) already does this — call roll() only
   * when you move the bike yourself.
   */
  roll: (speed: number, dt: number) => void;
  /**
   * 🔴 LEAN AND BARS FROM THE RAW INPUT AXIS — call this every frame with \`input.axis()\`, never lean() and
   * steer() with a sign you worked out. LEFT (axis.x = −1) leans the bike and turns its bars to the
   * rider's LEFT, the way driveVehicle turns it; RIGHT the other way. The lean grows with speed (a bike
   * standing still does not lean) and eases in, so a key press does not snap it over.
   *
   * WHY (admin 2026-10-11, build 46e2d74b, "left dabane par right"): the kit's own example used to read
   * \`bike.lean(-steerInput * 0.5); bike.steer(steerInput * 0.3)\` — with steerInput = axis.x that leaned
   * the bike and turned its bars RIGHT on LEFT, while driveVehicle turned it left. The sign belongs to
   * the bike, like the throttle and heading signs belong to driveVehicle.
   */
  ride: (axis: { x: number; y: number }, speed: number, dt: number) => void;
}

/** Shared by the motorcycle and the bicycle: the lean and the bars, from the raw axis (see Motorcycle.ride). */
function rideFromAxis(root: THREE.Object3D, steerGroup: THREE.Object3D, axis: { x: number; y: number }, speed: number, dt: number): void {
  const x = Math.max(-1, Math.min(1, axis.x || 0));
  const want = x * 0.5 * Math.min(1, Math.abs(speed) / 6);   // + lean is the rider's right, so LEFT (−1) leans left
  const k = Math.min(1, Math.max(0, dt) * 8);
  root.rotation.z += (want - root.rotation.z) * k;
  steerGroup.rotation.y = -x * 0.3;                           // + bars are the rider's left, so LEFT (−1) turns left
}

/**
 * A motorcycle at real proportions: 2.05 m long, 1.35 m WHEELBASE, 0.30 m wheel radius, 0.80 m seat
 * height, 0.72 m across the bars. Those five numbers are most of why it reads as a bike.
 *
 * 🔴 THE ONE THING THAT DECIDES IT, AND THE ONE EVERY IMPROVISED BIKE GETS WRONG: a motorcycle is
 * mostly AIR. The wheels sit far apart with an open gap beneath the engine, the tank-to-tail line
 * falls backwards, and the forks are RAKED — not vertical. A body blob bridging two cylinders has
 * none of those, which is precisely why it reads as a toy however good the lighting is.
 *
 * \`real\` adds what you only notice up close and miss instantly when it is gone: a separate tyre and
 * rim with spokes, a front disc and caliper, the swingarm and chain run, an exhaust that leaves the
 * engine and ends in a can, mudguards over both wheels, mirrors, footpegs, and a headlight and tail
 * light that actually EMIT.
 */
export function createMotorcycle(options: MotorcycleOptions = {}): Motorcycle {
  const d = tier(options);
  const L = options.length ?? 2.05;
  const kind = options.kind ?? 'sport';
  const paint = options.color ?? 0xc4231f;

  const wheelR = L * 0.146;                                  // ~0.30 m — a 17" rim plus tyre
  const base = L * (kind === 'cruiser' ? 0.7 : 0.659);       // wheelbase: a cruiser is longer
  const seatY = L * (kind === 'cruiser' ? 0.34 : 0.39);      // ~0.80 m; cruisers sit lower
  const barW = L * 0.35;                                     // ~0.72 m across the grips
  const rake = kind === 'cruiser' ? 0.56 : kind === 'commuter' ? 0.44 : 0.46;  // fork angle, radians

  const root = new THREE.Group();

  const paintMat = d === 'real'
    ? new THREE.MeshPhysicalMaterial({ color: paint, roughness: 0.24, metalness: 0.8, clearcoat: 1, clearcoatRoughness: 0.07 })
    : new THREE.MeshStandardMaterial({ color: paint, roughness: 0.5, metalness: 0.3 });
  const chrome = new THREE.MeshStandardMaterial({ color: 0xcfd6de, roughness: 0.18, metalness: 1 });
  const engineMat = new THREE.MeshStandardMaterial({ color: 0x3b4046, roughness: 0.45, metalness: 0.9 });
  const matte = new THREE.MeshStandardMaterial({ color: 0x1b1e22, roughness: 0.72, metalness: 0.25 });
  const tyreMat = shared('fabric', d, 0x121418, 2);
  const seatMat = shared('fabric', d, 0x15171a, 2);
  const seg = d === 'real' ? 22 : 10;

  /** One wheel, as a GROUP so it can be rolled and steered independently of the frame. */
  const makeWheel = (radius: number, width: number): THREE.Group => {
    const w = new THREE.Group();
    const tyre = mesh(new THREE.TorusGeometry(radius * 0.86, radius * 0.15, d === 'real' ? 10 : 6, seg), tyreMat, d);
    tyre.rotation.y = Math.PI / 2;
    w.add(tyre);
    if (d === 'real') {
      const rim = mesh(new THREE.CylinderGeometry(radius * 0.72, radius * 0.72, width, seg), chrome, d);
      rim.rotation.z = Math.PI / 2;
      w.add(rim);
      // Spokes: five, because the gaps are what stop a wheel reading as a solid disc.
      for (let i = 0; i < 5; i++) {
        const spoke = mesh(new THREE.BoxGeometry(width * 0.6, radius * 1.34, radius * 0.09), chrome, d);
        spoke.rotation.x = (i * Math.PI) / 5;
        w.add(spoke);
      }
      const hub = mesh(new THREE.CylinderGeometry(radius * 0.2, radius * 0.2, width * 1.25, 10), engineMat, d);
      hub.rotation.z = Math.PI / 2;
      w.add(hub);
    } else {
      const disc = mesh(new THREE.CylinderGeometry(radius * 0.7, radius * 0.7, width * 0.9, seg), matte, d);
      disc.rotation.z = Math.PI / 2;
      w.add(disc);
    }
    w.name = 'wheel';
    w.userData.radius = radius;   // rollWheels() turns it at exactly the rate this wheel rolls
    return w;
  };

  // ── REAR: wheel, swingarm and the chain run ───────────────────────────────────────────────────
  const rearWheel = makeWheel(wheelR, L * 0.075);
  rearWheel.position.set(0, wheelR, -base / 2);
  root.add(rearWheel);

  if (d === 'real') {
    for (const side of [-1, 1]) {
      const arm = mesh(new THREE.BoxGeometry(L * 0.022, L * 0.038, base * 0.42), matte, d);
      arm.position.set(side * L * 0.048, wheelR * 1.02, -base * 0.29);
      arm.rotation.x = 0.06;
      root.add(arm);
    }
    const sprocket = mesh(new THREE.CylinderGeometry(wheelR * 0.34, wheelR * 0.34, L * 0.012, 14), chrome, d);
    sprocket.rotation.z = Math.PI / 2;
    sprocket.position.set(L * 0.055, wheelR, -base / 2);
    root.add(sprocket);
    const chain = mesh(new THREE.BoxGeometry(L * 0.008, wheelR * 0.5, base * 0.34), matte, d);
    chain.position.set(L * 0.055, wheelR * 1.05, -base * 0.33);
    root.add(chain);
    // Rear shock, visibly angled — a vertical strut looks like scaffolding.
    const shock = mesh(new THREE.CylinderGeometry(L * 0.014, L * 0.014, L * 0.17, 8), chrome, d);
    shock.position.set(0, wheelR * 1.75, -base * 0.2);
    shock.rotation.x = -0.4;
    root.add(shock);
  }

  // ── ENGINE: the mass low and CENTRAL, with daylight under it ───────────────────────────────────
  const engine = mesh(new THREE.BoxGeometry(L * 0.17, L * 0.16, L * 0.2), engineMat, d);
  engine.position.set(0, wheelR * 1.15, -L * 0.02);
  root.add(engine);
  if (d === 'real') {
    // Cooling fins: three thin plates. Nothing says "engine" faster at this scale.
    for (let i = 0; i < 3; i++) {
      const fin = mesh(new THREE.BoxGeometry(L * 0.19, L * 0.012, L * 0.19), chrome, d);
      fin.position.set(0, wheelR * 1.15 + (i - 1) * L * 0.042, -L * 0.02);
      root.add(fin);
    }
    // Exhaust: header out of the engine, then a can along the right side, rising slightly.
    const header = mesh(new THREE.CylinderGeometry(L * 0.017, L * 0.017, L * 0.3, 10), chrome, d);
    header.position.set(L * 0.05, wheelR * 0.8, L * 0.05);
    header.rotation.set(Math.PI / 2 - 0.25, 0, 0.18);
    root.add(header);
    const can = mesh(new THREE.CylinderGeometry(L * 0.033, L * 0.028, L * 0.36, 12), chrome, d);
    can.position.set(L * 0.075, wheelR * 1.15, -L * 0.24);
    can.rotation.set(Math.PI / 2 - 0.12, 0, 0.1);
    root.add(can);
    for (const side of [-1, 1]) {
      const peg = mesh(new THREE.CylinderGeometry(L * 0.009, L * 0.009, L * 0.05, 6), chrome, d);
      peg.position.set(side * L * 0.085, wheelR * 0.72, -L * 0.06);
      peg.rotation.z = Math.PI / 2;
      root.add(peg);
    }
  }

  // ── FRAME: a spine from the steering head down to the swingarm pivot ───────────────────────────
  const spine = mesh(new THREE.BoxGeometry(L * 0.05, L * 0.05, base * 0.5), matte, d);
  spine.position.set(0, seatY * 0.92, L * 0.06);
  spine.rotation.x = 0.2;
  root.add(spine);

  // ── TANK: the single most bike-defining shape. Widest at the knees, tapering to the seat ───────
  const tank = mesh(new THREE.BoxGeometry(L * 0.19, L * 0.14, L * 0.3), paintMat, d);
  tank.position.set(0, seatY * 1.02, L * 0.12);
  tank.rotation.x = -0.07;
  root.add(tank);
  if (d === 'real') {
    const tankNose = mesh(new THREE.BoxGeometry(L * 0.13, L * 0.1, L * 0.12), paintMat, d);
    tankNose.position.set(0, seatY * 1.04, L * 0.28);
    tankNose.rotation.x = -0.22;
    root.add(tankNose);
    const cap = mesh(new THREE.CylinderGeometry(L * 0.026, L * 0.026, L * 0.012, 12), chrome, d);
    cap.position.set(0, seatY * 1.11, L * 0.14);
    root.add(cap);
  }

  // ── SEAT + TAIL: the line that FALLS toward the back. Flat here and the bike reads as a bench ──
  const seatMesh = mesh(new THREE.BoxGeometry(L * 0.13, L * 0.05, L * 0.3), seatMat, d);
  seatMesh.position.set(0, seatY, -L * 0.11);
  seatMesh.rotation.x = kind === 'cruiser' ? 0.02 : -0.06;
  root.add(seatMesh);
  const tail = mesh(new THREE.BoxGeometry(L * 0.1, L * 0.07, L * 0.18), paintMat, d);
  tail.position.set(0, seatY * 1.06, -L * 0.29);
  tail.rotation.x = kind === 'sport' ? -0.3 : -0.12;   // a sport tail kicks UP; that is its signature
  root.add(tail);

  // The rider's anchor: at the seat, facing -Z like the bike. Empty until a game puts someone on it.
  const seatAnchor = new THREE.Object3D();
  seatAnchor.position.set(0, seatY, -L * 0.08);
  seatAnchor.name = 'seat';
  root.add(seatAnchor);

  // ── FRONT: ONE steering group, so bars, forks, wheel, mudguard and light turn TOGETHER ─────────
  //
  // 🔴 THE RAKE HAS TO BE PAID FOR, OR THE WHEELBASE IS NOT THE WHEELBASE. A raked fork carries its
  // wheel FORWARD of the steering head by sin(rake) x forkLen — about 0.32 m on this bike. Hang the
  // forks off a head placed at base/2 and the real wheelbase comes out ~1.62 m instead of 1.35: a
  // stretched, chopper-ish machine that is not what anyone asked for, and nothing in the render says
  // so. The head is therefore set BACK by exactly that offset, and the arithmetic below is what makes
  // the five numbers in the doc comment true rather than aspirational.
  const headY = seatY * 1.15;                              // steering-head height
  const forkLen = (headY - wheelR) / Math.cos(rake);        // reach the ground AT the rake, not beside it
  const frontZ = Math.sin(rake) * forkLen;                  // how far the rake throws the wheel forward
  const steerGroup = new THREE.Group();
  steerGroup.position.set(0, headY, base / 2 - frontZ);
  steerGroup.name = 'steer';
  root.add(steerGroup);

  // Forks are RAKED. Vertical forks are the second-clearest sign of an improvised bike.
  // NEGATIVE rotation.x, because a rotation about +X swings -Y toward -Z: the positive sign would
  // rake the forks BACKWARDS, under the engine.
  for (const side of [-1, 1]) {
    const fork = mesh(new THREE.CylinderGeometry(L * 0.017, L * 0.019, forkLen, d === 'real' ? 10 : 6), chrome, d);
    fork.position.set(side * L * 0.048, (-forkLen / 2) * Math.cos(rake), (forkLen / 2) * Math.sin(rake));
    fork.rotation.x = -rake;
    steerGroup.add(fork);
  }
  const frontWheel = makeWheel(wheelR * 0.98, L * 0.055);
  frontWheel.position.set(0, -(headY - wheelR), frontZ);
  steerGroup.add(frontWheel);

  const bar = mesh(new THREE.CylinderGeometry(L * 0.012, L * 0.012, barW, 8), matte, d);
  bar.rotation.z = Math.PI / 2;
  bar.position.set(0, L * 0.03, 0);
  steerGroup.add(bar);

  if (d === 'real') {
    const clamp = mesh(new THREE.BoxGeometry(L * 0.13, L * 0.025, L * 0.05), matte, d);
    clamp.position.set(0, L * 0.01, L * 0.01);
    steerGroup.add(clamp);
    for (const side of [-1, 1]) {
      const grip = mesh(new THREE.CylinderGeometry(L * 0.017, L * 0.017, L * 0.055, 8), matte, d);
      grip.rotation.z = Math.PI / 2;
      grip.position.set(side * (barW / 2 - L * 0.03), L * 0.03, 0);
      steerGroup.add(grip);
      const mirror = mesh(new THREE.BoxGeometry(L * 0.035, L * 0.022, L * 0.012), matte, d);
      mirror.position.set(side * (barW / 2 - L * 0.02), L * 0.08, -L * 0.01);
      steerGroup.add(mirror);
    }
    // Front disc + caliper. A brakeless front wheel is a detail people feel without naming.
    const disc = mesh(new THREE.CylinderGeometry(wheelR * 0.55, wheelR * 0.55, L * 0.006, 18), chrome, d);
    disc.rotation.z = Math.PI / 2;
    disc.position.copy(frontWheel.position);
    disc.position.x = L * 0.04;
    steerGroup.add(disc);
    const caliper = mesh(new THREE.BoxGeometry(L * 0.016, L * 0.05, L * 0.035), matte, d);
    caliper.position.set(L * 0.04, frontWheel.position.y + wheelR * 0.55, frontWheel.position.z - L * 0.02);
    steerGroup.add(caliper);
    // Mudguard hugging the tyre — a wheel with clear sky above it looks unfinished.
    const guard = mesh(new THREE.BoxGeometry(L * 0.075, L * 0.014, wheelR * 1.5), paintMat, d);
    guard.position.set(0, frontWheel.position.y + wheelR * 0.95, frontWheel.position.z);
    steerGroup.add(guard);
  }

  // Lights that EMIT. An unlit "light" is a coloured sticker, on a bike as much as on a car.
  const head = new THREE.Mesh(
    new THREE.SphereGeometry(L * 0.045, 12, 10),
    new THREE.MeshBasicMaterial({ color: 0xfff4d2 }),
  );
  head.position.set(0, -L * 0.01, L * 0.06);
  head.scale.set(1, 0.85, 0.55);
  steerGroup.add(head);
  const tailLight = new THREE.Mesh(
    new THREE.BoxGeometry(L * 0.055, L * 0.022, L * 0.012),
    new THREE.MeshBasicMaterial({ color: 0xe02a1c }),
  );
  tailLight.position.set(0, seatY * 1.08, -L * 0.375);
  root.add(tailLight);

  markVehicleBody(root);
  return {
    root,
    seat: seatAnchor,
    lean: (radians: number) => { root.rotation.z = radians; },
    steer: (radians: number) => { steerGroup.rotation.y = radians; },
    // The ONE wheel-spin rule (rollWheels). This used to subtract, so the wheels turned BACKWARDS as the
    // bike rode forwards — the same "reversed" class as the camera and the lean.
    roll: (speed: number, dt: number) => rollWheels(root, speed, dt),
    ride: (axis, speed, dt) => rideFromAxis(root, steerGroup, axis, speed, dt),
  };
}

// ── BICYCLE ──────────────────────────────────────────────────────────────────────────────────────
export interface BicycleOptions extends BaseOpts { color?: number; length?: number }

/**
 * A pedal cycle — 1.75 m long, 1.05 m wheelbase, 0.34 m wheel radius, and a DIAMOND frame.
 *
 * It is not a small motorcycle: the frame is open tubing you can see through, the wheels are larger
 * and far thinner, and there is no engine mass in the middle. Building it as a shrunken motorbike is
 * why most generated cycles look wrong.
 */
export function createBicycle(options: BicycleOptions = {}): Motorcycle {
  const d = tier(options);
  const L = options.length ?? 1.75;
  const wheelR = L * 0.194;
  const base = L * 0.6;
  const seatY = L * 0.55;
  const frameMat = new THREE.MeshStandardMaterial({ color: options.color ?? 0x1e88d6, roughness: 0.32, metalness: 0.7 });
  const matte2 = new THREE.MeshStandardMaterial({ color: 0x1b1e22, roughness: 0.75, metalness: 0.2 });
  const chrome2 = new THREE.MeshStandardMaterial({ color: 0xcfd6de, roughness: 0.2, metalness: 1 });
  const tyre2 = shared('fabric', d, 0x14161a, 2);
  const root = new THREE.Group();
  const seg2 = d === 'real' ? 20 : 10;

  const makeThinWheel = (): THREE.Group => {
    const w = new THREE.Group();
    const t = mesh(new THREE.TorusGeometry(wheelR * 0.9, wheelR * 0.07, 8, seg2), tyre2, d);
    t.rotation.y = Math.PI / 2;
    w.add(t);
    if (d === 'real') {
      for (let i = 0; i < 6; i++) {
        const spoke = mesh(new THREE.BoxGeometry(L * 0.004, wheelR * 1.7, L * 0.004), chrome2, d);
        spoke.rotation.x = (i * Math.PI) / 6;
        w.add(spoke);
      }
    }
    w.name = 'wheel';
    w.userData.radius = wheelR;   // rollWheels() turns it at exactly the rate this wheel rolls
    return w;
  };

  const rear = makeThinWheel(); rear.position.set(0, wheelR, -base / 2); root.add(rear);

  const tube = (len: number, x: number, y: number, z: number, rx: number): void => {
    const t = mesh(new THREE.CylinderGeometry(L * 0.013, L * 0.013, len, 8), frameMat, d);
    t.position.set(x, y, z); t.rotation.x = rx; root.add(t);
  };
  tube(base * 0.62, 0, seatY * 0.82, L * 0.02, Math.PI / 2 - 0.16);   // top tube
  tube(base * 0.6, 0, seatY * 0.5, L * 0.02, Math.PI / 2 + 0.1);       // down tube
  tube(seatY * 0.6, 0, seatY * 0.62, -L * 0.13, 0.25);                 // seat tube
  tube(base * 0.42, 0, wheelR * 1.05, -L * 0.16, Math.PI / 2 - 0.06);  // chain stay

  const saddle = mesh(new THREE.BoxGeometry(L * 0.055, L * 0.025, L * 0.13), matte2, d);
  saddle.position.set(0, seatY, -L * 0.14);
  root.add(saddle);
  const seatAnchor = new THREE.Object3D();
  seatAnchor.position.set(0, seatY, -L * 0.12);
  seatAnchor.name = 'seat';
  root.add(seatAnchor);

  if (d === 'real') {
    const crank = mesh(new THREE.CylinderGeometry(wheelR * 0.28, wheelR * 0.28, L * 0.01, 14), chrome2, d);
    crank.rotation.z = Math.PI / 2;
    crank.position.set(0, wheelR * 1.0, -L * 0.02);
    root.add(crank);
    for (const side of [-1, 1]) {
      const pedal = mesh(new THREE.BoxGeometry(L * 0.03, L * 0.012, L * 0.06), matte2, d);
      pedal.position.set(side * L * 0.055, wheelR * 0.78, -L * 0.02);
      root.add(pedal);
    }
  }

  // Same rake arithmetic as the motorcycle — a cycle's fork is raked too, and the wheelbase has to
  // survive it. See the comment there for why the offset is subtracted rather than guessed.
  const rake2 = 0.3;
  const headY2 = seatY * 1.05;
  const forkLen2 = (headY2 - wheelR) / Math.cos(rake2);
  const frontZ2 = Math.sin(rake2) * forkLen2;
  const steerGroup = new THREE.Group();
  steerGroup.position.set(0, headY2, base / 2 - frontZ2);
  steerGroup.name = 'steer';
  root.add(steerGroup);
  for (const side of [-1, 1]) {
    const fork = mesh(new THREE.CylinderGeometry(L * 0.009, L * 0.009, forkLen2, 6), frameMat, d);
    fork.position.set(side * L * 0.03, (-forkLen2 / 2) * Math.cos(rake2), (forkLen2 / 2) * Math.sin(rake2));
    fork.rotation.x = -rake2;
    steerGroup.add(fork);
  }
  const front = makeThinWheel();
  front.position.set(0, -(headY2 - wheelR), frontZ2);
  steerGroup.add(front);
  const bars = mesh(new THREE.CylinderGeometry(L * 0.01, L * 0.01, L * 0.32, 8), matte2, d);
  bars.rotation.z = Math.PI / 2;
  steerGroup.add(bars);

  markVehicleBody(root);
  return {
    root,
    seat: seatAnchor,
    lean: (radians: number) => { root.rotation.z = radians; },
    steer: (radians: number) => { steerGroup.rotation.y = radians; },
    roll: (speed: number, dt: number) => rollWheels(root, speed, dt),   // forward speed turns them forward
    ride: (axis, speed, dt) => rideFromAxis(root, steerGroup, axis, speed, dt),
  };
}
`;

// ─────────────────────────────────────────────────────────────────────────────────────────────────
// ATMOSPHERE — a clock and the weather (2026-10-05, the game-engine taxonomy: sky, weather, world systems).
// A fixed preset is a photograph; a running day and changing weather make one level many places.
// ─────────────────────────────────────────────────────────────────────────────────────────────────
const ATMOSPHERE = `import * as THREE from 'three';
import type { AppliedLighting } from './lighting';

/**
 * A world that LIVES: the sun crosses the sky, evening turns orange, night falls with stars and the
 * street lights come on — and the weather changes: clouds roll in, rain falls and the road darkens with
 * it, a monsoon storm flashes and thunders, snow drifts, fog closes in, a dust storm turns the air brown.
 *
 * A fixed lighting preset is a photograph. The same level at four times of day and in four kinds of
 * weather is sixteen places to play, which is why open-world games keep a clock running.
 *
 * It DRIVES the lights applyLighting() made (it does not add its own), so shadows, fog and reflections
 * all keep agreeing with each other. The fog colour is ALWAYS the sky's horizon colour — the rule that
 * keeps the world from ending at a visible seam, at every hour and in every weather.
 *
 * Rain, snow and dust are computed on the GPU from one buffer each: zero allocation per frame, one draw
 * call per kind, and they follow the camera so a phone never simulates rain it cannot see.
 */
export type WeatherKind = 'clear' | 'cloudy' | 'rain' | 'storm' | 'snow' | 'fog' | 'dust';
export type DayPhase = 'night' | 'dawn' | 'day' | 'dusk';

export interface AtmosphereOptions {
  scene: THREE.Scene;
  renderer: THREE.WebGLRenderer;
  camera: THREE.Camera;
  /** What applyLighting() returned — the lights this drives. */
  lighting: AppliedLighting;
  /** Hour of the day to start at, 0..24. Default 10. */
  hour?: number;
  /** Real seconds for one whole in-game day. 0 stops the clock. Default 600 (ten minutes). */
  dayLength?: number;
  weather?: WeatherKind;
  seed?: number;
  /** 'lite' draws a third of the rain and snow. Default 'real'. */
  detail?: 'real' | 'lite';
  /** Re-bake reflections as the sky changes (needs WebGL). Default true. */
  reflections?: boolean;
}

export interface Atmosphere {
  /** The hour, 0..24. Assign it (or call setHour) to jump the clock. */
  hour: number;
  dayLength: number;
  readonly phase: DayPhase;
  /** 1 at noon, 0 in the dead of night. */
  readonly daylight: number;
  readonly weather: WeatherKind;
  /** How wet the world is, 0..1 — it rises while it rains and dries after. */
  readonly wetness: number;
  /** The lightning flash right now, 0..1. */
  readonly flash: number;
  readonly sky: THREE.Mesh;
  setHour(hour: number): void;
  /** Change the weather, blending over \`seconds\`. */
  setWeather(kind: WeatherKind, seconds?: number): void;
  /** A light or an emissive mesh (a street lamp, a lit window) that comes on at dusk and off at dawn. */
  addNightLight(object: THREE.Light | THREE.Mesh, strength?: number): void;
  /** Materials that darken and shine when wet: roads, roofs, the ground. */
  wet(materials: THREE.Material[]): void;
  /** Called when the phase changes (dawn, day, dusk, night). */
  onPhase?: (phase: DayPhase) => void;
  /** Called at each lightning strike: how far away it was and when its thunder arrives (distance / 343). */
  onLightning?: (distance: number, thunderDelay: number) => void;
  /** Called when the weather changes — start or stop a rain/wind loop here. */
  onWeather?: (kind: WeatherKind) => void;
  /** Advance by dt seconds. Call once a frame (or fixed step) after the camera has moved. */
  update(dt: number): void;
  dispose(): void;
}

// ── The sky through a day ────────────────────────────────────────────────────────────────────────
interface SkyKey {
  hour: number;
  top: number; horizon: number; ground: number;
  key: number; keyI: number;
  hemiSky: number; hemiGround: number; hemiI: number;
  ambient: number; exposure: number; stars: number;
}
const NIGHT: Omit<SkyKey, 'hour'> = { top: 0x0a1430, horizon: 0x22345a, ground: 0x05070d, key: 0xaac4ff, keyI: 0.45, hemiSky: 0x2a3b5c, hemiGround: 0x05070d, hemiI: 0.4, ambient: 0.08, exposure: 1.15, stars: 1 };
const DAY_KEYS: SkyKey[] = [
  { hour: 0, ...NIGHT },
  { hour: 4.6, ...NIGHT },
  { hour: 6, top: 0x34497a, horizon: 0xf4a582, ground: 0x3a2c22, key: 0xffb380, keyI: 1.0, hemiSky: 0xc9a8b8, hemiGround: 0x3d3328, hemiI: 0.55, ambient: 0.12, exposure: 1.05, stars: 0.15 },
  { hour: 7.5, top: 0x3a78c8, horizon: 0xcfe2f2, ground: 0x6b5a3e, key: 0xfff0d6, keyI: 1.9, hemiSky: 0xbfe3ff, hemiGround: 0x6b5a3e, hemiI: 0.85, ambient: 0.14, exposure: 1.0, stars: 0 },
  { hour: 12, top: 0x2f6ecb, horizon: 0xbfd9f2, ground: 0x6b5a3e, key: 0xfff4e0, keyI: 2.3, hemiSky: 0xbfe3ff, hemiGround: 0x6b5a3e, hemiI: 0.9, ambient: 0.15, exposure: 1.0, stars: 0 },
  { hour: 16.5, top: 0x3570c0, horizon: 0xd6dfe6, ground: 0x6b5a3e, key: 0xffe7c4, keyI: 2.0, hemiSky: 0xc4ddf0, hemiGround: 0x6b5a3e, hemiI: 0.85, ambient: 0.15, exposure: 1.0, stars: 0 },
  { hour: 18.3, top: 0x2a2b6b, horizon: 0xff9a56, ground: 0x3a2418, key: 0xff7b3d, keyI: 2.2, hemiSky: 0xffb877, hemiGround: 0x4a2c17, hemiI: 0.65, ambient: 0.17, exposure: 1.05, stars: 0 },
  { hour: 19.3, top: 0x141a40, horizon: 0x7a4a6a, ground: 0x1a1218, key: 0x9a7aa8, keyI: 0.6, hemiSky: 0x4a4a78, hemiGround: 0x120c10, hemiI: 0.45, ambient: 0.1, exposure: 1.1, stars: 0.5 },
  { hour: 20.5, ...NIGHT },
  { hour: 24, ...NIGHT },
];

// ── What each weather does on top of it ─────────────────────────────────────────────────────────
interface WeatherLook { cloud: number; dark: number; dim: number; fog: number; grey: number; rain: number; snow: number; dust: number; lightning: number; wet: number; wind: number }
const WEATHER: Record<WeatherKind, WeatherLook> = {
  clear:  { cloud: 0.12, dark: 0, dim: 1,    fog: 1,    grey: 0,    rain: 0, snow: 0, dust: 0, lightning: 0, wet: 0, wind: 0.2 },
  cloudy: { cloud: 0.7, dark: 0.15,  dim: 0.65, fog: 0.85, grey: 0.3,  rain: 0, snow: 0, dust: 0, lightning: 0, wet: 0, wind: 0.4 },
  rain:   { cloud: 0.92, dark: 0.4, dim: 0.35, fog: 0.55, grey: 0.6,  rain: 1, snow: 0, dust: 0, lightning: 0, wet: 1, wind: 0.5 },
  storm:  { cloud: 1, dark: 0.68,    dim: 0.2,  fog: 0.4,  grey: 0.75, rain: 1, snow: 0, dust: 0, lightning: 1, wet: 1, wind: 1 },
  snow:   { cloud: 0.85, dark: 0.05, dim: 0.5,  fog: 0.5,  grey: 0.7,  rain: 0, snow: 1, dust: 0, lightning: 0, wet: 0, wind: 0.3 },
  fog:    { cloud: 0.5, dark: 0,  dim: 0.55, fog: 0.18, grey: 0.5,  rain: 0, snow: 0, dust: 0, lightning: 0, wet: 0.3, wind: 0.05 },
  dust:   { cloud: 0.3, dark: 0.1,  dim: 0.55, fog: 0.3,  grey: 0.2,  rain: 0, snow: 0, dust: 1, lightning: 0, wet: 0, wind: 1 },
};
const DUST_TINT = new THREE.Color(0xc9a36b);
const SNOW_TINT = new THREE.Color(0xdfe5ec);

const smooth = (t: number) => t * t * (3 - 2 * t);
const wrapHour = (h: number) => ((h % 24) + 24) % 24;

function phaseOf(hour: number): DayPhase {
  if (hour >= 5 && hour < 7) return 'dawn';
  if (hour >= 7 && hour < 17.8) return 'day';
  if (hour >= 17.8 && hour < 20) return 'dusk';
  return 'night';
}

/** The sun's direction at an hour: it rises in the east (+X) at 6, is overhead at 12, sets in the west at 18. */
export function sunDirection(hour: number, out = new THREE.Vector3()): THREE.Vector3 {
  const a = ((hour - 6) / 12) * Math.PI;
  return out.set(Math.cos(a), Math.sin(a), 0.35).normalize();
}

const SKY_VERTEX = [
  'varying vec3 vDir;',
  'void main() {',
  '  vDir = normalize(position);',
  '  vec4 p = projectionMatrix * modelViewMatrix * vec4(position, 1.0);',
  '  gl_Position = p.xyww;',                       // on the far plane: never in front of anything
  '}',
].join('\\n');

const SKY_FRAGMENT = [
  'uniform vec3 uTop; uniform vec3 uHorizon; uniform vec3 uGround; uniform vec3 uSun; uniform vec3 uSunDir;',
  'uniform float uStars; uniform float uCloud; uniform float uTime; uniform float uFlash; uniform vec3 uCloudLit;',
  'varying vec3 vDir;',
  'float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }',
  'float noise(vec2 p) { vec2 i = floor(p); vec2 f = fract(p); f = f * f * (3.0 - 2.0 * f);',
  '  return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y); }',
  'float fbm(vec2 p) { float v = 0.0; float a = 0.5; for (int i = 0; i < 4; i++) { v += a * noise(p); p *= 2.03; a *= 0.5; } return v; }',
  'void main() {',
  '  vec3 d = normalize(vDir);',
  '  float h = d.y;',
  // The horizon colour hugs the horizon: in linear light a bright horizon dominates any gentle curve, so a
  // sunset's orange climbed to the top of the screen. An exponential keeps it to the lowest ~15 degrees.
  '  vec3 col = h > 0.0 ? mix(uHorizon, uTop, 1.0 - exp(-h * 5.0)) : mix(uHorizon, uGround, pow(clamp(-h, 0.0, 1.0), 0.4));',
  '  if (h > 0.0) {',
  // Stars: a sparse hash on the direction, twinkling, only where the sky is dark.
  '    vec2 sp = floor(d.xz / (d.y + 0.35) * 220.0);',
  '    float star = step(0.9975, hash(sp)) * (0.6 + 0.4 * sin(uTime * 3.0 + hash(sp + 7.0) * 40.0));',
  '    col += vec3(star) * uStars * smoothstep(0.02, 0.3, h);',
  // The sun by day, a pale moon by night — always a disc, plus a glow round it.
  '    vec3 s = normalize(uSunDir);',
  '    float up = step(0.0, s.y);',
  '    vec3 body = mix(-s, s, up);',
  '    float c = max(dot(d, body), 0.0);',
  '    col += uSun * (pow(c, 900.0) * mix(1.2, 14.0, up) + pow(c, 12.0) * mix(0.05, 0.35, up)) * (1.0 - uCloud * 0.85);',
  // Clouds: fbm on the sky plane, drifting with time, thicker as the weather closes in.
  '    vec2 cp = d.xz / (d.y + 0.15) * 1.6 + vec2(uTime * 0.012, uTime * 0.005);',
  '    float n = fbm(cp);',
  '    float cover = smoothstep(1.0 - uCloud * 0.9 - 0.12, 1.0 - uCloud * 0.9 + 0.25, n);',
  '    vec3 cloud = mix(uCloudLit, uHorizon * 0.8, smoothstep(0.4, 0.8, n));',
  '    col = mix(col, cloud, cover * smoothstep(0.0, 0.18, h));',
  '  }',
  '  col += vec3(0.85, 0.88, 1.0) * uFlash * 0.7;',
  '  gl_FragColor = vec4(col, 1.0);',
  // The colours above are LINEAR, like the fog's and the lights'. Every standard material ends with these
  // two steps; a ShaderMaterial does not unless asked. Without them the sky was written to the screen raw
  // — darker and oversaturated (a dawn came out solid red) and never matching the fog at the horizon.
  '  #include <tonemapping_fragment>',
  '  #include <colorspace_fragment>',
  '}',
].join('\\n');

const RAIN_VERTEX = [
  'uniform vec3 uCam; uniform float uTime; uniform float uAmount; uniform vec2 uWind; uniform float uBox; uniform float uHeight; uniform float uSpeed; uniform float uLen;',
  'attribute vec4 aSeed; attribute float aEnd;',
  'varying float vAlpha;',
  'void main() {',
  '  vec3 v = vec3(uWind.x, -uSpeed, uWind.y);',
  '  float y = uHeight * 0.6 - mod(uTime * uSpeed + aSeed.z * uHeight, uHeight);',
  '  float t = (uHeight * 0.6 - y) / uSpeed;',
  '  vec3 p = vec3(mod(aSeed.x * uBox + uWind.x * t, uBox) - uBox * 0.5, y, mod(aSeed.y * uBox + uWind.y * t, uBox) - uBox * 0.5);',
  '  p -= normalize(v) * uLen * aEnd;',
  '  vAlpha = step(aSeed.w, uAmount) * mix(0.55, 0.05, aEnd);',
  '  gl_Position = projectionMatrix * viewMatrix * vec4(uCam + p, 1.0);',
  '}',
].join('\\n');
const RAIN_FRAGMENT = ['uniform vec3 uColor; varying float vAlpha;', 'void main() { if (vAlpha <= 0.0) discard; gl_FragColor = vec4(uColor, vAlpha); }'].join('\\n');

const FLAKE_VERTEX = [
  'uniform vec3 uCam; uniform float uTime; uniform float uAmount; uniform vec2 uWind; uniform float uBox; uniform float uHeight; uniform float uSpeed; uniform float uSize; uniform float uFlutter;',
  'attribute vec4 aSeed;',
  'varying float vAlpha;',
  'void main() {',
  '  float y = uHeight * 0.6 - mod(uTime * uSpeed + aSeed.z * uHeight, uHeight);',
  '  float t = uTime + aSeed.z * 50.0;',
  '  vec3 p = vec3(mod(aSeed.x * uBox + uWind.x * t + sin(t * 1.3 + aSeed.w * 30.0) * uFlutter, uBox) - uBox * 0.5, y,',
  '                mod(aSeed.y * uBox + uWind.y * t + cos(t * 1.1 + aSeed.w * 20.0) * uFlutter, uBox) - uBox * 0.5);',
  '  vec4 mv = viewMatrix * vec4(uCam + p, 1.0);',
  '  vAlpha = step(aSeed.w, uAmount);',
  '  gl_PointSize = uSize * (0.6 + aSeed.w) * 300.0 / max(1.0, -mv.z);',
  '  gl_Position = projectionMatrix * mv;',
  '}',
].join('\\n');
const FLAKE_FRAGMENT = [
  'uniform vec3 uColor; uniform float uOpacity; varying float vAlpha;',
  'void main() { float r = length(gl_PointCoord - 0.5); if (vAlpha <= 0.0 || r > 0.5) discard; gl_FragColor = vec4(uColor, uOpacity * vAlpha * smoothstep(0.5, 0.15, r)); }',
].join('\\n');

function seeds(count: number, perDrop: number, rand: () => number): { seed: Float32Array; end: Float32Array } {
  const seed = new Float32Array(count * perDrop * 4);
  const end = new Float32Array(count * perDrop);
  for (let i = 0; i < count; i++) {
    const s = [rand(), rand(), rand(), rand()];
    for (let k = 0; k < perDrop; k++) { seed.set(s, (i * perDrop + k) * 4); end[i * perDrop + k] = k; }
  }
  return { seed, end };
}

/**
 * Give the scene a living sky: a clock, a day-night cycle and weather. See the module comment.
 *
 * \`\`\`
 * const lit = applyLighting(scene, renderer, 'day');
 * const sky = createAtmosphere({ scene, renderer, camera, lighting: lit, hour: 17, weather: 'clear' });
 * sky.addNightLight(streetLamp);           // on at dusk, off at dawn
 * sky.wet([roadMaterial]);                 // darkens and shines in the rain
 * sky.onLightning = (d, delay) => setTimeout(() => audio.play('thunder'), delay * 1000);
 * // each frame, after the camera moves:  sky.update(dt);
 * \`\`\`
 */
export function createAtmosphere(options: AtmosphereOptions): Atmosphere {
  const { scene, renderer, camera, lighting } = options;
  const real = options.detail !== 'lite';
  let s = ((options.seed ?? 7) * 2654435761) >>> 0 || 1;
  const rand = () => { s ^= s << 13; s ^= s >>> 17; s ^= s << 5; return (s >>> 0) / 0xffffffff; };

  const baseFog = { near: lighting.preset.fog.near, far: lighting.preset.fog.far };
  const fog = scene.fog instanceof THREE.Fog ? scene.fog : new THREE.Fog(0xffffff, baseFog.near, baseFog.far);
  scene.fog = fog;
  const keyOffset = Math.max(60, lighting.key.position.distanceTo(lighting.key.target.position));

  // The dome sits on the far plane (xyww), so its radius only has to be inside the frustum.
  const far = (camera as THREE.PerspectiveCamera).far ?? 1000;
  const skyMaterial = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: {
      uTop: { value: new THREE.Color() }, uHorizon: { value: new THREE.Color() }, uGround: { value: new THREE.Color() },
      uSun: { value: new THREE.Color() }, uSunDir: { value: new THREE.Vector3(0, 1, 0) }, uStars: { value: 0 },
      uCloud: { value: 0 }, uTime: { value: 0 }, uFlash: { value: 0 }, uCloudLit: { value: new THREE.Color() },
    },
    vertexShader: SKY_VERTEX, fragmentShader: SKY_FRAGMENT,
  });
  const sky = new THREE.Mesh(new THREE.SphereGeometry(Math.min(far * 0.5, 500), 32, 16), skyMaterial);
  sky.name = 'atmosphere-sky';
  sky.frustumCulled = false;
  sky.renderOrder = -1000;
  scene.add(sky);

  const box = 36, height = 24;
  const makeRain = () => {
    const count = real ? 2400 : 800;
    const { seed, end } = seeds(count, 2, rand);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(count * 2 * 3), 3));
    g.setAttribute('aSeed', new THREE.BufferAttribute(seed, 4));
    g.setAttribute('aEnd', new THREE.BufferAttribute(end, 1));
    const m = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, fog: false,
      uniforms: { uCam: { value: new THREE.Vector3() }, uTime: { value: 0 }, uAmount: { value: 0 }, uWind: { value: new THREE.Vector2() }, uBox: { value: box }, uHeight: { value: height }, uSpeed: { value: 14 }, uLen: { value: 0.9 }, uColor: { value: new THREE.Color(0xaebfd0) } },
      vertexShader: RAIN_VERTEX, fragmentShader: RAIN_FRAGMENT,
    });
    const l = new THREE.LineSegments(g, m);
    l.frustumCulled = false; l.visible = false; l.name = 'atmosphere-rain';
    return l;
  };
  const makeFlakes = (name: string, count: number, color: number, size: number, opacity: number, speed: number, flutter: number) => {
    const { seed } = seeds(count, 1, rand);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(count * 3), 3));
    g.setAttribute('aSeed', new THREE.BufferAttribute(seed, 4));
    const m = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, fog: false,
      uniforms: { uCam: { value: new THREE.Vector3() }, uTime: { value: 0 }, uAmount: { value: 0 }, uWind: { value: new THREE.Vector2() }, uBox: { value: box }, uHeight: { value: height }, uSpeed: { value: speed }, uSize: { value: size }, uFlutter: { value: flutter }, uColor: { value: new THREE.Color(color) }, uOpacity: { value: opacity } },
      vertexShader: FLAKE_VERTEX, fragmentShader: FLAKE_FRAGMENT,
    });
    const p = new THREE.Points(g, m);
    p.frustumCulled = false; p.visible = false; p.name = name;
    return p;
  };
  const rain = makeRain();
  const snow = makeFlakes('atmosphere-snow', real ? 1800 : 600, 0xffffff, 0.09, 0.9, 1.2, 0.6);
  const dust = makeFlakes('atmosphere-dust', real ? 900 : 300, 0xb08850, 0.35, 0.22, 0.6, 1.5);
  scene.add(rain, snow, dust);

  // Night lights and wet materials.
  const nightLights: Array<{ o: THREE.Light | THREE.Mesh; strength: number }> = [];
  const wetMats: Array<{ m: THREE.MeshStandardMaterial; roughness: number; color: THREE.Color }> = [];

  // Reflections: re-baked when the sky has visibly changed, cached, and never more than once a second.
  const reflections = options.reflections !== false;
  let pmrem: THREE.PMREMGenerator | null = null;
  const envCache = new Map<string, THREE.Texture>();
  let envAge = Infinity;
  let envKey = '';
  const bakeEnvironment = (key: string) => {
    if (!reflections) return;
    const cached = envCache.get(key);
    if (cached) { scene.environment = cached; return; }
    try {
      pmrem = pmrem ?? new THREE.PMREMGenerator(renderer);
      const bake = new THREE.Scene();
      const dome = new THREE.Mesh(sky.geometry, skyMaterial);
      bake.add(dome);
      const texture = pmrem.fromScene(bake, 0.04).texture;
      envCache.set(key, texture);
      // Bounded: a day cycles through about a dozen looks per weather; the oldest is freed beyond that.
      if (envCache.size > 24) { const first = envCache.keys().next().value as string; envCache.get(first)?.dispose(); envCache.delete(first); }
      scene.environment = texture;
    } catch { /* no WebGL here (a test, a headless check): reflections simply stay as they were */ }
  };

  // State.
  let hour = wrapHour(options.hour ?? 10);
  let dayLength = Math.max(0, options.dayLength ?? 600);
  let target: WeatherKind = options.weather ?? 'clear';
  const look: WeatherLook = { ...WEATHER[target] };
  let from: WeatherLook = { ...look };
  let blend = 1, blendTime = 0;
  let wetness = look.wet;
  let time = 0, flash = 0, flashAge = 10, nextStrike = 4 + rand() * 6;
  let phase = phaseOf(hour);
  let daylight = 1;

  const c = { top: new THREE.Color(), horizon: new THREE.Color(), ground: new THREE.Color(), key: new THREE.Color(), hemiSky: new THREE.Color(), hemiGround: new THREE.Color() };
  const ca = new THREE.Color(), cb = new THREE.Color(), grey = new THREE.Color();
  const sunDir = new THREE.Vector3();
  const camPos = new THREE.Vector3();
  const sample = { keyI: 0, hemiI: 0, ambient: 0, exposure: 1, stars: 0 };

  const sampleDay = (h: number) => {
    let i = 0;
    while (i < DAY_KEYS.length - 2 && DAY_KEYS[i + 1].hour <= h) i++;
    const a = DAY_KEYS[i], b = DAY_KEYS[i + 1];
    const t = smooth(Math.min(1, Math.max(0, (h - a.hour) / Math.max(1e-6, b.hour - a.hour))));
    for (const k of ['top', 'horizon', 'ground', 'key', 'hemiSky', 'hemiGround'] as const) {
      // setHex already takes sRGB into the linear working space (three's colour management). Converting
      // again squared every channel: a sunset came out blood-red and the night sky pitch black.
      c[k].copy(ca.setHex(a[k])).lerp(cb.setHex(b[k]), t);
    }
    sample.keyI = a.keyI + (b.keyI - a.keyI) * t;
    sample.hemiI = a.hemiI + (b.hemiI - a.hemiI) * t;
    sample.ambient = a.ambient + (b.ambient - a.ambient) * t;
    sample.exposure = a.exposure + (b.exposure - a.exposure) * t;
    sample.stars = a.stars + (b.stars - a.stars) * t;
  };

  const weatherColour = (col: THREE.Color, amount: number) => {
    // Grey it toward its own brightness, darker as the cloud thickens; dust and snow tint it.
    const l = col.r * 0.2126 + col.g * 0.7152 + col.b * 0.0722;
    // A storm's cloud deck is slate, not the pale grey of a drizzle: \`dark\` is how much light it swallows.
    grey.setRGB(l, l, l).multiplyScalar(1 - look.dark);
    col.lerp(grey, look.grey * amount);
    if (look.dust > 0) col.lerp(ca.copy(DUST_TINT).multiplyScalar(0.25 + 0.75 * daylight), look.dust * 0.75 * amount);
    if (look.snow > 0) col.lerp(ca.copy(SNOW_TINT).multiplyScalar(0.15 + 0.85 * daylight), look.snow * 0.35 * amount);
  };

  const api: Atmosphere = {
    get hour() { return hour; },
    set hour(h: number) { hour = wrapHour(h); },
    get dayLength() { return dayLength; },
    set dayLength(v: number) { dayLength = Math.max(0, v); },
    get phase() { return phase; },
    get daylight() { return daylight; },
    get weather() { return target; },
    get wetness() { return wetness; },
    get flash() { return flash; },
    sky,
    setHour(h: number) { hour = wrapHour(h); },
    setWeather(kind: WeatherKind, seconds = 6) {
      if (!WEATHER[kind] || kind === target) return;
      from = { ...look };
      target = kind;
      blendTime = Math.max(0, seconds);
      blend = blendTime === 0 ? 1 : 0;
      api.onWeather?.(kind);
    },
    addNightLight(object, strength) {
      const base = strength ?? ((object as THREE.Light).isLight ? (object as THREE.Light).intensity : 1.5);
      nightLights.push({ o: object, strength: base });
    },
    wet(materials) {
      for (const m of materials) {
        const sm = m as THREE.MeshStandardMaterial;
        if (!sm || typeof sm.roughness !== 'number' || !sm.color) continue;
        if (wetMats.some((w) => w.m === sm)) continue;
        wetMats.push({ m: sm, roughness: sm.roughness, color: sm.color.clone() });
      }
    },
    update(dt: number) {
      const step = Math.max(0, Math.min(dt, 0.25));
      time += step;
      if (dayLength > 0) hour = wrapHour(hour + (step * 24) / dayLength);

      // Weather: blend every number from where it was to where it is going.
      if (blend < 1) blend = blendTime > 0 ? Math.min(1, blend + step / blendTime) : 1;
      const to = WEATHER[target];
      const k = smooth(blend);
      for (const key of Object.keys(to) as Array<keyof WeatherLook>) look[key] = from[key] + (to[key] - from[key]) * k;
      // Wet in about 20 s of rain, dry in about a minute after it stops.
      wetness = look.wet > wetness ? Math.min(look.wet, wetness + step / 20) : Math.max(look.wet, wetness - step / 60);

      // Lightning: a storm strikes every few seconds, a double flash, then thunder after distance / 343.
      flashAge += step;
      if (look.lightning > 0.5) {
        nextStrike -= step;
        if (nextStrike <= 0) {
          flashAge = 0;
          const distance = 300 + rand() * 2700;
          api.onLightning?.(distance, distance / 343);
          nextStrike = (3 + rand() * 9) / look.lightning;
        }
      }
      flash = flashAge < 0.6 ? Math.max(0, Math.exp(-flashAge * 9) + 0.6 * Math.exp(-Math.abs(flashAge - 0.22) * 30) - 0.02) : 0;
      flash = Math.min(1, flash) * Math.min(1, look.lightning * 1.5);

      // The sky at this hour, then the weather over it.
      sampleDay(hour);
      sunDirection(hour, sunDir);
      daylight = Math.max(0, Math.min(1, (sample.keyI - NIGHT.keyI) / (2.3 - NIGHT.keyI)));
      for (const key of ['top', 'horizon', 'ground', 'hemiSky'] as const) weatherColour(c[key], 1);
      weatherColour(c.key, 0.6);

      const u = skyMaterial.uniforms;
      (u.uTop.value as THREE.Color).copy(c.top);
      (u.uHorizon.value as THREE.Color).copy(c.horizon);
      (u.uGround.value as THREE.Color).copy(c.ground);
      (u.uSun.value as THREE.Color).copy(c.key);
      (u.uSunDir.value as THREE.Vector3).copy(sunDir);
      u.uStars.value = sample.stars * (1 - look.cloud);
      u.uCloud.value = look.cloud;
      u.uTime.value = time;
      u.uFlash.value = flash;
      (u.uCloudLit.value as THREE.Color).copy(c.key).multiplyScalar(0.35 + 0.65 * daylight).lerp(c.horizon, 0.45);

      // The fog is the horizon: the one rule that hides where the world ends.
      fog.color.copy(c.horizon);
      fog.near = baseFog.near * look.fog;
      fog.far = Math.max(fog.near + 10, baseFog.far * look.fog);
      if (!(scene.background instanceof THREE.Texture)) scene.background = fog.color;

      // The lights. By day the key IS the sun; at night it is the moon, opposite and blue.
      const body = sunDir.y >= 0 ? sunDir : camPos.copy(sunDir).negate();
      lighting.key.position.copy(lighting.key.target.position).addScaledVector(body, keyOffset);
      lighting.key.color.copy(c.key);
      lighting.key.intensity = sample.keyI * look.dim + flash * 3;
      lighting.hemisphere.color.copy(c.hemiSky);
      lighting.hemisphere.groundColor.copy(c.hemiGround);
      lighting.hemisphere.intensity = sample.hemiI * (0.55 + 0.45 * look.dim) + flash * 1.5;
      lighting.ambient.intensity = sample.ambient;
      renderer.toneMappingExposure = sample.exposure * (1 + flash * 0.8);
      scene.environmentIntensity = 0.3 + 0.7 * daylight * (0.5 + 0.5 * look.dim);

      // Street lamps and windows: on as the light goes, off as it comes back.
      const night = smooth(Math.max(0, Math.min(1, (0.45 - daylight * look.dim) / 0.35)));
      for (const n of nightLights) {
        if ((n.o as THREE.Light).isLight) (n.o as THREE.Light).intensity = n.strength * night;
        else {
          const m = (n.o as THREE.Mesh).material as THREE.MeshStandardMaterial;
          if (m && 'emissiveIntensity' in m) m.emissiveIntensity = n.strength * night;
        }
      }
      // Wet: darker and glossier — the look that makes rain read as rain on a road.
      for (const w of wetMats) {
        w.m.roughness = w.roughness * (1 - 0.65 * wetness);
        w.m.color.copy(w.color).multiplyScalar(1 - 0.3 * wetness);
      }

      // Precipitation follows the camera.
      camera.getWorldPosition(camPos);
      sky.position.copy(camPos);
      const wind = look.wind;
      const setFall = (o: THREE.Object3D, amount: number, windScale: number) => {
        const m = (o as THREE.Mesh).material as THREE.ShaderMaterial;
        o.visible = amount > 0.01;
        m.uniforms.uAmount.value = amount;
        m.uniforms.uTime.value = time;
        (m.uniforms.uCam.value as THREE.Vector3).copy(camPos);
        (m.uniforms.uWind.value as THREE.Vector2).set(wind * windScale, wind * windScale * 0.35);
      };
      setFall(rain, look.rain * (0.7 + 0.3 * look.lightning), 4);   // a storm pours; rain falls
      (rain.material as THREE.ShaderMaterial).uniforms.uSpeed.value = 13 + 5 * look.lightning;
      (rain.material as THREE.ShaderMaterial).uniforms.uColor.value.copy(c.horizon).lerp(ca.setRGB(0.8, 0.85, 0.9), 0.5);
      setFall(snow, look.snow, 1);
      setFall(dust, look.dust, 6);

      // Phase changes are announced once each.
      const p = phaseOf(hour);
      if (p !== phase) { phase = p; api.onPhase?.(p); }

      // Reflections follow the sky in steps: one slot per half hour and weather.
      envAge += step;
      const key = Math.round(hour * 2) + ':' + target + ':' + Math.round(blend * 4);
      if (key !== envKey && envAge >= 1) { envKey = key; envAge = 0; bakeEnvironment(key); }
    },
    dispose() {
      scene.remove(sky, rain, snow, dust);
      for (const o of [sky, rain, snow, dust]) { (o as THREE.Mesh).geometry.dispose(); ((o as THREE.Mesh).material as THREE.Material).dispose(); }
      for (const t of envCache.values()) t.dispose();
      envCache.clear();
      pmrem?.dispose();
      for (const w of wetMats) { w.m.roughness = w.roughness; w.m.color.copy(w.color); }
    },
  };
  api.update(0);
  return api;
}
`;

const SPLITSCREEN = `/**
 * SPLIT SCREEN for two players on one device (admin 2026-11-19 game-gap audit): each camera gets its own part of the
 * screen — side by side when the screen is wide, one above the other when it is tall (player 1 on the left / top).
 *   renderSplit(renderer, scene, [camera1, camera2]);   // instead of renderer.render(scene, camera)
 */
import * as THREE from 'three';

export interface Rect { x: number; y: number; w: number; h: number }

/** Screen rectangles (three.js viewport units: origin bottom-left) for n views of a w × h canvas. */
export function splitRects(w: number, h: number, n: number): Rect[] {
  const W = Math.max(1, Math.floor(w)), H = Math.max(1, Math.floor(h));
  if (n <= 1) return [{ x: 0, y: 0, w: W, h: H }];
  if (W >= H) { const half = Math.floor(W / 2); return [{ x: 0, y: 0, w: half, h: H }, { x: half, y: 0, w: W - half, h: H }]; }
  const half = Math.floor(H / 2);
  return [{ x: 0, y: H - half, w: W, h: half }, { x: 0, y: 0, w: W, h: H - half }];
}

/** Draw each camera into its own part of the canvas, each with the right shape. */
export function renderSplit(renderer: THREE.WebGLRenderer, scene: THREE.Scene, cameras: THREE.Camera[]): void {
  const size = renderer.getSize(new THREE.Vector2());
  const rects = splitRects(size.x, size.y, Math.min(2, cameras.length));
  renderer.setScissorTest(true);
  rects.forEach((r, i) => {
    const cam = cameras[i];
    if ((cam as THREE.PerspectiveCamera).isPerspectiveCamera) { const pc = cam as THREE.PerspectiveCamera; const aspect = r.w / Math.max(1, r.h); if (pc.aspect !== aspect) { pc.aspect = aspect; pc.updateProjectionMatrix(); } }
    renderer.setViewport(r.x, r.y, r.w, r.h);
    renderer.setScissor(r.x, r.y, r.w, r.h);
    renderer.render(scene, cam);
  });
  renderer.setScissorTest(false);
  renderer.setViewport(0, 0, size.x, size.y);
}
`;

const FLIGHT = `/**
 * FLIGHT (admin 2026-11-19 game-gap audit: aircraft were "not built" — a plane game got a box that slid through the
 * air). An arcade flight model that still behaves like a plane, so it feels right without a pilot's licence:
 *   • throttle and drag set the speed; climbing costs speed, diving gains it;
 *   • below the stall speed the wings stop lifting — the controls go soft, the nose drops and it sinks;
 *   • you BANK to turn (roll left, it turns left), and the wings level by themselves when you let go;
 *   • on the ground it rolls; it lifts off only above take-off speed with the nose pulled up;
 *   • touching down too steep, too fast a descent or banked over is a crash; a gentle landing rolls out.
 *
 *   const plane = createAircraft({ kind: 'jet', colour: 0xd0d6de });  scene.add(plane);  ctx.follow(plane);
 *   let flight = createFlightState({ onGround: true });
 *   flight = flyAircraft(plane, flight, flightInput(ctx.input), dt, { ground: (x, z) => 0 });   // in update
 *   flight.speed, flight.altitude, flight.stalled, flight.crashed → the HUD and the game rules
 * The nose points along +Z, like every vehicle in the kit, so ctx.follow(plane) frames it from behind.
 */
import * as THREE from 'three';

export interface FlightState {
  speed: number; throttle: number;
  /** Radians. yaw 0 = flying along +Z. */
  yaw: number; pitch: number; roll: number;
  /** Vertical speed from lost lift (m/s, negative = sinking). */
  sink: number;
  onGround: boolean; stalled: boolean; crashed: boolean;
  /** Height above the ground under the plane. */
  altitude: number;
}
export interface FlightInput { pitch: number; roll: number; yaw?: number; throttle: number }
export interface FlightOptions {
  ground?: (x: number, z: number) => number;
  maxSpeed?: number; stallSpeed?: number; takeoffSpeed?: number;
  /** How hard a touchdown may be (m/s down) and still be a landing. */
  maxTouchdown?: number;
  gearHeight?: number;
}

export function createFlightState(o: Partial<FlightState> = {}): FlightState {
  return { speed: 0, throttle: 0, yaw: 0, pitch: 0, roll: 0, sink: 0, onGround: true, stalled: false, crashed: false, altitude: 0, ...o };
}

/** The usual keys: W/S or the stick pitch (W = nose up), A/D roll, Shift raises the throttle, Ctrl/brake lowers it. */
export function flightInput(input: { axis(): { x: number; y: number }; isDown(a: string): boolean }, current = 0.5): FlightInput {
  const a = input.axis();
  const up = input.isDown('sprint'), down = input.isDown('brake') || input.isDown('aim');
  return { pitch: -a.y, roll: a.x, throttle: Math.max(0, Math.min(1, current + (up ? 0.02 : 0) - (down ? 0.02 : 0))) };
}

const G = 9.8;
const clamp = (v: number, lo: number, hi: number): number => Math.max(lo, Math.min(hi, Number.isFinite(v) ? v : 0));

/** One step of flight. Moves and turns the object; returns the new state (the old one is not changed). */
export function flyAircraft(plane: THREE.Object3D, prev: FlightState, input: FlightInput, dt: number, o: FlightOptions = {}): FlightState {
  const s: FlightState = { ...prev };
  if (s.crashed || !Number.isFinite(dt) || dt <= 0) return s;
  const maxSpeed = o.maxSpeed ?? 90, stall = o.stallSpeed ?? 28, takeoff = o.takeoffSpeed ?? 34;
  const ground = o.ground ?? (() => 0), gear = o.gearHeight ?? 1.2, maxTouch = o.maxTouchdown ?? 6;
  const pitchIn = clamp(input.pitch, -1, 1), rollIn = clamp(input.roll, -1, 1);
  // Engines spool, they do not jump.
  s.throttle += clamp(clamp(input.throttle, 0, 1) - s.throttle, -0.6 * dt, 0.6 * dt);
  // Thrust against drag; climbing costs speed, diving gains it.
  const thrust = s.throttle * maxSpeed * 0.9, drag = (s.speed * s.speed) / maxSpeed * 0.9;
  s.speed = Math.max(0, s.speed + (thrust - drag - (s.onGround ? 0 : G * Math.sin(s.pitch) * 1.2)) * dt * 0.5);
  // How much the wings lift: nothing at the stall, full at a comfortable speed.
  const lift = clamp((s.speed - stall) / (stall * 0.6), 0, 1);
  s.stalled = !s.onGround && s.speed < stall;
  if (s.onGround) {
    s.roll += (0 - s.roll) * Math.min(1, dt * 6);
    // Steering on the runway, and lifting off only fast enough with the nose pulled up.
    s.yaw -= rollIn * 0.6 * dt * Math.min(1, s.speed / 10);
    s.pitch = Math.max(0, s.pitch + (pitchIn > 0 && s.speed >= takeoff ? pitchIn * 0.5 * dt : -s.pitch * dt * 3));
    if (s.pitch > 0.05 && s.speed >= takeoff) s.onGround = false;
  } else {
    // Bank to turn; the wings level themselves when the stick is let go.
    s.roll = clamp(s.roll + rollIn * 1.8 * dt * (0.4 + 0.6 * lift) - (rollIn === 0 ? s.roll * 1.2 * dt : 0), -1.2, 1.2);
    s.pitch = clamp(s.pitch + pitchIn * 0.9 * dt * (0.3 + 0.7 * lift), -1.0, 1.0);
    if (s.stalled) s.pitch -= 0.7 * dt;   // the nose drops in a stall
    s.yaw -= Math.sin(s.roll) * 0.9 * dt * (0.3 + 0.7 * lift) + clamp(input.yaw ?? 0, -1, 1) * 0.3 * dt;
    // Without lift the plane sinks; with lift the sink fades away.
    s.sink = lift >= 1 ? s.sink * Math.max(0, 1 - 2 * dt) : s.sink - G * (1 - lift) * dt;
  }
  const dir = new THREE.Vector3(Math.sin(s.yaw) * Math.cos(s.pitch), Math.sin(s.pitch), Math.cos(s.yaw) * Math.cos(s.pitch));
  plane.position.addScaledVector(dir, s.speed * dt);
  plane.position.y += s.sink * dt;
  const floor = ground(plane.position.x, plane.position.z) + gear;
  if (plane.position.y <= floor) {
    const descent = -(dir.y * s.speed + s.sink);
    if (!s.onGround) {
      // Touchdown: gentle, level and nose-up enough is a landing; anything else is a crash.
      if (descent > maxTouch || Math.abs(s.roll) > 0.35 || s.pitch < -0.25) { s.crashed = true; s.speed = 0; }
      s.onGround = true;
    }
    plane.position.y = floor;
    s.sink = 0;
    if (s.pitch < 0) s.pitch = 0;
  }
  s.altitude = Math.max(0, plane.position.y - floor);
  plane.rotation.set(-s.pitch, s.yaw, -s.roll, 'YXZ');
  return s;
}

/** A low-poly plane: fuselage, swept wings, a tail fin and tailplane, a cockpit. Nose along +Z. */
export function createAircraft(o: { kind?: 'jet' | 'prop'; colour?: number } = {}): THREE.Group {
  const g = new THREE.Group();
  g.name = 'aircraft';
  const body = new THREE.MeshStandardMaterial({ color: o.colour ?? 0xd0d6de, metalness: 0.4, roughness: 0.45 });
  const dark = new THREE.MeshStandardMaterial({ color: 0x1f2937, metalness: 0.2, roughness: 0.3 });
  const jet = (o.kind ?? 'jet') === 'jet';
  const fuselage = new THREE.Mesh(new THREE.CylinderGeometry(0.55, jet ? 0.35 : 0.45, 8, 12), body);
  fuselage.rotation.x = Math.PI / 2; g.add(fuselage);
  const nose = new THREE.Mesh(new THREE.ConeGeometry(0.55, jet ? 2 : 1, 12), body);
  nose.rotation.x = Math.PI / 2; nose.position.z = jet ? 5 : 4.5; g.add(nose);
  const wing = new THREE.Mesh(new THREE.BoxGeometry(jet ? 9 : 11, 0.15, jet ? 2.4 : 1.6), body);
  wing.position.set(0, -0.1, jet ? -0.5 : 0.6); g.add(wing);
  const tailplane = new THREE.Mesh(new THREE.BoxGeometry(3.6, 0.12, 1.1), body);
  tailplane.position.set(0, 0.1, -3.6); g.add(tailplane);
  const fin = new THREE.Mesh(new THREE.BoxGeometry(0.12, 1.8, 1.4), body);
  fin.position.set(0, 1, -3.5); g.add(fin);
  const cockpit = new THREE.Mesh(new THREE.SphereGeometry(0.5, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2), dark);
  cockpit.scale.set(0.9, 0.8, 2); cockpit.position.set(0, 0.45, 2.2); g.add(cockpit);
  if (!jet) {
    const prop = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.18, 0.06), dark);
    prop.name = 'propeller'; prop.position.z = 5.05; g.add(prop);
  }
  g.traverse((m) => { if ((m as THREE.Mesh).isMesh) { (m as THREE.Mesh).castShadow = true; } });
  return g;
}
`;

const BREAKABLE = `/**
 * BREAKABLE OBJECTS (admin 2026-11-20 game-gap audit: crates, barrels, windows and walls took hits and nothing happened,
 * or a builder hid the object and the player walked through the hole it left blocking nothing — or worse, it kept
 * blocking while invisible). A breakable object has health; the player's own shots and swings reach it through the same
 * target list the enemies use; at zero it LEAVES the scene (so it stops blocking) and shatters into debris that flies,
 * falls, bounces, settles and then shrinks away and is disposed (so a long fight does not leak memory).
 *
 *   makeBreakable(crate, { health: 40, onBreak: () => loot.roll('crate', crate.position) });
 *   // the player's weapon: include the breakables in its targets, then hand the hits back
 *   const hits = gun.update(dt, [...enemyTargets, ...breakableTargets()]);
 *   hitBreakables(hits);   // damages only the breakables among them; enemies are yours as before
 * The game shell steps the debris every frame by itself (updateBreakables).
 */
import * as THREE from 'three';

export interface BreakableOptions {
  /** Damage it takes to break. Default 30. */
  health?: number;
  /** Debris pieces. Default 10 (2–40). */
  pieces?: number;
  /** Debris colour; default the object's own first material colour. */
  color?: number;
  /** Seconds the debris lies before it shrinks away. Default 2.5. */
  debrisSeconds?: number;
  /** Called once, when it breaks (drop loot, score, play a sound). */
  onBreak?: (object: THREE.Object3D) => void;
}

export interface BreakableTarget { id: string; position: { x: number; y: number; z: number }; radius: number; object: THREE.Object3D }

interface Entry { health: number; max: number; options: BreakableOptions; broken: boolean }
interface Piece { mesh: THREE.Mesh; v: THREE.Vector3; spin: THREE.Vector3; floor: number; age: number; life: number; size: number }

const entries = new Map<THREE.Object3D, Entry>();
/** Broken objects are forgotten from the map (no leak) and remembered here, weakly, for isBreakable / damageBreakable. */
const brokenSet = new WeakSet<THREE.Object3D>();
const pieces: Piece[] = [];
const liveMaterials = new Set<THREE.Material>();
const GRAVITY = -18;
const SHRINK = 0.5;
let seed = 1;
const rand = (): number => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };

/** Give an object health so the player's attacks can break it. */
export function makeBreakable(object: THREE.Object3D, options: BreakableOptions = {}): void {
  const max = Math.max(1, Number.isFinite(options.health) ? (options.health as number) : 30);
  entries.set(object, { health: max, max, options, broken: false });
}

export function isBreakable(object: THREE.Object3D): boolean { return entries.has(object); }
/** Health left, 0..1 (0 when broken or not breakable). */
export function breakableHealth(object: THREE.Object3D): number { const e = entries.get(object); return e ? e.health / e.max : 0; }
/** Has it been broken? */
export function isBroken(object: THREE.Object3D): boolean { return brokenSet.has(object); }

/** The unbroken breakables as weapon targets (position = the middle of the object, radius = half its size). */
export function breakableTargets(): BreakableTarget[] {
  const out: BreakableTarget[] = [];
  const box = new THREE.Box3();
  for (const object of entries.keys()) {
    if (!object.parent) continue;
    box.setFromObject(object);
    if (box.isEmpty()) continue;
    const c = box.getCenter(new THREE.Vector3());
    const s = box.getSize(new THREE.Vector3());
    out.push({ id: 'breakable:' + object.uuid, position: { x: c.x, y: c.y, z: c.z }, radius: Math.max(s.x, s.y, s.z) / 2, object });
  }
  return out;
}

/** Damage a breakable; it breaks at zero. from = where the hit came from (debris flies away from it). */
export function damageBreakable(object: THREE.Object3D, amount: number, from?: { x: number; y: number; z: number }): { broken: boolean; health: number } {
  const e = entries.get(object);
  if (!e || !Number.isFinite(amount) || amount <= 0) return { broken: brokenSet.has(object), health: e ? e.health / e.max : 0 };
  e.health = Math.max(0, e.health - amount);
  if (e.health === 0) breakNow(object, from);
  return { broken: brokenSet.has(object), health: e.health / e.max };
}

/**
 * Hand a weapon's hits back: each hit whose target is a breakable damages it. Returns how many breakables were hit.
 * Hits on anything else (enemies) are left alone.
 */
export function hitBreakables(hits: ReadonlyArray<{ target: unknown; damage: number; point?: { x: number; y: number; z: number } }>, from?: { x: number; y: number; z: number }): number {
  let n = 0;
  for (const h of hits ?? []) {
    const t = h?.target as Partial<BreakableTarget> | undefined;
    const object = t?.object;
    if (!object || !entries.has(object)) continue;   // an enemy, or already broken
    damageBreakable(object, h.damage, from);
    n += 1;
  }
  return n;
}

function colorOf(object: THREE.Object3D, fallback: number): THREE.Color {
  let found: THREE.Color | null = null;
  object.traverse((o: THREE.Object3D) => {
    if (found) return;
    const m = (o as THREE.Mesh).material as THREE.MeshStandardMaterial | THREE.MeshStandardMaterial[] | undefined;
    const first = Array.isArray(m) ? m[0] : m;
    if (first && (first as THREE.MeshStandardMaterial).color) found = (first as THREE.MeshStandardMaterial).color.clone();
  });
  return found ?? new THREE.Color(fallback);
}

/** Break it now: out of the scene, debris in its place. */
export function breakNow(object: THREE.Object3D, from?: { x: number; y: number; z: number }): void {
  const e = entries.get(object);
  if (!e || e.broken) return;
  e.broken = true;
  e.health = 0;
  entries.delete(object);
  brokenSet.add(object);
  const parent = object.parent;
  const box = new THREE.Box3().setFromObject(object);
  if (parent && !box.isEmpty()) {
    const centre = box.getCenter(new THREE.Vector3());
    const size = box.getSize(new THREE.Vector3());
    const count = Math.max(2, Math.min(40, Math.round(e.options.pieces ?? 10)));
    const edge = Math.max(0.05, Math.cbrt((size.x * size.y * size.z) / count) * 0.8);
    const color = typeof e.options.color === 'number' ? new THREE.Color(e.options.color) : colorOf(object, 0x8b5a2b);
    const material = new THREE.MeshStandardMaterial({ color, roughness: 0.9 });
    liveMaterials.add(material);
    const push = from ? centre.clone().sub(new THREE.Vector3(from.x, from.y, from.z)).setY(0) : new THREE.Vector3();
    if (push.lengthSq() > 0) push.normalize().multiplyScalar(3);
    seed = (seed + parent.children.length * 7919 + count) >>> 0;
    for (let i = 0; i < count; i++) {
      const s = edge * (0.6 + rand() * 0.8);
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(s, s, s), material);
      mesh.position.set(
        box.min.x + rand() * size.x,
        box.min.y + rand() * size.y,
        box.min.z + rand() * size.z,
      );
      mesh.castShadow = true;
      const out = mesh.position.clone().sub(centre);
      out.y = 0;
      if (out.lengthSq() > 0) out.normalize();
      const v = out.multiplyScalar(2 + rand() * 3).add(push).setY(2 + rand() * 4);
      parent.add(mesh);
      pieces.push({ mesh, v, spin: new THREE.Vector3(rand() * 8 - 4, rand() * 8 - 4, rand() * 8 - 4), floor: box.min.y + s / 2, age: 0, life: e.options.debrisSeconds ?? 2.5, size: s });
    }
  }
  if (parent) parent.remove(object);
  try { e.options.onBreak?.(object); } catch (err) { console.error('[breakable]', err); }
}

/** Step the debris: fly, fall, bounce, settle, then shrink away and dispose. The game shell calls this every step. */
export function updateBreakables(dt: number): void {
  if (!Number.isFinite(dt) || dt <= 0 || pieces.length === 0) return;
  for (let i = pieces.length - 1; i >= 0; i--) {
    const p = pieces[i];
    p.age += dt;
    p.v.y += GRAVITY * dt;
    p.mesh.position.addScaledVector(p.v, dt);
    p.mesh.rotation.x += p.spin.x * dt; p.mesh.rotation.y += p.spin.y * dt; p.mesh.rotation.z += p.spin.z * dt;
    if (p.mesh.position.y < p.floor) {
      p.mesh.position.y = p.floor;
      p.v.y = Math.abs(p.v.y) > 1 ? -p.v.y * 0.3 : 0;
      p.v.x *= 0.6; p.v.z *= 0.6;
      p.spin.multiplyScalar(0.6);
    }
    if (p.age > p.life) {
      const k = Math.max(0, 1 - (p.age - p.life) / SHRINK);
      p.mesh.scale.setScalar(k);
      if (k === 0) {
        p.mesh.parent?.remove(p.mesh);
        p.mesh.geometry.dispose();
        pieces.splice(i, 1);
      }
    }
  }
  // The shared material goes when its last piece does.
  if (pieces.length === 0) disposeOrphanMaterials();
}

function disposeOrphanMaterials(): void { for (const m of liveMaterials) m.dispose(); liveMaterials.clear(); }

/** How many debris pieces are alive (for tests and a perf HUD). */
export function debrisCount(): number { return pieces.length; }

/** Forget every breakable and remove all debris (a new round, a level change, dispose). */
export function clearBreakables(): void {
  for (const p of pieces) { p.mesh.parent?.remove(p.mesh); p.mesh.geometry.dispose(); }
  pieces.length = 0;
  entries.clear();
  disposeOrphanMaterials();
}
`;

const FILES: Record<string, string> = {
  // Dents from crashes (admin 2026-11-24, question 9) — GameDentsGenerator.ts.
  [GAME_DENTS_PATH]: GAME_DENTS,
  'src/game/three/buildings.ts': GAME_BUILDINGS,
  [GAME_REALISM_PATH]: GAME_REALISM,
  [GAME_ROOMS_PATH]: GAME_ROOMS,
  'src/game/three/renderer.ts': RENDERER,
  'src/game/three/lighting.ts': LIGHTING,
  'src/game/three/materials.ts': MATERIALS,
  'src/game/three/camera.ts': CAMERA,
  'src/game/three/world.ts': WORLD,
  'src/game/three/collision.ts': COLLISION,
  'src/game/three/groundContact.ts': GROUND_CONTACT_SOURCE,
  // The three modules added 2026-08-26, each closing one reason a "realistic" scene came out flat:
  // nothing to reflect (environment), no surface detail (surfaces), and a capsule for a body (humanoid).
  'src/game/three/environment.ts': ENVIRONMENT,
  'src/game/three/surfaces.ts': SURFACES,
  [GAME_HUMAN_ATLAS_PATH]: GAME_HUMAN_ATLAS,
  [GAME_HUMAN_MESH_PATH]: GAME_HUMAN_MESH,
  'src/game/three/humanoid.ts': HUMANOID,
  'src/game/three/healthbar.ts': HEALTH_BAR,
  'src/game/three/race.ts': RACE,
  'src/game/three/markers.ts': MARKERS,
  'src/game/three/splitscreen.ts': SPLITSCREEN,
  'src/game/three/flight.ts': FLIGHT,
  // The things a world is actually made of (admin 2026-08-27): car, tree, mountain, river, desert,
  // road, animal — each built at a REAL or a LITE tier, because "asli" and "3d" are different asks.
  'src/game/three/objects.ts': OBJECTS,
  // A sky that lives: the clock, the day-night cycle and the weather, driving the lights above.
  'src/game/three/atmosphere.ts': ATMOSPHERE,
  // Crates, barrels and walls that break into debris under the player's shots and swings (2026-11-20).
  'src/game/three/breakable.ts': BREAKABLE,
  // A grid of city blocks: streets, crossings, pavements, shops, apartments, offices, houses, parks (2026-11-20).
  'src/game/three/city.ts': GAME_CITY,
  // Traffic that drives the city's grid: left lane, turns at crossings, obeys the lights (2026-11-20).
  'src/game/three/citytraffic.ts': GAME_CITY_TRAFFIC,
  // People on the pavements, crossing on the zebras when the cars have red (2026-11-21).
  'src/game/three/citypeople.ts': GAME_CITY_PEOPLE,
  // Real rigid-body physics: things fall, roll, stack, topple, and characters ragdoll (cannon-es, 2026-11-21).
  'src/game/three/physics.ts': GAME_PHYSICS,
};

export const GAME_3D_MODULES: readonly string[] = [
  'buildings', 'realism', 'rooms', 'renderer', 'lighting', 'materials', 'camera', 'world', 'collision', 'groundcontact', 'environment', 'surfaces', 'humanatlas', 'humanmesh', 'humanoid', 'healthbar', 'race', 'markers', 'objects', 'atmosphere', 'splitscreen', 'flight', 'breakable', 'city', 'citytraffic', 'citypeople', 'physics', 'dents',
];

/**
 * Generate the 3D layer. `include` filters by module; default = all. `world` imports `materials` and
 * `camera` imports the runtime's `feel`, so dependencies are pulled in rather than emitting a file that
 * cannot compile. Pure; never throws.
 */
export function generateGame3D(include?: string[]): Game3DResult {
  const wanted = Array.isArray(include) && include.length
    ? new Set(include.map((s) => String(s || '').trim().toLowerCase()).filter(Boolean))
    : null;

  let files: Record<string, string>;
  if (!wanted) {
    files = { ...FILES };
  } else {
    files = {};
    for (const [path, content] of Object.entries(FILES)) {
      const base = (path.split('/').pop() || '').replace(/\.ts$/i, '').toLowerCase();
      if (wanted.has(base)) files[path] = content;
    }
    // race.ts drives rival cars on the streamed road (objects.ts) — first, so objects' own dependencies follow below.
    if (files['src/game/three/race.ts']) files['src/game/three/objects.ts'] = FILES['src/game/three/objects.ts'];
    // dents.ts hears crashes through objects.ts.
    if (files[GAME_DENTS_PATH]) files['src/game/three/objects.ts'] = FILES['src/game/three/objects.ts'];
    // City traffic drives the kit's vehicles (objects.ts) on the city's grid (city.ts).
    if (files['src/game/three/citypeople.ts']) files['src/game/three/city.ts'] = FILES['src/game/three/city.ts'];
    if (files['src/game/three/citytraffic.ts']) { files['src/game/three/city.ts'] = FILES['src/game/three/city.ts']; files['src/game/three/objects.ts'] = FILES['src/game/three/objects.ts']; }
    // The city, its traffic and its people read the device's geometry tier (geometryTier, Q-2698) from surfaces.ts.
    if (files['src/game/three/city.ts']) files['src/game/three/surfaces.ts'] = FILES['src/game/three/surfaces.ts'];
    // The real look reads the device tier and the software-renderer check from surfaces.ts.
    if (files[GAME_REALISM_PATH]) files['src/game/three/surfaces.ts'] = FILES['src/game/three/surfaces.ts'];
    // city.openLot stands a walk-in building (three/buildings.ts) where a lot was.
    if (files['src/game/three/city.ts']) files['src/game/three/buildings.ts'] = FILES['src/game/three/buildings.ts'];
    if (files['src/game/three/world.ts']) {
      files['src/game/three/materials.ts'] = FILES['src/game/three/materials.ts'];
      // The ground is textured in the real tier and reads the detail level, both from surfaces.ts.
      files['src/game/three/surfaces.ts'] = FILES['src/game/three/surfaces.ts'];
    }
    // 🔒 SURFACES WITHOUT AN ENVIRONMENT IS A DOWNGRADE, NOT AN UPGRADE. Detailed roughness maps make
    // a material's reflections matter, and with nothing to reflect a glossy surface goes darker and
    // deader than the flat colour it replaced. So asking for one pulls in the other.
    if (files['src/game/three/surfaces.ts']) files['src/game/three/environment.ts'] = FILES['src/game/three/environment.ts'];
    // camera.ts imports objects.ts (2026-10-11): the rig asks it whether what it frames is a VEHICLE,
    // which is always seen from behind. objects.ts then pulls surfaces + environment in below.
    if (files['src/game/three/camera.ts']) files['src/game/three/objects.ts'] = FILES['src/game/three/objects.ts'];
    // objects.ts imports surfaces.ts directly, and surfaces then pulls environment in above — so an
    // object asked for on its own still arrives with something to be made of and something to reflect.
    // objects.ts AND humanoid.ts import surfaces.ts (the detail tier, the one shared merge).
    if (files['src/game/three/humanoid.ts']) {
      files[GAME_HUMAN_ATLAS_PATH] = FILES[GAME_HUMAN_ATLAS_PATH];
      files[GAME_HUMAN_MESH_PATH] = FILES[GAME_HUMAN_MESH_PATH];
    }
    if (files['src/game/three/objects.ts'] || files['src/game/three/humanoid.ts']) {
      files['src/game/three/surfaces.ts'] = FILES['src/game/three/surfaces.ts'];
      files['src/game/three/environment.ts'] = FILES['src/game/three/environment.ts'];
    }
    // surfaces.ts, objects.ts and physics.ts all import the ground-contact module.
    if (files['src/game/three/surfaces.ts'] || files['src/game/three/objects.ts'] || files['src/game/three/physics.ts']) {
      files['src/game/three/groundContact.ts'] = FILES['src/game/three/groundContact.ts'];
    }
    // city.ts imports buildings.ts (its enterable houses, CityOptions.enterableHouses).
    if (files['src/game/three/objects.ts'] || files['src/game/three/city.ts']) files['src/game/three/buildings.ts'] = FILES['src/game/three/buildings.ts'];
    if (files['src/game/three/buildings.ts']) files['src/game/three/materials.ts'] = FILES['src/game/three/materials.ts'];
    // physics.ts turns the scene's solid colliders into fixed obstacles.
    if (files['src/game/three/physics.ts']) files['src/game/three/collision.ts'] = FILES['src/game/three/collision.ts'];
    if (files['src/game/three/city.ts'] || files['src/game/three/buildings.ts'] || files['src/game/three/world.ts'] || files['src/game/three/objects.ts'] || files['src/game/three/camera.ts']) {
      files['src/game/three/collision.ts'] = FILES['src/game/three/collision.ts'];
    }
    // atmosphere.ts drives the lights lighting.ts makes (it imports AppliedLighting).
    if (files['src/game/three/atmosphere.ts']) files['src/game/three/lighting.ts'] = FILES['src/game/three/lighting.ts'];
    if (Object.keys(files).length === 0) files = { ...FILES };
  }

  return {
    files,
    // The ONLY dependency the whole game stack takes, and only when 3D is actually used.
    // cannon-es only when physics.ts ships: a game without it never installs a physics engine.
    dependencies: [{ name: 'three', version: '^0.180.0' }, ...(files['src/game/three/physics.ts'] ? [{ name: 'cannon-es', version: GAME_PHYSICS_VERSION }] : [])],
    // 🔒 THE EXAMPLE BELOW IS COMPILED IN CI (tests/aRecipeExampleCompiles.test.ts), so keep it a whole
    // module with real imports. It used to be a list of fragments that named variables it never made
    // (canvas, car, rider, terrain, buildings), told a vehicle game to use a 'third-person' rig with
    // rig.update(playerPos) — the view that sits IN FRONT of a +Z car — and leaned the bike the wrong
    // way (bike.lean(-steerInput * 0.5) leans RIGHT on LEFT). Admin 2026-10-11, build 46e2d74b: "car ulti
    // chal rahi hai" — the headlights faced the player and LEFT turned the car RIGHT.
    instructions:
      `Added the 3D layer (${Object.keys(files).length} files under src/game/three). Install: three (+ @types/three).\n` +
      'Enterable houses: an action, shooter or open-world game calls createActionTown() — this game\'s own town (its seed is read from src/game/gameSeed.ts by itself: never pass a fixed seed), at least 100 varied houses on roads, instanced until the player is near, then a hollow interior with a swinging door. createHouse({ enterable: true }) or createEnterableHouse() is one house. enterableShellFor(model) wraps a solid library mesh. Furniture uses library subjects (bed, sofa, chair, table, kitchen counter, fridge, lamp, cabinet, shelf). The shell wires E and the phone Use button. Legacy createHouse() is solid scenery and is not enough for an action world.\n' +
      (files['src/game/three/city.ts'] ? 'City: const city = createCity({ blocksX: 5, blocksZ: 5, style: \'mixed\' }); scene.add(city.root) — streets, crossings, pavements, shops, apartments, offices, houses, parks, street lights, centred on the origin. Put the player at city.spawn facing city.spawnHeading. Driving: pass { ground: city.heightAt } to driveVehicle; driveVehicle already stops a car at the city\'s buildings and poles (they are solid), so nothing more is needed — city.solidAt(x, z, radius) is only for a mover your own code positions by hand. city.route(from, to) gives left-lane waypoints for AI cars, taxis and deliveries; city.lotsOf(\'shop\') and lot.entrance give mission targets; lot.sign is where to write a shop name. Never hand-place a street grid.\n' : '') +
      (files['src/game/three/physics.ts'] ? 'Physics: const physics = createPhysics(scene) (gravity, a ground at y = 0, the scene\'s solid colliders as fixed walls); physics.add(mesh, { mass }) for anything that should fall, roll, stack or topple (0 = fixed); physics.explode(point, strength, radius) throws nearby bodies outward; const doll = physics.ragdoll(humanoid) makes a kit character go limp and fall (doll.push(impulse), doll.remove()); call physics.step(dt) every frame. Never fake a fall with a hand-written tween, and never add physics to the player\'s own walking capsule or a driven car (those already collide).\n' : '') +
      (files['src/game/three/citytraffic.ts'] ? 'City traffic: const traffic = createCityTraffic(city, { count: 15 }); scene.add(traffic.root); then traffic.update(dt, [playerObject]) every frame — cars, autos and buses drive the grid in the left lane, turn at crossings, obey the traffic lights (traffic.lightAt), keep their gap and stop for the player. Never animate city traffic by hand.\n' : '') +
      (files['src/game/three/citypeople.ts'] ? 'City people: const people = createCityPeople(city, { count: 40, traffic }); scene.add(people.root); then people.update(dt, [playerObject]) and traffic.update(dt, [playerObject, ...people.bodies]) every frame — people walk the pavements and cross on the zebras only when the cars have red, and cars stop for them. Two draw calls for the whole crowd.\n' : '') +
      `${kitTypeContract(files)}\n` +
      '```ts\n' +
      "import * as THREE from 'three';\n" +
      "import { createRenderer } from './game/three/renderer';\n" +
      "import { applyLighting, followShadow } from './game/three/lighting';\n" +
      "import { applyEnvironment } from './game/three/environment';\n" +
      "import { surfaceMaterial, enableAO, setDetailLevel } from './game/three/surfaces';\n" +
      "import { sharedMaterial, paletteColor } from './game/three/materials';\n" +
      "import { createTerrain, scatterInstances, treeGeometry } from './game/three/world';\n" +
      "import { createHumanoid } from './game/three/humanoid';\n" +
      "import { createCar, createTree, createMountain, createRoad, createHouse, createRiver, createAnimal,\n" +
      "  createMotorcycle, createRailTrack, createVehicleState, driveVehicle, groundHeightAt } from './game/three/objects';\n" +
      "import { CameraRig } from './game/three/camera';\n" +
      "import { Input } from './game/core/input';\n" +
      '\n' +
      "const canvas = document.querySelector('canvas')!;\n" +
      'const input = new Input(canvas);\n' +
      'const renderer = createRenderer({ canvas });\n' +
      'const scene = new THREE.Scene();\n' +
      "const { key } = applyLighting(scene, renderer, 'sunset');\n" +
      "applyEnvironment(scene, renderer, 'sunset');            // reflections — do NOT skip this\n" +
      "setDetailLevel('real');   // 'real' when the user asked for real/asli; 'lite' for plain 3D\n" +
      "const terrain = createTerrain({ palette: 'indianVillage' });\n" +
      'const tree = createTree({ height: 7 }); tree.position.set(12, groundHeightAt(12, 15), 15);\n' +
      'const mountain = createMountain({ size: 140, height: 50 }); mountain.position.set(95, 0, -80);\n' +
      'scene.add(terrain, tree, mountain, createRoad({ length: 400 }));   // clear road and spawn\n' +
      "const rail = createRailTrack({ length: 400 }); rail.position.x = 30; scene.add(rail);   // a train rides at groundHeightAt(x, z) on it\n" +
      "scene.add(scatterInstances(treeGeometry(), sharedMaterial('foliage', paletteColor('forest', 1)), { count: 400 }));\n" +
      "scene.add(new THREE.Mesh(enableAO(new THREE.BoxGeometry(6, 3, 0.3)), surfaceMaterial('brick', { repeat: 6 })));\n" +
      "const house = createHouse({ roof: 'flat', storeys: 2 }); house.position.set(16, 0, 0); house.rotation.y = -Math.PI / 2; scene.add(house); // door faces +Z — turn it to the road\n" +
      'const river = createRiver(); scene.add(river.mesh);\n' +
      "const deer = createAnimal({ kind: 'deer' }); scene.add(deer.root);\n" +
      'const hero = createHumanoid({ height: 1.8 }); scene.add(hero.root);   // on foot: hero.update(dt, speed, grounded) each frame\n' +
      '\n' +
      '// DRIVING. Every model faces +Z (MODEL_FORWARD). driveVehicle owns the control signs; the camera stays BEHIND.\n' +
      'const car = createCar({ color: 0xb42b2b });\n' +
      'car.rotation.y = Math.PI; // local +Z nose faces world -Z, into the screen\n' +
      'car.position.y = groundHeightAt(0, 0);   // ON the road surface; driveVehicle keeps it there over every hill\n' +
      'scene.add(car);\n' +
      'let drive = createVehicleState(car);   // starts moving, pointing where the model points\n' +
      "const rig = new CameraRig({ kind: 'chase', collidables: [terrain, house] });\n" +
      '\n' +
      '// RIDING. A bike is driven the same way; bike.ride() leans it and turns its bars from the SAME axis.\n' +
      "const bike = createMotorcycle({ kind: 'sport', color: 0xc4231f }); scene.add(bike.root);\n" +
      'bike.root.rotation.y = Math.PI; // turn BEFORE creating its driving state\n' +
      'bike.seat.add(createHumanoid({ height: 1.75 }).root);   // a bike with no rider reads as a showroom prop\n' +
      'let ride = createVehicleState(bike.root);\n' +
      '\n' +
      'export function frame(dt: number, elapsed: number): void {\n' +
      '  const axis = input.axis();                   // RAW: LEFT is x = -1, W is y = -1 — never flip a sign yourself\n' +
      '  drive = driveVehicle(car, drive, axis, dt);  // W forward; LEFT turns to the driver\'s left = the screen\'s left\n' +
      "  rig.update(car, dt);                         // 'chase': behind the car through every turn (same as rig.follow(car, dt))\n" +
      '  river.update(elapsed);\n' +
      '  deer.update(dt, 1.2);\n' +
      '  followShadow(key, car.position);\n' +
      '  renderer.render(scene, rig.camera);\n' +
      '  input.endFrame();\n' +
      '}\n' +
      '\n' +
      'export function rideFrame(dt: number): void {   // the same frame when the player rides the bike\n' +
      '  const axis = input.axis();\n' +
      '  ride = driveVehicle(bike.root, ride, axis, dt);  // moves it and rolls BOTH wheels\n' +
      '  bike.ride(axis, ride.speed, dt);                 // leans + turns the bars to the rider\'s left on LEFT\n' +
      '  rig.update(bike.root, dt);\n' +
      '}\n' +
      '```\n' +
      'WHAT ACTUALLY MAKES IT LOOK GOOD — do not skip these:\n' +
      '- 🔴 applyEnvironment IS THE BIGGEST ONE. A PBR material is mostly a description of what it\n' +
      '  REFLECTS; with no environment, metal renders near-black and every glossy surface looks like\n' +
      '  painted plastic. Call it once per scene, with the SAME preset you lit with.\n' +
      '- 🔴 For anything a player gets close to — walls, floors, roads, ground, crates, bark — use\n' +
      '  surfaceMaterial(kind) instead of a flat colour, and enableAO(geometry) on that mesh. A flat\n' +
      '  colour under perfect lighting is exactly what "not realistic" looks like.\n' +
      '- 🔴 EVERY OBJECT COMES FROM objects.ts, never hand-modelled: createCar, createMotorcycle,\n' +
      '  createBicycle, createTree, createMountain, createRiver, createDesert, createRoad,\n' +
      '  createAnimal (dog, cow, horse, deer, goat, tiger), createHouse, and India\'s roads —\n' +
      '  createAutoRickshaw, createBus, createTruck, createTractor — and createTraffic() to fill a road\n' +
      '  with them (keeps left, keeps distance, stops for the player); createWeapon({ kind }) for a\n' +
      '  pistol, rifle, smg, shotgun, sniper, sword, axe or bow — hero.hold(weapon.root), hero.aim(true),\n' +
      '  fire from weapon.muzzle, and bow.setDraw(held ? 1 : 0). Call setDetailLevel()\n' +
      "  ONCE at start-up — 'real' when the user asked for real/realistic/asli/100%, 'lite' when they\n" +
      '  only said 3D. A hand-written box car beside these reads as a bug, not a style.\n' +
      '- PHYSICAL WORLD: the kit registers buildings, terrain and tree trunks automatically. Register custom\n' +
      '  solids with markWorldCollider(mesh) from collision.ts. For custom movers, apply the fraction from\n' +
      '  sweepWorldCapsules(bodies, movement, worldColliders(scene)) before updating their positions.\n' +
      '- 🔴 ANYTHING DRIVEN OR RIDDEN: move it with driveVehicle(vehicle, state, input.axis(), dt) — the raw\n' +
      "  axis, never a sign you worked out — and frame it with a 'chase' rig (rig.update(vehicle, dt)) or\n" +
      '  rig.follow(vehicle, dt). driveVehicle also keeps it ON the hills of createTerrain() (height, pitch,\n' +
      '  roll): never set a driven vehicle\'s position.y yourself. groundHeightAt(x, z) is THE ground height\n' +
      '  (road/rail surface on a road or track, terrain elsewhere) for anything else you place or move — a\n' +
      '  train, traffic, NPCs, props. Roads are createRoad() and rails createRailTrack(): never a flat\n' +
      '  PlaneGeometry at ROAD_SURFACE_Y over hilly terrain (the grass covers it and the car looks sunk).\n' +
      '  The game shell grounds every scene object each step; set userData.ground = false only for a\n' +
      '  flyer, and addWater(fn) for the only places something may sink. The camera then sits BEHIND it: the player sees the TAIL lights, and LEFT\n' +
      '  turns it to the left of the screen. A camera you place yourself at +Z of the car is IN FRONT of it\n' +
      '  (every model faces +Z) — the player sees the headlights and every control reads as reversed.\n' +
      "- 🛣️ A RACING / DRIVING / ENDLESS course is a TRACK PLAN: createTrackStream({ pieces, loop }) from\n" +
      "  objects.ts, scene.add(stream.root), and stream.update(car) every frame (it streams pieces ahead,\n" +
      "  recycles behind, rebases the origin and returns { distance, lap, segment, ended }). DERIVE the\n" +
      "  pieces from the user's words — 'straight' | 'curve' (angle, + = left) | 'hill' (rise) | 'bridge' |\n" +
      "  'tunnel' | 'checkpoint' | 'finish' | 'water' (road runs into a lake: declared water) | 'end' (a\n" +
      "  barrier) — loop: 'infinite' (repeat; loopFrom: k keeps an intro once), 'none' (the course ENDS),\n" +
      "  or 'circuit' (closes back to the start). Only when the user said nothing about the course use\n" +
      "  createTrackStream() with no plan (12 maps of 10–100 km; this game's own start map and land from\n" +
      "  src/game/gameSeed.ts — projectRoadPlan()). Start at stream.startPose.\n" +
      "  createRacingRoadPlan(lengthsKm) accepts twelve 10–100 km lengths. Map ID/name/progress live on\n" +
      "  status.segment.piece: mapId, name, mapLengthMetres, mapOffsetMetres. Geometry streams in 200m chunks.\n" +
      "  Apply RACING_ROAD_MAPS[mapId-1].lighting on map changes using atmosphere.ts; do not allocate all maps.\n" +
      "  Dispose the stream on unmount; pass other moving objects to update(car, carry) for origin shifts.\n" +
      "  A one-off curved road or circuit: createRoad({ path: [[x, z], ...], closed }).\n" +
      "  stream.startPose. Nothing is fixed: any number of pieces, any order. Keep the plan in its own file\n" +
      "  (src/game/<your-game>/trackPlan.ts) so a later 'change the map' is an edit there, and call\n" +
      "  stream.setPlan(plan, { now: true }) changes future pieces while running; check its boolean result.\n" +
      "  Width, terrain seed/amplitude/frequency and stream window/rebase settings require a new stream.\n" +
      "  A terminal under the car requires restart; terminal pieces still ahead can be replaced.\n" +
      "  RacingRoadGame plan prop changes restart its entire game; onReady(stream) enables seamless setPlan.\n" +
      "  🔴 A RACE is never one createRoad(): its default is 300 m, which a racing car covers in about ten\n" +
      "  seconds and then the road is gone. createRoad is for a town street or a closed circuit the user drew:\n" +
      "  createRoad({ path: [[x, z], ...], closed }).\n" +
      "- 🌦️ An outdoor world gets atmosphere.ts: createAtmosphere({ scene, renderer, camera, lighting })\n" +
      "  — a day-night clock (dayLength seconds per day) and weather via setWeather('rain'|'storm'|'snow'|\n" +
      "  'fog'|'dust'|'cloudy'|'clear', seconds). addNightLight(lamp), wet([roadMaterial]), and\n" +
      "  onLightning = (d, delay) => setTimeout(() => audio.play('thunder'), delay * 1000). Call\n" +
      '  atmo.update(dt) every frame AFTER the camera moves; it drives the lights, fog and sky itself.\n' +
      '- 🔴 A BIKE IS createMotorcycle() / createBicycle(), never a capsule over two cylinders. A\n' +
      '  motorcycle is mostly AIR: the wheels sit 1.35 m apart with daylight under the engine, the\n' +
      '  forks are RAKED, and the tank-to-tail line falls backwards. Put a rider in bike.seat, and\n' +
      '  call bike.ride(input.axis(), speed, dt) every frame — it leans into corners and turns the bars to\n' +
      '  the rider\'s left on LEFT. A bike that corners flat reads as a prop on rails.\n' +
      '- 🔴 A human character is createHumanoid(), never a capsule or a stack of spheres. Call\n' +
      '  hero.update(dt, speed, grounded) every frame — arms swing opposite the legs, knees only bend\n' +
      '  one way, and the body tucks in the air. A capsule with a hat is the single clearest sign of an\n' +
      '  AI-generated game.\n' +
      '- createRenderer already sets sRGB output + ACES tone mapping. Without them a scene is washed out\n' +
      '  or blown out, and no amount of modelling fixes it.\n' +
      '- Use ONE palette for the whole scene. Per-object colours are what make a world look like a parts bin.\n' +
      '- Share materials (sharedMaterial) and scatter with InstancedMesh — a thousand trees must be ONE draw call.\n' +
      '- Give scatter an accept() so props stay off roads and out of the play space.\n' +
      '- Move the camera once per DISPLAY frame with that frame\'s delta (the game shell does it in render();\n' +
      '  a camera stepped at the fixed 60Hz stutters on any other display), then rig.applyShake(feel.shake()).\n' +
      "  A character ON FOOT is framed by a 'third-person' rig: rig.update(player.object.position, dt), with\n" +
      "  player.update(…, rig.yaw) (handed a car that driveVehicle drives, that same rig chases it from\n" +
      "  behind). Never walk a character under a 'chase' rig — it turns with every step the walker takes\n" +
      '  relative to it, so a joystick held a little off-centre walks in circles.\n' +
      '- Call followShadow(key, playerPos) on a large map, or shadows blur out as the player walks away.\n' +
      '- Keep bloom subtle if you add post-processing. Heavy bloom is the classic first-WebGL-project tell.\n' +
      'BREAKABLE CRATES, BARRELS, WINDOWS, WALLS (three/breakable.ts — never hide a mesh and call it broken):\n' +
      '- makeBreakable(crate, { health: 40, onBreak: () => loot.roll(\'crate\', crate.position) }) once.\n' +
      '- The player\'s weapon: gun.update(dt, [...enemyTargets, ...breakableTargets()]) then hitBreakables(hits, playerPos)\n' +
      '  (a sword: the same with melee.update). At zero health it leaves the scene — it stops blocking — and shatters into\n' +
      '  debris that the shell steps and disposes by itself.',
  };
}
