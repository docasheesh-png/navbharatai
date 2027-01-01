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
  // tar is pulled by e2b (sandbox uploads), @capacitor/cli (platform templates) and firebase-tools (App Hosting archives).
  // 8.2.3 is the current patched release: the two high advisories are fixed in 8.1.4 and 8.1.5, and 8.2.3 also carries
  // the later 8.1.6–8.2.3 parser and Windows extract fixes. Consumers call tar.extract({ file, cwd }) and tar.create(...).
  tar: { range: '>=8.2.3', advisories: ['GHSA-q6pp-gp3x-fc7h', 'GHSA-qxp6-2fh7-hvwj'] },
  // ws is the production WebSocket library (Sonic voice and online royale). 8.23.4 is the current patched release
  // for the four high DoS advisories; two of them were already fixed in 8.23.2.
  ws: { range: '>=8.23.4', advisories: ['GHSA-25qv-j4h4-x525', 'GHSA-8862-65x6-997w', 'GHSA-rx28-c24h-x234', 'GHSA-w7p6-25gg-jppr'] },
  // js-yaml is a dev dependency used to read workflow and Cloud Build YAML. 4.3.3 is the 4.x fix; 5.x is a major jump.
  'js-yaml': { range: '>=4.3.3', advisories: ['GHSA-2xrw-5p2q-h55j'] },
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

  it('the installed tar still exposes extract and create, the calls @capacitor/cli, e2b and firebase-tools make', async () => {
    const tar = require('tar') as { extract?: unknown; create?: unknown };
    expect(typeof tar.extract).toBe('function');
    expect(typeof tar.create).toBe('function');
    const { mkdtempSync, writeFileSync, readFileSync, mkdirSync, rmSync } = await import('node:fs');
    const { tmpdir } = await import('node:os');
    const { join } = await import('node:path');
    const root = mkdtempSync(join(tmpdir(), 'tar-api-'));
    try {
      const src = join(root, 'src');
      const out = join(root, 'out');
      mkdirSync(src);
      mkdirSync(out);
      writeFileSync(join(src, 'hello.txt'), 'tar-api');
      const archive = join(root, 'pack.tar.gz');
      await (tar.create as (opts: object, files: string[]) => Promise<void>)({ gzip: true, cwd: src, file: archive, portable: true }, ['hello.txt']);
      await (tar.extract as (opts: object) => Promise<void>)({ file: archive, cwd: out });
      expect(readFileSync(join(out, 'hello.txt'), 'utf8')).toBe('tar-api');
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });

  it("the server's own express body parser uses a qs with the array-limit / isBuffer fixes (>=6.16.1)", () => {
    for (const path of ['node_modules/express/node_modules/qs']) {
      const v = lock.packages[path]?.version ?? lock.packages['node_modules/qs']?.version ?? '';
      expect(satisfies(v, '>=6.16.1'), path + '@' + v).toBe(true);
    }
  });
});
