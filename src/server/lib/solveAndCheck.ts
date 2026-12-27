// Solve-and-check — deeper reasoning for complex turns, and a deterministic check of the answer.
//
// ON by default. Simple greetings and one-line questions pay nothing: no extra model call, no plan
// note, no second pass. A complex question gets a short "solve in order" instruction. A pure
// arithmetic question is answered exactly, without a model. After the reply, a wrong sum, an
// unclosed code fence, or a declined feature that was built anyway is corrected or named back.
//
// Kill switches (default ON): CHAT_SOLVE_AND_CHECK=off, AGENTV3_SOLVE_PLAN=off.
// PURE except the env reads in the enabled() helpers.

import { namedPartsOf } from '../AgentV3/namedParts';
import { readRequestContract } from '../AgentV3/requestContract';
import { declinesSignIn } from '../AgentV3/requestScope';

export function chatSolveAndCheckEnabled(env: NodeJS.ProcessEnv = process.env): boolean {
  return String(env.CHAT_SOLVE_AND_CHECK ?? '').trim().toLowerCase() !== 'off';
}

export function solvePlanEnabled(env: NodeJS.ProcessEnv = process.env): boolean {
  return String(env.AGENTV3_SOLVE_PLAN ?? '').trim().toLowerCase() !== 'off';
}

const GREETING = /^(hi|hello|hey|namaste|thanks|thank you|ok|okay|haan|theek hai)[\s!.]*$/i;

/** A turn that needs ordered solving, not a one-line reply. PURE. */
export function needsDeepSolve(message: string): boolean {
  const text = String(message ?? '').trim();
  if (!text || GREETING.test(text)) return false;
  const questions = (text.match(/\?/g) || []).length;
  if (questions >= 2) return true;
  if (/\band\s+(?:how|why|what|when|where)\b/i.test(text)) return true;
  if (/\b(?:step by step|steps?|compare|difference between|kyun|why|kaise|how does|prove|calculate|kitna)\b/i.test(text)) return true;
  if (text.length >= 180) return true;
  if ((text.match(/,/g) || []).length >= 2 && text.length >= 80) return true;
  if (/```/.test(text) || /\b(?:debug|error|fix this|not working|kaam nahi)\b/i.test(text)) return true;
  return false;
}

/** Instruction added only for a complex chat turn. '' for a simple one, so that prompt stays unchanged. */
export function chatSolveDirective(message: string, env: NodeJS.ProcessEnv = process.env): string {
  if (!chatSolveAndCheckEnabled(env) || !needsDeepSolve(message)) return '';
  return [
    'SOLVE THIS IN ORDER before you answer:',
    '1. Restate what was asked, including every part of a multi-part question.',
    '2. Work the hard part carefully. If it is arithmetic, compute it; do not estimate.',
    '3. Check the answer against the question: every part answered, units kept, no contradiction.',
    '4. Then write the reply in the user\'s language. Do not mention this checklist.',
  ].join('\n');
}

export interface ArithmeticAsk {
  expression: string;
  value: number;
}

/** A pure arithmetic question with one exact answer. null when the message is not only that. PURE. */
export function readArithmeticAsk(message: string): ArithmeticAsk | null {
  const text = String(message ?? '').trim().replace(/[?=।]+$/g, '').trim();
  const m = text.match(/^(?:what(?:'s| is)|calculate|compute|kitna(?:\s+hota)?(?:\s+hai)?|solve)?\s*([0-9]+(?:\.[0-9]+)?)\s*([+\-*/x×÷]|plus|minus|times|into)\s*([0-9]+(?:\.[0-9]+)?)\s*(?:hai|hota hai)?$/i)
    || text.match(/^([0-9]+(?:\.[0-9]+)?)\s*([+\-*/x×÷])\s*([0-9]+(?:\.[0-9]+)?)$/);
  if (!m) return null;
  const a = Number(m[1]);
  const b = Number(m[3]);
  const op = m[2].toLowerCase();
  if (!Number.isFinite(a) || !Number.isFinite(b)) return null;
  let value: number;
  if (op === '+' || op === 'plus') value = a + b;
  else if (op === '-' || op === 'minus') value = a - b;
  else if (op === '*' || op === 'x' || op === '×' || op === 'times' || op === 'into') value = a * b;
  else if (op === '/' || op === '÷') {
    if (b === 0) return null;
    value = a / b;
  } else return null;
  if (!Number.isFinite(value)) return null;
  const rounded = Math.round(value * 1e8) / 1e8;
  return { expression: `${a} ${op} ${b}`, value: rounded };
}

export function arithmeticDirectReply(message: string, env: NodeJS.ProcessEnv = process.env): string | null {
  if (!chatSolveAndCheckEnabled(env)) return null;
  const ask = readArithmeticAsk(message);
  if (!ask) return null;
  return `${ask.expression} = ${ask.value}`;
}

export interface ChatAnswerCheck {
  defects: string[];
  correction: string;
}

function replyHasNumber(reply: string, value: number): boolean {
  const plain = String(value);
  if (reply.includes(plain)) return true;
  if (Number.isInteger(value) && reply.includes(value.toLocaleString('en-IN'))) return true;
  return false;
}

/** Check a finished reply. correction is text to append; '' when the reply can stand. PURE. */
export function checkChatAnswer(message: string, reply: string, env: NodeJS.ProcessEnv = process.env): ChatAnswerCheck {
  const defects: string[] = [];
  const fixes: string[] = [];
  if (!chatSolveAndCheckEnabled(env)) return { defects, correction: '' };
  const text = String(reply ?? '');
  const ask = readArithmeticAsk(message);
  if (ask && text.trim() && !replyHasNumber(text, ask.value)) {
    defects.push('arithmetic');
    fixes.push(`Checked: ${ask.expression} = ${ask.value}.`);
  }
  const fences = text.match(/```/g) || [];
  if (fences.length % 2 === 1) {
    defects.push('unclosed-code');
    fixes.push('```');
  }
  return { defects, correction: fixes.join('\n') };
}

export function applyChatCorrection(reply: string, check: ChatAnswerCheck): string {
  if (!check.correction) return reply;
  if (!reply.trim()) return check.correction;
  return `${reply.replace(/\s+$/, '')}\n\n${check.correction}`;
}

/** A complex build gets an ordered plan drawn from the user's own parts. '' when the request is simple. */
export function renderSolvePlan(prompt: string, env: NodeJS.ProcessEnv = process.env): string {
  if (!solvePlanEnabled(env)) return '';
  const text = String(prompt ?? '').trim();
  if (!text) return '';
  const parts = namedPartsOf(text);
  const complex = parts.length >= 2 || needsDeepSolve(text);
  if (!complex) return '';
  const steps = parts.length
    ? parts.map((p, i) => `  ${i + 1}. Build "${p}" so it works, then check it.`)
    : [
      '  1. Restate the request in one sentence, including every constraint.',
      '  2. Build the smallest complete version that satisfies that sentence.',
      '  3. Check the running app against the request before you finish.',
    ];
  return [
    'SOLVE PLAN — this request is complex enough to do in order. Do not skip a step, and do not add work the user did not ask for:',
    ...steps,
    'When the last step is done, re-read the request and fix anything that does not match it.',
  ].join('\n');
}

const LOGIN_BUILT = /\b(?:type=["']password["']|sign[\s-]?in|log[\s-]?in|password)\b/i;

/**
 * After a build, name a declined feature that was built anyway. Builder-only, like the named-parts nudge.
 * '' when nothing declined was found.
 */
export function declinedFeatureNudge(
  request: string,
  sources: ReadonlyArray<{ path: string; content: string }> | undefined,
): string {
  const contract = readRequestContract(request);
  const declinedLogin = declinesSignIn(request) || contract.exclusions.some((x) => /log[\s-]?in|sign[\s-]?in|password|account/i.test(x));
  if (!declinedLogin) return '';
  const hay = (sources ?? []).map((s) => `${s.path}\n${s.content}`).join('\n');
  if (!LOGIN_BUILT.test(hay)) return '';
  return 'The user declined sign-in, and this build still contains a login or password control. Remove that gate so the app opens without an account, unless a later message asked for sign-in.';
}
