// 🔑 A BLOCKED `.env` READ ANSWERS WHAT IT WAS ASKING — KEY NAMES, NEVER VALUES (failedbr #2271, 2026-11-20).
//
// The builder ran `cat .env 2>/dev/null || echo "no .env" && cat .env.example` twice to learn which keys the app had.
// Both were refused ("reads a .env secrets file") with nothing it could act on, and the turns went to rediscovering it.
// The refusal stands and no value is shown; the block now lists the saved key NAMES and points at .env.example.
// Reversion: drop `+ envReadBlockedRemedy(…)` from the HIGH-risk block message and the dispatcher test fails.

import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { envReadBlockedRemedy, savedKeyNamesBuilderNote, printableKeyNames, MAX_SAVED_KEY_NAMES_IN_NOTE } from '../src/server/AgentV3/CommandGovernance';
import { requestNotesFor } from '../src/server/AgentV3/requestNotes';
import { ToolDispatcher, type ActuatorPort } from '../src/server/AgentV3/ToolDispatcher';
import { WorkspaceState } from '../src/server/AgentV3/WorkspaceState';
import { AgentEventStream } from '../src/server/AgentV3/AgentEventStream';

class MemActuator implements ActuatorPort {
  commands: string[] = [];
  async readFile(): Promise<string> { throw new Error('ENOENT'); }
  async writeFile(): Promise<void> {}
  async listFiles(): Promise<string[]> { return []; }
  async runCommand(_w: string, c: string) { this.commands.push(c); return { exitCode: 0, stdout: '', stderr: '' }; }
}

describe("#2271's command: still refused, now with the key names", () => {
  it('names the saved keys, shows no value, and never runs the read', async () => {
    const stream = new AgentEventStream();
    const act = new MemActuator();
    const d = new ToolDispatcher(act, 'ws-env-read', new WorkspaceState(stream), stream);
    d.setUserSecrets({ VITE_SUPABASE_URL: 'https://secret-project.supabase.co', VITE_SUPABASE_ANON_KEY: 'eyJsecretvalue' });
    const r = await d.dispatch({ id: 'b1', name: 'bash', input: { command: 'cat .env 2>/dev/null || echo "no .env" && cat .env.example' } });
    const text = `${r.content}`;
    expect(text).toMatch(/GOVERNANCE BLOCKED/);
    expect(text).toContain('VITE_SUPABASE_ANON_KEY, VITE_SUPABASE_URL');
    expect(text).not.toContain('secret-project');
    expect(text).not.toContain('eyJsecretvalue');
    expect(act.commands.some((c) => /cat \.env/.test(c))).toBe(false);
  });
});

describe('the remedy', () => {
  it('says "none yet" when nothing is saved', () => {
    expect(envReadBlockedRemedy(['reads a .env secrets file (exposes stored keys)'], [])).toMatch(/none yet/);
  });
  it('is empty for any other block', () => {
    expect(envReadBlockedRemedy(['runs with elevated privileges (sudo)'], ['A'])).toBe('');
  });
});

// 🔑 THE NAMES ARE GIVEN BEFORE THE BUILDER ASKS (failedbr #2622, Q-3791).
//
// The refusal above is the heal. In #2622 it fired twice in one build: `cat src/lib/supabase.ts; echo '--- env keys
// (names only):'; sed … .env` in the build lane, and `ls -la .env*; c…` in the repair lane fifteen minutes
// later. The builder was asking, in so many words, for names only — and there was no way to be told except by being
// refused. Every lane now reads the names in the request notes. Reversion: drop the `saved-keys` note and these fail.
describe('the saved key names reach the builder before it asks (Q-3791)', () => {
  const base = { prompt: 'add an election section', planningText: 'add an election section', newBuild: false, editing: true, importTurn: false, framework: 'react-vite' };

  it('lists the names, in every kind of turn, and never a value', () => {
    const note = savedKeyNamesBuilderNote(['VITE_SUPABASE_URL', 'VITE_SUPABASE_ANON_KEY']);
    expect(note).toContain('VITE_SUPABASE_ANON_KEY, VITE_SUPABASE_URL');
    expect(note).toMatch(/cannot read/);
    for (const turn of [base, { ...base, newBuild: true, editing: false }, { ...base, importTurn: true }]) {
      const r = requestNotesFor({ ...turn, savedKeyNames: ['VITE_SUPABASE_URL', 'VITE_SUPABASE_ANON_KEY'] });
      expect(r.notes.find((n) => n.code === 'saved-keys')?.text).toBe(note);
      expect(r.text).toContain('VITE_SUPABASE_ANON_KEY, VITE_SUPABASE_URL');
    }
  });

  it('adds nothing when the app has no saved key, so that prompt is unchanged', () => {
    expect(savedKeyNamesBuilderNote([])).toBe('');
    const without = requestNotesFor(base);
    const empty = requestNotesFor({ ...base, savedKeyNames: [] });
    expect(empty.text).toBe(without.text);
  });

  it('prints only things shaped like a key name, and summarises a very large vault', () => {
    const odd = savedKeyNamesBuilderNote(['GOOD_KEY', 'postgres://user:pw@host/db', 'has space', 'GOOD_KEY']);
    expect(odd).toContain('names only): GOOD_KEY.');
    expect(odd).not.toContain('postgres');
    const many = Array.from({ length: MAX_SAVED_KEY_NAMES_IN_NOTE + 7 }, (_, i) => `KEY_${String(i).padStart(3, '0')}`);
    expect(savedKeyNamesBuilderNote(many)).toContain('and 7 more');
  });

  it('the block and the note print the same names (one helper)', () => {
    const names = ['B_KEY', 'A_KEY', 'bad value'];
    expect(printableKeyNames(names)).toEqual(['A_KEY', 'B_KEY']);
    expect(envReadBlockedRemedy(['reads a .env secrets file (exposes stored keys)'], names)).toContain('A_KEY, B_KEY');
  });

  it('the route hands the notes the names of the keys this app was given, without the internal marker', () => {
    const route = readFileSync(join(process.cwd(), 'src/server/routes/agentv3.ts'), 'utf8');
    expect(route).toContain('savedKeyNames: Object.keys(vaultSecrets).filter((k) => k !== DB_PROVIDER_MARKER),');
  });
});

// 🕳 Q-3795 (failedbr #2621). One minute after `cat .env | sed …` was refused, the same file was read through
// `node -e` and the command exited 0. The rule named shell readers only. Reversion: drop the INTERPRETER_DOTENV_READ
// rule from the list and the "refused" cases below run.
describe('the same read through an interpreter is the same read (Q-3795)', () => {
  const refused = [
    // The report's own command shape.
    `node -e 'const fs=require("fs"); console.log(fs.readFileSync(".env","utf8").split("\\n").map(l=>l.split("=")[0]).join("\\n"))'`,
    `node -p "require('fs').readFileSync('.env.local','utf8')"`,
    `cd app && node --eval "import('node:fs').then(f=>console.log(f.readFileSync('./.env').toString()))"`,
    `python3 -c "print(open('.env').read())"`,
    `python -c 'import pathlib; print(pathlib.Path(".env").read_text())'`,
    `ruby -e 'puts File.read(".env")'`,
    `php -r 'echo file_get_contents(".env");'`,
    `bun -e 'console.log(await Bun.file(".env.production").text())'`,
    `deno eval 'console.log(Deno.readTextFileSync(".env"))'`,
  ];
  const allowed = [
    `node -e "console.log(process.env.VITE_SUPABASE_URL ? 'set' : 'missing')"`,
    `node -e "require('dotenv').config(); console.log(Object.keys(process.env).length)"`,
    `node -e 'console.log(require("fs").readFileSync(".env.example","utf8"))'`,
    `python3 -c "print(open('.env.example').read())"`,
    `node -e 'console.log(require("fs").readFileSync("package.json","utf8").length)'`,
    `node server.js`,
    `python3 -c "import os; print(os.environ.get('PORT'))"`,
    `node -e "console.log(require('fs').existsSync('.env'))"`,
  ];
  it.each(refused)('refused: %s', async (command) => {
    const { classifyCommandRisk } = await import('../src/server/AgentV3/CommandGovernance');
    const risk = classifyCommandRisk(command);
    expect(risk.level).toBe('high');
    expect(envReadBlockedRemedy(risk.reasons, ['A_KEY'])).toContain('A_KEY');
  });
  it.each(allowed)('allowed: %s', async (command) => {
    const { classifyCommandRisk } = await import('../src/server/AgentV3/CommandGovernance');
    expect(classifyCommandRisk(command).reasons.some((r) => /\.env secrets file/.test(r))).toBe(false);
  });
  it('the refusal never runs the read and shows no value', async () => {
    const stream = new AgentEventStream();
    const act = new MemActuator();
    const d = new ToolDispatcher(act, 'ws-env-node', new WorkspaceState(stream), stream);
    d.setUserSecrets({ VITE_SUPABASE_URL: 'https://secret-project.supabase.co' });
    const r = await d.dispatch({ id: 'b1', name: 'bash', input: { command: refused[0] } });
    expect(`${r.content}`).toMatch(/GOVERNANCE BLOCKED/);
    expect(`${r.content}`).toContain('VITE_SUPABASE_URL');
    expect(`${r.content}`).not.toContain('secret-project');
    expect(act.commands).toEqual([]);
  });
});
