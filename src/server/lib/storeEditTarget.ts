// EDIT WITH AI — an App Mart app's OWNER goes straight back to the project they built it in
// (admin 2026-12-15: "jab koi user apne hi game ko app mart me open kare to make it yours ke jagah
// 'edit with ai' button ho … wahi app ka edit window/page open ho jana chahiye jaha game banaya hai").
//
// WHY NOT "MAKE IT YOURS" FOR THE OWNER: remix copies the published SNAPSHOT into a NEW, empty
// workspace. For the creator that is the wrong thing twice over — they get a second copy that is
// detached from their real project (its chat, its history, its checkpoints), and the next publish
// from it would be a different listing. The owner already has the real project; the button must
// open it.
//
// WHERE THE PROJECT IS: every web listing records the `workspaceId` it was published from, and a
// v5 workspace id is `agentv3-<uid>-<sessionId>` (lib/workspaceIdentity). The builder opens a
// project by its SESSION id, so the session is read back out of the workspace id — but only from a
// workspace that carries THIS owner's own prefix. A listing whose workspace belongs to someone else
// (it cannot happen through publish, which verifies ownership, but a stored record is not proof)
// yields no target at all.
//
// This module only DECIDES. Who the caller is comes from a verified token in the route, never from
// the request body.

import { workspacePrefixFor } from './workspaceIdentity';
import { SESSION_ID_RE } from './identityPolicy';

export type StoreEditTarget =
  | { owner: false }
  | { owner: true; sessionId: string; workspaceId: string }
  | { owner: true; sessionId: null; reason: string };

/** The sentence shown when the owner's project cannot be opened — honest, never a dead button. */
export const EDIT_TARGET_GONE =
  'The project this app was published from is no longer in your account, so it cannot be opened for editing. You can still use "Make it yours" to start a new copy.';

/**
 * Decide what "Edit with AI" opens for this caller. Pure.
 *
 * `verifiedUid` is the caller's verified identity (null when signed out). Anyone who is not the
 * listing's owner gets `{ owner: false }` and learns nothing about the workspace.
 */
export function storeEditTarget(
  verifiedUid: string | null,
  app: { uid: string; workspaceId?: string | null },
): StoreEditTarget {
  if (!verifiedUid || verifiedUid !== app.uid) return { owner: false };
  const prefix = workspacePrefixFor(app.uid);
  const ws = typeof app.workspaceId === 'string' ? app.workspaceId : '';
  if (!prefix || !ws.startsWith(prefix)) return { owner: true, sessionId: null, reason: EDIT_TARGET_GONE };
  const sessionId = ws.slice(prefix.length);
  if (!SESSION_ID_RE.test(sessionId)) return { owner: true, sessionId: null, reason: EDIT_TARGET_GONE };
  return { owner: true, sessionId, workspaceId: ws };
}
