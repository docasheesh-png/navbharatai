// The Publish choice for a server or a database WE run.
//
// Buttons exist only after the server says the thing can actually be delivered. A plan server is
// not bought here — Publish already includes it. Own hosting and own Supabase stay on this card
// and stay free from us. Money is taken by the server, only after the resource is ready.

import { useEffect, useState } from 'react';
import { Database, Server } from 'lucide-react';
import { LONG_REQUEST_TIMEOUT_MS, fetchFailureLine } from '../../lib/longRequest';
import { addonById } from '../../lib/hostingAddons';
import { useRechargeClosed, RECHARGE_CLOSED_NOTE } from '../../lib/rechargeClosed';

interface ResellSide {
  mode: 'included' | 'addon' | 'unavailable';
  priceInr: number;
  reason: string;
  canStart: boolean;
  stopRef: string | null;
  terms?: readonly string[];
  purchasePath?: '/api/agentv3/resell/database' | '/api/agentv3/resell/database/dedicated';
  /** RESELL_AUTO_RENEW: set on a paid row — whether it renews, so the switch can be shown. */
  autoRenew?: { on: boolean; ref: string; expiresAt: string };
}

interface ResellOptions {
  server: ResellSide;
  database: ResellSide;
  dedicated?: ResellSide;
  own?: { hosting?: string; database?: string };
  /** RESELL_AUTO_RENEW on the server: the last term of each side is the renewal sentence. */
  autoRenewAvailable?: boolean;
}

export interface ResellHostingChoiceProps {
  workspaceId?: string;
  authedFetch?: (url: string, init?: RequestInit, timeoutMs?: number) => Promise<Response>;
  onOpenDatabaseSettings?: () => void;
  busy?: boolean;
}

const SERVER_PRICE = addonById('server')?.priceInr ?? 0;

export function ResellHostingChoice({ workspaceId, authedFetch, onOpenDatabaseSettings, busy }: ResellHostingChoiceProps) {
  const [options, setOptions] = useState<ResellOptions | null>(null);
  /** Recharges closed (owner 2026-11-29): nothing new to buy here; stopping and own-database still work. */
  const rechargeClosed = useRechargeClosed();
  const [serverAgreed, setServerAgreed] = useState(false);
  const [dbAgreed, setDbAgreed] = useState(false);
  const [dedicatedAgreed, setDedicatedAgreed] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const [working, setWorking] = useState<'server' | 'database' | 'dedicated' | null>(null);

  useEffect(() => {
    if (!authedFetch || !workspaceId) return;
    let live = true;
    authedFetch(`/api/agentv3/resell/options?workspaceId=${encodeURIComponent(workspaceId)}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => { if (live && d?.server && d?.database) setOptions(d as ResellOptions); })
      .catch(() => { /* no options → no button, which is the honest failure */ });
    return () => { live = false; };
  }, [authedFetch, workspaceId]);

  const run = async (kind: 'server' | 'database' | 'dedicated') => {
    if (!authedFetch || !workspaceId) return;
    const agreed = kind === 'server' ? serverAgreed : kind === 'dedicated' ? dedicatedAgreed : dbAgreed;
    if (!agreed) { setNote('Tick the terms first. Nothing was started.'); return; }
    setWorking(kind); setNote(null);
    const path = kind === 'server'
      ? '/api/agentv3/resell/server'
      : kind === 'dedicated'
        ? '/api/agentv3/resell/database/dedicated'
        : options?.database.purchasePath === '/api/agentv3/resell/database/dedicated'
          ? '/api/agentv3/resell/database/dedicated'
          : '/api/agentv3/resell/database';
    const timeout = kind === 'server' ? 10 * 60_000 : LONG_REQUEST_TIMEOUT_MS.provisionDatabase;
    try {
      const res = await authedFetch(path, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        // Auto-renew is part of the terms the user just ticked (shown under the box when it applies).
        body: JSON.stringify({ workspaceId, agreedToTerms: true, autoRenew: true }),
      }, timeout);
      const data = await res.json().catch(() => null);
      setNote(data?.message || data?.error || 'That did not finish. If you were charged, it will show in your wallet.');
      if (res.ok) {
        const again = await authedFetch(`/api/agentv3/resell/options?workspaceId=${encodeURIComponent(workspaceId)}`);
        const data = await again.json().catch(() => null);
        if (data && 'server' in data && 'database' in data) setOptions(data as ResellOptions);
      }
    } catch (err) {
      setNote(fetchFailureLine(err, {
        notStarted: 'That did not start. Nothing was charged.',
        stillRunning: kind === 'server'
          ? 'The server is still being started. Do not press again — if it goes live, the charge happens once.'
          : 'The database is still being created. Do not press again — if it becomes ready, the charge happens once.',
      }));
    } finally {
      setWorking(null);
    }
  };

  const toggleRenew = async (side: ResellSide, on: boolean) => {
    if (!authedFetch || !workspaceId || !side.autoRenew) return;
    setNote(null);
    try {
      const res = await authedFetch('/api/agentv3/resell/auto-renew', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        // Switching it back ON re-accepts the renewal sentence shown right beside the switch.
        body: JSON.stringify({ workspaceId, ref: side.autoRenew.ref, autoRenew: on, agreedToTerms: on }),
      });
      const data = await res.json().catch(() => null);
      setNote(data?.message || data?.error || 'Auto-renew was not changed.');
      if (res.ok) {
        const again = await authedFetch(`/api/agentv3/resell/options?workspaceId=${encodeURIComponent(workspaceId)}`);
        const data = await again.json().catch(() => null);
        if (data && 'server' in data && 'database' in data) setOptions(data as ResellOptions);
      }
    } catch {
      setNote('Auto-renew was not changed. Please try again.');
    }
  };

  /** The renewal sentence under a buy box, and the on/off switch on a paid row. */
  const renewBits = (side: ResellSide | undefined) => {
    if (!side || !options?.autoRenewAvailable) return null;
    const term = side.terms && side.terms.length > 0 ? side.terms[side.terms.length - 1] : null;
    return (
      <>
        {side.canStart && !rechargeClosed && term && <p className="text-[11px] text-muted leading-relaxed pl-5">{term}</p>}
        {side.autoRenew && (
          <label className="flex items-start gap-2 text-[11.5px] text-muted leading-relaxed">
            <input type="checkbox" checked={side.autoRenew.on} disabled={working !== null || (rechargeClosed && !side.autoRenew.on)}
              onChange={(e) => void toggleRenew(side, e.target.checked)} className="mt-0.5" />
            <span>
              {side.autoRenew.on
                ? `Auto-renew is on — renews every 30 days from your wallet on ${side.autoRenew.expiresAt.slice(0, 10)}. Untick to cancel; it then ends on that date.`
                : `Auto-renew is off — it ends on ${side.autoRenew.expiresAt.slice(0, 10)}. Tick to renew it from your wallet every 30 days (reminders 5, 3 and 1 day before).`}
            </span>
          </label>
        )}
      </>
    );
  };

  const stop = async (kind: 'server' | 'database' | 'dedicated', ref: string) => {
    if (!authedFetch || !workspaceId) return;
    setWorking(kind); setNote(null);
    const path = kind === 'server' ? '/api/agentv3/resell/server/stop' : '/api/agentv3/resell/database/stop';
    try {
      const res = await authedFetch(path, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ workspaceId, ref }),
      }, LONG_REQUEST_TIMEOUT_MS.provisionDatabase);
      const data = await res.json().catch(() => null);
      setNote(data?.error || (res.ok ? 'Stopped. Unused days were returned to your wallet.' : 'It was not stopped. Nothing was refunded.'));
      if (res.ok) {
        const again = await authedFetch(`/api/agentv3/resell/options?workspaceId=${encodeURIComponent(workspaceId)}`);
        const data = await again.json().catch(() => null);
        if (data && 'server' in data && 'database' in data) setOptions(data as ResellOptions);
      }
    } catch (err) {
      setNote(fetchFailureLine(err, {
        notStarted: 'That did not start. Nothing was refunded.',
        stillRunning: 'Still stopping it. Do not press again.',
      }));
    } finally {
      setWorking(null);
    }
  };

  return (
    <div className="mx-4 mb-2 rounded-xl border border-line bg-card p-3.5 flex flex-col gap-2.5">
      <div className="flex items-center gap-2">
        <Server className="w-4 h-4 text-muted" />
        <span className="text-[13px] font-bold text-ink">Server and database</span>
      </div>
      <p className="text-[11.5px] text-muted leading-relaxed">
        You can host it yourself, and you can connect your own database. Both stay free from us.
        Choose a database below to see its price and terms. Payment is taken only after it is ready.
        A custom server, once your plan's servers are full, is ₹{SERVER_PRICE}, taken only after it is live.
        Neither is sold from the add-on list. When auto-renew is shown, they renew every 30 days from your wallet until you switch it off here.
      </p>
      {options?.server && (
        <p className="text-[11.5px] text-body leading-relaxed">{options.server.reason}</p>
      )}
      {options?.server.canStart && !rechargeClosed && (
        <label className="flex items-start gap-2 text-[11.5px] text-muted leading-relaxed">
          <input type="checkbox" checked={serverAgreed} onChange={(e) => setServerAgreed(e.target.checked)} className="mt-0.5" />
          <span>{options.server.terms?.[0] || `₹${options.server.priceInr} from the money I added, only after the server is live.`}</span>
        </label>
      )}
      {renewBits(options?.server)}
      {options?.server.canStart && !rechargeClosed && (
        <button
          type="button"
          disabled={!!busy || working !== null || !serverAgreed}
          onClick={() => void run('server')}
          className="self-start py-2 px-3 rounded-lg bg-indigo-600 hover:bg-indigo-500 disabled:opacity-40 text-on-accent text-[11.5px] font-bold"
        >
          {working === 'server' ? 'Starting the server…' : 'Run this server on NavBharatAI'}
        </button>
      )}
      {options?.server.stopRef && (
        <button
          type="button"
          disabled={!!busy || working !== null}
          onClick={() => void stop('server', options.server.stopRef as string)}
          className="self-start py-2 px-3 rounded-lg border border-line text-[11.5px] font-semibold text-body"
        >
          {working === 'server' ? 'Stopping…' : 'Stop this server and return unused days'}
        </button>
      )}
      {options?.database && (
        <p className="text-[11.5px] text-body leading-relaxed">{options.database.reason}</p>
      )}
      {options?.database.canStart && !rechargeClosed && (
        <label className="flex items-start gap-2 text-[11.5px] text-muted leading-relaxed">
          <input type="checkbox" checked={dbAgreed} onChange={(e) => setDbAgreed(e.target.checked)} className="mt-0.5" />
          <span>{options.database.terms?.[0] || `₹${options.database.priceInr} from the money I added, only after the database is ready.`}</span>
        </label>
      )}
      {renewBits(options?.database)}
      {options?.database.canStart && !rechargeClosed && (
        <button
          type="button"
          disabled={!!busy || working !== null || !dbAgreed}
          onClick={() => void run('database')}
          className="self-start py-2 px-3 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-40 text-on-accent text-[11.5px] font-bold flex items-center gap-2"
        >
          <Database className="w-3.5 h-3.5" />
          {working === 'database' ? 'Starting…' : 'Start the database and API'}
        </button>
      )}
      {options?.database.stopRef && (
        <button
          type="button"
          disabled={!!busy || working !== null}
          onClick={() => void stop('database', options.database.stopRef as string)}
          className="self-start py-2 px-3 rounded-lg border border-line text-[11.5px] font-semibold text-body"
        >
          {working === 'database' ? 'Removing…' : 'Delete this database and return unused days'}
        </button>
      )}
      {(options?.dedicated?.canStart || options?.dedicated?.stopRef) && (
        <p className="text-[11.5px] text-body leading-relaxed">{options.dedicated.reason}</p>
      )}
      {options?.dedicated?.canStart && !rechargeClosed && (
        <label className="flex items-start gap-2 text-[11.5px] text-muted leading-relaxed">
          <input type="checkbox" checked={dedicatedAgreed} onChange={(e) => setDedicatedAgreed(e.target.checked)} className="mt-0.5" />
          <span>{options.dedicated.terms?.[0] || `₹${options.dedicated.priceInr} from the money I added, only after the private database is ready.`}</span>
        </label>
      )}
      {renewBits(options?.dedicated)}
      {options?.dedicated?.canStart && !rechargeClosed && (
        <button
          type="button"
          disabled={!!busy || working !== null || !dedicatedAgreed}
          onClick={() => void run('dedicated')}
          className="self-start py-2 px-3 rounded-lg border border-line text-[11.5px] font-semibold text-body"
        >
          {working === 'dedicated' ? 'Creating…' : `Create a private database — ₹${options.dedicated.priceInr}`}
        </button>
      )}
      {options?.dedicated?.stopRef && (
        <button
          type="button"
          disabled={!!busy || working !== null}
          onClick={() => void stop('dedicated', options.dedicated.stopRef as string)}
          className="self-start py-2 px-3 rounded-lg border border-line text-[11.5px] font-semibold text-body"
        >
          {working === 'dedicated' ? 'Removing…' : 'Delete this private database and return unused days'}
        </button>
      )}
      {onOpenDatabaseSettings && (
        <button
          type="button"
          onClick={() => onOpenDatabaseSettings()}
          className="self-start text-[11.5px] font-semibold text-body underline underline-offset-2"
        >
          Connect my own database
        </button>
      )}
      {rechargeClosed && (options?.server.canStart || options?.database.canStart || options?.dedicated?.canStart) && (
        <p className="text-[11.5px] text-muted font-semibold" data-testid="recharge-closed-note">{RECHARGE_CLOSED_NOTE}</p>
      )}
      {note && <p className="text-[11.5px] text-warn leading-relaxed">{note}</p>}
    </div>
  );
}
