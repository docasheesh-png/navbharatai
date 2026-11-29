import type { NextFunction, Request, Response } from 'express';

// NAVBHARATAI PRO IS CLOSED FOR SALE (owner decision 2026-11-29).
//
// The owner is putting the platform up for sale. Until they say otherwise, NavBharatAI Pro (the app
// builder) answers every request with ONE fixed notice and builds nothing: no model call, no tool, no
// sandbox, no deploy, no queue job, and no credit taken. Chat and Professional are not touched by
// anything in this file. Existing projects and published apps keep working (preview, hosted sites,
// viewing files); only new building and AI editing stop. Nothing is deleted.
//
// Kill switch: PRO_SALE_NOTICE. Unset means ON, so a deploy shows the notice with no configuration.
// `off` (also `0`, `false`, `no`) restores normal Pro. Registered in docs/claude/ENV_REGISTRY.md.
//
// Every gate here is an Express middleware placed BEFORE the route's own guards (rate limit, ban,
// free-program pause, sign-in, plan, wallet), so a user of any plan, signed in or not, sees the notice
// instead of a limit, sign-in or upgrade message. The notice is sent in the shape the client already
// renders as a normal assistant reply (the plain-chat lane's narration + done + result), so the web
// app and the phone apps (which ship an older bundle of the same client) show it without an update.

/** The exact text the owner asked for. Do not reword it without the owner. */
export const PRO_SALE_NOTICE_TEXT =
  "NavBharatAI is temporarily out of service.\n\n"
  + "NavBharatAI is currently for sale. If you're interested in acquiring the platform, please contact us at info@navbharatai.com";

/** Machine-readable marker the client can key on. */
export const PRO_SALE_NOTICE_CODE = 'PRO_SALE_NOTICE';

const OFF_WORDS = new Set(['off', '0', 'false', 'no']);

/** Is the sale notice on? Default ON; only an explicit off word turns it off. */
export function proSaleNoticeEnabled(env: NodeJS.ProcessEnv = process.env): boolean {
  const raw = String(env.PRO_SALE_NOTICE ?? '').trim().toLowerCase();
  return !OFF_WORDS.has(raw);
}

/**
 * The build stream's lines for the notice: one assistant narration, then the terminal `done` and
 * `result` exactly as the plain-chat lane ends a reply. `steps: 0` and zero billed amounts: nothing ran
 * and nothing is charged. `result` is the one terminal event the client clears its spinner on.
 */
export function proSaleNoticeEvents(now: number = Date.now()): Array<Record<string, unknown>> {
  return [
    { type: 'narration', agent: 'architect', text: PRO_SALE_NOTICE_TEXT, ts: now },
    { type: 'done', ok: true, summary: PRO_SALE_NOTICE_TEXT, ts: now },
    { type: 'result', ok: true, summary: PRO_SALE_NOTICE_TEXT, steps: 0, billedUsd: 0, billedInr: 0, code: PRO_SALE_NOTICE_CODE },
  ];
}

/** POST /api/agentv3/chat: answer with the notice as a finished NDJSON reply; never reach the builder. */
export function proSaleNoticeChatGate(_req: Request, res: Response, next: NextFunction): void {
  if (!proSaleNoticeEnabled()) { next(); return; }
  res.status(200);
  res.setHeader('Content-Type', 'text/plain; charset=utf-8');
  res.setHeader('Cache-Control', 'no-cache');
  res.setHeader('X-Accel-Buffering', 'no');
  const body = proSaleNoticeEvents().map((e) => JSON.stringify(e)).join('\n') + '\n';
  res.end(body);
}

/** POST /api/agentv3/feature-plan: no feature card in front of a build that will not run. */
export function proSaleNoticeFeaturePlanGate(_req: Request, res: Response, next: NextFunction): void {
  if (!proSaleNoticeEnabled()) { next(); return; }
  res.json({ show: false, named: [], suggested: [], domain: 'general' });
}

/** POST /api/agentv3/preview-error/auto-repair: never start an automatic repair (no sandbox browse either). */
export function proSaleNoticeAutoRepairGate(_req: Request, res: Response, next: NextFunction): void {
  if (!proSaleNoticeEnabled()) { next(); return; }
  res.json({ ok: true, run: false, reason: PRO_SALE_NOTICE_TEXT, code: PRO_SALE_NOTICE_CODE });
}

/**
 * POST /api/screenshot/to-prompt: its only purpose is a build prompt for Pro, and it is a paid vision
 * call, so it is not made. 200 with no `prompt`: every client already shows `error` in-thread when
 * `prompt` is missing; the Pro panel shows it as a plain assistant message by `code`.
 */
export function proSaleNoticeScreenshotGate(_req: Request, res: Response, next: NextFunction): void {
  if (!proSaleNoticeEnabled()) { next(); return; }
  res.json({ ok: false, code: PRO_SALE_NOTICE_CODE, notice: PRO_SALE_NOTICE_TEXT, error: PRO_SALE_NOTICE_TEXT });
}

/**
 * The fields GET /api/agentv3/status overrides while the notice is on: Pro opens for everyone
 * (`enabled`), nothing is billed (`billed: false` hides the wallet chip), and nothing is locked
 * (`powerUnlocked: true` removes the tier locks and upgrade prompts). `saleNotice` lets a client say so.
 */
export const PRO_SALE_STATUS_OVERRIDE = Object.freeze({ enabled: true, billed: false, powerUnlocked: true, saleNotice: true });

/** Pure: the status body with the notice's override applied (identity when off). */
export function applySaleNoticeStatus<T>(body: T, env: NodeJS.ProcessEnv = process.env): T {
  if (!proSaleNoticeEnabled(env) || !body || typeof body !== 'object' || Array.isArray(body)) return body;
  return { ...(body as Record<string, unknown>), ...PRO_SALE_STATUS_OVERRIDE } as T;
}

/** GET /api/agentv3/status: the route answers as usual; its JSON gets the override above. */
export function proSaleNoticeStatusOverlay(_req: Request, res: Response, next: NextFunction): void {
  if (proSaleNoticeEnabled()) {
    const send = res.json.bind(res);
    res.json = ((body: unknown) => send(applySaleNoticeStatus(body))) as Response['json'];
  }
  next();
}
