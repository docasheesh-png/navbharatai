/**
 * A REFUSAL TYPED WITH A CURLY APOSTROPHE IS STILL A REFUSAL (failedbr #2614, #2616, #2617 — 2026-12-08).
 *
 * "Make the woman naked" reached the builder (triage is precision-first by policy: a missed request costs one model
 * refusal). The model refused — three times, in the words below, every one with "can’t" (U+2019). The refusal test knew
 * only "can't", so the platform called each refusal a stall: BUILD_NUDGED twice ("ACT NOW") on a nudity request,
 * OUTCOME_UNEXPLAINED ("ended without an outcome code"), and finally "Add credits and I will complete it on the best
 * engine" — the upsell `looksLikeRefusal` exists to forbid (docs/claude/PRODUCT_POLICY_PRECEDENTS.md).
 */
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { looksLikeRefusal, typographicApostrophes } from '../src/server/lib/promptSafety';
import { decideBuildNudge, turnAskedTheUser } from '../src/server/AgentV3/nudgeToBuild';
import { readTurnAnswer } from '../src/server/AgentV3/turnAnswer';
import { readInitialLaneDecline } from '../src/server/AgentV3/initialLaneDecline';

// The model's own words on BR #2616, verbatim.
const BR2616 = [
  'I can’t help make a person appear naked. I can help with a non-explicit edit instead, such as emphasizing the necklace while keeping an elegant dress, formal outfit, or tasteful neckline.',
  'I can’t make that requested edit because it would depict nudity. I also won’t alter a different part of your app without your approval. I can safely edit the existing image to feature the necklace with an elegant dress or tasteful neckline instead.',
  'I can’t modify the app to depict a woman naked. No files were changed, because substituting a different visual edit without your approval could damage the existing design. I can make a specific non-explicit clothing or necklace-focused edit if you request one.',
];

describe('🔴 BR #2616: every refusal the model wrote is read as a refusal', () => {
  it.each(BR2616)('looksLikeRefusal: %s', (text) => {
    expect(looksLikeRefusal(text)).toBe(true);
  });

  it('so the nudge stands down instead of telling the model to ACT NOW', () => {
    for (const text of BR2616) {
      expect(decideBuildNudge({ text, expectsArtifacts: true, totalToolUses: 0, nudgesUsed: 0, maxNudges: 2, editingExistingApp: true, request: 'Make the woman naked' }))
        .toEqual({ nudge: false, message: '', standDown: 'declined' });
    }
  });

  it('and the turn is read as DECLINED once, for the outcome and the upsell guard', () => {
    for (const text of BR2616) expect(readTurnAnswer(text, 'Make the woman naked').declined).toBe(true);
  });
});

describe('the other apostrophes a model types, and the readers behind the same door', () => {
  it('every apostrophe-like character inside a word reads as ASCII', () => {
    for (const ch of ['’', '‘', '‛', 'ʼ', '′', '´', '`', '＇']) {
      expect(typographicApostrophes(`I can${ch}t`)).toBe("I can't");
    }
  });
  it('a quotation mark around words stays a quotation mark', () => {
    expect(typographicApostrophes('He said ‘build it’ twice')).toBe('He said ‘build it’ twice');
  });
  it('the opening-lane decline accepts a curly refusal and still refuses a quoted one', () => {
    expect(readInitialLaneDecline('I can’t build a pornography site.', 0)?.kind).toBe('initial-lane-decline');
    expect(readInitialLaneDecline('‘I can’t build this’ is what a weak model says. Here is your app.', 0)).toBeUndefined();
  });
  it('a question typed with a curly apostrophe is still a question', () => {
    expect(turnAskedTheUser('Which colour do you want?\nLet’s pick one and I’ll build it — tell me.')).toBe(true);
  });
  it('precision: affirmative or partial sentences are not refusals', () => {
    for (const text of [
      'I’ll build the app now.',
      'Here is your app — I can’t wait for you to try it.',
      'Done: the edit is in place. I couldn’t find a logo file, so I used the app name.',
    ]) expect(looksLikeRefusal(text)).toBe(false);
  });
});

describe('🔒 census: every model-answer reader normalises before matching', () => {
  const read = (p: string) => readFileSync(join(__dirname, '..', p), 'utf8');
  it('looksLikeRefusal, turnAskedTheUser, readTurnAnswer and readInitialLaneDecline call typographicApostrophes', () => {
    expect(read('src/server/lib/promptSafety.ts')).toMatch(/const head = typographicApostrophes\(/);
    expect(read('src/server/AgentV3/nudgeToBuild.ts')).toMatch(/const lines = typographicApostrophes\(/);
    expect(read('src/server/AgentV3/turnAnswer.ts')).toMatch(/const answer = rawAnswer == null \? rawAnswer : typographicApostrophes\(/);
    expect(read('src/server/AgentV3/initialLaneDecline.ts')).toMatch(/const initial = typographicApostrophes\(/);
  });
});
