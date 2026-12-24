import { describe, it, expect } from 'vitest';
import { readFileSync, readdirSync, statSync, existsSync } from 'fs';
import { join, resolve, dirname, relative, normalize, extname } from 'path';

/**
 * 🔒 THE TRIPWIRE FOR THE 2026-08-24 CLEANUP.
 *
 * #2632 deleted 252 files and 15,781 lines that nothing ran — an entire abandoned build engine and
 * the subsystems only it reached. Six months of that accumulating is how it got there in the first
 * place, so this test exists to make the next one impossible to accumulate silently: it rebuilds the
 * import graph from the app's real entry points and fails when a source file is reachable from none
 * of them.
 *
 * THE THREE FALSE-POSITIVE CLASSES THAT NEARLY CAUSED REAL DAMAGE — all encoded below, because each
 * of them would have deleted working code if the first scan had been trusted:
 *
 *  1. TOOLING SCRIPTS ARE ENTRY POINTS. Walking only from `src/main.tsx` and `server.ts` marked the
 *     whole QualityEvaluationEngine and PreviewRunner dead — 24 files that `scripts/quality-gate.ts`
 *     and `scripts/agentv3-bakeoff.ts` genuinely use.
 *  2. `import 'x';` WITH NO `from` IS STILL AN IMPORT. `routes/agentv3.ts` registers the Vercel,
 *     Netlify and Cloudflare deploy providers exactly that way. A from-only pattern called all three
 *     dead, and deleting them would have broken deploy paths whose tokens are live in production.
 *  3. AMBIENT `.d.ts` FILES ARE LOADED BY tsc WITHOUT AN IMPORT, so no graph can see them.
 *     `src/declarations.d.ts` is 622 lines and deleting it breaks the build outright.
 */

const ROOT = resolve(__dirname, '..');
const EXTS = ['.ts', '.tsx', '.js', '.jsx', '.mjs'];

/** Matches `from '...'`, `import('...')`, `require('...')` AND bare `import '...';` — see class 2. */
const IMPORT_RE = /(?:from\s+|import\s*\(\s*|require\s*\(\s*|import\s+)['"](\.[^'"]*)['"]/g;

function resolveSpec(spec: string, from: string): string | null {
  const base = normalize(join(dirname(from), spec));
  const cands = [base, ...EXTS.map((e) => base + e), ...EXTS.map((e) => join(base, 'index' + e))];
  for (const c of cands) if (existsSync(join(ROOT, c)) && statSync(join(ROOT, c)).isFile()) return c;
  return null;
}

function walkDir(dir: string, out: string[] = []): string[] {
  for (const entry of readdirSync(join(ROOT, dir))) {
    const rel = `${dir}/${entry}`;
    if (statSync(join(ROOT, rel)).isDirectory()) walkDir(rel, out);
    else if (EXTS.includes(extname(rel))) out.push(rel);
  }
  return out;
}

function entryPoints(): string[] {
  const entries = ['src/main.tsx', 'server.ts'];
  // Class 1: every tooling script that reaches into src/ keeps its dependencies alive.
  for (const f of readdirSync(join(ROOT, 'scripts'))) {
    const p = `scripts/${f}`;
    if (EXTS.includes(extname(p)) && statSync(join(ROOT, p)).isFile()) entries.push(p);
  }
  // Class 1, same reasoning: a root build config (vite.config.ts) is run by the build, and what it
  // imports ships in every bundle (Q-322: the autolink patch the web build applies).
  for (const f of readdirSync(ROOT)) {
    if (/\.config\.(?:ts|mts|js|mjs)$/.test(f) && statSync(join(ROOT, f)).isFile()) entries.push(f);
  }
  return entries;
}

function reachable(): Set<string> {
  const seen = new Set<string>();
  const stack = entryPoints();
  while (stack.length) {
    const f = stack.pop()!;
    if (seen.has(f) || !existsSync(join(ROOT, f))) continue;
    seen.add(f);
    if (!EXTS.includes(extname(f))) continue;
    const src = readFileSync(join(ROOT, f), 'utf8');
    for (const m of src.matchAll(IMPORT_RE)) {
      const r = resolveSpec(m[1], f);
      if (r) stack.push(r);
    }
  }
  return seen;
}

const isTest = (p: string) => p.includes('.test.') || p.includes('.spec.');

/**
 * Unreachable today, and knowingly kept. Each entry states WHY, because an allowlist without reasons
 * becomes a place to hide the next dead engine.
 */
const KNOWN_UNREACHABLE = new Set([
  // NB-12 PR 5 (#4775) merged the character brief reader one step ahead of its caller (the build
  // pipeline that reads the user's look/moveset request). Remove this entry when that wiring lands.
  'src/server/AgentV3/characterBrief.ts',
  // Forge describe-only calls are held until admitted budget/cancellation is wired. The independently
  // tested helper is retained for that integration; remove this exemption when its caller returns.
  'src/server/lib/objectForge/forgeSelfAuthor.ts',
  // Deliberately dormant benchmark prerequisite: no authority issuer or production driver.
  // Activation requires separate privacy/transport/template/budget review; remove only with that wiring.
  // canaryResumeProvenance.test.ts independently asserts that production entry points remain absent.
  'src/server/AgentV3/reliability/canarySandboxController.ts',
  // Go-live PR 15's `src/server/lib/billOfSupply.ts` and PR 16's `byoLifecycle.ts` were both here, each
  // with the note "remove when wired". Both exemptions are now spent: THIS PR wires billOfSupply
  // (`receiptStore.ts` imports it), and #3732 — which wires byoLifecycle — has merged, so main reaches
  // it already. PR 17's `orphanReport.ts` below stays: its caller has not landed, and dropping an
  // exemption before its wiring does land fails this same guard from the other side.
  // Go-live PR 17: report-only orphan sweep, run by an admin route/script once managed adapters exist. Remove then.
  'src/server/lib/orphanReport.ts',
  // Go-live PR 18's `src/lib/planModel.ts` WAS here, with the note "read by the plans card/purchase
  // route behind PLAN_MODEL_PRO in a follow-up. Remove then." This PR is that follow-up: the plans
  // card and the purchase route import it now, so the exemption is spent and the guard covers the
  // file again — which is the entry doing exactly what its own note asked for.
  'src/server/providers/index.ts',
  // Go-live marketplace building block, merged ahead of its caller behind a default-off flag. Remove when wired.
  'src/server/providers/types.ts',
  'src/server/lib/provisioningJobs.ts',
  'src/server/lib/secretSink.ts',
  // The two game-judgement engines of #4511, each merged one commit ahead of its caller and each with
  // its own test. Named here rather than quietly deleted, and named honestly: NEITHER is on a build's
  // path yet, so no game is judged by them today.
  //   • gameQualityReport scores ten dimensions from evidence and refuses to call an unmeasured one a
  //     pass. ⚠️ `gamePlaytest.ts` ALREADY owns a Game Quality Score measured from pixels, so the right
  //     wiring is for this to become that score's judgement half — not a second, rival scorer. Until
  //     that is decided, it stays unwired on purpose; a duplicate scorer is worse than none.
  //   • representativeRules decides whether the ten representative games may be called certified. Its
  //     caller is a QA pass that does not exist yet.
  // Drop each entry in the change that wires it; the staleness check below fails if one is left behind.
  'src/server/AgentV3/gameQualityReport.ts',
  'src/server/AgentV3/representativeRules.ts',
  // Its only caller was the legacy Engineer AI actuator, removed 2026-09-25. Kept on purpose: it is an
  // npm-install safety scan the LIVE actuator does not run yet, so the right move is to wire it in, not
  // to delete a working check. Remove this entry in the change that wires it.
  'src/server/AgentV3/PackageSafetyScanner.ts',
  // FrameworkRegistry sat here because only template-provider tests imported it. The
  // launch plan and one-shot port now read it from the live server graph, so the
  // exemption is spent and the guard covers the file again.
  // scripts/loadTest.mjs runs this logic INLINE and names this file as its unit-tested source, so
  // its test is the only coverage the running logic has.
  'src/server/lib/loadTestStats.ts',
  // (Traffic Manager V2 P1's registry snapshot sat here until P2's control store and its admin route imported it.)
  // (The unused UI kit that sat here — Badge, Card, Tabs, Tooltip, Drawer, BottomSheet and the
  // barrel — was removed on 2026-08-24 once its two tests were trimmed of the dead cases. The
  // allowlist is meant to shrink; the staleness test below is what keeps it honest.)
  //
  // (The referral reward ledger and the server's device check sat here for exactly two commits,
  // between being written and being wired into routes/referral.ts. The check below is what removed
  // them — it failed the moment the import graph reached them, which is the behaviour it was added
  // for and the first time it has been exercised on real work.)
  //
  // (The native device bridge sat here for one commit, until the Refer-a-Friend screen imported it.
  // Removed by the same check, which is now the second time it has cleaned up after itself.)
]);

describe('dead-code guard — every source file must be reachable from a real entry point', () => {
  const live = reachable();

  it('has entry points that actually resolve (a broken walk would pass this suite vacuously)', () => {
    // Without this, a typo in an entry path would make EVERYTHING unreachable — or, worse, make the
    // walk tiny and the allowlist appear to cover it.
    expect(live.has('src/main.tsx')).toBe(true);
    expect(live.has('server.ts')).toBe(true);
    expect(live.size).toBeGreaterThan(1000);
  });

  it('resolves bare side-effect imports (the deploy providers register that way)', () => {
    for (const p of ['src/server/AgentV3/VercelProvider.ts',
                     'src/server/AgentV3/NetlifyProvider.ts',
                     'src/server/AgentV3/CloudflareProvider.ts']) {
      expect(live.has(p), `${p} must be reachable — routes/agentv3.ts imports it for its side effect`).toBe(true);
    }
  });

  it('counts tooling scripts as entry points (quality-gate keeps a whole subsystem alive)', () => {
    expect(live.has('src/server/QualityEvaluationEngine/QualityEvaluationEngine.ts')).toBe(true);
    expect(live.has('src/server/AgentV3/BakeoffMetrics.ts')).toBe(true);
  });

  it('no NEW unreachable source file has appeared', () => {
    const orphans = walkDir('src')
      .filter((p) => !isTest(p))
      .filter((p) => !p.endsWith('.d.ts'))   // class 3: tsc loads these without an import
      .filter((p) => !live.has(p))
      .filter((p) => !KNOWN_UNREACHABLE.has(p));
    expect(
      orphans,
      `Unreachable from src/main.tsx, server.ts and every tooling script:\n${orphans.join('\n')}\n\n` +
      `Either wire it up, delete it, or add it to KNOWN_UNREACHABLE with the reason it stays.`,
    ).toEqual([]);
  });

  it('the allowlist does not outlive its entries', () => {
    // An allowlist entry for a file that no longer exists is a stale exemption that would silently
    // cover a future file of the same name.
    for (const p of KNOWN_UNREACHABLE) {
      expect(existsSync(join(ROOT, p)), `${p} is allowlisted but does not exist — drop the entry`).toBe(true);
    }
  });

  it('an allowlisted file that has become REACHABLE is dropped from the allowlist', () => {
    /**
     * The other half of staleness, added 2026-09-15 — and the half that was missing.
     *
     * The list's own comment says it "is meant to shrink", but nothing made it shrink: the check
     * above only asks whether the FILE still exists, so an exemption granted while a module was
     * being built survives for ever once the module is wired up. From then on it is a permanent
     * blind spot — that file could later lose its last caller and become genuinely dead with this
     * guard silent, which is precisely the accumulation the whole suite exists to prevent.
     *
     * An exemption should last exactly as long as its reason does.
     */
    const nowReachable = [...KNOWN_UNREACHABLE].filter((p) => live.has(p));
    expect(
      nowReachable,
      'These files are allowlisted as unreachable but the import graph now reaches them. ' +
      'The exemption has served its purpose — delete the entry so the guard covers them again.',
    ).toEqual([]);
  });
});
