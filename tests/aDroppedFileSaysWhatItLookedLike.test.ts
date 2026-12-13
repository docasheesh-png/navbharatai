// Build report #2619 (Q-3811): "src/index.css was not closed after a truncated generation (1 continuation attempt(s),
// 1 successful)" — after a continuation that ended normally. Finished-but-unmarked and cut-mid-rule read the same in the
// report, because the text was discarded unmeasured. The report now carries the tail's measured shape.
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { continueFastLaneGeneration, droppedTailShape } from '../src/server/AgentV3/FastLaneContinuation';

const reply = (text: string, stopReason: string) => ({ text, stopReason, billedAs: { provider: 'p', model: 'm', outputTokens: 1 } });

describe('a discarded file block says what it looked like (#2619)', () => {
  it('tells a finished-looking stylesheet from one cut mid-rule', () => {
    expect(droppedTailShape('<<<FILE src/index.css>>>\nbody { margin: 0; }\n.a { color: red; }\n', 'end_turn'))
      .toBe('38 chars, 2 line(s), last call ended "end_turn", braces balanced, ends on a closing brace');
    expect(droppedTailShape('<<<FILE src/index.css>>>\nbody { margin: 0; }\n.a { color: re', 'max_tokens'))
      .toMatch(/last call ended "max_tokens", 1 brace\(s\) left open, ends on a word or sentence/);
  });

  it('never carries the content itself', () => {
    expect(droppedTailShape('<<<FILE a.ts>>>\nconst secretName = "value";', 'end_turn')).not.toMatch(/secretName|value/);
  });

  it('the #2619 shape: first call cut, one continuation ends normally, no end marker — dropped, with its shape', async () => {
    const first = reply('<<<FILE src/main.tsx>>>\nexport {};\n<<<ENDFILE>>>\n<<<FILE src/index.css>>>\nbody { margin: 0; }\n.timer { displ', 'max_tokens');
    const out = await continueFastLaneGeneration(first, { generate: async () => reply('ay: flex; }\n.todo { padding: 4px; }\n', 'end_turn') });
    expect(out.dropped?.path).toBe('src/index.css');
    expect(out.droppedShape).toMatch(/last call ended "end_turn", braces balanced, ends on a closing brace/);
    expect(out.text).not.toContain('index.css');
  });

  it('nothing dropped, no shape', async () => {
    const out = await continueFastLaneGeneration(reply('<<<FILE a.css>>>\nbody{}\n<<<ENDFILE>>>', 'end_turn'), { generate: async () => reply('', 'end_turn') });
    expect(out.dropped).toBeNull();
    expect(out.droppedShape).toBeNull();
  });

  it('the build route puts the shape on the dropped-file finding', () => {
    expect(readFileSync('src/server/routes/agentv3.ts', 'utf8')).toContain('detail: `discarded tail: ${generation.droppedShape}`');
  });
});
