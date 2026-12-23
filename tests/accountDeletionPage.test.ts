import { describe, it, expect } from 'vitest';
import { ACCOUNT_DELETION, ACCOUNT_DELETION_TITLE } from '../src/content/legal/accountDeletion';
import { spaFallbackShouldDefer } from '../src/server/lib/spaFallback';
import { DELETE_ACCOUNT_PATH } from '../src/server/routes/legal';
import { USER_SCOPED_COLLECTIONS } from '../src/server/lib/DataRetentionManager';
import { WORKSPACE_SCOPED_COLLECTIONS } from '../src/server/lib/workspaceDataErase';

// Google Play requires an app that lets people create an account to publish a deletion URL that
// (1) names the app, (2) prominently gives the STEPS, and (3) says what is deleted, what is kept and
// for how long. These tests hold the page to those three, and hold its claims to the code.

describe('the page satisfies what Play actually asks for', () => {
  it('names the app and the Android package, so it is identifiable as ours', () => {
    expect(ACCOUNT_DELETION_TITLE).toMatch(/NavBharatAI/);
    expect(ACCOUNT_DELETION).toMatch(/com\.navbharat\.ai/);
  });

  it('leads with the IN-APP route, which is the half Play requires in the product itself', () => {
    expect(ACCOUNT_DELETION).toMatch(/Danger zone/);
    expect(ACCOUNT_DELETION).toMatch(/\*\*Delete account\*\*/);
    expect(ACCOUNT_DELETION).toMatch(/type the word \*delete\*/i);
  });

  it('also gives a route for someone who cannot reach the app', () => {
    expect(ACCOUNT_DELETION).toMatch(/info@navbharatai\.com/);
    expect(ACCOUNT_DELETION).toMatch(/## Or ask us to do it/);
    expect(ACCOUNT_DELETION).toMatch(/Delete my account/);
  });

  it('says what is deleted, what is kept, and the timeline', () => {
    expect(ACCOUNT_DELETION).toMatch(/## What is deleted/);
    expect(ACCOUNT_DELETION).toMatch(/## What is kept/);
    expect(ACCOUNT_DELETION).toMatch(/\*\*within 30 days\*\*/);
  });

  it('is honest about the carve-out rather than promising a clean wipe', () => {
    // A page that says "everything is deleted" while tax records are retained is the kind of
    // overstatement people rely on and then discover is untrue.
    expect(ACCOUNT_DELETION).toMatch(/Payment, invoice and tax records/);
    expect(ACCOUNT_DELETION).toMatch(/backup/i);
  });

  it('does not promise to delete what is not ours to delete', () => {
    // Disconnecting GitHub removes OUR access; the user's own repositories are untouched.
    expect(ACCOUNT_DELETION).toMatch(/does \*\*not\*\* delete anything in your own GitHub account/);
  });

  it('🔴 is honest about a PUBLISHED app: the person goes, the app stays (Q-766)', () => {
    /**
     * The page used to say "we do not remove a published app unless you ask", which this change makes
     * FALSE — deletion now unlists every listing automatically and strips the author out of it. The
     * three facts a reader needs are all consequences they cannot undo, so all three are stated:
     * the identity goes, the app is kept for whoever bought it, and a paid app stops being sellable
     * because there would be nobody to pay.
     */
    expect(ACCOUNT_DELETION).toMatch(/Your name, email address and\s*\n?\s*account link are removed from every listing you published/);
    expect(ACCOUNT_DELETION).toMatch(/\*\*The app itself is kept\*\*/);
    expect(ACCOUNT_DELETION).toMatch(/anyone who already\s*\n?\s*bought it can still open and run it/);
    expect(ACCOUNT_DELETION).toMatch(/can no longer be bought once your account is gone/);
    // And what was never public is deleted, which is the other half of the decision.
    expect(ACCOUNT_DELETION).toMatch(/never published \(waiting for review, or refused\) are \*\*deleted outright\*\*/);
    // The old, now-false promise must be gone, not merely contradicted somewhere further down.
    expect(ACCOUNT_DELETION).not.toMatch(/we do not remove a published app unless you ask/);
  });

  it('states the token-balance consequence instead of letting someone find out afterwards', () => {
    expect(ACCOUNT_DELETION).toMatch(/not refundable on deletion/i);
  });

  it('discloses automatic legacy retention before confirmation and does not promise every saved version is erased', () => {
    const limitation = ACCOUNT_DELETION.indexOf('Automatic deletion retains older records');
    expect(limitation).toBeGreaterThan(0);
    expect(limitation).toBeLessThan(ACCOUNT_DELETION.indexOf('## What is deleted'));
    expect(ACCOUNT_DELETION).toMatch(/chat and voice conversations, cross-device workspace copies, saved versions, hosted snapshots, engineering notes, app identity records and uploaded assets/);
    expect(ACCOUNT_DELETION).toMatch(/not deleted by guessing/);
    expect(ACCOUNT_DELETION).toMatch(/cannot confirm completion.*until ownership review finishes/);
    expect(ACCOUNT_DELETION).not.toMatch(/every saved version of every app you could have restored/);
  });
});

describe('the URL is actually served', () => {
  it('the SPA catch-all defers /delete-account to the real handler', () => {
    // Without this the route returns index.html with a 200 — a link that looks fine to a human and
    // fails every automated check Play runs against it.
    expect(DELETE_ACCOUNT_PATH).toBe('/delete-account');
    expect(spaFallbackShouldDefer(DELETE_ACCOUNT_PATH)).toBe(true);
    expect(spaFallbackShouldDefer('/delete-account/')).toBe(true);
  });
});

describe('the page and the deletion code do not drift apart', () => {
  it('everything the automated eraser wipes is described to the user in plain words', () => {
    // USER_SCOPED_COLLECTIONS is the verified registry DELETE /api/profile erases. If a collection is
    // added there, the user-facing description of "what is deleted" must grow with it — otherwise the
    // page silently understates what happens to someone's data.
    const described: Record<string, RegExp> = {
      free_answer_quota: /Free answer allowance and request records/i,
      users: /account record and profile/i,
      user_profiles: /account record and profile/i,
      user_sessions: /saved sessions and preferences/i,
      email_preferences: /notification emails you unsubscribed from/i,
      user_token_wallets: /wallet, token balance/i,
      user_costs: /usage records/i,
      user_build_history: /build history/i,
      agentv3_build_requests: /build history/i,
      chat_sessions: /chat history/i,
      // Added to the eraser on 2026-09-17; the policy promised erasure and nothing erased them.
      user_vault_pin: /App Lock PIN/i,
      agentv3_mcp_library: /saved connected services/i,
      // Added 2026-09-22 with "gift a promo code". Note what the page ALSO has to say: the codes
      // themselves survive, because a code already given away is somebody else's to redeem.
      gift_code_daily: /gift-code purchase tally/i,
      // Added 2026-09-30 with App Mart social.
      app_mart_reactions: /App Mart likes, dislikes and comments/i,
      app_mart_comments: /every comment and reply you wrote/i,
      app_mart_blocks: /people you blocked/i,
      app_mart_notifications: /your App Mart notifications/i,
      app_mart_creator_ids: /public creator code/i,
      app_mart_affinity: /what you like on App Mart/i,
      app_mart_follows: /creators you follow and the people who follow you/i,
      profile_avatars: /profile photo you uploaded/i,
      // Added 2026-10-05 with the Rate NavBharatAI card.
      platform_ratings: /rating of NavBharatAI/i,
      // Added 2026-10-06 (Q-700): the Supabase grant was in no erase path at all.
      supabase_connections: /connection to Supabase/i,
      supabase_pause_notices: /sleeping-database reminders/i,
      /**
       * Added 2026-10-08 (Q-760) — the four stores that held a WORKING CREDENTIAL and were in no erase
       * path at all. The page's existing "API keys and credentials you stored in the secrets vault"
       * line already covered the vault; the other three were described to nobody, which is why this
       * test failed the moment the registry grew. That is the direction it is meant to fail in.
       */
      user_secrets: /API keys and credentials\*\* you stored in the secrets vault/i,
      /**
       * Added 2026-10-08 (Q-701) — the personal data the REGISTRY never saw. Every one of these was
       * keyed to one person and in no erase path, because the census could only see EXPORTED
       * `*_COLLECTION` constants and each of these names is a private constant or an inline literal.
       * They are grouped on the page on purpose: twenty-one separate bullets would be a wall nobody
       * reads, and the point of this page is that somebody actually reads it.
       */
      conversation_memory_v1: /chat and voice memory/i,
      professional_user_memory: /what a professional assistant had noted about you/i,
      sonic_voice_memory: /the voice-chat turns/i,
      agentv3_conversations: /build conversation you had with the builder/i,
      userPrefs: /builder settings and the record of what the builder learned/i,
      user_brain_v3: /the lessons it kept/i,
      user_mistakes_v3: /the mistakes ledger/i,
      user_diagnostics_v3: /diagnostics report of your own last build/i,
      terminal_daily_usage: /terminal seconds/i,
      tool_daily_usage: /tool and picture calls/i,
      ai_usage_logs: /the AI usage rows behind/i,
      agentv3_onboarding_credits: /your free-build credit/i,
      agentv3_rewarded_ad_ledger: /rewarded-ad credit ledger/i,
      wallet_balance_alerts: /the balance warnings we had already sent you/i,
      professional_passes: /professional pass/i,
      user_notification_reads: /which admin notices you had already read/i,
      zip_uploads: /\.zip archives/i,
      agentv3_sheet_files: /spreadsheets you gave to a build/i,
      user_saved_maps: /saved game maps.*My maps/i,
      shares: /share links/i,
      // Added 2026-11-26 (Q-3702): the native build rows, erased after their files.
      mobile_native_builds: /phone app builds.*\.apk \/ \.aab/i,
      // Added 2026-11-27 (Q-3703, admin decision (a)): the keys go with the account, said with the consequence
      // and the download step, because the loss is permanent for an app already on Google Play.
      mobile_signing_keys: /saved app signing keys.*can never again publish an update.*\*\*download\*\* each one/is,
      mobile_signing_key_events: /the record of when each key was used/i,
      pwa_apps: /instantly-hosted apps/i,
      user_referrals: /referral record/i,
      /** Said with its limit, because half of this one is not ours to do. */
      custom_domains: /connected domains.*not\*\* change anything at your/is,
      /**
       * Added 2026-10-09 (Q-701 PR B). All three were ALREADY classified `workspace` before Q-701 and
       * were in no erase path, because that kind carried no obligation. `site_uptime` turned out not to
       * be workspace-keyed at all — its doc id is the domain — so it is a user entry now.
       */
      site_uptime: /the uptime history we kept for it/i,
      /**
       * Added 2026-10-09 (Q-762, Q-765). All three were `blocked` in the census — not forgotten —
       * because their document ids could not be searched by. Two writers now store `userId`; the
       * third always did.
       */
      adrDecisions: /the design decisions it recorded for each\s*\n?\s*project/i,
      techDebt: /the list of rough edges it was tracking in your code/i,
      app_ai_apps: /AI identity of each app you published/i,
      api_keys: /NavBharatAI API keys/i,
      bots: /chat bots/i,
      webhooks: /addresses NavBharatAI posted your build events to/i,
      /**
       * Added 2026-10-09 (Q-767). Q-767 came to `analytics_events` for its missing retention window and
       * found it was in no erase path either — one row per event carrying the real uid, surviving the
       * account. The page says the 30-day window too, so a reader is not left thinking this is the only
       * thing that ever removes them.
       */
      analytics_events: /record of which screens and actions you used/i,
      /**
       * Q-682. `teams` was classified `platform` on a half-truth — a team outlives a MEMBER, but
       * `teamId === owner uid`, so the document is the owner's own and nothing ever deleted it.
       */
      teams: /a team belongs to the account that created it/i,
    };
    for (const { collection } of USER_SCOPED_COLLECTIONS) {
      const phrase = described[collection];
      expect(phrase, `deletion page must describe the "${collection}" data it erases`).toBeDefined();
      expect(ACCOUNT_DELETION).toMatch(phrase);
    }
  });
});

/**
 * THE APPS HALF — automated on 2026-09-04, after PROGRESS.md carried it as an OPEN root cause twice:
 * "built-app files stored outside those seven collections are not covered by the automated erase".
 *
 * The page already promised "your projects and built apps, including their files"; until now that
 * promise was kept only by a human completing the emailed request. The automated eraser now covers it,
 * and this pins the two halves together in the direction that actually matters: a collection added to
 * the eraser must stay described, so the page can never quietly understate what happens.
 */
describe('the built-app eraser and the page do not drift apart', () => {
  it('the page tells the user their built apps and their files are erased', () => {
    expect(ACCOUNT_DELETION).toMatch(/projects and built apps/i);
    expect(ACCOUNT_DELETION).toMatch(/including their files/i);
  });

  it('every workspace-scoped collection the eraser wipes is covered by that description', () => {
    const described: Record<string, RegExp> = {
      workspace_files_v3: /projects and built apps.*including their files/is,
      workspace_assets_v3: /projects and built apps.*including their files/is,
      workspace_checkpoints_v3: /projects and built apps/i,
      workspace_embeddings_v3: /projects and built apps/i,
      workspace_memory_v3: /projects and built apps/i,
      workspace_diagnostics_v3: /build history and diagnostics/i,
      build_report_numbers: /the reports of past builds and their report numbers/i,
      workspace_manual_edits_v3: /projects and built apps/i,
      project_plans_v3: /projects and built apps/i,
      // 2026-11-14: a project's verified versions and its saved brief/requirements are part of the project.
      project_revisions_v3: /projects and built apps/i,
      project_requirements_v3: /projects and built apps/i,
      app_engineering_memory_v1: /projects and built apps/i,
      app_ai_settings: /projects and built apps/i,
      build_history_v2: /build history and diagnostics/i,
      build_sessions_v2: /build history and diagnostics/i,
      // Q-134 (2026-10-05): two stores the erase now reaches, each named on the page.
      workspace_user_actions_v1: /the list of things the builder asked you to do/i,
      code_reviews: /the review comments left on them/i,
      /**
       * Added 2026-10-08 (Q-701) — twelve stores keyed by the workspace id that the eraser's range
       * already reaches but the registry never listed, so none of them was erased. Two more were
       * found and deliberately left OUT rather than registered on a guess: `app_ai_apps` (doc id is
       * the APP id) and `build_history` (doc id is a bare sessionId) — neither is inside the
       * `agentv3-{uid}-` range, and both are recorded in `BUILD_REPORT_QUEUE.md`.
       */
      agentv3_attachment_memory: /everything the builder kept about each app/i,
      agentv3_build_outcome: /its build state/i,
      buildTraces: /decisions it took/i,
      build_queues_v3: /its build state/i,
      incrementalCache: /the caches it reused between builds/i,
      agentv3_provider_state: /its build state/i,
      workspace_traceability: /everything the builder kept about each app/i,
      migrationHistory: /everything the builder kept about each app/i,
      mega_roadmaps_v3: /its plan and roadmap/i,
      sboms: /the software bill of materials/i,
      // Q-784: hidden from the collection census by its constant's name (`REMIX_ORIGINS`), so it sat in
      // no erase path while the census reported every store accounted for.
      nav_store_remix_origins: /which App Mart app it was remixed from/i,
      site_configs: /the app's own site settings/i,
      agentv3_mcp_servers: /the outside services it was wired to talk to/i,
      agentv3_deployments: /our record of where it/i,
      agentv3_sandboxes: /the sandbox it ran in/i,
      nbai_app_data: /the records your app stored in the NavBharatAI database/i,
    };
    for (const { collection } of WORKSPACE_SCOPED_COLLECTIONS) {
      const phrase = described[collection];
      expect(phrase, `deletion page must describe the "${collection}" data it erases`).toBeDefined();
      expect(ACCOUNT_DELETION).toMatch(phrase);
    }
  });

  it('the user-scoped subcollections the erase now reaches are named on the page (Q-134)', () => {
    expect(ACCOUNT_DELETION).toMatch(/the push-notification address of each phone you signed in on/);
    expect(ACCOUNT_DELETION).toMatch(/the mentions sent to you inside NavBharatAI/);
    expect(ACCOUNT_DELETION).toMatch(/which instructions each build ran with/);
  });

  it('it does NOT claim to delete the user\'s own GitHub repositories', () => {
    // We hold `repo workflow read:user user:email` — GitHub requires the separate `delete_repo` scope
    // to remove a repository, so we cannot, and the repo lives in the USER's account anyway. The page
    // must keep saying so: promising a deletion we cannot perform is the worse failure here.
    expect(ACCOUNT_DELETION).toMatch(/does \*\*not\*\* delete anything in your own GitHub account/i);
  });
});
