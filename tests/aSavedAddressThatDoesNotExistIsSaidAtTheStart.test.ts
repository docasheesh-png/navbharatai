// 🧭 A SAVED DATABASE ADDRESS THAT DOES NOT EXIST IS SAID AT THE START OF THE BUILD (Q-3797, failedbr #2621 and #2622).
//
// Both builds were wired to `https://bkikxbdmtrcleagnuknm.supabase.co`, a name that was no longer found. The credential
// probe's request threw, every throw was worded "could not check your key just now, so it was saved as you entered it",
// and that status is never shown. So the first anyone heard of it was the render check, twenty minutes in, reading the
// browser's name-not-found line as a failed render; #2621's builder wrote two probe scripts to find out for itself.
//
// "We could not reach it" and "it is not there" are different facts. The second is now told apart (the saved name is
// not found while a control name is), said to the user, filed in the report, and given to every build lane.
// Reversion: drop the `userSuppliedHost` branch in `probeCredentials` and the first test gets 'unreachable'.
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  probeCredentials, addressGoneVerdict, addressGoneKeyNames, addressGoneMessage, savedAddressGoneBuilderNote,
  LOOKUP_CONTROL_HOST, type HostLookup, type ProbeFetch,
} from '../src/server/AgentV3/credentialProbe';
import { requestNotesFor } from '../src/server/AgentV3/requestNotes';
import { recordSavedAddressGone } from '../src/server/AgentV3/buildPhases/savedAddressGone';

// The two reports' own saved address.
const SAVED = { VITE_SUPABASE_URL: 'https://bkikxbdmtrcleagnuknm.supabase.co', VITE_SUPABASE_ANON_KEY: 'anon-key-value' };
const HOST = 'bkikxbdmtrcleagnuknm.supabase.co';
/** What a real fetch does for a name that is not found. */
const throwsNotFound: ProbeFetch = async () => { throw Object.assign(new TypeError('fetch failed'), { cause: { code: 'ENOTFOUND' } }); };
const noSmtp = (async () => ({ status: 'unreachable' as const })) as never;
const lookupOf = (answers: Record<string, 'found' | 'not-found' | 'unknown'>): HostLookup => async (h) => answers[h] ?? 'unknown';

describe('the probe tells "it is not there" from "we could not reach it"', () => {
  it("the reports' address: not found while the control name is found → address-gone, said as a fact about the address", async () => {
    const v = await probeCredentials(SAVED, throwsNotFound, 5_000, noSmtp, lookupOf({ [HOST]: 'not-found', [LOOKUP_CONTROL_HOST]: 'found' }));
    expect(v).toHaveLength(1);
    expect(v[0].status).toBe('address-gone');
    expect(v[0].names).toEqual(['VITE_SUPABASE_URL', 'VITE_SUPABASE_ANON_KEY']);
    expect(v[0].message).toBe(addressGoneMessage('VITE_SUPABASE_URL'));
    expect(v[0].message).toMatch(/does not exist/);
    expect(JSON.stringify(v)).not.toContain('anon-key-value');   // never a value
    expect(JSON.stringify(v)).not.toContain(HOST);               // nor the address itself
  });

  it('the control name also fails → our network, not their address: still "could not check"', async () => {
    const v = await probeCredentials(SAVED, throwsNotFound, 5_000, noSmtp, lookupOf({ [HOST]: 'not-found', [LOOKUP_CONTROL_HOST]: 'not-found' }));
    expect(v[0].status).toBe('unreachable');
  });

  it('a temporary lookup failure or a timeout is not "not found"', async () => {
    for (const saved of ['unknown', 'found'] as const) {
      const v = await probeCredentials(SAVED, throwsNotFound, 5_000, noSmtp, lookupOf({ [HOST]: saved, [LOOKUP_CONTROL_HOST]: 'found' }));
      expect(v[0].status).toBe('unreachable');
    }
  });

  it('a lookup that throws never condemns an address', async () => {
    const boom: HostLookup = async () => { throw new Error('resolver down'); };
    expect(await addressGoneVerdict('Supabase', ['VITE_SUPABASE_URL'], `https://${HOST}/rest/v1/`, boom)).toBeNull();
    const v = await probeCredentials(SAVED, throwsNotFound, 5_000, noSmtp, boom);
    expect(v[0].status).toBe('unreachable');
  });

  it('a provider with a fixed host is never called address-gone, whatever the lookup says', async () => {
    const everythingGone: HostLookup = async (h) => (h === LOOKUP_CONTROL_HOST ? 'found' : 'not-found');
    const v = await probeCredentials({ OPENAI_API_KEY: 'sk-test-value' }, throwsNotFound, 5_000, noSmtp, everythingGone);
    expect(v[0].status).toBe('unreachable');
  });

  it('an address that answers is untouched: the lookup is never asked', async () => {
    let asked = 0;
    const counting: HostLookup = async () => { asked++; return 'not-found'; };
    const v = await probeCredentials(SAVED, async () => ({ status: 200, ok: true }), 5_000, noSmtp, counting);
    expect(v[0].status).toBe('working');
    expect(asked).toBe(0);
  });

  it('the kill switch restores "could not check"', async () => {
    process.env.AGENTV3_SAVED_ADDRESS_CHECK = 'off';
    try {
      const v = await probeCredentials(SAVED, throwsNotFound, 5_000, noSmtp, lookupOf({ [HOST]: 'not-found', [LOOKUP_CONTROL_HOST]: 'found' }));
      expect(v[0].status).toBe('unreachable');
    } finally { delete process.env.AGENTV3_SAVED_ADDRESS_CHECK; }
  });
});

describe('it is filed once and every build lane is told before it writes', () => {
  const gone = [{ names: ['VITE_SUPABASE_URL', 'VITE_SUPABASE_ANON_KEY'], provider: 'Supabase', status: 'address-gone' as const, message: 'm' }];
  const base = { prompt: 'add an election section', planningText: 'add an election section', newBuild: false, editing: true, importTurn: false, framework: 'react-vite' };

  it('the report line is a fact about the saved address, never an app blocker', () => {
    const rows: Array<Record<string, unknown>> = [];
    const names = recordSavedAddressGone({ record: (r) => { rows.push(r); } }, gone);
    expect(names).toEqual(['VITE_SUPABASE_ANON_KEY', 'VITE_SUPABASE_URL']);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ code: 'SAVED_DATABASE_ADDRESS_GONE', severity: 'warning', autoResolved: true, phase: 'plan' });
    expect(recordSavedAddressGone({ record: () => { throw new Error('x'); } }, gone)).toEqual(names);   // never throws
    expect(recordSavedAddressGone({ record: (r) => { rows.push(r); } }, [{ ...gone[0], status: 'working' as const }])).toEqual([]);
    expect(rows).toHaveLength(1);
  });

  it('the builder note reaches new builds, edits and imports; nothing is added when nothing is gone', () => {
    const note = savedAddressGoneBuilderNote(addressGoneKeyNames(gone));
    expect(note).toMatch(/DOES NOT EXIST \(VITE_SUPABASE_ANON_KEY, VITE_SUPABASE_URL\)/);
    expect(note).toMatch(/do not run commands or write scripts to test it/);
    expect(note).toMatch(/in red/);
    for (const turn of [base, { ...base, newBuild: true, editing: false }, { ...base, importTurn: true }]) {
      const r = requestNotesFor({ ...turn, savedAddressGoneKeys: addressGoneKeyNames(gone) });
      expect(r.notes.find((n) => n.code === 'saved-address-gone')?.text).toBe(note);
    }
    expect(savedAddressGoneBuilderNote([])).toBe('');
    expect(requestNotesFor({ ...base, savedAddressGoneKeys: [] }).text).toBe(requestNotesFor(base).text);
  });

  it('wiring: the probe runs before the notes, the dispatcher says it unfiltered, the route files it and passes it on', () => {
    const route = readFileSync(join(process.cwd(), 'src/server/routes/agentv3.ts'), 'utf8');
    const probeAt = route.indexOf("dispatcher.ensureUserSecretsEnvFile(ALWAYS_WRITE_SECRETS)");
    const notesAt = route.indexOf('savedAddressGoneKeys: recordSavedAddressGone(buildDiag, dispatcher.savedAddressGoneVerdicts()),');
    expect(probeAt).toBeGreaterThan(0);
    expect(notesAt).toBeGreaterThan(probeAt);
    const dispatcher = readFileSync(join(process.cwd(), 'src/server/AgentV3/ToolDispatcher.ts'), 'utf8');
    expect(dispatcher).toContain("this.savedAddressGone = probed.filter((p) => p.status === 'address-gone');");
    expect(dispatcher).toMatch(/for \(const p of this\.savedAddressGone\) this\.events\?\.emit\(\{ type: 'narration'/);
    const screen = readFileSync(join(process.cwd(), 'src/components/SecretManager.tsx'), 'utf8');
    expect(screen).toContain("verdict.status === 'address-gone'");
  });
});
