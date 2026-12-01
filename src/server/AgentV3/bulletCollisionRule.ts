/**
 * BULLETS STOP AT THE FIRST SOLID (owner 2026-12-01). Every game with a gun or a projectile —
 * a template, a from-scratch build, or a follow-up edit — stops a shot at the first collider.
 * Piercing is allowed only when the user asked for it.
 */
export const BULLET_COLLISION_RULE = '🎯 BULLETS STOP AT THE FIRST SOLID. In every game with a gun or a projectile, a bullet'
  + ' stops at the first solid thing it meets: a wall, a house, a door (open or closed, using the door\'s collider as it is'
  + ' now), a car, a tree, furniture, a rock, terrain, the ground, or any other object with a collider. Hitscan uses'
  + ' hitscan() and projectiles use the swept check in src/game/play/bulletCollision.ts (armBulletCollision(scene) once;'
  + ' the shell already does this). On a hit, stop the bullet and play the impact. Damage is applied only when the first'
  + ' thing hit is a character. A player or enemy behind cover cannot be hit through it, and an enemy checks lineOfSight'
  + ' before it shoots. Bullets pass through a solid only when the user explicitly asks for wallbang, piercing or x-ray'
  + ' bullets — then set pierce: true on that shot. Never pierce by default.';

const GUN = /\b(gun|guns|bullet|bullets|shoot|shooter|shooting|rifle|pistol|shotgun|sniper|projectile|projectiles|firearm)\b|गोली|बंदूक|निशाना/i;
const PIERCE_ASK = /wallbang|wall-bang|pierc|x-ray|xray|shoot(?:ing)? through (?:the )?walls?/i;
const GUN_CODE = /new\s+Weapon\s*\(|new\s+ProjectileSystem\s*\(|hitscan\s*\(/;
const ARMED = /armBulletCollision\s*\(|worldBlocker\s*\(|bindBulletWorld\s*\(|hitscan\s*\(/;
const DEFINITION = /^\s*(?:export\s+)?function\s+(?:armBulletCollision|worldBlocker|bindBulletWorld|hitscan)\b/;
/** The kit files that define the check. A game file that only mentions them in passing is not armed. */
const KIT_IMPL = /\/(?:systems\/(?:projectile|weapon|ai)|play\/(?:aim|bulletCollision))\.ts$/;

function entries(files: ReadonlyMap<string, string> | Readonly<Record<string, string>>): [string, string][] {
  return files instanceof Map ? [...files.entries()] : Object.entries(files);
}

function armed(path: string, text: string): boolean {
  if (KIT_IMPL.test(path)) return false;
  return text.split('\n').some((line) => ARMED.test(line) && !DEFINITION.test(line));
}

/** A gun game that never arms the shared check is not acceptable. PURE. */
export function missingBulletCollision(prompt: string, files: ReadonlyMap<string, string> | Readonly<Record<string, string>>): string {
  const list = entries(files);
  let guns = GUN.test(prompt);
  let armedCall = false;
  let pierces = false;
  for (const [path, src] of list) {
    const text = String(src || '');
    if (!text || text.length > 500_000) continue;
    if (!KIT_IMPL.test(path) && GUN_CODE.test(text)) guns = true;
    if (armed(path, text)) armedCall = true;
    if (!KIT_IMPL.test(path) && /pierce\s*:\s*true/.test(text)) pierces = true;
  }
  let note = '';
  if (guns && !armedCall) {
    note += '\n\n🎯 BULLETS PASS THROUGH WALLS — this build is not acceptable yet. A gun or projectile never calls'
      + ' armBulletCollision, worldBlocker, bindBulletWorld or hitscan (src/game/play/bulletCollision.ts). A shot must'
      + ' stop at the first collider. Arm it before finishing.';
  }
  if (pierces && !PIERCE_ASK.test(prompt)) {
    note += '\n\n🎯 BULLETS PIERCE WITHOUT BEING ASKED — pierce: true is set, and the user did not ask for wallbang,'
      + ' piercing or x-ray bullets. Remove it. A bullet stops at the first solid unless they asked.';
  }
  return note;
}
