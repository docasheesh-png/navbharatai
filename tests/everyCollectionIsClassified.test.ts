/**
 * EVERY FIRESTORE COLLECTION MUST BE CLASSIFIED, OR THIS FAILS.
 *
 * 🔴 THE CLASS THIS EXISTS FOR — a hand-maintained registry that a new store has to be added to by a
 * human, where the omission is invisible from every direction. It produced two real defects, both of
 * them breaking a promise the Privacy Policy had already published:
 *
 *   · `site_analytics` — the policy says visitor counts "are kept for 30 days". Nothing deleted them.
 *     It was in neither `RETENTION_POLICIES` nor `RETAINED_INDEFINITELY`, and it was not in
 *     `GROWING_COLLECTIONS` either — so the Load board's storage warning could not see it. That
 *     inventory's own comment reads "verified by reading each store on 2026-09-07"; the beacon shipped
 *     on 2026-09-10, three days later.
 *   · `user_vault_pin` and `agentv3_mcp_library` — both keyed by the uid, both personal data, both
 *     missing from `USER_SCOPED_COLLECTIONS`, so neither was erased when an account was deleted, while
 *     Section 9 promises erasure within 30 days.
 *
 * ⚠️ A COLLECTION IS GUILTY UNTIL LISTED, which is the point: the table below must name every exported
 * `*_COLLECTION` constant in the server, so a NEW store fails CI until somebody decides what it is.
 * That decision is cheap when the store is being written and nearly impossible to notice later.
 *
 * 🔒 The classification is not a label — each kind carries an obligation this test then enforces.
 */
import { describe, it, expect } from 'vitest';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, resolve } from 'node:path';
import {
  RETENTION_POLICIES, RETAINED_INDEFINITELY, USER_SCOPED_COLLECTIONS,
} from '../src/server/lib/DataRetentionManager';
import { WORKSPACE_SCOPED_COLLECTIONS } from '../src/server/lib/workspaceDataErase';
// Q-766: the obligation behind the `de-identified` kind — which identity fields a kept listing loses.
import { LISTING_POLICIES } from '../src/server/lib/publishedListingErase';

const root = resolve(__dirname, '..');

/**
 * What each collection IS, and therefore what must be true of it.
 *
 *  · `user`      — keyed by the uid. MUST be in `USER_SCOPED_COLLECTIONS` (account deletion erases it).
 *  · `workspace` — keyed by a workspaceId. MUST be in `WORKSPACE_SCOPED_COLLECTIONS` (erased with the app).
 *  · `platform`  — ours: a lease, a counter, a bucket, a day rollup. No user owns it.
 *  · `retained`  — grows and is purged on a clock. MUST have a `RETENTION_POLICIES` entry.
 *  · `forever`   — grows and is kept DELIBERATELY. MUST have a `RETAINED_INDEFINITELY` entry (with its reason).
 *  · `de-identified` — a PUBLIC listing kept on account deletion with the person stripped out of it.
 *      MUST have a `LISTING_POLICIES` entry naming the identity fields it clears.
 *  · `blocked`   — its obligation is NOT met, and a queue row owns the reason. MUST name a `Q-###`.
 *
 * 🔴 `workspace` CARRIED NO OBLIGATION UNTIL Q-701 (2026-10-08), and that is how twelve stores of the
 * user's own app data sat in no erase path while this file called them classified. A label with nothing
 * behind it reads as coverage; `user` and `retained` always had a consequence, `workspace` did not.
 *
 * 🔴 AND `forever` DID NOT EXIST UNTIL Q-767 (2026-10-09) — the same defect, one kind over. There was no
 * label for a store kept for ever ON PURPOSE, so `payment_transactions`, `app_builds` and `hosting_usage`
 * were all filed as `platform`, the one kind that obliges nothing, each with a `why` that CLAIMED a
 * `RETAINED_INDEFINITELY` entry while nothing here checked that the entry existed. Prose is not a
 * registry. Deleting that entry would have left the store silently unaccounted for and this file green,
 * which is exactly the state Q-701 was opened to end.
 *
 * 🔒 `blocked` EXISTS SO THAT "UNRESOLVED" CANNOT BE SILENT — the sixth absolute rule as a test. A store
 * whose erasure is undecided, or whose retention window nobody has chosen, is not quietly mislabelled
 * `platform` to make this file pass: it is `blocked`, and the reason must name the row that owns it. A
 * row that is closed while the store is still here will fail the queue's own guards, not this one, which
 * is the right division: this test proves the store is ACCOUNTED FOR, not that the work is done.
 */
type Kind = 'user' | 'workspace' | 'platform' | 'retained' | 'forever' | 'de-identified' | 'blocked';
/**
 * `user`-kind collections erased by a DEDICATED MODULE rather than by `USER_SCOPED_COLLECTIONS`.
 *
 * Each entry says where the erasure lives, how `DELETE /api/profile` calls it, and why the registry
 * could not hold it. The test above reads those files rather than taking this map's word for it.
 */
const DERIVED_ERASER = 'src/server/lib/derivedIdErase.ts';
const DERIVED_CALL = 'deleteUserDerivedIdData\\(';
const USER_ERASED_BY_MODULE: Record<string, { file: string; calledAs: string; why: string }> = {
  pro_attachment_owners_v1: {
    file: 'src/server/lib/proAttachmentStore.ts',
    calledAs: 'proAttachmentStore\\.erase\\(',
    why: 'verified-owner private originals require object-first erasure; generic metadata deletion would orphan bytes. Empty upload-blocking fence remains to prevent concurrent resurrection.',
  },
  user_workspaces: {
    file: 'src/server/lib/syncWorkspaceErase.ts',
    calledAs: 'eraseSyncedWorkspace\\(',
    why: 'the document whose id is the uid is only a MANIFEST; the payload is in `{uid}__c{i}` chunks, '
      + 'so a `docId` entry would strand bytes; the dedicated module now refuses legacy owner/chunk '
      + 'key collisions and retains them pending verified migration (Q-763)',
  },
  /**
   * 🔴 THE THIRD REACHABILITY SHAPE (2026-10-09). Four `blocked` rows here — Q-761, Q-762 (twice) and
   * Q-764 — were ONE root cause: a doc id BUILT from a key rather than equal to one. Neither registry
   * can express that, so each store was correctly judged unreachable and correctly recorded, and the
   * recording was all that ever happened. `derivedIdErase.ts` resolves the key first — from the uid,
   * from the user's `bots`, from `user_build_history` and the workspace id range — and then deletes
   * the exact id, which also means it fixes documents ALREADY written, where adding a uid field to the
   * writer would not have.
   */
  bot_sessions: {
    file: DERIVED_ERASER,
    calledAs: DERIVED_CALL,
    why: 'the id is `${botId}_${chatId}`, so the key is the BOT — resolved from `bots where ownerUid == uid` '
      + 'before the cascade deletes those bots, then swept as an id range (Q-761)',
  },
  /**
   * 🔴 THE FOURTH REACHABILITY SHAPE (Q-784). Not a derived doc ID this time — a random one, with the
   * owner in a `workspaceId` FIELD. Equality on the uid cannot match it (one person has many workspace
   * ids) and the document-id range cannot see it (the id says nothing about anybody), so account
   * deletion had no query for it at all and every build event of every app survived the account.
   */
  build_events: {
    file: DERIVED_ERASER,
    calledAs: DERIVED_CALL,
    why: 'appended with `.add()`, so the id is random; the only link to a person is the `workspaceId` '
      + 'field; the registered `planWorkspaceFieldErase` path currently refuses all legacy prefix-only '
      + 'attribution, retaining these records pending independently verified ownership (Q-784)',
  },
};

const CLASSIFICATION: Record<string, { kind: Kind; why: string }> = {
  agentv3_sandbox_orphans: { kind: 'forever', why: 'Minimal resource cleanup authority, not anonymous platform data or app content: unresolved provider identity survives account deletion until cleanup succeeds; handled records become digest-keyed status/time-only replay fences. Workspace/user identity is never stored; explicit retention registry owns the exception.' },
  pro_attachment_owners_v1: { kind: 'user', why: 'verified-owner original files and bounded private metadata; dedicated object-first explicit account deletion, with empty blocked owner fence retained to prevent resurrection' },
  voice_ai_operations: { kind: 'forever', why: 'uid/canonical-owner financial holds, refunds and terminal request replay tombstones, not anonymous platform data. Retained across account deletion like hosting_billing and nav_store_pending_credits; deletion could erase refundable money or re-arm an old charge. No text, audio or credentials.' },
  voice_ai_control: { kind: 'platform', why: 'one server-owned minute document replaced in place with only numeric bucket and count; no uid, owner, request identity, prompt or audio. Global admission throttling, not user-owned content or a growing request history.' },
  session_revocations: { kind: 'forever', why: 'Minimal server-only monotonic security tombstone; deletion could revive revoked sign-in origins. Explicitly retained without tokens/contact details, not ordinary user content.' },
  email_preferences: { kind: 'user', why: 'which notification-email categories a person unsubscribed from (emailUnsubscribe.ts); doc id = uid, no address; erased with the account (USER_SCOPED_COLLECTIONS)' },
  free_answer_quota: { kind: 'user', why: 'hash-keyed user/guest answer counters and replay receipts expire after eight days; reusable principals refresh expiry on admission and scheduled deletion transactionally rechecks their live lease. Verified account erasure selects exact user principalHash; shared guest IP attempts have no account owner' },
  free_chat_chain: { kind: 'retained', why: 'mixed server-owned safety records: only immutable date-scoped counters and fully settled days expire by their explicit deadline. Pending paid holds and request replay tombstones never expire; reused quota/cooldown authorities are bounded live-window documents. State cache/sticky expire separately and administrator actions retain 180 days; no prompts or raw customer uid are stored in quota/spend records' },
  live_ai_registry: { kind: 'forever', why: 'server-owned model price/control evidence, including administrator login identities and review reasons, not inference prompts; immutable catalog chunks and administrator actions are deliberately retained, while sync/routing caches are bounded. RETAINED_INDEFINITELY records this choice rather than calling the entire tree bounded' },
  admin_failed_report_autopsies: { kind: 'retained', why: 'admin-authored report-linked review notes, keyed by a hash of workspace/history, NOT system configuration; 180 days after updatedAt like admin_build_triage, with transaction-fenced children-first expiry of revisions and mutation receipts; does not claim synchronous diagnostic or account erasure' },
  agentv3_build_requests: { kind: 'user', why: 'bounded digest/status request replay tombstones, no raw inputs; explicit verified ownerId account erasure, account-lifetime retention prevents old UUID replay' },
  admin_failed_report_oauth_clients: { kind: 'platform', why: 'OAuth dynamic client registrations for the owner-only failed-report connector (failedReportOAuth.ts): client name, redirect URLs and a HASHED secret, capped at 100 in a transaction, 30-day expiry, expired rows swept on the next registration — no customer data' },
  admin_failed_report_oauth_requests: { kind: 'platform', why: 'pending owner-consent requests for that connector (failedReportOAuth.ts): client id, redirect URL, PKCE challenge, and after approval a HASHED one-time code; capped at 100, 10-minute expiry (2 minutes once approved), deleted on denial or code exchange, expired rows swept on the next request — no customer data' },
  admin_failed_report_access: { kind: 'platform', why: 'bounded owner-issued report-access configuration (at most 100 hashed credentials, transaction-enforced); not customer-owned data, 30-day authentication expiry, owner revocation removes the record' },
  routing_decisions: { kind: 'retained', why: 'Traffic Manager P4 routing decision records: fixed fields only (surface, path, outcome, failure category, provider label, model id, latency, reported token counts, skip reasons, hashed request id); no uid, prompt, answer or key; 30 days (owner decision 4)' },
  routing_slo_daily: { kind: 'retained', why: 'Traffic Manager P4 complete SLO counters: one doc per day, surface and server instance holding outcome totals only; no user or content; 35 days' },
  provider_health_shared: { kind: 'platform', why: 'Traffic Manager P3 shared provider health: ONE server-owned document per provider, overwritten in place on a state change (provider label, up/down/suspended, failure kind, recovery time, model id, random instance id); no uid, prompt, key or provider message, and it never grows with traffic' },
  admin_traffic_control: { kind: 'forever', why: 'Traffic Manager V2 control store: ONE current document of gateway/surface/provider/model switches; deleting it would silently undo an emergency OFF or a drain' },
  admin_traffic_control_revisions: { kind: 'forever', why: 'immutable copy of every control revision (admin changes only, rate-limited, MFA-gated), the rollback source; deleting one breaks rollback and the audit chain' },
  admin_traffic_control_audit: { kind: 'forever', why: 'who changed the traffic controls, when, why, and what changed (no prompts, no keys); the security audit trail for routing changes' },
  admin_provider_switches: { kind: 'forever', why: 'the AI provider on/off switches: one state doc with a bounded 50-change history; deleting it would switch every provider back on' },
  admin_api_provider_accounts: { kind: 'forever', why: 'the admin’s own note of which login each outside API account uses — one small doc per provider, replaced in place, cleared by the admin' },
  admin_build_report_counter: { kind: 'forever', why: 'singleton counter for permanent build report numbers (every outcome); deleting it would let a number be issued twice' },
  build_report_numbers: { kind: 'workspace', why: "one row per build report holding its permanent number, keyed `${workspaceId}~${startedAt}`; erased with the workspace and on the report's own 180-day clock" },
  admin_failed_report_numbers: { kind: 'forever', why: 'singleton counter for permanent failed-build report numbers (max+1 on retain); deleting it would allow reuse and break agent references' },
  user_vault_pin:      { kind: 'user', why: "the user's App Lock PIN record — doc id IS the uid" },
  agentv3_mcp_library: { kind: 'user', why: "the user's saved MCP servers — doc id IS the uid" },
  supabase_connections: { kind: 'user', why: "the user's Supabase OAuth grant (encrypted tokens) — doc id IS the uid; erased with the account" },
  supabase_pause_notices: { kind: 'user', why: "what an owner was last told about a sleeping Supabase database (supabasePauseWatch.ts) — `userId` field, erased with the account" },
  platform_ratings:    { kind: 'user', why: "the user's 1–5 star rating of NavBharatAI and its note (platformRatingStore.ts) — doc id IS the uid, erased with the account" },

  site_configs:        { kind: 'workspace', why: "per-app config, doc id is the workspaceId" },
  agentv3_mcp_servers: { kind: 'workspace', why: "per-app MCP wiring, doc id is the workspaceId" },
  /**
   * 🔴 CORRECTED 2026-10-09 (Q-701 PR B). This said `workspace`, with the reason "one record per
   * connected domain, not per user" — a sentence that argues against its own label. Its doc id IS the
   * domain (`siteUptimeStore.ts:12`), so the workspace eraser's `agentv3-{uid}-` range could never
   * reach it, and nothing erased it. The body carries `userId` (`siteUptime.ts:81`), so it is reached
   * exactly by the user registry, which is now where it is. Found by the new `workspace`-kind
   * obligation on its first run, together with `site_configs` and `agentv3_mcp_servers`.
   */
  site_uptime:         { kind: 'user', why: "the uptime record of one person's connected domain — doc id is the DOMAIN, reached by its `userId` field" },
  app_engineering_memory_v1: { kind: 'workspace', why: "the app's requirement ledger, issues and change log — doc id is the workspaceId, erased with the workspace (changeEngine)" },
  app_ai_settings:     { kind: 'workspace', why: "the owner's switch for NavBharatAI AI inside their app — doc id is the workspaceId, erased with the workspace" },
  nbai_app_data:       { kind: 'workspace', why: "the app's shared database — doc id is the workspaceId; records and ops sit underneath and are erased with it (sharedDataStore.ts)" },

  hosted_deploy_leases: { kind: 'platform', why: 'one doc per workspace while a server deploy runs (hostedDeployments.ts), deleted when it ends and stale after the longest possible deploy — a lock, not a record' },
  hosted_deploy_attempts: { kind: 'retained', why: "one doc per server deploy attempt: its states, a failure category and the owner's uid (hostedDeployments.ts); purged at 180 days" },
  agentv3ProviderHealth: { kind: 'platform', why: 'one doc (`silence`): per model rung, the timestamps (last 24 h, at most 8) it sent nothing before we stopped waiting (providerSilenceMemory.ts, autopsy ca99778e); no uid, no workspace, no person in it' },
  job_leases:          { kind: 'platform', why: 'one doc per job id; a lease that expires by its own clock' },
  job_runs:            { kind: 'platform', why: 'one doc per scheduled job id: when it last ran (schedulerTick.ts, Q-159); replaced in place, no person in it' },
  payment_reversal_cursors: { kind: 'platform', why: "one doc per store rail: the newest voided purchase already applied (playVoidedPurchases.ts, Q-690); a timestamp replaced in place, no person in it" },
  domain_autopublish:  { kind: 'platform', why: 'one once-only marker per connected domain: which app was auto-published to it and when (domainAutoPublish.ts, Q-163); no uid, replaced in place' },
  agentv3_build_leases: { kind: 'platform', why: 'one doc per BUILDING workspace, deleted when the build ends and stale after 90 s — holds a uid only while that build runs (workspaceBuildLease.ts)' },
  metrics_timeline:    { kind: 'platform', why: 'one doc per time bucket — see the SCALE-PLAN entry' },
  monitor_alert_state: { kind: 'platform', why: 'a single document holding alert episodes' },
  app_mart_signals:    { kind: 'platform', why: 'one doc per UTC day: anonymous per-app engagement counters for App Mart For You (appMartSignals.ts); no uid; only the last 28 days are read' },
  app_mart_affinity:   { kind: 'user', why: 'doc id IS the uid: topic/creator weights for that person’s own For You feed (appMartSignals.ts), erased with the account' },
  web_risk_budget:     { kind: 'platform', why: 'one doc per calendar month, replaced in place' },
  agentv3_engine_use:  { kind: 'platform', why: 'one doc per day of engine use' },
  agentv3_engine_day:  { kind: 'platform', why: 'one doc per day of per-engine requests, failures, times and reasons (admin Build Engines)' },
  platform_settings:   { kind: 'platform', why: 'admin-set platform knobs (the build discount, buildDiscount.ts); one doc per setting, no person in it' },
  image_free_paid_daily: { kind: 'platform', why: 'one doc per UTC day — the platform-wide count of free-tier images a PAID engine served; no person in it' },
  explorer_repair_weak_daily: { kind: 'platform', why: 'one doc per UTC day — the platform-wide count of free-tier explorer repairs attempted; no person in it' },
  fleet_mistakes_v3:   { kind: 'platform', why: 'cross-fleet learning, keyed by the mistake, not a person' },
  agentv3_free_chains: { kind: 'retained', why: "a free build's unattended-time counter per workspace (Q-130); ignored after 6 h, purged after a day" },
  admin_audit_log:     { kind: 'retained', why: 'every admin action with who, why and the ids touched (admin panel audit PR 3); kept 180 days' },
  /**
   * 🔴 `gift_codes` IS DELIBERATELY NOT USER-SCOPED, for the same shape of reason `takedown_records`
   * is not: the thing it records does not belong solely to the person named in it. A purchased gift
   * code is value sitting in SOMEBODY ELSE's hands — bought with real money and given away — so
   * erasing it because the BUYER closed their account would destroy a stranger's property and take
   * the payment with it. It is also a payment record, which is the first of Privacy Policy §9's four
   * stated exceptions to erasure.
   */
  gift_codes:          { kind: 'platform', why: 'one doc per minted code; the doc id IS the code, and an unredeemed one is value in a third party\'s hands that must outlive the buyer\'s account' },
  bill_of_supply:      { kind: 'forever', why: "a STATUTORY tax document, one doc per charged purchase (`{ownerId}__{sourceRef}`, receiptStore.ts). `payment_transactions`' own class: tax law requires the issuer to keep it and Privacy §9 names it as an exception to erasure — so it is NOT erased with the account and is NOT on a timer. A receipt a clock deletes is one the issuer cannot produce when asked (#3734)" },
  bill_of_supply_counters: { kind: 'forever', why: "ONE `global` doc holding the gap-free receipt sequence (receiptStore.ts). Deleting it restarts numbering and re-issues numbers that ALREADY EXIST — a legal defect bought with one document of storage — and it never grows, so a timer saves nothing (#3734)" },
  house_ads:           { kind: 'platform', why: "one doc per admin-made house ad (houseAdStore.ts): the admin's own product's name, text, link, places and dates. No user owns it, it holds no personal data, and it is capped at HOUSE_AD_MAX_COUNT documents" },
  house_ad_images:     { kind: 'platform', why: "the picture of a house ad, one doc under the same id as its ad (houseAdStore.ts), kept apart so the public list never reads picture bytes. Deleted with its ad; it holds no personal data" },
  promo_codes:         { kind: 'platform', why: "one doc per admin-made promo code (adminPromoStore.ts); the doc id IS the code and it belongs to the campaign, not to any one redeemer — each person's redemption is its own payment_transactions record" },
  gift_code_daily:     { kind: 'user', why: "one doc per buyer per UTC day bounding chargeback exposure; it is that person's own purchase tally and nothing needs it once the account is gone" },

  mobile_native_builds: { kind: 'user', why: 'one row per native .apk/.aab build, `userId` field (nativeBuildStore.ts); erased with the account after eraseUserNativeArtifacts deletes the files (Q-3702)' },
  mobile_signing_keys: { kind: 'user', why: "the user's SEALED app signing keys, one per (user, app id), `userId` field; erased with the account by the admin's decision (a) in Q-3703 — the Danger zone warns first and offers each key's download" },
  mobile_signing_key_events: { kind: 'user', why: "the audit trail of a signing key (imported / generated / used / exported / deleted, `userId` field); erased with the account after the keys (Q-3703), and a build's 'used' event is written only while its key row exists" },
  mobile_build_outcomes: { kind: 'retained', why: 'one doc per UTC day: how many .apk/.aab/.ipa builds finished and of what — counts only, no person in it, purged at 400 days' },
  mobile_build_counted:  { kind: 'retained', why: 'one marker per finished run so a POLLED status endpoint cannot count it twice; the id is a digest and the body names no owner' },
  referral_claim_outcomes: { kind: 'retained', why: 'one doc per UTC day: how many referral claims were tried, paid or refused and why — counts only, no person in it, purged at 400 days' },
  auth_otp_outcomes:       { kind: 'retained', why: 'one doc per UTC day: how many mobile OTPs were sent, verified or failed and the latest scrubbed reason per failure kind — no number, uid or address in it, purged at 90 days' },
  referral_claim_people:   { kind: 'retained', why: 'one marker per (person, day) so the claim tally counts people, not app opens; the id is a digest of (day, uid) and the body a timestamp; purged at 7 days' },
  site_analytics:      { kind: 'retained', why: 'visitor day-counts; the policy promises 30 days' },
  app_mart_reactions:  { kind: 'user', why: "a person's 👍/👎 on App Mart apps — one doc per (app, person), `uid` field" },
  app_mart_comments:   { kind: 'user', why: "a person's App Mart comments and replies — `uid` field; counts are counted from these, so an erase keeps them true" },
  app_mart_blocks:     { kind: 'user', why: "the people whose comments a reader chose not to see — doc id IS the uid" },
  app_mart_notifications: { kind: 'user', why: "a creator's grouped App Mart notifications, filed under `recipientUid`; also purged at 90 days" },
  app_mart_creator_ids: { kind: 'user', why: 'which account a public creator code belongs to, so a profile can open — holds `uid`, never returned to a client' },
  profile_avatars:     { kind: 'user', why: 'an uploaded profile photo, one doc per person under their public creator code — erased with the account' },
  app_mart_follows:    { kind: 'user', why: 'who follows which App Mart creator — one doc per (follower, creator), erased from both ends with either account' },
  app_mart_comment_reports: { kind: 'retained', why: 'what readers reported about App Mart comments — a safety record kept 180 days, like safety_flags' },
  safety_flags:        { kind: 'retained', why: 'flagged messages; the policy promises 180 days' },
  takedown_records:    { kind: 'retained', why: 'removal records; IT Rules 2021 require 180 days' },

  // ══ Q-701 (2026-10-08): the 98 the scan could not see until it was widened ═══════════════════════
  // Every key below was read at its own store. Where a store is `blocked`, the row named in `why` owns
  // it — nothing here is labelled to make the file pass.

  // ── Already erased with the account (registered in Q-760 and Q-701 PR A) ───────────────────────
  users:                   { kind: 'user', why: 'the account record — doc id IS the uid' },
  user_profiles:           { kind: 'user', why: 'name, email, phone, picture — doc id IS the uid' },
  user_sessions:           { kind: 'user', why: 'the saved session and preferences — doc id IS the uid' },
  user_token_wallets:      { kind: 'user', why: 'the wallet and token balance — doc id IS the uid' },
  user_costs:              { kind: 'user', why: "per-build real cost, a `userId` field; also RETAINED_INDEFINITELY as the money trail" },
  user_build_history:      { kind: 'user', why: "the person's own build history, a `userId` field" },
  user_secrets:            { kind: 'user', why: "the person's own API keys and database passwords (Q-760) — a `user_id` field; soft-deleted rows keep their ciphertext, so the query takes those too" },
  api_keys:                { kind: 'user', why: 'a live NavBharatAI API key (Q-760) — `userId` field; findByHash never checked that the owner still existed, so deleting the row IS the auth fix' },
  bots:                    { kind: 'user', why: "a bot's token AND appSecret (Q-760) — an `ownerUid` field; credentials for a third-party messaging platform" },
  webhooks:                { kind: 'user', why: 'the outbound URLs we POST build events to (Q-760) — doc id IS the uid' },
  conversation_memory_v1:  { kind: 'user', why: "the semantic memory of the person's chats — a `userId` field (ConversationMemoryStore.ts:70)" },
  professional_user_memory: { kind: 'user', why: 'what a professional assistant remembered about the person — a `userId` field' },
  sonic_voice_memory:      { kind: 'user', why: 'voice-chat turns at ambiguous composite keys can mix owners while retaining the original parent userId; the registered eraser refuses historical attribution and retains these rows' },
  agentv3_conversations:   { kind: 'user', why: 'build conversations with `turns`/`timeline` children; legacy workspace-keyed rows may hold mixed-owner turns, so the registered eraser retains them with an ownership refusal' },
  user_diagnostics_v3:     { kind: 'user', why: "the person's own latest diagnostics report — doc id IS the uid" },
  user_notification_reads: { kind: 'user', why: 'which admin notices they had read — doc id IS the uid' },
  userPrefs:               { kind: 'user', why: 'their builder preferences — doc id IS the uid' },
  user_brain_v3:           { kind: 'user', why: 'what the engine learned about them — doc id IS the uid' },
  user_mistakes_v3:        { kind: 'user', why: 'their mistakes ledger — doc id IS the uid' },
  terminal_daily_usage:    { kind: 'user', why: 'terminal seconds used today — doc id IS the uid' },
  tool_daily_usage:        { kind: 'user', why: 'tool and image calls today — id is `${uid}__${bucket}`, so it is reached by the `userId` FIELD' },
  professional_passes:     { kind: 'user', why: 'their professional pass — doc id IS the uid' },
  wallet_balance_alerts:   { kind: 'user', why: 'what they were last warned about their balance — doc id IS the uid' },
  agentv3_onboarding_credits: { kind: 'user', why: 'their free-build credit — doc id IS the uid' },
  agentv3_rewarded_ad_ledger: { kind: 'user', why: 'their rewarded-ad views and free-build credits — doc id IS the uid' },
  agentv3_onboarding_daily: { kind: 'platform', why: 'platform-wide daily free-build budget counter keyed by YYYY-MM-DD' },
  agentv3_onboarding_devices: { kind: 'platform', why: 'SHA-256 device hash anti-abuse dedup for the free first build (no raw device id)' },
  zip_uploads:             { kind: 'user', why: 'a .zip they uploaded to a build — a `uid` field' },
  agentv3_sheet_files:     { kind: 'user', why: 'a spreadsheet they uploaded — a `uid` field' },
  user_saved_maps:         { kind: 'user', why: 'a game map they saved to their map library (plan, seed, name, picture) — a `uid` field' },
  shares:                  { kind: 'user', why: 'a share link of their app — an `ownerId` field holding the verified uid' },
  custom_domains:          { kind: 'user', why: "NavBharatAI's record of a domain they connected — a `userId` field. Erasing it removes OUR record only; the registrar and host are not ours to touch, and the deletion page says so" },
  pwa_apps:                { kind: 'user', why: 'an instantly-hosted app of theirs — a `userId` field. Unlike an App Mart listing it has no buyer, so it is a plain erase' },
  ai_usage_logs:           { kind: 'user', why: 'their chat AI usage rows — a `userId` field, the same shape as `user_costs`' },
  user_referrals:          { kind: 'user', why: 'their own referral code and claims — doc id IS the uid. A payout recorded under somebody ELSE\'s referral is that person\'s record and stays' },

  // ── The user's app, erased with the workspace (registered in Q-701 PR A) ──────────────────────
  workspace_files_v3:        { kind: 'workspace', why: "the app's source code — doc id is the workspaceId, `files` sub" },
  workspace_assets_v3:       { kind: 'workspace', why: "the app's images and fonts — `assets` sub" },
  workspace_checkpoints_v3:  { kind: 'workspace', why: "the app's checkpoints — `items` sub" },
  workspace_embeddings_v3:   { kind: 'workspace', why: "the app's embeddings — `files` sub" },
  workspace_memory_v3:       { kind: 'workspace', why: "the app's build memory" },
  workspace_diagnostics_v3:  { kind: 'workspace', why: "the app's reports — `history` sub (Q-134 found that sub left behind)" },
  workspace_manual_edits_v3: { kind: 'workspace', why: 'which files the user edited by hand' },
  workspace_user_actions_v1: { kind: 'workspace', why: 'what the engine asked the user to do — `items` sub' },
  code_reviews:              { kind: 'workspace', why: 'review comments on the app — `comments` sub' },
  project_plans_v3:          { kind: 'workspace', why: "the app's plan — doc id is the workspaceId" },
  project_revisions_v3:      { kind: 'workspace', why: "the app's verified versions — doc id is the workspaceId; `revs` and `byEdit` children, erased with the app" },
  project_requirements_v3:   { kind: 'workspace', why: "the user's brief and standing requirements — doc id is the workspaceId, no age limit by design, erased with the app" },
  agentv3_attachment_memory: { kind: 'workspace', why: "the app's attachment memory — doc id is the workspaceId" },
  agentv3_build_outcome:     { kind: 'workspace', why: "whether the app's last build came out green" },
  agentv3_deployments:       { kind: 'workspace', why: "the app's deployment record and URL" },
  agentv3_provider_state:    { kind: 'workspace', why: 'per-provider build state — id is `${workspaceId}__${provider}`, inside the erase range' },
  agentv3_sandboxes:         { kind: 'workspace', why: "the app's sandbox and its last snapshot" },
  buildTraces:               { kind: 'workspace', why: 'every decision the builder took for the app' },
  build_queues_v3:           { kind: 'workspace', why: "the app's pending command queue" },
  incrementalCache:          { kind: 'workspace', why: "file hashes from the app's last build" },
  mega_roadmaps_v3:          { kind: 'workspace', why: "the app's long roadmap" },
  workspace_traceability:    { kind: 'workspace', why: "the app's requirement-to-code matrix" },
  migrationHistory:          { kind: 'workspace', why: "the app's migration runs. Its parameter is called `projectId`, but both callers pass `this.workspaceId`" },
  sboms:                     { kind: 'workspace', why: "the app's software bills of materials — `sboms/{workspaceId}/builds/{buildId}`" },

  // ── Ours: a lease, a counter, a bucket, a day rollup ──────────────────────────────────────────
  agentv3_cost_telemetry: { kind: 'platform', why: 'one doc per date — the engine-wide cost rollup, no person in it' },
  agentv3_live:           { kind: 'platform', why: "one doc per live channel: the build's event buffer, deleted when the channel closes" },
  agentv3_sandbox_starts: { kind: 'platform', why: 'one doc per UTC day — how many sandbox sessions started; counts only' },
  api_key_usage:          { kind: 'platform', why: 'one doc per (key, day) — the key\'s own daily spend, keyed by the key and not by a person' },
  assistant_spend:        { kind: 'platform', why: 'one doc per date — platform-wide assistant spend' },
  feature_spend:          { kind: 'platform', why: 'one doc per (date, feature) — platform-wide spend by feature' },
  platform_config:        { kind: 'platform', why: 'one or two fixed documents: the release gate and its checks' },
  provider_cooldowns:     { kind: 'platform', why: 'one doc per provider — how long it stays benched' },
  rate_limits_v1:         { kind: 'platform', why: 'one doc per rate-limit bucket; expires by its own clock' },
  admin_login_guard_v1:   { kind: 'platform', why: 'admin login throttle: keyed-hash address records, a global failure window, known-address marks; every doc expires by its own expireAt (adminLoginShared.ts)' },
  site_content:           { kind: 'platform', why: 'a single document holding the public About text' },
  own_audience_totals:    { kind: 'platform', why: 'one doc per page: lifetime view counters, no person in it' },
  admin_notifications:    { kind: 'platform', why: 'one doc per notice the ADMIN wrote; who read it is `user_notification_reads` above' },
  /**
   * 🔴 CORRECTED 2026-10-09 (Q-682). This said `platform`, because "a team outlives any one member".
   * A team does outlive a MEMBER — but `teamId === owner uid` (`TeamStore.ts:14`, and
   * `requireTeamManager` short-circuits on `uid === teamId`), so the document id IS a person's uid and
   * the record is theirs. Nothing ever deleted a team, so an owner's team, its `members` list — holding
   * OTHER people's uid and EMAIL — and its shared `library` survived their account for ever. The
   * original sentence was true about the wrong noun.
   */
  teams:                  { kind: 'user', why: "the team this person OWNS: `teamId === owner uid`, so the doc id IS the uid. Erased with the account along with its `members` and `library` subs; a member's own row in SOMEBODY ELSE'S team is the fifth reachability shape, swept by FOREIGN_PARENT_USER_DOCS (Q-682)" },
  teamInvites:            { kind: 'platform', why: 'one doc per invite token, belonging to the team that sent it rather than to either side' },
  payment_transactions:   { kind: 'forever', why: 'one doc per order id — a money record. Privacy §9\'s FIRST stated exception to erasure; `forever` since Q-767, so the RETAINED_INDEFINITELY entry this line used to merely assert is now checked' },
  app_builds:             { kind: 'forever', why: "one doc per (user, repo) GitHub build — kept as part of the user's own build record (RETAINED_INDEFINITELY, now checked: Q-767)" },
  hosting_usage:          { kind: 'forever', why: 'one doc per (user, month) of hosting usage — the metering a bill is derived from (RETAINED_INDEFINITELY, now checked: Q-767)' },

  // ── Purged on a clock ────────────────────────────────────────────────────────────────────────
  build_jobs:        { kind: 'retained', why: 'one doc per queued build job; purged on its own window' },
  build_sessions:    { kind: 'retained', why: 'one doc per build session; purged on its own window' },
  build_sessions_v2: { kind: 'workspace', why: 'canonical owner+session keys in a fresh namespace; erased by verified workspace range' },
  build_failures:    { kind: 'retained', why: 'one doc per failed build, for the failure view; purged on its own window' },
  server_logs:       { kind: 'retained', why: 'server log lines; purged on their own window' },
  metrics_snapshots: { kind: 'retained', why: 'one doc per daily metrics snapshot; purged on its own window' },
  app_ai_usage:      { kind: 'retained', why: "one doc per day of an app's own AI use; purged on its own window" },
  app_ai_visitors:   { kind: 'retained', why: "one doc per (app, visitor, day); purged on its own window" },

  // ── 🟡 Accounted for, obligation NOT met: each names the row that owns it ─────────────────────
  gallery_apps: { kind: 'de-identified', why: "a code-gallery listing (`uid`, `authorEmail`, `authorName`). NOT purchasable — this store has no `priceInr` at all — and only an `approved` one is served, so a pending or rejected submission was never public and is deleted outright; a published one is de-identified and unlisted (Q-766)" },
  /**
   * CORRECTED 2026-10-09: the old reason called this "purchasable". It is not — `priceInr` exists only
   * in `nav_store_web_apps`; nothing in this store or in `gallery_apps` can be bought. The money
   * argument that made Q-766 a decision applies to the web store ALONE, which is why these two can be
   * deleted outright when they were never public.
   */
  nav_store_admin: { kind: 'platform', why: "ONE admin-owned document (`app_mart_pins`) holding the six App Mart pin slots (appMartPins.ts): `{kind, id, pinnedAt}` per slot, replaced in place inside a transaction, capped at six. No uid, no contact detail, nothing a person owns — an editorial choice by the store admin, and deleting it would silently unpin the storefront" },
  nav_store_apps: { kind: 'de-identified', why: "an APK submission, carrying a whole `developer` block — name, EMAIL, phone, website. Not purchasable; only an `approved` one is served. Pending/rejected is deleted, published is de-identified and unlisted (Q-766)" },
  /**
   * ── The three stores form 4 found (Q-784, 2026-10-09) ──────────────────────────────────────────────
   * Invisible to forms 1–3 only because their constants are not named `*COLLECTION*`. Each was read at
   * its own write path before being classified here, never inferred from its name.
   */
  nav_store_purchases: { kind: 'forever', why: "one doc per (app, buyer): `{appId, buyerUid, creatorUid, priceInr, creatorInr, at}` — a record of a SALE, and the buyer's own proof of purchase (`listPurchases` reads it by `buyerUid`). Money, so it outlives the account like `payment_transactions` (Privacy §9's first exception)" },
  nav_store_pending_credits: { kind: 'forever', why: "money OWED to a creator whose credit failed to land (`navStoreRemixPurchase.ts:267`): `{appId, creatorUid, creatorInr, ref, at}`, written so the sale can be reconciled by hand. A debt a timer or an account closure erases is a debt nobody can pay — the `hosting_period_usage` / `owedInr` argument exactly" },
  nav_store_remix_origins: { kind: 'workspace', why: "which store app a workspace was born as a remix of (`navStoreWeb.ts:722`) — the doc id IS the workspaceId, so the eraser's id range reaches it the moment it is registered, which until Q-784 it was not" },
  nav_store_web_apps: { kind: 'de-identified', why: "THE purchasable store (`priceInr`). Never deleted by an account erase: a buyer's purchase must survive the seller (Terms §4), and `unlisted` still serves while `removed` 404s — so it is de-identified (`uid` to a tombstone, `workspaceId` cleared because it contains the uid) and moved out of the catalogue, with the remix purchase path refusing to credit a tombstone (Q-766)" },
  /** ✅ Q-762, 2026-10-09: `adrMemory.ts` now stores `userId`, so the field query reaches it. */
  adrDecisions: { kind: 'user', why: "architecture decisions at `${userId}__${projectId}`; actual writers can merge multiple owners at a collided key, so the registered eraser retains legacy records pending ownership proof" },
  /** ✅ Q-762, 2026-10-09: `TechnicalDebtTracker.ts` now stores `userId` too. */
  techDebt:     { kind: 'user', why: "tech-debt arrays at the same ambiguous composite key; retained by explicit ownership-unverified policy because latest userId cannot attribute earlier merged findings" },
  /**
   * ✅ Q-763, 2026-10-09. The document whose id is the uid is only a MANIFEST; the payload is in
   * `{uid}__c{i}`. It is erased by `syncWorkspaceErase.ts` — chunks first, manifest last — and NOT by
   * the registry, which is exact-match only and would have deleted the index and kept the data.
   */
  user_workspaces: { kind: 'user', why: "the person's cross-device workspace: a manifest plus `{uid}__c{i}` chunks; `syncWorkspaceErase.ts` reports ownership-unverified and retains legacy collisions pending migration" },
  build_history: { kind: 'blocked', why: 'Q-764 legacy ownership attribution remains OPEN: old globally keyed rows have no trusted owner; retain them until independently proven, never erase by a matching session suffix or workspace-shaped id' },
  build_history_v2: { kind: 'workspace', why: 'owner+session keys in a fresh namespace, discoverable parent markers and versions erased before parents; old ambiguous namespace is never touched' },
  /** ✅ Q-765, 2026-10-09: registered by its `userId` field, which it has always carried. */
  app_ai_apps:   { kind: 'user', why: "app AI identity keyed by a workspace hash; colliding legacy workspace owners can retain earlier nonce generations, so the registry reports ownership-unverified and retains these rows" },
  analytics_daily:  { kind: 'retained', why: 'one doc per UTC day of product-analytics counts and the activation funnel — no person in it; purged at 400 days, and `getFunnel` never asks for more than 365 (Q-767)' },
  analytics_events: { kind: 'user', why: "which screens and actions one person used — a real `userId` per event, so it is erased with the account AND purged at 30 days, the `server_logs` window for a raw stream beside a durable rollup (Q-767). Nothing read it, and since 2026-10-11 nothing writes it (Q-783, option B); the window and erasure stay for the rows already written" },
  build_events:     { kind: 'user', why: "the build event bus's durable trail, one doc per published event with a trimmed payload and the `workspaceId` it belongs to — which contains the uid. Purged at 90 days (Q-767, the technical-log ceiling Privacy §9 publishes) AND erased with the account by `derivedIdErase.ts`, because 90 days is longer than the 30 §9 promises after a deletion (Q-784)" },
  guest_daily_usage: { kind: 'retained', why: "a signed-out visitor's daily message count under a one-way code; purged at 3 days, which is both the `expireAt` the writer already computes and the 'deleted after a few days' Privacy §12 publishes (Q-767)" },
  abuseLedger:   { kind: 'retained', why: "the jailbreak/abuse ledger, doc id IS the uid — kept OUT of the user registry on the `safety_flags` precedent (a record the abuser can erase is not a record) and purged at 180 days instead, the window Privacy §9 publishes for safety records (Q-767)" },
  user_reports:  { kind: 'retained', why: 'support tickets carrying `reporterUid` and `target.ownerUid`; purged at 180 days like `app_mart_comment_reports`, and the policy declares `subs: [\'shot\']` so the screenshot goes with the report instead of outliving it unreachable (Q-767)' },
  admin_apk_reports:   { kind: 'retained', why: 'one doc per reported phone build, carrying `userId`; purged at 180 days — the build-report window Privacy §9 publishes (Q-767)' },
  admin_build_reports: { kind: 'retained', why: 'the full build report, carrying `userId` and `workspaceId` — the literal subject of Privacy §9\'s 180-day sentence, purged by `savedAt` (the field every write guarantees, not the one the list sorts by) (Q-767)' },
  admin_build_triage:  { kind: 'retained', why: 'one triage doc per build digest; purged at 180 days, tied to the reports it triages so a verdict cannot outlive the report it is about (Q-767)' },
  bot_sessions:  { kind: 'user', why: "per-chat state for one of the person's bots — id is `${botId}_${chatId}`, so `derivedIdErase.ts` resolves the bot ids first and sweeps each `${botId}_` range (Q-761)" },
  hosting_billing:      { kind: 'forever', why: "one doc per (owner, day): the proof a wallet was debited, written with `create` SO THAT a re-run cannot charge twice — on RETAINED_INDEFINITELY, because deleting it re-arms the double charge (Q-767)" },
  hosting_period_usage: { kind: 'forever', why: 'one doc per (user, plan period): the running total an overage charge is the DIFFERENCE from, plus any unpaid `owedInr` — on RETAINED_INDEFINITELY, a timer would re-bill a settled period or erase a debt (Q-767)' },
  promptAudits: { kind: 'blocked', why: "Q-701 — `promptAudits/{uid}/entries` IS erased (a USER_SCOPED_SUBCOLLECTIONS entry), and the parent document is deliberately NOT registered because nothing writes it: an entry would report `deleted: 0` for ever. Listed here so the parent is accounted for rather than invisible" },
};

/**
 * ── THE SCAN (widened for Q-701, 2026-10-08) ──────────────────────────────────────────────────────
 *
 * 🔴 IT USED TO READ ONLY `export const *COLLECTION = '…'`, AND THAT IS THE DEFECT, NOT A DETAIL.
 * A store named by a PRIVATE constant or by an inline `db.collection('x')` was invisible to the one
 * guard whose whole job is to make an unclassified store fail CI. The old scan saw 46 collections.
 * There are 144. Three live defects came out of that blind spot:
 *   · `supabase_connections` — a deleted account's Supabase tokens, kept (its registry entry says the
 *     census could not see it "because the collection name was a private constant");
 *   · Q-760 — four stores holding a WORKING CREDENTIAL, kept after the account was deleted;
 *   · Q-701 PR A — 33 more stores of personal and app data, in no erase path at all.
 *
 * It finds three forms, and every one of them was needed by something real in this repo:
 *   1. `const *COLLECTION* = 'x'` — exported or not — but NEVER `*SUBCOLLECTION*`.
 *   2. `collection(db, 'x')` and `doc(db, 'x', …)` — the web-SDK forms; in the second the FIRST
 *      segment is a collection.
 *   3. `<handle>.collection('x')` where the handle is a Firestore ROOT.
 *   4. `<handle>.collection(IDENT)` where IDENT is a const bound to a string literal in the SAME file —
 *      whatever that const is NAMED.
 *
 * 🔴 FORM 4 WAS ADDED BY Q-784 (2026-10-09), AND IT IS THE SAME DEFECT THIS FILE EXISTS TO END, ONE
 * LAYER DOWN. Form 1 matches a const whose NAME contains COLLECTION. `navStoreRemixPurchase.ts` calls
 * its constants `PURCHASES` and `PENDING_CREDITS`, and `navStoreWeb.ts` calls one `REMIX_ORIGINS` — so
 * three real top-level stores were invisible to all four forms, and this file passed while saying it had
 * seen every collection. Two of them hold MONEY (`nav_store_purchases` is a record of a sale;
 * `nav_store_pending_credits` is money OWED to a creator that failed to credit) and the third
 * (`nav_store_remix_origins`) is keyed by a workspace id and was in no erase path.
 *
 * The lesson is safeguard #6's, mechanized: "my search found nothing" almost always means the wrong word
 * was guessed, and a scan keyed on a NAMING CONVENTION inherits every convention nobody followed. Form 4
 * is keyed on the VALUE instead — a const holding a string, used on a database handle — so a store can no
 * longer hide behind what its constant was called.
 *
 * 🔒 AND IT DECLARES WHAT IT COULD NOT READ, rather than skipping it. A receiver that is not a known
 * root (today only `root`, which is always a `.doc()` ref) lands in `UNREADABLE_RECEIVERS` and must be
 * listed below with its reason — because a scan that silently skips what it does not understand is
 * exactly how this test went blind for 98 collections. A NEW unknown receiver fails the test.
 */
// `store` joined these on 2026-10-09 with `derivedIdErase.ts`, which names its collections as literals
// on a root handle called `store`. Adding it WIDENS the scan — every such literal is now a collection
// the obligations below are checked against — which is the direction this file is allowed to move in.
// `usageDb` joined with form 5 (Q-3702): `usageDb?.collection('ai_usage_logs')` in FreeChain/entryAdmission.ts is a
// Firestore root reached through optional chaining, which no earlier form read.
const DB_HANDLES = new Set(['db', 'd', 'store', 'usageDb']);

/**
 * Receivers that are NOT a Firestore root, each with the reason. All three are `.doc()` references,
 * so what follows them is a SUBcollection — Q-682's registry, not this one — and each is already an
 * erase entry's `sub` in `workspaceDataErase.ts`.
 */
const UNREADABLE_RECEIVERS: Record<string, string> = {
  root: 'always a `.doc()` reference (WorkspaceAssetStore / WorkspaceFileStore / DiagnosticsStore), so '
    + "`root.collection('assets' | 'files' | 'history')` is a subcollection, already registered as a `sub`",
  // Form 5's call receivers (Q-3702): each returns a `.doc()` reference, so what follows is a SUBcollection.
  'state()': "LiveRegistry/store.ts: `state()` returns `db.collection(ROOT).doc('openrouter')`; its chunks, controls, "
    + 'health, history, routing and actions are children of live_ai_registry, whose retention is recorded there',
  'mainDoc()': 'FirestoreConversationStore.ts: `mainDoc(id)` returns one conversation document; turns and timeline '
    + 'are its subcollections, registered in USER_SCOPED_SUBCOLLECTIONS',
  'controlRef()': "FreeChain/control.ts: `controlRef(db)` returns `db.collection('free_chat_chain').doc('state')`; "
    + 'events, sticky and actions are its children, covered by free_chat_chain\'s retention',
};

/**
 * Form 5 (Q-3702) — a receiver that is a CALL returning a Firestore root: `db().collection(BUILDS)`, `getDb()`,
 * `(getDb() as any).collection('x')`. Before Q-3702 the scan read only `<identifier>.collection(…)`, so every
 * `db().collection(…)` was skipped without a word — which is how `mobile_native_builds`, `mobile_signing_keys` and
 * `mobile_signing_key_events` sat in no classification at all. A call receiver that is not here must be declared in
 * UNREADABLE_RECEIVERS as `name()`; a new unknown one fails the receiver test.
 */
const ROOT_CALLS = new Set(['db', 'getDb', 'getServerDb', 'firestore']);

/** A new document-ref alias is excused only in its verified file, never everywhere named `ref`. */
const SCOPED_DOCUMENT_RECEIVERS: Record<string, Record<string, { why: string; assignment: RegExp }>> = {
  'src/server/lib/proAttachmentStore.ts': {
    ref: {
      why: 'verified-owner encoded UID document under pro_attachment_owners_v1; deleted_scopes children are explicitly swept by eraseScopes after the account upload fence and original-byte deletion',
      assignment: /const ref = db\(\)\.collection\(PRO_ATTACHMENT_COLLECTION\)\.doc\(Buffer\.from\(uid\)\.toString\('base64url'\)\)/,
    },
  },
  'src/server/AI/FreeChain/control.ts': {
    ref: { why: 'controlRef returns the fixed free_chat_chain/state document; its actions child has an explicit 180-day subcollection retention policy',
      assignment: /const ref = controlRef\(db\)/ },
  },
  // Moved from buildReportNumbering.ts (2026-11-02): the rank scan there was retired; the same read-only
  // walk of each workspace's history now lives in the registry's one-time backfill inventory.
  'src/server/lib/buildReportRegistry.ts': {
    ref: {
      why: 'parent is a workspace_diagnostics_v3 query document snapshot; its history is the existing workspace subcollection, read-only here',
      assignment: /parent\.ref\.collection\('history'\)\.orderBy\(FieldPath\.documentId\(\)\)/,
    },
  },
  'src/server/lib/failedReportAutopsy.ts': {
    ref: {
      why: 'the hashed autopsy parent document; revisions and mutations are retained-parent children',
      assignment: /\bref\s*=\s*db\.collection\(COLLECTION\)\.doc\(r\.id\)/,
    },
  },
};
function declaredReceiver(name: string, file: string): boolean {
  return !!UNREADABLE_RECEIVERS[name] || !!SCOPED_DOCUMENT_RECEIVERS[file]?.[name];
}

/** Comments cannot name a store. `serverDb.ts`'s doc comment says `doc(db, 'coll', 'id')`, and an
 *  earlier draft of this scan duly reported a collection called `coll`. */
function stripComments(src: string): string {
  return src.replace(/\/\*[\s\S]*?\*\//g, ' ').replace(/(^|[^:])\/\/[^\n]*/g, '$1');
}

/**
 * `*COLLECTION*` but never `*SUBCOLLECTION*` — `FEEDBACK_SUBCOLLECTION = 'feedback'` contains the
 * substring COLLECTION, and reading it as a top-level store is how `feedback`, `history` and `members`
 * first appeared in this scan.
 */
const CONST_FORM = /(?:export\s+)?const\s+(?!.*SUBCOLLECTION)[A-Z0-9_]*COLLECTION[A-Z0-9_]*\s*=\s*'([a-zA-Z0-9_]+)'/g;
const WEB_COLLECTION_FORM = /\bcollection\(\s*(?:db|d)\b[^,]*,\s*'([a-zA-Z0-9_]+)'\s*\)/g;
const WEB_DOC_FORM = /\bdoc\(\s*(?:db|d)\b[^,]*,\s*'([a-zA-Z0-9_]+)'\s*,/g;
const ADMIN_FORM = /\b([a-zA-Z_][a-zA-Z0-9_]*)\.collection\('([a-zA-Z0-9_]+)'\)/g;
/**
 * Form 4 — `<handle>.collection(IDENT)`, with IDENT resolved against the file's own string consts.
 *
 * Deliberately NOT restricted to `*COLLECTION*` names: that restriction is what hid three stores. The
 * safety comes from the two other conditions instead — the receiver must be a known root handle (so
 * `root.collection(FILES_SUB)` and any `.doc(x).collection(SUB)` chain are not matched: the text before
 * `.collection(` there is a `)`, not an identifier), and the const must resolve to a plain string
 * literal in the same file.
 */
const ADMIN_IDENT_FORM = /\b([a-zA-Z_][a-zA-Z0-9_]*)\.collection\(\s*([A-Z][A-Z0-9_]*)\s*\)/g;
/** Every `const NAME = 'value'` in a file, so form 4 can resolve an identifier to the real store name. */
const STRING_CONST = /\bconst\s+([A-Z][A-Z0-9_]*)\s*=\s*'([a-zA-Z0-9_]+)'/g;

/**
 * What stands in front of `.collection(` at `dot` (the index of the `.` or of the `?` in `?.`), read backwards:
 * an identifier, a call `name(…)` (`doc(…)` means a subcollection), or a parenthesised cast unwrapped to its inner
 * expression. `other` is anything else — it is declared by its text, never dropped.
 */
type Receiver = { kind: 'ident' | 'call' | 'doc' | 'other'; name: string };
function receiverBefore(src: string, dot: number): Receiver {
  let i = dot - 1;
  while (i >= 0 && /[\s!]/.test(src[i])) i--;
  if (i >= 0 && /[A-Za-z0-9_$]/.test(src[i])) {
    let j = i;
    while (j >= 0 && /[A-Za-z0-9_$]/.test(src[j])) j--;
    return { kind: 'ident', name: src.slice(j + 1, i + 1) };
  }
  if (src[i] !== ')') return { kind: 'other', name: src.slice(Math.max(0, i - 20), i + 1).trim() };
  let depth = 0;
  let open = i;
  for (; open >= 0; open--) {
    if (src[open] === ')') depth++;
    else if (src[open] === '(' && --depth === 0) break;
  }
  if (open < 0) return { kind: 'other', name: src.slice(Math.max(0, i - 20), i + 1).trim() };
  let k = open - 1;
  while (k >= 0 && /\s/.test(src[k])) k--;
  let m = k;
  while (m >= 0 && /[A-Za-z0-9_$]/.test(src[m])) m--;
  const callee = src.slice(m + 1, k + 1);
  // `await (getDb() as any).collection(…)`: a keyword before `(` is not a callee — the parentheses are a group.
  if (callee && !/^(await|return|typeof|void|yield|case|in|of|new)$/.test(callee)) return callee === 'doc' ? { kind: 'doc', name: 'doc' } : { kind: 'call', name: callee };
  // A parenthesised expression — `(getDb() as any)`: drop the cast and read the inner expression the same way.
  // A cast's TYPE can hold parentheses and braces (`(db as never as { collection: (n: string) => … })`), so the
  // expression is what stands before the first ` as `, not what a type-shaped regex can peel off the end.
  const inner = src.slice(open + 1, i).split(/\s+as\s+/)[0].replace(/!+\s*$/, '').trim();
  return receiverBefore(`${inner}.`, inner.length);
}

/** Every `.collection(ARG)` / `?.collection(ARG)` whose receiver is NOT a plain `identifier.` (forms 3 and 4 own those). */
const ANY_COLLECTION_CALL = /(\?)?\.collection\(\s*(?:'([a-zA-Z0-9_]+)'|([A-Z][A-Z0-9_]*))\s*\)/g;

interface ScanResult {
  collections: { name: string; file: string }[];
  /** `receiver` → the files it appeared in. Must be covered by UNREADABLE_RECEIVERS. */
  unreadable: Map<string, Set<string>>;
}

function scanServer(): ScanResult {
  const collections: { name: string; file: string }[] = [];
  const unreadable = new Map<string, Set<string>>();
  const walk = (dir: string): void => {
    for (const entry of readdirSync(dir)) {
      const p = join(dir, entry);
      if (statSync(p).isDirectory()) { walk(p); continue; }
      if (!/\.ts$/.test(p) || /\.test\.ts$/.test(p)) continue;
      const rel = p.replace(root + '/', '');
      const src = stripComments(readFileSync(p, 'utf8'));
      for (const re of [CONST_FORM, WEB_COLLECTION_FORM, WEB_DOC_FORM]) {
        re.lastIndex = 0;
        for (const m of src.matchAll(re)) collections.push({ name: m[1], file: rel });
      }
      ADMIN_FORM.lastIndex = 0;
      for (const m of src.matchAll(ADMIN_FORM)) {
        if (DB_HANDLES.has(m[1])) { collections.push({ name: m[2], file: rel }); continue; }
        if (!unreadable.has(m[1])) unreadable.set(m[1], new Set());
        unreadable.get(m[1])!.add(rel);
      }
      // Form 4 (Q-784): the file's own string consts, then any `<root handle>.collection(CONST)`.
      STRING_CONST.lastIndex = 0;
      const named = new Map<string, string>();
      for (const m of src.matchAll(STRING_CONST)) named.set(m[1], m[2]);
      ADMIN_IDENT_FORM.lastIndex = 0;
      for (const m of src.matchAll(ADMIN_IDENT_FORM)) {
        const value = named.get(m[2]);
        if (value && DB_HANDLES.has(m[1])) collections.push({ name: value, file: rel });
      }
      // Form 5 (Q-3702): every other receiver shape — a call, a cast, optional chaining — is read or declared.
      ANY_COLLECTION_CALL.lastIndex = 0;
      for (const m of src.matchAll(ANY_COLLECTION_CALL)) {
        const at = m.index ?? 0;
        const optional = !!m[1];
        // A plain `identifier.collection(` is forms 3/4's; only `?.` turns an identifier receiver into ours.
        if (!optional && /[A-Za-z0-9_$]/.test(src[at - 1] ?? '')) continue;
        const r = receiverBefore(src, at);
        if (r.kind === 'doc') continue; // `.doc(x).collection(SUB)` — a subcollection, Q-682's registry
        const value = m[2] ?? named.get(m[3] ?? '');
        const isRoot = (r.kind === 'ident' && DB_HANDLES.has(r.name)) || (r.kind === 'call' && ROOT_CALLS.has(r.name));
        if (isRoot && value) { collections.push({ name: value, file: rel }); continue; }
        const key = r.kind === 'call' ? `${r.name}()` : r.name;
        if (isRoot && !value && r.kind === 'ident') continue; // `db.collection(name)` with a runtime name: forms 3/4's existing scope
        if (!unreadable.has(key)) unreadable.set(key, new Set());
        unreadable.get(key)!.add(rel);
      }
    }
  };
  walk(join(root, 'src/server'));
  return { collections, unreadable };
}

describe('every declared collection is classified', () => {
  const scan = scanServer();
  const declared = scan.collections;

  it('the scan really finds the constants — an empty scan would pass vacuously', () => {
    expect(declared.length).toBeGreaterThan(10);
    expect(declared.map((d) => d.name)).toContain('site_analytics');
    expect(declared.map((d) => d.name)).toContain('user_vault_pin');
  });

  /**
   * 🔴 THE TEST THAT WAS MISSING, AND ITS ABSENCE IS WHY THE BLIND SPOT SURVIVED SO LONG.
   *
   * Every obligation below is checked against what the scan FOUND — so narrowing the scan makes them
   * all pass on a smaller world. Proven while building this PR: reverting the scan to
   * `export const *COLLECTION` only left all ten tests green on 46 collections instead of 144. A
   * guard whose coverage its own tests cannot see is a guard that can be switched off by accident.
   *
   * So each FORM gets a named witness that only that form can find, plus a floor on the total.
   */
  it('🔒 the scan finds each FORM, not just the one the old version handled', () => {
    const names = new Set(declared.map((d) => d.name));

    // A PRIVATE constant — `const COLLECTION = 'conversation_memory_v1'` (ConversationMemoryStore.ts:16).
    expect(names, 'private `const …COLLECTION` is not being read').toContain('conversation_memory_v1');
    // An inline admin call — `db.collection('api_keys')` (ApiKeyStore.ts:65), no constant at all.
    expect(names, "inline `db.collection('x')` is not being read").toContain('api_keys');
    // A web-SDK doc path whose FIRST segment is the collection — `doc(db, 'user_workspaces', …)` (sync.ts:36).
    expect(names, "`doc(db, 'x', …)` is not being read").toContain('user_workspaces');
    // A web-SDK collection call — `collection(db, 'user_secrets')` (secrets.ts:146).
    expect(names, "`collection(db, 'x')` is not being read").toContain('user_secrets');
    /**
     * Form 4's witnesses (Q-784). These three are reachable ONLY through it: their constants are called
     * `PURCHASES`, `PENDING_CREDITS` and `REMIX_ORIGINS`, so no `*COLLECTION*` name pattern and no
     * string literal in a `.collection()` call can reach them.
     *
     * 🔴 THIS ASSERTION IS NOT DECORATION — it was added because its absence was PROVEN. Narrowing form
     * 4 back to `*COLLECTION*` names left this whole file green: every obligation here is checked against
     * what the scan FOUND, so a scan that finds less simply has less to object to, and the three stores
     * sat in CLASSIFICATION being quietly unexamined. A census is only ever as honest as its witnesses.
     */
    expect(names, '`<db>.collection(CONST)` is not being read (form 4)').toContain('nav_store_purchases');
    expect(names, 'form 4 missed the money store it was added for').toContain('nav_store_pending_credits');
    expect(names, 'form 4 missed the workspace-keyed store it was added for').toContain('nav_store_remix_origins');
    /**
     * Form 5's witnesses (Q-3702). Reachable ONLY through a CALL receiver — `db().collection(BUILDS)` and
     * `db().collection(KEYS)` in nativeBuildStore.ts — so every earlier form skipped them in silence.
     */
    expect(names, '`db().collection(CONST)` is not being read (form 5)').toContain('mobile_native_builds');
    expect(names, 'form 5 missed the signing-key store').toContain('mobile_signing_keys');
    expect(names, 'form 5 missed the signing-key audit store').toContain('mobile_signing_key_events');

    // And a floor, so a refactor cannot quietly shrink the world the obligations are checked against.
    // 144 at the time of writing; the floor is deliberately below that so adding a store is not a
    // failure, while losing a tenth of them is.
    expect(declared.length, 'the scan has lost a large share of the collections it used to see')
      .toBeGreaterThan(130);
  });

  it('🔒 a comment cannot name a store, and a SUBcollection constant is not a store', () => {
    const names = new Set(declared.map((d) => d.name));
    // `serverDb.ts`'s doc comment says `doc(db, 'coll', 'id')`. An earlier draft of this scan duly
    // reported a collection called `coll`.
    expect(names, "'coll' comes from a doc comment in serverDb.ts — comments must be stripped")
      .not.toContain('coll');
    // `FEEDBACK_SUBCOLLECTION = 'feedback'`, `HISTORY_SUBCOLLECTION = 'history'` and
    // `MEMBERS_SUBCOLLECTION = 'members'` all contain the substring COLLECTION. They are Q-682's
    // registry, not this one, and reading them as top-level stores is how they first appeared here.
    for (const sub of ['feedback', 'history', 'members', 'turns', 'timeline', 'entries', 'items', 'versions']) {
      expect(names, `'${sub}' is a SUBcollection and must not be counted as a top-level store`)
        .not.toContain(sub);
    }
  });

  it('🔒 no collection is unclassified — a NEW store fails here until someone decides what it is', () => {
    const unknown = declared.filter((d) => !CLASSIFICATION[d.name]).map((d) => `${d.name} (${d.file})`);
    expect(unknown, 'add each of these to CLASSIFICATION with what it is and why:\n' + unknown.join('\n'))
      .toEqual([]);
  });

  it('🔒 every `user`-kind collection is erased on account deletion', () => {
    // Section 9 of the Privacy Policy: personal data is deleted or anonymised within 30 days, with four
    // exceptions — none of which is a PIN record or a saved server list.
    //
    // 🔒 THE OBLIGATION IS "ERASED", NOT "IN THAT ONE REGISTRY" (widened 2026-10-09, Q-763). The
    // registry is exact-match only by design — `docId` or a field — and some layouts are not that
    // shape. `user_workspaces` is the case that forced the distinction: its document id IS the uid, so
    // it looks like the most obvious `'docId'` entry in the repo, but that document is only a MANIFEST
    // and the payload lives in `{uid}__c{i}`. Registering it would have deleted the index and kept the
    // data. So a `user` collection may instead be erased by a NAMED module below, and the test checks
    // the duty rather than the mechanism. What it will not accept is a `user` collection erased by
    // nothing at all.
    const erased = new Set(USER_SCOPED_COLLECTIONS.map((c) => c.collection));
    const missing = Object.entries(CLASSIFICATION)
      .filter(([, v]) => v.kind === 'user')
      .map(([name]) => name)
      .filter((name) => !erased.has(name) && !USER_ERASED_BY_MODULE[name]);
    expect(missing, `user-keyed but never erased: ${missing.join(', ')}`).toEqual([]);
  });

  it('🔒 a collection erased by a module really is erased there — the file is read, not trusted', () => {
    // Otherwise this map is just a second way to say "classified" with nothing behind it, which is the
    // exact failure the `workspace` kind had before Q-701 gave it an obligation.
    for (const [name, where] of Object.entries(USER_ERASED_BY_MODULE)) {
      const src = readFileSync(join(root, where.file), 'utf8');
      expect(src, `${where.file} does not mention ${name}, so it cannot be erasing it`).toContain(name);
      const route = readFileSync(join(root, 'src/server/routes/profile.ts'), 'utf8');
      expect(route, `${where.file}'s eraser is never called from DELETE /api/profile`)
        .toMatch(new RegExp(where.calledAs));
    }
  });

  it('🔒 the scan declares every receiver it could not read — a silent skip is how it went blind', () => {
    // A `<thing>.collection('x')` whose receiver is not a known Firestore root is NOT a top-level
    // collection this registry owns — but it is also not something to drop on the floor. Each one must
    // be listed in UNREADABLE_RECEIVERS with its reason, so a NEW handle name (a refactor renaming `db`,
    // a new helper) fails here instead of quietly removing stores from the census again.
    const undeclared = [...scan.unreadable.entries()]
      .flatMap(([name, files]) => [...files].filter(file => !declaredReceiver(name, file))
        .map(file => `${name}.collection(…) in ${file}`));
    expect(
      undeclared,
      'the scan met a receiver it does not understand. If it is a Firestore ROOT, add it to DB_HANDLES '
      + 'so its collections are counted. If it is a `.doc()` reference, add it to UNREADABLE_RECEIVERS '
      + 'with that reason:\n' + undeclared.join('\n'),
    ).toEqual([]);
  });

  it('a file-scoped document receiver is proved at its assignment and cannot hide another file', () => {
    for (const [file, names] of Object.entries(SCOPED_DOCUMENT_RECEIVERS)) {
      const source = stripComments(readFileSync(join(root, file), 'utf8'));
      for (const [name, entry] of Object.entries(names)) {
        expect(entry.why.length).toBeGreaterThan(30);
        expect(source).toMatch(entry.assignment);
        expect(scan.unreadable.get(name)?.has(file), 'stale receiver exemption').toBe(true);
      }
    }
    expect(declaredReceiver('ref', 'src/server/lib/failedReportAutopsy.ts')).toBe(true);
    expect(declaredReceiver('ref', 'src/server/lib/aNewStore.ts')).toBe(false);
    expect(DB_HANDLES.has('ref')).toBe(false);
  });

  it('🔒 every `workspace`-kind collection is erased with the app', () => {
    /**
     * 🔴 THIS OBLIGATION DID NOT EXIST UNTIL Q-701, and twelve stores of the user's own app data sat
     * in no erase path while this file called them `workspace` and therefore classified. `user` and
     * `retained` always had a consequence; `workspace` was a label with nothing behind it, which reads
     * as coverage from every direction.
     */
    const erased = new Set(WORKSPACE_SCOPED_COLLECTIONS.map((c) => c.collection));
    const missing = Object.entries(CLASSIFICATION)
      .filter(([, v]) => v.kind === 'workspace')
      .map(([name]) => name)
      .filter((name) => !erased.has(name));
    expect(missing, `called workspace-scoped but never erased with the workspace: ${missing.join(', ')}`)
      .toEqual([]);
  });

  it('🔒 every `blocked`-kind collection names the queue row that owns it', () => {
    // The sixth absolute rule as a test: a store whose obligation is unmet may not be quietly
    // mislabelled to make this file pass, and it may not sit here with nobody accountable either.
    const unowned = Object.entries(CLASSIFICATION)
      // `\d{3,}`: queue ids passed Q-999 long ago; `\d{3}\b` refused every four-digit row (found by Q-3702).
      .filter(([, v]) => v.kind === 'blocked' && !/\bQ-\d{3,}\b/.test(v.why))
      .map(([name]) => name);
    expect(unowned, `blocked with no Q-### row to own it: ${unowned.join(', ')}`).toEqual([]);
  });

  it('a `blocked` collection is NOT also claimed as erased or policied — that would be a false claim', () => {
    const erasedUser = new Set(USER_SCOPED_COLLECTIONS.map((c) => c.collection));
    const erasedWs = new Set(WORKSPACE_SCOPED_COLLECTIONS.map((c) => c.collection));
    const policied = new Set(RETENTION_POLICIES.map((p) => p.collection));
    for (const [name, v] of Object.entries(CLASSIFICATION)) {
      if (v.kind !== 'blocked') continue;
      const claimed = erasedUser.has(name) || erasedWs.has(name) || policied.has(name);
      expect(claimed, `${name} is marked blocked but is already covered — classify it properly`).toBe(false);
    }
  });

  it('🔒 a collection the eraser DELETES is not labelled as nobody\'s — the obligation runs both ways', () => {
    /**
     * Q-682. Every obligation in this file read one way: a `user` label must have an erase entry. The
     * reverse was unchecked, so a store could be REGISTERED for account deletion and still be labelled
     * `platform` — "no user owns it" — and this file would agree with both claims at once. `teams` was
     * exactly that for a day: classified `platform` on the true-but-irrelevant fact that a team outlives
     * a member, while `teamId === owner uid` made it one person's own record.
     */
    const erased = new Set(USER_SCOPED_COLLECTIONS.map((c) => c.collection));
    const mislabelled = Object.entries(CLASSIFICATION)
      .filter(([name, v]) => erased.has(name) && v.kind !== 'user')
      .map(([name, v]) => `${name} (labelled ${v.kind}, but account deletion erases it)`);
    expect(mislabelled, mislabelled.join('\n')).toEqual([]);
  });

  it('🔒 every `de-identified` collection has a real LISTING_POLICIES entry naming what it clears', () => {
    /**
     * Q-766. "De-identified" is the one classification whose correctness cannot be seen by looking for a
     * deletion — the record is still there on purpose. So the obligation is the policy that says WHICH
     * fields stop being there, and each store carries more identity than a uid: `gallery_apps` has
     * `authorEmail` and `authorName`, `nav_store_apps` a whole `developer` block with an email and a
     * phone number, and `nav_store_web_apps` a `workspaceId` that CONTAINS the uid.
     */
    const policies = new Map(LISTING_POLICIES.map((p) => [p.collection, p]));
    const missing = Object.entries(CLASSIFICATION)
      .filter(([, v]) => v.kind === 'de-identified')
      .map(([name]) => name)
      .filter((name) => !policies.has(name));
    expect(missing, `called de-identified but in no LISTING_POLICIES entry: ${missing.join(', ')}`).toEqual([]);
    for (const [name, v] of Object.entries(CLASSIFICATION)) {
      if (v.kind !== 'de-identified') continue;
      const policy = policies.get(name)!;
      expect(policy.personalFields.length, `${name} clears no identity fields`).toBeGreaterThan(0);
      expect(policy.why.length, `${name} has no reason recorded`).toBeGreaterThan(20);
      // A de-identified listing is NOT also plain-erased — that would delete what a buyer paid for.
      expect(USER_SCOPED_COLLECTIONS.some((c) => c.collection === name)).toBe(false);
    }
  });

  it('🔒 every `forever`-kind collection is really on RETAINED_INDEFINITELY, with a reason', () => {
    /**
     * Q-767. The claim "kept for ever, deliberately" is the only classification a reader cannot check
     * by looking for a deletion — there is nothing to find. So it is the one that most needs a registry
     * behind it, and it was the one that had none: three stores asserted the entry in prose.
     */
    const forever = new Map(RETAINED_INDEFINITELY.map((r) => [r.collection, r.reason]));
    const missing = Object.entries(CLASSIFICATION)
      .filter(([, v]) => v.kind === 'forever')
      .map(([name]) => name)
      .filter((name) => !forever.has(name));
    expect(missing, `called deliberately-kept but absent from RETAINED_INDEFINITELY: ${missing.join(', ')}`)
      .toEqual([]);
    // The reason is the whole value of that registry — an entry without one is a line of code, not a decision.
    for (const [name, v] of Object.entries(CLASSIFICATION)) {
      if (v.kind !== 'forever') continue;
      expect(forever.get(name)!.length, `${name} is kept for ever with no reason recorded`).toBeGreaterThan(20);
    }
  });

  it('🔒 every `retained`-kind collection has a real retention policy', () => {
    const policied = new Set(RETENTION_POLICIES.map((p) => p.collection));
    const missing = Object.entries(CLASSIFICATION)
      .filter(([, v]) => v.kind === 'retained')
      .map(([name]) => name)
      .filter((name) => !policied.has(name));
    expect(missing, `promised a retention window but nothing deletes them: ${missing.join(', ')}`).toEqual([]);
  });

  it('a classification is a reason, not a label — every entry says why', () => {
    for (const [name, v] of Object.entries(CLASSIFICATION)) {
      expect(v.why.length, `${name} has no reason recorded`).toBeGreaterThan(20);
    }
  });

  it('the three registries do not contradict each other', () => {
    // A collection cannot be both purged on a clock and kept for ever — that would make the report of
    // what we do with somebody's data depend on which list a reader happened to open.
    const policied = RETENTION_POLICIES.map((p) => p.collection);
    const forever = RETAINED_INDEFINITELY.map((r) => r.collection);
    expect(policied.filter((c) => forever.includes(c))).toEqual([]);
  });
});

