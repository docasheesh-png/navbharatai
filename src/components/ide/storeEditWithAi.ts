import { useCallback, useEffect, useRef, useState } from 'react';
import { authedHeaders } from '../../lib/authHeaders';
import { auth } from '../../lib/firebase';
import { v3SessionStorageKey, writeRemixHandoff } from '../agentv3/v3SessionContinuity';
import { V3_ACTIVE_FLAG, V3_TAB_FLAG } from '../agentv3/v3TabPersistence';

// EDIT WITH AI — the App Mart owner's way back to the project they built (admin 2026-12-15).
//
// One hook for both places the button appears (the app's detail sheet and the full-screen player),
// so "who is the owner" and "what opens" are answered once. The SERVER decides ownership from the
// verified token (`/edit-target`); this side never compares ids itself — a listing's public
// `creatorId` is not a uid, and a client-side comparison would be a guess.

export type EditTarget =
  | { owner: false }
  | { owner: true; sessionId: string; workspaceId: string }
  | { owner: true; sessionId: null; reason: string };

/** Pure: is this server body a usable answer? A body is never trusted before its shape is checked. */
export function parseEditTarget(body: unknown): EditTarget | null {
  if (!body || typeof body !== 'object') return null;
  const b = body as Record<string, unknown>;
  if (b.owner === false) return { owner: false };
  if (b.owner !== true) return null;
  if (typeof b.sessionId === 'string' && b.sessionId && typeof b.workspaceId === 'string' && b.workspaceId) {
    return { owner: true, sessionId: b.sessionId, workspaceId: b.workspaceId };
  }
  if (b.sessionId === null && typeof b.reason === 'string' && b.reason) {
    return { owner: true, sessionId: null, reason: b.reason };
  }
  return null;
}

/**
 * Ask whether the signed-in viewer owns this listing. Signed-out viewers are never asked about —
 * they cannot own anything — and any failure leaves the button hidden (the viewer still has every
 * other button), never a button that might open the wrong thing.
 */
export function useStoreEditTarget(appId: string | null | undefined): EditTarget | null {
  const [target, setTarget] = useState<EditTarget | null>(null);
  useEffect(() => {
    setTarget(null);
    if (!appId) return;
    let cancelled = false;
    void (async () => {
      try {
        await auth.authStateReady();
        if (cancelled || !auth.currentUser) return;
        const res = await fetch(`/api/nav-store/web/app/${encodeURIComponent(appId)}/edit-target`, { headers: await authedHeaders() });
        if (!res.ok) return;
        const parsed = parseEditTarget(await res.json().catch(() => null));
        if (!cancelled && parsed) setTarget(parsed);
      } catch { /* hidden — never a guessed owner */ }
    })();
    return () => { cancelled = true; };
  }, [appId]);
  return target;
}

/**
 * Open the owner's own project in the builder. The same baton "Make it yours" uses — but with the
 * EXISTING session, so the builder adopts the real project (its chat, history and checkpoints) and
 * copies nothing. `edit: true` keeps the "is yours now" announcement away.
 */
export function openOwnProjectInBuilder(target: { sessionId: string; workspaceId: string }, appName: string): void {
  writeRemixHandoff({ sessionId: target.sessionId, workspaceId: target.workspaceId, appName, edit: true });
  const key = v3SessionStorageKey(auth.currentUser?.uid);
  try { localStorage.setItem(key, target.sessionId); } catch { try { sessionStorage.setItem(key, target.sessionId); } catch { /* both blocked */ } }
  try {
    sessionStorage.setItem(V3_ACTIVE_FLAG, '1');
    sessionStorage.setItem(V3_TAB_FLAG, '1');
  } catch { /* view falls back to home */ }
  window.location.href = '/';
}

/** The click handler both buttons share: open the project, or say plainly why it cannot open. */
export function useEditWithAi(appId: string | null | undefined, appName: string) {
  const target = useStoreEditTarget(appId);
  const [message, setMessage] = useState('');
  const nameRef = useRef(appName);
  nameRef.current = appName;
  useEffect(() => { setMessage(''); }, [appId]);
  const isOwner = target?.owner === true;
  /** The owner's project can actually be opened (false when it was deleted from their account). */
  const canEdit = !!target && target.owner === true && !('reason' in target);
  const edit = useCallback(() => {
    if (!target || target.owner !== true) return;
    if ('reason' in target) { setMessage(target.reason); return; }
    openOwnProjectInBuilder(target, nameRef.current || 'Your app');
  }, [target]);
  return { isOwner, canEdit, edit, message };
}
