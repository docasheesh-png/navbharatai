// Autopsy 53ee45b9 (2026-10-18): the user stopped at 21 s while the platform's update_preview was 17 s in flight;
// the report filed it as STUCK_TOOL, severity error, unresolved. A Stop that cut a tool off is not a hang.
import { describe, it, expect, afterEach } from 'vitest';
import { BuildDiagnostics } from '../src/server/AgentV3/BuildDiagnostics';
import type { AgentEvent } from '../src/server/AgentV3/types';

const saved = { ...process.env };
afterEach(() => { process.env = { ...saved }; });

const make = (userStopped: boolean) => {
  const d = new BuildDiagnostics({ now: () => 30_000, buildId: 'b', promptHash: 'p', sessionId: 's', workspaceId: 'w', prompt: 'AI image generator', model: 'x', framework: 'vite-react' });
  d.ingestEvent({ type: 'tool_call', agent: 'architect', tool: 'update_preview', input: {}, callId: 'c1', ts: 1000 } as AgentEvent);
  if (userStopped) d.record({ phase: 'build', severity: 'info', code: 'USER_STOPPED_BUILD', message: 'The user asked for this build to stop, and it was stopped.', autoResolved: true });
  d.finish(false, 'Stopped, as you asked.');
  return d.report().issues.find((i) => i.code === 'STUCK_TOOL')!;
};

describe('a tool the user Stop cut off is not stuck', () => {
  it('user-stopped build → info, resolved, says the Stop ended it', () => {
    const s = make(true);
    expect(s.severity).toBe('info');
    expect(s.autoResolved).toBe(true);
    expect(s.message).toMatch(/update_preview.*user stopped the build/);
  });
  it('any other not-ok end still names the hang as an error', () => {
    const s = make(false);
    expect(s.severity).toBe('error');
    expect(s.autoResolved).toBe(false);
  });
  it('an engine-initiated stop ("not by the user") is still an error', () => {
    const d = new BuildDiagnostics({ now: () => 30_000, buildId: 'b', promptHash: 'p', sessionId: 's', workspaceId: 'w', prompt: 'AI image generator', model: 'x', framework: 'vite-react' });
    d.ingestEvent({ type: 'tool_call', agent: 'architect', tool: 'bash', input: {}, callId: 'c1', ts: 1000 } as AgentEvent);
    d.record({ phase: 'build', severity: 'info', code: 'USER_STOPPED_BUILD', message: 'Stopped by the engine, not by the user.', autoResolved: true });
    d.finish(false);
    expect(d.report().issues.find((i) => i.code === 'STUCK_TOOL')!.severity).toBe('error');
  });
  it('kill switch restores the old record', () => {
    process.env['AGENTV3_STUCK_TOOL_STOP_INFO'] = 'off';
    expect(make(true).severity).toBe('error');
  });
});

// failedbr #2622 (Q-3788): `bash` was 5 s old when the 25-minute cap fired. It was filed "Stuck on 'bash' — in-flight
// 5s, never completed" and counted as a second build-breaking blocker beside BUILD_TIMEOUT.
describe('a tool the time limit cut off is not stuck', () => {
  const capped = (toolStartedAt: number, endAt: number, withTimeout = true) => {
    const d = new BuildDiagnostics({ now: () => endAt, buildId: 'b', promptHash: 'p', sessionId: 's', workspaceId: 'w', prompt: 'add an election section', model: 'x', framework: 'vite-react' });
    d.ingestEvent({ type: 'tool_call', agent: 'architect', tool: 'bash', input: {}, callId: 'c1', ts: toolStartedAt } as AgentEvent);
    if (withTimeout) d.record({ phase: 'build', severity: 'error', code: 'BUILD_TIMEOUT', message: 'Build exceeded the 1500s wall-clock cap and was stopped.', autoResolved: false });
    d.finish(false);
    return d;
  };
  it('the report: bash 5 s in flight at the cap → info, resolved, and only ONE error is left (the cap itself)', () => {
    const d = capped(1_496_000, 1_501_000);
    const s = d.report().issues.find((i) => i.code === 'STUCK_TOOL')!;
    expect(s.severity).toBe('info');
    expect(s.autoResolved).toBe(true);
    expect(s.message).toBe("'bash' had been running 5s when the build's time ran out — cut off by the time limit, not stuck.");
    expect(d.report().issues.filter((i) => i.severity === 'error').map((i) => i.code)).toEqual(['BUILD_TIMEOUT']);
  });
  it('a tool that had been running for minutes when the cap fired is still the named culprit', () => {
    const s = capped(1_200_000, 1_501_000).report().issues.find((i) => i.code === 'STUCK_TOOL')!;
    expect(s.severity).toBe('error');
    expect(s.message).toMatch(/Stuck on 'bash' — in-flight 301s/);
  });
  it('the boundary: 59 s is cut off, 60 s is stuck', () => {
    expect(capped(1_442_000, 1_501_000).report().issues.find((i) => i.code === 'STUCK_TOOL')!.severity).toBe('info');
    expect(capped(1_441_000, 1_501_000).report().issues.find((i) => i.code === 'STUCK_TOOL')!.severity).toBe('error');
  });
  it('without a cap, a young in-flight tool on a failed build is still an error', () => {
    expect(capped(1_496_000, 1_501_000, false).report().issues.find((i) => i.code === 'STUCK_TOOL')!.severity).toBe('error');
  });
  it('the kill switch restores the old record', () => {
    process.env['AGENTV3_STUCK_TOOL_STOP_INFO'] = 'off';
    expect(capped(1_496_000, 1_501_000).report().issues.find((i) => i.code === 'STUCK_TOOL')!.severity).toBe('error');
  });
});
