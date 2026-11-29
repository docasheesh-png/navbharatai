// Who counts as PAID for ALL_PROVIDERS ordering. Read the way the code already reads it (professionals/passGate.ts):
// a free-listed account, or an active Professional Pass. Recharge is being closed, so nobody new becomes paid
// here; a wallet balance alone does NOT count. Strict-Free mode makes everyone free, as in passGate.
// Fail-closed: any error reading the pass ⇒ not paid (the cheaper ordering).

import type { Request } from 'express';
import { verifyFirebaseIdentity } from '../../lib/authMiddleware';
import { identityGrantEmail } from '../../AgentV3/featureFlag';
import { isProfessionalFreeUser } from '../../professionals/professionalPaid';
import { professionalPassStore } from '../../professionals/ProfessionalPassStore';
import { strictFreeRequired } from '../inferencePolicy';

export async function isPaidChatUser(req: Request, uid: string): Promise<boolean> {
  if (!uid || strictFreeRequired()) return false;
  try {
    const identity = await verifyFirebaseIdentity(req);
    if (!identity || identity.uid !== uid) return false;
    if (isProfessionalFreeUser(uid, identityGrantEmail(identity))) return true;
    return (await professionalPassStore.getStatus(uid)).active === true;
  } catch {
    return false;
  }
}
