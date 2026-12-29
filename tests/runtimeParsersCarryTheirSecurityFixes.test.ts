import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { describe, expect, it } from 'vitest';

// NB-11: the lockfile held vulnerable copies of packages the SERVER runs on untrusted input — node-forge (Android
// keystore / signing), protobufjs (Firestore / gRPC decoding) and fast-xml-parser (cloud storage / AWS XML replies).
// Every advisory below was fixable inside the declared ranges; the lock simply never moved. This pins the floors so a
// lockfile regeneration cannot silently bring the vulnerable versions back.
const require = createRequire(import.meta.url);
const { satisfies } = require('semver');
const lock = JSON.parse(readFileSync(new URL('../package-lock.json', import.meta.url), 'utf8')) as { packages: Record<string, { version?: string; name?: string }> };

const FLOORS: Record<string, { range: string; advisories: string[] }> = {
  'node-forge': { range: '>=1.6.0', advisories: ['GHSA-6889-vf6x-f3g5', 'GHSA-w4xr-hqv8-ch44', 'GHSA-j8rw-jp99-435v', 'GHSA-6cv4-p8m7-4r25', 'GHSA-w73w-hhm4-q25p', 'GHSA-q5xr-2c22-5qfr', 'GHSA-9qhm-wq3j-j774'] },
  protobufjs: { range: '>=7.6.6', advisories: ['GHSA-vr58-973w-rrxh', 'GHSA-85hq-9rm8-3w8q'] },
  'fast-xml-parser': { range: '>=5.12.1', advisories: ['GHSA-474x-hrwr-fgx4', 'GHSA-7cfw-w2rf-f3jc'] },
};

function copiesOf(name: string): Array<[string, string]> {
  return Object.entries(lock.packages)
    .filter(([path, entry]) => path.endsWith('node_modules/' + name) || entry.name === name)
    .map(([path, entry]) => [path, entry.version ?? '']);
}

describe('server-side parsers in the lockfile carry their security fixes', () => {
  for (const [name, floor] of Object.entries(FLOORS)) {
    it(`every locked ${name} copy is ${floor.range} (${floor.advisories.join(', ')})`, () => {
      const copies = copiesOf(name);
      expect(copies.length, name + ' is in the lockfile').toBeGreaterThan(0);
      for (const [path, version] of copies) expect(satisfies(version, floor.range), `${path}@${version}`).toBe(true);
    });
  }

  it("the server's own express body parser uses a qs with the array-limit / isBuffer fixes (>=6.16.1)", () => {
    for (const path of ['node_modules/express/node_modules/qs']) {
      const v = lock.packages[path]?.version ?? lock.packages['node_modules/qs']?.version ?? '';
      expect(satisfies(v, '>=6.16.1'), path + '@' + v).toBe(true);
    }
  });
});
