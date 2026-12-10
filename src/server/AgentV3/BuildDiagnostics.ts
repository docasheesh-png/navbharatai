// AgentV3 — Build Diagnostics: a structured, downloadable record of EVERY issue v5.0 hit
// while building an app, whether it auto-recovered or not.
//
// Purpose: give the admin (and Claude) a precise, technical list of where the build engine
// STRUGGLED — provider fallbacks, tool failures, "replied without building" nudges, readiness
// blockers, sandbox problems, runtime errors — so those rough edges can be fixed in code. The
// report is emitted with the build result and downloadable as JSON or text.
//
// Pure + dependency-free (no I/O) so it is fully unit-testable. It both (a) derives issues from
// the live AgentEvent stream and (b) accepts explicitly-recorded issues for signals that are not
// events (a provider fallback, a sandbox-create timeout).

import { usdAmount } from '../lib/usdAmount';
import { isReadOnlyInspection } from './shellInspection';
import { isNpmInstallWithoutPackageJson, isMissingStartToolchain, type DevServerLaunchInput } from './devServerLaunchPlan';
import { scoreBandVersusRouting } from './RequestAnalyser';

/**
 * What the request analyser concluded, and — since Q-3466 — the routing verdict beside it, so a COMPLEX build whose score
 * sits in the cheapest band says which of the two decided (`scoreBandVersusRouting`).
 */
export interface RequestAnalysisRecord {
  taskType: string;
  complexityScore: number;
  complexityBand: string;
  signalsCouldNotRead?: boolean;
  routedAs?: 'complex' | 'simple';
  routedBy?: string;
  bandOverriddenByRouting?: string;
}
import { todoOnlyTurnsLine } from './todoOnlyTurn';
import { isBuildStoppedError } from './stopSignal';
import { stoppedCallCauseWords, type AbortCause } from './buildAbortCause';
import { ABORT_OUTCOME_CODES } from './abortOutcome';
import { isMaintenanceMessage } from '../lib/aiMaintenanceMessage';
import { toolCallDetail } from './toolCallTarget';
import { isPlatformFixRequest, looksLikeMachineError, PLATFORM_COMPOSED_PREFIXES } from '../../lib/platformFixRequest';
import { isProjectSummaryNarration } from './ProjectSummary';
import { WORKING_LINE_ID } from '../../lib/liveStatusLine';
import { prepWindowDetail } from './prepClock';
import type { AgentEvent } from './types';
import { parseNpmAuditSummary, npmAuditNote, auditSeverity, looksLikeDependencyInstall } from './npmAuditSummary';
import { redactSecrets } from './SourceSecretRedactor';
import { manifestSummaryLine, type BuildManifestV1 } from './BuildManifest';
import { isDeadSandboxSignal, detectSilentDbFailure } from './sandbox/EngineerAI/actuators/sandboxHealth';
import { sandboxCost, describeSandboxCost } from './sandboxCost';
import { redactProvidersText } from '../lib/providerRedaction';
import { stripEngineSafeDiag } from '../lib/engineSafeDiag';
import { costAlertAdvisory, costAlertThresholdUsd } from './costAlert';
import { isModelUnavailableError, isProviderBalanceError } from './providerErrorClass';
import { isStarvedBudgetError, isUnclampedStarvation, isLaneBoundStarvation, isAskBoundStarvation } from './floorBudget';
import { unreachedProvidersNote } from './runnerChainSummary';
import { isBudgetEndedError, isReasoningRungHandoff, providerNeverAnswered, isSlowStreamAbandon } from './turnDeadline';
import { commandOutcomeText, looksLikeTypecheckCommand, type TypecheckCommandProof } from './TscGate';
import { predictsBuildFailure, prodBuildOverrulesPredictions, overruledByRealBuildMessage } from './buildFailurePrediction';
import { terminalOutcomeCode } from './buildOutcomeSummaries';
import { isAdvisoryCapOutcome } from './advisoryCapOutcome';
import { agentRunEvidence as readAgentRunEvidence, type AgentRunEvidence } from './agentRunEvidence';
import { readEvidenceLedger, type EvidenceLedger } from './evidenceLedger';
import { mergeTruncation, pushBounded, boundedWindow, COMPLETE, type ChannelTruncation, type ReportTruncation } from './reportTruncation';
import { capPromptPreview } from './promptPreviewShape';
import { renderProvenByAnyActor, noteRenderSeen, forgetRenderSeen, RENDER_PROVEN_CODES } from './renderProof';
import { isSelfHeal, isWorkaroundIssue, isNarrationIssue, isLeftOpen, HEAL_RULE } from '../../lib/healIssue';
import { commandTimingText, ourCommandLabel, type CommandTiming } from './commandTiming';
import { engineCodeInMessage, recordEngineDay, type EngineBuildTally } from './engineDayStats';
import { engineKey } from './engineUseStore';

export type IssuePhase =
  | 'sandbox' | 'provider' | 'plan' | 'tool' | 'build' | 'readiness' | 'preview' | 'autofix' | 'deploy';
export type IssueSeverity = 'info' | 'warning' | 'error';

/**
 * Findings that measure OUR OWN PROCESS rather than the user's app. Recorded at warning severity so
 * a human notices them; never a reason to hesitate before shipping the app.
 */
/** A finding's first clause, short enough to name inside a sentence. PURE. */
export function findingLabel(message: unknown): string {
  const first = String(message ?? '').split(/\n|\s[—–]\s|\.\s|\s\(|:\s/)[0].trim().replace(/[.:;,]+$/, '');
  if (!first) return '';
  const short = first.length > 60 ? `${first.slice(0, 57).trimEnd()}…` : first;
  return short.charAt(0).toLowerCase() + short.slice(1);
}

export const PROCESS_ONLY_CODES = new Set([
  // Compiler applicability describes our preview lane, never a pass or a defect in the app.
  'PREVIEW_COMPILE_NOT_APPLICABLE',
  // The growth guard put back a change the BUILDER made without being asked (growthTurn.ts): the user's app is exactly as
  // it was before the turn — ours to fix, never a defect in their app. The user is told in plain words (growthUserNote).
  'GROWTH_GUARD_RESTORED',
  // BR2532 (Q-3402): a repair pass broke a file that compiled before it, and the platform put that file back
  // (typecheckGateRepair.ts). The user's file is exactly as their build wrote it — our repair's slip, never their app's.
  'REPAIR_REVERTED',
  // Q-381 batch six (2026-10-12). The dev server would not stay up after the platform restarted it. Its own
  // recording sites say "The app's code was never the problem here — nothing was listening on the preview
  // port" and call it "an infrastructure finding, not an accusation against the user's code" (autopsy
  // e628efd4). A WARNING, so the error count a RED gate reads cannot change and no bill moves; the server's
  // last words stay in the admin report.
  'PREVIEW_SERVER_DOWN',
  // The user's wallet could not cover the rest of the build. It is our stop, not a defect in their app.
  'WALLET_BALANCE_EXHAUSTED',
  // Q-982 (report 9c612cdb, 2026-10-13). The workspace refused a file one of OUR passes wrote (a guard, a sandbox
  // read that failed). It is evidence about our write, recorded so the refusal is never silent again; whatever
  // the refused file means for the app is measured by the checks that read the workspace afterwards.
  'PLATFORM_WRITE_REFUSED',
  // ── THE DEEP BUG HUNT IS OUR PROCESS, AND THE USER'S CHOICE IS NEVER THEIR APP'S FLAW ─────────────
  // 🔴 A DEFECT SHIPPED BY #3728 AND FOUND BY RULE 3 WHILE ADDING ITS SIBLING (Q-1042). `BUG_HUNT_NOT_RUN`
  // records that the user was OFFERED the paid hunt and said no (or said nothing). It was in no registry,
  // so `isAppFinding` said yes to it — which is the exact shape of the 2026-10-04 census below: a code in
  // no registry appears in the USER's build-health card as a problem with THEIR app and costs them 6
  // points. A person pressing "Not now" on a paid extra was losing app-health points for declining to pay.
  // `BUG_HUNT_COST` is a measurement of what our own pass spent. Neither is about the app.
  'BUG_HUNT_NOT_RUN', 'BUG_HUNT_COST',
  'BUILD_OFFER_ACCEPTED', 'ATTACHMENT_RECALLED',
  // A project import refused because the chat already held an app (Q-733). Nothing about the app is wrong —
  // it was deliberately left untouched — so it is never a problem WITH the user's app.
  'IMPORT_NOT_MERGED',
  // ── OUR OWN RUN, MEASURED IN 2026-10-04's CENSUS ────────────────────────────────────────────────
  // Eight codes recorded at WARNING severity that were in no registry at all, so `isAppFinding` said
  // yes to every one: each appeared in the USER's build-health card as a problem with THEIR app and
  // took 6 points off their app's health score (`buildHealthCard.ts`). None of them is about the app.
  // `HEAL_NOT_DURABLE` is the clearest proof that this was an omission and not a decision — its own
  // comment at the recording site reads *"ADMIN-ONLY: the user never sees our repair passes"*, and
  // `COST_CEILING_REACHED` is called "admin-only" in CLAUDE.md. Both were user-facing regardless.
  //
  // 🔒 WHY THIS MOVES NO MONEY. A RED gate flips a build to free only on `shippingIssueCount('error')`
  // and every code here is a WARNING, so the error count cannot change. What does change is the
  // gate's CAVEAT count — which is the point, and is what `shippingIssueCount`'s own docblock asks
  // for: letting our process findings demote a green build to yellow "would make the gate's most
  // important state unreachable in practice, which is the same as not having it".
  //
  // Locked by `tests/aProblemTheUserIsShownCanBeActedOn.test.ts`, which also fails when a NEW code is
  // recorded at problem severity and left in no registry at all.
  'COST_CEILING_REACHED',     // our spending ceiling stopped the build — our policy, not their code
  'DISCOUNT_COST_UNCONFIRMED', // our supplier receipt could not confirm cost, not a defect in their app
  'FUTILITY_BREAKER',         // our own loop breaker stopped the build
  'OUTCOME_UNEXPLAINED',      // the run ended not-ok and wrote no outcome — an engine hole, not their app
  'VERIFY_DID_NOT_RUN',       // our fast-lane typecheck could not execute — the class of RUNTIME_UNCHECKED
  'GREEN_GUARD_UNVERIFIED',   // "could not be opened to check this turn" — the class of PREVIEW_UNVERIFIED
  // The edit-promotion system (editPromotionGate.ts / projectRevisions.ts / projectRequirements.ts). Each says
  // something about OUR run — a base that was not fully hydrated, an edit held so it would not replace the
  // project, instructions we could not load, a head another edit advanced. The user's app is unchanged by all of
  // them, so none is ever a problem WITH their app.
  'EDIT_BASE_PARTIAL', 'EDIT_BASE_UNCHECKED', 'EDIT_PROMOTION_HELD', 'EDIT_PROMOTION_NOT_RECORDED', 'PROJECT_MEMORY_UNRECOVERABLE', 'IN_BUILD_GREEN_HELD',
  // A restore point OUR save did not keep (GT-6). The app rendered; the miss is the store, not the app.
  'IN_BUILD_GREEN_SKIPPED_PARTIAL_SCAN', 'IN_BUILD_GREEN_NOT_SAVED', 'GREEN_SNAPSHOT_NOT_SAVED',
  'POST_GREEN_RECHECK_OK', 'POST_GREEN_RECHECK_INCONCLUSIVE', 'POST_GREEN_ROLLBACK', 'POST_GREEN_ROLLBACK_SKIPPED',
  // Our rollback did not complete. This is evidence about the platform's mutation, never app proof.
  'POST_GREEN_ROLLBACK_INCOMPLETE', 'GREEN_GUARD_RESTORE_INCOMPLETE',
  'UNUSED_DEPS_RESTORE_INCOMPLETE', 'DEAD_SALVAGE_RESTORE_INCOMPLETE',
  'DESIGN_HEAL_RESTORE_INCOMPLETE',
  'HEAL_NOT_DURABLE',         // our repair wrote twice to one file; the user never sees repair passes
  // Pro Chain V2 (owner t350u): which engine served a step, a fallback, an estimated price or usage. All of it is
  // OUR routing, never the user's app; the user report folds every PRO_CHAIN_V2_* line into ENGINE_ROUTING.
  // Warnings/info only, so no error count and no bill moves.
  'ENGINE_ROUTING',
  'PRO_CHAIN_V2_ACTIVE', 'PRO_CHAIN_V2_AGENT', 'PRO_CHAIN_V2_ENGINE', 'PRO_CHAIN_V2_FALLBACK',
  'PRO_CHAIN_V2_PRIMARY_DROPPED', 'PRO_CHAIN_V2_PRIMARY_SKIP', 'PRO_CHAIN_V2_EXHAUSTED', 'PRO_CHAIN_V2_CALL_FAILED',
  'PRO_CHAIN_V2_USAGE_ESTIMATED', 'PRO_CHAIN_V2_RATE_ESTIMATED', 'PRO_CHAIN_V2_SCOPE_FAILED', 'PRO_CHAIN_V2_SCOPE_PRIMARY',
  'IMPORT_NOT_DURABLE',       // our store did not confirm saving an import (autopsy d0b2fcd6, Q-735) — their app is unchanged
  'IMPORT_DURABLE_PENDING',   // our background save of an import was still running when the turn ended (build d62bf22d) — their app is unchanged
  // ── Q-381 batch two (2026-10-11): each of these says, at its own recording site, that it is about OUR run.
  // All WARNING/INFO, so the error count a RED gate reads cannot change and no bill moves.
  'FASTLANE_CONTINUATION_FAILED',    // our generation's continuation call failed; the complete files were kept
  'FASTLANE_TRUNCATED_FILE_DROPPED', // our output limit cut a file mid-write; we discarded it and rebuild it
  'FASTLANE_DEPS_RECONCILED',        // our lane declared/installed packages the code imports (autopsy BR1959); a package still missing surfaces as the app's own TS2307/boot finding
  'IMPORT_DIAGNOSTIC',               // how our server-side GitHub import ran
  'IMPORT_DB_PROVISION_FAILED',      // the PostgreSQL WE set up in the sandbox failed its connection test
  'IMPORT_DB_MIGRATIONS_SKIPPED',    // our sandbox could not install the deps, so we skipped the migration
  'REVIEW_PARTIAL',                  // our post-build review ran out of time (its salvaged findings are offered)
  'FIX_REVERT_FAILED',               // our repair pass broke the app and OUR rollback did not complete
  'EXPLORE_REPAIR_UNDONE',           // our click-explorer repair was not kept (the app's control finding stands)
  'REVIEW_FUNCTIONAL_REPAIR_UNDONE', // our reviewer repair was not kept (the findings are offered instead)
  'TOOL_ERROR',                      // a tool call the model made failed (the model's step, not the app)
  'SUMMARY_OFF_TOPIC',        // about OUR closing summary's wording, and already said above the summary
  'DATABASE_OFFER_AT_START',  // we OFFERED (or created) a database — a thing we did for them, not a fault
  'DATABASE_ASLEEP',          // the user's own Supabase project is paused — their account's state, not the app's code
  'TIME_TO_FIRST_CALL',       // our setup time before the first model call (it was in NEVER_SUGGEST only)
  // Our template seeding and a user's Stop (autopsy 31254f9a): facts about the ENGINE's run, never the app.
  'GOLDEN_SCAFFOLD_SKIPPED', 'LLM_CALL_STOPPED', 'SIMPLE_BUILD_STOPPED', 'DOMAIN_KNOWLEDGE', 'DURABLE_HOLDS_ONLY_STARTER',
  // Whether OUR game-kit seed laid the engine down before the builder started (gameKitSeed.ts, admin
  // 2026-10-11, build 46e2d74b). A failed seed is a warning about our preparation; the app is judged
  // by what the builder then made, so it is never a mark against the user's game.
  'GAME_KIT_SEEDED', 'RACE_COURSE_ENDLESS', 'GAME_KIT_NOT_SEEDED', 'GAME_CONTRACT', 'GAME_SCOPE_OK', 'GAME_SCOPE_GAP', 'GAME_DEFECTS', 'GAME_GEOMETRY_FINDINGS', 'GAME_GENRE_BOT', 'GAME_PLACEHOLDERS', 'GAME_REPAIR_SKIPPED', 'GAME_REPAIRED', 'GAME_PROOF', 'GAME_PLACEHOLDER_REPAIR', 'GAME_DEFECT_REPAIR', 'GAME_PHOTO_JUDGE',
  'PROJECT_MODULE_AWAITS_SHELL', 'PROJECT_MODULE_FILES_UNDELIVERED', 'PROJECT_PLAN_RETIRED', 'REVIEW_DEFERRED_TO_SHELL', 'BUILD_ASSETS_SAVED', 'MOBILE_LAYOUT_NOT_RUN', 'MOBILE_LAYOUT_OK',
  // The game playtest (gamePlaytest.ts): a pass, or a run that could not look, is never a defect of the app.
  'GAME_PLAYTEST_NOT_RUN', 'GAME_PLAYTEST_OK',
  // A repair's out-of-scope answer that OUR guard refused to write (autopsy eed79815): engine housekeeping.
  'REPAIR_OUT_OF_SCOPE',
  // A review whose findings OUR parser could not read (autopsy d798ddd3) — our instrument.
  'REVIEW_FINDINGS_UNREAD',
  // The user's pasted one-file app was kept as one file (pastedAppFormat.ts) — a decision, not a defect.
  'PASTED_APP_KEPT_ONE_FILE',
  // The user named a stack we do not build (unsupportedStack.ts) — a fact about OUR templates, not the app.
  'UNSUPPORTED_STACK',
  // ── NINE MORE OF OUR OWN RUN, Q-381's first batch (2026-10-09) ──────────────────────────────────
  // The 2026-10-04 census left 56 problem-severity codes in no registry at all, so `isAppFinding` said
  // yes to every one: each reached the user's build-health card as a problem with THEIR app and took 6
  // points off their app's health score. The nine below are the ones whose OWN recording site already
  // answers the question — each quote here is from that site, not from a judgement made now, which is
  // why they could be classified without the admin deciding anything. The codes that genuinely need a
  // decision about what a user should be told (`TOOL_ERROR`, `STUCK_TOOL`, the `OUTCOME_*` roll-ups,
  // `FEATURE_COVERAGE`, `SIMULATED_DATA_SHIPPED`) are deliberately NOT in this batch.
  //
  // 🔒 WHY THIS MOVES NO MONEY, on the same argument as the block above: a RED gate flips a build to
  // free only on `shippingIssueCount('error')`, and every code here is recorded at WARNING or INFO
  // severity, so the error count cannot change. `PLATFORM_SOURCE_WORKSPACE` is left OUT of this batch
  // for exactly that reason — it is the one unclassified code recorded at ERROR severity, so it is
  // money-adjacent and gets its own look rather than riding along here.
  'RELEASE_GATE_UNPROVEN',       // "not evidence the app is broken — the absence of evidence that it works" (its own detail)
  'LAST_CHANCE_PROOF_UNAVAILABLE', // "an infrastructure limit here, never evidence about the app itself" (its own detail)
  'SANDBOX_UNAVAILABLE',         // "Infrastructure condition, not an app error." (its own message)
  'SANDBOX_ADMISSION_EXHAUSTED',
  'ONESHOT_SCOPE_YIELD',
  'RUNTIME_UNCHECKED',           // our console capture failed — the class `VERIFY_DID_NOT_RUN` above already names
  'CLAIM_UNSUPPORTED',           // OUR closing summary over-claimed, and the summary is corrected in place — the class of SUMMARY_OFF_TOPIC
  'SUGGESTION_CALLED_REQUEST',   // OUR reply called the platform's own suggestions the user's request, and the reply now corrects it (#2619)
  'SUMMARY_SUPERSEDED',          // OUR closing summary predates a later finding / the cap, and the summary now says so (staleSummary.ts, #2566)
  'TIMELINE_TRUNCATED',          // our diagnostics timeline hit its own entry cap
  'PREVIEW_REVIVAL_RECIPE',      // our storage could not keep the wake-up recipe; the preview itself rendered
  'GUARD_REPEAT',                // our mistake guard did not hold — "needs an upstream/architectural fix" (its own message)
  'UPSELL_SUPPRESSED',           // whether WE asked for credits; its own comment calls the warning cases "a real fault of ours"
  'UNKNOWN_NAME_IN_REQUEST', 'REQUEST_SCOPE_NOTE',
  'SCRIPT_REQUEST_AS_WEB_APP', // a note to our builder and the user (scriptRequest.ts, Q-274)
  'PYTHON_BACKEND_UP', // our own start of the app's Python server (pythonBackendBoot.ts, Q-284)
  // Whether OUR checks could sign in behind the app's login page (signInExplore.ts) — our instrument.
  'AUTH_EXPLORE_SIGNED_IN', 'AUTH_EXPLORE_NOT_RUN',
  // Whether the platform's additions to the reply reached the screen (summaryAdditions.ts): a fact about our delivery.
  'SUMMARY_ADDITIONS_SHOWN', 'SUMMARY_REPLY_NOT_FOUND',
  'TIME_TO_FIRST_RENDER', 'POST_GREEN_WRITES', // measurements of the ENGINE (postGreenWrites.ts), never app findings
  // A write OUR engine recorded one way and landed another (snapshotIdentity.ts, autopsy 2d076ce8).
  'SAVED_SOURCE_DIVERGES',
  // Whether OUR vision call read the user's attachment in time (attachmentReadOutcome.ts, autopsy 1389f0d5).
  'ATTACHMENTS_READ',
  // …and whether OUR setup saved the user's attached text files whole in the project (attachmentFilesOnDisk.ts, #2415).
  'ATTACHMENTS_ON_DISK', 'ATTACHMENTS_NOT_ON_DISK',
  // …and its sibling: how far down OUR ladder a build fell (ladderDepth.ts) is a fact about our
  // routing, never about the user's app.
  'LADDER_DEPTH',
  'STRICT_TRIAL', // Q-008: which TypeScript mode the app compiled in — a measurement of our trial
  // How long OUR platform let a free build hold the sandbox (freeBuildTimeCap.ts) — a policy, never the app.
  'FREE_BUILD_TIME_CAP', 'FREE_BUILD_CHAIN_PAUSED',
  // OUR end-of-turn steer that handed the model its undefined classes (stylePolishResume.ts, autopsy 1be16985).
  'STYLE_RULES_RESUMED',
  'STYLE_RESUME_STOOD_DOWN', // our hand-back withheld at wrapping time (failedbr #2318), never a finding
  // OUR style pass ended by its own time cap (stylePassCap.ts) — a policy of ours, never the app.
  'STYLE_PASS_CAPPED',
  // OUR red-team pass's own timing line (FuzzProbe.redTeamRunNote) — a measurement of ours, never the app.
  'REDTEAM_RAN',
  // OUR repair pass's closing claim withheld because the pass changed nothing (repairClaim.ts, autopsy 6cd698cc).
  'REPAIR_CLAIM_WITHHELD',
  // OUR end-of-turn hand-back answered with no change (repairClaim.ts, autopsy db07e0af): a struggle of the engine.
  'HANDBACK_IGNORED',
  // OUR suggest-only review stopped in front of a reasoning engine (autopsy db07e0af) — a fact about OUR routing.
  'REVIEW_NOT_RUN_REASONING_ENGINE',
  // A reviewer finding OUR evidence refuted (reviewEvidence.ts) is a fact about the reviewer, not the app.
  'REVIEW_REFUTED_BY_EVIDENCE',
  // …and a finding not offered because its file no longer exists (autopsy f496c75b): about the reviewer.
  'REVIEW_OFFER_FILE_GONE',
  'SINGLE_FILE_KIT_INLINED',
  // A file OUR OWN post-build pass repaired is a fact about this engine, not a defect in the user's
  // app (autopsy 53d43c18). It is recorded as a warning so it is legible in the report and so a rising
  // rate is visible, but it must never count against the app or colour the release gate.
  'HTML_ENTRY_REPAIRED',
  'DANGLING_STYLESHEET_IMPORT_REMOVED', // our guard removed an import of a missing sheet (autopsy 120eb52f)
  // The decision to leave a turn as the ANSWER it is, rather than rebuild it on a higher rung
  // (autopsy e628efd4): a fact about OUR retry policy, never a defect in the user's app.
  'TURN_ANSWERED_A_QUESTION',
  // …and its sibling (2026-09-26): the model DECLINED, and its refusal was left standing as the answer.
  'TURN_DECLINED',
  // Initial-lane answers and their terminal outcome describe routing, not a defect in the app.
  'SIMPLE_BUILD_DECLINED', 'ONESHOT_DECLINED', 'OUTCOME_INITIAL_DECLINED',
  'OUTCOME_FINALIZATION_FAILED', // a failure settling our answer, not an app-code repair
  // …and its third sibling (Q-1019, 2026-10-15): the turn's whole ask was to remove ads that live inside
  // another service's player, which the app cannot reach into. The model said so and changed nothing — our
  // retry policy correctly left that answer standing. An unregistered code costs the USER 6 app-health
  // points (`isAppFinding`), and this is a fact about our engine, not a flaw in their app.
  'TURN_ANSWERED_NOT_OURS',
  // The REQUEST asked for a device power a web app does not have (autopsy 6bae5835) — a fact about what
  // the platform can deliver, told to the user in the summary, never a defect in the app that was built.
  'DEVICE_CAPABILITIES_TOLD',
  // The builder was handed the exact phone plugins the request needs — our own routing, not a finding.
  'NATIVE_CAPABILITY_BRIEF',
  // Our own deterministic label repair — housekeeping, never a finding against the app.
  'LABELS_REPAIRED',
  // Our own deterministic design-kit restore (kitRestore.ts, autopsy e725e002) and the note that the
  // sizers read the whole request (planningRequest.ts) — engine housekeeping, never app findings.
  'DESIGN_KIT_RESTORED', 'PLANNING_CONTEXT', 'DESIGN_KIT_KEPT', 'SHADOW_TWIN_REMOVED', 'DEAD_SALVAGE_REMOVED', 'DEAD_SALVAGE_KEPT', 'USER_FILE_KEPT', 'FILES_REMOVED_TOLD', 'DURABLE_READ_FAILED',
  // Our own deterministic 4px-grid snap (spacingSnap.ts, autopsy 536c8189) — housekeeping, and the thing
  // it replaced was a model hand-back that cost three calls and made the stylesheet worse.
  'SPACING_SNAPPED',
  // A measurement of our own write-time notes — never a finding against the app.
  'WRITE_TIME_QUALITY',
  // Same rule, same reason (autopsy 21b431e1): a dropped backslash that OUR deterministic pass put
  // back is this engine's own housekeeping. The user's app is correct by the time anybody reads it.
  'SCRIPT_INTEGRITY_REPAIRED',
  // How long OUR OWN fast lane spent in each of its phases is a fact about this engine's routing,
  // never a defect in the user's app (autopsy 21b431e1).
  'FAST_LANE_PHASES',
  // …and the decision NOT to start that lane on a rung that always reasons (fastLaneRung.ts,
  // autopsy ac41a924): a fact about OUR routing, never about the user's app.
  'FAST_LANE_SKIPPED_REASONING_RUNG',
  // …and not starting it for a GAME, which only the full builder's game recipes can build (autopsy 0bb437b4).
  'FAST_LANE_SKIPPED_GAME',
  'FAST_LANE_SKIPPED_IMAGE_APP',
  'FAST_LANE_SKIPPED_SANDBOX', // BR1952: unavailable infrastructure, never an app defect or repair offer
  // …and the lane HANDING OFF because its chain fell to such a rung mid-lane (autopsy Study-Racer).
  'FAST_LANE_FELL_TO_REASONING_RUNG',
  'FAST_LANE_STAYED_ON_REASONING_RUNG', // Q-926: the lane's stay on a reasoning rung, measured — a fact about OUR routing
  'LEFTOVER_COMPONENTS', // our net removed (or kept) components nothing imports (leftoverComponents.ts, db07e0af)
  'MILESTONE_NOTES_DROPPED', // Q-975: OUR prompt assembly could not keep the notes on a milestone build — never the user's app
  // …and each per-file call that handoff stopped (autopsy d382b398) — a planned handoff, not a failure.
  'LLM_CALL_HANDED_OFF',
  // …and the scope ask that lost the classifier race (failedbr #2470) — a planned cancel, not a failure.
  'LLM_CALL_ANSWERED_ELSEWHERE',
  // An observation about OUR checkpoint heuristic (autopsy SignBridge, 2026-09-26) — never the app.
  'CHECKPOINT_SIGNAL',
  // A suggest-only review on a green app that ran out of time — our process, never the app (same autopsy).
  'REVIEW_SUGGESTIONS_NOT_READY',
  // …and its sibling: what OUR calls that returned nothing cost in wall clock (providerWaste.ts).
  'PROVIDER_TIME_WASTED',
  'GROUNDING_COST', 'POST_ANSWER_TIMING', 'SERVICE_GRAPH_MULTI', 'SERVICE_GRAPH_SINGLE',
  'JOURNEY_NOT_DERIVED', 'RELEASE_GATE',
  // What we chose not to charge for is an accounting fact about OUR engine (unbilledTurns.ts).
  // Counting it as a finding about the user's app is the provider-error-as-app-blocker class
  // (autopsy 4efab9d7) through yet another door.
  'UNBILLED_BARREN_WORK',
  // Our own journey runner produced nothing — a statement about OUR check, never about their app.
  'JOURNEY_NOT_RUN',
  // …and the click explorer's two "did not look" outcomes (clickExplorer.ts): it never reached the app,
  // or found nothing safe to press. Facts about OUR instrument, never about the user's app.
  'EXPLORE_NOT_RUN', 'EXPLORE_NOTHING_TO_PRESS',
  // …and OUR starter unit-test pass saying why it added none (starterTestsSkip.ts, autopsy 9c612cdb): what our
  // pass could do in this project, never a defect in the app ("No tests at all" stays the readiness finding).
  'STARTER_TESTS_SKIPPED',
  // …and the reviewer's own version of that: the judge threw, or answered with something unreadable.
  // It used to be recorded as `CHEAP_REVIEW: PASS`, which is the fake-success class exactly. A review
  // that did not happen says something about OUR instrument, never about the user's app.
  'CHEAP_REVIEW_NOT_RUN',
  // How this turn was ROUTED is a fact about our engine, never a finding about the user's app.
  'BUILD_ORDER_READ_AS_EDIT', 'PORT_DIGEST',
  // How often the MODEL re-read files, a scan of the workspace we could not do, and a retry of our own:
  // three facts about our engine (autopsy de3bb2bb — REPEATED_READS was one of the two open warnings that
  // held a working app at YELLOW: "2 thing(s) worth a look").
  'REPEATED_READS',
  // …and how many model turns did nothing but update the plan (todoOnlyTurn.ts, autopsy 9c612cdb).
  'TODO_ONLY_TURNS',
  'WORKSPACE_SCAN_FAILED',
  'EMPTY_BUILD_RETRY',
  // …and its sibling: our own page-render browser produced nothing (autopsy c6e4c6ff). Same rule —
  // a check that did not run is a fact about OUR instrument, never about the user's pages.
  'PAGE_RENDER_NOT_RUN',
  // Project mode could not steer the build — the build itself is unaffected (projectPlannerBudget.ts).
  'PROJECT_MODE_FAILED',
  // …or stood down because the plan was too small to split — also a fact about OUR planner (6a4a799f).
  'PROJECT_MODE_STOOD_DOWN',
  // …and the roadmap standing down so ONE planner runs, not two (autopsy a2b9c802) — our routing.
  'MEGA_ROADMAP_STOOD_DOWN',
  // Whether THIS BUILD left a version in the Time Machine (restorePoint.ts). A statement about our own
  // safety net, never a finding about the user's app — a perfect app whose version write failed is
  // still a perfect app, and counting it against them is the provider-error-as-app-blocker class.
  'RESTORE_POINT',
  // The gate said RED and a real run said otherwise — a statement about OUR verdict (runProvenApp.ts).
  'VERDICT_HELD_BY_RUN',
  // HOW A BUILD ENDED IS NOT A FINDING ABOUT THE APP (abortOutcome.ts, 2026-09-18). These are recorded
  // at error severity so the report is honest that the build did not finish — but a cost ceiling, a
  // futility breaker, a deploy drain, a reclaimed lock, a reaper sweep or the user's own Stop says
  // nothing about the app's code, and counting one as a "build-breaking blocker" on the user's health
  // card is the provider-error-as-app-blocker class (autopsy 4efab9d7) through a new door.
  'OUTCOME_USER_STOPPED', 'OUTCOME_COST_CEILING', 'OUTCOME_WALLET_EMPTY', 'OUTCOME_FUTILE', 'OUTCOME_DEPLOY_DRAIN',
  'OUTCOME_SUPERSEDED', 'OUTCOME_REAPED', 'OUTCOME_AUTHORITY_UNAVAILABLE',
  // …and the two the deadline finalizer already wrote, for the same reason (the siblings, rule 3): the
  // wall-clock cap and an abort with no recorded cause end the RUN; neither is evidence about the app.
  // The release gate is RED on `buildOk:false` regardless, so this changes no verdict — only the
  // "N build-breaking blocker(s)" count a stopped build used to print about itself.
  // ⚠️ `OUTCOME_ABORTED_UNKNOWN` was split OUT of `OUTCOME_STOPPED` on 2026-09-20 (an abort whose
  // signal carried no cause, i.e. one that never went through `abortBuild`). It must be listed here
  // too or the split silently turns "we do not know why the run ended" into a blocker counted
  // against the user's app — `tests/everyAbortCauseRecordsAnOutcome.test.ts` caught exactly that.
  'OUTCOME_STOPPED', 'OUTCOME_BUILD_TIMEOUT', 'OUTCOME_ABORTED_UNKNOWN',
  // …and the sandbox that could not be set up (a9f8d186): infrastructure, the same class as a provider outage.
  'OUTCOME_SANDBOX_UNAVAILABLE',
  // …and the build engine (Surplus/provider) dying mid-build (failedbr 617–630): infra, never the app.
  'OUTCOME_ENGINE_UNAVAILABLE', 'OUTCOME_ENGINE_TIMEOUT',
  // …and the admin's AI pause (aiMaintenance.ts): the service, not the app (autopsy 81a0eda5).
  'OUTCOME_AI_PAUSED',
  // …and a turn that ended by asking the user a question (autopsy 35bd9e17): a hand-back, not a finding.
  'OUTCOME_ASKED_USER',
  // …and a turn the model declined with an honest answer (failedbr #2246): an answer, not a finding.
  'OUTCOME_DECLINED',
]);

/**
 * 🔴 IS THIS FINDING ABOUT THE APP, OR ABOUT THE ENGINE THAT BUILT IT? (autopsy 4efab9d7, 2026-09-15)
 *
 * The one predicate the release gate, the user's build-health card and every "is it shippable?"
 * count read from. It exists because the answer was being given in two places and both were wrong
 * in the same way: an ERROR recorded in the **provider** phase — a model call that timed out — was
 * counted as a "build-breaking blocker" of the APP. The gate went RED, the verdict was flipped to
 * NOT ok, and a build whose production bundle had compiled and whose dashboard was rendering on the
 * admin's own phone was declared not ready and made FREE. The admin's words: *"app ban jaye to
 * 'app not build' dikha kar free (₹0) charge nahi karna hai."*
 *
 * ⚠️ THE SAME CLASS HAD BEEN ROOT-CAUSED TWO DAYS EARLIER (report 70115adf, 2026-09-13) — for ONE
 * error message. `isBudgetEndedError` taught the recorder to file a *budget-ended* call as info; a
 * *timed-out* call, thrown by the very next code path, still landed as an unresolved error and was
 * still counted. Fixing the instance and not the class is what this repo's a38c6fef entry warns
 * about, and it recurred in 48 hours.
 *
 * THE RULE, stated once: **a fact about a provider call can never be a fact about the app.** A
 * timeout, a fallback, a rate limit, a benched key — these are the engine's struggle ledger, which
 * the admin reads and the fifth absolute rule mines. Whether the app works is decided by the app's
 * own evidence: does it typecheck, does it build, does it render, does a journey hold. So every
 * issue in the `provider` phase is excluded here BY PHASE, not by code — a new provider-phase code
 * added next month is excluded on the day it is written, which is the only way this stays fixed.
 *
 * Pure. Never throws.
 */
/**
 * The words that make a narration line READ like a problem. Hoisted so the classifier and
 * `narrationEchoesPromptSymptom` can never disagree about what counts as one.
 *
 * ⚠️ SINGULAR ONLY, AND THAT IS LOAD-BEARING RATHER THAN AN OVERSIGHT TO TIDY UP. `\berror\b` does
 * not match "errors" — the trailing "s" kills the word boundary — so "let me check the console
 * errors" is a step today while "the network error" is a problem. The asymmetry is almost certainly
 * accidental (the stripper one line below writes `errors?[- ]`, so the author handled plurals there
 * and forgot them here), but it is currently acting as a NOISE FILTER that suppresses roughly half
 * this class. Adding `s?` was measured against six realistic narration lines — "Let me verify there
 * are no TypeScript errors:", "Now let me handle the API errors gracefully:" and four more — and ALL
 * SIX newly flagged as problems. Widening this needs its own change and its own evidence; a test
 * pins the current behaviour so it cannot be "completed" by accident.
 */
const PROBLEM_WORD_SOURCE =
  "(error|failed|cannot|could not|not responding|isn'?t available|unavailable|retry|retrying"
  + '|stuck|timed out|blocked request|closed port|won\'?t come up|no files|warning)';
/**
 * Strip the BENIGN COMPOUNDS — "error boundary", "error handling", "warning banner" — that are
 * ordinary feature work rather than a failure. Hoisted out of the classifier (where it was added by
 * the ShopKhata autopsy 2026-07-17) so BOTH sides of the echo comparison can use it.
 *
 * 🔴 APPLYING IT TO ONE SIDE ONLY WAS A REAL DEFECT, found by adversarial review of this very change
 * before it merged. `said` came from the stripped narration while `known` came from the RAW prompt, so
 * an ordinary feature request — *"Build a checkout page with proper error handling and a warning
 * banner"* — put "error" and "warning" into the whitelist and silenced every genuine engine struggle
 * for the rest of that build. It traded false positives on fix-turns for false NEGATIVES on ordinary
 * builds, which is the same trade in the other direction.
 */
/**
 * A UI PROBE THAT MISSED IS THE MODEL'S OWN TOOL STEP, NOT AN ENGINE ERROR (build b4745cb1, 2026-10-06, Q-729).
 * "The add-transaction form is visible and the app rendered with no console errors, but the form field
 * selector timed out … Let me inspect the actual inputs." was filed as severity ERROR: "timed out" is a
 * failure verb, whoever its subject is. Here the subject is a selector the model guessed, on an app it had
 * just watched render — a struggle point (warning), never the build failing. A failure whose subject is
 * the ENGINE (dev server, build, install, sandbox, port, compiler) in the same sentence stays an error.
 * PURE.
 */
export function narrationIsProbeMiss(text: string): boolean {
  const t = String(text ?? '');
  const probe = /\b(?:selector|locator|element|xpath|query ?selector|click|tap)\b[^.!?\n]{0,60}\b(?:timed out|failed|could not|cannot|not found)\b/i.test(t)
    || /\b(?:could not|cannot|failed to)\s+(?:find|locate|match|click|tap|select)\b/i.test(t);
  if (!probe) return false;
  const engine = /\b(?:dev server|server|build|install(?:ation)?|sandbox|port|compil\w*|typecheck|tsc|npm|dependenc\w*|preview)\b[^.!?\n]{0,60}\b(?:failed|cannot|could not|unavailable|timed out)\b/i.test(t);
  return !engine;
}

function stripBenignCompounds(text: string): string {
  return String(text ?? '')
    .replace(/\berrors?[- ](boundar(?:y|ies)|handling|handlers?|messages?|states?|pages?|toasts?|ui|display)\b/gi, '')
    .replace(/\bwarnings?[- ](messages?|banners?|badges?|toasts?)\b/gi, '')
    // A NEGATED problem word is a success report (autopsy 6a5fb04b, 2026-09-30): "TypeScript compiled
    // successfully, কোনো error নেই" ("no error") was filed as a WARNING and listed among the build's
    // problems. `\berror\b` never matched the plural, so English "no errors" was already safe; the
    // singular, and the Indian-language negations the model narrates in, were not.
    .replace(/\b(?:no|zero|0|without)\s+(?:\w+\s+)?(?:error|warning)\b/gi, '')
    .replace(/\b(?:koi|koyi)\s+(?:bhi\s+)?(?:error|warning)\s+(?:nahi|nahin|nhi)\b/gi, '')
    .replace(/কোনো\s+(?:error|warning)\s+নেই/gi, '')
    .replace(/कोई\s+(?:भी\s+)?(?:error|warning)\s+नहीं/gi, '');
}

/** Non-global: `.test()` on a `/g` regex is STATEFUL (measured true/false/true on one string). */
const PROBLEM_WORD_RE = new RegExp(`\\b${PROBLEM_WORD_SOURCE}\\b`, 'i');
/** Global, used ONLY via `.match()`, which does reset `lastIndex`. */
const PROBLEM_WORD_RE_G = new RegExp(`\\b${PROBLEM_WORD_SOURCE}\\b`, 'gi');

/**
 * Is every problem word in this narration one the USER THEMSELVES reported?
 *
 * 🔴 THE DEFECT THIS ANSWERS (build e4ebcb5f, 2026-09-17). The prompt was *"Fix this error and
 * continue building the app: network error"*, and the agent's ordinary narration — *"Let me check the
 * current app structure and identify the network error:"* — was recorded as a PROBLEM. It is the agent
 * quoting the symptom it was asked to investigate, which is the most normal thing an agent does on a
 * "fix this error" turn.
 *
 * 🔑 THE CLASS, and why no keyword list can express it: the classifier asks *"does this sentence
 * contain a scary word?"* when the question it exists to answer is *"did the ENGINE fail?"* Four
 * separate patches have narrowed that predicate and not one has widened it.
 *
 * ⚠️ THREE CORRECTIONS FOUND BY ADVERSARIAL REVIEW BEFORE THIS MERGED, each of which turned a
 * plausible guard into a wrong one. They are the reason this function is shaped the way it is:
 *
 *  1. **`meta.prompt` is NOT reliably "the user's own words"** — an earlier draft of this comment said
 *     it was, and that sentence was load-bearing. `fixErrorAndContinuePrompt` (AgentV3Panel) composes
 *     the prompt from a PLATFORM prefix plus NavBharatAI's own error notice, so our own wording could
 *     whitelist its own vocabulary for a whole build. The composed prefixes are removed before
 *     harvesting.
 *  2. **It must only arm on an actual SYMPTOM REPORT.** Without that, a plain feature request —
 *     *"Build me a dashboard that shows error rates"* — silenced every later "error" narration in a
 *     build that reported no symptom at all. `isPlatformFixRequest` / `looksLikeMachineError` are this
 *     repo's existing answer to "is this message reporting a failure?", so the line is drawn once.
 *  3. **Both sides must speak the same vocabulary.** `said` was stripped of benign compounds and
 *     `known` was not, so *"add proper error handling"* put "error" into the whitelist. Both now go
 *     through `stripBenignCompounds`.
 *
 * `every`, not `some`: a line mixing the user's word with a NEW one ("the network error is back and
 * the preview is not responding") carries a word the user never reported, so it stays a problem.
 *
 * 🔴 STILL OPEN, named rather than covered over: when the wrapped body is itself NavBharatAI's own
 * branded notice ("The build produced no files. Please try again."), the guard still arms — that is
 * the fdd59ef8 "our own voice fed back" class, and it belongs to that fix, not this one.
 *
 * PURE. Never throws. No prompt, or a prompt that is not a symptom report ⇒ false ⇒ today's behaviour.
 */
export function narrationEchoesPromptSymptom(text: string, prompt: string | undefined | null): boolean {
  const raw = String(prompt ?? '');
  if (!raw) return false;
  // Only a message that REPORTS a failure may whitelist failure vocabulary. A feature request that
  // merely names the vocabulary must not.
  if (!isPlatformFixRequest(raw) && !looksLikeMachineError(raw)) return false;
  // Our own composed opener is not the user reporting anything.
  let asked = raw;
  for (const prefix of PLATFORM_COMPOSED_PREFIXES) asked = asked.split(prefix).join(' ');
  asked = stripBenignCompounds(asked);
  const said = (String(text ?? '').match(PROBLEM_WORD_RE_G) ?? []).map((w) => w.toLowerCase());
  if (said.length === 0) return false;
  const known = new Set((asked.match(PROBLEM_WORD_RE_G) ?? []).map((w) => w.toLowerCase()));
  return said.every((w) => known.has(w));
}

/**
 * WHAT EACH HEAL RESOLVES (autopsy de3bb2bb, 2026-10-01). Every heal below records its `*_HEALED` /
 * `*_REPAIRED` line only after re-running the check that raised the finding and seeing it pass — and then
 * left that finding OPEN. The release gate counts open warnings, so a fixed problem kept the app YELLOW
 * ("2 thing(s) worth a look" on that build: one was an integrity warning its own heal had just fixed).
 * The design heal and the explorer repair resolved theirs by hand (`resolveOnRecheck`); the rest never did.
 *
 * Resolution now happens in `record` itself, so a heal cannot forget it. `[]` means the heal resolves its
 * finding some other way (a readiness blocker re-judged by `recordReadinessRecovery`, or nothing recorded
 * before the heal). `tests/theCoactCollectorAutopsy.test.ts` (its census) fails when a heal code in the route is
 * missing here.
 */
export const HEAL_RESOLVES: Readonly<Record<string, readonly string[]>> = {
  MISSING_FILES_HEALED: ['MISSING_FILES_DETECTED'],
  SYNTAX_HEALED: ['SYNTAX_ERROR_DETECTED'],
  MISSING_EXPORT_HEALED: ['MISSING_EXPORT_DETECTED'],
  PREVIEW_COMPILE_HEALED: ['PREVIEW_COMPILE_DIVERGENCE'],
  BOOT_KILLING_ENV_GUARD_HEALED: ['BOOT_KILLING_ENV_GUARD'],
  INTEGRITY_HEALED: ['INTEGRITY_FOCUS_CONFLICT', 'INTEGRITY_ORPHAN_STYLESHEET', 'INTEGRITY_DUPLICATE_ENTRY', 'INTEGRITY_DUPLICATE_MODULE'],
  DESIGN_HEALED: ['DESIGN_PAGE_INCONSISTENT'],
  CSS_CLASSES_HEALED: ['CSS_CLASSES_UNDEFINED'],
  ACCESSIBILITY_HEALED: ['ACCESSIBILITY'],
  EXPLORE_REPAIRED: ['EXPLORE_FAILED'],
  // Change engine slice 2: a feature an edit removed, restored by the feature heal.
  FEATURE_REGRESSION_HEALED: ['FEATURE_REGRESSED'],
  // An imported app's migrations that ran clean — on the second attempt, after the boot installed the
  // dependencies — answer the first attempt's failure and the boot log's missing tables (Q-381 batch four).
  // Both were left open before, so a fixed database kept its "fix the database setup" button.
  IMPORT_DB_MIGRATIONS_APPLIED: ['IMPORT_DB_MIGRATIONS_FAILED', 'DB_SCHEMA_MISSING'],
  REVIEW_FUNCTIONAL_REPAIRED: [],
  HOOKS_RULES_HEALED: [],
  INCOMPLETE_CODE_HEALED: [],
  HTML_ENTRY_REPAIRED: [],
  IMPORT_PATH_AUTOFIXED: [],
  LABELS_REPAIRED: [],
  SCRIPT_INTEGRITY_REPAIRED: [],
  TSCONFIG_EXTENDS_REPAIRED: [],
  TSCONFIG_REFERENCES_REPAIRED: [],
  TSCONFIG_MARKUP_REPAIRED: [],
};

export function isAppFinding(issue: Pick<BuildIssue, 'phase' | 'code'>): boolean {
  if (!issue) return false;
  if (issue.phase === 'provider') return false;
  // A sandbox that could not be set up is our infrastructure, never the app's code — the same rule as a
  // provider call, applied BY PHASE for the same reason (autopsy a9f8d186, 2026-09-30: a setup error on a
  // stale handle was counted as "1 build-breaking blocker" of an app that rendered in a real browser).
  if (issue.phase === 'sandbox') return false;
  return !PROCESS_ONLY_CODES.has(issue.code);
}

/**
 * How recently a build must have recorded something to count as STILL RUNNING rather than ended.
 *
 * Two heartbeat intervals (the heartbeat is once a minute), so a single missed beat cannot make a live
 * build read as one that stopped. See `deriveRootCause`'s honesty note for why the slack leans this way.
 */
export const STILL_RUNNING_WINDOW_MS = 150_000;

export interface BuildIssue {
  /** When the issue was recorded (ms) — the LATEST occurrence if repeatCount > 1. */
  ts: number;
  /** Which part of the pipeline it came from. */
  phase: IssuePhase;
  severity: IssueSeverity;
  /** Stable machine code, e.g. PROVIDER_FALLBACK, TOOL_ERROR, NO_BUILD_NUDGE, READINESS_BLOCKER. */
  code: string;
  /** Technical, human-readable description. */
  message: string;
  /** True if v5.0 recovered on its own; false if it remained a problem in the final build. */
  autoResolved: boolean;
  /**
   * True when this entry is an OBSERVATION about the user's pre-existing code rather than a defect of
   * ours — nothing was broken by us and nothing was fixed by us (mitrify autopsy 2026-08-04).
   *
   * Why it exists: an import/survey turn records advisory notes (unused deps, focus conflicts) that must
   * not count as OUR unresolved defects, so `importTurnObservation` set `autoResolved: true`. That
   * silenced the false-defect count but created a false SELF-HEAL count instead — the reported build
   * claimed "32 auto-resolved" when it had healed essentially nothing; 14 of those were notes about code
   * it never touched. A self-heal tally that inflates itself is exactly the dishonest reporting the
   * fifth absolute rule forbids, because it is the number the autopsy reads to judge the engine.
   * Observations are now their OWN bucket: neither auto-resolved nor unresolved.
   */
  observation?: boolean;
  /** Extra context (tool name, provider, file path, raw error) — optional. */
  detail?: string;
  /**
   * Admin-only forensic note. `userFacingReport` must not copy this field (it is an allow-list).
   * Ordinary user-facing context belongs in `detail`, which the user view keeps (after provider
   * redaction). Do not put a recovery-reason token in `detail`.
   */
  adminDetail?: string;
  /** Set when the SAME code+message repeated back-to-back (e.g. many identical "▶ write_file" tool
   *  calls) — collapsed into one entry instead of one line per occurrence. Absent/1 = no repeat. */
  repeatCount?: number;
}

/**
 * AI Diagnosis Bundle — gap #3 (sandbox raw logs). The full stdout/stderr/exit code of a sandbox
 * command (npm install, tsc, vite build, the dev server). The timeline only carries a one-line
 * marker; the raw logs that actually explain ~80% of "the app won't run" failures live here.
 */
export interface SandboxCommandRecord {
  ts: number;
  typecheckProof?: TypecheckCommandProof;
  command: string;
  /** Process exit code. null when the actuator could not report one (e.g. it threw). */
  exitCode: number | null;
  durationMs?: number;
  /** Captured stdout (capped — far larger than the timeline's one-liner). */
  stdout: string;
  /** Captured stderr (capped). */
  stderr: string;
}

/**
 * AI Diagnosis Bundle — gap #4 (LLM input/output). One model turn's request/response shape: which
 * provider/model, the prompt + response sizes (and a head preview), the finish reason, token usage
 * and latency. This is what reveals a truncated 8K response, a max_tokens stop, or a slow provider.
 */
export interface LlmCallRecord {
  ts: number;
  provider?: string;
  model?: string;
  /** Head of the assembled prompt (system + last user turn), capped — for "what did we ask". */
  promptPreview?: string;
  /** Head of the model's text response, capped — for "what did it reply / did it truncate". */
  responsePreview?: string;
  promptChars?: number;
  responseChars?: number;
  /** Anthropic stop_reason: 'end_turn' | 'tool_use' | 'max_tokens' | … — 'max_tokens' = truncated. */
  finishReason?: string | null;
  toolCalls?: number;
  inputTokens?: number;
  outputTokens?: number;
  /**
   * The time the CALLER waited, in ms — the whole provider chain, including every rung that was tried, timed
   * out, rate-limited or abandoned before the one that answered. It is what preparation is subtracted from.
   */
  latencyMs?: number;
  /**
   * The answering model's OWN time, in ms (TurnResult.attemptMs) — present on a successful call through a
   * fallback chain. `model` names that rung, so a per-model speed reads THIS, never `latencyMs`: autopsy
   * 303e8a6f's row said "kimi-k2.7-code 18 s" when KIMI answered in 3.4 s after GLM crawled for 15 s.
   */
  answerMs?: number;
  /**
   * Time on rungs the chain TRIED and lost before the answering one, in ms (TurnResult.fallbackMs) — measured
   * per failed attempt. Whatever is left of `latencyMs` beyond `fallbackMs + answerMs` was spent by the caller
   * before the provider call (transcript compaction, working-set reads), never by an engine.
   */
  fallbackMs?: number;
  /** How long the answering provider took to OPEN its streamed response (TurnResult.openedAfterMs). */
  openMs?: number;
  /** How long until its FIRST produced byte (TurnResult.firstOutputAfterMs) — sizes "opened, then silent". */
  firstOutputMs?: number;
  ok: boolean;
  error?: string;
}

/**
 * True when `model` names an Anthropic Claude model (any Claude/Sonnet/Opus/Haiku id). Pure + total —
 * the single source of truth for "did Claude run" used by the weak-tier no-Claude honesty check
 * (`claudeModelUsed`). Kept here (not scattered per call site) so the two detectors can never drift
 * (rule 2 — one shared implementation). Matches on the id substring so a versioned id
 * (`claude-sonnet-4-6`, `claude-opus-4-8`, `claude-3-5-haiku-…`) is caught regardless of suffix.
 */
export function isClaudeModel(model: string | undefined | null): boolean {
  return typeof model === 'string' && /\b(claude|sonnet|opus|haiku)\b/i.test(model);
}

/**
 * AI Diagnosis Bundle — gap #1 (full errors). The timeline truncates an error to a short line; this
 * keeps the FULL message + stack so the real root cause (the actual throwing frame) is preserved.
 */
export interface CapturedError {
  ts: number;
  phase: IssuePhase;
  /** Full error message — NOT truncated to a timeline-sized snippet. */
  message: string;
  /** Stack trace when available. */
  stack?: string;
}

/**
 * AI Diagnosis Bundle — generated-file capture (#1 of the follow-up). When the app fails to compile,
 * the OFFENDING files' content is captured so the exact mismatch (e.g. a hook's return shape vs what
 * its consumer destructures) is VISIBLE in the report — no inference needed.
 */
export interface GeneratedFileRecord {
  ts: number;
  path: string;
  /** File content, capped — enough to see the bug, bounded for storage. */
  content: string;
  /** Why it was captured, e.g. "referenced by compile error". */
  note?: string;
}

/**
 * A PREVIEW failure captured from the running preview (the in-browser srcdoc iframe, or a live-server
 * runtime). The build can "succeed" yet the preview not render — capturing the real preview error
 * into the report makes that a 100%-real, downloadable signal instead of a screenshot the user must
 * send separately. ('live' server failures already appear in the sandbox command logs.)
 */
export interface PreviewErrorRecord {
  ts: number;
  /** Which preview surface failed. */
  source: 'in-browser' | 'live';
  /** The real error message/stack the preview reported (capped). */
  message: string;
}

/**
 * Billing & tier facts for THIS build (admin 2026-07-11: "free user / paid user, app kisne banaya,
 * kaun se providers fail hue" — the 2-day billing/provider system must show up in the report).
 * Written at settle time from the settled charge. Ordinary builds record a verified figure, never
 * an estimate. The owner-approved 2026-11-11 exception (BR2279 Weak/Surplus user-stop token floor)
 * may record an estimated real cost; those rows set `realCostEstimated: true`.
 * Absent on a build that never reached settle (e.g. a pre-stream refusal).
 */
export interface BuildBillingRecord {
  /** Who the build ran for, from `buildBillingLabel` (one rule at both settle paths): 'free-list (admin/tester)' |
   *  'weak (free tier — cheap engines) · charged ₹N' or '… · not charged' | 'paid' | 'billing-off (no charge)'.
   *  Reports stored before 2026-10-12 carry the older cheap-tier wording, which named a sign-up grant retired on
   *  2026-09-17 (autopsy 9c612cdb); `classifyReportTier` still reads both. */
  userTier: string;
  /** True when this build's bill was set against the user's wallet (billing applies and the bill is above
   *  zero). The money answer, so nobody has to parse `userTier` for it. Absent before 2026-10-12. */
  charged?: boolean;
  /** The ACTUAL amount charged (after every zeroing rule). 0 = a free build. */
  billedUsd?: number;
  billedInr?: number;
  /** Wallet tokens actually debited (absent when billing is off / nothing was charged). */
  walletTokensDebited?: number;
  /** ₹ that actually left the wallet (after the overdraft floor). See lib/chargeRecord.ts. */
  walletDebitedInr?: number;
  /** ₹ the overdraft floor made the platform absorb on this charge. */
  absorbedInr?: number;
  /** True when the floor capped the debit below the bill. */
  partialDebit?: true;
  /**
   * What the PROVIDERS really cost NavBharatAI for this build (USD, tokens only, at settle time's
   * rate card) — recorded on success AND failure, because a failed build still cost us. ADMIN-ONLY:
   * the White-Label Law forbids showing a user our cost or margin, and `userCostBreakdown` must never
   * carry it. Absent on reports written before 2026-09-14; the admin cost card then falls back to the
   * stored call log and says so.
   */
  realCostUsd?: number;
  /** True when `realCostUsd` is the 2026-11-11 Weak/Surplus stop token-floor estimate, not a settled receipt. */
  realCostEstimated?: true;
  /** Internal VM expense at the configured hourly rate (USD); 0 is unavailable if no rate exists. Not the customer service fee. */
  sandboxCostUsd?: number;
  preSandboxSubtotalUsd?: number;
  sandboxFeeUsd?: number;
  sandboxFeePct?: number;
  /** WHY a build was free when tokens were really spent (empty build / unrendered preview / onboarding). */
  zeroBillReason?: string;
  /** Power (Only Opus) mode. */
  powerMode?: boolean;
  /** The RESOLVED power level this build ran at ('weak' | 'off' | 'mini' | 'medium' | 'max') — so a
   *  report unambiguously shows whether it was the free/cheap WEAK tier (no Claude) or a normal build. */
  powerLevel?: string;
  /** True when this build was forced onto the cheap tier with Claude excluded by construction. */
  noClaude?: boolean;
}

export interface BuildDiagnosticsReport {
  schema: 'navbharatai.v3.build-diagnostics/1';
  /** P0 (2026-07-12) — the UNIQUE id of the build this report belongs to. Every build mints its own;
   *  the export validates it so a report can NEVER be exported for a different build than the active one. */
  buildId?: string;
  /** Stable hash of `prompt` (buildIdentity.computePromptHash) — a secondary consistency guard on export. */
  promptHash?: string;
  sessionId?: string;
  workspaceId?: string;
  prompt?: string;
  /** What ACTUALLY delivered (last successful call). See honestModelLabel. */
  model?: string;
  /** What the router INTENDED at build start — kept so routing intent is never lost. */
  plannedModel?: string;
  framework?: string;
  startedAt: number;
  endedAt?: number;
  ok?: boolean;
  summary?: string;
  counts: {
    total: number;
    errors: number;
    warnings: number;
    autoResolved: number;
    /**
     * Times the engine ROUTED AROUND a problem instead of fixing it — a fallback to another
     * provider or another lane. Deliberately NOT folded into `autoResolved`: rule 5 calls a
     * workaround a deferred root cause, and a tally that counts them as heals hides exactly the
     * debt the tally exists to surface.
     */
    workarounds?: number;
    /**
     * Non-blocking findings still there when the build ended (a readiness warning, a stale snapshot).
     * Once counted as heals; they repaired nothing — see NOT_A_REPAIR_CODES in `src/lib/healIssue.ts`.
     */
    leftOpen?: number;
    /** Which heal rule `autoResolved` was computed with (`HEAL_RULE`). Absent on older reports. */
    healRule?: number;
    unresolved: number;
    /** Advisory notes about the user's PRE-EXISTING code — not our defects and not our fixes. */
    observations?: number;
  };
  issues: BuildIssue[];
  /** AI Diagnosis Bundle — sandbox command raw logs (#3), LLM I/O (#4), full errors+stack (#1). */
  commands?: SandboxCommandRecord[];
  llmCalls?: LlmCallRecord[];
  errors?: CapturedError[];
  /** Offending generated files captured on a compile failure — so the exact bug is visible. */
  generatedFiles?: GeneratedFileRecord[];
  /** Preview failures (in-browser / live runtime) captured after the build — a build can pass yet not render. */
  previewErrors?: PreviewErrorRecord[];
  /** When this build was last repaired automatically after it ended (Q-148, previewAutoRepair.ts) — once per build. */
  previewAutoRepairAt?: number;
  /** Which provider delivered each build turn → turn count (e.g. { GLM: 18, CLAUDE: 2 }). Shows whether
   *  the cheap floor (GLM/KIMI) actually built it or it fell back to Claude. Absent if nothing recorded. */
  providerDelivery?: Record<string, number>;
  /** THE headline: the provider that drove the MOST turns — "app kisne banaya". Derived from
   *  providerDelivery at report time. Absent when no turn was attributed (non-agentic lanes). */
  builtBy?: string;
  /** How many times each provider FAILED a turn (threw → fell through to the next), e.g.
   *  { GLM: 3, VERTEX: 1 } — "kaun se providers fail hue, kitni baar". Absent if none failed. */
  providerFailures?: Record<string, number>;
  /** provider → "18 rate-limit, 2 timeout" — WHY it failed, not just how often. A count with no reason
   *  cannot be acted on; it can only be worried about. See recordProviderFailure. */
  providerFailureReasons?: Record<string, string>;
  /** Per-provider REAL token spend for this build (reconciled to the billed total; 'other' = aux
   *  calls). The report-level view of the Billing-Phase-3 ledger. */
  providerTokens?: Record<string, { inputTokens: number; outputTokens: number }>;
  /**
   * OBSERVATIONAL ONLY — fast-lane turns, which today reach the bill through neither the provider
   * ledger nor (for four of the seven call sites) the build total at all.
   *
   * WHY IT EXISTS (2026-08-11). Fixing fast-lane attribution moves real money in BOTH directions:
   * three call sites put their tokens in the build TOTAL but not the ledger, so they land in the
   * unattributed remainder and are priced at SONNET rates despite running on the cheap floor
   * (over-charge); four record nothing anywhere, so they are billed to nobody (our loss). The admin's
   * decision was to MEASURE BEFORE CHANGING — and measurement was impossible, because the second group
   * is invisible by construction.
   *
   * This makes it visible WITHOUT touching billing: it is never read by the cost path, only reported.
   */
  shadowFastLaneTokens?: Record<string, { inputTokens: number; outputTokens: number }>;
  /**
   * LIVE, UNRECONCILED token totals — what the provider ledger has attributed SO FAR, updated as the
   * build runs. Absent once the build settles, because `providerTokens` then holds the real,
   * reconciled figure.
   *
   * WHY IT EXISTS (autopsy f04421ef). A report taken while a build was still running printed
   * `GLM: 54 call(s) · 0 in · 0 out` — and those zeros are not a measurement, they are the absence of
   * one. I read that report and reported to the admin that the build had served ZERO tokens from cache
   * and was leaving a 75% saving on the table. Both claims were false: the field was empty because the
   * build had not settled, not because the number was zero. A report that can be misread that way by
   * the person who wrote the renderer is a report that lies.
   *
   * 🔒 NEVER REACHES BILLING. This is a snapshot of an in-flight ledger, missing the aux calls that
   * reconciliation folds into 'other'. Billing reads `providerTokens` and only `providerTokens` — the
   * same separation `shadowFastLaneTokens` keeps, and for the same reason.
   */
  /**
   * The ordered engine chain this build was ACTUALLY given, e.g.
   * `GLM(glm-5.2) → KIMI(kimi-k3) → CLAUDE → CLAUDE_HAIKU`.
   *
   * Without it, `providerDelivery: { KIMI: 54 }` with no GLM entry is unreadable: GLM might have been
   * in the chain and never reached, or never configured at all. See runnerChainSummary.ts. Admin-only,
   * like every other provider name.
   */
  providerChain?: string;
  /** The distinct provider families in that chain, for lining up against providerDelivery. */
  providerChainNames?: string[];
  /**
   * What the request analyser concluded about THIS prompt, recorded so a model's performance can be
   * correlated with the difficulty of the work it was given (modelPerformance.ts).
   *
   * 🔴 IT IS STORED RATHER THAN RE-DERIVED, AND THE DIFFERENCE IS NOT COSMETIC. `analyzeRequest` is
   * pure, so a reader could in principle re-run it on the stored prompt — but the stored prompt is
   * TRUNCATED (HISTORY_PROMPT_MAX = 200 chars) and the score has explicit length bands (+5 over 300,
   * +10 over 800) plus `fileCount` and `historyTurns` inputs that are not stored at all. Re-deriving
   * would therefore produce a DIFFERENT number from the one the build actually routed on, and print
   * it as if it were the same fact. A legacy report carries nothing here and must read as unavailable.
   *
   * Observability only: written once at build start from a value the route already computed, read by
   * nothing in the build path.
   */
  requestAnalysis?: RequestAnalysisRecord;
  liveTokens?: Record<string, { inputTokens: number; outputTokens: number }>;
  /** The cache-hit input tokens seen so far, paired with `liveTokens`. Same unreconciled status. */
  liveCacheReadInputTokens?: number;
  /**
   * ADMIN-ONLY infrastructure cost: how long this build held a real E2B VM, and our estimated spend on
   * it. Billed by WALL-CLOCK, so it is a completely different cost shape from token spend — a build
   * that used almost no tokens but sat on a VM for forty minutes still cost real money, and nothing in
   * this report used to show it. Never part of the user's bill (White-Label Law §3); absent when the
   * time was not measured on this instance. See sandboxCost.ts.
   */
  sandboxCost?: { seconds: number; usd: number; estimated: true };
  /** Fix 66 — total prefix-cache HIT input tokens (GLM/Kimi auto-cache). Compare against providerTokens'
   *  input total for the real cache-hit rate on this build. Absent/0 when nothing was cache-served. */
  cacheReadInputTokens?: number;
  /** Billing & tier facts (free/paid user, actual charge, wallet debit, why-free). */
  billing?: BuildBillingRecord;
  /**
   * HOW THE BUILD'S OWN ETA HELD UP — derived at serialization from the promise made at t=0 and the
   * two timestamps this record already carried. Admin/forensic only; see `etaAccuracy`. Absent on a
   * turn that showed no ETA (chat), on a legacy record, and on a build that has not ended.
   */
  etaAccuracy?: EtaAccuracy;
  /**
   * Milliseconds the build spent waiting for the USER's answer (a key, a plan, a database offer) — not build
   * time (autopsy 1219c639). Carried so the ETA history learns from the build's work only. Absent when 0.
   */
  userWaitMs?: number;
  /** The post-build quality reviewer's FULL findings (every small problem it listed) — not the
   *  400-char timeline snippet. This is what makes the report's "all problems" list complete. */
  review?: string;
  /** ONLY warning/error findings, excluding narration even when its raw severity is warning/error.
   *  Tool calls, heartbeats and progress narration stay outside this "problems only" view;
   *  `issues` (above) remains the full raw timeline for anyone who wants it. Always present (may be
   *  empty on a clean build). */
  problems: BuildIssue[];
  /** One-paragraph, plain-language ROOT CAUSE — the single most important line in the report. Derived
   *  from (in priority order) the deterministic BuildOutcome classification, the reviewer's first
   *  [CRITICAL] finding, the first fully-captured error, or the first real problem — whichever is most
   *  specific. Undefined only when the build is still running with nothing to report yet. */
  rootCause?: string;
  /** Fix 37a (admin 2026-07-07: "app kitni baar fail hui yeh bhi likho") — how many EARLIER builds in
   *  THIS workspace's durable history ended not-ok before this one started. Makes repeat failure
   *  visible in every report instead of each report looking like the first attempt. */
  priorFailedBuilds?: number;
  /**
   * What the USER lived through across this whole session — not what this one turn saw.
   *
   * Two admin complaints shared one root cause: a 58-minute session reported as 18 minutes, and three
   * workspace wipes that no report mentioned. Both because `startedAt`/`endedAt` and the data-loss
   * events are PER TURN. See sessionSummary.
   */
  session?: { turns: number; elapsedMs: number; dataLossTotal: number; failedTurns: number; truncated: boolean; line: string };
  /**
   * The provider-time waste ledger as NUMBERS, beside the PROVIDER_TIME_WASTED sentence (autopsy 303e8a6f).
   * The admin accepted the first rung's walk-aways as "provider weather" (Q-009) with a reopen line of "more
   * than 10% of builds' wall time over a day" — and nothing could compute that: the ledger existed only as
   * prose, per build. `buildMs` is the clock the shares are of. Absent on reports written before it.
   */
  providerWaste?: { msByKind: Record<string, number>; callsByKind: Record<string, number>; msByFamily: Record<string, number>; buildMs: number };
  /**
   * Pro Chain V2 (owner t350u, z@ test chain Surplus → Router One → Qubax → Mitrify): which engine each
   * agent used, fallbacks, Surplus drops and how each supplier's price/usage was known. Admin-only like
   * every provider name here. Absent on every build that does not run the v2 chain.
   */
  proChainV2?: {
    reason: string;
    agents: Record<string, Record<string, number>>;
    fallbackTurns: number;
    surplusDrops: number;
    failedCalls: Record<string, number>;
    rateSources: Record<string, string>;
    usageEstimatedTurns: Record<string, number>;
  };
  /** Fix 37c — explicit data-loss/recovery events (sandbox recycled, files restored, generation
   *  reset), each with the observed CAUSE, so "data kyu udha" is answered inside the report itself. */
  dataLossEvents?: Array<{ ts: number; cause: string; detail: string }>;
  /**
   * WHAT THIS COPY OF THE REPORT NO LONGER CONTAINS — see reportTruncation.ts.
   *
   * Written by the recorder when its own caps dropped anything, and merged again by every storage
   * pass. `complete: true` is a measurement; ABSENT means the report predates the check and a reader
   * must say "not recorded" rather than "nothing was lost".
   */
  truncation?: ReportTruncation;
  /** U-1 — the signed determinism-audit manifest for this build (routing inputs + file hashes). */
  manifest?: BuildManifestV1;
}

export interface BuildDiagnosticsMeta {
  /** P0 — the unique id minted for THIS build (route generates it at build start). */
  buildId?: string;
  /** Stable hash of the prompt (route passes computePromptHash(prompt)). */
  promptHash?: string;
  sessionId?: string;
  workspaceId?: string;
  prompt?: string;
  model?: string;
  framework?: string;
  /** Live evidence reads compare compiler-start revision with the current source; never serialized. */
  currentSourceRevision?: () => number;
  /** Injected clock for deterministic tests; defaults to Date.now. */
  now?: () => number;
  /** Fired after EVERY recorded issue / ingested event / finish, with the current report — so the
   *  route can persist it in REAL TIME (the report is never empty mid-build and survives a crash). */
  onUpdate?: (report: BuildDiagnosticsReport) => void;
}

/** Hard cap on timeline entries so a runaway loop can't grow the report without bound. */
const MAX_ISSUES = 2000;
/** Cap on the "problems" (noise-free) view — kept well under MAX_ISSUES so it can never itself
 *  bypass the storage byte-budget even on a build with an unusually large number of real problems. */
const MAX_PROBLEMS = 300;
/** Caps for the AI Diagnosis Bundle channels (a long build runs many commands / model turns). */
const MAX_COMMANDS = 300;
const MAX_LLM_CALLS = 300;
const MAX_ERRORS = 200;
const MAX_GEN_FILES = 20;
const GEN_FILE_CAP = 6000;
const MAX_PREVIEW_ERRORS = 30;
const PREVIEW_ERROR_CAP = 4000;
/** Per-stream output cap — large enough to hold a real npm/tsc/vite failure, bounded for storage. */
const CMD_OUTPUT_CAP = 4000;
const LLM_PREVIEW_CAP = 2000;

/**
 * Prompt size (pre-compaction, in characters) past which a step is called out as pathological.
 *
 * 8 MB, chosen to sit far above any legitimate build. A large real prompt is a few hundred KB — the
 * transcript compactor exists precisely because ~233 KB was once enough to time the cheap floor out.
 * Anything at this scale is a tool result that should never have been read, not a big project.
 */
const HUGE_PROMPT_CHARS = 8 * 1024 * 1024;
const ERROR_MESSAGE_CAP = 4000;
const STACK_CAP = 4000;

/** Keep the last `cap` chars of a stream — the tail is where the actual error/stack lives. */
function capTail(s: string | undefined, cap: number): string {
  const t = String(s ?? '');
  return t.length <= cap ? t : `…[${t.length - cap} chars truncated]…\n${t.slice(t.length - cap)}`;
}
/** How much of a shell command a report keeps. */
export const CMD_TEXT_CAP = 500;

/**
 * Keep BOTH ends of a long command. PURE.
 *
 * 🔴 AUTOPSY 39955124 (2026-10-01). Every typecheck the platform runs is `TSC_ENSURE; node_modules/.bin/tsc
 * --noEmit …`, and the ensure prefix alone is longer than the 500 characters a report kept. Cut from the
 * head, the stored command never contained `tsc --noEmit`, so the gate's evidence readers
 * (`typecheckEvidenceFromCommands`, `agentRunEvidence`) could not recognise six clean write-time checks
 * and the release gate said "the typecheck did not run". The command's own words are at its END; a
 * prefix of boilerplate is the part that can go.
 */
export function clipCommand(command: string, cap: number = CMD_TEXT_CAP): string {
  const t = String(command ?? '');
  if (t.length <= cap) return t;
  const head = Math.floor(cap * 0.4);
  return `${t.slice(0, head)} … ${t.slice(t.length - (cap - head - 3))}`;
}

/** Keep the first `cap` chars — for prompts/responses where the head is the informative part. */
function capHead(s: string | undefined, cap: number): string {
  const t = String(s ?? '');
  return t.length <= cap ? t : `${t.slice(0, cap)}…[${t.length - cap} chars truncated]`;
}

/**
 * Bound the "problems" view to the most recent `MAX_PROBLEMS` entries. Exported so
 * `trimReportForStorage` (DiagnosticsStore.ts) can RECOMPUTE `problems` from the storage-trimmed
 * `issues` array with the SAME cap — otherwise a `problems` list derived from the pre-trim issues
 * could reference entries no longer present in the stored `issues` timeline (an inconsistent report)
 * or itself bypass the Firestore byte-budget safety net. PURE + unit-testable.
 */
export function capProblems(problems: readonly BuildIssue[]): BuildIssue[] {
  return problems.length <= MAX_PROBLEMS ? [...problems] : problems.slice(problems.length - MAX_PROBLEMS);
}

/**
 * A repeated sentence is not a measured finding, even when the narration classifier gave it a loud
 * severity. Use the same distinction as the recorder's tallies, without changing the raw timeline.
 * Resolved findings, provider struggles and observations remain report problems: none is narration.
 */
export function isReportProblem(issue: Pick<BuildIssue, 'severity' | 'code'>): boolean {
  return issue.severity !== 'info' && !isNarrationEntry(issue);
}

/** One projection for live, stored and rendered reports. Filter BEFORE the cap so notes spend no slots. */
export function reportProblems(issues: readonly BuildIssue[]): BuildIssue[] {
  return capProblems(issues.filter(isReportProblem));
}

export class BuildDiagnostics {
  private readonly issues: BuildIssue[] = [];
  /**
   * The build's running plan-only-turn count, held BY REFERENCE so the line is built from the final value
   * (Q-1030). See setTodoOnlyTally and todoOnlyTurnsLine for why the position matters.
   */
  private todoOnlyTally?: { turns: number; latencyMs: number; firstInRun?: number };
  /** provider → failure bucket → count. See recordProviderFailure. */
  private readonly providerFailureReasons = new Map<string, Map<string, number>>();
  private requestAnalysis?: RequestAnalysisRecord;
  /** See the transient-status note in the narration handler. */
  private transientStatusRecorded = false;
  /** Type errors the LAST typecheck row recorded (SANDBOX_CMD "typecheck … → N type errors" / "clean"). */
  private openTypeErrors = 0;
  /** Readiness warnings already recorded this build — each is recorded once (Q-068). */
  private readonly readinessWarningsSeen = new Set<string>();
  private readonly meta: BuildDiagnosticsMeta;
  private readonly now: () => number;
  private readonly startedAt: number;
  private endedAt?: number;
  private ok?: boolean;
  private summary?: string;
  /** Every closing reply a runner emitted (`done`), dated — so a later finding can be compared with it (staleSummary.ts, #2566). */
  private readonly repliesWritten: Array<{ ts: number; text: string }> = [];
  /** The last clean real-browser preview check (recordPreviewVerified) — it answers every finding before it. */
  private previewVerifiedAt: number | null = null;
  /** Tool calls that have STARTED but not yet returned — used to name what a hang is stuck on. */
  private readonly pending = new Map<string, { tool: string; ts: number }>();
  /** Last thing the agent was doing — surfaced in the minute-by-minute heartbeat. */
  private lastActivity = 'starting';
  /** The long non-tool stretch currently running — see heartbeat()/enterPhase() for why this exists. */
  private activePhase: { name: string; at: number } | null = null;
  private truncated = false;
  /** AI Diagnosis Bundle channels — raw sandbox logs (#3), LLM I/O (#4), full errors+stack (#1). */
  private readonly commands: SandboxCommandRecord[] = [];
  private readonly llmCalls: LlmCallRecord[] = [];
  private readonly errors: CapturedError[] = [];
  private readonly generatedFiles: GeneratedFileRecord[] = [];
  private readonly previewErrors: PreviewErrorRecord[] = [];
  /** Which provider actually DELIVERED each build turn (GLM/KIMI/CLAUDE/…) → turn count. Lets the
   *  downloadable report answer "kaun sa reply kis provider se aaya" — the cheap-floor-vs-Claude split. */
  private readonly providerDelivery = new Map<string, number>();
  /** Per engine FAMILY: measured answer times, failure codes and who carried on (engineDayStats.ts). */
  private readonly engineAnswerTimes = new Map<string, { n: number; ms: number }>();
  private readonly engineFailureCodes = new Map<string, Map<string, number>>();
  private readonly engineCarriedBy = new Map<string, Map<string, number>>();
  private engineDayRecorded = false;
  private readonly providerFailures = new Map<string, number>();
  private providerTokens?: Record<string, { inputTokens: number; outputTokens: number }>;
  private shadowFastLaneTokens?: Record<string, { inputTokens: number; outputTokens: number }>;
  private providerChain?: string;
  private providerChainNames?: string[];
  private plannedFirstRung?: string;
  private liveTokens?: Record<string, { inputTokens: number; outputTokens: number }>;
  private liveCacheReadInputTokens?: number;
  private sandboxCostRecord?: { seconds: number; usd: number; estimated: true };
  private cacheReadInputTokens?: number;
  private providerWaste?: BuildDiagnosticsReport['providerWaste'];
  /** Live Pro Chain V2 tally, read at serialization (same lifetime rule as todoOnlyTally). */
  private proChainV2Source?: { snapshot(): NonNullable<BuildDiagnosticsReport['proChainV2']> };
  /** When the build waited for the USER ([start, end] ms) — see addUserWait. */
  private userWaitSpans: Array<{ a: number; b: number }> = [];
  /** Timed setup spans before the first model call ([start, end] ms) — see recordSetupTiming. */
  private readonly setupSpans: Array<{ startMs: number; endMs: number; message: string }> = [];
  private billing?: BuildBillingRecord;
  /** What the user was promised at t=0 — see `etaAccuracy`. Absent on turns that show no ETA. */
  private etaPromise?: EtaPromise;
  /** Time the build spent waiting for the USER to answer (a key, a plan, a database offer) — see `addUserWait`. */
  private userWaitMs = 0;
  private reviewText?: string;
  private manifest?: BuildManifestV1;
  private priorFailedBuilds: number | undefined;
  /**
   * How many entries each channel REALLY had, including the ones the caps below refused.
   *
   * 🔴 Counting the refusals is the whole fix. `this.commands.length` can only ever report the cap;
   * a build that ran 500 commands and a build that ran exactly 300 were identical in the record, and
   * the storage layer then cut that to 40 with no statement either. A counter costs one integer and
   * makes "40 of 500" sayable. See reportTruncation.ts.
   */
  private channelTotals: { commands: number; llmCalls: number; errors: number } = { commands: 0, llmCalls: 0, errors: 0 };
  private session: BuildDiagnosticsReport['session'];
  private dataLossEvents: Array<{ ts: number; cause: string; detail: string }> = [];

  /**
   * Files/framework known for this workspace, used only to decide whether a failed
   * npm install is a missing-manifest on a clearly non-Node tree. Unset means
   * the exclusion does not fire (main's behaviour).
   */
  private workspaceTree: DevServerLaunchInput | null = null;

  constructor(meta: BuildDiagnosticsMeta = {}) {
    this.meta = meta;
    // A new build has proven nothing yet — see `renderSeenThisBuild` in renderProof.ts.
    if (meta.workspaceId) forgetRenderSeen(meta.workspaceId);
    this.now = meta.now ?? (() => Date.now());
    this.startedAt = this.now();
  }

  /** Record the tree the launch plan saw, so a later command can be judged against it. */
  setWorkspaceTree(tree: DevServerLaunchInput): DevServerLaunchInput {
    this.workspaceTree = tree;
    return tree;
  }

  /** Persist the current report in REAL TIME (best-effort; never throws). */
  private notify(): void {
    try { this.meta.onUpdate?.(this.report()); } catch { /* persistence is best-effort */ }
  }

  /**
   * Record an issue/timeline entry. Capped so a runaway build can't grow it without bound.
   *
   * DEDUP: a build routinely repeats the exact same code+message back-to-back (many identical
   * "▶ write_file" tool-call entries, "⏱ minute N — still working" heartbeats with the same status,
   * the same narration line double-emitted) — recording each as its own line bloats the report with
   * pure noise while adding zero information (the message is byte-identical). Collapse a back-to-back
   * repeat into the PREVIOUS entry's `repeatCount` instead of pushing a new one.
   */
  record(issue: Omit<BuildIssue, 'ts'> & { ts?: number }): void {
    // A handoff is not a successful recheck. Only the verifier may close these findings later.
    if (issue.code === 'SIMPLE_BUILD_VERIFY_ERROR' || issue.code === 'ONESHOT_VERIFY_FAILED') {
      issue = { ...issue, autoResolved: false };
    }
    // Outcomes are facts, not narration. The route's generic onNote adapter labels notes as
    // info/auto-resolved; restore the canonical severity so the final outcome cannot be hidden.
    if (issue.code === 'OUTCOME_ASKED_USER' || issue.code === 'OUTCOME_DECLINED') {
      issue = { ...issue, phase: 'build', severity: 'info', autoResolved: false };
    } else if (issue.code === 'OUTCOME_EMPTY_BUILD' || issue.code === 'OUTCOME_SANDBOX_UNAVAILABLE') {
      issue = { ...issue, phase: 'build', severity: 'error', autoResolved: false };
    }

    // SURPLUS uses its dedicated non-streaming runner (stream: false). A missing SURPLUS usage
    // receipt is not caused by AGENTV3_STREAM_BUILD_CALLS; keep the cost unmeasured and point to
    // provider receipt reconciliation rather than recommending a global streaming change.
    const usageContext = String(issue.message || '') + ' ' + String(issue.detail || '');
    if (issue.code === 'USAGE_NOT_REPORTED' && /\bSURPLUS\b/i.test(usageContext)) {
      issue = {
        ...issue,
        detail: 'SURPLUS uses the dedicated non-streaming runner (stream: false), so streaming configuration and streamed-usage options do not apply to this call. This turn did not produce a usable provider usage/receipt mapping. Keep the provider cost unmeasured and reconcile against the provider receipt or invoice; do not infer zero cost or change the global streaming flag for this warning.',
      };
    }
    if (issue.code === 'SANDBOX_CMD' && typeof issue.message === 'string' && /\btypecheck\b/i.test(issue.message)) {
      const n = /→\s*(\d+)\s+type errors?/.exec(issue.message);
      this.openTypeErrors = n ? Number(n[1]) : /→\s*clean\b/.test(issue.message) ? 0 : this.openTypeErrors;
    }
    // The render proof, readable by the tools too (renderProof.ts) — same rule as renderProvenByAnyActor.
    if (this.meta.workspaceId && issue.severity === 'info' && typeof issue.code === 'string' && RENDER_PROVEN_CODES.has(issue.code)) {
      noteRenderSeen(this.meta.workspaceId);
    }
    // A heal that re-checked and passed resolves what it healed — see HEAL_RESOLVES.
    const healed = typeof issue.code === 'string' ? HEAL_RESOLVES[issue.code] : undefined;
    if (healed && issue.autoResolved === true) for (const code of healed) this.resolveOnRecheck(code);
    const last = this.issues[this.issues.length - 1];
    if (last && last.phase === issue.phase && last.code === issue.code && last.message === issue.message) {
      last.repeatCount = (last.repeatCount ?? 1) + 1;
      last.ts = issue.ts ?? this.now();
      this.notify();
      return;
    }
    if (this.issues.length >= MAX_ISSUES && !this.truncated) {
      this.truncated = true;
      // ⚠️ THE OLD WORDING HERE WAS "earlier detail retained, later activity omitted" AND IT WAS
      // TRUE — the cap used to `return` without recording, so everything after entry 2000 was lost.
      // It now keeps both ends (pushBounded), so the sentence had to change with the behaviour: a
      // line describing the old rule on a timeline built by the new one is the kind of quiet lie
      // rule 5 exists to forbid.
      pushBounded(this.issues, { ts: this.now(), phase: 'build', severity: 'warning', code: 'TIMELINE_TRUNCATED', message: `Timeline capped at ${MAX_ISSUES} entries — the start and the end of the build are kept, the middle is dropped.`, autoResolved: false }, MAX_ISSUES);
    }
    pushBounded(this.issues, { ts: issue.ts ?? this.now(), ...issue }, MAX_ISSUES);
    this.notify();
  }

  /**
   * True when an UNRESOLVED readiness blocker proving a RUNTIME CRASH is on the timeline — a React
   * Rules-of-Hooks violation, an undefined JSX component, or an undefined hook (all recorded with the
   * literal "crash at runtime"). Such a defect renders fine on the first paint and white-screens on a
   * later re-render, so the render-rescue (a one-shot snapshot) must NOT upgrade the build to success
   * while one is present (real report 8a6e4585). Reads the already-computed, full-workspace readiness
   * result — no re-analysis. Pure query; never throws.
   */
  /**
   * Did the readiness gate leave an UNRESOLVED blocker? Used so a recorded claim about the build can
   * never over-claim past what the build itself reported (real report 02be22e3: a snapshot was recorded
   * as "a verified working app" while the same report said "NOT READY · 5 incomplete features").
   * Pure query; never throws.
   */
  hasUnresolvedReadinessBlocker(): boolean {
    return this.issues.some((i) => i.code === 'READINESS_BLOCKER' && i.autoResolved !== true);
  }

  hasRuntimeCrashBlocker(): boolean {
    return this.issues.some(
      (i) =>
        i.code === 'READINESS_BLOCKER' &&
        i.severity === 'error' &&
        i.autoResolved !== true &&
        /crash(es)? at runtime/i.test(i.message || ''),
    );
  }

  /**
   * Is this build still ALIVE, rather than finished-without-saying-so?
   *
   * A live build records a HEARTBEAT every minute, so recent activity with no `endedAt` means it is
   * working. Two heartbeats of slack, so one missed beat cannot flip a live build to "ended" — and the
   * lean is deliberate (see the honesty note in `deriveRootCause`). Pure over `this.now()` and the
   * recorded issues, so it is testable without a clock.
   */
  private looksStillRunning(): boolean {
    if (this.endedAt !== undefined) return false;
    // Buffered evidence may arrive after a newer heartbeat. Insertion order is not event order.
    const last = this.issues.reduce((latest, issue) => Math.max(latest, issue.ts), this.startedAt);
    return this.now() - last <= STILL_RUNNING_WINDOW_MS;
  }

  /**
   * Record a periodic "still working" marker so even a long quiet stretch (a slow or hung step)
   * shows minute-by-minute progress in the report instead of a blank gap. Called on a timer by the
   * route. If a tool call is in-flight, it names it — so a hang is visible as "minute N — stuck on X".
   */
  heartbeat(): void {
    const mins = Math.max(1, Math.round((this.now() - this.startedAt) / 60_000));
    const inFlight = [...this.pending.values()].map((p) => p.tool);
    // THE BLIND SPOT THIS CLOSES (autopsy d6deaaf0, 2026-08-09). A heartbeat could only ever name a
    // TOOL the agent called. The long stretches of a build are NOT tool calls — importing a repo,
    // provisioning a database, `npm install`, booting the dev server, verifying the preview — so on
    // that report five consecutive heartbeats all pointed at the SAME narration line from minute 1,
    // and a 153-second window plus an 8m46s read-only survey were left with nothing to explain them.
    // The report could not answer "where did the time go?" because nothing was ever recording it.
    // An ACTIVE PHASE now outranks a stale last-activity line, so silence is described, not guessed.
    const status = inFlight.length
      ? `in-flight: ${inFlight.join(', ')}`
      : this.activePhase
        ? `${this.activePhase.name}, ${Math.round((this.now() - this.activePhase.at) / 1000)}s so far`
        : `last: ${this.lastActivity}`;
    this.record({ phase: 'build', severity: 'info', code: 'HEARTBEAT', message: `⏱ minute ${mins} — still working (${status})`, autoResolved: true });
  }

  /**
   * Mark the start of a long non-tool stretch (import, dependency install, preview boot, verification).
   * Idempotent-ish: a new phase supersedes an unclosed one rather than nesting, because these stretches
   * are sequential and a forgotten `exitPhase` must never freeze the heartbeat on a stale label.
   */
  enterPhase(name: string): void {
    const n = (name || '').trim();
    if (!n) return;
    if (this.activePhase) this.exitPhase();
    this.activePhase = { name: n, at: this.now() };
  }

  /**
   * Close the active phase and record how long it took — so the report carries a plain timeline of
   * where a build's minutes actually went, instead of a gap the next autopsy has to guess at.
   */
  exitPhase(): void {
    const p = this.activePhase;
    if (!p) return;
    this.activePhase = null;
    const seconds = Math.round((this.now() - p.at) / 1000);
    // Only worth a line when it actually consumed time; a sub-3s step is noise on the timeline.
    if (seconds >= 3) {
      this.record({
        phase: 'build', severity: 'info', code: 'PHASE_TIMING',
        message: `⏳ ${p.name} took ${seconds >= 60 ? `${Math.floor(seconds / 60)}m ${seconds % 60}s` : `${seconds}s`}.`,
        autoResolved: true,
      });
    }
  }

  /**
   * AI Diagnosis Bundle #3 — record a sandbox command's RAW result (full stdout/stderr/exit code).
   * The timeline gets a one-line marker (severity from the exit code); the full logs go to the
   * `commands` channel. This is the single highest-value diagnostic signal: a non-zero `npm install`
   * / `tsc` / `vite build` here explains most "the app generated but won't run" failures.
   */
  /** The last audit note recorded, so a re-install replaces its predecessor instead of stacking. */
  private lastAuditNote: string | null = null;
  /**
   * Did THIS build already run the compatible `npm audit fix`? Read from the command log rather than
   * from the env flag, so the note describes what actually happened in this run — a build where the
   * fix was skipped for time still gets the advice, and one where it ran does not.
   */
  private compatibleAuditFixRan = false;

  recordCommand(rec: { command: string; typecheckProof?: TypecheckCommandProof; exitCode: number | null; stdout?: string; stderr?: string; durationMs?: number; timing?: CommandTiming; tree?: DevServerLaunchInput | null }): void {
    // TD-4: one door. The audit parser below still sees vulnerability counts; it does not need values.
    rec = {
      ...rec,
      command: redactSecrets(rec.command),
      stdout: rec.stdout === undefined ? undefined : redactSecrets(rec.stdout),
      stderr: rec.stderr === undefined ? undefined : redactSecrets(rec.stderr),
    };
    // NPM ALREADY TOLD US (dukaan report 2026-08-12). That build's install printed "8 vulnerabilities
    // (4 moderate, 4 high)" and the report said nothing at all — not "clean", not "couldn't check". The
    // OSV-backed dep-health gate returns '' for BOTH outcomes, so silence proved nothing either way,
    // while the real answer sat in a log nobody parsed. Reading it here costs no network call, no model
    // call and no extra command, and it covers every install path by construction.
    if (looksLikeDependencyInstall(rec.command)) {
      try {
        // Set BEFORE the note is built, because the command that reveals this is usually the SAME one
        // whose output we are parsing: `looksLikeDependencyInstall` matches `audit`, so `npm audit fix`
        // both applies the compatible fixes and prints the tree they left behind.
        if (/\bnpm\b[^\n]*\baudit\b[^\n]*\bfix\b/.test(rec.command) && !/--force/.test(rec.command)) {
          this.compatibleAuditFixRan = true;
        }
        const audit = parseNpmAuditSummary(`${rec.stdout ?? ''}\n${rec.stderr ?? ''}`);
        const severity = auditSeverity(audit);
        const note = npmAuditNote(audit, { compatibleFixAlreadyRun: this.compatibleAuditFixRan });
        // Only the LATEST install describes the tree the app ships with, so a later result replaces an
        // earlier one rather than stacking a second, contradictory line in the same report.
        if (severity && note && this.lastAuditNote !== note) {
          this.lastAuditNote = note;
          // Spliced out and re-recorded rather than edited in place, so the entry carries the timestamp
          // of the install that actually produced it — the timeline stays a timeline.
          for (let i = this.issues.length - 1; i >= 0; i--) {
            if (this.issues[i].code === 'DEPENDENCY_VULNERABILITIES') this.issues.splice(i, 1);
          }
          this.record({
            phase: 'build',
            severity,
            // Never an ERROR: a working app with a vulnerable transitive dependency still works, and
            // blocking it would fail builds over something we cannot safely fix for the user.
            code: 'DEPENDENCY_VULNERABILITIES',
            message: note,
            autoResolved: false,
          });
        } else if (audit && audit.total === 0 && this.lastAuditNote !== null) {
          // 🔴 AUTOPSY 12c642ed (2026-09-30). `npm install` reported "2 vulnerabilities (1 moderate, 1 high)",
          // `npm audit fix` then printed "found 0 vulnerabilities" — and the warning stayed, telling the
          // user to run the very command that had just fixed it. A zero result was ignored because it has
          // no severity. The LATEST install describes the tree the app ships with, zero included.
          this.lastAuditNote = null;
          for (let i = this.issues.length - 1; i >= 0; i--) {
            if (this.issues[i].code === 'DEPENDENCY_VULNERABILITIES') this.issues.splice(i, 1);
          }
          this.record({
            phase: 'build',
            severity: 'info',
            code: 'DEPENDENCY_VULNERABILITIES_FIXED',
            message: 'The known vulnerabilities reported earlier in this build are gone — the latest install reports 0.',
            autoResolved: true,
          });
        }
      } catch { /* a diagnostic must never break the command it is describing */ }
    }
    this.channelTotals.commands += 1;
    // 🔒 BOTH ENDS, NEVER A PREFIX — see pushBounded. This was `if (length < MAX) push(...)`, which
    // stopped recording entirely past the cap, so the endgame `tsc` / `npm run build` of a long
    // build was never written down and the release gate's own evidence readers below could not see
    // it. The cap is unchanged; which commands fill it is what changed.
    pushBounded(this.commands, {
      ts: this.now(),
      command: clipCommand(rec.command),
      ...(rec.typecheckProof ? { typecheckProof: { ...rec.typecheckProof } } : {}),
      exitCode: rec.exitCode,
      durationMs: rec.durationMs,
      stdout: capTail(rec.stdout, CMD_OUTPUT_CAP),
      stderr: capTail(rec.stderr, CMD_OUTPUT_CAP),
    }, MAX_COMMANDS);
    // A non-zero exit is a build FAILURE only when it's a REAL failure — not a routine probe. See
    // isExpectedNonzeroExit: `|| true` guards, inspector tools whose exit 1 = "no match" (grep / pkill /
    // ss / …), and a health-probe curl hitting a not-yet-ready port all return non-zero WITHOUT anything
    // being wrong. Flagging those made a clean, successful build look error-ridden (a real report showed
    // 12 "errors", 6 of them just `grep`/`curl`/`ss` no-match exits). Admin-authorized 2026-07-03.
    const failed = rec.exitCode !== 0 && rec.exitCode !== null
      && !isExpectedNonzeroExit(rec.command, rec.exitCode)
      // A project-wide `tsc --noEmit` whose ONLY errors are in TEST files (missing vitest types in the
      // sandbox, a test's named-vs-default import) is not an APP-build failure — the app ships without
      // its test files and compiles clean. See isTestOnlyTypecheckFailure (deep-test build #4 rootCause).
      && !isTestOnlyTypecheckFailure(rec.command, rec.stdout, rec.stderr)
      // npm install ENOENT on a tree with no package.json is the platform running the Node
      // toolchain on a non-Node app (autopsy BR1987). It is not a defect of the app's code.
      && !isNpmInstallWithoutPackageJson(rec.command, rec.stdout, rec.stderr, rec.tree ?? this.workspaceTree)
      // A Maven / Go start that failed only because the image lacks the compiler is
      // infrastructure, not a compile error in the app.
      && !isMissingStartToolchain(rec.command, rec.stdout, rec.stderr)
      // An app with no test or lint script was asked for one (failedbr #1916): an answer, not a build failure.
      && !isMissingOptionalScript(rec.command, rec.stdout, rec.stderr)
      // A command that only READS (shellInspection.ts) cannot break the build: a failed `cd …; cat …` is a wrong guess
      // about where a file is, not a build failure (failedbr #2452 listed one as a "build-breaking blocker").
      && !isReadOnlyInspection(rec.command);
    const cmdHead = ourCommandLabel(rec.command) ?? rec.command.split('\n')[0].slice(0, 120);
    const durTxt = rec.durationMs != null ? ` (${Math.round(rec.durationMs / 1000)}s)` : '';
    // Q-273 — a slow command says where its time went (our setup / the machine / the command).
    const splitTxt = commandTimingText(rec.timing, rec.durationMs);
    // HONESTY (ShopSphere autopsy 2026-07-19): an `exit -1 (0s, empty)` means the command COULD NOT RUN
    // because the sandbox was reaped/expired/unreachable — an INFRASTRUCTURE condition, NOT an app-build
    // error. Reported as SANDBOX_CMD_FAILED it read like the app failed to compile (`tsc → exit -1`,
    // `tsconfig.json does not exist`) and could become the build's rootCause, falsely blaming the app.
    // Classify it distinctly so the report tells the truth and deriveRootCause never blames the app.
    const deadSandbox = failed && isDeadSandboxSignal({
      exitCode: rec.exitCode ?? 0,
      durationMs: rec.durationMs,
      stdout: rec.stdout,
      stderr: rec.stderr,
    });
    if (deadSandbox) {
      this.record({
        phase: 'build',
        severity: 'warning',
        code: 'SANDBOX_UNAVAILABLE',
        message: `$ ${cmdHead} → could not run — the build sandbox was unavailable (reaped/expired/unreachable). Infrastructure condition, not an app error.`,
        autoResolved: false,
        detail: capTail(rec.stderr || rec.stdout, 400) || undefined,
      });
      return;
    }
    // HONESTY (MediConnect autopsy 2026-07-19): a `prisma migrate`/`seed` can EXIT 0 while its output
    // proves the DB was never reachable (`P1001: Can't reach database server`, `did not come up on port
    // 5432`). The exit code lies — the migration did NOT apply. Recording it as a benign SANDBOX_CMD
    // let the builder believe the DB was ready and improvise a broken SQLite downgrade. Surface it as a
    // distinct DB_UNREACHABLE problem so the report tells the truth and the builder isn't fooled.
    if (!failed && detectSilentDbFailure({ command: rec.command, exitCode: rec.exitCode, stdout: rec.stdout, stderr: rec.stderr })) {
      this.record({
        phase: 'build',
        severity: 'error',
        code: 'DB_UNREACHABLE',
        message: `$ ${cmdHead} → reported exit 0 but the database was NOT reachable — the migration/query did not actually run.`,
        autoResolved: false,
        detail: capTail(rec.stderr || rec.stdout, 400) || undefined,
      });
      return;
    }
    this.record({
      phase: 'build',
      severity: failed ? 'error' : 'info',
      code: failed ? 'SANDBOX_CMD_FAILED' : 'SANDBOX_CMD',
      message: `$ ${cmdHead} → ${commandOutcomeText(rec)}${durTxt}${splitTxt}`,
      autoResolved: !failed,
      detail: failed ? capTail(rec.stderr || rec.stdout, 400) : undefined,
    });
    // A completed whole-project compiler check, never a build-only command, a help page,
    // a partial-file check, a pipe whose exit belongs to head/tail, or an interrupted command.
    if (rec.exitCode === 0 && looksLikeTypecheckCommand(rec.command)
      && /^\s*(?:(?:[.\w/-]+\/)?tsc|npx(?:\s+--no-install)?\s+tsc)\s/.test(rec.command)
      && !/[|;&]/.test(rec.command)
      && !/(?:^|\s)["']?[^\s"']+\.tsx?["']?(?=\s|$)/.test(rec.command)
      && !/(?:^|\s)(?:-p|--project)(?:\s|=)/.test(rec.command)
      && readAgentRunEvidence([{ ...rec, typecheckCurrent: this.currentCommandEvidence().at(-1)?.typecheckCurrent }]).typecheck === 'passed'
      && this.typecheckEvidenceFromAgentCommands() === 'passed') {
      this.resolveCompilerFailuresOnRecheck(rec.typecheckProof?.revision);
    }
  }

  /** Called only after the compiler genuinely passed; CSS-only/mixed failures need their own recheck. */
  resolveCompilerFailuresOnRecheck(checkedRevision?: number): number {
    // A live run cannot settle findings with a missing/stale receipt, even if exit zero is real.
    // Historical diagnostics without a live revision reader retain their original interpretation.
    if (this.meta.currentSourceRevision) {
      try {
        if (checkedRevision === undefined || checkedRevision !== this.meta.currentSourceRevision()) return 0;
      } catch { return 0; }
    }
    let cleared = 0;
    for (const issue of this.issues) {
      if (!['SIMPLE_BUILD_VERIFY_ERROR', 'ONESHOT_VERIFY_FAILED'].includes(issue.code) || issue.autoResolved) continue;
      const evidence = `${issue.message}\n${issue.detail ?? ''}`;
      if (!/\berror TS\d+\b/.test(evidence) || /CSS class mismatch/.test(evidence)) continue;
      issue.autoResolved = true;
      cleared++;
    }
    if (cleared > 0) this.notify();
    return cleared;
  }

  /**
   * Release-gate fallback evidence (2026-09-16): did a real typecheck already run somewhere in this
   * build's OWN command history, even though the deterministic post-build gate never ran one? See
   * `typecheckEvidenceFromCommands` in `./TscGate` for the full reasoning and the exact report that
   * surfaced the gap. `undefined` means "found nothing to go on" — callers should leave their own
   * evidence at whatever default they already had, never invent a pass.
   */
  private currentCommandEvidence(): Array<SandboxCommandRecord & { typecheckCurrent?: boolean }> {
    if (!this.meta.currentSourceRevision) return this.commands;
    let revision: number | undefined;
    try { revision = this.meta.currentSourceRevision(); } catch { /* no current proof */ }
    return this.commands.map(c => ({
      ...c,
      typecheckCurrent: revision !== undefined && c.typecheckProof?.project === true
        && c.typecheckProof.revision === revision,
    }));
  }

  typecheckEvidenceFromAgentCommands(): 'passed' | 'failed' | undefined {
    // Refutation and release readers must agree on native framework scope and live freshness.
    return readAgentRunEvidence(this.currentCommandEvidence()).typecheck;
  }

  /**
   * EVERYTHING this build's own command log already settles — see `./agentRunEvidence`.
   *
   * The generalisation of the method above. That one closed the typecheck half of autopsy 697b38ee
   * and was wired for that one fact; the `tests` half of the SAME report went unread, so a build
   * whose Playwright suite the agent had installed, run and PASSED was told it had "no test suite
   * that could be run here". A gate asks this instead of growing a third private fallback.
   *
   * Absent keys mean the log does not settle that fact — never a promotion to a pass.
   */
  agentRunEvidence(): AgentRunEvidence {
    return readAgentRunEvidence(this.currentCommandEvidence());
  }

  /**
   * THE EVIDENCE LEDGER (queue Q-101) — everything this build already proved, from its command log AND its
   * own timeline, in one vocabulary with the source of each fact. Every verdict reads this; see
   * `./evidenceLedger` and `tests/oneReadOfWhatIsProven.test.ts`.
   */
  evidenceLedger(): EvidenceLedger {
    return readEvidenceLedger(this.currentCommandEvidence(), this.report().issues);
  }

  /**
   * AI Diagnosis Bundle #4 — record one model turn's I/O (provider, model, prompt/response size +
   * preview, finish reason, tokens, latency). A `finishReason: 'max_tokens'` here is the smoking gun
   * for a truncated multi-file generation (the OneShot 8K-token cut-off).
   */
  /**
   * HOW LONG BEFORE THE BUILD ACTUALLY STARTED THINKING (admin report 2026-08-12).
   *
   * That build's first model call came 227 seconds in. For those 3 minutes 47 the user saw heartbeats
   * saying "still working" with nothing to report, and `SETUP_TIMING` cheerfully said "Workspace ready
   * in 0s" — measured before the sandbox restore, the dependency install and the secrets load, which
   * were the whole of it. So the one number the report did print about setup was the one part of setup
   * that was instant.
   *
   * Recorded HERE, on the first LLM call, because that is the only moment that can be defined without
   * guessing: everything before it is preparation, and the user experiences all of it as waiting. A
   * number nobody records is a number that grows.
   *
   * SECOND ROOT CAUSE — this diagnostic was itself misattributing time (admin report 2026-08-12, the
   * dukaan stock app). It printed:
   *
   *     107s passed before the build made its first model call — sandbox setup, project restore,
   *     dependency install and secrets loading all happen before this point
   *
   * The same report's narration disproves it: "Setting up your workspace…" at 0s, keys loaded at 18s,
   * "Planning the file list…" at 20s. Setup was over at ~20 seconds. The other ~87 were the planning
   * CALL running — because this hook fires from `recordLlmCall`, which runs when a call RETURNS, so
   * the number always contained the first call's own duration and then blamed setup for it.
   *
   * That is not a rounding error, it is a diagnostic pointing at the wrong subsystem: anyone acting on
   * it goes and optimises sandbox startup and finds nothing, while an 87-second model call goes
   * unexamined. (The "227 seconds" in the note above came from this same inflated measurement.) So the
   * call's own latency is subtracted, and the two numbers are reported separately — preparation is a
   * platform problem, model latency is a provider one, and they have nothing to do with each other.
   */
  /**
   * WHERE DID THE SILENT MINUTES GO? — the diagnostic that would have found the `listFiles` bug on the
   * day it was reported instead of a week later (Mitrify report a876b7bb, 2026-08-15).
   *
   * That report said `330s of preparation` and then listed the CATEGORIES it assumed were responsible
   * ("sandbox setup, project restore, dependency install and secrets loading") — none of them measured.
   * Meanwhile the report's own timestamps contained the answer in plain sight: 226 of those seconds
   * were ONE unbroken stretch with nothing recorded at all, sitting immediately after
   * "GitHub import via SERVER-SIDE zipball SUCCEEDED". That stretch was `listFiles` enumerating
   * `node_modules` over the network. A reader had to diff timestamps by hand to see it.
   *
   * 🔒 DERIVED FROM EVIDENCE ALREADY RECORDED, NOT FROM NEW TIMERS. Every entry is already stamped, so
   * the longest gap is a fact we own and simply never printed. That matters for more than tidiness:
   * hand-placed timers only measure the stretches somebody already suspected, and the whole problem
   * here was a stretch nobody suspected. This finds the next one too — including on code paths that do
   * not exist yet.
   *
   * Honest by construction: it names the last thing that HAPPENED before the silence, never a cause.
   * "The silence began after X" is a fact; "X caused it" would be a guess, and X is often innocent —
   * it is simply the last thing that spoke.
   *
   * Returns null when nothing is worth reporting (no gap, or one too short to matter). PURE.
   */
  /**
   * A TIMER TICK IS NOT ACTIVITY, AND COUNTING IT AS ACTIVITY HID A 160-SECOND STALL (build 8682b6b1).
   *
   * That report's preparation window was 171s, of which ONE measured step — the sandbox scan — took
   * 160.5s. The warning pointed the reader at a 60-second silence instead, because the heartbeat
   * writes `⏱ minute 1 — still working` once a minute and every one of those ticks LOOKED like
   * something happening. A 160-second stall was therefore reported as three 60-second ones, and the
   * biggest single cost in the build was invisible to the instrument built to find it.
   *
   * A heartbeat is the engine saying it is alive; it is by definition emitted while nothing else is
   *. Same rule as `isProgressNoise` in `activityTimeline.ts` — named so the two are recognisably one
   * idea rather than two coincidences.
   */
  private static isTimerChatter(e: { message?: string; code?: string }): boolean {
    return e?.code === 'HEARTBEAT' || String(e?.message ?? '').trimStart().startsWith('⏱');
  }

  static longestSilentGap(
    entries: ReadonlyArray<{ ts: number; message: string; code?: string }>,
    startedAt: number,
    untilTs: number,
    minSeconds = 20,
  ): { seconds: number; after: string; until: string } | null {
    const marks = [...(entries || [])]
      .filter((e) => e && typeof e.ts === 'number' && e.ts >= startedAt && e.ts <= untilTs)
      .filter((e) => !BuildDiagnostics.isTimerChatter(e))
      .sort((a, b) => a.ts - b.ts);
    let best: { seconds: number; after: string; until: string } | null = null;
    // The window from the build's start to its FIRST recorded entry counts too — a build that is silent
    // for four minutes before it says anything is exactly the case worth surfacing.
    let prevTs = startedAt;
    let prevMsg = 'the build started';
    for (const m of [...marks, { ts: untilTs, message: '' }]) {
      const seconds = Math.round((m.ts - prevTs) / 1000);
      // 🔑 `until` — the entry that ENDED the silence, which is usually the entry that EXPLAINS it.
      // Every self-timing step in this codebase records at COMPLETION (`PHASE_TIMING`, all four
      // `SETUP_TIMING` sites), so the line that breaks a silence is the line reporting the work that
      // filled it. `after` alone is structurally the least informative half: it names the last thing
      // that spoke BEFORE the stall, which is often innocent.
      if (seconds > (best?.seconds ?? 0)) best = { seconds, after: prevMsg, until: m.message };
      if (m.message) { prevTs = m.ts; prevMsg = m.message; }
    }
    if (!best || best.seconds < minSeconds) return null;
    const trim = (t: string) => t.split('\n')[0].slice(0, 120);
    return { seconds: best.seconds, after: trim(best.after), until: trim(best.until) };
  }

  /**
   * How much of the pre-first-call window was spent inside fast build lanes that were started and then
   * abandoned. Measured from the lanes' OWN recorded handoff events, so it is evidence rather than an
   * estimate; returns `null` when no lane was abandoned (then the ordinary setup sentence is correct).
   *
   * Static + pure so it is unit-testable without a build. See `recordTimeToFirstCall` for why it exists.
   */
  static abandonedLaneWindow(
    issues: Array<{ ts: number; code?: string }>,
    startedAt: number,
  ): { seconds: number; lanes: number } | null {
    // Only the HANDOFF events — the moment a lane gave up. A lane that SUCCEEDED never reaches this
    // code path (its build is already done), so there is nothing to exclude.
    const HANDOFF = new Set(['SIMPLE_BUILD_FALLBACK', 'ONESHOT_FALLBACK']);
    const marks = (issues ?? []).filter((i) => i && typeof i.ts === 'number' && HANDOFF.has(String(i.code)));
    if (marks.length === 0) return null;
    // The LAST handoff is where the window really ended: the lanes run in sequence, so the final one's
    // timestamp is how far into the build the fast path was still being attempted.
    const last = Math.max(...marks.map((m) => m.ts));
    const seconds = Math.round(Math.max(0, last - startedAt) / 1000);
    if (seconds <= 0) return null;
    return { seconds, lanes: marks.length };
  }

  /**
   * How the first call's own time is told — split when a fallback chain walked past engines first.
   *
   * ⏱️ AUTOPSY 303e8a6f: "The first call itself then took 18s; that is model time" described a 15 s crawl on
   * GLM, abandoned, then 3 s on KIMI. Every part is MEASURED: `fallbackMs` by the chain per failed attempt,
   * `answerMs` by the chain for the answering attempt. ⚠️ Never derived as "wait minus answer" (adversarial
   * review): that charged the caller's own pre-call work (compaction, working-set reads) to the engines. What
   * the two measured parts do not cover is named as what it is.
   */
  private static firstCallTime(lat: number, answerMs: number | undefined, fallbackMs: number | undefined): { split: boolean; text: string } {
    const s = (ms: number): number => Math.round(ms / 1000);
    const ok = (v: number | undefined): v is number => typeof v === 'number' && Number.isFinite(v) && v >= 0;
    if (ok(answerMs) && ok(fallbackMs) && fallbackMs >= 1000) {
      const rest = lat - fallbackMs - answerMs;
      return {
        split: true,
        text: `${s(lat)}s: ${s(fallbackMs)}s on engine(s) that did not answer and were left behind (see PROVIDER_FALLBACK / PROVIDER_TIME_WASTED), then ${s(answerMs)}s for the engine that answered`
          + (rest >= 1000 ? `, and ${s(rest)}s of the runner's own work before the provider call (transcript compaction, working-set reads)` : ''),
      };
    }
    return { split: false, text: `${s(lat)}s` };
  }

  /**
   * Q-2746 (autopsy 05eb30ba): a pre-build check (the scope classification, an admission call) is recorded after this
   * timer starts but RAN before it, so its latency is longer than the whole window. It is not the build's first call:
   * it gets a plain note, and the build's own first call — when it comes — replaces that note with the real split.
   */
  private firstCallTimed = false;
  /** Planner time spent before the first builder call — named in TIME_TO_FIRST_CALL, never called setup. */
  private plannerMsBeforeFirstCall = 0;
  private preBuildCallNote?: { issue: BuildIssue; latencyMs: number };
  private recordTimeToFirstCall(latencyMs?: number, answerMs?: number, fallbackMs?: number, completedAt = this.now()): void {
    if (this.firstCallTimed) return; // only the first call that ran inside this build's timer
    const elapsedMs = Math.max(0, completedAt - this.startedAt);
    // Only compatible timing windows can be subtracted: a longer measured call may have been
    // backfilled from before this timer. Neither a negative prep time nor a fabricated zero is valid.
    // BR1958: pre-build admission calls are backfilled after this timer starts. Clamping their
    // measured 2751ms into a 4ms window falsely reported a zero-second model call.
    const windowMismatch = typeof latencyMs === 'number' && Number.isFinite(latencyMs) && latencyMs > elapsedMs;
    const lat = typeof latencyMs === 'number' && Number.isFinite(latencyMs) && latencyMs >= 0 && !windowMismatch
      ? latencyMs : undefined;
    // ⚠️ PREPARATION IS SUBTRACTED FROM THE CALLER'S WAIT, NEVER FROM THE ANSWERER'S TIME. Using `answerMs`
    // here would turn GLM's abandoned 15 s into "26s of preparation" — blaming setup for a provider crawl,
    // the misattribution autopsies dukaan and a38c6fef already paid for once.
    const seconds = Math.round((lat === undefined ? elapsedMs : elapsedMs - lat) / 1000);
    const callTime = lat === undefined ? null : BuildDiagnostics.firstCallTime(lat, answerMs, fallbackMs);
    if (windowMismatch) {
      if (this.preBuildCallNote) return; // one note; the build's own first call replaces it
      const issue: BuildIssue = {
        phase: 'plan', severity: 'info', code: 'TIME_TO_FIRST_CALL', ts: completedAt, autoResolved: true,
        message: `A ${Math.round(latencyMs! / 100) / 10}s model call (a pre-build check such as the scope classification) started before this build's timer, so it is not counted as setup time. No call made by the build itself was recorded, so its preparation time was not measured.`,
      };
      pushBounded(this.issues, issue, MAX_ISSUES);
      this.preBuildCallNote = { issue, latencyMs: latencyMs! };
      return;
    }
    this.firstCallTimed = true;
    if (this.preBuildCallNote) {
      const at = this.issues.indexOf(this.preBuildCallNote.issue);
      if (at >= 0) this.issues.splice(at, 1);
    }
    const preBuildClause = this.preBuildCallNote
      ? ` (An earlier ${Math.round(this.preBuildCallNote.latencyMs / 100) / 10}s pre-build check started before this timer and is not counted.)`
      : '';
    const message = lat === undefined
      // NEVER INVENT THE SPLIT. Without a latency we cannot separate the two, so we say the number is
      // an upper bound rather than repeating the old confident, wrong attribution.
      ? `${seconds}s passed before the build's first model call was recorded — this includes the call's own duration, which was not measured, so treat it as an upper bound on setup.`
      // ATTRIBUTION MUST NAME THE REAL CRITICAL-PATH COSTS, not a plausible-sounding one that does not
      // block (build-setup investigation 2026-08-17). The blocking steps are sandbox create/connect,
      // project restore and secrets loading. Dependency install is DELIBERATELY not named: on a fresh
      // build `npm install` runs in the background boot, CONCURRENT with the build — it does not gate
      // this first call — and a resumed sandbox already carries node_modules. Naming it here sent an
      // autopsy to optimise install when the real cost was the cold sandbox and its round-trips.
      : `${seconds}s of preparation before the build's first model call began — ${this.plannerMsBeforeFirstCall >= 1000 ? `${Math.round(this.plannerMsBeforeFirstCall / 1000)}s of it was the planner's own model call (it plans a big app before the build starts); the rest is ` : ''}sandbox setup, project restore and secrets loading all happen in it, and the user waits through every second. (Dependency install is NOT part of this wait: it runs in the background boot, concurrent with the build.) ${callTime!.split ? `The first call then took ${callTime!.text} — provider time, not setup.` : `The first call itself then took ${callTime!.text}; that is model time, not setup.`}`;
    // …UNLESS A FAST LANE ALREADY BURNED THAT WINDOW, IN WHICH CASE NONE OF THE ABOVE IS TRUE
    // (autopsy a38c6fef, 2026-09-13). A lane's model call is not RECORDED until it returns, so a lane
    // that is abandoned at its deadline leaves this window looking like pure setup. In the real report
    // that produced a confident "243s of preparation … sandbox setup, project restore and secrets
    // loading" for a build whose own SETUP_TIMING lines, in the same report, measured setup at 1.5
    // SECONDS. The 243s was two fast lanes started and abandoned (90s + 150s).
    //
    // The irony worth keeping: the comment above this sentence was itself written to fix an EARLIER
    // misattribution that "sent an autopsy to optimise install". A confident wrong cause is worse than
    // an admitted unknown, because it is acted on. So when the timeline proves a lane consumed this
    // window, the sentence says that instead — it is measured from real recorded events, never guessed.
    //
    // ⚠️ ONLY WHEN THE PREPARATION CLAIM IS ITSELF LARGE — and the SECOND report of the day is what
    // proved this guard necessary (build 5abad374, "Can you generate images?"). There, elapsed was 120s
    // and the call's own latency 117s, so preparation was correctly reported as 3s — while a lane had
    // been abandoned at 93s. Those are THE SAME CALL: the lane stopped waiting at 93s and the call
    // returned at 120s. Attributing 93s to "abandoned lanes" there would have replaced an accurate
    // sentence with a misleading one, i.e. exactly the failure this fix exists to prevent, committed by
    // the fix itself. Below the 60s line the ordinary wording is accurate and stays.
    const abandoned = !windowMismatch && seconds >= 60 ? BuildDiagnostics.abandonedLaneWindow(this.issues, this.startedAt) : null;
    const attributed = abandoned
      ? `${seconds}s passed before the build's first model call was recorded, and MOST OF IT WAS NOT SETUP: `
        + `${abandoned.seconds}s went to ${abandoned.lanes} fast build lane(s) that were started and then abandoned at their `
        + `deadline. Their model calls are only recorded when they return, so the window looks like preparation and is not. `
        + `Setup itself is measured separately — read the SETUP_TIMING lines for the real number.`
        + (callTime === null ? '' : ` The first recorded call then took ${callTime.text}.`)
      : message;
    // WHERE THE TIME WENT — see longestSilentGap. Appended rather than replacing the sentence above,
    // because the total and the biggest single stretch answer two different questions, and the second
    // one is what an autopsy actually acts on. Only stated when a real gap exists.
    const gap = BuildDiagnostics.longestSilentGap(this.issues, this.startedAt, completedAt - (lat ?? 0));
    // ⚠️ THE WORDING HAD TO CHANGE IN THE SAME EDIT AS THE FILTER. Once timer ticks stop counting as
    // activity, "with NOTHING recorded" would be literally false — a heartbeat WAS recorded in that
    // stretch. Fixing a misleading pointer by making an untrue claim is the trade this repo forbids.
    const withGap = gap
      ? `${attributed} The longest single stretch with no work recorded (heartbeats aside) was `
        + `${gap.seconds}s, beginning right after: "${gap.after}"`
        + (gap.until
          // Self-timing steps record at COMPLETION, so this is usually the step that FILLED the
          // silence — the nearest thing to a cause the timeline can honestly offer. Still hedged: the
          // line that ended a stall is not proof it caused it.
          ? `, and ending at: "${gap.until}" — that second line is usually the step that filled it, and is where to look first.`
          : ' — that is where to look first (it names when the silence started, not what caused it).')
      : attributed;
    // 🧭 HOW MUCH OF THE WAIT WAS TIMED AT ALL (autopsy 303e8a6f). The sentence above names "sandbox setup, project
    // restore and secrets loading", and the timed setup lines covered 4.4 s of an 11.4 s wait. Said whenever a
    // second or a tenth of it sits in no timed step, with the largest such stretch named by what it followed.
    let covered = withGap;
    // Only where the window IS preparation: with no latency the wait includes the call itself, and when a fast lane
    // was abandoned in it the window is lane time — a coverage figure there would describe the wrong thing.
    if (lat !== undefined && !abandoned) {
      try {
        const callStart = completedAt - lat;
        const cov = this.setupSpans.length ? this.setupCoverage(this.startedAt, callStart) : null;
        const prepMs = Math.max(0, callStart - this.startedAt);
        if (cov && prepMs > 0 && (cov.untimedMs >= 1000 || cov.untimedMs >= prepMs * 0.1)) {
          const s = (ms: number) => `${Math.round(ms / 100) / 10}s`;
          covered = `${withGap} Timed setup steps account for ${s(cov.timedMs)} of the ${s(prepMs)}; ${s(cov.untimedMs)} is outside every timed step`
            + (cov.largest ? ` (largest: ${s(cov.largest.ms)} after "${cov.largest.after}").` : '.');
        }
      } catch { /* coverage is observation only */ }
    }
    this.record({
      phase: 'plan',
      // Loud past the point where a user starts wondering whether anything is happening. Judged on
      // PREPARATION alone now — a fast setup followed by a slow model call is a provider problem, and
      // flagging it here sent the reader hunting the wrong subsystem.
      severity: seconds >= 60 ? 'warning' : 'info',
      code: 'TIME_TO_FIRST_CALL',
      ts: completedAt,
      message: covered + preBuildClause,
      autoResolved: seconds < 60,
    });
  }

  private firstRenderRecorded = false;
  /**
   * TIME_TO_FIRST_RENDER — when the app first rendered in a real browser during the build. Written by
   * whichever real-browser proof comes first (the render ledger `markAppRendered`, or an in-build attempt,
   * raced or not) — never by the snapshot save that may follow it (autopsy 6bae5835).
   * The render-side sibling of TIME_TO_FIRST_CALL and of #3084's READY_BEFORE_END: "4 minutes" was a
   * feeling until this line; now it is a number. Recorded once, on the first proof only.
   */
  recordTimeToFirstRender(elapsedMs: number): void {
    if (this.firstRenderRecorded) return;
    this.firstRenderRecorded = true;
    const seconds = Math.max(0, Math.round(elapsedMs / 1000));
    this.record({
      phase: 'preview', severity: 'info', code: 'TIME_TO_FIRST_RENDER', autoResolved: true,
      message: `${seconds}s from build start to the first real-browser render of the app.`,
    });
  }

  recordLlmCall(rec: Omit<LlmCallRecord, 'ts' | 'promptPreview' | 'responsePreview'> & {
    /** Actual completion time, retained when pre-build calls are buffered and replayed later. */
    ts?: number;
    promptPreview?: string;
    responsePreview?: string;
    /**
     * Why a cancelled call was stopped, when it was OUR decision (AgentRunner, `stoppedCallOwner`) — named in
     * the stop's detail line (autopsy 9c612cdb). Absent for the user's Stop, whose record is unchanged.
     */
    stopCause?: AbortCause;
    /**
     * A planner call made BEFORE the build's first builder call (roadmap, blueprint, project planner). It is not the
     * build's first model call, so it does not end the preparation window; its time is named inside it instead
     * (failedbr #1200, #1188, #1179: "0s of preparation" printed after a 15 s planner call).
     */
    planner?: boolean;
  }): void {
    // The answering engine's own time is only ever PART of the caller's wait — never more than it.
    const answerMs = typeof rec.answerMs === 'number' && Number.isFinite(rec.answerMs) && rec.answerMs >= 0
      ? (typeof rec.latencyMs === 'number' && Number.isFinite(rec.latencyMs) ? Math.min(rec.answerMs, Math.max(0, rec.latencyMs)) : rec.answerMs)
      : undefined;
    const fallbackMs = typeof rec.fallbackMs === 'number' && Number.isFinite(rec.fallbackMs) && rec.fallbackMs >= 0
      ? (typeof rec.latencyMs === 'number' && Number.isFinite(rec.latencyMs) ? Math.min(rec.fallbackMs, Math.max(0, rec.latencyMs)) : rec.fallbackMs)
      : undefined;
    const receivedAt = this.now();
    const completedAt = typeof rec.ts === 'number' && Number.isFinite(rec.ts) && rec.ts > 0 && rec.ts <= receivedAt
      ? rec.ts : receivedAt;
    if (rec.planner === true) {
      if (!this.firstCallTimed && typeof rec.latencyMs === 'number' && Number.isFinite(rec.latencyMs) && rec.latencyMs > 0) this.plannerMsBeforeFirstCall += rec.latencyMs;
    } else {
      this.recordTimeToFirstCall(rec.latencyMs, answerMs, fallbackMs, completedAt);
    }
    this.channelTotals.llmCalls += 1;
    // The answering engine's own time, per engine (planner and failed calls are not answers of an engine turn).
    if (rec.ok && rec.planner !== true && rec.provider) {
      const fam = engineKey(rec.provider);
      const ms = answerMs ?? (typeof rec.latencyMs === 'number' && Number.isFinite(rec.latencyMs) && rec.latencyMs >= 0 ? rec.latencyMs : undefined);
      if (fam && ms !== undefined) { const t = this.engineAnswerTimes.get(fam) ?? { n: 0, ms: 0 }; t.n += 1; t.ms += ms; this.engineAnswerTimes.set(fam, t); }
    }
    // 🔴 BOTH ENDS, NEVER A PREFIX (2026-09-21). This read `if (this.llmCalls.length < MAX_LLM_CALLS)`,
    // so a build past the cap recorded NO further model calls — and `DiagnosticsStore` then kept the
    // "last 40" of a list whose last entries were calls 261–300 of a 312-call build. The end the
    // store thought it was preserving had never been written down. See pushBounded.
    pushBounded(this.llmCalls, {
      ts: completedAt,
      provider: rec.provider,
      model: rec.model,
      // Each half capped on its own: one cap over the whole string always fell inside a long system
      // prompt, so the question asked on this turn never reached the report (promptPreviewShape.ts).
      promptPreview: rec.promptPreview != null ? capPromptPreview(rec.promptPreview, LLM_PREVIEW_CAP / 2, LLM_PREVIEW_CAP / 2) : undefined,
      responsePreview: rec.responsePreview != null ? capHead(rec.responsePreview, LLM_PREVIEW_CAP) : undefined,
      promptChars: rec.promptChars,
      responseChars: rec.responseChars,
      finishReason: rec.finishReason,
      toolCalls: rec.toolCalls,
      inputTokens: rec.inputTokens,
      outputTokens: rec.outputTokens,
      latencyMs: rec.latencyMs,
      ...(answerMs !== undefined ? { answerMs } : {}),
      ...(fallbackMs !== undefined ? { fallbackMs } : {}),
      ...(typeof rec.openMs === 'number' && Number.isFinite(rec.openMs) && rec.openMs >= 0 ? { openMs: rec.openMs } : {}),
      ...(typeof rec.firstOutputMs === 'number' && Number.isFinite(rec.firstOutputMs) && rec.firstOutputMs >= 0 ? { firstOutputMs: rec.firstOutputMs } : {}),
      ok: rec.ok,
      error: rec.error ? rec.error.slice(0, 500) : undefined,
    }, MAX_LLM_CALLS);
    // AN ENORMOUS PROMPT IS THE REPORT'S OWN BURIED HEADLINE — say so out loud (autopsy debc468c).
    //
    // That report carried `promptChars: 76,543,256` beside `inputTokens: 24,853`. Both numbers were
    // TRUE and they measure different things: promptChars is the system prompt plus the last message
    // BEFORE the transcript compactor trims it, inputTokens is what the provider actually received
    // after. Printed side by side with no explanation, the pair reads as broken telemetry — which is
    // exactly the conclusion I reached on first pass, and it stopped the investigation dead.
    //
    // The number was not noise. It was the loudest signal in the file: a single tool returned ~76 MB,
    // which the compactor then had to throw away. Nothing charged the user for it, so no cost line
    // showed it, and the sole trace was a field that looked like a glitch. Now it is a finding.
    if (typeof rec.promptChars === 'number' && rec.promptChars > HUGE_PROMPT_CHARS) {
      this.record({
        ts: completedAt,
        phase: 'provider',
        severity: 'warning',
        code: 'HUGE_PROMPT_DISCARDED',
        message:
          `A single step built a ${Math.round(rec.promptChars / (1024 * 1024))} MB prompt before compaction, ` +
          `of which the model received ${rec.inputTokens ?? 0} input tokens. Almost all of it was a tool ` +
          `result — most often one file read that is far larger than any file a build should be reading ` +
          `(a lockfile, a bundle, a minified asset). The compactor discarded it, so it cost memory and ` +
          `time without ever reaching the model.`,
        autoResolved: false,
        detail: `promptChars=${rec.promptChars} inputTokens=${rec.inputTokens ?? 0} model=${rec.model ?? 'unknown'}`,
      });
    }
    // A truncated response (max_tokens) or a failed call is a real struggle → flag on the timeline.
    const truncated = rec.finishReason === 'max_tokens' || rec.finishReason === 'length';
    // 🔴 A CALL WE STOPPED IS NOT A CALL THAT FAILED — and reading it as one told a real user their
    // working app was broken (report 70115adf, 2026-09-13).
    //
    // What happened: the fast lane handed off at 90s, the full builder finished the app, the
    // production build succeeded and a preview snapshot was saved. But the abandoned lane's plan call
    // outlived its lane by 18 seconds and then recorded an unresolved ERROR. `shippingIssueCount`
    // counts exactly those, so the release gate reported "1 build-breaking blocker", the verdict was
    // flipped to NOT ok, and the summary said the app "is NOT ready to use yet". Every artefact the
    // lane recorded for ITSELF was already marked resolved — this one arrived from a different path,
    // after the handoff, with nothing tying it back.
    //
    // ⚠️ IT IS NOT ENOUGH TO LOWER THE SEVERITY. `resolveRecoveredOnSuccess` forgives on success, and
    // success is precisely what this issue prevented: the error made the gate RED, the RED gate made
    // `ok` false, and `ok` false meant the error was never forgiven. A circle that can only be broken
    // where the fact is known — here, at the moment of recording.
    //
    // Recorded as INFO and resolved, never dropped: the build genuinely ran out of time and the
    // timeline must still show where. It simply stops being an accusation against a provider and a
    // blocker against the app.
    const budgetEnded = !rec.ok && isBudgetEndedError(rec.error);
    // 🔴 …AND A CALL THE USER STOPPED DID NOT FAIL EITHER (autopsy 31254f9a, 2026-10-01). `stopSignal.ts`
    // (autopsy 2720e553) made a stop one error with one meaning — "not a provider failure, not a timeout,
    // not our budget" — and taught the provider chain, the bench and the time-wasted count to read it. This
    // recorder was the sibling it never reached: a user who pressed Stop 23 s into a calculator build got
    // an unresolved ERROR, "Model call failed (unknown)", on a report whose own outcome line says no failure
    // is implied. Same shape as the budget case above, so the same treatment: recorded, resolved, info.
    const stopped = !rec.ok && !budgetEnded && isBuildStoppedError(new Error(rec.error ?? ''));
    // 🔴 A HANDOFF IS NOT A FAILED CALL (autopsy d382b398, 2026-10-01). The fast lane stops in front of a
    // reasoning rung on purpose and hands its files to the full builder — `FAST_LANE_FELL_TO_REASONING_RUNG`
    // already records that. Each per-file call it stopped arrived here as an unresolved ERROR
    // ("Model call failed (unknown)", with all 51 pool keys listed) and became a SUCCESSFUL build's root
    // cause. Recorded as INFO and resolved, never dropped.
    const handedOff = !rec.ok && !budgetEnded && isReasoningRungHandoff(rec.error);
    // 🔴 …AND A SCOPE ASK THAT LOST A RACE DID NOT FAIL (failedbr #2470). After its head start the Surplus scope ask
    // is raced against the fallback classifier (RouterOne/admission.ts); the one that answers second is cancelled.
    const answeredElsewhere = !rec.ok && /stage=hedge reason=answered_elsewhere/.test(String(rec.error ?? ''));
    if (answeredElsewhere) {
      this.record({
        ts: completedAt,
        phase: 'provider',
        severity: 'info',
        code: 'LLM_CALL_ANSWERED_ELSEWHERE',
        message: 'A scope question was answered by the next classifier first, so this slower call was cancelled — a planned race, not a failure.',
        autoResolved: true,
        detail: `${rec.provider && rec.provider !== 'unknown' ? `provider=${rec.provider}` : 'no provider had answered yet'} · it had been running ${Math.round(Math.max(0, rec.latencyMs ?? 0) / 1000)}s`,
      });
    } else if (stopped) {
      this.record({
        ts: completedAt,
        phase: 'provider',
        severity: 'info',
        code: 'LLM_CALL_STOPPED',
        message: 'A model call was cancelled because the build was stopped — it did not fail, and no provider was at fault.',
        autoResolved: true,
        detail: `${rec.provider && rec.provider !== 'unknown' ? `provider=${rec.provider}` : 'no provider had answered yet'} · it had been running ${Math.round(Math.max(0, rec.latencyMs ?? 0) / 1000)}s`
          // Who stopped it, when it was us (a deploy drain, a reclaimed lock, the reaper). The user's Stop carries
          // no cause here, so its detail is exactly what it always was.
          + (rec.stopCause && stoppedCallCauseWords(rec.stopCause) ? ` · stopped by us: ${stoppedCallCauseWords(rec.stopCause)}` : ''),
      });
    } else if (handedOff) {
      this.record({
        ts: completedAt,
        phase: 'provider',
        severity: 'info',
        code: 'LLM_CALL_HANDED_OFF',
        // Neutral since db07e0af: the suggest-only review stops the same way, and hands nothing to the full builder.
        message: 'A budgeted call (the fast lane\'s, or a suggest-only review\'s) stopped in front of a slower reasoning engine instead of spending its budget inside one — a planned stop, not a failure.',
        autoResolved: true,
        detail: String(rec.error ?? '').slice(0, 300),
      });
    } else if (budgetEnded) {
      this.record({
        ts: completedAt,
        phase: 'provider',
        severity: 'info',
        code: 'LLM_CALL_BUDGET_ENDED',
        // 🔴 "THIS BUILD'S TIME BUDGET" WAS THE WRONG CLOCK, AND IT COST AN AUTOPSY (bb688add,
        // 2026-09-20). That line appeared 100 SECONDS into a build whose budget was 3,480 seconds, so
        // every reader — the admin, and this session — starts by looking for why a 58-minute build ran
        // out of time in a minute and a half. It never did. The clock that ended was the fast lane's
        // own shared-contract slice (47,800ms, derived to the millisecond from the preamble share).
        // `BUDGET_REACHED_MESSAGE` is one constant thrown for EVERY deadline in the stack, and this
        // record cannot tell which one produced it — so it must not name one. "One of our own clocks"
        // is the whole of what is known here, and it still carries the fact that matters: the provider
        // did nothing wrong. (The same autopsy's prevention half is `contractCallCanFinish`, which
        // stops the commonest such call being started at all.)
        message: `A model call was stopped by one of our own clocks — a budget or step deadline ran out while it was still running, so it did not fail (${rec.model ?? 'model'}).`,
        autoResolved: true,
        // ⚠️ The comment above holds for a bare `BUDGET_REACHED_MESSAGE`. A call an ABORT cancelled now arrives
        // with its cause (autopsy 9c612cdb: "which engine ran the review, and for how long?" had no answer), so
        // for that call the detail names the clock, the engine that was serving it and how long it had run.
        detail: rec.stopCause && stoppedCallCauseWords(rec.stopCause)
          ? `${rec.provider ? `provider=${rec.provider} · ` : ''}stopped by ${stoppedCallCauseWords(rec.stopCause)} · it had been running ${Math.round(Math.max(0, rec.latencyMs ?? 0) / 1000)}s`
          : rec.provider ? `provider=${rec.provider}` : undefined,
      });
    } else if (!rec.ok || truncated) {
      // A TURN that timed out with nothing received is not "<model> failed" — no single provider
      // answered at all, and the `model` on the record is the PLANNED id the runner was constructed
      // with (App #5 lesson below: the nominal label is not the delivering provider). Report 4efab9d7
      // printed "Model call failed (claude-sonnet-4-6)" for a weak build on which no Claude call was
      // ever made; the chain had spent the whole turn timing out on one vendor's key pool. Say what
      // is actually known, and keep the planned id where it belongs — in the detail.
      const turnTimedOutUnanswered = !rec.ok && /timed out after/.test(rec.error ?? '') && !(rec.inputTokens || 0) && !rec.provider;
      this.record({
        ts: completedAt,
        phase: 'provider',
        severity: rec.ok ? 'warning' : 'error',
        code: rec.ok ? 'LLM_TRUNCATED' : 'LLM_CALL_FAILED',
        message: rec.ok
          // Distinguish a truncated turn with no recorded usable output from a partial answer
          // (autopsy ee20478d, 2026-09-15). `responseChars`, `toolCalls` and the finish reason describe
          // what was recorded; `outputTokens` is not the authorised allowance. Neither missing usage
          // nor a reported output count proves the entire grant was consumed or identifies the cause.
          ? (!rec.responseChars && !rec.toolCalls
              ? `A model turn was marked truncated with no recorded text or tool call (outputTokens=${rec.outputTokens ?? 0}, defaulting to 0 when unreported; ${rec.model ?? 'model'}, finish=${rec.finishReason}). `
                + 'This record does not establish the authorised allowance, whether it was fully consumed, or why no usable answer appeared; inspect the call and its budget provenance (see floorBudget.ts).'
              : `Model response hit the token limit (${rec.model ?? 'model'}, finish=${rec.finishReason}) — output may be truncated.`)
          : turnTimedOutUnanswered
            ? `A model turn timed out with no provider answering (${rec.error})`.slice(0, 400)
            : `Model call failed (${rec.model ?? 'model'}): ${rec.error ?? 'unknown error'}`.slice(0, 400),
        autoResolved: false,
        // A FAILED row with no provider is one the whole chain threw on (AgentRunner never passes one): its
        // `model` is the chain's PLANNED first rung, not a provider that ran. Said for every such failure, not
        // only a timeout, so "Model call failed (glm-4.7-flashx)" cannot be read as "GLM alone failed" (Q-970).
        detail: rec.provider ? `provider=${rec.provider}` : !rec.ok ? `planned model=${rec.model ?? 'unknown'} — the label, not a provider that ran` : undefined,
      });
    }
  }

  /**
   * WEAK-TIER NO-CLAUDE honesty check — the TRUTH of "did Claude actually DELIVER a build turn," read
   * from the PROVIDER DELIVERY / per-provider token ledger (the real runner the multi-provider chain
   * used: 'CLAUDE' / 'CLAUDE_HAIKU'), NOT from an llmCall's nominal `model` label.
   *
   * ROOT CAUSE this corrects (deep-test App #5, 2026-07-13): a 100%-GLM build recorded every llmCall with
   * the REQUESTED model id ('claude-sonnet-4-6') even though GLM answered every turn (providerDelivery
   * {GLM:14}, ZERO Claude tokens). The AgentRunner stamps the llmCall with its nominal `this.model`, while
   * the ACTUAL provider is tracked separately via onProviderUsed. The earlier model-label check
   * (`claudeModelUsed`, now removed) therefore FALSE-flagged that clean build as a no-Claude VIOLATION and
   * wrongly set billing.noClaude=false — defaming a build that never touched Claude. Provider delivery is
   * populated from the chain's real onProviderUsed, so a cheap-provider turn is never mislabelled Claude;
   * the token ledger is the corroborating cost signal (a real Claude turn burns Claude tokens).
   *
   * HAIKU AMENDMENT (admin-mandated 2026-07-13): the weak module may use Claude **HAIKU** as its
   * authorized last resort ("haiku ke alawa kuch aur nahi — sonnet ya opus never never"), so a
   * 'CLAUDE_HAIKU' / haiku-id delivery is NOT a violation anymore — only a Sonnet/Opus-class delivery
   * ('CLAUDE', or a non-haiku Claude model id) is. The generic 'anthropic' label is deliberately NOT
   * matched: fastLaneProviderLabel maps BOTH CLAUDE and CLAUDE_HAIKU to 'anthropic', so it cannot
   * distinguish the authorized Haiku from a real Sonnet leak — and a false NO_CLAUDE_VIOLATION defames
   * a clean build (the exact App #5 lesson). Chain-delivered Sonnet is always named 'CLAUDE' here.
   *
   * Returns the violating Claude provider name (or null when no unauthorized Claude ran). Pure; never
   * throws. (A raw non-Haiku Claude call that bypasses provider tracking cannot occur on a weak build:
   * ClaudeClient.runTurn's no-Claude-zone guard refuses it before it runs — see noClaudeZone.ts.)
   */
  /**
   * The model that answered this build's most recent successful call — the engine a later call on the same chain
   * will most likely meet (autopsy db07e0af: the post-build review timed out with no word of which engine it had
   * waited on). Null when no call has succeeded. Never throws.
   */
  lastServedModel(): string | null {
    for (let i = this.llmCalls.length - 1; i >= 0; i--) {
      const c = this.llmCalls[i];
      if (c && c.ok !== false && typeof c.model === 'string' && c.model && c.model !== 'unknown') return c.model;
    }
    return null;
  }

  claudeProviderDelivered(): string | null {
    const isViolatingClaude = (name: string): boolean =>
      name === 'CLAUDE' || (isClaudeModel(name) && !/haiku/i.test(name));
    for (const name of this.providerDelivery.keys()) if (isViolatingClaude(name)) return name;
    if (this.providerTokens) for (const name of Object.keys(this.providerTokens)) if (isViolatingClaude(name)) return name;
    // A weak build that leaked Sonnet must be catchable BEFORE it settles, not only after.
    if (this.liveTokens) for (const name of Object.keys(this.liveTokens)) if (isViolatingClaude(name)) return name;
    return null;
  }

  /**
   * AI Diagnosis Bundle #1 — record a FULL error (message + stack), un-truncated. The timeline keeps
   * its short BUILD_ERROR line; this channel preserves the complete text so the real root cause (the
   * throwing frame) is never lost to a 800-char slice.
   */
  recordFullError(err: { message: string; stack?: string; phase?: IssuePhase }): void {
    this.channelTotals.errors += 1;
    // Both ends (pushBounded): the FIRST errors are usually the cause and the rest the cascade, but
    // the LAST ones are what the build died on. Keeping only the first 200 answered one of those
    // questions and silently refused the other.
    pushBounded(this.errors, {
      ts: this.now(),
      phase: err.phase ?? 'build',
      message: capTail(err.message, ERROR_MESSAGE_CAP),
      stack: err.stack ? capTail(err.stack, STACK_CAP) : undefined,
    }, MAX_ERRORS);
    this.notify();
  }

  /**
   * Capture an OFFENDING generated file's content on a compile failure (#1). De-dupes by path
   * (latest wins) and caps content + count so the report stays bounded. This is what lets a
   * reader SEE the exact mismatch (e.g. a hook vs its consumer) instead of inferring it.
   */
  recordFile(file: { path: string; content: string; note?: string }): void {
    if (!file.path) return;
    const existing = this.generatedFiles.findIndex((f) => f.path === file.path);
    const rec: GeneratedFileRecord = { ts: this.now(), path: file.path, content: capHead(file.content, GEN_FILE_CAP), note: file.note };
    if (existing >= 0) { this.generatedFiles[existing] = rec; this.notify(); return; }
    if (this.generatedFiles.length >= MAX_GEN_FILES) return;
    this.generatedFiles.push(rec);
    this.notify();
  }

  /**
   * Record a PREVIEW failure (in-browser srcdoc, or live runtime). Captured AFTER the build so a
   * "successful" build that doesn't actually render is still a real, downloadable signal. Also adds
   * a timeline error line. Capped + deduped against the immediately-previous identical message.
   */
  recordPreviewError(rec: { source: 'in-browser' | 'live'; message: string }): void {
    const message = capTail(rec.message, PREVIEW_ERROR_CAP);
    const last = this.previewErrors[this.previewErrors.length - 1];
    if (last && last.source === rec.source && last.message === message) return; // ignore immediate repeats
    if (this.previewErrors.length < MAX_PREVIEW_ERRORS) {
      this.previewErrors.push({ ts: this.now(), source: rec.source, message });
    }
    this.record({ phase: 'preview', severity: 'error', code: 'PREVIEW_ERROR', message: `${rec.source} preview failed: ${message}`.slice(0, 400), autoResolved: false });
  }

  /** Store the post-build reviewer's FULL findings (capped) so the report lists every small problem
   *  it flagged — not just the 400-char timeline snippet. */
  recordReview(text: string): void {
    if (!text) return;
    this.reviewText = capHead(text, 12_000);
    this.notify();
  }

  /**
   * Derive issues from a live AgentEvent. Safe to call on EVERY event — it only
   * captures the ones that signal a struggle (a failed tool, a not-ready verdict,
   * a hard error) plus a couple of useful info markers (preview, delegation).
   */
  ingestEvent(e: AgentEvent): void {
    switch (e.type) {
      case 'tool_call': {
        // Record EVERY tool call (the full activity timeline) and remember it as in-flight, so a
        // hang can be named ("stuck on X") instead of leaving an 11-minute blank in the report.
        const tc = e as unknown as { tool?: unknown; callId?: unknown; ts?: number; agent?: unknown; input?: unknown };
        const tool = String(tc.tool ?? 'tool');
        const callId = typeof tc.callId === 'string' ? tc.callId : undefined;
        if (callId) this.pending.set(callId, { tool, ts: tc.ts ?? this.now() });
        this.lastActivity = tool;
        // WHAT IT WAS AIMED AT, not just which tool. Two thirds to three quarters of a weak build's
        // turns are read_file and grep (measured, 2026-08-25) — and until now the report recorded
        // `▶ read_file` with no target, so the one question that would say whether those turns are
        // WASTE (is it reading the same file over and over?) could not be asked of any build we have
        // ever run. See toolCallTarget for why no secret can reach this line.
        this.record({ phase: 'tool', severity: 'info', code: 'TOOL_CALL', message: `▶ ${tool}`, autoResolved: true, detail: toolCallDetail(tc.agent, tc.input) });
        break;
      }
      case 'tool_result': {
        const started = e.callId ? this.pending.get(e.callId) : undefined;
        if (e.callId) this.pending.delete(e.callId);
        const durS = started ? Math.round(((e.ts ?? this.now()) - started.ts) / 1000) : undefined;
        if (!e.ok) {
          // A failed tool call. Whether it was fatal is decided at finish() from the
          // final build outcome (the agent usually retries and recovers).
          this.record({
            phase: 'tool', severity: 'warning', code: 'TOOL_ERROR',
            message: `Tool call failed: ${e.summary}`.slice(0, 500),
            autoResolved: false, detail: `agent=${e.agent} callId=${e.callId}${durS != null ? ` ${durS}s` : ''}`,
          });
        } else {
          // Successful tool call — part of the activity timeline (with how long it took).
          this.record({ phase: 'tool', severity: 'info', code: 'TOOL_DONE', message: `✓ ${started?.tool ?? 'tool'}${durS != null ? ` (${durS}s)` : ''}`, autoResolved: true });
        }
        break;
      }
      case 'error':
        // 🔴 A PAUSE THE ADMIN CHOSE IS NOT A BUILD ERROR (autopsy 81a0eda5 + 14ea28b8, 2026-10-21). While AI
        // service is paused (aiMaintenance.ts) the next model call throws the maintenance sentence; it reached
        // here as `BUILD_ERROR` — an unresolved error in the BUILD phase, so the release gate counted it as "1
        // build-breaking blocker" of an app that had rendered, and the user was told their app was "still
        // broken" (naming the maintenance sentence). The sentence is a fact about the SERVICE, the same class
        // as a cost ceiling or a deploy drain, and it gets the same treatment: a named outcome, never a blocker.
        if (isMaintenanceMessage(e.message)) {
          this.record({
            phase: 'build', severity: 'error', code: 'OUTCOME_AI_PAUSED', autoResolved: false,
            message: 'Build outcome: PAUSED — AI service was paused by NavBharatAI while this build was running. Not a defect in the app; the work so far is kept and a follow-up resumes it.',
            detail: 'Recorded from the build\'s error event; the model call that hit the pause is in LLM_CALL_FAILED.',
          });
          this.recordFullError({ message: e.message, phase: 'build' });
          break;
        }
        // 🔴 …AND NEITHER IS A PROVIDER OUTAGE (failedbr #2424, b3ca7df0, 2026-11-17). "All NavBharatAI Pro providers
        // failed (… KIMI suspended … GLM overloaded)" reached here as a BUILD-phase error, so the release gate listed it
        // as "1 build-breaking blocker" of a quiz game that had rendered and passed 12 real presses — and the user's
        // summary named the outage as "the main thing still broken". The same sentence the outcome net already reads
        // (`terminalOutcomeCode`) files it in the PROVIDER phase: still an unresolved error the admin sees, never a
        // finding about the app (the provider-phase rule above). The app is judged by its own evidence.
        const engineEnding = terminalOutcomeCode({ messages: [e.message] });
        const providerFact = engineEnding === 'OUTCOME_ENGINE_UNAVAILABLE' || engineEnding === 'OUTCOME_ENGINE_TIMEOUT';
        this.record({
          phase: providerFact ? 'provider' : 'build', severity: 'error', code: 'BUILD_ERROR',
          message: e.message.slice(0, 800), autoResolved: false,
        });
        // #1 full errors — keep the COMPLETE message (the 800-char timeline slice can drop the real
        // root cause that sits further down a long stack/log).
        this.recordFullError({ message: e.message, phase: 'build' });
        break;
      case 'done':
        this.ok = e.ok;
        this.summary = e.summary;
        if (typeof e.summary === 'string' && e.summary.trim()) {
          this.repliesWritten.push({ ts: this.now(), text: e.summary.slice(0, 2000) });
          if (this.repliesWritten.length > 40) this.repliesWritten.shift();
        }
        if (e.readiness) {
          for (const b of e.readiness.blockers ?? []) {
            this.record({ phase: 'readiness', severity: 'error', code: 'READINESS_BLOCKER', message: b, autoResolved: false });
          }
          for (const w of e.readiness.warnings ?? []) {
            // ONE LINE PER WARNING PER BUILD (Q-068, autopsy de3bb2bb): every runner that runs the readiness gate
            // emits its own `done` — the architect, then each heal runner — so "No tests at all" was recorded
            // twice, 48 s apart, about one unchanged fact. A warning already recorded this build is not news.
            if (this.readinessWarningsSeen.has(w)) continue;
            this.readinessWarningsSeen.add(w);
            this.record({ phase: 'readiness', severity: 'warning', code: 'READINESS_WARNING', message: w, autoResolved: true });
          }
        }
        this.notify();
        break;
      case 'preview':
        // "PUBLISHED" CLAIMED MORE THAN WE KNEW (admin report 2026-08-24, a Next.js racing game).
        //
        // The timeline: `npm run dev` returned, the port was listening, we recorded "Preview published
        // at <url>" — and THIRTY-ONE SECONDS LATER recorded PREVIEW_NOT_RENDERED, "the server returned
        // 404 / Cannot GET". The url was handed over as a finished thing and then found not to work.
        //
        // The readiness test is not wrong: a listening port IS the right signal to publish on, and for
        // an API-only app a 404 on `/` is a perfectly healthy dev server (see PreviewVerify). What was
        // wrong is the WORD. Next.js dev binds its port immediately and compiles a route on the first
        // request, so "the port is up" and "your app answers" are seconds to a minute apart — and only
        // the second one is what "published" sounds like to the person reading it.
        //
        // So the line now says what was actually established. The render check that follows either
        // upgrades it or contradicts it, and either way the reader was never told more than we knew.
        this.record({
          phase: 'preview', severity: 'info', code: 'PREVIEW_PUBLISHED',
          message: `Preview address is live at ${e.url} — the server is listening. Whether the app itself renders is checked next.`,
          autoResolved: true,
        });
        break;
      case 'narration': {
        const t = (e.text || '').trim();
        if (!t) break;
        this.lastActivity = t.slice(0, 80);
        /**
         * 🔴 A LINE THAT UPDATES EVERY 15 SECONDS MUST NOT BECOME 120 ROWS (autopsy 2b0a3ed5).
         *
         * The "still working" clock is emitted repeatedly with a stable id so the SURFACE replaces one
         * line — but every narration also lands on this timeline, and a 30-minute build would file its
         * own reassurance a hundred times over, burying the report the line exists to sit beside.
         *
         * Recorded ONCE, which is the same discipline `slowKeptAnyway` already uses for a verdict that
         * stays true: the admin needs to know the user was being told something, not to read the clock
         * tick. `lastActivity` above is still refreshed on every tick, so the still-running detector —
         * which is the one reader that genuinely wants the newest heartbeat — is unaffected.
         */
        //
        // 🔴 …RECOGNISED BY ITS ID, AND FILED AS THE HEARTBEAT IT IS (autopsy 303e8a6f). This read the first
        // character ('⏳'), which the build-budget steer and the hand-back notice also start with — so after one
        // tick, "Half the build time is used" and "Not finished yet" never reached the report. And the kept tick
        // was an AGENT_STEP, which the silence detector counts as activity: a 56 s stall read as 44 s, "right
        // after: ⏳ Still working". Filed as HEARTBEAT, every timer-chatter reader already sets it aside.
        if (e.id === WORKING_LINE_ID) {
          if (this.transientStatusRecorded) break;
          this.transientStatusRecorded = true;
          this.record({ phase: 'build', severity: 'info', code: 'HEARTBEAT', message: t.slice(0, 200), autoResolved: true });
          break;
        }
        // A problem the agent is talking about (sandbox unavailable, port/preview not responding,
        // errors remaining, retries) is flagged warning/error; everything else is recorded as a
        // normal AGENT_STEP so the report shows WHAT the agent was doing minute-to-minute, not only
        // its struggles.
        // LONG ANALYTICAL PROSE IS NEVER A PROBLEM (report honesty, 2026-07-07 ×3): a successful
        // survey/summary containing phrases like "No error boundaries" was keyword-matched into a
        // severity=error AGENT_NOTE and even became the report's rootCause. Only a SHORT status-like
        // line (no markdown headings/tables, bounded length) can be classified as a problem — a
        // multi-paragraph analysis is a deliverable, not a struggle.
        // THE PROJECT RECAP IS A DELIVERABLE, NEVER A PROBLEM (the "Top failure patterns" autopsy,
        // 2026-09-17). "🔍 I analyzed your project — no files were changed" is the platform's own
        // honest sentence about a turn with nothing to change; "no files" is a problem word (it catches
        // "no files were produced"), so a short recap was filed as a WARNING and, on an empty build,
        // became the report's root cause. Exempted by exact headline, so a model's prose cannot claim it.
        const statusLike = t.length <= 300 && !/(^|\n)#{1,4}\s|\n\s*\|/.test(t) && !isProjectSummaryNarration(t);
        // BENIGN COMPOUNDS ARE NOT PROBLEMS (ShopKhata autopsy 2026-07-17): "Now let me create the App
        // component with routing and error boundary:" was recorded severity=error because \berror\b
        // matched inside "error boundary". Building error-UX (boundaries, handling, messages, toasts)
        // is normal work — strip those compounds BEFORE the problem-keyword test so only a genuine
        // failure phrase can classify a narration as a problem.
        const tForMatch = stripBenignCompounds(t);
        const problemWord = PROBLEM_WORD_RE.test(tForMatch);
        // A genuine FAILURE VERB (not the bare noun "error") is what makes a note a real problem — and an
        // ERROR-severity one. "error"/"errors" as a NOUN the agent is working on is not itself a failure.
        // A QUOTED SYMPTOM IS NAMED, NOT REPORTED (failedbr #1334, 2026-11-20): "I'll start by looking at … where this
        // "Failed to fetch" error comes from." was filed as an ERROR twice — the only failure verb was inside the user's own
        // quoted error message. Quoted spans are left out of the failure test; an unquoted "failed" is still a failure.
        const failureVerb = /\b(failed|cannot|could not|unavailable|timed out)\b/i.test(withoutQuotedSpans(tForMatch));
        // REMEDIATION INTENT is progress, not a failure (PaisaTrack "fix all error" autopsy 2026-07-21:
        // "Now I'll fix both errors: … Fix the TypeScript type error" was recorded severity=error on a
        // SUCCESSFUL build, inflating the count to "1 error" under an "All Errors Fixed!" summary). When a
        // note is the agent fixing/removing/resolving something and carries NO real failure verb, it is a
        // build STEP, not a problem.
        const remediationIntent = /\b(fix(?:ing|ed|es)?|remov(?:e|es|ing|ed)|resolv(?:e|es|ing|ed)|correct(?:s|ing|ed)?|clean(?:s|ing|ed)?\s+up|delet(?:e|es|ing|ed))\b/i.test(tForMatch)
          // ...and its sibling, INVESTIGATION intent (autopsy 61279465): "I see that 'glass' is a valid MaterialKind.
          // Let me check the specific error in the TrainModel:" was the report's one WARNING — the model starting to
          // look at an error the platform had ALREADY filed as an open typecheck row. Only then: an error the model
          // names that nothing filed (narrationEchoesPrompt's "identify the network error") stays a finding.
          || (this.openTypeErrors > 0 && /\b(let me|let's|i'?ll|now i'?ll|i will)\s+(check|look at|inspect|investigate|read|examine|see)\b/i.test(tForMatch));
        // ECHOING THE USER'S OWN REPORTED SYMPTOM IS NOT THE ENGINE STRUGGLING (build e4ebcb5f).
        // Gated on `!failureVerb` exactly as `remediationIntent` is, so a genuine failure ("The dev
        // server FAILED to start — port 5173 error.") stays an error even when the prompt says "error".
        const echoesPrompt = narrationEchoesPromptSymptom(tForMatch, this.meta.prompt);
        // ℹ️ IS OUR OWN INFORMATION MARK (autopsy dfd81a3a): "ℹ️ Handling this message normally (project
        // plan stays paused at … — 1 failed)" was filed as an ERROR because the progress line inside it
        // counts a failed module. A line the platform opened with ℹ️ is a notice, whatever it quotes.
        // 🧾 is our own money notice (autopsy 0311186f): "🧾 I could not confirm your app running here, so you
        // have been charged only…" landed in the problems list as an ERROR, though it states a bill, not a fault.
        const platformNotice = /^\s*(?:ℹ️|🧾)/.test(t);
        // A line whose fact the route already FILED as its own row is not a second finding (see the `filed` flag).
        const alreadyFiled = (e as { filed?: boolean }).filed === true;
        if (statusLike && problemWord && !platformNotice && !alreadyFiled
          && !(remediationIntent && !failureVerb)
          && !(echoesPrompt && !failureVerb)) {
          this.record({ phase: 'build', severity: failureVerb && !narrationIsProbeMiss(tForMatch) ? 'error' : 'warning', code: 'AGENT_NOTE', message: t.slice(0, 400), autoResolved: true });
        } else {
          this.record({ phase: 'build', severity: 'info', code: 'AGENT_STEP', message: t.slice(0, 400), autoResolved: true });
        }
        break;
      }
      default: {
        // Other notable milestones (delegation, plan, todo updates) go on the timeline as info.
        const t = e.type as string;
        const milestone = ['agent_spawned', 'agent_done', 'plan', 'plan_step_start', 'plan_updated', 'todo_updated', 'checkpoint', 'repo'].includes(t);
        if (milestone) {
          const a = e as unknown as { agent?: unknown };
          this.lastActivity = t;
          this.record({ phase: 'build', severity: 'info', code: 'EVENT', message: `• ${t}${a.agent ? ` (${String(a.agent)})` : ''}`, autoResolved: true });
        } else {
          this.notify();
        }
        break;
      }
    }
  }

  /**
   * Finalize the report. Back-fills the autoResolved flag for ambiguous issues
   * (a failed tool, a "no build" nudge) based on whether the build ultimately
   * succeeded — if the build is ok, those were recovered; if not, they remained.
   */
  finish(ok: boolean, summary?: string): void {
    this.endedAt = this.now();
    // Every finished build, once, adds its engines to the day (engineDayStats.ts). Fire-and-forget: never blocks.
    if (!this.engineDayRecorded) {
      this.engineDayRecorded = true;
      try { void recordEngineDay(this.engineDayTally(), this.endedAt); } catch { /* an observation must never block */ }
    }
    this.ok = ok;
    if (summary !== undefined) this.summary = summary;
    // If the build ended NOT-ok with tool calls still in-flight, those are EXACTLY what it hung on
    // — name them so a timeout report points at the real culprit instead of a blank gap.
    if (!ok) {
      // 🔴 A TOOL THE USER'S STOP CUT OFF DID NOT HANG (autopsy 53ee45b9, 2026-10-18). The platform's own
      // update_preview was 17 s in flight when the user pressed Stop at 21 s; it was filed as an unresolved
      // ERROR on a build that had nothing wrong with it. On a user-stopped build the in-flight tool is
      // recorded as info, resolved, and says what really ended it. Every other not-ok end is unchanged.
      // `AGENTV3_STUCK_TOOL_STOP_INFO=off` restores the old record.
      const stopInfoOn = (process.env['AGENTV3_STUCK_TOOL_STOP_INFO'] ?? '').trim().toLowerCase() !== 'off';
      const cutByUser = stopInfoOn && stoppedByUser(this.issues);
      // 🔴 A TOOL THE TIME LIMIT CUT OFF DID NOT HANG EITHER (failedbr #2622, Q-3788). A `bash` call was 5 s old when
      // the 25-minute cap fired; it was filed "Stuck on 'bash' — in-flight 5s, never completed", severity error, and
      // the release gate counted it as a SECOND build-breaking blocker beside BUILD_TIMEOUT. One event, two blockers,
      // and the second accused a command that had done nothing wrong. A tool younger than CAP_CUT_MAX_SECS when the
      // cap fired was interrupted by the cap. An older one may be WHY the clock ran out, and stays the named culprit.
      const cutByCap = stopInfoOn && this.issues.some((i) => i?.code === 'BUILD_TIMEOUT');
      for (const { tool, ts } of this.pending.values()) {
        const secs = Math.round((this.endedAt - ts) / 1000);
        if (!cutByUser && cutByCap && secs < CAP_CUT_MAX_SECS) {
          this.record({ phase: 'tool', severity: 'info', code: 'STUCK_TOOL', message: `'${tool}' had been running ${secs}s when the build's time ran out — cut off by the time limit, not stuck.`, autoResolved: true });
        } else if (cutByUser) {
          this.record({ phase: 'tool', severity: 'info', code: 'STUCK_TOOL', message: `'${tool}' was still running (${secs}s) when the user stopped the build — cut off by the Stop, not stuck.`, autoResolved: true });
        } else {
          this.record({ phase: 'tool', severity: 'error', code: 'STUCK_TOOL', message: `Stuck on '${tool}' — in-flight ${secs}s, never completed.`, autoResolved: false });
        }
      }
    }
    this.pending.clear();
    // When the build ULTIMATELY SUCCEEDED, any intermediate failure it recovered from is resolved by
    // definition (see resolveRecoveredOnSuccess). This is also applied at serialization time (toReport),
    // so a finalize path that bypasses finish() still yields an honest report.
    this.resolveRecoveredOnSuccess();
    this.notify();
  }

  /**
   * Mark every RECOVERABLE-ON-SUCCESS issue (a failed tool call, a "no build" nudge, an empty-build
   * retry, a sandbox command that exited non-zero) as resolved WHEN the build ultimately succeeded —
   * because a successful build recovered from them by definition. Idempotent and gated on ok, so it is
   * safe to run more than once and at serialization time.
   *
   * ROOT CAUSE this centralization closes (PaisaTrack "fix all error" autopsy 2026-07-21): the build
   * SUCCEEDED (app live, `ok:true`) yet the downloaded report showed "3 unresolved" TOOL_ERRORs (a
   * truncated large tool-call — "Unterminated string in JSON" — and two benign `npm run build | grep -i
   * error` exit-1 no-match probes) AND named one of them as the build's `rootCause`. The one-shot
   * back-fill in finish() had not taken effect for that serialized report (a finalize path bypassed it).
   * Making the truth a property of SERIALIZATION, not a single mutation, guarantees a successful build
   * never reports a recovered transient as an unresolved failure or as its root cause.
   */
  private resolveRecoveredOnSuccess(): void {
    if (this.ok !== true) return;
    const recovered = recoveredCommands(this.commands);
    for (const issue of this.issues) {
      if (!isRecoverableOnSuccess(issue.code)) continue;
      // A FAILED COMMAND NEEDS EVIDENCE, NOT AN ALIBI (autopsy d6deaaf0, Mitrify, 2026-08-09).
      // "The build succeeded, so everything transient was recovered" is true of a retried tool call.
      // It is NOT true of a command whose failure had a lasting consequence: `npm run db:push` exited
      // 127, the tables were never created, the next two diagnostics say exactly that — and this
      // back-fill still stamped it `autoResolved: true`, where it became the build's ONE reported
      // "self-heal". A tally that counts a permanent failure as a heal is a green number wearing a
      // lie, and it feeds the admin's first-pass-quality headline. A failed command is now forgiven
      // unless the run itself still carries an unresolved problem ABOUT that command — see
      // failureHasSurvivingConsequence for why both this case and PaisaTrack's must keep working.
      if (issue.code === 'SANDBOX_CMD_FAILED'
        && !recovered.has(commandKey(issue.message))
        && failureHasSurvivingConsequence(issue.message, this.issues)) continue;
      issue.autoResolved = true;
    }
  }

  /**
   * Update the framework label after the run learns what the app REALLY is.
   *
   * ROOT CAUSE (autopsy d6deaaf0, Mitrify, 2026-08-09): `meta.framework` was captured ONCE, when the
   * diagnostics object was constructed at build start, from the request's default (`vite-react`).
   * The import detected `node-express` twelve seconds later and the manifest recorded it correctly —
   * so ONE build carried TWO different answers to the same question, and the report's answer was the
   * wrong one. This is the exact sibling of the stale `model` label `honestModelLabel` was written to
   * fix on 2026-07-27: same object, same moment of capture, same "the truth arrives later" shape. A
   * blank value is ignored, so a caller can never erase a known framework with an unknown one.
   */
  setFramework(framework: string | undefined | null): void {
    const f = (framework ?? '').trim();
    if (f) this.meta.framework = f;
  }

  /**
   * Record that one build turn was DELIVERED by a given provider (the name the multi-provider runner
   * reports via its onProviderUsed callback, e.g. 'GLM' | 'KIMI' | 'CLAUDE' | 'CLAUDE_HAIKU'). Counts
   * per provider so the report shows the delivery split. Best-effort — a blank name is ignored.
   */
  recordProviderTurn(name: string, fellBackFrom?: readonly string[]): void {
    if (!name) return;
    this.providerDelivery.set(name, (this.providerDelivery.get(name) ?? 0) + 1);
    // Who carried the turn when an engine before it failed — the "why did the fallback happen, and to whom" half.
    const to = engineKey(name);
    for (const from of fellBackFrom ?? []) {
      const f = engineKey(from);
      if (!f || !to || f === to) continue;
      const m = this.engineCarriedBy.get(f) ?? new Map<string, number>();
      m.set(to, (m.get(to) ?? 0) + 1); this.engineCarriedBy.set(f, m);
    }
    this.notify();
  }

  /** This build's part of the per-day engine stats (engineDayStats.ts), by engine family. PURE read. */
  engineDayTally(): Record<string, EngineBuildTally> {
    const out: Record<string, EngineBuildTally> = {};
    const row = (fam: string): EngineBuildTally => (out[fam] ??= { answered: 0, failed: 0, timedAnswers: 0, answerMsTotal: 0, reasons: {}, carriedBy: {} });
    for (const [name, n] of this.providerDelivery) { const f = engineKey(name); if (f) row(f).answered += n; }
    for (const [name, n] of this.providerFailures) { const f = engineKey(name); if (f) row(f).failed += n; }
    for (const [f, t] of this.engineAnswerTimes) { const r = row(f); r.timedAnswers += t.n; r.answerMsTotal += t.ms; }
    for (const [f, m] of this.engineFailureCodes) for (const [code, n] of m) row(f).reasons[code] = (row(f).reasons[code] ?? 0) + n;
    for (const [f, m] of this.engineCarriedBy) for (const [to, n] of m) row(f).carriedBy[to] = (row(f).carriedBy[to] ?? 0) + n;
    return out;
  }

  /**
   * Record that a provider FAILED a turn (threw and the chain fell through to the next) — the
   * per-provider failure COUNT the admin asked for ("kaun se providers fail hue, kitni baar").
   * Complements the PROVIDER_FALLBACK timeline entries (those carry the messages; this is the tally).
   */
  /**
   * Tally a provider failure — AND keep the distinct REASONS, which is the part that was missing.
   *
   * ROOT CAUSE (BENCHMARK 0 report, 2026-08-12): the report said `providerFailures: {GLM: 21, KIMI: 3}`
   * and carried FOUR timeline entries, because `record()` collapses consecutive identical messages and
   * every one of them reads "Provider GLM failed — falling back to the next provider". Twenty of the
   * twenty-four error messages were discarded, so the single largest struggle signal in the whole build
   * — twenty-one failures of the default provider — could not be diagnosed at all. A count with no
   * reason cannot be acted on; it can only be worried about.
   *
   * Reasons are bucketed (rate-limit / timeout / auth / …) so 21 failures collapse into "18 rate-limit,
   * 2 timeout, 1 bad-request" instead of 21 near-identical strings, and the set is hard-capped.
   */
  /** Providers already flagged for a dead ladder rung — one warning each, never 55. */
  private readonly deadRungFlagged = new Set<string>();
  /** Providers already flagged for a starved output budget — one warning each. */
  private readonly starvedBudgetFlagged = new Set<string>();

  recordProviderFailure(name: string, reason?: unknown): void {
    if (!name) return;
    this.providerFailures.set(name, (this.providerFailures.get(name) ?? 0) + 1);
    if (reason !== undefined) {
      const bucket = classifyProviderFailure(reason);
      // Per-day engine stats: the engine's OWN refusal code when the message carries one, else the bucket.
      try {
        const fam = engineKey(name);
        if (fam) {
          const code = engineCodeInMessage(reason instanceof Error ? reason.message : String(reason ?? '')) ?? bucket;
          const m = this.engineFailureCodes.get(fam) ?? new Map<string, number>();
          m.set(code, (m.get(code) ?? 0) + 1); this.engineFailureCodes.set(fam, m);
        }
      } catch { /* bookkeeping only */ }
      const byBucket = this.providerFailureReasons.get(name) ?? new Map<string, number>();
      byBucket.set(bucket, (byBucket.get(bucket) ?? 0) + 1);
      this.providerFailureReasons.set(name, byBucket);

      // A DEAD LADDER RUNG ANNOUNCES ITSELF (admin autopsy 2026-09-01).
      //
      // `model-unavailable` cannot come right on a retry — the id is wrong, retired, or off this key's
      // plan — so the SECOND one proves the rung is systematically unreachable rather than unlucky.
      // Raised here, at the moment the evidence exists, because the alternative (deriving it at settle
      // time) needs a call site in the route and would go missing on any path that settles early — and
      // this finding matters most precisely on the builds that end badly.
      //
      // Once per provider: 55 identical warnings is what buried this in the first place. It is a
      // WARNING and `autoResolved: false`, because the fallback rescuing the call is exactly what made
      // 56 of one build's 59 "self-heals" a single misconfiguration wearing a green checkmark.
      if (bucket === 'model-unavailable'
        && (byBucket.get(bucket) ?? 0) === 2
        && !this.deadRungFlagged.has(name)) {
        this.deadRungFlagged.add(name);
        const detail = (reason instanceof Error ? reason.message : String(reason ?? '')).split('\n')[0].slice(0, 120);
        this.record({
          phase: 'provider',
          severity: 'warning',
          code: 'MODEL_LADDER_DEAD_RUNG',
          message: `A model in the ${name} fallback ladder is UNREACHABLE on this account and fails every time it is tried — "${detail}". `
            + 'This is a configuration defect, not a provider outage: every call burns a wasted request on it before falling through '
            + 'to the next rung, on every build, until the model id is corrected against the provider\'s live model list.',
          autoResolved: false,
        });
      }

      // A RECORDED OUTPUT-BUDGET FAILURE NEEDS AN EXPLANATION (autopsy ee20478d, 2026-09-15).
      //
      // Raised on the FIRST occurrence, once per provider: one recorded failure is enough to surface
      // this signal. It does not prove every later call would fail, that every rung answered, or that
      // the full authorised allowance was consumed. MultiProviderTurnRunner's retirement policy is
      // unchanged; the report describes the evidence without presenting that policy as a prediction.
      //
      // It exists because the failure it names is INVISIBLE to every other signal: the provider
      // returned HTTP 200, so before this bucket existed nothing appeared in this ledger at all, and
      // every honesty check the platform owns reads this ledger.
      if (bucket === 'output-budget' && !this.starvedBudgetFlagged.has(name)) {
        this.starvedBudgetFlagged.add(name);
        const detail = (reason instanceof Error ? reason.message : String(reason ?? '')).split('\n')[0].slice(0, 200);
        this.record({
          phase: 'provider',
          severity: 'warning',
          code: 'OUTPUT_BUDGET_STARVED',
          // Preserve the allowance's provenance (autopsies f5351721 and d98dae01): a clock/rate-clamp
          // bypass, the caller's unchanged ask, a lane deadline, and the runner's own effective cap
          // are different facts. None establishes measured consumption. A reasoning-only turn can
          // reach this finding without a length stop, and the bucket alone proves neither an outage
          // nor a problem with the prompt. A lane-bound allowance still uses the configured floor
          // rate; its selected clock is not the runner's own cap. Streamed calls also have their own
          // cap, so the generic explanation must not present FLOOR_TIMEOUT_CAP_MS as universal.
          message: isUnclampedStarvation(reason)
            ? `The ${name} rung returned no text or tool call and was classified as output-budget — "${detail}". `
              + 'The clock/rate clamp was bypassed; another ceiling may still make the granted allowance smaller than the caller\'s ask. A truncated or reasoning-only turn can reach this finding without measured usage. '
              + 'This call did not produce a usable answer; it does not establish that another budget, call or engine would also fail.'
            // 🔴 AND A FOURTH (autopsy 57875eb3, 2026-09-17): the ask was never reduced at all. A
            // fast-lane repair asked for 8,000 tokens, the clock could carry ~9,800, and glm-5.3
            // returned reasoning without an answer — thirteen times. The "own cap" sentence below blamed
            // FLOOR_TIMEOUT_CAP_MS for a ceiling that was the caller's own `maxTokens`.
            : isAskBoundStarvation(reason)
            ? `The ${name} rung returned no text or tool call and was classified as output-budget — "${detail}". `
              + 'Its allowance was the CALLER\'S OWN ASK: the ask fitted the clock and nothing in floorBudget.ts reduced it. Inspect that caller\'s per-call ask, rather than attributing the allowance to this engine\'s own cap or rate constant. '
              + 'The allowance is not measured consumption; reasoning-only output is sufficient for this classification even without a length stop. '
              + 'This finding alone does not predict whether another call or engine would succeed.'
            : isLaneBoundStarvation(reason)
            ? `The ${name} rung returned no text or tool call and was classified as output-budget — "${detail}". `
              + 'The classification records a truncated or reasoning-only turn with no usable answer; it does not by itself establish an outage or a problem with the user\'s prompt. '
              + 'The allowance here came from the REMAINING BUDGET OF THE LANE that made the call, not from this engine\'s own cap. Inspect that lane\'s remaining clock and the configured floor rate in floorBudget.ts. '
              + 'The granted allowance is not measured consumption, and this finding does not predict whether another call or engine would succeed.'
            : `The ${name} rung returned no text or tool call and was classified as output-budget — "${detail}". `
              + 'The classification records a truncated or reasoning-only turn with no usable answer; it does not by itself establish an outage or a problem with the user\'s prompt. '
              + 'For a cap-bound allowance, inspect the effective call clock, overhead and AGENTV3_FLOOR_MS_PER_TOKEN (see floorBudget.ts). FLOOR_TIMEOUT_CAP_MS applies to non-streamed calls; streamed calls use their own hard cap. The allowance is not measured consumption or a prediction about other calls.',
          autoResolved: false,
        });
      }
    }
    this.notify();
  }

  /** "GLM: 18 rate-limit, 2 timeout, 1 bad-request" — one line per provider that failed. Pure read. */
  providerFailureBreakdown(): Record<string, string> {
    const out: Record<string, string> = {};
    for (const [name, byBucket] of this.providerFailureReasons) {
      out[name] = [...byBucket.entries()]
        .sort((a, b) => b[1] - a[1])
        .map(([bucket, n]) => `${n} ${bucket}`)
        .join(', ');
    }
    return out;
  }

  /** Billing & tier facts, written once at settle time from the REAL charge (admin 2026-07-11). */
  /**
   * Record the ETA the build opened with, so the ENDING can be measured against it.
   *
   * One call site, beside the `ETA_BASIS` record that already computes the estimate — the numbers are
   * stored STRUCTURED rather than parsed back out of that line's prose, because reading our own
   * sentences to recover facts we had in hand is the mistake `buildFailureCategory.ts` documents at
   * length. Never throws; a malformed estimate is simply not stored, and the report then says nothing
   * about accuracy rather than something wrong.
   */
  /** Forget the opening ETA: the turn turned out not to be the job it described (moduleTurnEta.ts). */
  withdrawEtaPromise(): void {
    this.etaPromise = undefined;
  }

  setEtaPromise(p: EtaPromise): void {
    const estimateMs = Number(p?.estimateMs);
    if (!Number.isFinite(estimateMs) || estimateMs <= 0) return;
    this.etaPromise = {
      estimateMs,
      lowMs: Number.isFinite(Number(p?.lowMs)) ? Number(p.lowMs) : estimateMs,
      highMs: Number.isFinite(Number(p?.highMs)) ? Number(p.highMs) : estimateMs,
      evidenced: p?.evidenced === true,
      ...(typeof p?.shown === 'string' && p.shown ? { shown: p.shown } : {}),
      ...(typeof p?.key === 'string' && p.key ? { key: p.key } : {}),
      ...(p?.source === 'workspace' || p?.source === 'platform' || p?.source === 'heuristic' ? { source: p.source } : {}),
    };
  }

  /**
   * Record time the build spent waiting for the user's answer (autopsy 1219c639). A ten-minute key popup was
   * scored as build time: "the build took 11.5 min — 1.7× the midpoint and OVER the band", about a build
   * whose own work took 1.5 minutes. The estimate predicts the build's work, never how long a person takes
   * to find a key, so `etaAccuracy` takes this off the clock. Never throws.
   */
  addUserWait(ms: number, startedAt?: number): void {
    const n = Number(ms);
    if (Number.isFinite(n) && n > 0) {
      this.userWaitMs += n;
      // Kept as a span too, so a setup window that contains the wait does not report it as setup (adversarial
      // review of 303e8a6f: a plan approval of several minutes would have read "Prompt context gathered in 3m").
      if (Number.isFinite(startedAt)) this.userWaitSpans.push({ a: startedAt as number, b: (startedAt as number) + n });
    }
  }

  setBilling(b: BuildBillingRecord): void {
    this.billing = b;
    this.notify();
  }

  /** Per-provider real token spend (the Billing-Phase-3 ledger, reconciled to the billed total). */
  /**
   * Record fast-lane usage for OBSERVATION. Deliberately a separate setter from setProviderTokens:
   * anything written here must never be able to reach the billing path by accident.
   */
  setShadowFastLaneTokens(u: Record<string, { inputTokens: number; outputTokens: number }>): void {
    if (u && Object.keys(u).length > 0) this.shadowFastLaneTokens = u;
  }

  /** Record the ordered engine chain this build was given. Best-effort; a blank value records nothing. */
  /**
   * Record what the analyser concluded about this request. Called once, at build start, with a value
   * the route has already computed — no work is done here and nothing in the build reads it back.
   */
  setRequestAnalysis(
    a: { taskType?: string; complexityScore?: number; startTier?: string; unreadable?: boolean } | null | undefined,
    routing?: { verdict?: string; source?: string } | null,
  ): void {
    const taskType = typeof a?.taskType === 'string' ? a.taskType.trim() : '';
    const startTier = typeof a?.startTier === 'string' ? a.startTier.trim() : '';
    const score = a?.complexityScore;
    // All three or none: a half-recorded analysis would read as a real measurement with a missing
    // half, which is the shape `USAGE_NOT_REPORTED` exists to keep out of this report.
    if (!taskType || !startTier || typeof score !== 'number' || !Number.isFinite(score)) return;
    // The band's KEY is kept (telemetry is grouped by it) and its MEANING is recorded beside it, so
    // the report never again asserts that a build started on a provider no ladder contains — see
    // `startBandLabel`. Derived here rather than at each reader, so one answer exists.
    // 🔴 SAY WHEN THE SCORER COULD NOT READ THE REQUEST (autopsy d98dae01, 2026-09-17). A Telugu or
    // Devanagari prompt matches none of the analyser's ASCII signals, so a `taskType` of 'chat' on
    // such a build is a FALLTHROUGH, not a classification — and a report that prints it without this
    // flag presents a default as a measurement, exactly as `startTier: "gemini"` once did.
    // Recorded only when TRUE, so every existing report and every English build is byte-identical.
    const couldNotRead = a?.unreadable === true;
    // Q-3466: the band and the routing verdict come from ONE function, the same one the COMPLEXITY_ROUTING line reads.
    const band = scoreBandVersusRouting(startTier, routing);
    this.requestAnalysis = {
      // 🔴 Q-2748 (autopsy 05eb30ba): the report no longer carries the band's KEY. Keys are historical model names
      // ("sonnet" = the standard band), and printed beside a label they still read as "this Weak build started on
      // Sonnet" — the class autopsy 2b0a3ed5 fixed only halfway by adding the label. The key stays in cost telemetry
      // and the lanes; the report carries only what it means. modelPerformance maps legacy reports back.
      taskType, complexityScore: score, complexityBand: band.scoreBand,
      ...(couldNotRead ? { signalsCouldNotRead: true } : {}),
      ...(band.routedAs ? { routedAs: band.routedAs, routedBy: band.routedBy } : {}),
      ...(band.overridden ? { bandOverriddenByRouting: band.note } : {}),
    };
  }

  setProviderChain(chain: string, names?: string[], firstRung?: string): void {
    const text = typeof chain === 'string' ? chain.trim() : '';
    if (!text) return;
    this.providerChain = text.slice(0, 600);
    this.providerChainNames = Array.isArray(names) ? names.filter((n) => typeof n === 'string' && n.trim()) : undefined;
    // The engine we really intend to call first — see `firstRungLabel`. Optional, so a caller that
    // does not pass it keeps the old `meta.model` answer exactly.
    const first = typeof firstRung === 'string' ? firstRung.trim() : '';
    if (first) this.plannedFirstRung = first.slice(0, 120);
    this.notify();
  }

  setProviderTokens(u: Record<string, { inputTokens: number; outputTokens: number }>): void {
    if (u && Object.keys(u).length > 0) {
      this.providerTokens = u;
      // The reconciled figure supersedes the live snapshot, so drop it rather than leave two answers
      // to one question on the same report.
      this.liveTokens = undefined;
      this.liveCacheReadInputTokens = undefined;
      this.notify();
    }
  }

  /**
   * Snapshot the in-flight provider ledger so a report taken MID-BUILD carries real numbers instead of
   * zeros that read like a measurement. Call it as often as you like — it replaces, never accumulates.
   *
   * 🔒 Deliberately a different setter from setProviderTokens, and deliberately cleared by it: nothing
   * written here may reach the billing path, because an in-flight ledger has not yet had the aux calls
   * reconciled into it and is therefore an UNDER-count of what the build really spent.
   */
  setLiveUsage(u: Record<string, { inputTokens: number; outputTokens: number }>, cacheReadInputTokens?: number): void {
    if (this.providerTokens) return; // settled already — the real figure wins
    if (!u || Object.keys(u).length === 0) return;
    this.liveTokens = u;
    const cache = Number(cacheReadInputTokens);
    this.liveCacheReadInputTokens = Number.isFinite(cache) && cache > 0 ? cache : undefined;
    this.notify();
  }

  /**
   * Record the build's sandbox wall-clock. Pass the seconds the actuator actually held the VM; a null
   * or unmeasurable value records NOTHING, so the report says "not measured" instead of showing a zero
   * that reads like a fact.
   */
  setSandboxSeconds(seconds: number | null | undefined): void {
    const cost = sandboxCost(seconds);
    if (cost) this.sandboxCostRecord = cost;
  }

  /** Fix 66 (measure-first) — the total prefix-cache HIT input tokens the cheap-floor providers
   *  (GLM/Kimi) served this build. Purely observational: reveals the real cache-hit rate against
   *  providerTokens' input total, so we can see whether the big cheap-floor input is cache-served. */
  setCacheReadInputTokens(n: number): void {
    if (Number.isFinite(n) && n > 0) { this.cacheReadInputTokens = n; this.notify(); }
  }

  /** Fix 37a — stamp how many earlier builds in this workspace ended not-ok (from durable history). */
  setPriorFailedBuilds(n: number): void {
    if (Number.isFinite(n) && n >= 0) this.priorFailedBuilds = Math.floor(n);
  }

  /**
   * One timed setup step, recorded as SETUP_TIMING and kept as a SPAN so the first-call line can say how much of
   * the wait was timed at all (autopsy 303e8a6f: 62% of an 11.4 s wait was in no line). Every SETUP_TIMING goes
   * through here or `closeSetupWindow` — a census forbids a hand-written one in the route.
   */
  /**
   * A setup step that is usually instant, recorded only when it was not (failedbr #1319/#1263/#1277: 2–6 s before the first
   * call sat "outside every timed step"). Below `minMs` it is not a step worth a report line, so none is written.
   */
  recordSetupTimingIfSlow(t: { message: (ms: number) => string; detail?: string; startMs: number }, minMs = 250): void {
    const ms = this.now() - t.startMs;
    if (!(ms >= minMs)) return;
    this.recordSetupTiming({ startMs: t.startMs, message: t.message(ms), ...(t.detail ? { detail: t.detail } : {}) });
  }

  recordSetupTiming(t: { message: string; detail?: string; startMs: number; endMs?: number }): void {
    const endMs = Number.isFinite(t.endMs) ? (t.endMs as number) : this.now();
    const startMs = Number.isFinite(t.startMs) ? Math.min(t.startMs, endMs) : endMs;
    this.setupSpans.push({ startMs, endMs, message: t.message });
    this.record({ phase: 'build', severity: 'info', code: 'SETUP_TIMING', message: t.message, ...(t.detail ? { detail: t.detail } : {}), autoResolved: true });
  }

  /**
   * Close a setup WINDOW: from where the last timed span ended (or the build start) to now, so consecutive windows
   * tile the wait with no gap by construction. `steps` name what happened inside; the rest is said as `other`.
   */
  closeSetupWindow(title: string, steps: ReadonlyArray<{ name: string; ms: number }> = []): void {
    const endMs = this.now();
    const startMs = this.setupSpans.length ? Math.max(...this.setupSpans.map((s) => s.endMs)) : this.startedAt;
    const wallMs = Math.max(0, endMs - startMs);
    // ⚠️ MODEL CALLS AND THE USER'S OWN THINKING ARE NOT SETUP (adversarial review of 303e8a6f). A window is
    // contiguous by construction, so a planner or blueprint call, a project decomposition, or a plan approval inside
    // it would otherwise be reported as preparation — the class autopsy a38c6fef removed from TIME_TO_FIRST_CALL.
    // Measured from the recorded calls and waits, never guessed; the window's own number is the rest.
    const overlap = (spans: Array<{ a: number; b: number }>) => {
      const clipped = spans.map((x) => ({ a: Math.max(startMs, x.a), b: Math.min(endMs, x.b) })).filter((x) => x.b > x.a).sort((x, y) => x.a - y.a);
      let total = 0;
      let cursor = startMs;
      for (const x of clipped) { if (x.b > cursor) { total += x.b - Math.max(cursor, x.a); cursor = x.b; } }
      return total;
    };
    const modelMs = overlap(this.llmCalls.filter((c) => Number.isFinite(c.latencyMs)).map((c) => ({ a: c.ts - (c.latencyMs as number), b: c.ts })));
    const userMs = overlap(this.userWaitSpans);
    const setupMs = Math.max(0, wallMs - modelMs - userMs);
    const fmt = (ms: number) => (ms >= 1000 ? `${Math.round(ms / 100) / 10}s` : `${Math.round(ms)}ms`);
    const besides = [modelMs >= 1000 ? `${fmt(modelMs)} of model calls` : '', userMs >= 1000 ? `${fmt(userMs)} waiting for you` : ''].filter(Boolean);
    const message = `${title} in ${fmt(setupMs)}${besides.length ? ` (plus ${besides.join(' and ')} — not setup)` : ''}`;
    const notSetup = [...(modelMs > 0 ? [{ name: 'model calls (not setup)', ms: modelMs }] : []), ...(userMs > 0 ? [{ name: 'waiting for you (not setup)', ms: userMs }] : [])];
    this.recordSetupTiming({ message, detail: prepWindowDetail([...steps, ...notSetup], wallMs), startMs, endMs });
  }

  /**
   * How much of [from, until] no timed setup span covers, and the largest such stretch — named by the span (or the
   * build start) it followed. PURE over the recorded spans.
   */
  setupCoverage(fromMs: number, untilMs: number): { timedMs: number; untimedMs: number; largest: { ms: number; after: string } | null } {
    const spans = this.setupSpans
      .map((s) => ({ a: Math.max(fromMs, s.startMs), b: Math.min(untilMs, s.endMs), message: s.message }))
      .filter((s) => s.b > s.a)
      .sort((x, y) => x.a - y.a);
    let timedMs = 0;
    let cursor = fromMs;
    let after = 'the start of the build';
    let largest: { ms: number; after: string } | null = null;
    for (const s of spans) {
      if (s.a > cursor) {
        const gap = s.a - cursor;
        if (!largest || gap > largest.ms) largest = { ms: gap, after };
      }
      if (s.b > cursor) { timedMs += s.b - Math.max(cursor, s.a); cursor = s.b; after = s.message; }
    }
    if (untilMs > cursor) {
      const gap = untilMs - cursor;
      if (!largest || gap > largest.ms) largest = { ms: gap, after };
    }
    const total = Math.max(0, untilMs - fromMs);
    return { timedMs, untimedMs: Math.max(0, total - timedMs), largest };
  }

  /** Stamp the provider-time waste ledger as numbers (see the report field). Best-effort; a bad value is ignored. */
  setProviderWaste(ledger: { msByKind: Record<string, number>; callsByKind: Record<string, number>; msByFamily: Record<string, number> }, buildMs: number): void {
    if (!ledger || !Number.isFinite(buildMs) || buildMs <= 0) return;
    this.providerWaste = { msByKind: { ...ledger.msByKind }, callsByKind: { ...ledger.callsByKind }, msByFamily: { ...ledger.msByFamily }, buildMs: Math.round(buildMs) };
  }

  /**
   * Keep the build's plan-only-turn tally — THE OBJECT, not a copy of today's numbers (Q-1030).
   *
   * Every lane that can run a writer turn counts into this one object through `noteTodoOnlyTurn`, and the
   * heal lanes keep counting long after generation ends; reading it at serialization time is therefore the
   * only reading that describes the build the user was given. A copy here would re-create the very bug this
   * closes — see todoOnlyTurnsLine.
   */
  /** Attach the live Pro Chain V2 tally (read at serialization, so heals that run late are counted). */
  setProChainV2(source: { snapshot(): NonNullable<BuildDiagnosticsReport['proChainV2']> }): void {
    if (source && typeof source.snapshot === 'function') this.proChainV2Source = source;
  }

  setTodoOnlyTally(tally: { turns: number; latencyMs: number; firstInRun?: number }): void {
    if (tally && typeof tally === 'object') this.todoOnlyTally = tally;
  }

  /** Stamp the whole-session view (see sessionSummary). Best-effort; a bad value is ignored. */
  setSession(session: BuildDiagnosticsReport['session']): void {
    if (session && Number.isFinite(session.turns)) this.session = session;
  }

  /** Fix 37c — record a data-loss/recovery event WITH its observed cause ("data kyu udha"). */
  recordDataLoss(cause: string, detail: string): void {
    this.dataLossEvents.push({ ts: this.now(), cause: String(cause).slice(0, 120), detail: String(detail).slice(0, 400) });
    this.record({ phase: 'build', severity: 'warning', code: 'DATA_LOSS_EVENT', message: `${cause}: ${detail}`.slice(0, 400), autoResolved: true });
  }

  /** U-1 — attach the signed determinism-audit manifest for this build (best-effort; never throws). */
  recordManifest(manifest: BuildManifestV1): void {
    this.manifest = manifest;
  }

  /**
   * Fix 45 (autopsy 2026-07-11) — record the deferred outcome upgrade after the route's real-browser
   * preview self-check CONFIRMED the app renders. SimpleBuilder classifies with previewOk unknown
   * (→ BUILD_PARTIAL) and explicitly defers the upgrade to the route: "previewOk is left unknown here —
   * the route's preview self-check can upgrade BUILD_PARTIAL → BUILD_SUCCESS." That upgrade was never
   * wired, so a verified-rendering app stayed labelled BUILD_PARTIAL and `deriveRootCause` (last OUTCOME_*)
   * reported "Build outcome: BUILD_PARTIAL" for a working app — a false verdict (rule 5 honesty).
   *
   * Honest by construction: it ONLY upgrades when the LAST recorded outcome is BUILD_PARTIAL or
   * PREVIEW_FAILED (the two "compiled but the live app was not (yet) verified / preview was down" states
   * the browser check actually resolves). It can NEVER overwrite a TYPECHECK_FAILED / BUILD_FAILED /
   * RUNTIME_FAILED, and it no-ops when there is no outcome yet or the app already reads BUILD_SUCCESS.
   * Returns whether an upgrade was recorded (for tests / callers).
   */
  /** What staleSummary.ts needs: the dated replies, the timeline and the last clean preview check. A copy — read-only. */
  laterEvidenceInput(): { replies: Array<{ ts: number; text: string }>; issues: BuildIssue[]; lastCleanAt: number | null } {
    return { replies: [...this.repliesWritten], issues: [...this.issues], lastCleanAt: this.previewVerifiedAt };
  }

  recordPreviewVerified(): boolean {
    // Every caller has just watched a real browser render the app with a clean console (staleSummary.ts, #2566).
    this.previewVerifiedAt = this.now();
    const last = [...this.issues].reverse().find((i) => i.code.startsWith('OUTCOME_'));
    if (!last) return false; // no classification yet — nothing to upgrade
    if (last.code !== 'OUTCOME_BUILD_PARTIAL' && last.code !== 'OUTCOME_PREVIEW_FAILED') return false;
    this.record({ phase: 'build', severity: 'info', code: 'OUTCOME_BUILD_SUCCESS', message: 'Build outcome: BUILD_SUCCESS', autoResolved: true });
    return true;
  }

  /**
   * The readiness gate has RE-RUN and passed, so the blockers it raised earlier no longer describe
   * this app. Mark them resolved. Returns how many were cleared (for tests / callers).
   *
   * 🔒 THE CALLER MUST HAVE RE-RUN THE GATE — this method takes the caller's word for it, and that is
   * the only thing that makes it honest. It is not "the repair probably worked": every call site
   * re-runs `assessBuildReadiness()` and reaches this only on `verdict.ready`. The SAME check that
   * raised each blocker has looked again and passed.
   *
   * ROOT CAUSE (Fight 3D game, buildId 5e2de8c4, 2026-08-27): a duplicate-import blocker was recorded
   * at T, the deterministic dedupe removed the duplicate at T+1.3s, and the release gate condemned the
   * build at T+2s by counting the blocker from T. The report then named, as the build's root cause, a
   * line of code that no longer existed in the file. Leaving a superseded finding unresolved does not
   * make a report more cautious — it makes it wrong, and it costs the user a working app.
   */
  resolveReadinessBlockersOnRejudge(): number {
    let cleared = 0;
    for (const issue of this.issues) {
      if (issue.code !== 'READINESS_BLOCKER' || issue.autoResolved === true) continue;
      issue.autoResolved = true;
      cleared++;
    }
    if (cleared > 0) this.notify();
    return cleared;
  }

  /**
   * Record that a heal's re-judge PASSED — and clear the blockers that re-judge just superseded.
   *
   * 🔴 WHY THIS IS ONE METHOD AND NOT TWO CALLS (build 1ef27cd7, 2026-09-14). The fix above was written
   * on 2026-08-27 for the dedupe heal and applied to that ONE call site. There are THREE heals that
   * re-judge readiness and recover the build — dedupe, the Rules-of-Hooks heal, and the incomplete-code
   * heal — and the other two never cleared the stale blocker. The dedupe site's own comment even says
   * it re-judges *"exactly as the hooks heal and the incomplete-code heal below already do"*, which was
   * true of the re-judging and false of the clearing.
   *
   * What that cost, in one real build: the engine detected a placeholder, completed it, re-judged the
   * app READY **92/100**, and the production build succeeded — and then the release gate counted the
   * superseded blocker from two minutes earlier, went RED, and the user was told
   *     *"1 thing is still broken, so it is NOT ready to use yet"*
   * about an app the platform had already re-judged as ready. The same class as the 2026-08-27 report
   * this was first fixed for: a finding that describes code which no longer exists.
   *
   * So recording the recovery and clearing what it supersedes are now a SINGLE action. A fourth heal
   * written later cannot record its recovery and forget the other half, because there is no longer a
   * way to do one without the other.
   *
   * 🔒 THE CALLER'S OBLIGATION IS UNCHANGED, and it is what keeps this honest: reach here ONLY after
   * re-running `assessBuildReadiness()` and only on `verdict.ready`. This clears blockers because the
   * same gate that raised them has looked again and passed — never because a repair "probably worked".
   */
  /**
   * Clear every unresolved finding of `code` because THE CHECK THAT RAISED IT LOOKED AGAIN AND PASSED.
   *
   * The explorer's sibling of `recordReadinessRecovery` (2026-09-28). `EXPLORE_FAILED` is recorded as an
   * unresolved warning before the explorer's verified repair runs; when that repair is kept and the
   * explorer, pressing every button again, finds NOTHING broken, the old finding describes buttons that
   * now work — and left open it would count in `shippingIssueCount` and hold the release gate at yellow
   * over a problem that no longer exists. The same class as build 1ef27cd7.
   *
   * 🔒 THE CALLER'S OBLIGATION: reach here only when the SAME check re-ran over the whole app and found
   * no failure at all — never because a repair "probably worked", and never on a partial fix.
   */
  /**
   * `messageIncludes` narrows the clear to the findings whose message contains that text — needed for a
   * code that carries MANY different facts (autopsy 39e982bd / Q-517). `READINESS_WARNING` is one
   * ("No tests at all", "Requested feature not found: search", …), so clearing the whole code would
   * silence unrelated warnings; a readiness warning that a later pass made FALSE must be cleared by
   * its own sentence and nothing else.
   */
  /**
   * AN EARLIER FAILED TYPECHECK IS ANSWERED BY THE CURRENT ONE (failedbr #1258, #1253, 2026-11-20). The gate read
   * "Failed: 1 build-breaking blocker ($ ./node_modules/.bin/tsc --noEmit 2>&1 → exit 2)" and "Proven: the project
   * typechecks" in one line: the failure was an earlier run, the proof a later whole-project run on the current files,
   * and the end-of-build back-fill that matches a later success by its exact command text never ran before the gate and
   * would not have matched the write-time check's own command anyway. When the gate's own typecheck evidence for the
   * current revision is `passed`, every earlier failed typecheck command is answered. Returns how many. Any other
   * evidence ('failed', 'not-run', unknown) answers nothing.
   */
  answerTypecheckFailuresWhenProven(typecheck: unknown): number {
    if (typecheck !== 'passed') return 0;
    let cleared = 0;
    for (const issue of this.issues) {
      if (issue.code !== 'SANDBOX_CMD_FAILED' || issue.autoResolved === true) continue;
      if (!isTypecheckCommand(commandKey(String(issue.message ?? '')))) continue;
      issue.autoResolved = true;
      cleared++;
    }
    if (cleared > 0) this.notify();
    return cleared;
  }

  resolveOnRecheck(code: string, opts: { messageIncludes?: string } = {}): number {
    const needle = typeof opts.messageIncludes === 'string' ? opts.messageIncludes : null;
    let cleared = 0;
    for (const issue of this.issues) {
      if (issue.code !== code || issue.autoResolved === true) continue;
      if (needle !== null && !String(issue.message ?? '').includes(needle)) continue;
      issue.autoResolved = true;
      cleared++;
    }
    if (cleared > 0) this.notify();
    return cleared;
  }

  /**
   * WITHDRAW A FINDING A LATER STEP MADE FALSE — out of `problems`, kept on the timeline with the reason
   * (autopsy db07e0af). Returns how many it withdrew.
   *
   * 🔴 WHY `resolveOnRecheck` COULD NOT DO THIS. Readiness WARNINGS are recorded already `autoResolved: true`
   * (they are advisories, never blockers), and `resolveOnRecheck` skips a finding that is already resolved — so
   * the Q-517 fix (autopsy 39e982bd) that "cleared" "No tests at all" once the end-to-end suite was written
   * cleared nothing, in any build: report db07e0af carried "No tests at all" beside E2E_SCAFFOLDED, exactly the
   * contradiction that fix was written for. Its test passed because it recorded the warning by hand, unresolved
   * — not the way the real recorder does. A sentence that has become false is not "resolved"; it is withdrawn:
   * severity drops to info (so it leaves `problems` and every count built on it), and `detail` says why.
   */
  retract(code: string, messageIncludes: string, why: string): number {
    let withdrawn = 0;
    for (const issue of this.issues) {
      if (issue.code !== code || issue.severity === 'info') continue;
      if (!String(issue.message ?? '').includes(messageIncludes)) continue;
      issue.severity = 'info';
      issue.autoResolved = true;
      issue.detail = `${issue.detail ? `${issue.detail} · ` : ''}Withdrawn — ${why}`;
      withdrawn++;
    }
    if (withdrawn > 0) this.notify();
    return withdrawn;
  }

  /**
   * Is the syntax gate's finding still open? (Q-821) — the question asked before paying for a re-parse.
   */
  hasOpenSyntaxFinding(): boolean {
    return this.issues.some((i) => !i.autoResolved && (i.code === 'OUTCOME_SYNTAX_ERROR' || i.code === 'SYNTAX_ERROR_DETECTED'));
  }

  /**
   * THE FILES PARSE NOW, SO THE EARLY SYNTAX VERDICT IS ANSWERED (Q-821, admin 2026-10-12: "han").
   *
   * The syntax gate's one repair pass records OUTCOME_SYNTAX_ERROR (ERROR) when it cannot clear a file. Later
   * passes — the endgame repair, the render rescue, the reviewer's fix — can make every file parse, and nothing
   * answered the early line: a build whose files all parsed was counted RED by the release gate and left free.
   * Called only after a re-parse of the same files came back clean. Answers both the error and its warning,
   * and says so on the timeline. Returns how many it answered.
   */
  answerSyntaxOnCleanParse(where: string): number {
    const answered = this.resolveOnRecheck('OUTCOME_SYNTAX_ERROR') + this.resolveOnRecheck('SYNTAX_ERROR_DETECTED');
    if (answered > 0) {
      this.record({
        phase: 'build', severity: 'info', code: 'SYNTAX_RECHECK_CLEAN', autoResolved: true,
        message: `Every file this build wrote parses now (${where}) — the earlier syntax finding was fixed by a later pass and is answered.`,
      });
    }
    return answered;
  }

  recordReadinessRecovery(code: string, message: string): number {
    const cleared = this.resolveReadinessBlockersOnRejudge();
    this.record({ phase: 'build', severity: 'info', code, message, autoResolved: true });
    return cleared;
  }

  /**
   * How many findings of a severity are about THE APP, for the release gate.
   *
   * The exclusion list is the reason this is a method and not a filter at the call site. Several
   * findings measure OUR OWN process — how the grounding budget was spent, how long the post-answer
   * pass took, what shape the service graph has — and are recorded at warning severity so a human
   * notices them. None of them is a reason to hesitate before shipping the user's app, and letting
   * them demote a green build to yellow would make the gate's most important state unreachable in
   * practice, which is the same as not having it. Anything already resolved is likewise not a caveat.
   */
  shippingIssueCount(severity: IssueSeverity): number {
    // 🔴 THE SAME DEFECT, COUNTED TWICE (autopsy e706e068, 2026-09-17). The readiness gate ran at
    // t+1251s and again at t+1440s, and both runs recorded the byte-identical blocker
    // `1 unresolved import(s) — the build will fail: App.tsx -> ./components/TransportRequest`.
    // `record()` collapses only a BACK-TO-BACK repeat (it compares against the last entry), and 189
    // seconds of timeline sat between these two — so both survived and both were counted. The user
    // was told "3 build-breaking blocker(s)" about an app that had TWO, and the release gate's
    // headline named that inflated number.
    //
    // One defect is one defect however many times we observed it. Two genuinely different problems
    // never share a message, so this can only ever remove a double-count — it can never hide a
    // distinct finding. The timeline keeps every entry; only the COUNT is de-duplicated.
    const seen = new Set<string>();
    for (const i of this.issues) {
      if (i.severity !== severity || i.autoResolved || !isAppFinding(i)) continue;
      seen.add(`${i.phase} ${i.code} ${i.message}`);
    }
    return seen.size;
  }

  /**
   * WHICH findings `shippingIssueCount` counted — the first clause of each distinct one, in the order
   * recorded (autopsy d798ddd3: the gate said "1 thing(s) worth a look" and named nothing, so the reader
   * had to search the timeline for which warning held a working calculator at YELLOW). Same filter as the
   * count, so the two can never disagree. Pure over the recorded issues.
   */
  shippingIssueLabels(severity: IssueSeverity, max = 2): string[] {
    const seen = new Set<string>();
    const labels: string[] = [];
    for (const i of this.issues) {
      if (i.severity !== severity || i.autoResolved || !isAppFinding(i)) continue;
      const key = `${i.phase} ${i.code} ${i.message}`;
      if (seen.has(key)) continue;
      seen.add(key);
      labels.push(findingLabel(i.message));
    }
    return labels.filter(Boolean).slice(0, Math.max(0, max));
  }

  /**
   * A real production build SUCCEEDED, so any readiness finding that merely PREDICTED it would fail
   * is superseded. Returns how many were cleared (0 when there were none).
   *
   * See `buildFailurePrediction.ts` for the incident and for why this is narrow in three separate
   * ways. The caller's obligation: pass `ran`/`code` straight from `judgeProdBuild`, never a guess.
   *
   * ⚠️ `before` bounds it to predictions made BEFORE the build ran. A finding recorded afterwards is
   * describing a tree this build never compiled, so a later blocker still stands on its own.
   *
   * Pure over the recorded issues; never throws.
   */
  resolveBuildFailurePredictions(opts: { ran: boolean; code: string; before: number }): number {
    if (!prodBuildOverrulesPredictions(opts?.code, opts?.ran === true)) return 0;
    const cutoff = Number.isFinite(opts?.before) ? opts.before : Infinity;
    let cleared = 0;
    for (const issue of this.issues) {
      if (issue.code !== 'READINESS_BLOCKER' || issue.autoResolved === true) continue;
      if (issue.ts > cutoff) continue;
      if (!predictsBuildFailure(issue.message)) continue;
      issue.autoResolved = true;
      cleared++;
    }
    if (cleared > 0) {
      this.record({
        phase: 'readiness',
        severity: 'info',
        code: 'BUILD_PREDICTION_OVERRULED',
        message: overruledByRealBuildMessage(cleared),
        autoResolved: true,
      });
    }
    return cleared;
  }

  /**
   * Did a given TOOL actually run during this build?
   *
   * Exists so the claim audit can check a sentence like "I verified this with a real browser
   * screenshot" against whether a screenshot was ever taken. Reads the timeline rather than a separate
   * counter, so it cannot drift from what the report shows.
   */
  /**
   * Did this build RELAUNCH the dev server, or only find it already running? (Q-2714, autopsy 57604006.)
   *
   * Build 1712adfa told the user "the earlier 'preview not running' issue was temporary … It's now restarted",
   * while its only launch command had answered "dev server already healthy on port 5173 — reused it (no relaunch)".
   * 'reused' only when a launch was answered that way and nothing relaunched (no other UP report, no platform
   * start); undefined when the log does not settle it — silence is never an accusation.
   */
  devServerLaunchEvidence(): 'relaunched' | 'reused' | undefined {
    const outs = this.commands.map((c) => String(c.stdout ?? ''));
    const reused = outs.some((o) => o.includes('reused it (no relaunch'));
    const relaunched = outs.some((o) => o.includes('[health-check] dev server is UP') && !o.includes('reused it (no relaunch'))
      || this.issues.some((i) => i.code === 'PLATFORM_PREVIEW_UP');
    if (relaunched) return 'relaunched';
    return reused ? 'reused' : undefined;
  }

  toolWasUsed(tool: string): boolean {
    const needle = String(tool ?? '').trim().toLowerCase();
    if (!needle) return false;
    return this.issues.some(
      (i) => i.phase === 'tool' && i.code === 'TOOL_DONE' && i.message.toLowerCase().includes(needle),
    );
  }

  report(): BuildDiagnosticsReport {
    // Normalize recovered-on-success issues at SERIALIZATION time, so counts, issues[] and the derived
    // rootCause are all consistent even when a finalize path bypassed finish()'s back-fill. Idempotent.
    this.resolveRecoveredOnSuccess();
    // NARRATION IS EXCLUDED FROM ALL THREE TALLIES — see NARRATION_CODES. A repeated sentence is not
    // an error the build had, not a warning it raised, and not something it healed.
    // BR1951: serialization adds a plan-only line. Count the exact outgoing snapshot,
    // not the pre-serialization array (which reported 300 beside 301 issues).
    const issues = this.todoOnlyTally
      ? [...this.issues, { ts: this.endedAt ?? this.now(), ...todoOnlyTurnsLine(this.todoOnlyTally) }]
      : [...this.issues];
    const counted = issues.filter((i) => !isNarrationEntry(i));
    const errors = counted.filter((i) => i.severity === 'error').length;
    const warnings = counted.filter((i) => i.severity === 'warning').length;
    // Observations are neither ours to have healed nor ours to still owe — they get their own bucket, so
    // the auto-resolved tally means "v5.0 genuinely fixed this" and nothing else (mitrify 2026-08-04).
    const observations = this.issues.filter((i) => i.observation === true).length;
    // INFO events are excluded too (mitrify autopsy #2, same day): a read-only import+survey turn with
    // ZERO real heals reported healCount 32, because every heartbeat, tool call and narration line is
    // recorded `severity:'info', autoResolved:true`. Narration is not a fix; a heal tally that counts
    // heartbeats is a green number wearing a lie. Only a WARNING/ERROR that v5 genuinely resolved counts.
    // 🔴 A WORKAROUND IS NOT A SELF-HEAL (CLAUDE.md rule 5's five buckets, enforced in the DATA at
    // last — admin report 2026-09-13). That build's counts read `autoResolved: 4`, and all four were
    // PROVIDER_FALLBACK warnings. Not one of them resolved anything: every fallback also failed, the
    // build produced ZERO files, and the user stopped it. Four deferred root causes were reported to
    // the admin as four things the engine fixed itself.
    //
    // The constitution already says a workaround is "a DEFERRED root cause — flag it as debt, never
    // as a win". This is that sentence made true of the number the admin actually reads. Counted by
    // CODE rather than by a flag each call site sets, so a new fallback cannot forget to declare
    // itself into the honest bucket.
    // 🔴 ONE DEFINITION OF A HEAL, shared with the scorecard's per-code breakdown and the first-pass
    // work list (`src/lib/healIssue.ts`, admin scorecard 2026-09-25). The breakdown had re-derived
    // "heal" from the flag alone and printed TOOL_DONE ×10313 as the most-repaired code — fifty times
    // the number this line produced for the same builds. `counted` already excludes narration; the
    // predicate excludes it again so a reader that skips `counted` still gets this exact answer.
    const autoResolved = counted.filter(isSelfHeal).length;
    const workarounds = this.issues.filter(isWorkaroundIssue).length;
    const leftOpen = counted.filter(isLeftOpen).length;
    return {
      schema: 'navbharatai.v3.build-diagnostics/1',
      buildId: this.meta.buildId,
      promptHash: this.meta.promptHash,
      manifest: this.manifest,
      sessionId: this.meta.sessionId,
      workspaceId: this.meta.workspaceId,
      prompt: this.meta.prompt,
      // HONEST MODEL LABEL (autopsy 2026-07-27): `meta.model` is the ROUTER'S INTENT, captured at
      // build start (selectBuildModel) and never revisited. On the reported build it read
      // `claude-sonnet-4-6` while `noClaude: true`, `builtBy: "KIMI"` and every one of the 8 delivered
      // turns was kimi-k2.5 — the admin diagnostic named a model that provably never ran. The report
      // now leads with what ACTUALLY delivered and keeps the intent under `plannedModel`, so no
      // information is lost and the headline field stops asserting something untrue.
      // Nothing ran ⇒ the ladder's first rung, the same answer `plannedModel` gives, never the legacy
      // Claude backstop `meta.model` holds on Weak (autopsy 120eb52f: a 9-second stopped build read Haiku).
      model: honestModelLabel(this.plannedFirstRung ?? this.meta.model, this.llmCalls),
      // ⚠️ THE LADDER'S FIRST RUNG WHERE WE HAVE IT, not `selectBuildModel`'s answer (autopsy
      // 2b0a3ed5). That helper predates the three-ladder rewrite and still replies in the old
      // Haiku/Sonnet vocabulary, so a weak build reported its Claude BACKSTOP as the model it planned
      // to use while GLM did the work. Falls back to the old value, so nothing regresses where the
      // chain was never recorded.
      plannedModel: this.plannedFirstRung ?? this.meta.model,
      framework: this.meta.framework,
      startedAt: this.startedAt,
      endedAt: this.endedAt,
      ok: this.ok,
      summary: this.summary,
      counts: {
        total: issues.length,
        errors,
        warnings,
        autoResolved,
        // ALWAYS written, zero included (admin scorecard 2026-09-25). It used to be written only when
        // above zero, and the scorecard excludes a build with no recorded count — so every counted
        // build had at least one and "Workarounds: 100.0% of 165 builds" was true by construction. A
        // zero is a measurement; an absent field is "nobody measured".
        workarounds,
        leftOpen,
        healRule: HEAL_RULE,
        unresolved: counted.filter((i) => !i.autoResolved && i.observation !== true).length,
        ...(observations > 0 ? { observations } : {}),
      },
      // 📋 PLAN-ONLY TURNS, BUILT HERE AND NOT WHEN GENERATION ENDED (Q-1030) — the heal lanes that run
      // after it keep counting, so the line is a property of the report, exactly as the back-fill above is.
      // Info, so it is outside every tally (see the INFO note above) and outside `problems` below.
      issues,
      problems: reportProblems(this.issues),
      rootCause: deriveRootCause({
        issues: this.issues, errors: this.errors, review: this.reviewText, ok: this.ok, commands: this.commands,
        endedAt: this.endedAt,
        // The serializer is the ONLY caller that can distinguish "this build never reported an
        // ending" from "the caller did not pass ok" — see the field's own comment.
        // …and, since 2026-09-13, "it has not ended YET" from "it ended without saying so".
        endedWithoutOutcome: this.ok === undefined && !this.looksStillRunning(),
        stillRunning: this.ok === undefined && this.looksStillRunning(),
      }),
      commands: this.commands.length ? [...this.commands] : undefined,
      llmCalls: this.llmCalls.length ? [...this.llmCalls] : undefined,
      errors: this.errors.length ? [...this.errors] : undefined,
      generatedFiles: this.generatedFiles.length ? [...this.generatedFiles] : undefined,
      previewErrors: this.previewErrors.length ? [...this.previewErrors] : undefined,
      providerDelivery: this.providerDelivery.size ? Object.fromEntries(this.providerDelivery) : undefined,
      // "App kisne banaya" — the provider with the MOST delivered turns (ties keep first-seen).
      builtBy: dominantDeliveryProvider(this.providerDelivery),
      providerFailures: this.providerFailures.size ? Object.fromEntries(this.providerFailures) : undefined,
      providerFailureReasons: this.providerFailureReasons.size ? this.providerFailureBreakdown() : undefined,
      requestAnalysis: this.requestAnalysis,
      providerTokens: this.providerTokens,
      shadowFastLaneTokens: this.shadowFastLaneTokens,
      providerChain: this.providerChain,
      providerChainNames: this.providerChainNames?.length ? this.providerChainNames : undefined,
      liveTokens: this.liveTokens,
      liveCacheReadInputTokens: this.liveCacheReadInputTokens,
      sandboxCost: this.sandboxCostRecord,
      cacheReadInputTokens: this.cacheReadInputTokens,
      billing: this.billing,
      // DERIVED AT SERIALIZATION, so no ending path can forget it — the same reasoning as
      // `endedWithoutOutcome` above. Pure: `report()` stays safe to call repeatedly mid-build.
      etaAccuracy: etaAccuracy(this.etaPromise, this.startedAt, this.endedAt, outcomeCodeOf(this.issues), this.userWaitMs) ?? undefined,
      ...(this.userWaitMs > 0 ? { userWaitMs: Math.round(this.userWaitMs) } : {}),
      review: this.reviewText,
      priorFailedBuilds: this.priorFailedBuilds,
      session: this.session,
      ...(this.providerWaste ? { providerWaste: this.providerWaste } : {}),
      ...(this.proChainV2Source ? (() => { try { return { proChainV2: this.proChainV2Source!.snapshot() }; } catch { return {}; } })() : {}),
      dataLossEvents: this.dataLossEvents.length ? [...this.dataLossEvents] : undefined,
      // DERIVED AT SERIALIZATION, like etaAccuracy above, so no ending path can forget it. This is
      // the FIRST of the report's two truncation passes: what the recorder's own caps refused. The
      // storage layer merges its own losses into this, keeping these totals (reportTruncation.ts).
      truncation: this.truncationFact(),
    };
  }

  /**
   * What the recorder's caps cost this report — the counts nothing could state before 2026-09-20.
   *
   * `issues` is deliberately absent even though it is capped: the timeline announces its own cap on
   * the timeline itself (`TIMELINE_TRUNCATED`), which is the earlier, working half of this fix, and
   * duplicating it here would double-count one loss. The three channels below had no such line.
   */
  private truncationFact(): ReportTruncation {
    return mergeTruncation(COMPLETE, {
      commands: capFact(this.commands.length, this.channelTotals.commands, MAX_COMMANDS),
      llmCalls: capFact(this.llmCalls.length, this.channelTotals.llmCalls, MAX_LLM_CALLS),
      errors: capFact(this.errors.length, this.channelTotals.errors, MAX_ERRORS),
    });
  }
}

/**
 * The recorder's own loss for one channel, INCLUDING the shape of the window it kept.
 *
 * 🔒 Stating `head` here is what lets the storage pass clamp its own window instead of guessing
 * (`trimChannel`'s `priorHead`). Today the two agree anyway — both use `boundedWindow`, so the first
 * 20 of the recorder's first 150 really are the build's first 20 — but a correctness that holds by
 * coincidence is the shape of bug this whole change exists to end. `undefined` when nothing was
 * lost, so an intact channel is never listed as a loss.
 */
function capFact(kept: number, total: number, cap: number): ChannelTruncation | undefined {
  if (total <= kept) return undefined;
  const { head } = boundedWindow(total, cap);
  return head > 0 && head < kept ? { kept, total, head } : { kept, total };
}

/**
 * Derive the single most important line in the report — the ROOT CAUSE — so a reader (or the admin)
 * never has to hunt through hundreds of timeline entries to find out WHY a build struggled. Checked in
 * priority order, most specific first: the deterministic BuildOutcome classification already recorded
 * on the timeline (OUTCOME_*) → the reviewer's first [CRITICAL] finding (a real, guaranteed-to-break
 * problem it caught) → the first fully-captured error → the first REAL (non-info) problem on the
 * timeline, itself prioritized by how concerning it actually is (see below) → an honest "nothing wrong
 * found" once the build has actually settled. Pure + exported + unit-testable — this is what problem
 * #3 ("root cause bhi mil jaye") asked for.
 *
 * Within the "first real problem" tier: an UNRESOLVED problem (autoResolved:false — something that
 * happened and was never fixed) beats a merely-routine, auto-resolved one (e.g. a provider timeout that
 * successfully fell back — the resilience mechanism WORKING, not a failure), which beats a bare warning.
 * Confirmed against a real report where a routine "Provider GLM failed — falling back" (auto-resolved,
 * the system recovering on its own) was chosen as root cause ahead of a genuine unresolved
 * `pkill` command failure later in the same build — backwards; the unresolved one is the real signal.
 */
/**
 * True when a command's NON-ZERO exit is EXPECTED/routine and must NOT be recorded as a build failure.
 * PURE & unit-tested. A real failure (npm install / tsc / vite build exiting non-zero) is NEVER covered
 * here — only:
 *   1. an explicit `… || true` guard (the caller declared the outcome irrelevant);
 *   2. an inspector whose exit 1 means "nothing matched/found" — grep/egrep/fgrep, pkill/pgrep/killall,
 *      ss/netstat/lsof/fuser, ps/which/test — or a negative code (an EXTERNAL signal, e.g. E2B's daemon
 *      SIGTERM-ing the wrapper, exit -1). A PIPELINE's exit code is its LAST segment's, so
 *      `tsc --noEmit | grep -v test` exiting 1 is grep finding no lines, not a tsc failure;
 *   3. a health-probe `curl` hitting a not-yet-ready dev server (connection refused 7 / can't resolve 6
 *      / timeout 28) — probing an unready port is not a build failure.
 */
/**
 * 🔴 "THE APP HAS NO TESTS" IS NOT A BROKEN BUILD (failedbr #1916, 2026-11-08). The builder ran `npm test` in an app
 * whose package.json has no `test` script; npm answered `Missing script: "test"` with exit 1, and that answer became
 * the release gate's ONE build-breaking blocker on an app that had rendered at 56 s. The gate already says "the app has
 * no test suite that could be run here" on its own line. Only the OPTIONAL scripts (test, lint) are excused, and only
 * on npm/pnpm/yarn's own "missing script" answer; a missing `build`, `dev` or `start` is a real defect and stays one.
 * PURE.
 */
export function isMissingOptionalScript(command: string, stdout?: string, stderr?: string): boolean {
  const cmd = String(command ?? '').trim();
  const m = /^(?:cd\s+\S+\s*&&\s*)?(?:npm|pnpm|yarn)\s+(?:(?:run|run-script)\s+)?(test|t|lint)\b[^|;&]*$/.exec(cmd);
  if (!m) return false;
  const out = `${stdout ?? ''}\n${stderr ?? ''}`;
  return /Missing script:?\s*["']?(?:test|lint)["']?|Command "(?:test|lint)" not found|ERR_PNPM_NO_SCRIPT[^\n]*(?:test|lint)/i.test(out);
}

export function isExpectedNonzeroExit(command: string, exitCode: number | null): boolean {
  if (exitCode === 0 || exitCode === null) return false;
  const cmd = (command || '').trim();
  if (/\|\|\s*true\s*(?:;)?\s*$/.test(cmd)) return true;
  // The exit code of a pipeline reflects its LAST segment — split on a single `|` (never `||`). Strip
  // quoted regions first so a `|` INSIDE a pattern (e.g. `grep -v "test|vitest"`) can't be mistaken for
  // a pipe (the segment's BASE command is never itself quoted, so this is safe).
  const unquoted = cmd.replace(/"[^"]*"/g, '""').replace(/'[^']*'/g, "''");
  // 🔴 …AND A SEQUENCE'S EXIT IS ITS LAST STATEMENT (failedbr #2431, 21d59838). `grep … | head -30; echo ---; cat
  // src/App.css; echo ---; grep -n "nb-" src/nb-autostyle.css` exited 1 because the FINAL grep found nothing — but
  // only `|` was split, so the judged command was `head`, and a no-match became one of the release gate's "3
  // build-breaking blockers". Split on `;` / newline first (never inside quotes — stripped above), then on `|`.
  // `&&` / `||` chains are left as they were: which part failed cannot be known from the exit code alone.
  const statements = unquoted.split(/;|\n/).map((st) => st.trim()).filter(Boolean);
  const lastStatement = statements[statements.length - 1] || unquoted;
  const segments = lastStatement.split(/(?<!\|)\|(?!\|)/);
  const last = (segments[segments.length - 1] || '').trim();
  const base = (last.split(/\s+/)[0] || '').replace(/^.*\//, ''); // strip any path prefix
  // ⚠️ `diff` ADDED 2026-08-25, and it had become a build's REPORTED ROOT CAUSE. A real report carried
  //     rootCause: "$ diff <(grep …) <(grep …) → exit 1 (0s)"
  // for a build whose diff had worked perfectly: the agent was comparing two lists of translation keys,
  // and `diff` exits 1 precisely when the files DIFFER. Exit 1 is the ANSWER it went looking for. Same
  // family as every name already on this line — a diagnostic tool reporting a finding, read as the tool
  // failing. Exit 2 is a genuine diff error (a missing file) and stays a failure.
  if (base === 'diff') return exitCode === 1 || exitCode < 0;
  if (/^(grep|egrep|fgrep|pkill|pgrep|killall|ss|netstat|lsof|fuser|ps|which|test)$/.test(base)) {
    return exitCode === 1 || exitCode < 0;
  }
  if (base === 'curl') return exitCode === 7 || exitCode === 6 || exitCode === 28 || exitCode < 0;
  // A read-only look at a file the author SAID might be absent (`2>/dev/null`): `cat .env.example 2>/dev/null` exiting 1
  // is "there is no such file", the answer the probe was asking for (failedbr #2431). Without the redirect it stays a failure.
  if (/^(cat|head|tail|ls|wc|stat|file)$/.test(base) && /\b2>\s*\/dev\/null\b/.test(last)) return exitCode === 1 || exitCode === 2 || exitCode < 0;
  // A single-FILE `tsc` typecheck is a SELF-INVALIDATING probe, not a build failure. See
  // isUnconfiguredTscFileProbe: passing explicit source-file operands to tsc makes it IGNORE
  // tsconfig.json (documented tsc behaviour), so `jsx`/`module`/`paths`/`lib` are all lost and it
  // spuriously errors (classically TS17004 "Cannot use JSX unless the '--jsx' flag is provided") on a
  // project that typechecks perfectly under its real config. The pipeline's authoritative typecheck is
  // the project-wide `tsc --noEmit` / `tsc -p …` (no file operands) — that one is NEVER excused here, so
  // a genuine type error still counts. tsc exits 1/2 on errors; the E2B wrapper can surface -1.
  if (isUnconfiguredTscFileProbe(last)) return exitCode === 1 || exitCode === 2 || exitCode < 0;
  // `npm audit fix` EXITS 1 WHEN VULNERABILITIES REMAIN — that is npm's documented behaviour, and on a
  // tree whose remaining advisories all need a BREAKING major upgrade it is the only exit it can give.
  // The command still did its whole job (build 5b4f9b63: "up to date, audited 727 packages", every
  // compatible fix applied, then a list of the ones that need `--force`). We deliberately never pass
  // `--force` (see npmAuditFix.ts), so this exit code is not a failure of ours — it is the expected
  // answer to the question we asked. Recorded as an error it became the headline root cause of a build
  // whose real problem was that it never built anything.
  if (/^npm(\s+\S+)*\s+audit\b/.test(last) && /\bfix\b/.test(last)) return exitCode === 1;
  return false;
}

/**
 * True when `command` is a `tsc` (or `tsgo`) invocation given EXPLICIT source-file operands but NO
 * project config — the invocation that makes TypeScript silently discard tsconfig.json and misreport.
 *
 * ROOT CAUSE (deep-test build #3, 2026-07-17): the agent ran `npx --no-install tsc --noEmit src/App.tsx`
 * to "verify" one file. tsc, when handed file operands, ignores tsconfig entirely, so it lost the
 * project's `jsx: react-jsx` setting and emitted 30+ TS17004 errors — on an app that compiled cleanly
 * the moment the agent re-ran the correct project-wide `tsc --noEmit` (exit 0). That spurious failure
 * was recorded as a real SANDBOX_CMD_FAILED (severity error, never auto-resolved) and became the
 * `rootCause` of a build that actually SUCCEEDED (ok, review 95/100, preview verified) — a false
 * verdict (rule 5 honesty). Recognising the malformed probe keeps the report honest. Pure + total.
 *
 * Deliberately NOT excused (these are trustworthy — a real error must still count):
 *   • a project run — `-p`/`--project` or build mode `-b`/`--build` (tsconfig IS honoured);
 *   • no file operands — the pipeline's real gate `tsc --noEmit` (config-driven, checks the whole app);
 *   • an explicit `--jsx …` — the caller supplied the missing setting, so the run can be valid.
 */
export function isUnconfiguredTscFileProbe(command: string): boolean {
  const cmd = (command || '').trim();
  if (!/\btsc\b|\btsgo\b/.test(cmd)) return false;                    // not a tsc invocation
  if (/(?:^|\s)(?:-p|--project|-b|--build)(?:[=\s]|$)/.test(cmd)) return false; // project/build mode → honours tsconfig
  if (/(?:^|\s)--jsx(?:[=\s])/.test(cmd)) return false;              // caller supplied jsx → potentially valid
  // At least one explicit SOURCE-FILE operand (foo.ts / foo.tsx / .jsx / .mts / .cts), not a flag —
  // that operand is what makes tsc ignore tsconfig. `2>&1`/redirects are not operands (they contain no
  // source extension), and a bare `tsc --noEmit` has no operand at all → not a file probe.
  return cmd.split(/\s+/).some((tok) => !tok.startsWith('-') && /\.(?:tsx?|jsx?|mts|cts)$/.test(tok));
}

/** A path (as tsc prints it) that belongs to a TEST/spec file, not shipped app source. Pure. */
function isTestFilePath(path: string): boolean {
  return /(?:\.(?:test|spec)\.[cm]?[jt]sx?$|\.test-d\.[cm]?tsx?$|(?:^|\/)__tests__\/|(?:^|\/)tests?\/)/i.test(path.trim());
}

/**
 * True when a `tsc`/`tsgo` typecheck FAILED but EVERY diagnostic it emitted is in a TEST file — so the
 * failure says nothing about whether the APP builds/runs.
 *
 * ROOT CAUSE (deep-test build #4, 2026-07-17): the project-wide gate `npx tsc --noEmit` exited non-zero
 * with a single diagnostic — `src/App.test.tsx(1,38): error TS2307: Cannot find module 'vitest'` — because
 * the sandbox doesn't install the test runner's types. The app's own source compiled clean (the agent's
 * piped `tsc | grep -v App.test.tsx` returned nothing) and the dev server ran, yet that test-only failure
 * was recorded as a real SANDBOX_CMD_FAILED and became the `rootCause` of a SUCCESSFUL build — a false
 * verdict (rule 5 honesty). The app ships without its test files, so a test-only type error is never an
 * app-build failure. (Distinct from isUnconfiguredTscFileProbe, which is about the wrong INVOCATION; this
 * is about a correct invocation whose failures are all out-of-app.)
 *
 * Conservative by construction: excused ONLY when it is a tsc typecheck, we could parse ≥1 tsc diagnostic
 * line (`path(line,col): error TS####`), and ALL of them are test files. A single non-test diagnostic, or
 * an unparseable/empty output, is NOT excused → a genuine app type error still counts. Pure + total.
 */
export function isTestOnlyTypecheckFailure(command: string, stdout?: string, stderr?: string): boolean {
  const cmd = (command || '').trim();
  if (!/\btsc\b|\btsgo\b/.test(cmd)) return false;                    // only a tsc typecheck qualifies
  const out = `${stdout ?? ''}\n${stderr ?? ''}`;
  const diagRe = /^(.+?)\((\d+),(\d+)\):\s+error\s+TS\d+/gm;          // tsc's "path(l,c): error TS####"
  const paths: string[] = [];
  for (let m = diagRe.exec(out); m; m = diagRe.exec(out)) paths.push(m[1]);
  if (paths.length === 0) return false;                              // parsed no diagnostics → don't excuse
  return paths.every(isTestFilePath);                               // excuse ONLY if every one is a test file
}

/**
 * Codes for an intermediate failure the agent USUALLY RECOVERS FROM — a failed tool call, a "no build"
 * nudge, an empty-build retry, or a sandbox command that exited non-zero. On a build that ULTIMATELY
 * SUCCEEDED these are resolved by definition, so they must not be counted as unresolved or chosen as the
 * root cause. Single source of truth shared by the finish() back-fill, the serialization normalization,
 * and deriveRootCause — so all three agree. Pure.
 */
const RECOVERABLE_ON_SUCCESS: ReadonlySet<string> = new Set([
  // A PREVIEW FAILURE THE BUILD LATER RECOVERED FROM (admin report 2026-08-12). The preview went down
  // mid-build, was restarted, and was then verified rendering by a real browser — and the report still
  // named "nothing is listening on that port" as the ROOT CAUSE of a SUCCESSFUL build. A recovered
  // transient is not a root cause; it is a thing that happened and then stopped happening. Guarded
  // below by the same rule as a failed command: only forgiven when the run carries no surviving
  // problem about it (`previewVerifiedRendered` records the positive proof).
  'PREVIEW_NOT_RENDERED',
  'TOOL_ERROR', 'NO_BUILD_NUDGE', 'EMPTY_BUILD_RETRY', 'SANDBOX_CMD_FAILED',
]);
export function isRecoverableOnSuccess(code: string): boolean {
  return RECOVERABLE_ON_SUCCESS.has(code);
}

/**
 * ADVISORY findings that must NEVER be named as a build's root cause — on any outcome.
 *
 * ROOT CAUSE (Shiv Medical Store report, 2026-08-10): an `ok: true` build whose app was verified
 * rendering reported its rootCause as
 *   "@capacitor/android is declared in package.json dependencies but no project file imports it."
 * That is a tidiness hint, and in this case a FALSE one — Capacitor's packages are consumed by its CLI
 * and native config, exactly the caveat the message itself spells out. It was the loudest thing in a
 * clean build, so it won.
 *
 * The class was already known: `importTurnObservation` was written for precisely this
 * ("…named `@hookform/resolvers is declared … but no project file imports it` as the build's
 * rootCause"), but that fix only covered IMPORT turns, so the sibling survived on every normal build.
 * Fixing it by code is what closes it for good: an advisory can be reported, counted and read, but it
 * can never be promoted to the explanation of a build.
 *
 * These are findings ABOUT the project that no build outcome depends on. A genuine failure always has
 * a louder, non-advisory record — and when nothing else exists, "completed successfully with no
 * problems recorded" is the honest answer, not a dependency hint.
 */
const NEVER_ROOT_CAUSE: ReadonlySet<string> = new Set([
  'INTEGRITY_UNUSED_DEP',        // dependency hygiene; false-positives on CLI/config-only packages
  'DEPHEALTH_ADVISORY',          // CVE/licence advisory appended to an already-successful build
  'DESIGN_PAGE_INCONSISTENT',    // per-page design coverage — a quality note, never a cause
  'TEST_SUITE_UNVERIFIED',       // our sandbox could not run the suite; not the app's defect
  'REQUIREMENT_GAPS',            // "this domain usually also needs…" — a suggestion, not a fault
  // A CVE COUNT IS A FINDING ABOUT THE USER'S DEPENDENCIES, NOT A THING OUR BUILD FAILED AT (build
  // 5b4f9b63). Same class as DEPHEALTH_ADVISORY directly above; it was simply recorded under a
  // different code and so kept its eligibility.
  'DEPENDENCY_VULNERABILITIES',
  'POST_ANSWER_TIMING',          // pure measurement
  // A setup-timing measurement (how long prep took before the first model call) is an advisory about
  // the WAIT, never the CAUSE of anything. BENCHMARK #2 (2026-08-12): a fully successful build — tsc
  // PASS, prod build PASS, preview rendered — was headlined rootCause "231s of preparation before the
  // build's first model call", because this warning is unresolved-but-not-a-failure and got picked as
  // the successful build's cause. Same class as POST_ANSWER_TIMING directly above; it belongs here too.
  'TIME_TO_FIRST_CALL',          // pure setup-timing measurement — the wait, not a cause
  'TODO_ONLY_TURNS',             // turns spent only on update_todo — our engine's pace, never the app's fault (autopsy 9c612cdb)
  // 🔴 A NOTE ABOUT OUR OWN BILLING DECISION IS NOT A REASON A BUILD FAILED (build b89ba6f8,
  // 2026-09-17). That report's `rootCause` reads, in full: *"Did not ask this user to add credits:
  // the build failed because the engine did not respond…"* — a sentence about what we chose NOT to
  // charge for, presented as the cause of the failure. It is unresolved-but-not-a-failure, so it
  // won the "most severe unresolved issue" pick, exactly as TIME_TO_FIRST_CALL and POST_ANSWER_TIMING
  // did before they were listed here. Worse than merely odd: it is the LAST word the admin's failure
  // panel reads, so a build stopped by its own user was filed under a billing sentence.
  'UPSELL_SUPPRESSED',           // what we decided not to charge for — never why anything failed
  'ARCHITECTURE_INVARIANT_VIOLATED', // consistency with the project's own conventions — not a failure
  // THE GATE IS A SUMMARY OF OTHER FINDINGS, SO IT CANNOT BE A CAUSE OF ANYTHING (first real build after
  // it shipped, 2026-08-12). It became the rootCause of a SUCCESSFUL build, and the headline the admin
  // read about a game he was playing at the time was "Not shippable". This is the same defect that was
  // fixed for PREVIEW_NOT_RENDERED and then reintroduced by a new code — which is why the fix belongs
  // in this set rather than at the gate's call site.
  'RELEASE_GATE',
  // A STATEMENT ABOUT THE SUMMARY IS NOT A CAUSE OF THE BUILD (build 4b744bef). The claim audit reads
  // the reply the model wrote; whatever it finds there, it cannot be why anything happened. It became
  // the headline rootCause of a successful import — and on that run it was also FALSE (see
  // `sourceIsWholeApp` in claimAudit.ts), so the admin's one-line verdict on a turn that worked was that
  // the platform had caught its own AI lying. Exactly the same shape as RELEASE_GATE directly above.
  'CLAIM_UNSUPPORTED',
  // A WHOLE-APP DESIGN GRADE IS A TASTE NOTE, NOT A CAUSE (admin build report 2026-08-25). A build that
  // succeeded — the game ran, the preview published — was headlined
  //     rootCause: "Design consistency 50/100 (D) across 12 file(s) … 35 distinct colours"
  // which tells the reader their build FAILED because of a colour palette. `DESIGN_PAGE_INCONSISTENT`
  // was already here for exactly this reason; the whole-app grade was simply recorded under a
  // different code and so kept its eligibility.
  // Source-pattern advisory, not an observed runtime failure or an explanation of Stop.
  'PERSISTED_STATE_BOUNDARY',
  'DESIGN_CONSISTENCY',
  // Same class, same report: an accessibility grade is a quality note about the app, never the reason
  // a build did or did not work.
  'ACCESSIBILITY',
  // A READINESS *WARNING* IS THE NON-BLOCKING SIBLING OF A BLOCKER, BY CONSTRUCTION (autopsy
  // fd021c64, 2026-09-14). The readiness gate splits its findings in two and this class records the
  // split faithfully: `READINESS_BLOCKER` is severity ERROR and `autoResolved: false` — those
  // genuinely explain a failure and stay eligible. `READINESS_WARNING` is the other half, recorded
  // `autoResolved: true` precisely because it does NOT block. If a warning could be why a build
  // failed, the gate would have raised it as a blocker; that it did not IS the evidence.
  // The reported build was headlined `rootCause: "postmessage-wildcard-origin @ index.html:9"` —
  // and that finding was not only advisory, it was OURS (see previewBridge.ts's withoutPreviewBridge,
  // fixed in the same change): the app's owner was told their build's problem was a line we injected.
  'READINESS_WARNING',
]);

/**
 * ⚠️ FAMILIES, BECAUSE THE LIST ABOVE HAS NOW BEEN OUTFLANKED THREE TIMES BY A NEW NAME.
 *
 * Its own comments record the pattern: PREVIEW_NOT_RENDERED was fixed and came back as RELEASE_GATE;
 * DEPHEALTH_ADVISORY was fixed and came back as DEPENDENCY_VULNERABILITIES; DESIGN_PAGE_INCONSISTENT
 * was fixed and came back as DESIGN_CONSISTENCY. Each time the SET was correct and a new code walked
 * around it, and each time a user read "your successful build's problem is …" about a taste note.
 *
 * A quality grade cannot be a cause whatever it is called. Matching the family closes the door on the
 * fourth name before it is written, which is the only version of this fix that ends the sequence.
 *
 * Deliberately NARROW: only prefixes whose whole family is advisory BY DEFINITION. `PREVIEW_`, for
 * instance, is NOT here — a preview that did not render genuinely can be why a build failed.
 */
// `PRO_CHAIN_V2_` (owner t350u) qualifies by the same definition: every line of that family is routing
// telemetry (which engine served an agent, a fallback, an estimated price) recorded autoResolved, and the
// build's real ending is recorded by its own error/outcome lines. Without this, a failed or still-running
// z@ build named "[v2] builder#1: ENGINE_QX failed" as its root cause — in the user's report too.
// ENGINE_ROUTING is the user-facing fold of the same lines (userFacingReport).
const NEVER_ROOT_CAUSE_FAMILIES: readonly string[] = ['DESIGN_', 'ACCESSIBILITY_', 'DEPHEALTH_', 'PRO_CHAIN_V2_', 'ENGINE_ROUTING'];

/**
 * Bucket a provider error into something countable.
 *
 * Deliberately coarse: the goal is "why did this provider fail twenty-one times", and twenty-one
 * slightly-different rate-limit strings answer that no better than one does. Anything unrecognised
 * keeps its own first line so a new failure mode is visible rather than swallowed by 'other'. PURE.
 */
export function classifyProviderFailure(reason: unknown): string {
  const text = (reason instanceof Error ? reason.message : String(reason ?? '')).trim();
  if (!text) return 'unknown';
  const t = text.toLowerCase();
  // PERMANENT vs TRANSIENT — checked FIRST because it is the only bucket that means "retrying this
  // will never help" (admin autopsy 2026-09-01).
  //
  // A real free build made 40 model calls and logged 57 KIMI failures: "404 Not found the model
  // kimi-k2.5 or Permission denied". `kimi-k2.5` is the FIRST rung of the free Kimi ladder, so EVERY
  // call tried a model this account cannot reach, ate the round-trip, and fell through to kimi-k2.6 —
  // 1.4 wasted requests per call, on every free build, for as long as the id stays there.
  //
  // Nothing acted on it because nothing could SEE it: a model-not-found landed in the `other:` bucket,
  // indistinguishable from a passing blip, and the fallback that rescued it was counted as a
  // self-heal. 56 of that build's 59 "auto-resolved" items were this one misconfiguration. A heal that
  // fires on every single call is not resilience — it is a config defect wearing a green checkmark.
  //
  // Separating it is what lets a caller do the only correct thing with a permanent failure: stop
  // retrying that rung and tell the admin the LADDER is wrong, rather than the provider being flaky.
  // ONE predicate, shared with the provider chain (providerErrorClass). It used to be spelled out
  // here only, which is precisely how the platform ended up able to NAME this defect in a report while
  // the runner that could have acted on it had never heard of the class.
  if (isModelUnavailableError(text)) return 'model-unavailable';
  // OUTPUT-BUDGET is a recorded truncated-or-reasoning-only turn with no usable answer (autopsy
  // ee20478d, 2026-09-15), not proof of consumed tokens or a verdict about every provider call.
  // Keep its legacy marker distinct from `timeout`, `context-length` and `model-unavailable`:
  // this signal alone establishes none of those causes. The surrounding error text names the
  // authorised allowance's provenance without turning it into measured consumption.
  // Checked here, above the generic tests, so a future reword of the marker cannot fall through them.
  if (isStarvedBudgetError(text)) return 'output-budget';
  // Some providers report an unfunded account as 429. It cannot recover through throttle retries.
  if (isProviderBalanceError(text)) return 'billing';
  if (/\b429\b|rate.?limit|too many requests|quota/.test(t)) return 'rate-limit';
  // OUR walk-away from a provider, before the generic "timed out" test the marker also matches — the same order
  // `wasteKindFor` uses, so the two classifiers of one error agree (autopsy 303e8a6f: this one said 'timeout',
  // the waste ledger said 'crawl', and the event was neither — the provider had not started answering).
  // …and a silence we waited out (a timed-out request that never opened) is silence too — every never-answered
  // call carries the mark, however we stopped waiting (adversarial review).
  if (providerNeverAnswered(text)) return 'silent';
  if (isSlowStreamAbandon(text)) return 'crawl';
  if (/timeout|timed out|etimedout|deadline/.test(t)) return 'timeout';
  if (/\b401\b|\b403\b|unauthor|forbidden|invalid api key|authentication/.test(t)) return 'auth';
  if (/\b400\b|bad request|invalid request|schema/.test(t)) return 'bad-request';
  if (/\b5\d\d\b|internal server|service unavailable|overloaded|bad gateway/.test(t)) return 'server-error';
  if (/econnreset|enotfound|econnrefused|socket hang up|network/.test(t)) return 'network';
  if (/context length|too long|max tokens|token limit/.test(t)) return 'context-length';
  return `other: ${text.split('\n')[0].slice(0, 60)}`;
}

/**
 * Buckets that mean THE PROVIDER did not answer — nothing about the user's app caused them.
 *
 * `model-unavailable` and `auth` are deliberately EXCLUDED even though they are also not the user's
 * fault: those are OUR configuration being wrong, they never come right on a retry, and lumping them
 * in here would tell a user to "try again in a few minutes" about a ladder that will still be broken
 * tomorrow. They get their own, louder treatment.
 */
const DEGRADED_BUCKETS = new Set(['timeout', 'silent', 'crawl', 'rate-limit', 'server-error', 'network']);

/**
 * Buckets that mean OUR OWN REQUEST OR LADDER IS WRONG — they never come right on a retry.
 *
 * 🔴 THE COMMENT ABOVE PROMISED THESE "their own, louder treatment", AND FOR THE USER THERE WAS NONE
 * (build report 58fe8254, 2026-09-15). One free build recorded `GLM: 279 bad-request` — every call to
 * the first rung of its ladder rejected with the same hard 400, because we asked a model that always
 * reasons to stop reasoning. `providerFailuresLookDegraded` correctly said "not degraded" (it is not
 * transient), `deadLadderRung` matches only `model-unavailable` so it said nothing — and the user was
 * shown **"Your app needs our strongest engine to finish cleanly. Add credits."**
 *
 * We asked someone for money because our own request was malformed. That is worse than the 2026-09-13
 * outage case this file already fixed, not better: an outage at least might have passed on a retry.
 *
 * `auth` is here for the same reason and had the identical hole; `model-unavailable` had an ADMIN line
 * and still reached the upsell. Explicit account funding failures belong here too: a 429 with no
 * balance is a billing condition, not a passing throttle.
 */
const OUR_CONFIGURATION_BUCKETS = new Set(['model-unavailable', 'auth', 'bad-request', 'billing']);

/**
 * Did this build fail because of OUR configuration rather than the engine's ability or the app's
 * difficulty? Reads the SAME recorded buckets the admin's report shows, so the two cannot disagree.
 *
 * ⚠️ Requires a REPEAT (≥ `minCount`), deliberately. A single 400 can be one odd prompt hitting one
 * rung's schema, and suppressing an honest outcome on one stray failure would be its own dishonesty.
 * A bucket that repeats is a rung that cannot work — which is the thing worth being loud about.
 * Explicit billing failures need no repeat: they name the account condition directly. PURE.
 */
export function providerFailuresLookMisconfigured(
  reasons: Record<string, string> | null | undefined,
  minCount = 3,
): boolean {
  const rows = Object.values(reasons ?? {});
  if (!rows.length) return false;
  return rows.some((row) => String(row)
    .split(',')
    .some((part) => {
      // Each part reads like " 279 bad-request" — the count and the bucket name.
      const m = /^\s*(\d+)\s+(.+?)\s*$/.exec(part);
      if (!m) return false;
      const n = Number(m[1]);
      // An explicit lack of funds is conclusive on the first occurrence. Retirement deliberately
      // prevents repeats, so requiring three would hide the account problem after fixing retries.
      return Number.isFinite(n) && n > 0 && (m[2] === 'billing' || n >= minCount) && OUR_CONFIGURATION_BUCKETS.has(m[2]);
    }));
}

// The workaround codes ("we went around it", not "we fixed it") live in `src/lib/healIssue.ts` beside
// the one definition of a heal, so the recorder's tally and the scorecard's breakdown read one list.

/**
 * 🔴 NARRATION IS NOT A FINDING — it is the engine REPEATING a sentence, never a measurement.
 *
 * ## The bug (autopsy 586295b7, 2026-09-20)
 *
 * A build the user stopped after 10 seconds — no model call, no file written, nothing healed —
 * reported **3 errors and 2 self-heals**. Both "heals" and two of the three "errors" were the same
 * two entries: `AGENT_NOTE` lines carrying NavBharatAI's OWN honest notices to the user,
 *
 *   "⚠️ I made your change, but I **could not** open your app to confirm it works this time."
 *   "🧾 I **could not** confirm your app running here, so you have been charged…"
 *
 * classified `severity: 'error'` because they contain the failure verb "could not", and counted as
 * heals because `recordNarration` sets `autoResolved: true` on every note it files (so a note is not
 * counted as an unresolved defect either).
 *
 * ## Why the fix is here and not in the classifier
 *
 * The classifier above has been patched FIVE times to be cleverer about which sentences are problems
 * — long prose, the project recap, benign compounds ("error boundary"), remediation intent, echoing
 * the user's own words. Each patch was right and each left the category error untouched: **whoever
 * said it, a repeated sentence is not a measurement of the build.** An `AGENT_STEP` is already `info`
 * and therefore already excluded; an `AGENT_NOTE` is the same thing said in a louder voice.
 *
 * So narration stays on the timeline — where it is often the clearest human signal of what went
 * wrong, and nothing is hidden — and stops moving the three numbers an autopsy actually reads.
 *
 * This is the FOURTH time this tally has been found counting something that is not a heal
 * (heartbeats; import observations; provider fallbacks; now our own notices), and the third fix of
 * the same shape: counted by CODE, so a new call site cannot forget to declare itself honestly.
 */
// NARRATION_CODES lives in `src/lib/healIssue.ts` (one list for the recorder and the scorecard).

/** True when this entry is the engine repeating a sentence rather than reporting a measurement. PURE. */
export function isNarrationEntry(i: { code?: string }): boolean {
  return isNarrationIssue(i);
}

/**
 * Did THIS build fail because the engine could not answer, rather than because the app was hard?
 *
 * 🔴 WHY THIS IS A PREDICATE AND NOT A GUESS (admin report 2026-09-13). A free build produced zero
 * files after 4 min 18 s and the user was shown "Your app needs our strongest engine to finish
 * cleanly. Add credits." The engine was never the problem: the model's answer was CORRECT and
 * arrived — 178 seconds late, because the providers were degraded (3 timeouts on one, 7 rate-limits
 * out of 8 on the other). Asking that user for money was charging them for our own outage.
 *
 * The evidence was already here the whole time: `recordProviderFailure` has been bucketing every
 * failure by cause since 2026-09-01. Nothing had ever asked it this question.
 *
 * Reads the RECORDED buckets, so it cannot disagree with the report the admin is looking at. PURE.
 */
export function providerFailuresLookDegraded(
  reasons: Record<string, string> | null | undefined,
): boolean {
  const rows = Object.values(reasons ?? {});
  if (!rows.length) return false;
  // One bucket string per provider, e.g. "7 rate-limit, 1 timeout".
  return rows.some((row) => String(row)
    .split(',')
    .map((part) => part.trim().replace(/^\d+\s*/, ''))
    .some((bucket) => DEGRADED_BUCKETS.has(bucket)));
}

/**
 * Does the recorded breakdown contain at least one output-budget failure? PURE.
 *
 * One matching bucket is enough to surface output-starvation evidence and suppress a capability
 * upsell. This existential check does not establish that every rung answered, that every authorised
 * token was consumed, or that starvation was the sole cause of the build's result. Other failures
 * can coexist in the breakdown, and another call or engine may behave differently.
 *
 * Reads only the RECORDED buckets; it does not inspect usage, timing or the complete provider chain.
 */
export function buildStarvedItsOutputBudget(
  reasons: Record<string, string> | null | undefined,
): boolean {
  return Object.values(reasons ?? {}).some((row) => String(row)
    .split(',')
    .map((part) => part.trim().replace(/^\d+\s*/, ''))
    .includes('output-budget'));
}

/**
 * A ladder rung that CANNOT work on this account, spotted from the failure buckets.
 *
 * `model-unavailable` is different in kind from every other bucket: a rate-limit passes, a timeout
 * passes, a server error passes — this one never will, because the id is wrong, retired, or not on the
 * plan the key belongs to. So it is not a provider problem to ride out; it is OUR configuration
 * naming a model that does not answer, and every call pays a wasted round-trip for it until someone
 * changes the ladder.
 *
 * Returns the admin-facing line, or '' when there is nothing to say. PURE.
 *
 * ⚠️ Reports the MODEL ID from the provider's own message when it can be recovered, because "KIMI is
 * failing" sends someone to look at the provider's status page, and the truth is that one rung of our
 * own list is wrong. The distinction is the entire value of the finding.
 */
export function deadLadderRung(breakdown: Record<string, string>): string {
  const dead: string[] = [];
  for (const [provider, line] of Object.entries(breakdown ?? {})) {
    const m = /(\d+)\s+model-unavailable/.exec(String(line));
    if (!m) continue;
    const n = Number(m[1]);
    if (!Number.isFinite(n) || n <= 0) continue;
    dead.push(`${provider} × ${n}`);
  }
  if (dead.length === 0) return '';
  return `A model in the fallback ladder is UNREACHABLE on this account and failed every time it was tried (${dead.join(', ')}). `
    + 'This is not a provider outage — it is a configuration defect: each attempt burns a wasted request before falling through '
    + 'to the next rung, on every build, until the ladder is corrected. Check the model ids against the provider\'s live model list.';
}

/** True when a finding is advisory-only and must never become the build's rootCause. Pure. */
export function isNeverRootCause(code: string): boolean {
  const c = String(code ?? '');
  if (NEVER_ROOT_CAUSE.has(c)) return true;
  return NEVER_ROOT_CAUSE_FAMILIES.some((prefix) => c.startsWith(prefix));
}

/**
 * The identity of a command for "did this same thing later succeed?" — the first line, trimmed and
 * capped exactly as the SANDBOX_CMD_FAILED message renders it, so an issue message and a recorded
 * command compare equal without re-parsing either. PURE.
 */
/** A whole-project TypeScript check: `tsc --noEmit` (any path to tsc, vue-tsc too) or the project's typecheck script. PURE. */
export function isTypecheckCommand(command: string): boolean {
  return /(?:^|[\s/&;|])(?:vue-)?tsc\b[^|;&]*--noEmit\b|\bnpm\s+run\s+(?:typecheck|type-check|tsc)\b/.test(String(command ?? ''));
}

export function commandKey(commandOrMessage: string): string {
  const raw = (commandOrMessage || '').trim();
  // Issue messages render as `$ <command> → exit N (Ms)`; recorded commands are the bare command.
  const m = /^\$\s+([\s\S]*?)\s+→\s+/.exec(raw);
  return (m ? m[1] : raw).split('\n')[0].trim().slice(0, 120);
}

/**
 * Commands that ran CLEAN at least once — the strongest evidence that a failure of the same command
 * was genuinely recovered rather than merely outlived by a build that succeeded anyway. PURE.
 */
export function recoveredCommands(
  commands: ReadonlyArray<{ command: string; exitCode: number | null }>,
): Set<string> {
  const ok = new Set<string>();
  for (const c of commands) if (c?.exitCode === 0) ok.add(commandKey(c.command));
  return ok;
}

/**
 * Did a failed command leave a CONSEQUENCE that outlived it? PURE.
 *
 * This is the discriminator between the two real cases, and both must keep working:
 *  • PaisaTrack (2026-07-21): `npx tsc --noEmit` failed twice, the agent then FIXED the code and the
 *    build succeeded without ever re-running tsc. Nothing in the run says the problem survived, so
 *    the build's success genuinely supersedes it — forgiving it is what stops a passing build from
 *    reporting phantom "unresolved" failures.
 *  • Mitrify (2026-08-09): `npm run db:push` failed, and the run ALSO carries two still-unresolved
 *    problems that name that very command — the tables were never created. Forgiving it stamped a
 *    permanent failure as the build's one "self-heal".
 * So: a failure is only forgiven when NOTHING unresolved in the same run is about it. Evidence, not
 * an alibi. Deliberately conservative — with no surviving problem mentioning the command, behaviour
 * is exactly as before.
 */
export function failureHasSurvivingConsequence(
  commandText: string,
  issues: ReadonlyArray<{ code: string; message: string; autoResolved: boolean; observation?: boolean }>,
): boolean {
  const key = commandKey(commandText);
  if (!key) return false;
  return issues.some((i) =>
    !i.autoResolved
    && i.observation !== true
    && !isRecoverableOnSuccess(i.code)   // another transient is not a consequence
    // AN ADVISORY THAT *RECOMMENDS* A COMMAND IS NOT EVIDENCE THAT THE COMMAND'S FAILURE SURVIVED
    // (build 5b4f9b63). `npm audit fix` exited 1, and the DEPENDENCY_VULNERABILITIES advisory happens
    // to contain the sentence "Running `npm audit fix` applies the compatible fixes" — so the substring
    // test read the RECOMMENDATION as the CONSEQUENCE, refused to forgive the failure, and made
    // "$ npm audit fix → exit 1 (14s)" the headline root cause of a build whose real problem was that
    // it never built anything. An advisory is a note about the project; it is a consequence of nothing.
    && !isNeverRootCause(i.code)
    && typeof i.message === 'string'
    && i.message.includes(key));
}

/**
 * The model label the report should LEAD with: what actually delivered, not what was planned.
 *
 * ROOT CAUSE (autopsy 2026-07-27, buildId d1623410): the report's `model` came from the router's
 * intent at build start and was never reconciled with reality, so a weak-tier build that ran entirely
 * on kimi-k2.5 (`noClaude: true`, `builtBy: "KIMI"`, 8/8 KIMI turns) reported `claude-sonnet-4-6`.
 * An admin diagnostic that names a model which never executed is worse than no label at all — it
 * misdirects exactly the person debugging routing.
 *
 * Uses the LAST successful call's model (the one that actually produced the delivered result). Falls
 * back to the planned label when nothing ran, so a build that died before its first call still reports
 * something meaningful rather than blank. PURE + tested.
 */
export function honestModelLabel(
  plannedModel: string | undefined,
  llmCalls: ReadonlyArray<{ model?: string; ok?: boolean }>,
): string | undefined {
  for (let i = llmCalls.length - 1; i >= 0; i--) {
    const c = llmCalls[i];
    if (c?.ok !== false && typeof c?.model === 'string' && c.model) return c.model;
  }
  return plannedModel;
}

/**
 * PRE-EXISTING-CODE OBSERVATIONS on an IMPORT/SURVEY turn — advisory, never "our unresolved defect".
 *
 * ROOT CAUSE (mitrify import autopsy 2026-07-27, buildId 321f4f6c): a survey-only turn ("Import this app
 * … Do not change any files yet") finished `ok: true` yet reported **14 unresolved problems**, and named
 * `"@hookform/resolvers" is declared … but no project file imports it` as the build's **rootCause**. Both
 * claims were false, for two independent reasons:
 *
 *  1. WE DID NOT CAUSE THEM. Every one was an observation about the user's OWN pre-existing repository.
 *     A build's `unresolved`/`rootCause` must describe what OUR engine failed to do, not tidiness hints
 *     about code we were asked only to read.
 *  2. THEY WERE COMPUTED FROM A KNOWINGLY PARTIAL FILE SET. The import itself reported 316 files in the
 *     repo, of which 165 source files landed (binaries/oversize dropped by design). "No project file
 *     imports it" is unprovable when half the project was never in the map — and indeed `date-fns`,
 *     `next-themes` and `framer-motion` are standard shadcn/ui dependencies that a complete scan would
 *     have found used. The analyzer asserted certainty its input could not support.
 *
 * So on an import turn these findings are recorded as ADVISORY (autoResolved) with wording that states
 * both caveats honestly. They still appear in the report — we hide nothing — they simply stop being
 * counted as our unresolved failures or promoted to rootCause. On a real build/edit turn (where the map
 * IS the app we just wrote) nothing changes. PURE + tested.
 */
/**
 * WHY a finding is about code we did not write. `null` means we DID write it, so it is ours to own.
 *
 * 🔴 THE TRIGGER WAS TOO NARROW, AND THAT IS THE WHOLE BUG (autopsy 586295b7, 2026-09-20). The
 * machinery below has existed since the mitrify autopsy and was keyed on ONE way of not having
 * written the code: an import turn. A build the user STOPPED after ten seconds — zero files written —
 * is another, and on that build an accessibility warning about the user's own `src/App.tsx` was
 * filed as one of FOUR "unresolved problems". Not one of the four was a defect of that build.
 *
 * The honest question was never "is this an import turn?" It is **"did we write this code?"**, and an
 * import is one answer out of several. Same shape as the other three findings in that autopsy: a fact
 * with more cases than the single case the code tests for.
 */
export type UntouchedCodeReason = 'import' | 'no-writes';

/**
 * Record a finding about code THIS TURN did not write, honestly — see `UntouchedCodeReason`.
 *
 * `autoResolved: true` keeps it out of the "problems we still owe" bucket; `observation: true` keeps
 * it out of the SELF-HEAL bucket too, so neither count lies about what v5.0 actually did. PURE.
 */
export function findingAboutUntouchedCode(
  reason: UntouchedCodeReason | null,
  message: string,
): { autoResolved: boolean; observation?: boolean; message: string } {
  if (!reason) return { autoResolved: false, message };
  // The import caveat is specific and must NOT be attached to the other case: on a zero-write turn the
  // file map is the real project, not a knowingly partial one, so claiming it "may not be accurate"
  // would be a different untruth in the opposite direction.
  const lead = reason === 'import'
    ? '[observation about your existing code — nothing was changed]'
    : '[observation about your existing code — this turn changed nothing]';
  const caveat = reason === 'import'
    ? ' (Noted from the files that were imported; if part of the repo was too large to import, this may not be accurate.)'
    : '';
  return { autoResolved: true, observation: true, message: `${lead} ${message}${caveat}` };
}

/** The import case, kept as its own name because that is how the mitrify autopsy's tests ask for it. */
export function importTurnObservation(
  isImportTurn: boolean,
  message: string,
): { autoResolved: boolean; observation?: boolean; message: string } {
  return findingAboutUntouchedCode(isImportTurn ? 'import' : null, message);
}

/** What the user was actually PROMISED at t=0, kept so the ending can be measured against it. */
export interface EtaPromise {
  /** The midpoint the estimator produced, in ms. */
  estimateMs: number;
  /** The band the user was shown, in ms. */
  lowMs: number;
  highMs: number;
  /** True when the figure was backed by this workspace's own past builds (see etaEvidence.ts). */
  evidenced: boolean;
  /** The exact sentence the user saw, so the report can never claim a promise that was not made. */
  shown?: string;
  /**
   * Which slice of builds the estimate was asked to learn from (`etaTaskKey`: 'scaffold', 'game', 'complex_app',
   * …), and whose builds actually taught it. Carried so the ETA's accuracy can be measured PER KIND — "is the
   * band wrong for template builds?" was unanswerable while the promise named no kind (autopsy 303e8a6f).
   */
  key?: string;
  source?: 'workspace' | 'platform' | 'heuristic';
}

/** How the promise held up. `ratio` is actual ÷ midpoint; `overBandBy` is 0 when it landed inside. */
export interface EtaAccuracy {
  promisedMs: number;
  lowMs: number;
  highMs: number;
  actualMs: number;
  ratio: number;
  withinBand: boolean;
  evidenced: boolean;
  line: string;
  /**
   * True when a non-delivery stop occurs at or before the band's upper bound. Its elapsed time cannot
   * certify completion inside the band, and its ratio must not be counted as an accurate delivery.
   */
  untested?: boolean;
  /** The promise's slice and source (see EtaPromise) — absent on reports written before 2026-10-12. */
  key?: string;
  source?: 'workspace' | 'platform' | 'heuristic';
}

/**
 * Canonical non-delivery stops. Keep the abort producer's class rather than a second list: omitting
 * FUTILE credited report 78e7e226's empty ten-minute run as an accurate delivery. Advisory-cap and
 * unknown-code measurement policy is unchanged. Past the upper bound, elapsed time still proves a miss.
 */
export const ETA_UNTESTED_OUTCOMES: ReadonlySet<string> = new Set([
  ...Object.values(ABORT_OUTCOME_CODES),
  'OUTCOME_INITIAL_DECLINED', // a preserved answer is not completed app delivery
  'OUTCOME_FINALIZATION_FAILED', // neither is a failure while settling that answer
  // Infrastructure stops are also not completed delivery. A setup refusal in
  // under a second was scored as "UNDER the band" against a several-minute
  // opening estimate (BR1986). Past the upper bound, elapsed time still proves a miss.
  'OUTCOME_SANDBOX_UNAVAILABLE',
  'OUTCOME_ENGINE_UNAVAILABLE',
  'OUTCOME_ENGINE_TIMEOUT',
]);

/**
 * MEASURE THE PROMISE AGAINST THE CLOCK — the half that was missing (open root cause #6, 2026-09-17).
 *
 * 🔴 WHY IT EXISTS. A build report carried `ETA ~2–4 min` and, in the SAME document, a `startedAt`
 * and an `endedAt` 16.7 minutes apart. Both facts were recorded; nothing ever put them side by side.
 * So every autopsy that wanted to know whether the estimate holds had to do the arithmetic by hand,
 * and the admin's panels could not count ETA accuracy at all — the one number that says whether the
 * ETA work of 2026-08-11 and 2026-09-14 actually landed.
 *
 * This is rule 5's honesty step applied to our own promise: the report already knew, and did not say.
 *
 * ⚠️ IT IS A MEASUREMENT, NOT A DEFECT, and it is deliberately NOT recorded as an issue. A missed
 * estimate is not a fault of the user's app, and this repo has repeatedly watched a measurement
 * recorded as a warning become the headline `rootCause` of a successful build — `POST_ANSWER_TIMING`
 * and `TIME_TO_FIRST_CALL` are both in NEVER_ROOT_CAUSE for exactly that. Recording it as a derived
 * field keeps it out of `counts`, out of the cause pick, and out of the user's bill.
 *
 * ⚠️ AND AN UNEVIDENCED ESTIMATE IS SAID TO BE ONE. Since 2026-09-14 a build with no history shows
 * the user a PHASE, not a number, so scoring its hidden midpoint as a broken promise would invent a
 * promise nobody made. The ratio is still computed — it is what teaches the estimator — but the line
 * says plainly that no figure was shown.
 *
 * PURE. Returns null when there was no estimate or no usable clock, which is the side that makes no
 * claim rather than the side that makes one.
 */
export function etaAccuracy(
  promise: EtaPromise | null | undefined,
  startedAt: number | null | undefined,
  endedAt: number | null | undefined,
  outcomeCode: string = '',
  userWaitMs: number = 0,
): EtaAccuracy | null {
  const judged = judgeEtaPromise(promise, startedAt, endedAt, outcomeCode, userWaitMs);
  if (!judged) return null;
  // The kind rides along, so accuracy can be read per slice (autopsy 303e8a6f).
  return {
    ...judged,
    ...(typeof promise?.key === 'string' && promise.key ? { key: promise.key } : {}),
    ...(promise?.source ? { source: promise.source } : {}),
  };
}

function judgeEtaPromise(
  promise: EtaPromise | null | undefined,
  startedAt: number | null | undefined,
  endedAt: number | null | undefined,
  outcomeCode: string,
  userWaitMs: number,
): EtaAccuracy | null {
  const promisedMs = Number(promise?.estimateMs);
  const a = Number(startedAt);
  const b = Number(endedAt);
  if (!Number.isFinite(promisedMs) || promisedMs <= 0) return null;
  if (!Number.isFinite(a) || !Number.isFinite(b) || b <= a) return null;
  // The user's thinking time is not build time (autopsy 1219c639) — see `addUserWait`.
  const waited = Number.isFinite(Number(userWaitMs)) && Number(userWaitMs) > 0 ? Math.min(Number(userWaitMs), b - a) : 0;
  const actualMs = Math.max(1, b - a - waited);
  const lowMs = Number.isFinite(Number(promise?.lowMs)) ? Number(promise?.lowMs) : promisedMs;
  const highMs = Number.isFinite(Number(promise?.highMs)) ? Number(promise?.highMs) : promisedMs;
  const ratio = actualMs / promisedMs;
  const withinBand = actualMs >= lowMs && actualMs <= highMs;
  const mins = (ms: number) => `${(ms / 60000).toFixed(1)} min`;
  const evidenced = promise?.evidenced === true;
  const band = `${mins(lowMs)}–${mins(highMs)}`;
  const waitNote = waited >= 1000 ? ` (not counting ${mins(waited)} spent waiting for the user's answer)` : '';
  const head = evidenced
    ? `The user was shown ${band} (midpoint ${mins(promisedMs)})`
    : /rough estimate/i.test(String(promise?.shown ?? ''))
      // Admin 2026-09-26: an unevidenced estimate is SHOWN, labelled a guess (etaEvidence.ts).
      ? `The user was shown a ROUGH ESTIMATE, labelled a guess (unevidenced): ${band} (midpoint ${mins(promisedMs)})`
      : `No figure was shown to the user (unevidenced — they saw the PHASE). The estimator's own midpoint was ${mins(promisedMs)}, band ${band}`;
  // A stop anywhere inside the inclusive band measured interruption, never completed delivery.
  // AFTER the upper bound, the elapsed lower bound still proves the completion estimate was too low.
  const cutShort = ETA_UNTESTED_OUTCOMES.has(outcomeCode);
  if (cutShort && actualMs <= highMs) {
    return {
      promisedMs, lowMs, highMs, actualMs, ratio, withinBand, evidenced, untested: true,
      line: `${head}; the build was cut short (${outcomeCode}) at ${mins(actualMs)}${waitNote}, without completing, so it does not test completion time.`,
    };
  }
  const verdict = cutShort
    ? `the build was cut short (${outcomeCode}) at ${mins(actualMs)} — already OVER the band before completion (${ratio.toFixed(1)}× the midpoint)`
    : withinBand
    ? 'the build landed INSIDE that band'
    : `the build took ${mins(actualMs)} — ${ratio.toFixed(1)}× the midpoint and ${actualMs > highMs ? 'OVER' : 'UNDER'} the band`;
  return { promisedMs, lowMs, highMs, actualMs, ratio, withinBand, evidenced, line: `${head}; ${verdict}${waitNote}.` };
}

/** The text with its double-quoted, curly-quoted and back-ticked spans removed — what the writer says, not what it quotes. PURE. */
export function withoutQuotedSpans(text: string): string {
  return String(text ?? '').replace(/"[^"\n]{1,200}"|“[^”\n]{1,200}”|`[^`\n]{1,200}`/g, ' ');
}

/**
 * The build's own verdict CODE — the last `OUTCOME_*` issue it recorded, or '' when it recorded none.
 *
 * `deriveRootCause` already finds this issue and returns its MESSAGE, which is prose meant for a human.
 * The failure ledger needs the code instead: a machine fact that classifies without anyone regexing a
 * sentence we wrote ourselves. Same lookup, same "last one wins" rule, so the two can never disagree
 * about which outcome was final. PURE.
 */
export function outcomeCodeOf(
  issues: ReadonlyArray<{ code: string }> | null | undefined,
): string {
  const last = [...(issues ?? [])].reverse().find((i) => typeof i?.code === 'string' && i.code.startsWith('OUTCOME_'));
  return last?.code ?? '';
}

/**
 * Did the USER stop this build?
 *
 * 🔴 ROOT CAUSE (autopsy 2b0a3ed5, 2026-09-17). A user pressed Stop 66 seconds into a calculator
 * build. The report's `rootCause` read *"Build did not succeed, but no specific error was
 * captured."* — while the same document carried `USER_STOPPED_BUILD` and `CANCELLED_BUILD_CHARGED`
 * in its own timeline, and the summary the user saw said "Stopped, as you asked."
 *
 * "No specific error was captured" is the sentence that sends the next autopsy hunting a bug. Here
 * there is no bug: the reason is fully recorded, two lines away, and was simply never asked for.
 *
 * 🔑 READ OFF THE TIMELINE, exactly like `toolWasUsed`, so it cannot drift from what the report
 * shows. A new flag threaded through every ending path is a flag some future ending path forgets —
 * which is the hole `endedWithoutOutcome` already exists to plug, one level down.
 *
 * ⚠️ `USER_STOPPED_BUILD` is recorded for an ENGINE-initiated stop too, and its message says which.
 * Only the user's own doing counts here: filing a platform stop under "the user abandoned it" is the
 * misattribution `isUserInitiated` was written to prevent, and it would quietly distort every
 * quality metric built on these reports.
 */
/**
 * Was this build STOPPED at all — whoever pressed it?
 *
 * The sibling of `stoppedByUser` below, and the distinction is not pedantry. That one answers *"is it
 * FAIR to say the user stopped this?"* and deliberately excludes the case where the engine stopped a
 * build working on a prompt NavBharatAI itself composed. This one answers *"did this build reach the
 * point of having a capability to judge?"* — and the answer is no either way, which is what the
 * empty-build explanation needs before it may blame an engine, a wallet or our own configuration.
 *
 * PURE. Reads the timeline the report itself prints, so it cannot drift from what an admin sees.
 */
export function buildWasStopped(issues: readonly BuildIssue[] | null | undefined): boolean {
  if (!Array.isArray(issues)) return false;
  return issues.some((i) => i?.code === 'USER_STOPPED_BUILD' || i?.code === ENGINE_STOP_CODE);
}

/**
 * The code for a stop the ENGINE made while working on a request NavBharatAI itself composed (failedbr #1334, 2026-11-20).
 * It used to be filed as USER_STOPPED_BUILD with the message "…not by the user" — a code that contradicted its own line,
 * and a reader (`stoppedByUser`) that had to tell the two apart by matching our prose. `buildWasStopped` counts both;
 * `stoppedByUser` counts only the user's. Legacy records keep their message check below.
 */
export const ENGINE_STOP_CODE = 'ENGINE_STOPPED_BUILD' as const;

/**
 * How old an in-flight tool may be, when the wall-clock cap fires, and still count as "cut off by the cap" rather than
 * "what the build hung on" (Q-3788). A minute: longer than an ordinary command, a preview update or a browser look
 * takes, and far shorter than the multi-minute hangs STUCK_TOOL exists to name.
 */
export const CAP_CUT_MAX_SECS = 60;

export function stoppedByUser(issues: readonly BuildIssue[] | null | undefined): boolean {
  if (!Array.isArray(issues)) return false;
  return issues.some((i) => {
    if (typeof i?.message !== 'string') return false;
    if (i.code === 'USER_STOPPED_BUILD') return !i.message.includes('not by the user');
    // The outcome the abort funnel records for the user's own stop (abortOutcome.ts, 2026-09-18) — a
    // platform-composed stop is recorded under OUTCOME_STOPPED instead, so this code IS the user.
    if (i.code === 'OUTCOME_USER_STOPPED') return true;
    // 🔴 THE SAME FACT UNDER A SECOND CODE, AND THIS READER KNEW ONLY ONE (report cc8c9075).
    //
    // `USER_STOPPED_BUILD` is written by the /stop ROUTE — a separate request, against a different
    // in-flight diag, and on that report it never landed. `CANCELLED_BUILD_CHARGED` is written by the
    // BUILD'S OWN settle path from `abortCauseOf(signal)`, and `decideCancelledBuildBill` returns
    // `applies: true` for NOTHING except `abortCause === 'user-stop'` — so its presence is proof, from
    // the one actor that cannot be wrong about it.
    //
    // The cost of not reading it: that build's rootCause read *"why it failed is not known from this
    // report"* while the same document carried the engine's own sentence, *"user stopped the build …
    // charged half the work done"*, and the user-facing summary said *"Stopped, as you asked."* Three
    // statements of the stop, and the field an autopsy reads first said the cause was unknown — which
    // sends the next session hunting a failure that never happened.
    return i.code === 'CANCELLED_BUILD_CHARGED';
  });
}

/**
 * The SEVERITY the build's last `OUTCOME_*` was recorded at, or null when it recorded none.
 *
 * Sits beside `outcomeCodeOf` because the two are only useful together: one code can carry opposite
 * meanings (`OUTCOME_STOPPED` at `warning` is the advisory cap on an app that WAS built; at `error`
 * it is a build that never converged). A reader given the code alone cannot tell those apart, which
 * is exactly how a successful build came to be filed as "incomplete". PURE.
 */
export function severityOfOutcome(
  issues: ReadonlyArray<{ code: string; severity?: string }> | null | undefined,
): string | null {
  const last = [...(issues ?? [])].reverse().find((i) => typeof i?.code === 'string' && i.code.startsWith('OUTCOME_'));
  return last && typeof last.severity === 'string' ? last.severity : null;
}

/**
 * DID ANYONE ACTUALLY SEE THIS APP RUN? — the one fact that separates "the engine failed" from "we
 * told the user it failed while their app worked". PURE.
 *
 * 🔴 WHY IT IS NEEDED (admin 2026-09-17, the 40.8% panel). This repo has TWICE shipped a verdict that
 * called a working app broken: autopsy 697b38ee (a build that typechecked, built, rendered and passed
 * its own Playwright suite told the user *"The build produced no files"*) and autopsy 4efab9d7 (a
 * provider timeout counted as an app blocker → release gate RED → "working app or free" → ₹0). Both
 * were fixed forward, but every record written BEFORE those fixes keeps its old verdict — and those
 * records are what the failure panel reads today. Without this, a failure rate cannot be told apart
 * from a mislabelling rate.
 *
 * ⚠️ RUNTIME EVIDENCE ONLY. A clean typecheck or a green unit suite proves the CODE is fine and says
 * nothing about whether anything rendered, which is the distinction `deliveryProof.ts` was built on.
 *
 * 🔴 **CORRECTED 2026-09-21, AND THE CORRECTION IS THE POINT.** This paragraph used to read *"ONLY
 * BROWSER-CONFIRMED EVIDENCE COUNTS, deliberately. `GREEN_GUARD_SAVE` is recorded only after the app
 * was opened in a real browser and seen rendering"*. **The code does not honour that sentence.**
 * `GREEN_GUARD_SAVE` is written from `previewGreen`, and both of that flag's producers set it on
 * `verdict.rendered` alone — the `shot.source === 'browser'` test three lines below each of them
 * guards the green-freeze latch and `markAppRendered`, NOT the flag. So a curl capture's empty-shell
 * "render" reaches this function, and `PREVIEW_PUBLISHED` is weaker still: an address that is
 * listening is not an app that painted.
 *
 * The two weak codes are KEPT rather than quietly removed, because this feeds the admin's
 * failure-vs-mislabelling panel and dropping them would move that number on my own judgement. What is
 * fixed here is the SENTENCE (it no longer claims a strength the code lacks) and the gap: every code
 * in `RENDER_PROVEN_CODES` now answers too — genuinely browser-only proofs, `IN_BUILD_GREEN` among
 * them, which no reader in the engine read at all. That can only ADD true positives.
 */
export function appWasSeenRunning(
  issues: ReadonlyArray<{ code: string; severity?: string | null }> | null | undefined,
): boolean {
  const list = issues ?? [];
  if (renderProvenByAnyActor(list)) return true;   // the strong, browser-only half — renderProof.ts
  return list.some((i) => i?.code === 'GREEN_GUARD_SAVE' || i?.code === 'PREVIEW_PUBLISHED');
}

/**
 * The unresolved items a build recorded that could NEVER have named its cause — and the honest
 * sentence that says so. Returns null when there are none. PURE.
 *
 * 🔴 WHY IT IS SHARED (autopsy fdd59ef8, 2026-09-17, second half). That report carried
 * `counts.unresolved: 2` while its verdict announced there were none. The fix was written INLINE in
 * the one branch the report happened to hit — a build that did NOT succeed — and the sibling branch
 * one line below, the one a SUCCESSFUL build reaches, kept the same false sentence verbatim:
 * `'Build completed successfully with no problems recorded.'`
 *
 * That sibling is the common case, not the rare one. `DESIGN_CONSISTENCY`, `RELEASE_GATE`,
 * `TIME_TO_FIRST_CALL` and `DEPENDENCY_VULNERABILITIES` are all recorded unresolved and all in
 * NEVER_ROOT_CAUSE, so nearly every green build ends with a non-zero unresolved count and a verdict
 * claiming zero. A reader who trusts the sentence stops looking for findings that are sitting right
 * there in the same document.
 *
 * ⚠️ THE ITEMS ARE COUNTED THROUGH THE CALLER'S OWN `excluded` PREDICATE, not re-derived here. An
 * item is ineligible for several different reasons (an advisory, the gate's own summary, a dead
 * sandbox, a transient the build recovered from), and a private copy of that rule is how the two
 * halves of one verdict drift apart — which is the defect being fixed, one level up.
 *
 * ⚠️ `observation !== true` matches `counts.unresolved`'s own rule. An observation about the user's
 * pre-existing code is neither ours nor unresolved, and counting it here would make this sentence
 * contradict the header in the opposite direction.
 */
export function ineligibleUnresolvedNote(
  issues: readonly BuildIssue[],
  excluded: (i: BuildIssue) => boolean,
): string | null {
  const items = issues.filter(
    (i) => i.severity !== 'info' && i.autoResolved === false && i.observation !== true && excluded(i),
  );
  if (items.length === 0) return null;
  const codes = [...new Set(items.map((i) => i.code))];
  // The CODES, not the hard-coded parenthetical the inline version carried ("a design/accessibility
  // advisory or the release-gate summary"). That phrasing was true of one report and goes stale the
  // moment a different advisory is the one recorded; naming what is actually there cannot.
  const shown = codes.slice(0, 5).join(', ');
  const more = codes.length > 5 ? `, +${codes.length - 5} more` : '';
  return `${items.length} unresolved item(s) WERE recorded (${shown}${more}), but none of them can name a cause `
    + '— each is an advisory, a summary of other findings, an infrastructure condition, or something this build recovered from';
}

export function deriveRootCause(input: {
  issues: readonly BuildIssue[];
  /** Provider callbacks arriving after the recorded ending remain telemetry, not a cause of that ending. */
  endedAt?: number;
  errors?: readonly CapturedError[];
  review?: string;
  ok?: boolean;
  /** The run's recorded commands — evidence for whether a failed one later succeeded. Optional. */
  commands?: ReadonlyArray<{ command: string; exitCode: number | null }>;
  /**
   * The report is being finalised and NO terminal event was ever recorded into it — no `done`, no
   * `finish()`, no `OUTCOME_*`. Set only by the serializer, which is the one caller that can tell this
   * apart from "the caller simply did not pass `ok`" (many do not, and they must keep today's answer).
   */
  endedWithoutOutcome?: boolean;
  /**
   * True when this build had NOT ended at the moment the report was taken — i.e. the user asked for the
   * report mid-build. See `STILL_RUNNING_WINDOW_MS` and the honesty note in `deriveRootCause`.
   */
  stillRunning?: boolean;
}): string | undefined {
  const { errors, review, ok } = input;
  // Reports 16cabab2/958c1b5d retained provider callbacks over an hour after their endedAt. Preserve
  // those calls and their cost in the report, but they cannot explain an earlier ending. Limit this
  // filter to provider events: terminal/stop backfills and billing bookkeeping may legitimately be
  // recorded after finish, and a live report has no end boundary at all.
  const endedAt = typeof input.endedAt === 'number' && Number.isFinite(input.endedAt) ? input.endedAt : undefined;
  const issues = endedAt === undefined ? input.issues
    : input.issues.filter((i) => !(i.phase === 'provider' && Number.isFinite(i.ts) && i.ts > endedAt));
  /**
   * 🔴 THE ADVISORY CAP IS NOT AN OUTCOME FOR THE APP (report af3a3f7f, 2026-09-17).
   *
   * A build that succeeded on every measure — rendered in a real browser, `vitest 6/6`, `PROD_BUILD_OK`,
   * `GREEN_GUARD_SAVE` — reported "Build outcome: STOPPED — the app was built; the post-build advisory
   * pass was cut short by its 2-minute cap" as its ROOT CAUSE. Nothing stopped: `ADVISORY_CAP_MS` is a
   * designed ceiling on optional post-build extras, so reaching it is the system working.
   *
   * ⚠️ AND SIMPLY SKIPPING IT WOULD HAVE TRADED ONE WRONG ANSWER FOR A WORSE ONE. This outcome pick
   * runs BEFORE every other guard, so falling through would hand the same successful build the most
   * severe remaining warning — which on that very report was `PROVIDER_FALLBACK: Provider GLM failed`.
   * That is exactly the provider-error-as-app-blocker class autopsy 4efab9d7 closed. So when the
   * advisory cap is the ONLY outcome of a SUCCESSFUL build, the honest answer is that there is NO root
   * cause: the app was built. A build that did NOT succeed still falls through as before, because we
   * owe it an explanation.
   */
  const outcomes = [...issues].reverse().filter((i) => i.code.startsWith('OUTCOME_'));
  const outcome = outcomes.find((i) => !isAdvisoryCapOutcome(i));
  if (outcome) return outcome.message;
  if (ok === true && outcomes.length > 0) return undefined;
  // A reviewer [CRITICAL] is the rootCause ONLY when the build did not succeed. On a SUCCESSFUL, rendered
  // build the app works and the reviewer's finding was OFFERED to the user, not applied (GREEN STOP /
  // REVIEW_SUGGESTED_NOT_APPLIED) — so promoting it to the build's rootCause reports a working app as
  // FAILING, the exact dishonesty rule 5 forbids. Real case (BENCHMARK #1 game evolution, 2026-08-12):
  // an admin-confirmed-correct game was headlined "Critical issue found by review: Missing Required
  // Features" while three of the reviewer's own four items were "PARTIAL" (present-but-different) on an
  // app that ran and rendered. The finding still appears in the report as a review suggestion; only its
  // promotion to the build's rootCause is withheld on success. `ok !== true` keeps a FAILED build
  // (ok:false — where a critical genuinely explains the failure) and a STILL-RUNNING build (ok undefined)
  // exactly as before; this can only ever make a successful build's verdict more honest. Sibling of the
  // already-closed "an advisory hint became the rootCause of a SUCCESSFUL build" class just below.
  if (review && ok !== true) {
    const m = review.match(/\[CRITICAL\]\s*([^\n]+)/);
    if (m) return `Critical issue found by review: ${m[1].trim()}`;
  }
  if (errors && errors.length > 0) return `Error: ${errors[0].message.split('\n')[0].slice(0, 300)}`;
  // Sandbox-unavailability is INFRA, never the app's fault — exclude it from the app-problem pick so a
  // dead sandbox can't masquerade as "tsc failed" (ShopSphere autopsy). It is surfaced honestly below.
  const isInfra = (i: BuildIssue): boolean => i.code === 'SANDBOX_UNAVAILABLE';
  // On a SUCCESSFUL build a recovered-transient (TOOL_ERROR / retry / non-zero sandbox probe) is NOT the
  // root cause — the build recovered from it (PaisaTrack "fix all error" autopsy 2026-07-21: an ok:true
  // build reported "Unterminated string in JSON" as its rootCause). Exclude those on ok:true.
  // …with the SAME evidence rule the back-fill uses (autopsy d6deaaf0): a failed command counts as
  // recovered only when that command later ran clean. Without `commands` the caller has no evidence
  // either way, so behaviour is exactly as before — this can only ever make the verdict more honest.
  const recovered = recoveredCommands(input.commands ?? []);
  const forgiven = (i: BuildIssue): boolean => i.code !== 'SANDBOX_CMD_FAILED'
    || recovered.has(commandKey(i.message))
    || !failureHasSurvivingConsequence(i.message, issues);
  const excluded = (i: BuildIssue): boolean => isInfra(i)
    // Advisory findings are excluded on EVERY outcome — a tidiness hint explains nothing, and on this
    // build it was both the rootCause and factually wrong.
    || isNeverRootCause(i.code)
    || (ok === true && isRecoverableOnSuccess(i.code) && forgiven(i));
  // Pick the TERMINAL cause, not merely the FIRST noisy one. An unresolved ERROR outranks an unresolved
  // WARNING even when the warning appears earlier in the timeline (EstateNest autopsy 2026-07-20: two
  // benign architect `read_file`-not-found WARNINGS — reading a file before it was written, build
  // continued fine — appeared before the real DB_UNREACHABLE ERROR that actually killed the build, and the
  // old first-match order blamed "useAuth.ts does not exist" instead of the database. Severity now leads
  // the pick so the report names the real killer.)
  const unresolved =
    issues.find((i) => i.severity === 'error' && !i.autoResolved && !excluded(i))
    ?? issues.find((i) => i.severity !== 'info' && !i.autoResolved && !excluded(i));
  // The autoResolved-INCLUSIVE fallbacks exist only to surface SOMETHING on a build that did NOT
  // succeed; a successful build must never report a recovered/auto-resolved item as its root cause.
  const resolvedOnly = unresolved ? undefined
    : (ok === true ? undefined : (issues.find((i) => i.severity === 'error' && !excluded(i))
      ?? issues.find((i) => i.severity !== 'info' && !excluded(i))));
  const problem = unresolved ?? resolvedOnly;
  /**
   * 🔎 THE SIBLING SWEEP (rule 3). EVERY branch below that is reached with no `problem` ends on a
   * clause asserting nothing unresolved was recorded — and each one is the fdd59ef8 contradiction
   * wearing different words. An INELIGIBLE item is still an UNRESOLVED item: it is counted in
   * `counts.unresolved`, printed in the report's own header, and merely barred from naming a cause.
   * Four branches carried that claim and the autopsy had fixed exactly one of them.
   */
  const nothingUnresolved = (plain: string): string => ineligibleUnresolvedNote(issues, excluded) ?? plain;
  /**
   * 🔴 A BUILD THAT NEVER RECORDED AN ENDING MUST NOT HAVE ONE INVENTED FOR IT (admin report 2026-09-10).
   *
   * `ok === undefined` means no terminal event ever reached this report — no `done`, no `finish()`, no
   * `OUTCOME_*`. The reported build ran 29m59s against a 30-minute cap and was exported with `ok`,
   * `summary` AND `endedAt` all absent, so the pick above named `$ npx vitest run → exit 1` as its root
   * cause: a test command that had ALREADY been fixed and re-run green four times, blamed for a build
   * it did not end.
   *
   * That is the same false attribution `finalizeOnDeadline` was written to stop (its own comment cites a
   * 35.8-minute build blamed on `npm audit fix`) — proving the hole is not in any one ending path but in
   * relying on EVERY ending path to remember. So the honesty is enforced here instead, at the one place
   * every report passes through: when nothing recorded an ending, say so, and demote the most severe
   * recorded issue to what it actually is — the worst thing SEEN, not the reason it stopped.
   *
   * The issue is still named, because it is the most useful thing we have; only the claim that it CAUSED
   * the ending is withdrawn. A build genuinely still running reads the same way, which is correct: we do
   * not know how it ends either.
   */
  /**
   * 🔴 "STILL RUNNING" AND "CUT OFF" ARE DIFFERENT SENTENCES, AND SAYING THE WRONG ONE SENDS THE READER
   * AFTER A PHANTOM (admin build report f04421ef, 2026-09-13).
   *
   * The reported build had no `endedAt`, its last recorded event was a command that SUCCEEDED nine
   * minutes in, and its last heartbeat read "in-flight: bash" — it was alive, and the admin had simply
   * pressed Report while it worked. The report nonetheless said *"This build ended without recording an
   * outcome (cut off before it could report one) — so the reason it stopped is NOT known"*, and a whole
   * autopsy went looking for a build that had stopped, when nothing had stopped at all.
   *
   * ⚠️ THIS WAS A KNOWN, ACCEPTED CONFLATION, WHICH IS WHY THE FIX IS HERE AND NOT A TWEAK. The branch
   * below carried the line *"A build genuinely still running reads the same way, which is correct: we do
   * not know how it ends either"*. It is correct that we do not know the ENDING. It is not correct to
   * announce an ending that has not happened: the first tells a reader to wait, the second tells them to
   * investigate.
   *
   * The discriminator is local and needs no new plumbing: a live build records a HEARTBEAT every minute,
   * so "no `endedAt` AND activity moments ago" is alive. The window is two heartbeats, so one missed
   * beat cannot flip a live build to "ended" — and it leans toward "still running" on purpose, because
   * being told to wait a moment for a build that had in fact stopped costs one re-read, while being told
   * it stopped when it had not costs an investigation of nothing.
   */
  if (input.stillRunning === true) {
    return problem
      ? `This build was STILL RUNNING when this report was taken — it has not ended, so there is no outcome yet and nothing has "stopped". The most severe issue recorded so far, which the build may still be working on: ${problem.message}`
      : `This build was STILL RUNNING when this report was taken — it has not ended, so there is no outcome yet, and ${nothingUnresolved('no unresolved issue has been recorded so far')}.`;
  }
  if (input.endedWithoutOutcome === true) {
    return problem
      ? `This build ended without recording an outcome (cut off before it could report one) — so the reason it stopped is NOT known. The most severe issue recorded before it stopped, which may or may not be related: ${problem.message}`
      : `This build ended without recording an outcome (cut off before it could report one) — the reason it stopped is not known, and ${nothingUnresolved('no unresolved issue was recorded either')}.`;
  }
  /**
   * 🔴 A BUILD THE USER STOPPED HAS A KNOWN CAUSE, AND IT IS NOT A DEFECT (autopsy 2b0a3ed5).
   *
   * Placed ABOVE every "worst thing seen" branch on purpose: when a person ends a build, that IS why
   * it ended, whatever else the timeline happens to contain. The most severe recorded issue is still
   * named — it is the most useful thing we have — but demoted to what it is, exactly as the
   * still-running branch above demotes it, rather than presented as the reason.
   *
   * ⚠️ `ok !== true` IS LOAD-BEARING, AND THE REASON IS ONE COMMIT OLD. #3004 landed the same day
   * because a build that SUCCEEDED on every measure was headlined "Build outcome: STOPPED". A user
   * can press Stop on a build that has already produced a working app; without this condition, this
   * branch would re-create that exact bug in a new place — reporting a stop as the root cause of a
   * successful build, and beating the `ok === true` guards further down to it.
   */
  if (ok !== true && stoppedByUser(issues)) {
    return problem
      ? `The USER stopped this build — that is why it ended, and no failure of the app or the engine is implied. The most severe thing recorded before the stop, which may be unrelated: ${problem.message}`
      : `The USER stopped this build — that is why it ended. Nothing failed, and ${nothingUnresolved('no unresolved problem was recorded')}.`;
  }
  /**
   * 🔴 AN ITEM WE OURSELVES MARKED RESOLVED MUST NOT BE PRESENTED AS THE CAUSE (autopsy fd021c64).
   *
   * `resolvedOnly` is reached only when the run recorded NOTHING unresolved, and the fallback then
   * reaches back for an `autoResolved: true` item so a failed build says something rather than
   * nothing. Naming it is right; naming it as the CAUSE is a claim that contradicts our own record —
   * `autoResolved: true` is this engine stating, in the same report, that the item is not an
   * outstanding defect.
   *
   * Adding `READINESS_WARNING` to NEVER_ROOT_CAUSE fixes the instance above. This fixes the CLASS:
   * every code recorded auto-resolved today, and every one added tomorrow, stops being able to
   * become a headline cause through this door. The item is still named — it is the most useful
   * thing the run has — with the causal claim withdrawn, exactly as the `endedWithoutOutcome` and
   * `stillRunning` branches above already do for the same reason.
   */
  if (problem && problem === resolvedOnly) {
    // 🔴 "NO unresolved problem was recorded" WAS FALSE, AND THE SAME DOCUMENT SAID SO (autopsy
    // fdd59ef8, 2026-09-17). That report carried `counts.unresolved: 2` — a DESIGN_CONSISTENCY
    // warning and the RELEASE_GATE summary — while this sentence announced there were none. Both are
    // in NEVER_ROOT_CAUSE, so they were never CANDIDATES; that is a different fact from not existing,
    // and conflating the two makes the report contradict its own header. A reader who trusts the
    // sentence stops looking for the two findings that are sitting right there.
    const note = nothingUnresolved('NO unresolved problem was recorded');
    return `This build did not succeed, but ${note} — so why it failed is not known from this report. The most severe thing seen, which the engine had already resolved and which may be unrelated: ${problem.message}`;
  }
  /**
   * 🔴 A SUCCESSFUL BUILD'S VERDICT MUST NOT READ AS A FAILURE, AND MUST NOT CLAIM A ZERO ITS OWN
   * HEADER CONTRADICTS. Both halves, because this one branch got them both wrong.
   *
   * HALF ONE — the count. See `ineligibleUnresolvedNote` above: the identical false sentence that
   * autopsy fdd59ef8 removed from the failure branch was left standing here, on the path almost every
   * green build takes.
   *
   * HALF TWO — the causal claim. `return problem.message` hands a bare finding to a field called
   * `rootCause`, which the admin report renders as "Root cause:". On a build that SUCCEEDED there is
   * no failure for anything to be the cause OF, so the app's own failing test suite came out reading
   * as the reason a working app had failed. That is the same dishonesty the `[CRITICAL]` guard above
   * and the PREVIEW_NOT_RENDERED / RELEASE_GATE entries in NEVER_ROOT_CAUSE were each written for,
   * arriving through the last door still open.
   *
   * ⚠️ AND THE FIX IS NOT TO HIDE THE ITEM — that was considered and rejected. Adding `TEST_SUITE`
   * to NEVER_ROOT_CAUSE would have silenced the single most useful finding on a build where
   * everything else is clean: a suite that RAN and failed is real evidence about the app, not an
   * advisory (its sibling `TEST_SUITE_UNVERIFIED` is in that set for the opposite reason — our
   * sandbox could not run it). So the item is still named in full, exactly as the `stillRunning`,
   * `endedWithoutOutcome` and `stoppedByUser` branches above already name theirs; only the claim
   * that it CAUSED something is withdrawn.
   *
   * 🔒 A build with nothing ineligible recorded keeps the old sentence byte-for-byte, so the common
   * genuinely-clean case is unchanged.
   */
  if (ok === true) {
    if (problem) {
      return 'This build SUCCEEDED, so nothing recorded here caused a failure. The most severe item still '
        + `unresolved against the app, which is worth reading but did not stop anything: ${problem.message}`;
    }
    const note = ineligibleUnresolvedNote(issues, excluded);
    if (note) return `Build completed successfully. ${note}.`;
    // 🔴 "NO PROBLEMS RECORDED" BESIDE FOUR RECORDED PROBLEMS (autopsy db07e0af). Every one of them was resolved
    // or advisory, so none was a CANDIDATE — the same "not a candidate ≠ does not exist" conflation the note
    // above was written for, in the last sentence still making it. The report's own `problems` list is what
    // the reader sees beside this line, so it uses the same eligibility rule: narration is not a finding.
    const listed = issues.filter(isReportProblem);
    if (listed.length === 0) return 'Build completed successfully with no problems recorded.';
    const named = (items: readonly BuildIssue[]) => {
      const codes = [...new Set(items.map((i) => i.code))];
      return codes.slice(0, 5).join(', ') + (codes.length > 5 ? `, +${codes.length - 5} more` : '');
    };
    const ours = listed.filter((i) => i.observation !== true);
    const observed = listed.filter((i) => i.observation === true);
    const parts = [
      ours.length > 0 ? `${ours.length} problem(s) were recorded along the way (${named(ours)}) — each was fixed during the build or is an advisory` : '',
      observed.length > 0 ? `${observed.length} observation(s) were made about code that was already there (${named(observed)})` : '',
    ].filter(Boolean);
    return `Build completed successfully, and nothing recorded is left open against the app. ${parts.join('; ')}. They are listed under problems.`;
  }
  if (problem) return problem.message;
  // No app-level problem was captured, but the sandbox went away mid-build → name the infra honestly
  // instead of the generic "no specific error" (which reads like the app silently failed).
  if (issues.some(isInfra)) {
    return 'The build sandbox became unavailable mid-build (reaped/expired/unreachable), so the app could not be finished or verified. This is an infrastructure condition, not a defect in the generated app.';
  }
  // 🔴 A QUESTION IS NOT A FAILURE WITH NO ERROR (failedbr #1619, #1564, #1537, 2026-11-20). "Make sure video", "Sell app"
  // and a native-Android JARVIS spec were each answered with a question to the user (TURN_ANSWERED_A_QUESTION) — no
  // build was attempted, so nothing failed — and the report said "Build did not succeed, but no specific error was
  // captured", which reads as a silent crash. The turn's own record says what it was.
  if (ok === false && issues.some((i) => i.code === 'TURN_ANSWERED_A_QUESTION')) {
    return 'This turn asked the user a question instead of building, so no build was attempted — it is waiting on their answer, not a failure.';
  }
  if (ok === false) return 'Build did not succeed, but no specific error was captured.';
  return undefined; // still running / nothing to report yet
}

/**
 * Format the provider-delivery split for the report, dominant provider first (e.g.
 * "GLM (18 turns), CLAUDE (2 turns)"). Returns null when nothing was recorded (e.g. the
 * non-agentic SimpleBuild/OneShot lanes). Pure + exported for testing.
 */
export function formatProviderDelivery(delivery?: Record<string, number>): string | null {
  if (!delivery) return null;
  const entries = Object.entries(delivery).filter(([, n]) => n > 0);
  if (entries.length === 0) return null;
  return entries
    .sort((a, b) => b[1] - a[1])
    .map(([name, n]) => `${name} (${n} turn${n === 1 ? '' : 's'})`)
    .join(', ');
}

/** The provider that drove the MOST delivered turns — "app kisne banaya". Ties keep first-seen. Pure. */
export function dominantDeliveryProvider(delivery: ReadonlyMap<string, number>): string | undefined {
  let best: string | undefined;
  let bestN = 0;
  for (const [name, n] of delivery) {
    if (n > bestN) { best = name; bestN = n; }
  }
  return best;
}

/** Render a report as a human/Claude-readable plain-text document (for the .txt download). */
/**
 * Which token numbers may this report show, and how must they be labelled?
 *
 * Three genuinely different states, and the old renderer collapsed all three into one:
 *   settled  — `providerTokens` is the reconciled, billed figure. No caveat.
 *   live     — the build is still running; `liveTokens` is what the ledger has attributed so far.
 *              Real numbers, an UNDER-count, and never the bill.
 *   unknown  — neither. The honest output is "tokens not recorded", NOT zeros.
 *
 * The third case is the one that caused the harm. `0 in · 0 out` is indistinguishable from a measured
 * zero, and it was read as one — by me, in an autopsy handed to the admin (report f04421ef).
 */
export function tokenUsageView(r: Pick<BuildDiagnosticsReport, 'providerTokens' | 'liveTokens' | 'liveCacheReadInputTokens' | 'cacheReadInputTokens'>): {
  state: 'settled' | 'live' | 'unknown';
  tokens?: Record<string, { inputTokens: number; outputTokens: number }>;
  cacheReadInputTokens?: number;
  /** Suffix for the section heading — empty when the numbers are final. */
  label: string;
  /** A line to print under the table, or null. */
  caveat: string | null;
} {
  const settled = r.providerTokens && Object.keys(r.providerTokens).length > 0 ? r.providerTokens : undefined;
  if (settled) {
    return { state: 'settled', tokens: settled, cacheReadInputTokens: r.cacheReadInputTokens, label: '', caveat: null };
  }
  const live = r.liveTokens && Object.keys(r.liveTokens).length > 0 ? r.liveTokens : undefined;
  if (live) {
    return {
      state: 'live',
      tokens: live,
      cacheReadInputTokens: r.liveCacheReadInputTokens,
      label: ' — LIVE, build not settled',
      caveat: 'These totals are a running count, not the bill: aux calls (plan/judge) are folded in only when the build settles, so the real figure is HIGHER.',
    };
  }
  return {
    state: 'unknown',
    label: ' — tokens not yet recorded',
    caveat: 'No token totals were written for this build. That is an absence of measurement, not a measured zero.',
  };
}

export function renderDiagnosticsText(r: BuildDiagnosticsReport): string {
  const lines: string[] = [];
  lines.push('NavBharatAI Pro — Build Diagnostics Report');
  lines.push('='.repeat(52));
  lines.push(`Prompt   : ${r.prompt ?? '(n/a)'}`);
  lines.push(`Framework: ${r.framework ?? '(n/a)'}`);
  lines.push(`Model    : ${r.model ?? '(n/a)'}`);
  if (r.manifest) lines.push(`Manifest : ${manifestSummaryLine(r.manifest)}`); // U-1 signed determinism-audit manifest
  // Which provider(s) actually drove the build turns — the real "kaun sa reply kis provider se aaya".
  const deliveredBy = formatProviderDelivery(r.providerDelivery);
  // Infrastructure cost sits beside the model cost, because "why is the E2B bill this size?" had no
  // answer in the product before. The idle split is the actionable part: a VM that outlived its build
  // is a reaper/idle problem, not a model problem.
  const sandboxLine = describeSandboxCost(
    r.sandboxCost ?? null,
    r.endedAt && r.startedAt ? Math.round((r.endedAt - r.startedAt) / 1000) : undefined, // epoch ms, not ISO
  );
  if (r.builtBy) lines.push(`Built by : ${r.builtBy}${deliveredBy ? ` — full split: ${deliveredBy}` : ''}`);
  else if (deliveredBy) lines.push(`Built by : ${deliveredBy}`);
  lines.push(sandboxLine);
  lines.push(`Outcome  : ${r.ok === undefined ? '(n/a)' : r.ok ? 'SUCCESS' : 'FAILED'}`);
  // PROVIDER USAGE + BILLING (admin 2026-07-11 / expanded 2026-07-12: "kitne token API call me
  // provider ne use kiya + user se kitna charge kiya") — the report answers, per provider: how many
  // API calls it drove and its input/output/total tokens; then how much the user was actually charged.
  // Joins providerDelivery (call counts) with providerTokens (in/out); 'other' = plan/judge/aux calls.
  const usage = tokenUsageView(r);
  const provNames = new Set<string>([
    ...Object.keys(usage.tokens ?? {}),
    ...Object.keys(r.providerDelivery ?? {}),
  ]);
  if (provNames.size > 0) {
    lines.push(`Provider usage (per provider — API calls · input · output · total tokens)${usage.label}:`);
    let totIn = 0, totOut = 0, totCalls = 0;
    const rows = [...provNames]
      .map((name) => {
        const calls = r.providerDelivery?.[name] ?? 0;
        const t = usage.tokens?.[name];
        return { name, calls, inTok: t?.inputTokens ?? 0, outTok: t?.outputTokens ?? 0, total: (t?.inputTokens ?? 0) + (t?.outputTokens ?? 0), known: !!t };
      })
      .sort((a, b) => (b.total - a.total) || (b.calls - a.calls));
    for (const row of rows) {
      totIn += row.inTok; totOut += row.outTok; totCalls += row.calls;
      // HONESTY (autopsy f04421ef): a provider with no ledger entry prints "not recorded", never
      // "0 in · 0 out". Zeros read as a measurement, and this exact line made me report to the admin
      // that a build had served zero tokens from cache when in truth nothing had been written yet.
      const tokenPart = row.known
        ? `${row.inTok.toLocaleString()} in · ${row.outTok.toLocaleString()} out · ${row.total.toLocaleString()} total`
        : 'tokens not recorded';
      lines.push(`  ${row.name.padEnd(8)}: ${row.calls} call(s) · ${tokenPart}`);
    }
    if (usage.tokens) {
      lines.push(`  ${'TOTAL'.padEnd(8)}: ${totCalls} call(s) · ${totIn.toLocaleString()} in · ${totOut.toLocaleString()} out · ${(totIn + totOut).toLocaleString()} total`);
    }
    if (usage.caveat) lines.push(`  ${usage.caveat}`);
    // WHICH ENGINES WERE EVEN AVAILABLE (autopsy f04421ef). A provider missing from the table above is
    // ambiguous on its own — never reached, or never configured? The chain answers it.
    if (r.providerChain) lines.push(`  Chain   : ${r.providerChain}`);
    const idle = unreachedProvidersNote(r.providerChainNames ?? [], r.providerDelivery ?? {});
    if (idle) lines.push(`  ${idle}`);
  }
  if (r.billing) {
    const tierTag = r.billing.powerLevel ? ` [power: ${r.billing.powerLevel}${r.billing.noClaude ? ', no-Claude' : ''}]` : '';
    lines.push(`User tier: ${r.billing.userTier}${tierTag}${r.billing.powerMode ? ' — POWER MODE (Only Opus)' : ''}`);
    if (typeof r.billing.billedUsd === 'number') {
      const inr = typeof r.billing.billedInr === 'number' ? `₹${r.billing.billedInr.toFixed(2)} ` : '';
      const wallet = typeof r.billing.walletTokensDebited === 'number' && r.billing.walletTokensDebited > 0
        ? ` · ${r.billing.walletTokensDebited.toLocaleString()} wallet tokens debited` : '';
      // A capped debit says so: the bill above is NOT what the wallet paid (lib/chargeRecord.ts).
      const capped = r.billing.partialDebit && typeof r.billing.walletDebitedInr === 'number'
        ? ` · PARTIAL DEBIT: wallet paid ₹${r.billing.walletDebitedInr.toFixed(2)}, ₹${(r.billing.absorbedInr ?? 0).toFixed(2)} absorbed by the overdraft floor` : '';
      lines.push(`Charged to user: ${inr}($${usdAmount(r.billing.billedUsd)})${r.billing.billedUsd === 0 ? ' — FREE build' : ''}${wallet}${capped}`);
    } else if (typeof r.billing.walletTokensDebited === 'number' && r.billing.walletTokensDebited > 0) {
      lines.push(`Charged to user: ${r.billing.walletTokensDebited.toLocaleString()} wallet tokens debited`);
    }
    if (r.billing.zeroBillReason) lines.push(`Why free : ${r.billing.zeroBillReason}`);
    // Cap-4 cost-alerting: surface an unusually expensive build (admin-only, env-gated, default off).
    // Additive — never changes the charged amount above, only flags it when it crosses the threshold.
    const costAlert = costAlertAdvisory(r.billing.billedUsd, costAlertThresholdUsd());
    if (costAlert) lines.push(costAlert);
  }
  if (r.providerFailures && Object.keys(r.providerFailures).length > 0) {
    const failures = Object.entries(r.providerFailures)
      .sort((a, b) => b[1] - a[1])
      .map(([name, n]) => `${name} ×${n}`)
      .join(', ');
    lines.push(`Failures : ${failures} (each fell through to the next provider)`);
  }
  if (typeof r.startedAt === 'number' && typeof r.endedAt === 'number') {
    lines.push(`Duration : ${Math.max(0, Math.round((r.endedAt - r.startedAt) / 1000))}s`);
  }
  // THE PROMISE, MEASURED. Both halves of this line were already in the record — the ETA at t=0 and
  // the two timestamps — and were never put side by side, so "ETA ~2–4 min" sat in the same document
  // as a 16.7-minute build and nothing said so (open root cause #6, 2026-09-17).
  if (r.etaAccuracy) lines.push(`ETA      : ${r.etaAccuracy.line}`);
  lines.push(`Issues   : ${r.counts.total} total — ${r.counts.errors} error(s), ${r.counts.warnings} warning(s), ${r.counts.autoResolved} auto-resolved, ${r.counts.unresolved} unresolved${r.counts.observations ? `, ${r.counts.observations} observation(s) about your existing code` : ''}`);
  lines.push('');
  // ROOT CAUSE first — the single most important line, so nobody has to read the whole timeline
  // to find out WHY the build struggled.
  if (r.rootCause) {
    lines.push('ROOT CAUSE:');
    lines.push(`  ${r.rootCause}`);
    lines.push('');
  }
  // Respect the supplied projection (it may have its own retained window); only fall back when absent.
  const problems = reportProblems(r.problems ?? r.issues);
  const infoCount = r.issues.filter((i) => i.severity === 'info').length;
  // Valid report projections are subsets of their retained timeline; clamp inconsistent legacy shapes.
  const otherOmittedCount = Math.max(0, r.issues.length - problems.length - infoCount);
  if (problems.length === 0) {
    lines.push('No problems recorded in this view. This does not establish whether the build succeeded.');
  } else {
    lines.push(`Problems (${problems.length}, in order — warning/error findings, excluding narration):`);
    problems.forEach((i, n) => {
      const rep = i.repeatCount && i.repeatCount > 1 ? ` ×${i.repeatCount}` : '';
      lines.push(`${n + 1}. [${i.severity.toUpperCase()}] (${i.phase}/${i.code})${rep} ${i.autoResolved ? 'auto-resolved' : 'UNRESOLVED'}`);
      lines.push(`   ${i.message}`);
      if (i.detail) lines.push(`   ↳ ${i.detail}`);
      if (i.adminDetail) lines.push(`   ↳ ${i.adminDetail}`);
    });
  }
  if (infoCount > 0) {
    lines.push('');
    lines.push(`(+${infoCount} informational timeline entries — progress narration, tool calls, heartbeats —`);
    lines.push(`  omitted from this view. See the "issues" array in the downloaded JSON for the full timeline.)`);
  }
  if (otherOmittedCount > 0) {
    lines.push('');
    lines.push(`(+${otherOmittedCount} other timeline entries — narration or findings outside this bounded view —`);
    lines.push('  omitted from this view. See the "issues" array in the downloaded JSON for the retained timeline.)');
  }
  // ── AI Diagnosis Bundle — full raw signals (the detail the timeline summarizes). ──
  if (r.errors?.length) {
    lines.push('');
    lines.push(`Full errors (${r.errors.length}):`);
    r.errors.forEach((e, n) => {
      lines.push(`${n + 1}. (${e.phase}) ${e.message}`);
      if (e.stack) lines.push(`   stack:\n${e.stack.split('\n').map((l) => `     ${l}`).join('\n')}`);
    });
  }
  if (r.commands?.length) {
    lines.push('');
    lines.push(`Sandbox commands (${r.commands.length}):`);
    r.commands.forEach((c, n) => {
      const dur = c.durationMs != null ? ` ${Math.round(c.durationMs / 1000)}s` : '';
      lines.push(`${n + 1}. $ ${c.command} → exit ${c.exitCode ?? '?'}${dur}`);
      if (c.stdout.trim()) lines.push(`   stdout: ${c.stdout}`);
      if (c.stderr.trim()) lines.push(`   stderr: ${c.stderr}`);
    });
  }
  if (r.llmCalls?.length) {
    lines.push('');
    lines.push(`LLM calls (${r.llmCalls.length}):`);
    r.llmCalls.forEach((c, n) => {
      // The caller's wait is the headline (it is what the build waited); the measured split rides beside it
      // only when engines were really left behind — never a "differs by a few ms" rule (adversarial review).
      const lat = c.latencyMs == null ? ''
        : c.answerMs != null && c.fallbackMs != null && c.fallbackMs >= 1000
          ? ` ${Math.round(c.latencyMs / 1000)}s (answering engine ${Math.round(c.answerMs / 1000)}s; ${Math.round(c.fallbackMs / 1000)}s on engines left behind)`
          : ` ${Math.round(c.latencyMs / 1000)}s`;
      const tok = (c.inputTokens != null || c.outputTokens != null) ? ` tokens=${c.inputTokens ?? '?'}/${c.outputTokens ?? '?'}` : '';
      lines.push(`${n + 1}. ${c.provider ?? '?'}/${c.model ?? '?'} finish=${c.finishReason ?? '?'}${tok}${lat} ${c.ok ? 'ok' : 'FAILED'}`);
      if (c.error) lines.push(`   error: ${c.error}`);
      if (c.responsePreview) lines.push(`   response[${c.responseChars ?? c.responsePreview.length}c]: ${c.responsePreview}`);
    });
  }
  if (r.previewErrors?.length) {
    lines.push('');
    lines.push(`Preview errors (${r.previewErrors.length}):`);
    r.previewErrors.forEach((p, n) => {
      lines.push(`${n + 1}. [${p.source}] ${p.message}`);
    });
  }
  if (r.review) {
    lines.push('');
    lines.push('Quality review (all flagged problems):');
    lines.push(r.review);
  }
  if (r.generatedFiles?.length) {
    lines.push('');
    lines.push(`Offending files (${r.generatedFiles.length}):`);
    r.generatedFiles.forEach((f, n) => {
      lines.push(`${n + 1}. ${f.path}${f.note ? ` — ${f.note}` : ''}`);
      lines.push(f.content.split('\n').map((l) => `     ${l}`).join('\n'));
    });
  }
  return lines.join('\n') + '\n';
}

/**
 * Render the FULL SESSION report — every settled build in this session, oldest → newest — as one
 * plain-text document. The per-build report (renderDiagnosticsText) only ever shows the LATEST build
 * because each new message overwrites the "latest" doc; this stitches the durable per-build history
 * back into the complete "0 → last" record the admin asked for ("pura kaccha chittha, gayab na ho"),
 * so a single download/copy carries the whole session's story to hand to Claude. PURE + testable.
 *
 * `reports` must already be ordered oldest → newest by the caller (the route sorts the history by
 * startedAt). A single-build session degrades to essentially the per-build report with a session header.
 */
/**
 * Bound the whole-session report payload to a byte budget so the download can actually LOAD.
 *
 * ROOT CAUSE (admin, 2026-07-06 — "build report bhi fail! Load failed"): scope=session stitched up to
 * 20 FULL reports (each up to ~2 MB: 2000 timeline issues + 300 LLM calls × 4 KB previews + 300
 * command logs) into ONE JSON response — tens of MB, which mobile Safari's fetch dies on ("Load
 * failed") and which can exceed the response-size limit. The fix is honest truncation, newest-first:
 * keep the most recent builds whole (they're what the autopsy needs), drop the OLDEST ones once the
 * budget is spent, and tell the caller exactly how many were omitted — never a silently huge payload,
 * never a silently incomplete one. Always keeps at least the newest build even if it alone exceeds
 * the budget. `reports` are ordered oldest → newest (the route's order); the kept slice preserves it.
 * PURE + unit-tested.
 */
export function capSessionReports<T>(reports: readonly T[], maxBytes = 6_000_000): { kept: T[]; omitted: number } {
  if (!reports || reports.length === 0) return { kept: [], omitted: 0 };
  const kept: T[] = [];
  let bytes = 0;
  for (let i = reports.length - 1; i >= 0; i--) {
    let size = 0;
    try { size = JSON.stringify(reports[i])?.length ?? 0; } catch { size = maxBytes; /* unserializable → treat as huge */ }
    if (kept.length > 0 && bytes + size > maxBytes) break; // newest is always kept, even if huge
    kept.unshift(reports[i]);
    bytes += size;
  }
  return { kept, omitted: reports.length - kept.length };
}

export function renderSessionDiagnosticsText(reports: readonly BuildDiagnosticsReport[]): string {
  if (!reports || reports.length === 0) {
    return 'NavBharatAI Pro — Full Session Build Report\n' + '='.repeat(52) + '\nNo builds recorded in this session yet.\n';
  }
  const n = reports.length;
  const totals = reports.reduce(
    (acc, r) => ({
      errors: acc.errors + (r.counts?.errors ?? 0),
      warnings: acc.warnings + (r.counts?.warnings ?? 0),
      unresolved: acc.unresolved + (r.counts?.unresolved ?? 0),
    }),
    { errors: 0, warnings: 0, unresolved: 0 },
  );
  const firstStart = reports[0]?.startedAt;
  const lastEnd = reports[n - 1]?.endedAt ?? reports[n - 1]?.startedAt;
  const head: string[] = [];
  head.push('NavBharatAI Pro — FULL SESSION BUILD REPORT');
  head.push('='.repeat(52));
  head.push(`Builds in this session : ${n} (oldest → newest)`);
  if (typeof firstStart === 'number' && typeof lastEnd === 'number') {
    head.push(`Session span           : ${Math.max(0, Math.round((lastEnd - firstStart) / 1000))}s across ${n} build(s)`);
  }
  head.push(`Session totals         : ${totals.errors} error(s), ${totals.warnings} warning(s), ${totals.unresolved} unresolved (summed across all builds)`);
  head.push('');
  head.push('Each build below is the message that produced it, in order. Send this WHOLE report to');
  head.push('Claude to debug the full session — nothing is trimmed to just the last build.');
  head.push('');
  const bodies = reports.map((r, i) => {
    const banner = `${'━'.repeat(20)} BUILD ${i + 1} of ${n} ${'━'.repeat(20)}`;
    const promptLine = `Message: ${r.prompt ?? '(n/a)'}`;
    return `${banner}\n${promptLine}\n\n${renderDiagnosticsText(r)}`;
  });
  return head.join('\n') + '\n' + bodies.join('\n') + '\n';
}

/**
 * Fix 68 (White-Label Law §3, CLAUDE.md) — the ADMIN-ONLY build diagnostics report names the real providers
 * ("Provider GLM failed", providerTokens, llmCalls provider/model, builtBy, manifest routing). A NORMAL end
 * user must NEVER see which backend AI/infra did the work. This returns a provider-ANONYMOUS view of the report
 * for non-admin users, built by ALLOW-LIST (any field not explicitly copied is simply absent — safe by
 * construction, so a new provider-bearing field added later cannot silently leak). The forensic/provider-only
 * sections are OMITTED entirely; the remaining free text (summary, root cause, reviewer notes, issue messages,
 * captured errors) is scrubbed through the shared redactor so a vendor/model name embedded in prose is gone too.
 * The user's OWN content — their prompt and their generated app files — is kept verbatim (echoing the user's own
 * words is not a provider leak, and scrubbing their source would corrupt it).
 */
/**
 * Owner t362u (2026-11-16): the ONLY issues hidden from a user's build report are these codes our own
 * billing code records to explain HOW a charge was worked out. An exact allow-list, never word or substring
 * matching, so an app's own receipt/price/rate-limit/token problems always stay visible. The BluesMinds
 * builder rung records no issue of its own (its estimated rate reaches only the admin billing ledger via
 * realRateFor); its Pro Chain V2 estimate is PRO_CHAIN_V2_RATE_ESTIMATED. UNBILLED_BARREN_WORK is NOT here:
 * it states the ₹ billed, which the owner wants users to see.
 */
export const USER_HIDDEN_BILLING_METHOD_CODES: ReadonlySet<string> = new Set([
  'ENGINE_COST_ESTIMATED', 'USAGE_NOT_REPORTED', 'FAILED_ATTEMPT_COST_UNKNOWN', 'DISCOUNT_COST_UNCONFIRMED',
  'PRO_CHAIN_V2_USAGE_ESTIMATED', 'PRO_CHAIN_V2_RATE_ESTIMATED',
  'ROUTER_ONE_CATALOGUE_ESTIMATED', 'SURPLUS_STOP_COST_ESTIMATED',
]);
/** True only for one of our own billing-method codes (exact match). PURE. */
export function isBillingMethodIssue(i: Pick<BuildIssue, 'code'>): boolean {
  return USER_HIDDEN_BILLING_METHOD_CODES.has(i.code);
}

/**
 * Free text we author (summary, root cause, review) can quote a hidden issue's message verbatim. Remove
 * exactly those messages, and nothing else, so no app wording is ever touched. PURE.
 */
export function withoutBillingMethod(text: string, hiddenMessages: readonly string[]): string {
  let out = text;
  for (const m of hiddenMessages) {
    const msg = m.trim();
    if (msg.length < 8 || !out.includes(msg)) continue;
    out = out.split(msg).join('');
  }
  if (out === text) return text;
  return out.replace(/\(\s*\)|\[\s*\]|"\s*"/g, '').replace(/\s*([;,.:])(\s*[;,.:])+/g, '$1').replace(/\s{2,}/g, ' ')
    .replace(/^[\s;,.:—-]+/, '').replace(/[\s;,:—-]+$/, '').trim();
}

/** The report's counts with the hidden issues taken out, so every number matches the listed issues. PURE. */
function countsWithout(counts: BuildDiagnosticsReport['counts'], hidden: readonly BuildIssue[]): BuildDiagnosticsReport['counts'] {
  if (hidden.length === 0) return counts;
  const counted = hidden.filter((i) => !isNarrationEntry(i));
  const less = (n: number | undefined, k: number): number | undefined => (n === undefined ? undefined : Math.max(0, n - k));
  return {
    ...counts,
    total: less(counts.total, hidden.length)!,
    errors: less(counts.errors, counted.filter((i) => i.severity === 'error').length)!,
    warnings: less(counts.warnings, counted.filter((i) => i.severity === 'warning').length)!,
    autoResolved: less(counts.autoResolved, counted.filter(isSelfHeal).length)!,
    ...(counts.workarounds !== undefined ? { workarounds: less(counts.workarounds, hidden.filter(isWorkaroundIssue).length) } : {}),
    ...(counts.leftOpen !== undefined ? { leftOpen: less(counts.leftOpen, counted.filter(isLeftOpen).length) } : {}),
    unresolved: less(counts.unresolved, counted.filter((i) => !i.autoResolved && i.observation !== true).length)!,
    ...(counts.observations !== undefined ? { observations: less(counts.observations, hidden.filter((i) => i.observation === true).length) } : {}),
  };
}

export function userFacingReport(report: BuildDiagnosticsReport): BuildDiagnosticsReport {
  const hidden = report.issues.filter(isBillingMethodIssue);
  const hiddenMessages = [...hidden, ...report.problems.filter(isBillingMethodIssue)].map((i) => i.message);
  const scrub = (s: string | undefined): string | undefined => (s === undefined ? undefined : redactProvidersText(stripEngineSafeDiag(withoutBillingMethod(s, hiddenMessages))));
  // Pro Chain V2 routing lines name suppliers and models by design (admin autopsy); a user sees one neutral line.
  const scrubIssue = (i: BuildIssue): BuildIssue => (/^PRO_CHAIN_V2_/.test(i.code) ? {
    ts: i.ts, phase: i.phase, severity: i.severity, code: 'ENGINE_ROUTING',
    message: 'NavBharatAI routed this step to another engine.', autoResolved: i.autoResolved,
    ...(i.repeatCount !== undefined ? { repeatCount: i.repeatCount } : {}),
  } : {
    ts: i.ts,
    phase: i.phase,
    severity: i.severity,
    code: /^SURPLUS(?:_|$)/i.test(i.code) ? 'ENGINE_UNAVAILABLE' : i.code, // Supplier-specific codes stay in the admin report.
    message: redactProvidersText(stripEngineSafeDiag(i.message)),
    autoResolved: i.autoResolved,
    // BR2388: the `[engine-diag: …]` gate/stage/cost marker is for the admin report only.
    // `adminDetail` is deliberately omitted — it is an admin-only field, not a user-facing detail.
    ...(i.detail !== undefined ? { detail: redactProvidersText(stripEngineSafeDiag(i.detail)) } : {}),
    ...(i.repeatCount !== undefined ? { repeatCount: i.repeatCount } : {}),
  });
  // Owner t362u (2026-11-16): a user sees only the total charged in rupees. Our own billing-method lines
  // (exact codes above) are admin-only and dropped from the user's view; counts are adjusted to match.
  const userVisible = (i: BuildIssue): boolean => !isBillingMethodIssue(i);
  const out: BuildDiagnosticsReport = {
    schema: report.schema,
    startedAt: report.startedAt,
    counts: countsWithout(report.counts, hidden),
    issues: report.issues.filter(userVisible).map(scrubIssue),
    problems: report.problems.filter(userVisible).map(scrubIssue),
    // Optional, user-relevant, provider-free fields — kept verbatim.
    ...(report.buildId !== undefined ? { buildId: report.buildId } : {}),
    ...(report.promptHash !== undefined ? { promptHash: report.promptHash } : {}),
    ...(report.sessionId !== undefined ? { sessionId: report.sessionId } : {}),
    ...(report.workspaceId !== undefined ? { workspaceId: report.workspaceId } : {}),
    ...(report.prompt !== undefined ? { prompt: report.prompt } : {}),         // the user's own words
    ...(report.framework !== undefined ? { framework: report.framework } : {}),
    ...(report.endedAt !== undefined ? { endedAt: report.endedAt } : {}),
    ...(report.ok !== undefined ? { ok: report.ok } : {}),
    ...(report.priorFailedBuilds !== undefined ? { priorFailedBuilds: report.priorFailedBuilds } : {}),
    ...(report.generatedFiles !== undefined ? { generatedFiles: report.generatedFiles } : {}), // the user's own code
    // Free text that we author — scrubbed of any provider/model name.
    ...(report.summary !== undefined ? { summary: scrub(report.summary) } : {}),
    ...(report.rootCause !== undefined ? { rootCause: scrub(report.rootCause) } : {}),
    ...(report.review !== undefined ? { review: scrub(report.review) } : {}),
    ...(report.errors !== undefined
      ? { errors: report.errors.map((e) => ({ ts: e.ts, phase: e.phase, message: redactProvidersText(e.message), ...(e.stack !== undefined ? { stack: redactProvidersText(e.stack) } : {}) })) }
      : {}),
    ...(report.previewErrors !== undefined
      ? { previewErrors: report.previewErrors.map((p) => ({ ts: p.ts, source: p.source, message: redactProvidersText(p.message) })) }
      : {}),
    ...(report.dataLossEvents !== undefined
      ? { dataLossEvents: report.dataLossEvents.map((d) => ({ ts: d.ts, cause: redactProvidersText(d.cause), detail: redactProvidersText(d.detail) })) }
      : {}),
  };
  // Explicitly OMITTED (admin-only / provider-identifying): model, providerDelivery, builtBy, providerFailures,
  // providerTokens, providerChain, providerChainNames, liveTokens, liveCacheReadInputTokens, cacheReadInputTokens, llmCalls, commands, billing, manifest, sandboxCost (our own
  // infrastructure spend — never any part of what the user is charged). Because `out` is built by
  // allow-list, they are absent by construction — the user-facing billing surface is userCostBreakdown, not this.
  return out;
}
