import { describe, expect, it } from 'vitest';
import { readRequestContract, renderRequestContract, requestContractIsEmpty } from './requestContract';
import { requestNotesFor } from './requestNotes';

describe('readRequestContract — the user\'s own constraints', () => {
  it('an ordinary todo request names no constraint', () => {
    expect(requestContractIsEmpty(readRequestContract('a todo app'))).toBe(true);
    expect(renderRequestContract('a todo app')).toBe('');
  });

  it('reads Hinglish and English exclusions', () => {
    expect(readRequestContract('todo app banao bina login').exclusions).toContain('login');
    expect(readRequestContract('notes app without ads').exclusions).toContain('ads');
    expect(readRequestContract('login nahi chahiye, ek calculator banao').exclusions).toContain('login');
  });

  it('reads Devanagari exclusions without using \\b', () => {
    expect(readRequestContract('ऐप बनाओ बिना लॉगिन').exclusions.some((x) => x.includes('लॉगिन'))).toBe(true);
  });

  it('reads only / sirf and a small-scope Hindi order', () => {
    expect(readRequestContract('sirf calculator banao').only[0]).toMatch(/calculator/);
    expect(readRequestContract('simple rakhna, ek notes app').smallScope).toBe(true);
    expect(readRequestContract('zyada features mat, todo app').smallScope).toBe(true);
  });

  it('a follow-up that points at this app is marked', () => {
    expect(readRequestContract('usme login add karo').followUp).toBe(true);
    expect(readRequestContract('make the header blue').followUp).toBe(false);
    expect(readRequestContract('ek game banao jismein 3D ho aur usmein ham chala sake').followUp).toBe(false);
  });

  it('the kill switch restores the old empty note', () => {
    expect(renderRequestContract('todo app bina login', { AGENTV3_REQUEST_CONTRACT: 'off' })).toBe('');
  });
});

describe('the contract is a request note every lane reads', () => {
  const notes = (prompt: string, extra: Record<string, unknown> = {}) => requestNotesFor({
    prompt, planningText: prompt, newBuild: true, editing: false, importTurn: false, framework: 'vite-react', ...extra,
  });

  it('a plain todo app still earns only the no-login scope note', () => {
    expect(notes('a todo app').notes.filter((n) => n.text.trim()).map((n) => n.code)).toEqual(['request-scope']);
  });

  it('bina login adds the contract beside the scope note', () => {
    const r = notes('todo app banao bina login');
    expect(r.notes.find((n) => n.code === 'request-contract')?.text).toContain('login');
    expect(r.text).toContain('THE USER\'S OWN CONSTRAINTS');
  });

  it('an edit that names no constraint still leaves the prompt untouched', () => {
    const r = notes('make the header blue', { newBuild: false, editing: true });
    expect(r.text).toBe('');
  });
});
