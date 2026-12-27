import { describe, expect, it } from 'vitest';
import {
  arithmeticDirectReply, chatSolveDirective, checkChatAnswer, declinedFeatureNudge,
  needsDeepSolve, readArithmeticAsk, renderSolvePlan, applyChatCorrection,
} from './solveAndCheck';
import { requestNotesFor } from '../AgentV3/requestNotes';

describe('simple turns stay cheap', () => {
  it('a greeting and a one-line question do not get a solve directive', () => {
    expect(needsDeepSolve('namaste')).toBe(false);
    expect(chatSolveDirective('what is React?')).toBe('');
    expect(chatSolveDirective('hi')).toBe('');
  });

  it('a plain todo build gets no solve plan', () => {
    expect(renderSolvePlan('a todo app')).toBe('');
    const notes = requestNotesFor({
      prompt: 'a todo app', planningText: 'a todo app', newBuild: true, editing: false, importTurn: false, framework: 'vite-react',
    });
    expect(notes.notes.filter((n) => n.text.trim()).map((n) => n.code)).toEqual(['request-scope']);
  });
});

describe('complex turns are solved in order', () => {
  it('a multi-part or step-by-step question gets the checklist', () => {
    expect(needsDeepSolve('what is GST, and how do I file it?')).toBe(true);
    expect(chatSolveDirective('explain step by step how UPI settlement works')).toContain('SOLVE THIS IN ORDER');
  });

  it('a multi-part app request gets a plan from the user\'s own parts', () => {
    const plan = renderSolvePlan('ek dukaan app banao jisme billing, stock, barcode scanner, udhaar khata, gst invoice aur whatsapp share ho');
    expect(plan).toContain('SOLVE PLAN');
    expect(plan).toMatch(/billing|stock|udhaar/);
  });
});

describe('answers are checked and corrected', () => {
  it('answers a pure sum without a model', () => {
    expect(readArithmeticAsk('what is 12 * 7?')).toEqual({ expression: '12 * 7', value: 84 });
    expect(arithmeticDirectReply('12+8')).toBe('12 + 8 = 20');
    expect(arithmeticDirectReply('what is React?')).toBeNull();
  });

  it('corrects a wrong sum and closes an unclosed code fence', () => {
    const wrong = checkChatAnswer('what is 12 * 7?', '12 times 7 is 74');
    expect(wrong.defects).toContain('arithmetic');
    expect(applyChatCorrection('12 times 7 is 74', wrong)).toContain('= 84');
    const fence = checkChatAnswer('write a function', '```js\nconst x = 1;');
    expect(fence.defects).toContain('unclosed-code');
    expect(applyChatCorrection('```js\nconst x = 1;', fence).endsWith('```')).toBe(true);
  });

  it('names a login the user declined', () => {
    const nudge = declinedFeatureNudge('calculator banao, login nahi chahiye', [
      { path: 'src/App.tsx', content: 'return <input type="password" />' },
    ]);
    expect(nudge).toMatch(/declined sign-in/);
    expect(declinedFeatureNudge('calculator banao, login nahi chahiye', [
      { path: 'src/App.tsx', content: 'return <div>2+2</div>' },
    ])).toBe('');
  });

  it('the kill switch restores the old path', () => {
    expect(chatSolveDirective('explain step by step how UPI works', { CHAT_SOLVE_AND_CHECK: 'off' })).toBe('');
    expect(arithmeticDirectReply('12*7', { CHAT_SOLVE_AND_CHECK: 'off' })).toBeNull();
    expect(renderSolvePlan('dukaan app banao jisme billing, stock aur udhaar khata ho', { AGENTV3_SOLVE_PLAN: 'off' })).toBe('');
  });
});
