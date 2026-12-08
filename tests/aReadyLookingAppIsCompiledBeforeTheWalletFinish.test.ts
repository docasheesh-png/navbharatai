// 🔴 failedbr #2619 (2026-12-08): a weak build edited `src/types.ts` (new required fields on SessionSettings and Todo) and
// `src/data.ts`. The done signal then judged the app ready and, because the wallet was nearly spent, FINISH_NOW refused every
// later tool, although that edit had never been compiled: the compiler's last verdict was for an older revision, and
// `lastKnownTypeErrors` reads that as null ("unknown"), which the done check let through as clean. `src/lib/storage.ts` was
// never updated, the production build failed (Publish and the APK would too), and the typecheck gate then reported "one
// repair pass" for a repair that never ran. Now:
//   · a compile that is behind the latest edit holds back FINISH_NOW; the builder is asked to compile and fix first;
//   · a repair that did not run says so, with its reason.
// Reversion: drop the `compileBehind` branch, or the outcome helper's not-run sentence, and its block fails.
import { describe, it, expect, afterEach } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { AgentRunner, FINISH_AFTER_COMPILE_STEER } from '../src/server/AgentV3/AgentRunner';
import { ClaudeClient, type MessagesCreateClient } from '../src/server/AgentV3/ClaudeClient';
import { ToolDispatcher, type ActuatorPort } from '../src/server/AgentV3/ToolDispatcher';
import { WorkspaceState } from '../src/server/AgentV3/WorkspaceState';
import { AgentEventStream } from '../src/server/AgentV3/AgentEventStream';
import { defaultToolCatalog } from '../src/server/AgentV3/ToolCatalog';
import { getWorkspaceMemory } from '../src/server/AgentV3/WorkspaceMemory';
import { typecheckGateOutcomeMessage } from '../src/server/AgentV3/buildPhases/typecheckGateRepair';

class FakeActuator implements ActuatorPort {
  files = new Map<string, string>();
  async readFile(_w: string, p: string) { const f = this.files.get(p); if (f === undefined) throw new Error(`ENOENT: ${p}`); return f; }
  async writeFile(_w: string, p: string, c: string) { this.files.set(p, c); }
  async listFiles() { return [...this.files.keys()]; }
  async runCommand() { return { exitCode: 0, stdout: '', stderr: '' }; }
}
const write = (i: number) => ({ content: [{ type: 'tool_use', id: `w${i}`, name: 'write_file', input: { path: `src/f${i}.ts`, content: `export const v${i} = ${i};\n` } }], stop_reason: 'tool_use', usage: { input_tokens: 1, output_tokens: 1 } });

function run(behind: boolean) {
  const seen: string[] = [];
  const notes: string[] = [];
  let i = 0;
  const client: MessagesCreateClient = { messages: { create: async (params: unknown) => {
    seen.push(JSON.stringify((params as { messages?: unknown }).messages ?? ''));
    return (i < 4 ? write(i++) : { content: [{ type: 'text', text: 'Summary: done.' }], stop_reason: 'end_turn' }) as never;
  } } };
  const actuator = new FakeActuator();
  const stream = new AgentEventStream();
  const state = new WorkspaceState(stream);
  const d = new ToolDispatcher(actuator, `ws-2619-${behind}`, state, stream);
  (d as unknown as { assessBuildReadiness: () => Promise<unknown> }).assessBuildReadiness = async () => ({ ready: true, score: 100, blockers: [], warnings: [] });
  (d as unknown as { typecheckBehindLatestEdit: () => boolean }).typecheckBehindLatestEdit = () => behind;
  const runner = new AgentRunner({ client: new ClaudeClient(client), dispatcher: d, state, events: stream, model: 'test', system: 's', tools: defaultToolCatalog(), expectsArtifacts: true, editingExistingApp: false, finishWhenReady: () => true, onNote: (n) => notes.push(n.code) });
  return { result: runner.run('build'), seen: () => seen.join('\n'), files: () => actuator.files, notes };
}

const ENV = { every: process.env.AGENTV3_DONE_SIGNAL_EVERY, min: process.env.AGENTV3_DONE_SIGNAL_MIN_STEP };
afterEach(() => { process.env.AGENTV3_DONE_SIGNAL_EVERY = ENV.every; process.env.AGENTV3_DONE_SIGNAL_MIN_STEP = ENV.min; });

describe('🔴 BR #2619: the wallet finish waits for a compile of the latest edit', () => {
  it('compile behind the latest edit → no FINISH NOW, the builder may still write and is told to compile and fix', async () => {
    process.env.AGENTV3_DONE_SIGNAL_EVERY = '1'; process.env.AGENTV3_DONE_SIGNAL_MIN_STEP = '1';
    const r = run(true);
    const out = await r.result;
    expect(r.seen()).not.toContain('[FINISH NOW]');
    expect(r.seen()).not.toContain('Not run — the app is ready');
    expect(r.seen()).toContain('has not been compiled yet');
    expect(r.files().size).toBe(4); // nothing refused: the fix can still be written
    expect(r.notes).toContain('FINISH_WAITS_FOR_COMPILE');
    expect(r.notes).not.toContain('FINISHED_AT_READY');
    expect(out.ok).toBe(true);
  });
  it('compile current → FINISH NOW exactly as before (Q-2946 unchanged)', async () => {
    process.env.AGENTV3_DONE_SIGNAL_EVERY = '1'; process.env.AGENTV3_DONE_SIGNAL_MIN_STEP = '1';
    const r = run(false);
    await r.result;
    expect(r.seen()).toContain('[FINISH NOW]');
    expect(r.files().size).toBeLessThan(4);
    expect(r.notes).toContain('FINISHED_AT_READY');
  });
  it('the words name the compile and keep the no-polish rule', () => {
    expect(FINISH_AFTER_COMPILE_STEER).toMatch(/Run the typecheck once and fix any error/);
    expect(FINISH_AFTER_COMPILE_STEER).toMatch(/Do not start polish/);
  });
});

describe('typecheckBehindLatestEdit reads the real revision', () => {
  it('never behind before any verdict; behind once an edit lands after a verdict; current again after a new verdict', () => {
    const ws = `ws-2619-rev-${Date.now()}`;
    const stream = new AgentEventStream();
    const d = new ToolDispatcher(new FakeActuator(), ws, new WorkspaceState(stream), stream);
    const priv = d as unknown as { noteTypeErrorCount: (o: string, f: boolean, r: number) => void };
    const mem = getWorkspaceMemory(ws);
    expect(d.typecheckBehindLatestEdit()).toBe(false); // a project with no verdict is not "behind"
    priv.noteTypeErrorCount('', false, mem.verificationRevision()); // a clean compile of the current source
    expect(d.lastKnownTypeErrors()).toBe(0);
    expect(d.typecheckBehindLatestEdit()).toBe(false);
    mem.indexFile('src/types.ts', 'export interface SessionSettings { focusMinutes: number; soundEnabled: boolean }\n');
    expect(d.lastKnownTypeErrors()).toBeNull(); // unknown…
    expect(d.typecheckBehindLatestEdit()).toBe(true); // …and known to be behind
    priv.noteTypeErrorCount('', false, mem.verificationRevision());
    expect(d.typecheckBehindLatestEdit()).toBe(false);
  });
});

describe('a repair that did not run is not called a repair pass', () => {
  it('the outcome names the reason', () => {
    expect(typecheckGateOutcomeMessage(null)).toBe('Type errors were not verified as resolved after the agentic build and one repair pass.');
    expect(typecheckGateOutcomeMessage('Weak repair allowance reached; progress is saved for the next request.'))
      .toBe('Type errors remain after the agentic build, and the repair pass did not run: Weak repair allowance reached; progress is saved for the next request.');
  });
  it('🔒 the route keeps the reason instead of logging it away', () => {
    const route = readFileSync(resolve(__dirname, '../src/server/routes/agentv3.ts'), 'utf8');
    expect(route).toContain('message: typecheckGateOutcomeMessage(repairNotRun)');
    expect(route).not.toContain('agentic tsc-gate repair failed');
  });
});
