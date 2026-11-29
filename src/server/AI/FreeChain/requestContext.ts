import { entryAdmissionFor } from './entryAdmission';
import type { Request } from 'express';
import { verifyFirebaseIdentity, verifyFirebaseToken } from '../../lib/authMiddleware';
import { freeChainEnabled } from './config';
import { conversationHash } from './control';
import type { FreeChainContext } from './rollout';
import { identityGrantEmail } from '../../AgentV3/featureFlag';
import {
  cheaperInferenceExclusiveAdmin,
  cheaperInferenceConfiguredMode,
} from '../../lib/cheaperInferencePolicy';
import { isAdminEmail } from '../../lib/adminEmails';
import { allProvidersEnabled } from '../AllProviders/config';
import { isPaidChatUser } from '../AllProviders/paid';
import { HEALTH_TURN_PATTERN } from '../AllProviders/health';

/** Called only after attachment, vision, image, safety and direct-answer paths have returned. */
export async function freeChainRequestContext(req: Request, input: { tier: string; message: string; history: unknown[]; replyLanguage?: FreeChainContext['replyLanguage']; attachments: number; hasProfile: boolean; hasMemory: boolean; grounded: boolean }): Promise<FreeChainContext | undefined> {
  const entryAdmission = entryAdmissionFor(req);
  // Explicitly written admin/all only: the default-on rung rides ordinary FreeChain admission (owner t357u).
  const mode = cheaperInferenceConfiguredMode();
  const freeChainOn = freeChainEnabled();
  if (input.tier !== 'navbharat' || input.attachments) return undefined;
  if (!entryAdmission && !freeChainOn && mode !== 'admin' && mode !== 'all') return undefined;

  let uid: string | null = entryAdmission?.uid ?? null;
  let isAdmin = false;

  if (mode === 'admin' || mode === 'all') {
    const identity = await verifyFirebaseIdentity(req).catch(() => null);
    if (identity) {
      uid = uid ?? identity.uid;
      isAdmin = isAdminEmail(identityGrantEmail(identity));
      // FreeChain OFF: only verified admins under CHEAPERINFERENCE=admin continue (even when the
      // API key is missing — maybeFreeChain then returns a busy line with the real reason).
      // mode=all still needs the key + FreeChain OR exclusive-admin helper for non-admins.
      if (!entryAdmission && !freeChainOn) {
        if (mode === 'admin' && isAdmin) {
          // keep going — diagnostic path
        } else if (!cheaperInferenceExclusiveAdmin(identityGrantEmail(identity))) {
          return undefined;
        }
      }
    } else {
      if (!uid) uid = await verifyFirebaseToken(req).catch(() => null);
      // Without a verified identity we cannot prove admin; exclusive path is closed.
      if (!entryAdmission && !freeChainOn) return undefined;
    }
  } else if (!uid) {
    uid = await verifyFirebaseToken(req).catch(() => null);
  }

  // Never trust body.uid for rollout/caps.
  if (!uid) return undefined;

  const first = input.history.find(m => !!m && typeof m === 'object' && ((m as any).sender === 'user' || (m as any).role === 'user')) as any;
  const conversation = typeof req.body?.conversationId === 'string' && req.body.conversationId.length <= 200
    ? req.body.conversationId : String(first?.text ?? first?.content ?? input.message);
  const privateTurn = req.body?.private === true || req.body?.privacy === 'private' || input.hasProfile || input.hasMemory;
  const healthTurn = HEALTH_TURN_PATTERN.test(input.message.toLowerCase())
    || req.body?.mode === 'doctor' || req.body?.mode === 'health';
  // Paid ordering for the added rungs (ALL_PROVIDERS). Read only when that switch is on; a health turn never uses it.
  const paidUser = allProvidersEnabled() && !healthTurn && !privateTurn ? await isPaidChatUser(req, uid) : false;
  return { uid, ...(entryAdmission ? { entryAdmission } : {}), ...(paidUser ? { paidUser: true } : {}), conversationKey: conversationHash(uid, conversation), privateTurn, healthTurn,
    ...(input.replyLanguage ? { replyLanguage: input.replyLanguage } : {}),
    teachingTurn: typeof req.body?.mode === 'string' && /^(teacher|teacher_ai|exam|exam_mode|tutor|study)$/i.test(req.body.mode),
    cacheEligible: !privateTurn && !healthTurn && !input.grounded && !input.history.length && !input.attachments,
    ...(isAdmin ? { isAdmin: true } : {}) };
}
