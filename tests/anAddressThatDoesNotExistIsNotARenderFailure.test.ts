// failedbr #2622 (2026-12-08): an election section was added to a doctors' app. The builder finished at +1074 s with a
// typechecked, rendering app. The render check then read two console lines about the user's own Supabase address, which
// has no DNS record, filed the app PREVIEW_NOT_RENDERED and handed it to a repair that ran into the 25-minute cap:
// gate RED, "NOT ready to use". CLASS: a fact about something outside the app recorded as a fact about the app.
import { describe, it, expect, afterEach } from 'vitest';
import { readFileSync } from 'node:fs';
import {
  isUnreachableOutsideHost, splitUnreachableHosts, withoutUnreachableOutsideHosts, judgeRenderConsole,
  unreachableHostUserNote, hostInConsoleLine,
} from '../src/server/AgentV3/renderCheckConsole';

// The report's own two lines, as the render check read them.
const NAMED = 'https://bkikxbdmtrcleagnuknm.supabase.co/rest/v1/profiles?select=id&limit=1 — net::ERR_NAME_NOT_RESOLVED';
const ECHO = 'Failed to load resource: net::ERR_NAME_NOT_RESOLVED';
const CRASH = "Uncaught TypeError: Cannot read properties of undefined (reading 'map')";

describe('an outside address that cannot be found does not judge a render', () => {
  afterEach(() => { delete process.env['AGENTV3_OUTSIDE_HOST_IGNORE']; });

  it('the report: both lines leave the verdict, and the host is named', () => {
    const r = splitUnreachableHosts([NAMED, ECHO]);
    expect(r.kept).toEqual([]);
    expect(r.hosts).toEqual(['bkikxbdmtrcleagnuknm.supabase.co']);
    expect(hostInConsoleLine(NAMED)).toBe('bkikxbdmtrcleagnuknm.supabase.co');
  });

  it('a real defect beside them still counts, in order', () => {
    expect(splitUnreachableHosts([NAMED, CRASH, ECHO]).kept).toEqual([CRASH]);
  });

  it('everything the app could have caused stays evidence', () => {
    for (const real of [
      'http://localhost:3001/api/users — net::ERR_CONNECTION_REFUSED',           // the app's own server is down
      'http://localhost:3001/api/users — net::ERR_NAME_NOT_RESOLVED',            // inside host
      'https://5173-abc.e2b.app/api/users — net::ERR_NAME_NOT_RESOLVED',         // the preview's own host
      'https://cdn.example.com/lib/app.js — net::ERR_NAME_NOT_RESOLVED',         // a code module the page needs
      'https://cdn.example.com/theme.css — net::ERR_NAME_NOT_RESOLVED',          // its stylesheet
      'https://api.example.com/x — net::ERR_FAILED',                             // CORS or a blocked request
      'https://api.example.com/x — net::ERR_CONNECTION_REFUSED',                 // the host exists and refused
      'HTTP 500 from https://api.example.com/x',
      'Failed to load resource: the server responded with a status of 500 (Internal Server Error)',
      CRASH,
    ]) expect(isUnreachableOutsideHost(real), real).toBe(false);
  });

  it('the URL-less echo alone proves nothing and is kept', () => {
    expect(splitUnreachableHosts([ECHO])).toEqual({ kept: [ECHO], unreachable: [], hosts: [] });
  });

  it('has a no-deploy off switch and survives bad input', () => {
    process.env['AGENTV3_OUTSIDE_HOST_IGNORE'] = 'off';
    expect(splitUnreachableHosts([NAMED, ECHO]).kept).toEqual([NAMED, ECHO]);
    delete process.env['AGENTV3_OUTSIDE_HOST_IGNORE'];
    expect(splitUnreachableHosts(undefined as unknown as string[])).toEqual({ kept: [], unreachable: [], hosts: [] });
    expect(isUnreachableOutsideHost(undefined)).toBe(false);
  });

  it('the runtime auto-fix loop gets the same rule for its error objects', () => {
    const errs = [{ t: 1, kind: 'requestfailed', text: NAMED }, { t: 2, kind: 'pageerror', text: CRASH }, { t: 3, kind: 'console', text: ECHO }];
    expect(withoutUnreachableOutsideHosts(errs).map((e) => e.text)).toEqual([CRASH]);
    expect(withoutUnreachableOutsideHosts([{ text: CRASH }])).toEqual([{ text: CRASH }]);
  });
});

describe('the one judgement of a render check\'s console', () => {
  it('the report: nothing is left to judge the render, and the user is told the address once', () => {
    const noted = new Set<string>();
    const first = judgeRenderConsole([NAMED, ECHO], noted);
    expect(first.kept).toEqual([]);
    expect(first.notes.map((n) => n.code)).toEqual(['PREVIEW_OUTSIDE_HOST_UNREACHABLE']);
    expect(first.notes[0].tellUser).toContain('bkikxbdmtrcleagnuknm.supabase.co');
    expect(first.notes[0].tellUser).toContain('Keys & Secrets');
    // A second check of the same build drops the lines again and says nothing twice.
    const second = judgeRenderConsole([NAMED, ECHO], noted);
    expect(second.kept).toEqual([]);
    expect(second.notes).toEqual([]);
  });

  it('keeps the two older exclusions, each noted once, and never tells the user about those', () => {
    const noted = new Set<string>();
    const j = judgeRenderConsole([
      'Failed to load resource: the server responded with a status of 401 (Unauthorized)',
      'Failed to load resource: the server responded with a status of 404 (Not Found)',
      CRASH,
    ], noted);
    expect(j.kept).toEqual([CRASH]);
    expect(j.notes.map((n) => n.code).sort()).toEqual(['PREVIEW_ASSET_404_IGNORED', 'PREVIEW_AUTH_REFUSAL_IGNORED']);
    expect(j.notes.every((n) => !n.tellUser)).toBe(true);
  });

  it('the user note names no vendor of ours and is empty without a host', () => {
    expect(unreachableHostUserNote([])).toBe('');
    expect(unreachableHostUserNote(['a.example.com'])).toMatch(/cannot be found: a\.example\.com/);
  });
});

// THE CLASS, not the instance: every reader that can start a repair from the console goes through the rule.
describe('wiring — source guard', () => {
  const route = readFileSync('src/server/routes/agentv3.ts', 'utf8');

  it('the render checks read through the one judgement, and the user note is emitted', () => {
    expect(route).toMatch(/const judged = judgeRenderConsole\(lines, consoleExclusionsNoted\)/);
    expect(route).toMatch(/if \(n\.tellUser\) events\.emit\(/);
  });

  it('the runtime auto-fix loop reads through it at all three of its reads', () => {
    // Before the repair, after it (the count a repair is judged by) and the final verdict. The first version of this
    // fix missed the middle one: the baseline dropped the line and the after-count kept it, so a good repair could be
    // judged to have added an error and be reverted (review of #4736).
    expect(route.match(/withoutUnreachableOutsideHosts\(filterActionableErrors\(/g)?.length).toBe(3);
    // CENSUS: inside the loop, no read of the console goes around it. A fourth read added bare fails here.
    const start = route.indexOf('let runtimeServerRestarted = false;');
    const end = route.indexOf('consoleReads.note({ captured: isAppConsoleCapture(fin,');
    expect(start).toBeGreaterThan(0);
    expect(end).toBeGreaterThan(start);
    const bare = route.slice(start, end).match(/(?<!withoutUnreachableOutsideHosts\()filterActionableErrors\(/g) ?? [];
    expect(bare).toEqual([]);
  });
});
