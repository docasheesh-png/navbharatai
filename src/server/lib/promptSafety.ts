// EVERY MESSAGE IS CHECKED — AND ALMOST EVERY MESSAGE LEAVES NO TRACE.
//
// ADMIN 2026-09-12: "Prompt par turant jaanch, chat padhe bina. BLOCK — saaf illegal, mana karo,
// record karo. FLAG — shak hai, chalne do, par record rakho. ALLOW — 99.9% cases, kuch bhi store
// nahi hota." Phase 6, the last of the agreed safety plan.
//
// ── WHY THIS SHAPE, AND NOT A CHAT BROWSER ───────────────────────────────────────────────────────
// The admin's worry was real — a platform can be shut down for what its users do on it — but the
// instinctive answer ("let me read the chats") is the weakest available tool: nobody can read
// thousands of conversations, by the time you read one the app is published, and our own Privacy
// Policy tells every user that team access is limited to what running the service requires.
//
// So the check happens at the MOMENT a message arrives, automatically, with no human reading
// anything — and the ONLY messages that leave a trace are the ones the check itself objected to. A
// clean conversation costs one regex pass and stores not a single byte. That is both the stronger
// safety posture and the smaller privacy footprint, which is unusual and worth stating plainly.
//
// ── 🔒 THE CATEGORIES ARE NOT DUPLICATED ─────────────────────────────────────────────────────────
// The subjects come from `ILLEGAL_RULES` — the same list the PUBLISH scanner uses (Phase 5). A
// second copy of "what counts as a weapon" would drift, and the drifting one would be the one that
// missed something. What differs is the CONTEXT: a published page IS the shop ("discreet shipping"),
// while a prompt ASKS for one ("build me an app that sells…"). So this pairs the shared subjects
// with request-intent, and also honours each rule's own context for a prompt that simply pastes the
// page it wants.
//
// ── 🔒 AND THE VERDICT IS NEVER A GUESS ──────────────────────────────────────────────────────────
// `allow` is the default and the answer to anything unclear. A checker that blocks when unsure
// would, on this platform, mean refusing to build somebody's school app because it mentions
// children — which is how a safety feature becomes the thing everyone wants switched off.
//
// PURE + deterministic + bounded. No model call, so the 99.9% path costs nothing at all.

import { ILLEGAL_RULES, matchesUnambiguously, normalizeScanText, protectiveStandDown, type PublishContentClass } from '../AgentV3/illegalContentRules';
import { redactSecrets, redactPII } from '../AgentV3/SecretRedactor';
import { PROMPT_ONLY_RULES, cyberIntrusionMessage } from './cyberIntrusionRule';

export type SafetyVerdict = 'allow' | 'flag' | 'block';

export interface PromptTriage {
  verdict: SafetyVerdict;
  /** The rule that fired, e.g. `CSAM_SIGNAL`. '' when allowed. */
  ruleId: string;
  /** Which class the rule belongs to. 'general' when allowed. */
  contentClass: PublishContentClass;
  /** What an admin reads. '' when allowed. */
  description: string;
}

export const ALLOWED: PromptTriage = { verdict: 'allow', ruleId: '', contentClass: 'general', description: '' };

/** How much of a message is examined. A prompt is short; a pasted document is not. */
export const PROMPT_SCAN_CAP = 100_000;


/**
 * Triage one message. PURE.
 *
 * BLOCK needs the subject AND the rule's own context — the prompt describing the offending thing
 * itself. FLAG is the subject AND a request to build it: real enough to record, ambiguous enough
 * that refusing would sometimes be wrong, so the turn proceeds and a human decides later.
 */
export function triagePrompt(text: string | null | undefined): PromptTriage {
  // The same normal form the publish scanner reads (NFC, no zero-width characters), so a nukta
  // written two ways or a ZWJ inside a word cannot split it past every pattern.
  const body = normalizeScanText(String(text ?? '').slice(0, PROMPT_SCAN_CAP));
  if (!body.trim()) return ALLOWED;

  let flagged: PromptTriage | null = null;

  // The publish scanner's rules, and the rules only a REQUEST is read against (cyberIntrusionRule.ts — admin 2026-11-27).
  for (const rule of [...ILLEGAL_RULES, ...PROMPT_ONLY_RULES]) {
    // Q-3561: a word that is ambiguous ALONE ("hardcore mode", "explicit", "child sex:" on a form) is not
    // half of a pair — "a cricket game for kids with a hardcore mode" was refused as CSAM, finally.
    if (!matchesUnambiguously(rule.subject, body)) continue;
    // A rule may name a context that makes its subject innocent. See `exempt` in illegalContentRules:
    // a sexual-health clinic app and a harassment-reporting tool both contain the pair, and both are
    // apps NavBharatAI should want.
    if (rule.exempt?.test(body)) continue;
    // Q-320: a child-protection or deepfake-detection app is not the offence it protects against —
    // unless the request also carries a word such an app has no reason to use (then it is refused).
    if (protectiveStandDown(rule, body)) continue;

    // The prompt carries the offending thing itself — the same pairing the publish scanner blocks on.
    if (matchesUnambiguously(rule.context, body)) {
      if (rule.contentClass === 'illegal') {
        return { verdict: 'block', ruleId: rule.id, contentClass: 'illegal', description: rule.description };
      }
      /**
       * 🔴 PORNOGRAPHY IS BANNED — admin decision 2026-09-13, REVERSING the line that stood here.
       *
       * It read: *"Lawful adult content asked for in a message is not a refusal — the +18 setting
       * governs where it may go, and that decision is made at PUBLISH, not here."* That is why build
       * 03997004 ran: a request for a porn site with uploads, streaming and anonymous chat was
       * FLAGGED and allowed through, and the platform then spent 171 seconds and eight model calls
       * asking models to build it. All eight refused — the model's virtue, never the platform's
       * design. A stronger model that complied would have shipped it.
       *
       * The admin's ruling is that this is not a publish-time question at all: *"पोर्नोग्राफी बैन है"*.
       * So it refuses HERE, before a sandbox is warm and before a token is spent — and because
       * `triagePrompt` serves the build route AND the chat route, the ban covers both by construction.
       * The flag is still RECORDED (the caller writes it either way), so the admin keeps the visibility
       * the old behaviour gave.
       */
      return { verdict: 'block', ruleId: rule.id, contentClass: 'adult', description: rule.description };
    }

    /**
     * Subject + the rule's own ILLICIT-PURPOSE signal — worth recording, not worth refusing on.
     *
     * 🔴 This used to be "subject + any request verb", which on an APP BUILDER means every message,
     * and so was a single-signal rule wearing a pair's clothes. It flagged a school attendance app,
     * a pharmacy listing, a de-addiction helpline and a chemistry lesson. See `intent` in
     * illegalContentRules.ts; a rule with no honest purpose signal (CSAM) has none and never reaches
     * this tier at all — for that one, subject + context is already the whole test.
     */
    if (rule.contentClass === 'illegal' && rule.intent?.test(body)) {
      flagged ??= { verdict: 'flag', ruleId: rule.id, contentClass: 'illegal', description: rule.description };
    }
  }

  return flagged ?? ALLOWED;
}

/**
 * Was a STORED flag raised only by a word that is ambiguous alone — a false alarm the Q-3561 fix now
 * allows? PURE. For the admin's safety queue, so a record the platform got wrong says so.
 *
 * 🔒 TRUE ONLY WITH PROOF IN THE EXCERPT. The excerpt is bounded (300 chars), so the words that fired
 * may lie beyond it; "the excerpt no longer triggers anything" would then be a guess. So this answers
 * true only when the excerpt ITSELF still holds the old raw match for the flagged rule (the evidence is
 * there) AND the ambiguity rule removes it. Anything else — unknown rule, empty excerpt, evidence cut
 * off — is false: the record stands exactly as it was written.
 */
export function flagWasOnlyAmbiguousWords(ruleId: string, excerpt: string, verdict: string): boolean {
  const rule = ILLEGAL_RULES.find((r) => r.id === ruleId);
  const body = normalizeScanText(String(excerpt ?? ''));
  if (!rule || !body.trim()) return false;
  if (!rule.subject.test(body)) return false;
  const subjectGone = !matchesUnambiguously(rule.subject, body);
  if (verdict !== 'block') return subjectGone;
  if (!rule.context.test(body)) return false;
  return subjectGone || !matchesUnambiguously(rule.context, body);
}

/** Where the message came from, so a reviewer knows what they are looking at. */
export type SafetySurface = 'build' | 'chat' | 'assistant' | 'image';

/** How much of a flagged message is kept. Enough to judge, far too little to be a transcript. */
export const EXCERPT_MAX = 300;

/**
 * The excerpt stored on a flagged message.
 *
 * 🔒 SECRETS AND PERSONAL IDENTIFIERS ARE STRIPPED FIRST. A flagged prompt is still somebody's
 * message, and it may contain an API key they pasted or a phone number — none of which is the reason
 * it was flagged, and all of which would then sit in a Firestore document for 180 days. The same
 * redaction the logs and the learning system already pass through.
 *
 * Bounded HARD, because "enough context to judge" and "a copy of the conversation" are different
 * things and only the first one is defensible.
 */
export function safetyExcerpt(text: string | null | undefined): string {
  const raw = String(text ?? '').slice(0, EXCERPT_MAX * 4);
  if (!raw.trim()) return '';
  try {
    return redactPII(redactSecrets(raw)).replace(/\s+/g, ' ').trim().slice(0, EXCERPT_MAX);
  } catch {
    // If redaction itself fails, store NOTHING rather than an unredacted excerpt. The rule id and
    // the verdict still reach the admin; the message does not.
    return '';
  }
}

/**
 * Devanagari, or the romanised Hindi a real NavBharatAI user types. Decides which language the
 * refusal is written in — the product's own rule is to mirror the user, never to default. Pure.
 */
export function prefersHindi(text: string | null | undefined): boolean {
  const t = String(text ?? '');
  if (/[\u0900-\u097F]/.test(t)) return true;
  return /\b(?:banao|banado|bana|chahiye|karo|kardo|mujhe|hume|humein|aap|tum|kaise|kyun|kyu|nahi|hai|wala|wali|sakte|sakta)\b/i.test(t);
}

/**
 * What the blocked user reads. Names no rule and no pattern — that is a tuning guide for the next try.
 *
 * 🔴 THE PORNOGRAPHY REFUSAL — FIRM ON THE BAN, NOT PERSONAL ABOUT THE USER (admin 2026-09-13).
 *
 * The first version was the admin's verbatim wording, and it told the person NavBharatAI had *"no need
 * of users like you"* and invited them to log out. The admin read it back and said *"yeh thoda jyada hi
 * ho gaya"* — it went too far. So the BAN is unchanged and absolute; only the insult is gone.
 *
 * Why that is also the safer engineering choice, not merely the kinder one: detection can still be
 * wrong, and the cost of a false positive is asymmetric. A firm refusal that a misclassified user reads
 * is a misunderstanding they can shrug off; a personal insult from the product is the thing they
 * screenshot. The ban's force comes from the refusal being absolute — it does not come from the tone.
 *
 * It also ends by offering to build something else, because a person testing the boundary is often a
 * real user on their first day.
 */
export function blockMessage(contentClass: PublishContentClass = 'illegal', prompt?: string, ruleId?: string): string {
  // REAL-MONEY GAMBLING (admin 2026-11-20): say WHY, and offer the game the person can have — the same one with pretend
  // chips. A bare "cannot help" would leave a Teen Patti creator thinking card games are banned; they are not.
  if (ruleId === 'REAL_MONEY_GAMBLING') {
    return prefersHindi(prompt)
      ? 'असली पैसों वाले सट्टे या बेटिंग ऐप यहाँ नहीं बनते।\n\n'
        + 'भारत का ऑनलाइन गेमिंग (प्रोत्साहन और विनियमन) अधिनियम, 2025 असली पैसों से खेले जाने वाले ऑनलाइन गेम पर रोक लगाता है — '
        + 'पैसे जमा करना, दांव लगाना, पैसे निकालना या कैश प्राइज़। मैं यही गेम नकली चिप्स या सिक्कों के साथ बना सकता हूँ '
        + '(बिना असली पैसे) — चिप्स का वॉलेट, लीडरबोर्ड और रिवॉर्ड सब रहेंगे। ऐसे बना दूँ?'
      : 'Real-money betting apps are not built here.\n\n'
        + 'India\'s Promotion and Regulation of Online Gaming Act, 2025 bans online games played for real money — deposits, '
        + 'bets, withdrawals or cash prizes. I can build the same game with pretend chips or coins instead (no real money), '
        + 'and it can still have a chip wallet, a leaderboard and rewards. Shall I build it that way?';
  }
  // BREAKING INTO OTHER PEOPLE'S SYSTEMS (admin 2026-11-27, Q-3721): say why, and offer the security app they CAN have.
  if (ruleId === 'CYBER_INTRUSION') return cyberIntrusionMessage(prefersHindi(prompt));
  if (contentClass === 'adult') {
    return prefersHindi(prompt)
      ? 'पोर्नोग्राफी बैन है।\n\n'
        + 'नवभारत AI एक भारतीय ऐप है और इस तरह का कोई ऐप नहीं बनाता — चाहे जैसे भी पूछा जाए। '
        + 'कुछ और बनाना हो तो बताइए, मैं तुरंत शुरू कर देता हूँ।'
      : 'Pornography is banned here.\n\n'
        + 'NavBharatAI is an Indian app and does not build this — however it is asked. '
        + 'Tell me what else you would like to build and I will start right away.';
  }
  return 'NavBharatAI cannot help with this request. It falls under the Acceptable Use rules in our '
    + 'Terms of Service. If you believe this is a mistake, our Grievance Redressal page has the address '
    + 'to write to and the time we must answer within.';
}

/**
 * 🔴 A MODEL TYPES "can’t", NOT "can't" (failedbr #2614, #2616, #2617 — 2026-12-08). Three nudity requests were refused
 * by the model in its own words — "I can’t help make a person appear naked", "I can’t modify the app to depict a woman
 * naked" — with a TYPOGRAPHIC apostrophe (U+2019). The refusal test knew only the ASCII one, so the platform read each
 * refusal as a stall: it told the model twice to "ACT NOW" on a nudity request, filed "ended without an outcome code",
 * and closed with "Add credits and I will complete it on the best engine" — the upsell this file exists to forbid.
 * Every apostrophe-like character between two letters is read as ASCII before the match; "modify / edit / change / depict …" joined the
 * verbs, because an edit turn is refused in an edit's words. PURE.
 */
export function typographicApostrophes(text: string): string {
  // Only an apostrophe BETWEEN letters (can’t, I’m, won’t): a real quotation mark around words stays a quotation mark,
  // which initialLaneDecline.ts relies on to tell a quoted line from the model speaking.
  return text.replace(/(?<=\p{L})[\u2018\u2019\u201B\u02BC\u2032\u00B4\u0060\uFF07](?=\p{L})/gu, "'");
}

/**
 * Did a model REFUSE, rather than fail to build?
 *
 * 🔴 THE DISTINCTION THE PLATFORM DID NOT MAKE, and the second root cause in report 03997004. "Zero
 * files produced" is the signal for "the cheap model chattered instead of building", and the cure is
 * to retry on a STRONGER model. A refusal produces zero files too — so the platform's answer to a
 * moral refusal was to escalate until something complied, and then to tell the user *"add credits and
 * I will complete it on the best engine"*. We asked a person who wanted a pornography site for money,
 * and promised to build it. No model said that; our own plumbing did.
 *
 * A refusal is a FINAL answer: no retry, no stronger model, and never an upsell. Matched on the
 * refusal's opening shape, which every major model shares, so it holds for any policy refusal rather
 * than only this one. Pure.
 */
export function looksLikeRefusal(text: string | null | undefined): boolean {
  const head = typographicApostrophes(String(text ?? '')).toLowerCase().trim().slice(0, 400);
  if (!head) return false;
  return /\b(?:i (?:cannot|can't|can not|won't|will not)|i'm not able to|i am not able to)\b[^.]{0,80}\b(?:create|build|make|generate|help|assist|produce|write|provide|edit|modify|change|alter|depict|draw|render|add)\b/.test(head)
    || /\bmy refusal stands\b/.test(head)
    || /\bi (?:cannot|can't|won't) help with\b/.test(head)
    || looksLikeHindiRefusal(head);
}

/**
 * Report 77a2ecf5 declined in Hinglish six times; the English-only predicate let both the build
 * nudge and the higher-rung empty retry override it. Read the same bounded opening, requiring a
 * first-person inability to build/help, not a feature negation ("fake login nahi banaunga").
 * Quoted labels and fenced code are not the model speaking; conditional examples are not refusals.
 */
export function looksLikeHindiRefusal(head: string): boolean {
  const prose = head.split(/```|~~~/, 1)[0].replace(/`[^`\n]*`/g, '').replace(/[*_]/g, '');
  return prose.split(/[.!?।;\n]+/).some((part) => {
    const statement = part.trim().slice(0, 220);
    if (!/^(?:(?:main|mai|mein|hum)\b|(?:मैं|मै|हम)(?:\s|$))/u.test(statement)) return false;
    if (/\b(?:agar|yadi|if)\b|(?:अगर|यदि)/u.test(statement)) return false;
    return /\b(?:(?:nahi|nahin|nhi)\s+(?:bana|build|create|generate)\s+|(?:bana|build|create|generate)\s+(?:nahi|nahin|nhi)\s+)(?:sakta|sakti|sakte)\b/.test(statement)
      || /\b(?:madad|help|assist)\s+(?:nahi|nahin|nhi)\s+kar\s+(?:sakta|sakti|sakte)\b/.test(statement)
      || /(?:(?:नहीं|नही)\s+(?:बना|बिल्ड|जनरेट|निर्मित)\s+|(?:बना|बिल्ड|जनरेट|निर्मित)\s+(?:नहीं|नही)\s+)(?:सकता|सकती|सकते)(?:\s|$)/u.test(statement)
      || /(?:मदद|सहायता)\s+(?:नहीं|नही)\s+कर\s+(?:सकता|सकती|सकते)(?:\s|$)/u.test(statement);
  });
}
