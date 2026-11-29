// RECHARGES ARE CLOSED (owner decision 2026-11-29). The client half of `src/server/lib/rechargeClosed.ts`.
//
// Every screen that offers a buy, recharge, top-up or upgrade control asks ONE question here and, while
// recharges are closed, shows RECHARGE_CLOSED_NOTE in its place. The server refuses those purchases
// anyway (403, code RECHARGE_CLOSED), so this is the courtesy and the server is the enforcement.
//
// The answer starts CLOSED (the server's default) and opens only when the server says
// `closed: false`, so a slow or failed check never shows a button the server would refuse.
import { useEffect, useState } from 'react';

export const RECHARGE_CLOSED_NOTE = 'Recharge is currently closed.';

let cached: boolean | null = null;
let inflight: Promise<boolean> | null = null;

/** Pure: read the server's answer. Anything but an explicit `closed: false` counts as closed. */
export function rechargeClosedFrom(body: unknown): boolean {
  return !(body && typeof body === 'object' && (body as { closed?: unknown }).closed === false);
}

/** Is a server refusal the recharge-closed answer? */
export function isRechargeClosedRefusal(body: unknown): boolean {
  return !!body && typeof body === 'object' && (body as { code?: unknown }).code === 'RECHARGE_CLOSED';
}

export function fetchRechargeClosed(): Promise<boolean> {
  if (cached !== null) return Promise.resolve(cached);
  if (!inflight) {
    inflight = fetch('/api/payment/recharge-status')
      .then((r) => (r.ok ? r.json() : null))
      .then((body) => { cached = rechargeClosedFrom(body); return cached; })
      .catch(() => true)
      .finally(() => { inflight = null; });
  }
  return inflight;
}

/** React hook: true while recharges are closed (and until the server has said otherwise). */
export function useRechargeClosed(): boolean {
  const [closed, setClosed] = useState<boolean>(cached ?? true);
  useEffect(() => {
    let live = true;
    void fetchRechargeClosed().then((c) => { if (live) setClosed(c); });
    return () => { live = false; };
  }, []);
  return closed;
}
