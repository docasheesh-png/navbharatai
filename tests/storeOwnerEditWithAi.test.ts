// EDIT WITH AI (admin 2026-12-15): an App Mart app's OWNER gets "Edit with AI", which opens the very
// project they built it in — in the player's top bar (in place of "Make it yours") and on the detail
// sheet beside Open the app / Send on WhatsApp. Nobody else sees it, and the server decides who the
// owner is.
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'fs';
import { join } from 'path';
import { storeEditTarget, EDIT_TARGET_GONE } from '../src/server/lib/storeEditTarget';
import { parseEditTarget } from '../src/components/ide/storeEditWithAi';

const read = (p: string) => readFileSync(join(__dirname, '..', p), 'utf8');

describe('storeEditTarget — who may edit, and what opens', () => {
  const app = { uid: 'ownerUid123', workspaceId: 'agentv3-ownerUid123-sess_abc123' };

  it('the owner gets their own session back', () => {
    expect(storeEditTarget('ownerUid123', app)).toEqual({ owner: true, sessionId: 'sess_abc123', workspaceId: app.workspaceId });
  });

  it('anyone else — and a signed-out viewer — gets nothing about the workspace', () => {
    expect(storeEditTarget('someoneElse', app)).toEqual({ owner: false });
    expect(storeEditTarget(null, app)).toEqual({ owner: false });
  });

  it('a stored workspace that is not under the owner\'s own prefix never opens', () => {
    expect(storeEditTarget('ownerUid123', { uid: 'ownerUid123', workspaceId: 'agentv3-otherUid-sess_abc123' }))
      .toEqual({ owner: true, sessionId: null, reason: EDIT_TARGET_GONE });
    expect(storeEditTarget('ownerUid123', { uid: 'ownerUid123', workspaceId: '' }))
      .toEqual({ owner: true, sessionId: null, reason: EDIT_TARGET_GONE });
  });

  it('a malformed session id is refused, not passed on to the builder', () => {
    expect(storeEditTarget('ownerUid123', { uid: 'ownerUid123', workspaceId: 'agentv3-ownerUid123-a::green' }).owner).toBe(true);
    expect((storeEditTarget('ownerUid123', { uid: 'ownerUid123', workspaceId: 'agentv3-ownerUid123-a::green' }) as { sessionId: unknown }).sessionId).toBeNull();
  });
});

describe('parseEditTarget — a server body is checked before it is believed', () => {
  it('accepts the three real shapes', () => {
    expect(parseEditTarget({ owner: false })).toEqual({ owner: false });
    expect(parseEditTarget({ owner: true, sessionId: 's1abcd', workspaceId: 'agentv3-u-s1abcd' })).toEqual({ owner: true, sessionId: 's1abcd', workspaceId: 'agentv3-u-s1abcd' });
    expect(parseEditTarget({ owner: true, sessionId: null, reason: 'gone' })).toEqual({ owner: true, sessionId: null, reason: 'gone' });
  });
  it('rejects anything else (no button appears)', () => {
    for (const bad of [null, 'x', {}, { owner: 'yes' }, { owner: true }, { owner: true, sessionId: 's' }, { error: 'x' }]) {
      expect(parseEditTarget(bad)).toBeNull();
    }
  });
});

describe('wiring — both places, owner only, real project', () => {
  const route = read('src/server/routes/navStore.ts');
  const player = read('src/components/ide/WebAppPlayer.tsx');
  const sheet = read('src/components/ide/NavAppStore.tsx');
  const hook = read('src/components/ide/storeEditWithAi.ts');
  const panel = read('src/components/agentv3/AgentV3Panel.tsx');

  it('the route decides from the VERIFIED token, and never calls a read failure "gone"', () => {
    const at = route.indexOf("'/api/nav-store/web/app/:id/edit-target'");
    expect(at).toBeGreaterThan(0);
    const body = route.slice(at, at + 1500);
    expect(body).toContain('storeEditTarget(await verifyFirebaseToken(req), found)');
    expect(body).toContain('workspaceHoldsProject(');
    expect(body).toContain('holds === false');
  });

  it('the player shows Edit with AI to the owner INSTEAD of Make it yours', () => {
    expect(player).toContain('{html && ownerEdit.canEdit && (');
    expect(player).toContain('{html && !ownerEdit.canEdit && (');
    expect(player).toMatch(/Edit with AI/);
  });

  it('the detail sheet shows Edit with AI to the owner only, after the WhatsApp button', () => {
    const wa = sheet.indexOf('appUrl={`${window.location.origin}/store/app/${detailApp.id}`}');
    const edit = sheet.indexOf('{ownerEdit.isOwner && (');
    expect(wa).toBeGreaterThan(0);
    expect(edit).toBeGreaterThan(wa);
    expect(sheet).toContain("useEditWithAi(detailApp?.id, detailApp?.name || '')");
  });

  it('opening adopts the EXISTING session (nothing copied) and skips the "is yours now" banner', () => {
    expect(hook).toContain('writeRemixHandoff({ sessionId: target.sessionId, workspaceId: target.workspaceId, appName, edit: true })');
    expect(hook).not.toContain('/remix');
    expect(panel).toContain('if (!h || h.edit || remixAnnouncedRef.current) return;');
  });
});
