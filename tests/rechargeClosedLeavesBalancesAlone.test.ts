// RECHARGES ARE CLOSED, BALANCES ARE NOT (owner decision 2026-11-29).
//
// Closing recharges must not touch money a user already has: Chat, Professional and every wallet debit
// keep working exactly as before. The strongest form of that promise is structural: the switch's module
// (`src/server/lib/rechargeClosed.ts`) is not reachable, through any chain of imports, from the Chat route,
// the Professional route or the wallet debit/ops code. If nothing on those paths can even see the switch,
// the switch cannot change them. The runtime half (a balance read and a webhook credit still work while
// closed) is in tests/rechargeClosed.test.ts.

import { describe, it, expect } from 'vitest';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';

const ROOT = process.cwd();
const SWITCH = resolve(ROOT, 'src/server/lib/rechargeClosed.ts');

function resolveImport(from: string, spec: string): string | null {
  if (!spec.startsWith('.')) return null;
  const base = resolve(dirname(from), spec);
  for (const c of [base, `${base}.ts`, `${base}.tsx`, join(base, 'index.ts')]) {
    if (existsSync(c) && statSync(c).isFile()) return c;
  }
  return null;
}

/**
 * Every local LIBRARY file reachable from `entry` through static or dynamic imports and re-exports.
 * The composition root (`server.ts`) and the OTHER route files are not followed: a few libraries import
 * `server.ts` lazily for wiring, and from there every route file is "reachable" without being on this
 * request's path. Which route files use the switch is pinned by the census below instead.
 */
function reachable(entry: string): Set<string> {
  const seen = new Set<string>();
  const start = resolve(ROOT, entry);
  const routesDir = resolve(ROOT, 'src/server/routes') + '/';
  const notFollowed = (f: string) => f !== start && (f === resolve(ROOT, 'server.ts') || f.startsWith(routesDir));
  const stack = [start];
  while (stack.length) {
    const f = stack.pop()!;
    if (seen.has(f)) continue;
    seen.add(f);
    const src = readFileSync(f, 'utf8');
    const specs = [
      ...src.matchAll(/\bfrom\s+['"]([^'"]+)['"]/g),
      ...src.matchAll(/\bimport\s*\(\s*['"]([^'"]+)['"]\s*\)/g),
      ...src.matchAll(/^\s*import\s+['"]([^'"]+)['"]/gm),
    ].map((m) => m[1]);
    for (const s of specs) {
      const r = resolveImport(f, s);
      if (r && !seen.has(r) && !notFollowed(r)) stack.push(r);
    }
  }
  return seen;
}

describe('the recharge switch cannot reach money a user already has', () => {
  it.each([
    'src/server/routes/chat.ts',
    'src/server/routes/professionals.ts',
    'src/server/lib/walletDebit.ts',
  ])('%s does not import the switch, directly or through anything it imports', (entry) => {
    const files = reachable(entry);
    expect(files.size, 'the walk found the entry and its imports').toBeGreaterThan(1);
    expect(files.has(SWITCH)).toBe(false);
  });

  it('only the three purchase route files (and the switch itself) use the server switch', () => {
    const users: string[] = [];
    const walk = (dir: string) => {
      for (const name of require('node:fs').readdirSync(dir)) {
        const p = join(dir, name);
        if (statSync(p).isDirectory()) { walk(p); continue; }
        if (!/\.tsx?$/.test(name) || /\.test\.tsx?$/.test(name)) continue;
        if (/lib\/rechargeClosed['"]/.test(readFileSync(p, 'utf8'))) users.push(p.slice(ROOT.length + 1));
      }
    };
    walk(join(ROOT, 'src/server'));
    expect(users.sort()).toEqual([
      'src/server/routes/payment.ts',
      'src/server/routes/resellHosting.ts',
      'src/server/routes/wallet.ts',
    ]);
  });
});
