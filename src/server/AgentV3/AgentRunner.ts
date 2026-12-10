import { usdAmount } from '../lib/usdAmount';
import { isCodeWithoutInstruction } from '../lib/pastedSource';
import { bindReplyLanguage } from './replyLanguageBinding';
import { elideEmbeddedMedia } from '../../lib/embeddedMedia';
import type { PlatformVoice } from './platformVoice';
import { createSandboxAdmissionBudget, SANDBOX_ADMISSION_BLOCKED, type SandboxAdmissionBudget } from './sandboxAdmissionBudget';
import { NOT_READY_HEADLINE, NOT_READY_HEADLINE_CONTINUE } from './notReadyHeadline';
import { resumeTruncatedEnabled } from './reliability/resumeWrite';
import { compactForBudget, recentlyTouchedPaths, tokenCompactEnabled, withWorkingSet, workingSetBlock, workingSetConfig, workingSetEnabled } from './reliability/contextBudget';
import { QualityMonitor, handoffNote } from './reliability/qualityEscalation';
import type { AgentEventStream } from './AgentEventStream';
import { isStarterBlocker, starterSummary } from './stillTheStarterApp';
import type { WorkspaceState } from './WorkspaceState';
import type { ClaudeToolDef, TurnRunner, TurnUsage, ToolUse, TurnResult } from './ClaudeClient';
import type { ToolDispatcher, ToolResult } from './ToolDispatcher';
import type { AgentRole } from './types';
import { startWorkingHeartbeat, workingLine } from './workingHeartbeat';
import { WORKING_LINE_ID } from '../../lib/liveStatusLine';
import type { ConversationStore, ConversationStatus } from './ConversationStore';
import { compactMessagesForPersist, compactTranscriptForModel } from './SessionTimeline';
import { billedAmountUsd } from './pricing';
import type { UsageSink } from './UsageSink';
import { withTimeout, withDeadline } from './asyncUtils';
import { weakCheckpointConfig, shouldRunWeakCheckpoint, weakCheckpointSteer } from './weakBuildCheckpoint';
import { doneSignalConfig, shouldCheckDone, appIsDone, doneSteer, endOfTurnReadyMark, unassessedFailsBuild, userStoppedBeforeReady, type ReadyMark } from './doneSignal';
import { endgameRepairEnabled, runEndgameRepair, errorTrendConfig, shouldTriggerMidBuildRepair, parseTscErrors, stepResumeBudget } from './EndgameRepair';
import { PARALLEL_WRITER_ROLES } from './parallelBuild';
import { writerTaskSiblings, SIBLING_TASKS_INPUT_KEY } from './parallelSiblings';
import { toolNameCouldProduceWork } from './toolWork';
import { TASK_NOT_OFFERED } from './soloBuild';
import { isTodoOnlyTurn, TODO_ONLY_TURN_STEER, nextTodoWithdrawal, toolsThisTurn, runCanWrite, type TodoWithdrawal } from './todoOnlyTurn';
import { initialExplorationProgress, advanceExplorationProgress } from './explorationProgress';
import { repairSystemPrompt, repairUserPrompt } from './SimpleBuilder';
import { parseFileBlocks } from './OneShotBuilder';
import { findSyntaxErrors } from './SyntaxCheck';
import { lostTruncatedOutput, truncationRecoverySteer, truncationRecoveryNarration, truncationSteeredPaths } from './TruncationRecovery';
import { isNoOpTurn, MAX_NO_OP_TURNS_AFTER_FINAL, newRepeatProbeState, collectRepeatProbeSteer, noteMutations, noteToolEffect, isNoEffectToolCall, loopGuardEnabled, loopGuardThreshold, isProbeBanned, bannedProbeMessage } from './RepeatProbeGuard';
import { envFlag, envKillSwitch } from '../lib/envFlag';
import { serviceRecommendationEvent } from '../analyzer/serviceRecommendation';
import { missingFeatureNotice } from './missingFeatureNotice';
import { describeContextUsage, shouldEmitContextUsage, type ContextUsage } from './contextUsage';
import { runWithRunnerSignal, isPassBudgetCause } from './runnerSignal';
import { isWithheldTool, withheldToolMessage } from './repairScope';
import { abortCauseOf, abortSummary, buildClockMinutes, timedOutSummary, stalledModelSummary, stoppedCallFields, type SeedState, type AbortCause } from './buildAbortCause';
import { isBuildStoppedError } from './stopSignal';
import { budgetSteer, buildBudgetNarration, type BudgetStage, polishHandBackAllowed } from './buildBudgetSteer';
import { turnStarvedItsBudget } from './floorBudget';
import { decideBuildNudge, standDownNote, turnAskedTheUser, turnDeclined } from './nudgeToBuild';
import { decideUnfinishedResume, unfinishedResumeStandDownNote, unfinishedResumeNote } from './unfinishedResume';
import { decideStyleResume, doneStyleNote, styleResumeEnabled, styleResumeNote } from './stylePolishResume';
import { handBackNotice } from './handBackNotice';
import { stylePassCapHit } from './stylePassCap';
import { asPlatformRequest } from './platformRequest';
import { repairClaimWithoutChange, repairClaimNote, NO_CHANGE_LINE, handBackIgnoredNote } from './repairClaim';
import { streamThinkingToChat } from './thinkingStream';
import { PROMPT_PREVIEW_SEPARATOR } from './promptPreviewShape';
import { answerAfterPlanning } from './answerAfterPlanning';
import { resolveToolAlias, toolAliasNote } from './toolAlias';
import { answerTimeOf } from './answeringModel';
import { runAsModelToolCall } from './modelToolWrites';

/**
 * AgentRunner — the native tool-use loop (RC-1), the heart of P1.
 *
 * One run() drives a full build: call Claude → if it returns tool_use blocks,
 * execute them via the ToolDispatcher and feed the tool_results back → repeat
 * until the model ends its turn with no tools (task complete), or a guardrail
 * trips (step cap / budget cap). The transcript grows across turns (RC-2): the
 * assistant's raw blocks and the tool_results are appended verbatim so the model
 * always sees its own prior actions.
 *
 * Honest by construction: completion is the model ending its turn, a budget stop
 * is reported as ok:false with a clear reason, and tool failures flow back to the
 * model as is_error results — never a fake "done".
 */
export interface AgentRunnerOptions {
  replyVoice?: () => PlatformVoice;
  /** Shared across the build's primary/retry/heal runners; no repeated spending on proven admission exhaustion. */
  sandboxAdmissionBudget?: SandboxAdmissionBudget;
  client: TurnRunner;
  /**
   * P4b (fix/build-reliability, AGENTV3_QUALITY_ESCALATE) — called when the quality monitor sees the
   * build struggling (truncation ×2, edit fail ×3, tsc not dropping). The route moves the build UP one
   * model on its sticky chain and answers what happened; on an escalation the runner adds a handoff note
   * to the next turn. Omitted ⇒ no monitoring at all (the default).
   */
  onQualityEscalate?: (reason: string) => { escalated: boolean; fromModel?: string; toModel?: string };
  dispatcher: ToolDispatcher;
  state: WorkspaceState;
  events: AgentEventStream;
  model: string;
  system: string;
  tools: ClaudeToolDef[];
  /** Max model turns before the loop stops (backstop). Default 50. */
  maxSteps?: number;
  /**
   * Stop the provider walk in front of a rung that reasons before every answer instead of spending this run's
   * small budget inside one (`RunTurnParams.stopAtReasoningRung`). Set for a suggest-only one-call review
   * (autopsy db07e0af: 45 s + 11 s spent waiting on a reasoning engine, for nothing). Absent ⇒ walk the chain.
   */
  stopAtReasoningRung?: boolean;
  /**
   * A small new app built by ONE agent (soloBuild.ts, autopsy ca99778e): the run is not offered `task`, and a `task`
   * call it invents anyway is refused here instead of spawning a sub-agent.
   */
  soloBuild?: boolean;
  maxTokensPerTurn?: number;
  /** AP-4 (flag-gated, default off): allow frontend/backend WRITER sub-agents to run in parallel. Safe
   *  only when the actuator is wrapped with the per-path write lock (lockedActuator) — the caller pairs
   *  the two. When false/unset, writer sub-agents dispatch serially exactly as before. */
  parallelBuild?: boolean;
  /** D6 — bill at the Only-Opus rate instead of the standard rate. Legacy boolean. */
  onlyOpus?: boolean;
  /**
   * Power level for billing + Opus reasoning effort (admin override 2026-06-27):
   * 'off' (Sonnet×3.5) | 'mini' (Opus low, ×5) | 'medium' (Opus medium, ×10) |
   * 'max' (Opus max, ×20). When set it takes precedence over `onlyOpus` for billing.
   */
  powerLevel?: 'weak' | 'off' | 'mini' | 'medium' | 'max';
  /** Opus reasoning effort (output_config.effort) for every turn. Omitted → model default. */
  effort?: 'low' | 'medium' | 'high' | 'xhigh' | 'max';
  /**
   * Full Team mid-build steering (Fix 60, admin 2026-07-13). Polled at every step boundary; returns
   * (and drains) the user messages sent WHILE the build runs. Each is injected as a REAL user turn so
   * the very next model call acts on it — the Claude-Code-style "talk to the team while it builds".
   * The route wires this only for the FULL TEAM ('max') tier; omitted elsewhere (no behavior change).
   */
  steerPoll?: () => string[];
  /** The ETA line the user was last shown, for a live message that asks how long (autopsy 68f0a486). */
  currentEta?: () => string | null;
  /** Enable Anthropic adaptive thinking (streams a thinking summary to the UI). */
  thinking?: boolean;
  /** Optional hard budget (USD billed to the user). Stops honestly when reached. */
  maxBudgetUsd?: number;
  /**
   * WATCHDOG — optional hard WALL-CLOCK cap (ms) on the whole build. Checked between turns: once a
   * build has run this long it stops honestly with whatever it produced, instead of looping for
   * 20-30 minutes (e.g. when a broken preview can't be verified). 0/undefined = no time cap.
   */
  maxBuildMs?: number;
  /**
   * The credited time this build has spent WAITING FOR THE USER so far (workClock.ts, failedbr #2431). The runner's
   * deadline, its budget steer and its "half the build time is used" line subtract it, so a key popup is never counted
   * as building — the promise the live line makes. Absent ⇒ wall time, exactly as before.
   */
  pausedMs?: () => number;
  /**
   * 🔴 Q-2946 (failedbr #2437; admin decision 2026-11-19): true when the user's wallet is nearly spent. Once the app is
   * READY (the done signal), the runner then runs no more tools — the model's next turn can only be its summary, so the
   * build ends through the ordinary success path instead of spending the balance on polish nobody asked for and being
   * stopped by the wallet as "did not succeed". No price or charge changes; the wallet stop stays the net.
   */
  finishWhenReady?: () => boolean;
  /**
   * When THIS turn's app first rendered in a real browser (epoch ms), 0 while it has not. A render opens the done
   * check at once instead of waiting for the next 10th step (doneSignal.ts `renderedUnchecked`, failedbr #2470).
   */
  appRenderedAt?: () => number;
  /**
   * E4 — per-model-turn hard timeout (ms). The wall-clock watchdog above is only checked BETWEEN
   * turns, so a single provider call that hangs (connection open, no bytes, no error) would block the
   * whole build indefinitely — the watchdog never even gets to run. This caps every `runTurn` so a
   * stalled provider stops the build honestly (respecting whatever was already built) instead of
   * hanging. Default 8 min — comfortably above any legitimate single turn. 0/undefined disables it.
   */
  turnTimeoutMs?: number;
  /**
   * E4 — per-tool hard timeout (ms). A single stuck tool call (a hung sandbox command, a stalled
   * provider-backed review) can otherwise block a turn forever. On timeout the tool returns an honest
   * is_error result to the model (never a throw) so the build survives and can route around it. The
   * `task` sub-agent tool is EXEMPT — it is self-bounded by its own runner's watchdog/budget, and a
   * cap here would wrongly kill a legitimate long sub-agent build. Default 10 min. 0/undefined disables it.
   */
  toolTimeoutMs?: number;
  /** Which agent this loop represents (for event attribution). Default 'architect'. */
  agentRole?: AgentRole;
  /**
   * True when this run is expected to PRODUCE artifacts (a build/edit), not just chat. When
   * set, a turn that ends with NO tool calls and where the run NEVER called a single tool is
   * reported as ok:false — a build that wrote nothing is a FAILED build, not a success. This
   * stops the "model replied instead of building, but it was billed as done" fake-success bug.
   */
  expectsArtifacts?: boolean;
  /**
   * Slice 2 (weak-tier checkpoint) — true on a WEAK / cheap-only build (the route threads its
   * `noClaudeBuild` signal here). When set AND AGENTV3_WEAK_CHECKPOINT=on, the loop runs the free
   * deterministic readiness scan every N steps and injects ONE corrective steer for a
   * completeness-independent build-breaker (server-only Node lib in the browser, high-severity
   * security) so the weak model fixes it mid-build instead of drifting to the step cap. Off / non-weak
   * builds never run it, so behaviour is unchanged. See weakBuildCheckpoint.ts.
   */
  weakBuild?: boolean;
  /**
   * R2 §1.1 — when true (top-level build only, never sub-agents), the loop runs the objective
   * `evaluate` readiness scan before reporting a successful build, and DOWNGRADES ok:true →
   * ok:false if the verdict is not ready (a build-breaker, secret leak, fake code, or an app
   * that cannot run). Makes the quality gate MANDATORY instead of "only if the agent calls it",
   * so "done" means verified. Off by default; never applied to sub-agents.
   */
  readinessGate?: boolean;
  /**
   * Q-066 — a WRITING sub-agent (never the top-level build, which has `readinessGate`) is handed back, once,
   * the undefined classes / page defects / unnamed controls in the files IT wrote, before its turn ends.
   */
  styleHandBack?: boolean;
  /**
   * U-1 — when true, run the project's ESLint after a successful build and downgrade to ok:false if it
   * reports real ERRORS (warnings/formatting never block). Default-OFF (admin flag AGENTV3_LINT_GATE),
   * so the default build is byte-identical. Top-level builds only; never applied to sub-agents.
   */
  lintGate?: boolean;
  /** When aborted (e.g. the user pressed Stop), the loop stops between turns. */
  signal?: AbortSignal;
  /**
   * 🔴 ROOT CAUSE (build report, alarm-app autopsy 2026-09-16). `builtSomething` at every abort/
   * timeout/step-cap exit below was computed as `totalToolUses > 0` — a counter PRIVATE to this one
   * AgentRunner instance. When the fast lane (SimpleBuilder) times out and hands off to this loop
   * having already salvaged a real file into the workspace, `totalToolUses` starts at 0 here even
   * though the build genuinely has work to resume from. A user who cancelled seconds after the
   * handoff was told "Nothing had been written yet, so nothing was lost" in the SAME response whose
   * OWN billing line (`writtenFiles.size`, at the route level) correctly charged them for a saved
   * file — two signals answering the same question, disagreeing, in one build.
   *
   * Optional callback returning whether the WORKSPACE already holds files as of right now — checked
   * LIVE (not captured at construction), so it reflects work done by lanes OUTSIDE this loop before
   * it started. Combined with this run's own `totalToolUses` wherever "is there something to resume
   * from" is asked. Omitted (all callers except the top-level build/heal chain) → behaves exactly as
   * before, so this is additive only.
   */
  hasExistingFiles?: () => boolean;
  /** The recharge sentence for this request, used when the wallet runs out mid-build. */
  balanceEmptyNotice?: () => string;
  /**
   * Does the workspace hold files the PLATFORM set up for this build (a tested template, a game kit, the page
   * the user pasted)? Checked live. Read only when `hasExistingFiles` says nothing of the build's own exists,
   * so an ending can say "the app's starting files are in your workspace" instead of "nothing was written"
   * (autopsy 303e8a6f). Never changes ok/false or what is persisted — only the sentence.
   */
  seedState?: () => SeedState | null;
  /**
   * Did the build's own record say OUR ENGINE took its time (`engineTimeDominated`)? Asked once, at the ending, so an
   * aborted build does not tell the person to rephrase a request that was never the problem (autopsy 67a2b0a2).
   */
  providerFaultNow?: () => boolean;
  /**
   * True when this turn is editing a project that ALREADY EXISTS (the route's `isEditMode`).
   *
   * Used for ONE thing: the build nudge's wording. The old single message told the model to "start
   * by writing the entry file (e.g. index.html or src/main)" — correct for an empty workspace and
   * destructive in an established one, which is how autopsy 95598899 lost a user's app. It never
   * changes WHETHER a nudge is issued, only what it says. Omitted ⇒ the fresh-build wording, i.e.
   * exactly the pre-2026-09-18 text.
   *
   * ⚠️ Deliberately NOT `hasExistingFiles`: that one counts files the MODEL wrote in THIS run, which
   * is zero at nudge time by construction. "Is there an app here already?" is a different question.
   */
  editingExistingApp?: boolean;
  /**
   * The Project Mode module this turn is building, read at CHECK TIME — a getter, because the route
   * decides the module after `baseRunnerOpts` is built (the same reason `hasExistingFiles` is one).
   * Keeps the done signal from telling a module turn it may stop (autopsy 50378049, Q-906 + Q-907).
   */
  projectModule?: () => string | null;
  /**
   * What the REQUEST still lacks, read at check time — e.g. a game contract's named features not yet in the game's
   * own code (gameIntent.ts `scopeMatch`). Non-empty ⇒ the done signal does not fire. 🔴 AUTOPSY 61279465, the
   * fourth return of the class `editingExistingApp` / `projectModule` name: the score measures the PROJECT, and a
   * freshly seeded game kit is a healthy project. At step 20 the train game scored 100/100 and the user was told
   * "✅ The app looks complete" before the train could accelerate or brake; 19 steps of real work followed.
   */
  requestGaps?: () => readonly string[];
  /** Original-user scope binding for proposed mutations; reads and cancellation retain their own semantics. */
  requestActionIssue?: (proposal: string, input?: Record<string, unknown>) => string | null;
  /**
   * Admin-only note from inside the loop (autopsy 95598899). Called when the loop declines to
   * override the model — the one decision that otherwise leaves no trace at all, since a turn that
   * was NOT nudged looks identical to a turn where the nudge never applied. Best-effort and never
   * user-facing. Omitted by every caller but the top-level build.
   */
  onNote?: (note: { code: string; message: string; detail?: string }) => void;
  /**
   * A repair handed ONE job inside a budget sized for that job (the explorer repair, the green functional
   * repair). The end-of-turn hand-backs that WIDEN the job — undefined classes, page-design findings — are
   * off: they belong to the build's own turn, and inside a 150-second repair they spend the time the
   * platform's re-check needs, after which the whole repair is undone (autopsy 6cd698cc, repairScope.ts).
   */
  focusedRepair?: boolean;
  /**
   * Tools this runner was built WITHOUT on purpose (Q-2916): a model that names one is refused, not obeyed. Set only by
   * the platform-checked repairs (`REPAIR_WITHHELD_TOOLS`); absent everywhere else, which keeps today's behaviour.
   */
  withheldTools?: ReadonlySet<string>;
  /**
   * The run's instruction comes from one of the platform's own checks (a repair pass), not from the
   * user. The model is told so, so its reply — narrated into the user's chat — never thanks the user
   * for a request they did not make (platformRequest.ts, autopsy 1be16985).
   */
  platformRequest?: boolean;
  /**
   * Optional durable persistence of the transcript (D7). When provided, the build is created
   * in the store at the start, the new transcript turns are appended as the loop runs, and the
   * final status/usage/billing is written when it ends — so the build survives a reconnect.
   * Persistence is ALWAYS best-effort: a store error is swallowed and never breaks the build.
   */
  persistence?: {
    store: ConversationStore;
    conversationId: string;
    userId: string;
    workspaceId: string;
    title: string;
    /** Injected clock (defaults to Date.now) — lets tests assert timestamps deterministically. */
    now?: () => number;
  };
  /**
   * Max tool calls to run CONCURRENTLY within a single turn's parallel-safe group (read-only
   * tools + review-only sub-agents). Default 4 — keeps concurrent Claude calls within rate
   * limits while still parallelising the review/test phase. Mutating tools always run serially.
   */
  toolConcurrency?: number;
  /**
   * AI Diagnosis Bundle #4 — called after EVERY model turn with that turn's I/O shape (model,
   * prompt/response sizes + a head preview, finish reason, tokens, latency, ok/error). The
   * composition root forwards it to BuildDiagnostics.recordLlmCall so a truncated (max_tokens)
   * or failed model turn is captured. Best-effort; a throw here never breaks the build.
   */
  onLlmCall?: (call: {
    model: string;
    promptPreview: string;
    promptChars: number;
    responsePreview: string;
    responseChars: number;
    finishReason: string | null;
    toolCalls: number;
    inputTokens: number;
    outputTokens: number;
    /** The caller's wait — the whole provider chain, fallbacks included. */
    latencyMs: number;
    /** The answering model's own time (TurnResult.attemptMs), on a success through a chain. */
    answerMs?: number;
    /** Time on rungs the chain tried and lost before the answer (TurnResult.fallbackMs). */
    fallbackMs?: number;
    /** How long it took to open its streamed answer (TurnResult.openedAfterMs). */
    openMs?: number;
    /** How long until its first produced byte (TurnResult.firstOutputAfterMs). */
    firstOutputMs?: number;
    ok: boolean;
    error?: string;
    /** The engine that answered (TurnResult.answeredBy, on a success through a chain), or the provider family that was
     *  serving a call a stop cancelled (set only for a stop that was ours). */
    provider?: string;
    /** Why a cancelled call was stopped — set only when it was OUR decision (`stoppedCallOwner`). */
    stopCause?: AbortCause;
  }) => void;
  /**
   * Called for every model turn whose only tool calls were update_todo, in a run that could have written
   * (`isTodoOnlyTurn`, autopsy 9c612cdb). `latencyMs` is that turn's model time. The route sums these into
   * the build's `TODO_ONLY_TURNS` line. Best-effort; a throw here never breaks the build.
   */
  onTodoOnlyTurn?: (turn: { latencyMs: number; firstInRun: boolean }) => void;
  /**
   * Build-level token accumulator (billing accounting fix). When provided, EVERY turn's tokens are
   * added here as well as to this runner's own `usage`. The SAME sink is shared across the main
   * runner, every sub-agent, and every heal/fix/escalation runner so the final charge reflects the
   * whole build's real spend — not just one runner's turns. Best-effort; never affects the run.
   */
  usageSink?: UsageSink;
}

// ── Parallel tool execution (capped) ───────────────────────────────────────────
// Read-only / side-effect-free tools — safe to run concurrently with each other.
/**
 * How much of the system prompt and of the last message the diagnostics preview keeps.
 *
 * The stored report truncates far below this anyway; the point of slicing HERE is that the giant
 * string is never built in the first place. See the note at the call site.
 */
const PROMPT_PREVIEW_HEAD = 4000;
// One definition with the reader that splits it back apart (promptPreviewShape.ts).
const SEPARATOR = PROMPT_PREVIEW_SEPARATOR;

const PARALLEL_SAFE_TOOLS = new Set<string>([
  'read_file', 'grep', 'glob', 'recall', 'second_opinion', 'consensus',
]);
// Sub-agent (task) roles that only READ and REPORT (no write_file/edit) — safe to run in
// parallel. Builder/fixer roles (frontend, debugger, tester, …) WRITE, so they stay serial to
// avoid two agents editing the same file at once ("find in parallel, fix serially").
const PARALLEL_SAFE_TASK_ROLES = new Set<string>([
  'qa', 'security', 'performance', 'accessibility', 'reviewer', 'researcher', 'monitor',
]);

/**
 * A tool call is parallel-safe when it cannot mutate shared sandbox state: a read-only tool, or
 * a `task` spawn of a review-only specialist. Everything else (write/edit/bash, todo/preview
 * updates, generators) runs serially.
 *
 * AP-4 (opts.parallelBuild, flag-gated): when parallel building is enabled, the WRITER task roles
 * (frontend/backend) also become parallel-eligible — their same-path file writes are serialized by the
 * lockedActuator write-lock and disjoint paths run concurrently, so two builder sub-agents can work at
 * once safely. Default OFF ⇒ writers stay serial exactly as before.
 */
export function isParallelSafeToolUse(toolUse: ToolUse, opts?: { parallelBuild?: boolean }): boolean {
  if (toolUse.name === 'task') {
    const role = typeof toolUse.input?.role === 'string' ? toolUse.input.role : '';
    if (PARALLEL_SAFE_TASK_ROLES.has(role)) return true;
    return opts?.parallelBuild === true && PARALLEL_WRITER_ROLES.has(role);
  }
  return PARALLEL_SAFE_TOOLS.has(toolUse.name);
}

/**
 * Could this tool call have PRODUCED anything — a file, a command's effect, a sub-agent's work?
 *
 * 🔴 ROOT CAUSE (autopsy 2b0a3ed5, 2026-09-17). A build whose one and only tool call was
 * `read_file` told the user *"Your files so far are saved — send another message and I'll continue
 * from here."* Nothing had been written. `builtSomethingNow()` asked `totalToolUses > 0`, and a READ
 * is a tool use.
 *
 * ⚠️ DELIBERATELY NOT `!isParallelSafeToolUse(tu)`, though the sets overlap today. That function
 * answers *"can this run concurrently?"*, and under `parallelBuild` it calls a `frontend` sub-agent
 * parallel-safe — which WRITES. Negating it would make a real builder's work read as no work at all,
 * on exactly the flag that is switched on in production. Two questions, two predicates.
 *
 * 🔴 AND NOT A DENY-LIST (autopsy 9c612cdb, Q-988). 2b0a3ed5 answered "not work" only for the parallel-safe
 * READS, so update_todo, update_preview, typecheck, screenshot and every new check counted as built work,
 * and a fresh build stopped after a plan-only turn said its files were saved. Every tool is now classified
 * on purpose in `toolWork.ts`, whose census fails CI on a tool in neither set.
 */
export function toolUseCouldProduceWork(toolUse: ToolUse): boolean {
  if (toolUse?.name === 'task') {
    const role = typeof toolUse.input?.role === 'string' ? toolUse.input.role : '';
    return !PARALLEL_SAFE_TASK_ROLES.has(role);
  }
  return toolNameCouldProduceWork(String(toolUse?.name ?? ''));
}

/**
 * The deterministic reads whose second identical call in one turn is pure waste: same input, same
 * workspace, same answer. LLM-backed tools (second_opinion, consensus) and sub-agents are deliberately
 * NOT here — two of those are not guaranteed to answer the same.
 */
const DEDUPABLE_READS = new Set<string>(['read_file', 'grep', 'glob', 'recall']);

/** A stable key for a tool input — object keys sorted, so `{a,b}` and `{b,a}` are the same call. */
function stableInputKey(v: unknown): string {
  if (Array.isArray(v)) return `[${v.map(stableInputKey).join(',')}]`;
  if (v && typeof v === 'object') {
    return `{${Object.keys(v as Record<string, unknown>).sort().map((k) => `${JSON.stringify(k)}:${stableInputKey((v as Record<string, unknown>)[k])}`).join(',')}}`;
  }
  return JSON.stringify(v ?? null);
}

/**
 * 🔴 ONE TURN, THE SAME FILE READ FOUR TIMES (build 15151196, 2026-09-27). The model asked for
 * `read_file src/App.tsx` four times in one turn and `src/theme.tsx` three times; the reviewer did it
 * again. Every copy was dispatched, and every copy then rode in the context of every later turn — the
 * build's 422k input tokens paid for the same file over and over. Returns, for each index in `idxs`
 * that repeats an EARLIER identical deterministic read in the same turn, the index of that first one.
 * The repeat still gets a tool_result (the API requires one per call) — a short pointer, not the file.
 * PURE.
 */
export function duplicateReadsInTurn(toolUses: readonly ToolUse[], idxs: readonly number[]): Map<number, number> {
  const firstByKey = new Map<string, number>();
  const dupes = new Map<number, number>();
  for (const i of idxs) {
    const tu = toolUses[i];
    if (!tu || !DEDUPABLE_READS.has(tu.name)) continue;
    const key = `${tu.name}\u0000${stableInputKey(tu.input)}`;
    const first = firstByKey.get(key);
    if (first === undefined) firstByKey.set(key, i);
    else dupes.set(i, first);
  }
  return dupes;
}

/** Run `fn` over `items` with at most `limit` in flight; results keep input order. */
async function mapWithConcurrency<T, R>(items: T[], limit: number, fn: (item: T, index: number) => Promise<R>): Promise<R[]> {
  const results: R[] = new Array(items.length);
  let cursor = 0;
  const worker = async (): Promise<void> => {
    for (;;) {
      const i = cursor++;
      if (i >= items.length) return;
      results[i] = await fn(items[i], i);
    }
  };
  const lanes = Array.from({ length: Math.max(1, Math.min(limit, items.length)) }, () => worker());
  await Promise.all(lanes);
  return results;
}

/** WATCHDOG — true once a build has run past its wall-clock cap (pure, testable). */
/** Q-2946: what the model reads when the app is ready and the user's wallet is nearly spent. */
export const FINISH_NOW_STEER = '[FINISH NOW] The app is ready and the user\'s wallet is nearly spent. Write your summary for the user now and stop — no more tool calls will run. Do not start polish or extra features.';
/** Q-2946, layer 2: said once to any build whose wallet is nearly spent (an edit cannot be judged "ready"). */
export const WALLET_NEARLY_SPENT_STEER = '[WALLET NEARLY SPENT] The user\'s balance is almost used up. Finish exactly what the user asked, check it works, and write your summary. Do NOT start optional work — palette or colour clean-ups, refactors, extra features or polish nobody asked for — that would stop this build before it can hand the app over.';
/** Q-2946: the result of any tool the model still asks for after that. */
/**
 * failedbr #2619: the app looked ready, the wallet was nearly spent, and FINISH_NOW stopped every tool, while the
 * builder's last edit (new required fields in a shared type) had not been compiled. The app shipped with a production
 * build that failed. When the compile is behind the latest edit, the builder finishes AFTER one compile instead.
 */
export const FINISH_AFTER_COMPILE_STEER = '[WALLET NEARLY SPENT] The app looks ready, but your latest edit has not been compiled yet. Run the typecheck once and fix any error it reports, so the app still builds; then write your summary. Do not start polish or extra features.';
export const FINISH_NOW_REFUSAL = 'Not run — the app is ready and the user\'s wallet is nearly spent, so this build is finishing. Write your summary now.';

export function buildTimedOut(startMs: number, maxBuildMs: number | undefined, nowMs: number): boolean {
  return typeof maxBuildMs === 'number' && maxBuildMs > 0 && nowMs - startMs >= maxBuildMs;
}

/**
 * The turn a message the user sent DURING the build becomes. Pure.
 *
 * 🔴 "FOLD THIS IN" WAS READ AS "OPTIONAL" (autopsy e6d46cde, 2026-09-30). The user sent *"Archer Ai"*
 * mid-build — after the model had asked them what kind of app they wanted. The engine delivered it,
 * narrated "picked up your message", and the model carried on with the app it had already chosen and
 * never mentioned it again. A short message is the easiest one to skip and often the most important
 * (a name, an answer, a "no"). So the turn now says what the user is owed: act on it, or say how it was
 * read — and account for it in the final reply either way.
 */
export function liveUserMessageTurn(message: string, etaShown?: string | null): string {
  const eta = etaShown && asksHowLong(message)
    ? `They are asking how long it will take. The platform's own estimate, already on their screen: "${etaShown.replace(/\s+/g, ' ').trim()}". Answer with THAT, in their language — never a number of your own. `
    : '';
  // failedbr #1277 (2026-11-20): the user pasted the body of src/game/core/loop.ts mid-build with no words, and it was
  // delivered as an order to "act on it now". Code says WHAT, never what to do with it (pastedSource.ts).
  const code = isCodeWithoutInstruction(message)
    ? 'It is source code with no words: treat it as the user\'s own version of a project file — find the file it matches '
      + '(by its exports and contents) and keep their version unless it breaks the build; if it matches no file, say so in one '
      + 'line and carry on with the app. Never invent a feature from it. '
    : '';
  // failedbr #686 (Q-3215): "Game bnao" became a Snake game; "Game bnao bike race" arrived mid-build and the old
  // "without discarding progress" kept the model on Snake. A message that names a DIFFERENT app is the user's choice.
  return '[USER MESSAGE — sent live during the build.] Act on it now. ' + code
    + 'If it changes WHAT is being built (it names a different app or game than the one underway), the user\'s new choice '
    + 'wins: switch to it, reusing only the files that still fit, and never keep building the old one. Otherwise keep the '
    + 'progress made so far. '
    + 'If it answers a question you asked, build to that answer. If it is unclear what it asks for, '
    + 'say in one line how you read it before you continue. Your final reply must say what you did '
    + `about it. ${eta}\n${message}`;
}

/**
 * Does a live message ask how long the build will take? (autopsy 68f0a486: "इसको बनने में कितना टाइम
 * लगेगा" got "2-3 minutes" from the model while the platform's own line said about four.) Precision-first:
 * a time WORD alone is not the question — "add a time table", "समय सारणी" are features. PURE.
 */
/** How many times one run may continue a reply that the output limit cut off before its first tool call (Q-3223). */
export const MAX_CUT_OFF_CONTINUES = 2;
/** Said to the model when its reply was cut off before it acted. */
export const CUT_OFF_STEER = '[PLATFORM] Your previous reply was cut off at the output limit before you made any tool call, so nothing you announced has happened yet. '
  + 'Do NOT restate the plan. Make the next tool call now — one call, with short arguments (one file, or one task to delegate) — and continue from there.';
/** A build turn that wrote words, no tool call, and was stopped by the output limit (not an empty, starved turn). PURE. */
export function cutOffBeforeActing(t: { truncated: boolean; toolUses: number; text: string | null | undefined; starved: boolean; expectsArtifacts: boolean }): boolean {
  return t.expectsArtifacts && t.truncated && t.toolUses === 0 && !t.starved && String(t.text ?? '').trim().length > 0;
}

export function asksHowLong(message: string): boolean {
  const m = String(message ?? '');
  return /\bhow long\b|\bhow much (?:more )?time\b|\bwhen will (?:it|the app|this|my app) be (?:ready|done|finished)\b|\bkitn[aei] (?:time|der|samay|minute)|\bkab tak\b|\bkitni der\b/i.test(m)
    || /कितन[ाीे]\s*(?:टाइम|समय|देर|मिनट)|कब\s*तक/.test(m);
}

export interface AgentRunResult {
  ok: boolean;
  summary: string;
  steps: number;
  usage: TurnUsage;
  /** Amount billed to the user (D5/D6) for the whole run. */
  billedUsd: number;
  /**
   * Where the build stood when the deterministic readiness scan FIRST judged the app finished, or
   * absent when it never did (see `doneSignal.ts`).
   *
   * 🔎 This is a MEASUREMENT, not an outcome: the route reports how many steps and seconds ran after
   * this point. Nobody knows today whether builds overrun once they are done, and the decision that
   * needs the answer — whether the loop should END itself here rather than merely say so — must not
   * be taken on a belief. Absent means "never judged finished", which is NOT an overrun of zero.
   */
  readyAt?: { step: number; elapsedMs: number; score: number; at?: number };
  /**
   * BR1988 — present (true) ONLY when the user's own Stop (`abortCauseOf === 'user-stop'`) ended this run
   * through its aborted ending, on a fresh-build turn where the readiness check was eligible (done signal
   * on, not an edit, not a project module) and had not yet judged the app finished. Absent in every other
   * case — engine aborts, edits, module turns, success, crashes. See `userStoppedBeforeReady`.
   */
  userStoppedBeforeReady?: true;
  /** T1-budget-ux: the run stopped ONLY because it hit the per-build budget cap (work is saved and the
   *  build can be continued — a fresh run gets a fresh budget window). Lets the client show an honest
   *  "budget reached — continue" state instead of a hard failure. */
  budgetReached?: boolean;
  /**
   * The model's own closing words, kept when the readiness gate replaced them with the platform's
   * not-ready headline (`NOT_READY_HEADLINE`). A later proof that the app works (the route's render
   * rescue) must hand the user THESE words back — not leave our "isn't fully working" sentence on a
   * build it has just upgraded to success and charged for (autopsy 6461025c). Absent ⇒ the summary
   * is already the model's own.
   */
  modelAnswer?: string;
  /**
   * The run stopped ONLY because it hit the wall-clock cap (`buildTimedOut`, AGENTV3_MAX_BUILD_SECONDS).
   *
   * 🔴 WHY THIS EXISTS (admin diagnostics report, 2026-09-10). A build died at 29m59s — one second under
   * the 1800s default — and the diagnostics report gave NO way to tell. Every OTHER outcome this route
   * recognises gets its own `OUTCOME_*` diagnostic code (`OUTCOME_BUILD_SUCCESS`, `OUTCOME_STOPPED`,
   * `OUTCOME_SYNTAX_ERROR`, `OUTCOME_PREVIEW_FAILED`, …) — hitting the wall-clock cap did not, because
   * `AgentRunner` never touches `buildDiag` at all; only the route does, from this return value. A
   * report reader was left to INFER a timeout purely from the coincidence of the duration, which is
   * exactly the "wrong verdict" the fifth absolute rule's honesty step forbids.
   *
   * True on BOTH branches of the `buildTimedOut()` check — the friendly "files so far are saved" one
   * (`ok: true`) and the bare "wasn't making progress" one (`ok: false`) — so the call site can record
   * the outcome honestly either way, rather than mis-reading a real timeout as an ordinary finish.
   */
  timedOut?: boolean;
}

interface ToolResultBlock {
  type: 'tool_result';
  tool_use_id: string;
  // A string, OR an Anthropic content-block array (used to attach a screenshot image so the
  // model can actually SEE the page it captured/drove — vision feedback for browser tools).
  content: string | Array<Record<string, unknown>>;
  is_error: boolean;
}

export class AgentRunner {
  /** B8 — last context reading SENT, so the meter only speaks when it meaningfully changed. */
  private lastContextUsage: ContextUsage | null = null;

  /**
   * Files the truncation guard has already ordered a rewrite of in THIS run.
   *
   * Per-runner rather than per-turn on purpose: the whole point is to notice the SECOND cut-off on a
   * file, which by definition happens on a later turn. Paths only — a bounded handful per build.
   */
  private readonly _truncationSteered = new Set<string>();
  /** P4b — quality monitor + the files this run touched (for the handoff note). Inert unless onQualityEscalate is set. */
  private readonly _quality = new QualityMonitor();
  private readonly _touched: string[] = [];
  /** The ETA line the user was last shown, or null; never throws (see `liveUserMessageTurn`). */
  private shownEta(): string | null {
    try { return this.opts.currentEta?.() ?? null; } catch { return null; }
  }

  constructor(private readonly opts: AgentRunnerOptions) {}

  async run(userPrompt: string): Promise<AgentRunResult> {
    // Every tool this run executes — and every specialist it delegates to — sees THIS run's stop signal
    // (runnerSignal.ts, autopsy aba63ead): a pass whose budget ended can no longer leave a child writing.
    return runWithRunnerSignal(this.opts.signal as AbortSignal | undefined, () => this.runInZone(userPrompt));
  }

  private async runInZone(userPrompt: string): Promise<AgentRunResult> {
    const {
      client,
      dispatcher,
      events,
      model,
      system,
      tools,
      maxTokensPerTurn,
      onlyOpus,
      powerLevel,
      effort,
      thinking,
      maxBudgetUsd,
    } = this.opts;
    // 🔴 THE MODEL A RECORD NAMES IS NOT THE MODEL THE REQUEST CARRIES (Q-970, autopsy 303e8a6f). `model`
    // is the request's `params.model`, and since the three-ladder rewrite (2026-09-14) it is the Claude
    // default every rung overrides — so a Weak build that never ran Claude filed each failed and stopped
    // call under `claude-sonnet-4-6`. Records name what the CHAIN plans to call first; `model` still goes
    // to `client.runTurn` exactly as before, so no provider sees a different value. Runners that describe
    // no chain (a single provider, a test stub) keep the requested id, as they always did.
    const recordModel = (typeof client.plannedModel === 'string' ? client.plannedModel.trim() : '') || model;
    // Bill by explicit power level when set; else fall back to the legacy onlyOpus boolean.
    const billingPower = powerLevel ?? onlyOpus;
    const maxSteps = this.opts.maxSteps ?? 50;
    const agentRole: AgentRole = this.opts.agentRole ?? 'architect';
    const toolConcurrency = Math.max(1, this.opts.toolConcurrency ?? 4);
    const expectsArtifacts = this.opts.expectsArtifacts === true;
    // A read-only specialist still uses the parent workspace: an explicit shared budget binds every role.
    const admission = this.opts.sandboxAdmissionBudget ?? (expectsArtifacts ? createSandboxAdmissionBudget() : null);
    const readinessGate = this.opts.readinessGate === true;
    const lintGate = this.opts.lintGate === true;
    // P-PIPE — build-end dependency-health advisory (OSV/CVE + strong-copyleft). Default-OFF admin flag
    // (AGENTV3_DEPHEALTH_GATE=on); read here directly (self-contained) rather than threaded via opts since it
    // is advisory-only and never influences build control flow. When on, it appends an advisory block to a
    // successful build's summary — it NEVER blocks or fails a build.
    const depHealthGate = envFlag('AGENTV3_DEPHEALTH_GATE');
    // Cap-4 injection — deterministically add a /health route to an Express entry that lacks one, at
    // build-end. Default-OFF admin flag (AGENTV3_OBSERVABILITY_INJECT=on); read here directly (self-contained,
    // advisory-adjacent). Purely additive + persisted via the durable write path; it NEVER blocks a build.
    const observabilityInject = envFlag('AGENTV3_OBSERVABILITY_INJECT');
    // P-PIPE — build-end PRETTIER advisory. Default-OFF admin flag (AGENTV3_PRETTIER_GATE=on); read here
    // directly (self-contained, advisory-only). When on, it appends a non-blocking "N file(s) need
    // formatting" note to a successful build's summary — it NEVER blocks or fails a build.
    const prettierGate = envFlag('AGENTV3_PRETTIER_GATE');
    const maxBuildMs = this.opts.maxBuildMs;
    // E4 — per-turn / per-tool hard caps so a single hung call can't block the build. Defaults are
    // generous ceilings (no legitimate turn/tool reaches them); 0 disables an individual cap.
    const turnTimeoutMs = this.opts.turnTimeoutMs ?? 8 * 60_000;
    const toolTimeoutMs = this.opts.toolTimeoutMs ?? 10 * 60_000;
    // A1 — model-side transcript compaction knobs (env-tunable). keepRecent messages go verbatim;
    // older large tool_results are head+tail trimmed to maxOldToolResultChars. Generous defaults so
    // in-flight work is never touched and only genuinely-stale large file dumps shrink.
    const modelKeepRecent = Math.max(2, parseInt(process.env.AGENTV3_MODEL_COMPACT_KEEP_RECENT || '', 10) || 6);
    const modelMaxOldToolResultChars = Math.max(500, parseInt(process.env.AGENTV3_MODEL_COMPACT_MAX_CHARS || '', 10) || 2_000);
    const buildStartMs = Date.now();
    // The user-wait credit (workClock.ts): read once at the start, then subtracted as it grows.
    const pausedTotal = (): number => { try { const v = Number(this.opts.pausedMs?.() ?? 0); return Number.isFinite(v) && v > 0 ? v : 0; } catch { return 0; } };
    const pausedAtStart = pausedTotal();
    /** "Now" on this runner's WORKING clock — wall time minus the user waits since it started. */
    const workNow = (): number => Date.now() - (pausedTotal() - pausedAtStart);
    /** Set once the app is ready and `finishWhenReady` says the wallet is nearly spent (Q-2946). */
    let finishOnly = false;
    /** Q-2946: the nearly-spent-wallet instruction is given once per run. */
    let walletSteerSent = false;
    /**
     * 🔴 THE TIME BUDGET, TOLD TO THE MODEL (f04421ef autopsy, 2026-09-13).
     *
     * The wall clock already existed here as a GUILLOTINE — `buildTimedOut` below ends the build and
     * `maxBuildMs` bounds it — and the model was never told any of it. So on a build whose prompt was
     * "finish/fix the app", it generated tests and installed a dev dependency with ninety seconds of
     * budget left, because nothing gave it a reason to believe the job was nearly out of time.
     *
     * This set is what keeps each stage to ONE delivery: a budget warning repeated every turn is noise
     * the model learns to skim, which is how a real warning stops working.
     */
    const budgetStagesSent = new Set<BudgetStage>();
    // Total tool calls across the whole run — a build that never called a tool built nothing.
    let totalToolUses = 0;
    // …and of those, completed effect-capable tools (or observed partial effects before an error).
    // An attempted/refused writer is not saved work. A build that only ever read a file
    // has not built anything, however many reads it made — see `toolUseCouldProduceWork`.
    let producingToolUses = 0;
    // Turns whose only tool calls were update_todo (todoOnlyTurn.ts, autopsy 9c612cdb): every one is reported
    // through `onTodoOnlyTurn`, and the first is handed back with the rule (once per run).
    let todoOnlySteered = false;
    // …and after one, the plan tool is withdrawn until real work is done (autopsy ca99778e — see `toolsThisTurn`).
    let todoWithdrawal: TodoWithdrawal = 'offered';
    let plannedOnlyBefore = false;
    // ONE place answering "is there something to resume from", so the four abort/timeout/step-cap
    // exits below can never drift into disagreeing with each other (or with the route's own
    // `writtenFiles`-based billing decision — see `hasExistingFiles`'s doc comment for the report
    // this closes). `totalToolUses` alone only sees work done BY THIS loop; a fast-lane handoff can
    // hand this loop a non-empty workspace before it ever runs a turn.
    //
    // ⚠️ `producingToolUses`, NOT `totalToolUses` (autopsy 2b0a3ed5): a build whose only tool call was
    // `read_file` produced nothing, and telling that user their files were saved is precisely the
    // "never claim the user did something they did not do" rule this module's summary text states.
    const builtSomethingNow = (): boolean =>
      producingToolUses > 0 || this.opts.hasExistingFiles?.() === true;
    // The third state every ending can be in (autopsy 303e8a6f): nothing of ours, but the platform's seed is there.
    const endingContext = (): { builtSomething: boolean; seed: SeedState | null; providerFault: boolean } => {
      const builtSomething = builtSomethingNow();
      let providerFault = false;
      try { providerFault = this.opts.providerFaultNow?.() === true; } catch { /* a verdict we cannot read is not an outage */ }
      return { builtSomething, seed: builtSomething ? null : this.opts.seedState?.() ?? null, providerFault };
    };
    // How many times we've nudged a build that only NARRATED (described its plan / said it would
    // "assign the frontend expert") without calling a single tool. The model often plans out loud
    // on its first turn; terminating there is the "model replied without building" bug. We instead
    // push it to ACT, up to this cap (then give up honestly to avoid an endless narration loop).
    let noBuildNudges = 0;
    /** Times a prose-ended turn was handed the readiness blockers and told to continue (unfinishedResume.ts). */
    let unfinishedResumes = 0;
    /** Times a turn that ended with unstyled screens was handed the class list (stylePolishResume.ts). */
    let styleResumes = 0;
    /**
     * The model's own reply at the moment it declared the app finished, kept when a style resume follows
     * (autopsy d382b398). That reply describes the APP; the reply after the resume answers OUR instruction
     * ("Done — I added all the missing CSS rules to src/index.css …") and replaced it as the build's summary.
     */
    let summaryBeforeStyleResume: string | null = null;
    /** When OUR style hand-back started its pass, and the READY health it started from (stylePassCap.ts). */
    let styleResumeStartedAt: number | null = null;
    let styleResumeHealth: { score: number; ready: boolean; blockers: string[]; warnings: string[]; tier: string; unassessed?: boolean } | undefined;
    const previewLiveNow = (): boolean => { try { return typeof (dispatcher as any).hasPublishedPreview === 'function' && (dispatcher as any).hasPublishedPreview() === true; } catch { return false; } };
    const MAX_BUILD_NUDGES = 2;
    // failedbr #677 / #669 (Q-3223): an announcement cut off at the output limit is not a model that chose not to act.
    let cutOffContinues = 0;

    // The first thing the model reads is the user's request — and a pasted or attached one-file game IS a request that can
    // carry megabytes of base64 media. It is hidden here, once, exactly as the tool results are in `toBlock` (autopsy: single-file game).
    const promptForModel = elideEmbeddedMedia(userPrompt).text;
    const messages: unknown[] = [{ role: 'user', content: this.opts.platformRequest ? asPlatformRequest(promptForModel) : promptForModel }];
    // This conversation holds one message, so no file is in its context yet (autopsy de3bb2bb) — see
    // `ToolDispatcher.beginConversation`. A repair pass on the architect's dispatcher starts fresh too.
    if (typeof dispatcher.beginConversation === 'function') dispatcher.beginConversation();
    /** Changes the dispatcher had made before this run — so a repair pass can ask about ITSELF (repairClaim.ts). */
    const changesAtRunStart = typeof dispatcher.changeCount === 'function' ? dispatcher.changeCount() : 0;
    /**
     * Did THIS run write anything — the builder's own work, not the platform's seed laid before the run began (failedbr #2487,
     * Q-3246: "judged finished at step 3 (100/100)" before the builder had written one file; the seeded game kit is a complete
     * app structurally, so the done check and the readiness mark measured OUR seed and could tell the builder to stop before
     * it built a single thing the user asked for). Falls back to `wroteAnything()` for a dispatcher that cannot count.
     */
    const wroteThisRunNow = (): boolean => (typeof dispatcher.changeCount === 'function' ? dispatcher.changeCount() - changesAtRunStart > 0 : dispatcher.wroteAnything());
    let explorationProgress = initialExplorationProgress(changesAtRunStart);
    let explorationNarrated = false;
    /**
     * The dispatcher's change count when OUR last end-of-turn hand-back (style / unfinished) was pushed, and which
     * one it was — so its reply can be checked against what it really did (autopsy db07e0af, repairClaim.ts).
     */
    let changesAtHandBack: number | null = null;
    let handBackKind: 'style' | 'unfinished' = 'style';
    let handBackIgnoredNoted = false;
    const markHandBack = (kind: 'style' | 'unfinished'): void => {
      if (typeof dispatcher.changeCount !== 'function') return;
      changesAtHandBack = dispatcher.changeCount();
      handBackKind = kind;
      handBackIgnoredNoted = false;
    };
    // Wall-clock CREATION time of each message, parallel to `messages` (which stays exactly the
    // Claude-API shape — never mutated). Persisted copies are stamped from this so a reopened
    // session interleaves prose with the timeline in the LIVE order: the assistant message is
    // created BEFORE its tools run, but the whole turn is only written AFTER they finish — an
    // end-of-write stamp made every reopened turn read backwards (action rows above their prose).
    const messageTs: number[] = [Date.now()];
    // 🔴 WHO WROTE EACH USER TURN (autopsy 1be16985, 2026-10-01). Every steer the engine injects —
    // a nudge, a resume, a checkpoint, a repair pass's own instruction — travels as `role: 'user'`,
    // and the persisted copy was indistinguishable from what the person typed, so a reopened session
    // showed "The app is built and compiles. These pages do not match…" as the user's own bubble. The
    // indices of platform-authored turns are kept here and stamped `origin: 'platform'` on the
    // PERSISTED copy only (the live array stays the exact API shape), and the restore skips them.
    const platformMsgIdx = new Set<number>();
    if (this.opts.platformRequest) platformMsgIdx.add(0);
    /** Push an engine-authored user turn: transcript, its timestamp and its origin move together. */
    const pushPlatformTurn = (content: unknown): void => {
      messages.push({ role: 'user', content });
      messageTs.push(Date.now());
      platformMsgIdx.add(messages.length - 1);
    };
    const usage: TurnUsage = {
      inputTokens: 0,
      outputTokens: 0,
      cacheCreationInputTokens: 0,
      cacheReadInputTokens: 0,
    };

    // The cache shares ride along so the budget guard prices them at their real rates (Q-343).
    const billed = (): number => billedAmountUsd(usage, billingPower);

    // ── Durable persistence (D7), all best-effort — a store error never breaks the build. ──
    const persistence = this.opts.persistence;
    const now = persistence?.now ?? (() => Date.now());
    let persistedCount = 0;
    const persistCreate = async (): Promise<void> => {
      if (!persistence) return;
      try {
        await persistence.store.create({
          id: persistence.conversationId,
          userId: persistence.userId,
          workspaceId: persistence.workspaceId,
          title: persistence.title,
          messages: compactMessagesForPersist(messages).map((m, i) => {
            if (!m || typeof m !== 'object') return m;
            let out = m as Record<string, unknown>;
            if (out.ts === undefined) out = { ...out, ts: messageTs[i] ?? now() };
            if (platformMsgIdx.has(i)) out = { ...out, origin: 'platform' };
            return out;
          }),
          createdAt: now(),
        });
        persistedCount = messages.length;
      } catch {
        /* persistence is best-effort */
      }
    };
    // Stamp persisted message COPIES with their real creation time (from messageTs) so a reopened
    // session interleaves prose with the durable timeline in the LIVE order. The live `messages`
    // array is never touched — it stays exactly the Claude-API shape the model consumes.
    const stampForPersist = (msgs: unknown[], startIdx: number, fallback: number): unknown[] =>
      msgs.map((m, i) => {
        if (!m || typeof m !== 'object') return m;
        let out = m as Record<string, unknown>;
        if (out.ts === undefined) out = { ...out, ts: messageTs[startIdx + i] ?? fallback };
        if (platformMsgIdx.has(startIdx + i)) out = { ...out, origin: 'platform' };
        return out;
      });
    // Persist any transcript turns added since the last call, plus the latest usage/billing and
    // (optionally) a terminal status. Uses appendMessages when there are new turns, else update.
    // Every persisted turn is COMPACTED first (base64 screenshots stripped, giant tool payloads
    // truncated) so a single turn can't exceed the store's per-write limit — and if a write still
    // fails, an unwritable (poison) slice is SKIPPED with an honest marker instead of stalling
    // persistence forever. A tiny marker write is the discriminator between "this slice is
    // unwritable" and "the store is down": if even the marker fails, persistedCount is NOT
    // advanced, so the next persist retries the whole slice — a transient outage self-heals
    // exactly like it did before this hardening.
    const persist = async (status?: ConversationStatus): Promise<void> => {
      if (!persistence) return;
      const startIdx = persistedCount;
      const fresh = messages.slice(startIdx);
      const patch = { usage: { ...usage }, billedUsd: billed(), updatedAt: now(), ...(status ? { status } : {}) };
      const append = async (payload: unknown[]): Promise<void> => {
        if (payload.length) await persistence.store.appendMessages(persistence.conversationId, stampForPersist(payload, startIdx, patch.updatedAt), patch);
        else await persistence.store.update(persistence.conversationId, patch);
        persistedCount = messages.length;
      };
      try {
        await append(compactMessagesForPersist(fresh));
      } catch {
        try {
          // Second chance: much smaller payload bounds.
          await append(compactMessagesForPersist(fresh, { aggressive: true }));
        } catch {
          if (fresh.length) {
            try {
              await persistence.store.appendMessages(
                persistence.conversationId,
                [{ role: 'assistant', content: `[${fresh.length} build step(s) were too large to save and were omitted from the saved transcript]`, ts: patch.updatedAt }],
                patch,
              );
              // The store accepted a write → the slice itself is the problem. Skip it so the
              // transcript keeps growing and the final status lands.
              persistedCount = messages.length;
            } catch { /* store unreachable — keep persistedCount so the next persist retries */ }
          }
        }
      }
    };
    await persistCreate();

    // Slice 2 — weak-tier mid-build checkpoint state. Config is read once (env is stable per build);
    // the counters advance in the loop. Inert unless this is a weak build AND AGENTV3_WEAK_CHECKPOINT=on.
    const weakBuild = this.opts.weakBuild === true;
    const weakCkptCfg = weakCheckpointConfig();
    let checkpointNudges = 0;
    // Slice 2 — mid-build ERROR-TREND checkpoint (QuizArena autopsy, admin-mandated): every
    // `interval` steps peek at the tsc error count; two flat/rising non-zero peeks = the builder is
    // grinding, not converging → fire the endgame repair NOW (once per run) instead of at the cap.
    const trendCfg = errorTrendConfig();
    const trendCounts: number[] = [];
    let trendFired = false;
    // Slice 3 — step-limit AUTO-RESUME ("pause, not death"): a NOT-ready build at the cap gets a
    // bounded extension (default 1 × half the base cap; AGENTV3_STEP_RESUME=off disables) instead of
    // dying. The wall-clock watchdog still rules over everything, so this can never run away.
    let stepCap = maxSteps;
    let stepResumesLeft = stepResumeBudget();
    /**
     * Record ONE model call made OUTSIDE the step loop (Q-1011).
     *
     * The loop's three `onLlmCall` emitters each carry fields only the loop knows (tool counts, the
     * chain's own split times, a stop's cause). An off-loop call has none of those, and inventing
     * them would put numbers in the report that nothing measured — so this records exactly what such
     * a call really knows, and nothing more. Best-effort, like every other emitter here: a throw in
     * diagnostics never breaks a build.
     */
    const recordOffLoopCall = (c: {
      model: string;
      prompt: string;
      text: string;
      stopReason: string | null;
      usage?: { inputTokens: number; outputTokens: number };
      startedAt: number;
      ok: boolean;
      error?: string;
    }): void => {
      try {
        this.opts.onLlmCall?.({
          model: c.model,
          promptPreview: c.prompt.slice(0, PROMPT_PREVIEW_HEAD),
          promptChars: c.prompt.length,
          responsePreview: c.text.slice(0, PROMPT_PREVIEW_HEAD),
          responseChars: c.text.length,
          finishReason: c.stopReason,
          toolCalls: 0, // an off-loop repair call is given no tools
          inputTokens: c.usage?.inputTokens ?? 0,
          outputTokens: c.usage?.outputTokens ?? 0,
          latencyMs: Date.now() - c.startedAt,
          ok: c.ok,
          ...(c.error ? { error: c.error } : {}),
        });
      } catch { /* diagnostics capture is best-effort */ }
    };

    /**
     * ONE bounded batch repair call, shared by the trend checkpoint and the step-cap endgame.
     *
     * 🔴 TWO DEFECTS LIVED HERE, AND BOTH ARE FIXED (build report 9c612cdb, Q-1011).
     *
     * 1. **The call was invisible.** It goes straight to `client.runTurn`, outside the step loop, so
     *    `onLlmCall` never fired for it — success or failure. Every autopsy reads `llmCalls`, so a
     *    repair pass that spent a minute and a batch of tokens left no row at all: the one place a
     *    reader would look to ask "what did the endgame actually do?" showed nothing.
     * 2. **The 150 s deadline could not stop it.** `withDeadline` hands a signal down to
     *    `runEndgameRepair`, which checks it BETWEEN steps — but this function passed
     *    `this.opts.signal` (the BUILD's), so once the deadline fired the model call carried on
     *    burning tokens for an answer nothing would read. A deadline that cannot cancel is a comment.
     *
     * 🔑 The signal is now the CALLER's, and the call sites pass the build's signal as `withDeadline`'s
     * `parent` — so the one signal fires on the deadline OR a user's Stop. Switching to the deadline's
     * signal alone would have fixed the deadline by breaking Stop, which is not a fix.
     */
    const endgameBatchRepair = async (
      errorText: string,
      files: Array<{ path: string; content: string }>,
      signal?: AbortSignal,
    ) => {
      const startedAt = Date.now();
      const prompt = elideEmbeddedMedia(repairUserPrompt(userPrompt, errorText, files)).text;
      try {
        const turn = await client.runTurn({
          model,
          system: repairSystemPrompt(dispatcher.frameworkId),
          messages: [{ role: 'user', content: prompt }],
          maxTokens: maxTokensPerTurn,
          // The deadline's signal when the caller handed one down; the build's otherwise, which is
          // exactly what every caller got before this parameter existed.
          signal: signal ?? this.opts.signal,
        });
        recordOffLoopCall({
          // The RECORD names the chain's plan (`recordModel`), exactly like the loop's own rows — never the
          // bare request id, which on a Weak build is a Claude id that never ran (303e8a6f Q-970). The
          // value handed to `client.runTurn` above is unchanged.
          model: turn.model ?? recordModel, prompt, text: turn.text ?? '',
          stopReason: turn.stopReason, usage: turn.usage, startedAt, ok: true,
        });
        return parseFileBlocks(turn.text ?? '');
      } catch (err) {
        recordOffLoopCall({
          model: recordModel, prompt, text: '', stopReason: null, usage: undefined, startedAt, ok: false,
          error: err instanceof Error ? err.message : String(err),
        });
        throw err;
      }
    };

    let steps = 0;
    // LOOP BREAKER (repeated-probe autopsy 2026-07-21): one state per build run. When the model re-issues
    // the EXACT same non-progressing tool call to the threshold, inject a corrective steer so it changes
    // approach instead of looping to the step cap (a weak build ran the same empty grep ~6 times → ok:None).
    const repeatProbe = newRepeatProbeState();
    let finalLoopSteerSent = false;
    let noOpTurnsAfterFinal = 0;
    const loopGuardOn = loopGuardEnabled();
    const loopThreshold = loopGuardThreshold();
    // The first readiness measurement belongs to the BUILD, not a resume-loop iteration or exit kind.
    let readyMark: ReadyMark | null = null;
    try {
      // eslint-disable-next-line no-labels
      stepResumeLoop: for (;;) {
      // THE DONE SIGNAL (doneSignal.ts) — the readiness scan already runs in here; this is the half of
      // its answer nobody read. `readyMark` is the MEASUREMENT (when was this app first finished?) and
      // is recorded whether or not the model acts on the steer.
      const doneCfg = doneSignalConfig();
      let doneSignalled = false;
      let doneLastCheckedAt = 0;
      /** A due done-check skipped because its step failed — the next clean step runs it (autopsy 6ae30b33). */
      let doneMissedAt: number | undefined;
      // The ONE ending for an aborted build — reached between turns, and (since autopsy 2720e553) also
      // from INSIDE a turn, when the stop cancelled the model call this loop was waiting on.
      const endAborted = async () => {
        const cause = abortCauseOf(this.opts.signal as AbortSignal);
        const summary = cause === 'wallet-empty' && this.opts.balanceEmptyNotice
          ? this.opts.balanceEmptyNotice()
          : abortSummary(cause, {
          minutes: buildClockMinutes(maxBuildMs, Date.now(), events.startedAt),
          ...endingContext(),
        });
        // 🔴 A PASS'S OWN BUDGET IS NEVER THE BUILD'S ENDING (autopsy aba63ead, failedbr #2475). A repair runner
        // shares the build's event stream and conversation, so its terminal `done` used to become the BUILD's:
        // the report's `ok` turned false and its summary read "This repair had used its time…" on a build that
        // had delivered, and the chat was marked stopped. A pass-budget ending is reported the way a specialist's
        // is — a non-terminal `agent_done` — and the conversation keeps the status the build gives it.
        if (isPassBudgetCause(cause)) {
          await persist();
          events.emit({ type: 'agent_done', agent: agentRole, ok: false, summary, ts: Date.now() });
        } else {
          await persist('stopped');
          events.emit({ type: 'done', ok: false, summary, ts: Date.now() });
        }
        // BR1988 — a MEASUREMENT for the route, never a decision here: the user's own Stop ended this run
        // before the readiness check (which was eligible on this turn) ever judged the app finished.
        let stoppedBeforeReady = false;
        try {
          stoppedBeforeReady = userStoppedBeforeReady({
            cause, readyMarked: readyMark != null, doneSignalEnabled: doneCfg.enabled,
            editingExistingApp: this.opts.editingExistingApp === true,
            projectModule: this.opts.projectModule?.() ?? null,
          });
        } catch { stoppedBeforeReady = false; }
        return { ok: false, summary, steps, usage, billedUsd: billed(), ...(readyMark ? { readyAt: readyMark } : {}), ...(stoppedBeforeReady ? { userStoppedBeforeReady: true as const } : {}) };
      };
      while (steps < stepCap) {
        if (admission?.exhausted && !this.opts.signal?.aborted) {
          try { this.opts.onNote?.({ code: 'SANDBOX_ADMISSION_EXHAUSTED', message: SANDBOX_ADMISSION_BLOCKED }); } catch { /* observation only */ }
          await persist('error');
          events.emit({ type: 'done', ok: false, summary: SANDBOX_ADMISSION_BLOCKED, ts: Date.now() });
          return { ok: false, summary: SANDBOX_ADMISSION_BLOCKED, steps, usage, billedUsd: billed(), ...(readyMark ? { readyAt: readyMark } : {}) };
        }
        steps++;

        // The build was aborted — end between turns, and say WHY it really stopped.
        //
        // This branch used to answer "Build stopped by the user." for all SIX causes that fire an
        // abort, and the old comment ("User pressed Stop (or the build was cancelled)") shows it knew
        // there was more than one. A real 35.8-minute build that hit the 30-minute watchdog therefore
        // told the user they had stopped it — admin, verbatim: "maine nahi roki, khud ruki hai bhai".
        //
        // Worse than the false blame: because this branch sits ABOVE the watchdog branch below, the
        // watchdog's own message — *your files so far are saved, send another message and I'll continue
        // from here* — was unreachable. The user was blamed AND not told the work had survived.
        // `abortSummary` now carries that recovery line for every cause where it is TRUE, which is what
        // acknowledged effects or existing files decide: claiming saved work when none was written would be the same
        // dishonesty pointing the other way.
        if (this.opts.signal?.aborted) return endAborted();

        // WATCHDOG — wall-clock cap. Once the build has run past its time limit, stop honestly with
        // whatever was produced instead of looping for 20-30 minutes. A build that DID write files is
        // reported ok:true (the work is real and resumable); one that produced nothing is ok:false.
        if (buildTimedOut(buildStartMs, maxBuildMs, workNow())) {
          const minutes = buildClockMinutes(maxBuildMs, Date.now(), events.startedAt) ?? Math.round((maxBuildMs as number) / 60000);
          const ending = endingContext();
          const builtSomething = ending.builtSomething;
          const summary = timedOutSummary(minutes, ending);
          await persist(builtSomething ? 'complete' : 'stopped');
          events.emit({ type: 'done', ok: builtSomething, summary, ts: Date.now() });
          return { ok: builtSomething, summary, steps, usage, billedUsd: billed(), timedOut: true, ...(readyMark ? { readyAt: readyMark } : {}) };
        }

        // OUR STYLE PASS HAS A CAP OF ITS OWN (stylePassCap.ts, r6–r10 autopsy). It only ever starts on a build
        // the gate already judged READY, so on expiry the build ends as that READY build, with the model's own
        // summary of the app — not a step-limit or timeout message about polish nobody asked for.
        if (stylePassCapHit(styleResumeStartedAt, Date.now())) {
          const passMs = Date.now() - (styleResumeStartedAt as number);
          try { this.opts.onNote?.({ code: 'STYLE_PASS_CAPPED', message: `style pass ended by its time cap after ${Math.round(passMs / 1000)}s` }); } catch { /* a note never fails a build */ }
          const summary = summaryBeforeStyleResume ?? 'Build complete.';
          await persist('complete');
          events.emit({ type: 'done', ok: true, summary, ts: Date.now(), ...(styleResumeHealth ? { readiness: styleResumeHealth } : {}) });
          return { ok: true, summary, steps, usage, billedUsd: billed(), ...(readyMark ? { readyAt: readyMark } : {}) };
        }

        // Full Team mid-build steering (Fix 60): drain the messages the user sent while the team was
        // working and inject each as a REAL user turn, so this very model call acts on them. The
        // narration ack is the honest "picked up" signal (the route already acked "queued" instantly).
        const steered = this.opts.steerPoll?.() ?? [];
        for (const sm of steered) {
          messages.push({ role: 'user', content: liveUserMessageTurn(sm, this.shownEta()) });
          messageTs.push(Date.now()); // the person's own words: a user turn, kept in step with its timestamp
          events.emit({ type: 'narration', agent: agentRole, text: `📨 The team picked up your message: “${sm.slice(0, 160)}${sm.length > 160 ? '…' : ''}”`, ts: Date.now() });
        }

        // A unique id for this turn — ties the streamed deltas to their final
        // narration line so the client can finalize (not duplicate) the line.
        const turnId = `t${steps}-${Date.now()}`;

        // #4 — what we're about to ask: a head preview of the prompt (system + the latest turn).
        const lastMsg = messages[messages.length - 1] as { content?: unknown } | undefined;
        const lastMsgText = typeof lastMsg?.content === 'string' ? lastMsg.content : JSON.stringify(lastMsg?.content ?? '');
        // NEVER MATERIALIZE THE WHOLE PROMPT TO TAKE A PREVIEW OF ITS HEAD (autopsy debc468c).
        //
        // The report that found this recorded `promptChars: 76,543,256` — a real 76 MB last message
        // (a tool result), which this line then CONCATENATED into a second 76 MB string, purely so
        // that ~800 characters of its head could be stored. Two copies of 76 MB, on every turn of
        // every build, inside a Cloud Run container with a fixed memory ceiling.
        //
        // The size is still reported exactly — it is summed rather than measured off a string that
        // no longer needs to exist.
        const systemText = this.opts.replyVoice ? bindReplyLanguage(system, this.opts.replyVoice()) : system ?? '';
        const promptChars = systemText.length + SEPARATOR.length + lastMsgText.length;
        const promptPreview = `${systemText.slice(0, PROMPT_PREVIEW_HEAD)}${SEPARATOR}${lastMsgText.slice(0, PROMPT_PREVIEW_HEAD)}`;
        const llmStartedAt = Date.now();
        let turn: TurnResult;
        let turnTimeoutSignal: AbortSignal | undefined;
        try {
          // E4 — cap the model call so a hung provider (socket open, no bytes, no error) can't block
          // the whole build. The wall-clock watchdog only runs BETWEEN turns, so without this a single
          // stalled turn would never return control to it.
          // A1 — bound the transcript SENT to the model (recent turns verbatim, older large
          // tool_results head+tail trimmed). The full `messages` array is untouched (persistence +
          // the next turn's own compaction both read from it), so this only shrinks the network
          // payload — the fix for the 233KB prompt that timed out the cheap floor. No-op on a small
          // build. Disabled by setting transcriptKeepRecent to 0 turns is not offered; instead
          // AGENTV3_MODEL_COMPACT=off bypasses entirely for a clean A/B if ever needed.
          let modelMessages = envKillSwitch('AGENTV3_MODEL_COMPACT')
            ? messages
            : tokenCompactEnabled()
              // P3a (AGENTV3_TOKEN_COMPACT) — verbatim until ~50% of the window, then gentle, then tight.
              ? compactForBudget(messages, systemText.length, compactTranscriptForModel).messages
              : compactTranscriptForModel(messages, { keepRecentMessages: modelKeepRecent, maxOldToolResultChars: modelMaxOldToolResultChars });
          // P3b (AGENTV3_WORKING_SET) — the fresh on-disk content of recently touched files, appended last.
          if (workingSetEnabled() && typeof dispatcher.readForWorkingSet === 'function') {
            try {
              const wsCfg = workingSetConfig();
              const paths = recentlyTouchedPaths(messages, wsCfg.files);
              if (paths.length) {
                const files: Array<{ path: string; content: string }> = [];
                for (const p of paths) {
                  const c = await dispatcher.readForWorkingSet(p);
                  if (typeof c === 'string') files.push({ path: p, content: c });
                }
                modelMessages = withWorkingSet(modelMessages, workingSetBlock(files, wsCfg));
              }
            } catch { /* the working set is advisory — never blocks a turn */ }
          }
          // Held in its own binding so the catch below can tell THIS clock firing from a stop (autopsy 9c612cdb).
          turnTimeoutSignal = turnTimeoutMs > 0 && typeof AbortSignal.any === 'function' && typeof AbortSignal.timeout === 'function'
            ? AbortSignal.timeout(turnTimeoutMs)
            : undefined;
          const turnCall = client.runTurn({
            model,
            system: systemText,
            messages: modelMessages,
            tools: toolsThisTurn(tools, todoWithdrawal),
            maxTokens: maxTokensPerTurn,
            thinking,
            effort,
            ...(this.opts.stopAtReasoningRung ? { stopAtReasoningRung: true } : {}),
            // A Stop cancels THIS call, not only the next one (stopSignal.ts). Before this the loop
            // noticed a stop only between turns, after paying for the call already in flight.
            signal: turnTimeoutSignal
              ? AbortSignal.any([...(this.opts.signal ? [this.opts.signal] : []), turnTimeoutSignal])
              : this.opts.signal,
            onText: (delta) =>
              events.emit({ type: 'stream_delta', agent: agentRole, id: turnId, kind: 'text', delta, ts: Date.now() }),
            // The reasoning channel reaches the user's chat ONLY when it is switched on — default off
            // since 2026-09-20 (thinkingStream.ts explains what that does and, more importantly, what
            // it does not: the tokens are spent either way, and the blank-screen heartbeat below is
            // untouched). Not emitting also keeps the bytes off a phone's connection.
            ...(streamThinkingToChat()
              ? {
                  onThinking: (delta: string) =>
                    events.emit({ type: 'stream_delta', agent: agentRole, id: turnId, kind: 'thinking', delta, ts: Date.now() }),
                }
              : {}),
          });
          // 🔴 THE SCREEN GOES BLANK EXACTLY HERE (autopsy 2b0a3ed5). Everything the user sees comes
          // from events, and between sending this call and receiving its answer there are none — so a
          // 55.7-second turn showed them nothing for 55.7 seconds, and they stopped the build.
          //
          // An elapsed clock is a MEASUREMENT, not an estimate, so it may always be shown; the module
          // it comes from explains why that distinction is the whole justification. It carries a
          // stable `id`, so the surface replaces one line instead of appending a new one every 15 s.
          // ⏱️ The number is the USER'S wait (the build's stream start), never this call's age — the call only
          // decides WHEN to speak (autopsy 303e8a6f: 23 s into the build the line said "11s so far").
          const stopWorkingHeartbeat = startWorkingHeartbeat((elapsedMs) => {
            events.emit({ type: 'narration', agent: agentRole, text: workingLine(elapsedMs), ts: Date.now(), id: WORKING_LINE_ID });
          }, { originMs: events.startedAt });
          try {
            turn = turnTimeoutMs > 0
              ? await withTimeout(turnCall, turnTimeoutMs, `model turn ${steps}`)
              : await turnCall;
          } finally {
            stopWorkingHeartbeat();
          }
        } catch (err) {
          // A stop that cancelled this call is the build ending as asked — not a failed model turn. But the call
          // WAS running, and for how long is the one fact that explains a long silence before the Stop (autopsy
          // 15e69839: the call in flight had run ~3 minutes and appeared nowhere in the report). Recorded as a
          // stopped call — `recordLlmCall` turns it into LLM_CALL_STOPPED, info, never a provider failure.
          //
          // 🔴 …AND A STOP IS NOT ALWAYS THE USER'S (autopsy 9c612cdb, Q-998). The post-build review that OUR
          // 45-second budget cut off took this same path and was recorded as "cancelled because the build was
          // stopped" — a build nobody stopped — under the nominal model id, so the report could not say which
          // engine had been running it, or whose clock ended it. Whose decision it was is on the signal
          // (`abortCauseOf`); `stoppedCallFields` decides how it is recorded, for every cause the code defines:
          //   the user's Stop and an unknown cause → EXACTLY the record above, key for key;
          //   our clock → a budget end (LLM_CALL_BUDGET_ENDED), naming the clock and the engine it was on;
          //   our platform → a stopped call naming the platform event and the engine.
          if (this.opts.signal?.aborted && isBuildStoppedError(err)) {
            const stop = stoppedCallFields(abortCauseOf(this.opts.signal as AbortSignal), err, recordModel);
            try {
              this.opts.onLlmCall?.({
                model: stop.model, promptPreview, promptChars,
                responsePreview: '', responseChars: 0, finishReason: null, toolCalls: 0,
                inputTokens: 0, outputTokens: 0, latencyMs: Date.now() - llmStartedAt,
                ok: false, error: stop.error, ...stop.extra,
              });
            } catch { /* diagnostics capture is best-effort */ }
            return endAborted();
          }
          // 🔴 OUR PER-TURN STALL GUARD, NOT A STOP (autopsy 9c612cdb, sibling of Q-998). The turn's signal
          // also carries the per-turn timeout, and a provider chain that honours it ends the call with the
          // SAME stop error — which is not a stop: nobody stopped this build. Read as one, the stalled turn
          // was recorded as "cancelled because the build was stopped" and the run ended with "Error: Stopped —
          // the build was asked to stop", while the honest stall ending below (what was saved, how to carry
          // on) was unreachable whenever this clock fired a tick before `withTimeout`'s. It is the timeout it
          // is, worded exactly as `withTimeout` words it, so it takes the same path from here.
          if (isBuildStoppedError(err) && !this.opts.signal?.aborted && turnTimeoutSignal?.aborted) {
            err = new Error(`model turn ${steps} timed out after ${turnTimeoutMs}ms`);
          }
          // #4 — capture the FAILED model turn before it propagates (provider error, timeout, …).
          // No rung reported who it was, so the row names the chain's PLAN, never the request's Claude id.
          try {
            this.opts.onLlmCall?.({
              model: recordModel, promptPreview, promptChars,
              responsePreview: '', responseChars: 0, finishReason: null, toolCalls: 0,
              inputTokens: 0, outputTokens: 0, latencyMs: Date.now() - llmStartedAt,
              ok: false, error: err instanceof Error ? err.message : String(err),
            });
          } catch { /* diagnostics capture is best-effort */ }
          // E4 — a per-turn TIMEOUT is a stalled provider, not a code error: stop honestly (respecting
          // whatever was already built, exactly like the wall-clock watchdog) instead of blocking or
          // reporting a hard crash. Any other error keeps the existing propagate → outer-catch path.
          const isTurnTimeout = err instanceof Error && /timed out after/.test(err.message);
          if (isTurnTimeout) {
            const minutes = Math.max(1, Math.round(turnTimeoutMs / 60000));
            const ending = endingContext();
            const builtSomething = ending.builtSomething;
            const summary = stalledModelSummary(minutes, ending);
            await persist(builtSomething ? 'complete' : 'error');
            events.emit({ type: 'done', ok: builtSomething, summary, ts: Date.now() });
            return { ok: builtSomething, summary, steps, usage, billedUsd: billed(), ...(readyMark ? { readyAt: readyMark } : {}) };
          }
          throw err;
        }
        // #4 — capture the successful model turn (finish reason 'max_tokens' = truncated output).
        // Quiz-app autopsy 2026-07-17: record the model that ACTUALLY answered (TurnResult.model —
        // e.g. a GLM rung behind the multi-provider chain), not the requested id, so the report's
        // llmCalls agree with providerDelivery/builtBy instead of labelling a GLM turn "claude-haiku".
        // A rung that answers without naming its model falls back to the chain's plan (Q-970), and only a
        // runner that describes no chain falls back to the requested id.
        try {
          this.opts.onLlmCall?.({
            model: turn.model ?? recordModel, promptPreview, promptChars,
            responsePreview: turn.text, responseChars: turn.text.length,
            finishReason: turn.stopReason, toolCalls: turn.toolUses.length,
            inputTokens: turn.usage.inputTokens, outputTokens: turn.usage.outputTokens,
            // The row names the rung that answered, so its own time rides with it (autopsy 303e8a6f); the
            // caller's wait stays `latencyMs`, which is what preparation is measured against.
            latencyMs: Date.now() - llmStartedAt, ...answerTimeOf(turn), ok: true,
            // Which ENGINE answered (the chain sets it), so the per-day engine stats can time each engine.
            ...(turn.answeredBy ? { provider: turn.answeredBy } : {}),
          });
        } catch { /* diagnostics capture is best-effort */ }

        // B8 — surface how full the context is. Compaction already silently trims old turns; without
        // this the user only sees the SYMPTOM (the model forgetting things they said an hour ago) and
        // concludes the product got worse. Uses the PROVIDER-REPORTED count, never an estimate, and
        // only fires when the reading meaningfully changed.
        try {
          const ctx = describeContextUsage(turn.usage.inputTokens, turn.model ?? recordModel);
          if (shouldEmitContextUsage(this.lastContextUsage, ctx)) {
            this.lastContextUsage = ctx;
            events.emit({ type: 'context_usage', pct: ctx.pct, level: ctx.level, note: ctx.note, ts: Date.now() });
          }
        } catch { /* a meter must never be able to fail a build */ }

        // A reply turn that opens with the model's notes to itself ("Now final summary. No more
        // tools. … Proceed.") followed by a gap and the real answer shows only the answer
        // (answerAfterPlanning.ts, autopsy 3f959fde). Applied before the narration and the summary
        // read the text, so both see the same answer. The diagnostics above keep the raw text.
        if (turn.toolUses.length === 0) {
          const answer = answerAfterPlanning(turn.text);
          if (answer !== turn.text) turn = { ...turn, text: answer };
        }

        usage.inputTokens += turn.usage.inputTokens;
        usage.outputTokens += turn.usage.outputTokens;
        usage.cacheCreationInputTokens += turn.usage.cacheCreationInputTokens;
        usage.cacheReadInputTokens += turn.usage.cacheReadInputTokens;
        // Billing accounting fix: feed the shared build-level sink so this turn's tokens are billed
        // even when this runner is a sub-agent or a heal/fix run whose `result` is later discarded.
        this.opts.usageSink?.add({
          inputTokens: turn.usage.inputTokens,
          outputTokens: turn.usage.outputTokens,
          cacheReadInputTokens: turn.usage.cacheReadInputTokens,
          cacheCreationInputTokens: turn.usage.cacheCreationInputTokens,
        });

        const changesSinceHandBack = changesAtHandBack !== null && typeof dispatcher.changeCount === 'function'
          ? dispatcher.changeCount() - changesAtHandBack
          : null;
        if (changesSinceHandBack === 0 && turn.toolUses.length === 0 && !handBackIgnoredNoted) {
          // A hand-back answered with no change at all is a struggle the report must show (autopsy db07e0af).
          handBackIgnoredNoted = true;
          try { this.opts.onNote?.({ code: 'HANDBACK_IGNORED', message: handBackIgnoredNote(handBackKind, turn.text) }); } catch { /* a note must never fail a build */ }
        }
        if (turn.text.trim()) {
          // A repair pass that changed nothing may not tell the user it changed something (autopsy 6cd698cc —
          // "The stylesheet now defines every one of the 29 classes", with not one file written). Nor may the
          // reply to an in-run hand-back (autopsy db07e0af — "Every screen is now fully styled.", no tool called).
          const changesThisRun = typeof dispatcher.changeCount === 'function' ? dispatcher.changeCount() - changesAtRunStart : 1;
          if (repairClaimWithoutChange({ platformRequest: this.opts.platformRequest === true, finalTurn: turn.toolUses.length === 0, changesThisRun, changesSinceHandBack, text: turn.text })) {
            try { this.opts.onNote?.({ code: 'REPAIR_CLAIM_WITHHELD', message: repairClaimNote(turn.text) }); } catch { /* a note must never fail a build */ }
            events.emit({ type: 'narration', agent: agentRole, text: NO_CHANGE_LINE, ts: Date.now(), id: turnId });
          } else {
            events.emit({ type: 'narration', agent: agentRole, text: turn.text, ts: Date.now(), id: turnId });
          }
        }

        // 🔴 THE MODEL NEVER GOT TO ANSWER — do not treat silence as a reply (autopsy ee20478d,
        // 2026-09-15; the arithmetic is in floorBudget.ts).
        //
        // A turn whose whole output ceiling was spent before any text or tool call existed carries
        // NOTHING: `rawContent` is an empty array. Appending it grew the transcript by an empty
        // assistant message, and the nudge below then told a model that had described nothing to
        // "stop describing and act" — which made the very next prompt LONGER, and so even less
        // likely to fit. That build ran the identical doomed call three times, ~97 s each, and
        // finished with "the model replied without building". It never replied.
        //
        // The runners now throw on this (OpenAiToolRunner) so the ladder falls to a rung that fits;
        // this is the loop's own net, for any runner that does not, and the one place that decides
        // what the user is TOLD. Ending the turn honestly is strictly better than nudging: there is
        // no partial answer to extend and no plan to act on.
        const starvedTurn = turnStarvedItsBudget(turn);

        // Record the assistant turn verbatim so tool_use ids resolve next turn. Its creation time
        // is NOW — before its tools run — which is what keeps the reopened order faithful.
        // An empty turn is skipped: there are no tool_use ids to resolve and some providers reject a
        // content-free assistant message on the next call.
        if (!starvedTurn) {
          messages.push({ role: 'assistant', content: turn.rawContent });
          messageTs.push(Date.now());
        }

        // No tools requested → the model has finished its turn.
        if (turn.toolUses.length === 0) {
          // NUDGE-TO-BUILD: a build/edit that only NARRATED a plan ("here's my plan… now I'll
          // assign the frontend expert to create index.html") without calling a single tool has
          // not actually built anything — but the model usually intends to act on the NEXT turn.
          // Terminating here is the "model replied without building" failure (even Opus does it).
          // So instead of giving up, push the model to ACT and give it another turn (capped).
          //
          // 🔴 …BUT AN ANSWER IS NOT A STALL (autopsy 95598899, 2026-09-18). `toolUses.length === 0`
          // is equally the shape of a model that DECLINED or ASKED THE USER A QUESTION, and nudging
          // one of those replies with "ACT NOW … start by writing the entry file" told a model to
          // overwrite a user's existing 35-file app. `decideBuildNudge` asks what the turn WAS before
          // overriding it, and picks wording that cannot order a rewrite on an edit. See
          // nudgeToBuild.ts for the full incident and the asymmetry that decides the close calls.
          // ✂️ CUT OFF BEFORE IT COULD ACT (failedbr #677 / #669, Q-3223). "Now I'll dispatch three specialists…" ended at
          // max_tokens with no tool call, twice; each spent an "act now" nudge, the run counted as built-nothing, and
          // EMPTY_BUILD_RETRY threw away twelve minutes of planning. A truncated announcement is continued with its own
          // small allowance and one exact instruction; it never counts against the nudges for a model that chose not to act.
          if (cutOffBeforeActing({ truncated: Boolean(turn.truncated || turn.stopReason === 'max_tokens'), toolUses: turn.toolUses.length, text: turn.text, starved: starvedTurn, expectsArtifacts }) && cutOffContinues < MAX_CUT_OFF_CONTINUES) {
            cutOffContinues++;
            try { this.opts.onNote?.({ code: 'CUT_OFF_BEFORE_ACTING', message: 'The model\'s reply was cut off at the output limit before it made a tool call, so it was asked to make that call now.', detail: `continue ${cutOffContinues} of ${MAX_CUT_OFF_CONTINUES} · its last words: ${String(turn.text ?? '').trim().slice(-160)}` }); } catch { /* a note must never fail a build */ }
            pushPlatformTurn(CUT_OFF_STEER);
            continue;
          }
          const nudge = starvedTurn
            ? { nudge: false as const, message: '', standDown: undefined }
            : decideBuildNudge({
              text: turn.text,
              expectsArtifacts,
              totalToolUses,
              nudgesUsed: noBuildNudges,
              maxNudges: MAX_BUILD_NUDGES,
              editingExistingApp: this.opts.editingExistingApp === true,
              request: userPrompt,
            });
          if (nudge.standDown) {
            try { this.opts.onNote?.({ code: 'BUILD_NUDGE_STOOD_DOWN', message: standDownNote(nudge.standDown), detail: nudge.standDown }); } catch { /* a note must never fail a build */ }
          }
          if (nudge.nudge) {
            // A nudge that FIRED used to leave no line in the report — only a stand-down did — so the
            // one decision that overrode the model's own words was the one nobody could see afterwards
            // (autopsy e6d46cde: a question to the user was nudged into a build, and the report showed
            // only a second model call with no reason for it).
            try {
              this.opts.onNote?.({
                code: 'BUILD_NUDGED',
                message: 'The model ended its turn without building and without asking or declining, so it was told to act now.',
                detail: `nudge ${noBuildNudges + 1} of ${MAX_BUILD_NUDGES} · its last words: ${String(turn.text ?? '').trim().slice(-160)}`,
              });
            } catch { /* a note must never fail a build */ }
            noBuildNudges++;
            pushPlatformTurn(nudge.message);
            continue; // give the model another turn to actually build
          }
          // A build/edit that NEVER called a single tool produced nothing — that is a FAILED
          // build, not a success. Reporting ok:true here is the fake-success bug (the model
          // replies "I'm preparing a plan…" instead of building, and gets billed as done).
          // Only treat a no-tool turn as success for chat, or when real work already happened.
          const builtNothing = expectsArtifacts && totalToolUses === 0;
          let ok = !builtNothing;
          // WHITE-LABEL LAW: the honest sentence names OUR limit, never a vendor, a model or a ceiling
          // the user cannot act on. "The model replied without building" was false here in the one way
          // that matters — nothing replied — and it is the sentence that sent the user to buy credits.
          // The model's own words when the summary is about to carry ours as well (autopsy 0473628e): the
          // nothing-built sentence below is appended AFTER the model's answer, so a reader that asks "did the
          // model ask the user something?" of the summary reads OUR last line and never the model's question.
          let modelAnswer: string | undefined = builtNothing && !starvedTurn && turn.text.trim() ? turn.text.trim() : undefined;
          let summary = builtNothing
            ? (starvedTurn
                ? 'The build could not start writing files: NavBharatAI\u2019s engine ran out of room to answer before it began. '
                  + 'This is our limit, not your app \u2014 nothing you asked for was wrong and nothing is lost. Please try again.'
                : turn.text.trim()
                  // 🔴 A PROMISE ABOUT A DECISION THIS MODULE DOES NOT MAKE (autopsy f5351721,
                  // 2026-09-17). This said "Retrying with a stronger model…" — unconditionally, from
                  // inside the runner. Whether a retry happens at all is `shouldRetryEmptyBuild`'s
                  // call in the route, and whether it is STRONGER depends on the tier's ladder
                  // (`retryLeadsHigher`); on Strong it is neither. So a build that retried on the same
                  // engine, and a build that never retried at all, both told the user a stronger model
                  // was coming. The runner now states only what it knows; the route says what it does.
                  ? `${turn.text.trim()}\n\n(No files were created, so the build did not run.)`
                  : 'The build did not produce any files — the model replied without building.')
            : (summaryBeforeStyleResume ?? (turn.text.trim() || 'Build complete.'));

          // R2 §1.1 — MANDATORY readiness gate (top-level build only). Before reporting a
          // successful build, run the objective evaluate scan; if it is NOT ready (a build-
          // breaker, secret leak, fake code, or an app that cannot run), DOWNGRADE to ok:false
          // with an honest summary of the blockers. The work is preserved (files/preview still
          // exist) — we simply refuse to claim success that wasn't earned ("Preview is EARNED").
          // When escalation is active, this ok:false is exactly what triggers a stronger retry.
          let buildHealth: { score: number; ready: boolean; blockers: string[]; warnings: string[]; tier: string; unassessed?: boolean } | undefined;
          if (ok && readinessGate && expectsArtifacts && totalToolUses > 0) {
            try {
              // HEAL-THEN-JUDGE (CLAUDE.md 50/50 law): make orphaned pages reachable BEFORE the gate
              // judges them — a page the builder created but forgot to route is wired into <Routes>
              // deterministically, so it stops being an orphan blocker instead of merely being reported.
              try { const w = await dispatcher.healOrphanPages(); if (w) events.emit({ type: 'narration', agent: 'architect', text: w, ts: Date.now() }); } catch { /* heal is best-effort — never fails a build */ }
              // Redact credential-logging console statements BEFORE the gate scans compliance — a single
              // pii-in-logs line is the gate's only high-severity privacy/compliance HARD block, so a
              // complete app was failing on one debug log. Deterministic, non-breaking, best-effort.
              try { const c = await dispatcher.healCredentialLogs(); if (c) events.emit({ type: 'narration', agent: 'architect', text: c, ts: Date.now() }); } catch { /* heal is best-effort — never fails a build */ }
              const readiness = await dispatcher.assessBuildReadiness();
              // Surface the verdict to the UI as a build-health card (R2 §4.6) — pass or fail.
              buildHealth = { score: readiness.score, ready: readiness.ready, blockers: readiness.blockers, warnings: readiness.warnings, tier: readiness.tier, ...(readiness.unassessed ? { unassessed: true } : {}) };
              // The end-of-turn gate judged the app, so it records when it was first finished (Q-310).
              try {
                readyMark = endOfTurnReadyMark({
                  existing: readyMark, readiness,
                  typeErrors: typeof dispatcher.lastKnownTypeErrors === 'function' ? dispatcher.lastKnownTypeErrors() : null,
                  editingExistingApp: this.opts.editingExistingApp === true, wroteThisRun: wroteThisRunNow(),
                  projectModule: this.opts.projectModule?.() ?? null,
                  requestGaps: (() => { try { return this.opts.requestGaps?.() ?? []; } catch { return []; } })(),
                  step: steps, elapsedMs: Date.now() - buildStartMs, at: Date.now(),
                });
              } catch { /* a measurement must never touch a build */ }
              // failedbr #2318: once the build has said it is wrapping up, a ready app is delivered, not polished.
              const polishAllowed = polishHandBackAllowed(events.budgetStagesSaid);
              if (readiness.ready && styleResumes === 0 && !polishAllowed) {
                try { this.opts.onNote?.({ code: 'STYLE_RESUME_STOOD_DOWN', message: 'The app was ready and the build had already said it was wrapping up, so no style or accessibility hand-back was started — the working app is delivered instead of being polished into the time cap.' }); } catch { /* a note must never fail a build */ }
              }
              if (readiness.ready && styleResumes === 0 && polishAllowed && !this.opts.focusedRepair && !this.opts.signal?.aborted) {
                // SCREENS THAT USE CLASSES NO STYLESHEET DEFINES ARE HANDED BACK ONCE, while the model still
                // holds them (autopsy 1be16985 — 63 undefined classes, then a 174 s fresh-context repair).
                const style = await dispatcher.undefinedClassesNow();
                const decision = decideStyleResume({ text: turn.text, missing: style.missing, sheet: style.sheet, pages: style.pages, a11y: style.a11y, orphans: style.orphans, noTokens: style.noTokens, resumesUsed: styleResumes, producedFiles: producingToolUses > 0 });
                if (decision.resume) {
                  styleResumes++;
                  summaryBeforeStyleResume = turn.text.trim() || null;
                  // Keep main's hand-back narration (#3470); spacing is no longer handed back at all
                  // (autopsy 536c8189 — it is snapped deterministically in `spacingSnap.ts`).
                  styleResumeStartedAt = Date.now();
                  styleResumeHealth = buildHealth;
                  const styleNotice = handBackNotice('style', turn.text, { previewLive: previewLiveNow(), outOfTime: events.budgetStagesSaid?.has('final') === true });
                  if (styleNotice) events.emit({ type: 'narration', agent: agentRole, text: styleNotice, ts: Date.now() });
                  try { this.opts.onNote?.({ code: 'STYLE_RULES_RESUMED', message: styleResumeNote(style.missing.length, style.pages.length, style.orphans?.length ?? 0, style.a11y?.length ?? 0, style.noTokens?.colours ?? 0), detail: [...style.missing.slice(0, 20).map((c) => `.${c}`), ...style.pages.map((p) => `${p.file}:${p.defects.join('+')}`), ...(style.a11y ?? []).map((a) => `${a.file}:a11y`), ...(style.orphans ?? []).map((o) => `${o}:unimported`), ...(style.noTokens ? [`${style.noTokens.colours}-colours:no-tokens`] : [])].join(' ') }); } catch { /* a note must never fail a build */ }
                  pushPlatformTurn(decision.message);
                  markHandBack('style');
                  continue;
                }
              }
              if (readiness.unassessed) {
                // TD-2 / D-6: a timeout is not a verdict. Do not claim READY, and do not flip ok
                // unless the owner asked an unassessed check to fail the build.
                if (unassessedFailsBuild()) {
                  ok = false;
                  summary = 'The readiness check did not finish in time, so this app is NOT verified yet. Your files are saved.';
                }
              } else if (!readiness.ready) {
                // A MODEL THAT STOPPED IN PROSE WHILE THE APP IS STILL UNBUILT GETS THE GATE'S FINDINGS
                // AND ANOTHER TURN (autopsy 121c2431 — the build ended FAILED with 1,418 s of budget
                // unspent). Never after a refusal or a question to the user; at most twice. See
                // unfinishedResume.ts.
                const starterBlocker = readiness.blockers.some(isStarterBlocker);
                const resume = decideUnfinishedResume({ text: turn.text, blockers: readiness.blockers, resumesUsed: unfinishedResumes, producedFiles: producingToolUses > 0, editingExistingApp: this.opts.editingExistingApp === true });
                const standDownNote = resume.resume ? null : unfinishedResumeStandDownNote(resume.standDown, readiness.blockers.length);
                if (standDownNote) { try { this.opts.onNote?.({ code: 'UNFINISHED_RESUME_STOOD_DOWN', message: standDownNote, detail: readiness.blockers.slice(0, 5).join(' | ') }); } catch { /* a note must never fail a build */ } }
                if (resume.resume && !this.opts.signal?.aborted) {
                  unfinishedResumes++;
                  const unfinishedNotice = handBackNotice('unfinished', turn.text, { outOfTime: events.budgetStagesSaid?.has('final') === true });
                  if (unfinishedNotice) events.emit({ type: 'narration', agent: agentRole, text: unfinishedNotice, ts: Date.now() });
                  try { this.opts.onNote?.({ code: 'UNFINISHED_BUILD_RESUMED', message: unfinishedResumeNote(unfinishedResumes, readiness.blockers.length), detail: readiness.blockers.slice(0, 5).join(' | ') }); } catch { /* a note must never fail a build */ }
                  pushPlatformTurn(resume.message);
                  markHandBack('unfinished');
                  continue;
                }
                if (resume.standDown && starterBlocker) {
                  // Preserve the complete turn before starterSummary shortens the user-facing status.
                  // A preceding read_file is not implementation work and must not erase the model's question.
                  if (!starvedTurn && turn.text.trim()) modelAnswer = turn.text.trim();

                  // Platform seed files are not builder output. hasExistingFiles() is the route's
                  // live count of model-authored files, including work from lanes before this runner.
                  let noBuilderOutput = false;
                  if (expectsArtifacts && producingToolUses === 0) {
                    try { noBuilderOutput = this.opts.hasExistingFiles?.() === false; } catch { /* unknown is not empty */ }
                  }
                  if (noBuilderOutput && !starvedTurn && !turnDeclined(turn.text)) {
                    const detail = readiness.blockers.slice(0, 5).join(' | ');
                    if (turnAskedTheUser(turn.text)) {
                      try {
                        this.opts.onNote?.({
                          code: 'OUTCOME_ASKED_USER',
                          message: 'Build outcome: ASKED_USER — the model asked the user for clarification before creating application files.',
                          detail,
                        });
                      } catch { /* outcome recording must never fail the build */ }
                    } else {
                      try {
                        this.opts.onNote?.({
                          code: 'OUTCOME_EMPTY_BUILD',
                          message: 'Build outcome: EMPTY — the build expected to produce files and wrote none, and the app was not seen rendering. Nothing to run, nothing to verify.',
                          detail,
                        });
                      } catch { /* outcome recording must never fail the build */ }
                    }
                  }
                }
                ok = false;
                // USER-FACING SUMMARY = SHORT + PLAIN (admin 2026-08-02: "isko simple short karo"). The raw
                // technical blockers (file:line, babel code frames like `Duplicate declaration ErrorBoundary`,
                // Rules-of-Hooks paths) AND the model's long, possibly-overstating "here's everything I built"
                // prose are developer NOISE to a non-technical user — a wall of text on a failed build. They
                // are NOT lost: the exact blockers ride the build-health card (buildHealth.blockers) and the
                // admin build report (rootCause / problems / issues structured fields), and the route appends
                // the actionable next step (e.g. the weak-tier "switch to a stronger tier" guidance). The user
                // just gets one honest, calm headline. AGENTV3_VERBOSE_READINESS=on restores the old detailed
                // summary (blockers dump + labelled agent prose) for deep debugging.
                if ((process.env.AGENTV3_VERBOSE_READINESS ?? '').trim().toLowerCase() === 'on') {
                  const blockers = readiness.blockers.length
                    ? ` Must fix before it's production-ready: ${readiness.blockers.join('; ')}.`
                    : '';
                  const claim = turn.text.trim();
                  const claimBlock = claim
                    ? `\n\n———\nWhat the agent reported (may overstate — the readiness verdict above is the real status):\n\n${claim}`
                    : '';
                  summary = `⚠️ Readiness gate: NOT READY — score ${readiness.score}/100. This build is not production-ready yet.${blockers}${claimBlock}`;
                } else if (starterBlocker) {
                  // Nothing was built — "a couple of things still need fixing" would invent a small fix
                  // list for an app that does not exist, and discard the model's own finding of WHY
                  // (autopsy 0d297b25: it had correctly found the project was never in the workspace).
                  summary = starterSummary(turn.text);
                } else {
                  if (turn.text.trim()) modelAnswer = turn.text.trim();
                  summary = NOT_READY_HEADLINE;
                }
              }
            } catch { /* gate is best-effort — a scan error never fails a real build */ }
          }

          // 🎨 A WRITING SPECIALIST GETS THE SAME ONE-TIME STYLE HAND-BACK (Q-066, autopsy de3bb2bb). The block
          // above is top-level-only, so a Frontend sub-agent that wrote screens on undefined classes ended its
          // turn and a fresh-context repair fixed them at the end of the build. Scoped to the files THIS agent
          // wrote (scopeStyleHandBack), because specialists run in parallel and a sibling's class is the
          // sibling's. Same decision, same once-only limit, same refusal/question stand-downs.
          if (ok && !readinessGate && this.opts.styleHandBack === true && expectsArtifacts && producingToolUses > 0
            && styleResumes === 0 && !this.opts.signal?.aborted) {
            try {
              const style = await dispatcher.undefinedClassesNow({ onlyWritten: true });
              const decision = decideStyleResume({ text: turn.text, missing: style.missing, sheet: style.sheet, pages: style.pages, a11y: style.a11y, resumesUsed: styleResumes, producedFiles: true });
              if (decision.resume && polishHandBackAllowed(events.budgetStagesSaid)) {
                styleResumes++;
                summaryBeforeStyleResume = turn.text.trim() || null;
                // A specialist's text is forwarded to the chat too (SubAgent re-emits narration).
                styleResumeStartedAt = Date.now();
                const styleNotice = handBackNotice('style', turn.text, { previewLive: previewLiveNow(), outOfTime: events.budgetStagesSaid?.has('final') === true });
                if (styleNotice) events.emit({ type: 'narration', agent: agentRole, text: styleNotice, ts: Date.now() });
                try { this.opts.onNote?.({ code: 'STYLE_RULES_RESUMED', message: `${agentRole}:${styleResumeNote(style.missing.length, style.pages.length, 0, style.a11y?.length ?? 0)}`, detail: [...style.missing.slice(0, 20).map((c) => `.${c}`), ...style.pages.map((p) => `${p.file}:${p.defects.join('+')}`), ...(style.a11y ?? []).map((a) => `${a.file}:a11y`)].join(' ') }); } catch { /* a note must never fail a build */ }
                pushPlatformTurn(decision.message);
                markHandBack('style');
                continue;
              }
            } catch { /* the style read is advisory — a specialist's turn ends exactly as before */ }
          }

          // U-1 — LintGate (default-OFF): after a still-successful build, block on real ESLint errors.
          if (ok && lintGate && expectsArtifacts && totalToolUses > 0) {
            try {
              const lint = await dispatcher.assessLintGate();
              if (lint.blocked) {
                ok = false;
                const detail = lint.blockers.length ? ` ${lint.blockers.slice(0, 3).join('; ')}.` : '';
                summary = `${summary}\n\n⚠️ Lint gate: ${lint.errorCount} ESLint error${lint.errorCount === 1 ? '' : 's'} — fix before shipping.${detail}`;
              }
            } catch { /* lint gate is best-effort — a scan error never fails a real build */ }
          }

          // P-PIPE — build-end dependency-health advisory (CVE + strong-copyleft). Advisory-only: appends to
          // the summary of a successful artifact build, NEVER blocks it (a transitive CVE / GPL dep must not
          // break an otherwise-working app). Best-effort — a scan error is swallowed.
          if (ok && depHealthGate && expectsArtifacts && totalToolUses > 0) {
            try {
              const advisory = await dispatcher.assessDependencyHealthGate();
              if (advisory) summary = `${summary}\n\n${advisory}`;
            } catch { /* advisory gate is best-effort — never fails a build */ }
          }

          // P-PIPE — build-end prettier formatting advisory. Advisory-only: appends to a successful build's
          // summary, NEVER blocks (a formatting nit must not fail a working app). Best-effort — swallowed.
          if (ok && prettierGate && expectsArtifacts && totalToolUses > 0) {
            try {
              const advisory = await dispatcher.assessPrettierGate();
              if (advisory) summary = `${summary}\n\n${advisory}`;
            } catch { /* advisory gate is best-effort — never fails a build */ }
          }

          // Cap-4 injection — add a /health route to an Express entry that lacks one (durable write).
          // Purely additive; never blocks. Best-effort — a failure is swallowed.
          if (ok && observabilityInject && expectsArtifacts && totalToolUses > 0) {
            try {
              const note = await dispatcher.injectObservability();
              if (note) summary = `${summary}\n\n${note}`;
            } catch { /* injection is best-effort — never fails a build */ }
          }

          // SAY WHAT THE APP DOES NOT DO, in the message that says it is ready. A CONFIRMED-missing
          // requested feature is a WARNING, so it correctly does not block the build — but "do not
          // block" had quietly become "do not mention", and the user read only the model's summary of
          // everything it HAD made. Being told an app is ready and later finding the search box you
          // asked for is absent is misleading by omission. Empty for a complete build. See
          // missingFeatureNotice.ts.
          if (ok) summary = `${summary}${missingFeatureNotice(buildHealth?.warnings)}`;
          // Go-live PR 13: what this app needs to run, as Buy/Connect choices. AGENTV3_SERVICE_RECO
          // (default OFF) is checked FIRST so the off path does no I/O. Best-effort, never blocks.
          if (ok && expectsArtifacts && envFlag('AGENTV3_SERVICE_RECO')) {
            try {
              const snap = await dispatcher.projectSnapshot();
              const reco = snap ? serviceRecommendationEvent(snap) : null;
              if (reco) events.emit(reco);
            } catch { /* a recommendation must never fail a build */ }
          }
          await persist(ok ? 'complete' : 'error');
          events.emit({ type: 'done', ok, summary, ts: Date.now(), ...(buildHealth ? { readiness: buildHealth } : {}) });
          return { ok, summary, steps, usage, billedUsd: billed(), ...(readyMark ? { readyAt: readyMark } : {}), ...(!ok && modelAnswer ? { modelAnswer } : {}) };
        }
        totalToolUses += turn.toolUses.length;
        // 📋 A TURN SPENT ONLY ON THE PLAN (autopsy 9c612cdb, Q-987: five of 22 turns, 20 s of model time).
        // Measured here, while `llmStartedAt` still times only the model call; handed back below, once.
        const todoOnlyTurn = isTodoOnlyTurn(turn.toolUses.map((tu) => tu.name), tools.map((t) => t.name));
        todoWithdrawal = nextTodoWithdrawal(todoWithdrawal, { todoOnly: todoOnlyTurn, didOtherWork: turn.toolUses.some((tu) => tu.name !== 'update_todo'), plannedOnlyBefore });
        if (todoOnlyTurn) plannedOnlyBefore = true;
        if (todoOnlyTurn) {
          try { this.opts.onTodoOnlyTurn?.({ latencyMs: Date.now() - llmStartedAt, firstInRun: !todoOnlySteered }); } catch { /* a measurement must never fail a build */ }
        }

        // Execute the requested tools and gather results (in the original order, so tool_use
        // ids resolve). Mutating tools (write/edit/bash, builder sub-agents) run SERIALLY and
        // first; independent read-only work and review-only sub-agents then run in a
        // concurrency-capped PARALLEL group — so the review/test phase finishes far faster
        // ("find in parallel, fix serially"). Each is dispatched once; order is preserved.
        const resultBlocks: ToolResultBlock[] = new Array(turn.toolUses.length);
        const toBlock = (r: { tool_use_id: string; content: string; is_error: boolean; image?: { base64: string; mimeType: string } }): ToolResultBlock => {
          // THE BUILDER IS NEVER SENT BASE64 MEDIA (single-file game autopsy, 2026-11-14). Every tool result — read_file, bash
          // `cat`/`grep`, a diff, a diagnostic — reaches the model through this one function, so the elision lives here: a game
          // page that still holds a 4 MB video as a string costs the model a placeholder, not the video, and it can see THAT
          // media is there and leave it alone. `elideEmbeddedMedia` returns the same string when there is nothing to hide.
          const shown = typeof r.content === 'string' ? elideEmbeddedMedia(r.content).text : r.content;
          return {
            type: 'tool_result',
            tool_use_id: r.tool_use_id,
            // When a browser tool returns a screenshot, feed it back as an image block so the
            // model can SEE the result (vision), alongside the text summary.
            content: r.image
              ? [
                  { type: 'text', text: shown },
                  { type: 'image', source: { type: 'base64', media_type: r.image.mimeType, data: r.image.base64 } },
                ]
              : shown,
            is_error: r.is_error,
          };
        };
        // E4 — dispatch every tool under a hard timeout so one stuck call can't block the turn forever.
        // The `task` sub-agent tool is EXEMPT: it runs a whole nested build bounded by its OWN runner
        // watchdog/budget, so a cap here would wrongly kill a legitimate long sub-agent. On timeout the
        // tool yields an honest is_error result (never a throw) so the model can retry or route around it.
        const offeredToolNames = new Set(tools.map((t) => t.name));
        const dispatchWithBudget = async (tu: ToolUse): Promise<ToolResult> => {
          /**
           * 🔴 THE LOOP GUARD'S "BANNED" IS ENFORCED HERE, AND THIS IS THE ONLY PLACE IT CAN BE.
           *
           * The FINAL steer has always told the model "This call is banned for the rest of this build".
           * Nothing refused it, so a model that ignored the words simply kept calling — which is exactly
           * what the f04421ef build did, twice, over nine minutes. Refusing it BEFORE dispatch costs
           * nothing at all: no sandbox round trip, no browser, no tokens spent re-answering a question
           * already answered five times.
           *
           * 🔒 Narrow by construction: `isProbeBanned` returns false for anything outside `PROBE_TOOLS`,
           * so `bash`, `write_file` and `edit_file` can never be refused. A repeated `tsc --noEmit` is
           * usually a build converging, and blocking that would stop a build from finishing — a worse
           * failure than the wasted minutes this guard exists to prevent.
           */
          // 🔴 NOTHING RUNS AFTER A STOP (autopsy 1219c639). One turn asked for the key popup AND an
          // `npm install express openai …`. The user pressed Stop during the popup; when the popup's wait
          // ended, the install still ran — into the app a second build was already writing. The loop only
          // checked the signal BETWEEN turns, and a turn's queued tools are inside one. Every tool now asks
          // first, serial and parallel alike, and the model is told why it got no result.
          if (this.opts.signal?.aborted) {
            return { tool_use_id: tu.id, content: `Not run — the build was stopped before "${tu.name}" started.`, is_error: true };
          }
          if (loopGuardOn && isProbeBanned(repeatProbe, tu.name, tu.input)) {
            return { tool_use_id: tu.id, content: bannedProbeMessage(tu.name), is_error: true };
          }
          // 🔴 A WITHHELD TOOL IS REFUSED, NOT MERELY HIDDEN (Q-2916, failedbr #2475). A repair the platform checks is
          // built without a browser and without delegation (repairScope.ts) — but leaving a tool out of the list only
          // hides it; a model that names it anyway used to have it run. Narrow on purpose: only a runner that DECLARES
          // `withheldTools` refuses them (the architect's dynamic toolset loads tools on demand and is untouched).
          if (isWithheldTool(tu.name, this.opts.withheldTools, offeredToolNames)) {
            return { tool_use_id: tu.id, content: withheldToolMessage(tu.name), is_error: true };
          }
          // Q-2946: the app is ready and the wallet is nearly spent — no more work runs; the summary is all that is left.
          if (finishOnly && tu.name !== 'update_todo') {
            return { tool_use_id: tu.id, content: FINISH_NOW_REFUSAL, is_error: true };
          }
          // A MADE-UP TOOL NAME WITH A REAL TOOL'S SHAPE RUNS AS THAT TOOL (queue Q-145, toolAlias.ts).
          const aliasTo = resolveToolAlias(tu.name, tu.input, offeredToolNames);
          if (aliasTo) {
            const r = await dispatchWithBudget({ ...tu, name: aliasTo });
            return { ...r, content: `${toolAliasNote(tu.name, aliasTo)}${r.content}` };
          }
          if (this.opts.requestActionIssue && toolUseCouldProduceWork(tu)) {
            const issue = this.opts.requestActionIssue(turn.text ?? '', tu.input);
            if (issue) {
              try { this.opts.onNote?.({ code: 'REQUEST_SCOPE_REFUSED', message: issue }); } catch { /* observation only */ }
              events.emit({ type: 'narration', agent: agentRole, text: issue, ts: Date.now() });
              return { tool_use_id: tu.id, content: issue, is_error: true };
            }
          }
          // 🔑 A TOOL CALL THE MODEL ASKED FOR IS MARKED AS ONE (modelToolWrites.ts, autopsy 9c612cdb). Every write
          // it makes is then the model's by evidence, so a platform step that named no pass can no longer be
          // reported as "the build loop". A repair the platform started is marked as that, not as the build.
          const asModel = <T>(fn: () => Promise<T>): Promise<T> => runAsModelToolCall(fn, { platformRequest: this.opts.platformRequest === true });
          // A sub-agent is spawned only by a run that was OFFERED the task tool (soloBuild.ts, autopsy ca99778e): a small
          // app's solo architect that invents a `task` call is told to write the files itself — nothing is spawned.
          if (tu.name === 'task' && this.opts.soloBuild === true && !offeredToolNames.has('task')) return { tool_use_id: tu.id, content: TASK_NOT_OFFERED, is_error: true };
          if (toolTimeoutMs <= 0 || tu.name === 'task') return asModel(() => dispatcher.dispatch(tu, agentRole));
          try {
            return await withDeadline((signal) => asModel(() => dispatcher.dispatch(tu, agentRole, { signal })), toolTimeoutMs, `tool ${tu.name}`);
          } catch (err) {
            const msg = err instanceof Error ? err.message : String(err);
            const timedOut = /timed out after/.test(msg);
            const minutes = Math.max(1, Math.round(toolTimeoutMs / 60000));
            return {
              tool_use_id: tu.id,
              content: timedOut
                ? `Tool "${tu.name}" did not finish within about ${minutes} min and was stopped. Anything it had not written yet was discarded; files it had already written stay.`
                : `Tool "${tu.name}" failed: ${msg}`,
              is_error: true,
            };
          }
        };
        const dispatchObserved = async (tu: ToolUse): Promise<ToolResult> => {
          // A no-change/help receipt is not fresh work (Q-1899). Observe the real dispatcher; a
          // necessary publish/heal, actual worker advice or recipe execution keeps its effect semantics.
          const changes = (): number | null => {
            if (typeof dispatcher.changeCount !== 'function') return null;
            try { return dispatcher.changeCount(); } catch { return null; }
          };
          const before = changes();
          const result = await (admission ? admission.dispatch(tu, () => dispatchWithBudget(tu)) : dispatchWithBudget(tu));
          const after = changes();
          // BR1952: requesting bash/write is not evidence of saved work. Failed/refused/queued
          // tools count only if the real dispatcher observed a partial change before the error.
          // A known zero-change command is not a file either. Legacy dispatchers without an
          // observer retain successful opaque-effect semantics; earlier work stays kept.
          if (toolUseCouldProduceWork(tu) && (before !== null && after !== null ? after > before : result.is_error === false)) producingToolUses += 1;
          if (loopGuardOn) noteToolEffect(repeatProbe, tu, result, before, after);
          return result;
        };
        const serialIdx: number[] = [];
        const parallelIdx: number[] = [];
        turn.toolUses.forEach((tu, i) => (isParallelSafeToolUse(tu, { parallelBuild: this.opts.parallelBuild }) ? parallelIdx : serialIdx).push(i));
        for (const i of serialIdx) {
          resultBlocks[i] = toBlock(await dispatchObserved(turn.toolUses[i]));
        }
        if (parallelIdx.length > 0) {
          const dupes = duplicateReadsInTurn(turn.toolUses, parallelIdx);
          // Writers running side by side are told each other's tasks (autopsy Sur Taal — four frontend
          // children each built the whole app). See parallelSiblings.ts.
          const siblings = writerTaskSiblings(turn.toolUses, parallelIdx, (r) => PARALLEL_WRITER_ROLES.has(r));
          await mapWithConcurrency(parallelIdx.filter((i) => !dupes.has(i)), toolConcurrency, async (i) => {
            const sib = siblings.get(i);
            const tu = sib ? { ...turn.toolUses[i], input: { ...turn.toolUses[i].input, [SIBLING_TASKS_INPUT_KEY]: sib } } : turn.toolUses[i];
            resultBlocks[i] = toBlock(await dispatchObserved(tu));
          });
          for (const [i, first] of dupes) {
            resultBlocks[i] = toBlock({
              tool_use_id: turn.toolUses[i].id,
              content: `This is the same ${turn.toolUses[i].name} call as ${turn.toolUses[first].id} earlier in this turn — its result is above, so it was not run twice.`,
              is_error: false,
            });
          }
        }
        // The FIRST plan-only turn of this run hears the rule on its own tool result — the place the model
        // reads next. Once per run: a hand-back repeated every turn is noise the model learns to skim.
        if (todoOnlyTurn && !todoOnlySteered) {
          const last = resultBlocks.length - 1;
          const block = resultBlocks[last];
          if (block && typeof block.content === 'string' && block.is_error !== true) {
            resultBlocks[last] = { ...block, content: `${block.content}\n\n${TODO_ONLY_TURN_STEER}` };
            todoOnlySteered = true;
          }
        }
        // TRUNCATION GUARD (ShopKhata autopsy 2026-07-17): a turn cut off at max_tokens can write a
        // file whose tail is missing — the LLM_TRUNCATED warning was recorded but nothing ACTED on it,
        // so a broken-brace controller shipped and the builder later burned minutes hand-hunting it
        // with tail/wc/cat -A. Deterministic close: when THIS turn hit the token limit, parse every
        // file it wrote (esbuild, in-process, free) and hand the exact parse failures back with the
        // tool results — the very next turn rewrites the broken file instead of discovering it later.
        let truncationSteer: string | null = null;
        // Trigger on the explicit `truncated` flag (set by EVERY provider adapter from the real finish
        // reason) — NOT just stopReason === 'max_tokens'. CargoPilot autopsy (NEW-F): the OpenAI/Gemini
        // adapters MASK a mid-write_file truncation to stopReason 'tool_use', so keying on 'max_tokens'
        // alone left GLM/Kimi/Gemini truncations (the common cheap-floor case) completely unguarded and a
        // partial file on disk. `truncated` unmasks them.
        if (turn.truncated || turn.stopReason === 'max_tokens') {
          try {
            // What the cut-off turn kept and what it lost — the SAME sorting the bill reads (Q-166), so
            // the files the user is told were lost are exactly the output they are not charged for.
            // Lost: a write sliced mid-`content` (the "Unterminated string in JSON" case), a batch's
            // cut-off tail, and `<<<FILE …>>>` text blocks the main loop never writes (Connectly autopsy
            // 2026-07-21). A buffered write resumed with append_file is not lost (P2b).
            const { written, truncatedToolPaths: truncatedLost, textMarkerPaths: textLost, emptyBatchTruncated } = lostTruncatedOutput(turn, resumeTruncatedEnabled());
            const broken = Object.keys(written).length > 0 ? await findSyntaxErrors(written) : [];
            const steerInput = { brokenJs: broken, textMarkerPaths: textLost, truncatedToolPaths: truncatedLost, emptyBatchTruncated };
            truncationSteer = truncationRecoverySteer({
              ...steerInput,
              // What this guard has already asked for in THIS run. A file cut off at the ceiling twice
              // cannot be rewritten whole under it, so the second steer asks for something that fits
              // instead of repeating the first (report cc8c9075: two 158-second calls, same failure).
              previouslyTruncatedPaths: [...this._truncationSteered],
            });
            for (const p of truncationSteeredPaths(steerInput)) this._truncationSteered.add(p);
            if (truncationSteer) {
              events.emit({ type: 'narration', agent: agentRole, text: truncationRecoveryNarration(broken.length, textLost.length + truncatedLost.length + (emptyBatchTruncated ? 1 : 0)), ts: Date.now() });
              // 🔴 GIVE THE REWRITE A QUIET WINDOW (autopsy bd20f9b2). The futility breaker can fire on
              // the same heartbeat that truncation recovery starts, aborting the rewrite mid-call.
              // The route resets quiet ticks on this note — same idea as a user answer resetting it.
              try {
                this.opts.onNote?.({
                  code: 'TRUNCATION_RECOVERY',
                  message: 'Truncation recovery steered — futility quiet window reset so the rewrite can run',
                  detail: [...truncatedLost, ...textLost, ...(emptyBatchTruncated ? ['write_files_batch(empty)'] : [])].slice(0, 20).join(', ') || undefined,
                });
              } catch { /* a note must never fail a build */ }
            }
          } catch { /* the guard is best-effort — it must never break a build */ }
        }
        // LOOP BREAKER — steer the model off a repeated non-progressing call (best-effort; never blocks).
        // 🔑 MUTATIONS ARE NOTED FIRST (Q-912, autopsy 50378049). A probe repeated after the build changed
        // something is a NEW question with the same spelling — `console_errors` after a fix is the model
        // checking whether its own fix worked, which is the "check, fix, check again" shape this module
        // already excludes `tsc` for. Noting this turn's writes BEFORE counting its probes is what lets
        // the same call in a LATER turn start over, while the original six-identical-greps loop — which
        // mutated nothing — is still caught.
        const mutationEpochBefore = repeatProbe.mutations;
        if (loopGuardOn) { try { noteMutations(repeatProbe, turn.toolUses); } catch { /* never break a build */ } }
        if (repeatProbe.mutations > mutationEpochBefore) {
          // A real edit or useful preview starts a new progress epoch; an old FINAL cannot end it.
          finalLoopSteerSent = false;
          noOpTurnsAfterFinal = 0;
        }
        const loopSteer = loopGuardOn ? collectRepeatProbeSteer(repeatProbe, turn.toolUses, loopThreshold) : null;
        if (loopSteer) {
          // Honest narration per severity: the FINAL steer means the model ignored an earlier nudge and
          // the same dead call is now banned — say that, rather than repeating the softer first line.
          const escalated = loopSteer.includes('LOOP GUARD — FINAL');
          if (escalated) finalLoopSteerSent = true;
          events.emit({
            type: 'narration', agent: agentRole, ts: Date.now(),
            // Honest about what happens next: a refused probe is refused; anything else ends the run if it
            // keeps repeating (Q-738) — the old line said "blocking it" while nothing blocked a bash.
            text: escalated
              ? '⚠️ Still repeating the same step — told to stop; this run ends if it keeps going.'
              : '⚠️ Noticed a repeated step that isn\'t making progress — nudging a change of approach.',
          });
        }
        // 🔒 A RUN THAT ONLY DOES NOTHING ENDS (Q-738). After the FINAL steer, every further turn made only of
        // no-op calls (an empty command, a refused probe) counts; the third ends the run with an honest summary
        // instead of paying for more turns that cannot change anything.
        if (finalLoopSteerSent && loopGuardOn && isNoOpTurn(turn.toolUses, (n, i) => isProbeBanned(repeatProbe, n, i), (tu) => isNoEffectToolCall(repeatProbe, tu))) {
          noOpTurnsAfterFinal += 1;
          if (noOpTurnsAfterFinal >= MAX_NO_OP_TURNS_AFTER_FINAL) {
            const summary = 'Stopped this run: after being told twice to stop, the model kept sending steps that do '
              + `nothing (${noOpTurnsAfterFinal} more turns of empty, refused or proven unchanged calls). Nothing further would have changed.`;
            events.emit({ type: 'narration', agent: agentRole, text: `⚠️ ${summary}`, ts: Date.now() });
            return { ok: false, summary, steps, usage, billedUsd: billed(), ...(readyMark ? { readyAt: readyMark } : {}) };
          }
        }
        // TIME BUDGET — the one thing the model was never told (see `budgetStagesSent` above). Rides the
        // message the runner already appends, so it costs no call and cannot block a build.
        let budgetText: string | null = null;
        try {
          const bs = budgetSteer(workNow() - buildStartMs, maxBuildMs ?? 0, budgetStagesSent);
          if (bs) {
            budgetStagesSent.add(bs.stage);
            budgetText = bs.text;
          }
          // Q-2946, layer 2 — EVERY build (an edit too, where the done signal cannot judge "ready"): once the wallet is
          // nearly spent, the builder is told once to finish the request and skip optional polish.
          if (!walletSteerSent) {
            let nearlySpent = false;
            try { nearlySpent = this.opts.finishWhenReady?.() === true; } catch { nearlySpent = false; }
            if (nearlySpent) {
              walletSteerSent = true;
              budgetText = budgetText ? `${budgetText}\n\n${WALLET_NEARLY_SPENT_STEER}` : WALLET_NEARLY_SPENT_STEER;
            }
          }
          // Narrated, because a build that silently stops polishing looks like a build that gave up — on the BUILD's
          // clock and once per build (a retry runner's own "half" is ~75% of the build). The build's total is this
          // runner's remaining budget plus what had passed before it started.
          if (typeof maxBuildMs === 'number' && maxBuildMs > 0 && events.budgetStagesSaid) {
            const origin = typeof events.startedAt === 'number' ? events.startedAt : buildStartMs;
            const said = buildBudgetNarration(Date.now() - origin - pausedTotal(), (buildStartMs - origin - pausedAtStart) + maxBuildMs, events.budgetStagesSaid);
            if (said) events.emit({ type: 'narration', agent: agentRole, text: said, ts: Date.now() });
          }
        } catch { /* the budget steer is advisory — it must never break a build */ }
        // DONE — the app may already be finished. Runs the SAME free deterministic scan the weak
        // checkpoint uses (no model call, no file read), records when it first passed, and says so
        // once. Best-effort by construction: a scan that throws leaves the build exactly as it was.
        let doneText: string | null = null;
        try {
          const lastStepFailed = resultBlocks.some((b) => (b as { is_error?: boolean }).is_error === true);
          let renderedAt = 0;
          try { renderedAt = Number(this.opts.appRenderedAt?.() ?? 0) || 0; } catch { renderedAt = 0; }
          const renderedUnchecked = renderedAt > 0 && doneLastCheckedAt < renderedAt;
          const doneDue = shouldCheckDone({ cfg: doneCfg, step: steps, toolUses: totalToolUses, alreadySignalled: doneSignalled, missedAt: doneMissedAt, wroteThisRun: wroteThisRunNow(), editingExistingApp: this.opts.editingExistingApp === true, projectModule: this.opts.projectModule?.() ?? null, renderedUnchecked });
          if (doneDue && lastStepFailed) doneMissedAt = doneMissedAt ?? steps;
          if (shouldCheckDone({ cfg: doneCfg, step: steps, toolUses: totalToolUses, alreadySignalled: doneSignalled, lastStepFailed, missedAt: doneMissedAt, wroteThisRun: wroteThisRunNow(), editingExistingApp: this.opts.editingExistingApp === true, projectModule: this.opts.projectModule?.() ?? null, renderedUnchecked })) {
            doneMissedAt = undefined;
            doneLastCheckedAt = Date.now();
            const readiness = await dispatcher.assessBuildReadiness();
            // Never "complete and healthy" over a compile that just failed (autopsy 33812996).
            const typeErrors = typeof dispatcher.lastKnownTypeErrors === 'function' ? dispatcher.lastKnownTypeErrors() : null;
            let requestGaps: readonly string[] = [];
            try { requestGaps = this.opts.requestGaps?.() ?? []; } catch { requestGaps = []; }
            if (appIsDone(readiness) && !(typeErrors !== null && typeErrors > 0) && requestGaps.length === 0) {
              if (!readyMark) readyMark = { step: steps, elapsedMs: Date.now() - buildStartMs, score: readiness.score, at: Date.now() };
              doneText = doneSteer(readiness);
              if (doneText) {
                doneSignalled = true;
                // Q-2946: a ready app on a nearly-spent wallet FINISHES — told so, and held to it by `finishOnly`.
                let nearlySpent = false;
                try { nearlySpent = this.opts.finishWhenReady?.() === true; } catch { nearlySpent = false; }
                const compileBehind = nearlySpent && typeof dispatcher.typecheckBehindLatestEdit === 'function' && dispatcher.typecheckBehindLatestEdit();
                if (compileBehind) {
                  doneText = `${doneText}\n\n${FINISH_AFTER_COMPILE_STEER}`;
                  try { this.opts.onNote?.({ code: 'FINISH_WAITS_FOR_COMPILE', message: 'The app looked ready and the wallet was nearly spent, but the latest edit had not been compiled, so the build was asked to compile and fix it before finishing.' }); } catch { /* observation only */ }
                } else if (nearlySpent) {
                  finishOnly = true;
                  doneText = `${doneText}\n\n${FINISH_NOW_STEER}`;
                  try { this.opts.onNote?.({ code: 'FINISHED_AT_READY', message: 'The app was ready and the wallet was nearly spent, so the build finished instead of starting extra work.' }); } catch { /* observation only */ }
                }
                // Not "complete" while the screens use classes no stylesheet defines (autopsy 2f723acb): the
                // model is told which, in the same steer, and the user is not told the app is finished.
                let styleNote = '';
                try {
                  if (styleResumeEnabled() && !this.opts.focusedRepair) {
                    const style = await dispatcher.undefinedClassesNow();
                    styleNote = doneStyleNote(style.missing, style.sheet);
                  }
                } catch { /* the style read is advisory — the done steer stands without it */ }
                if (styleNote) doneText = `${doneText}\n\n${styleNote}`;
                else events.emit({ type: 'narration', agent: agentRole, ts: Date.now(), text: '✅ Source/build checks are clear — final runtime checks are next.' });
              }
            }
          }
        } catch { /* the done check is advisory — it must never break a build */ }
        // P4b — QUALITY ESCALATION (opt-in). Observes this turn's truncation / edit failures / tsc trend;
        // when the monitor trips, the route moves the build up one model and the next model gets a note.
        let handoffText: string | null = null;
        if (this.opts.onQualityEscalate) {
          try {
            let editFailures = 0;
            let editSuccesses = 0;
            turn.toolUses.forEach((tu, idx) => {
              const p = (tu.input as { path?: unknown })?.path;
              if (typeof p === 'string' && /^(write_file|edit_file|append_file)$/.test(tu.name)) {
                const at = this._touched.indexOf(p);
                if (at >= 0) this._touched.splice(at, 1);
                this._touched.push(p);
              }
              if (tu.name !== 'edit_file') return;
              if ((resultBlocks[idx] as { is_error?: boolean } | undefined)?.is_error === true) editFailures += 1;
              else editSuccesses += 1;
            });
            const tscErrors = typeof dispatcher.lastKnownTypeErrors === 'function' ? dispatcher.lastKnownTypeErrors() : null;
            const decision = this._quality.observe({ truncated: Boolean(turn.truncated || turn.stopReason === 'max_tokens'), editFailures, editSuccesses, tscErrors });
            if (decision.escalate && decision.reason) {
              const out = this.opts.onQualityEscalate(decision.reason);
              this._quality.acknowledge(out.escalated);
              if (out.escalated) {
                handoffText = handoffNote({ fromModel: out.fromModel, toModel: out.toModel, reason: decision.reason, touchedFiles: this._touched, tscErrors });
                events.emit({ type: 'narration', agent: agentRole, ts: Date.now(), text: `🔁 Switching to a stronger engine${out.toModel ? ` (${out.toModel})` : ''}: ${decision.reason}.` });
              }
            }
          } catch { /* quality escalation is best-effort — it must never break a build */ }
        }
        // Varied reads never trip an identical-call guard. Give a writer its observed no-change
        // streak before it spends the whole futility window surveying the platform's own game kit.
        const exploration = advanceExplorationProgress(explorationProgress, {
          writingRun: expectsArtifacts && !this.opts.signal?.aborted && runCanWrite(tools.map((t) => t.name)),
          changes: typeof dispatcher.changeCount === 'function' ? dispatcher.changeCount() : null,
          toolNames: turn.toolUses.filter((_, idx) => resultBlocks[idx]?.is_error === false).map((tu) => tu.name),
          toolCalls: turn.toolUses.filter((_, idx) => resultBlocks[idx]?.is_error === false).map((tu) => ({ name: tu.name, input: tu.input })),
          editingExistingApp: this.opts.editingExistingApp === true,
        });
        explorationProgress = exploration.state;
        if (exploration.steer) {
          try { this.opts.onNote?.({ code: 'EXPLORATION_WITHOUT_CHANGE', message: exploration.steer.observation, detail: `hand-back ${exploration.steer.stage}; all reads remain available` }); } catch { /* diagnostics never block a build */ }
          if (!explorationNarrated) {
            events.emit({ type: 'narration', agent: agentRole, ts: Date.now(), text: 'The builder has been inspecting files without changing the project. I’ve asked it to make a concrete requested change or identify what is blocking it.' });
            explorationNarrated = true;
          }
        }
        const steer = [truncationSteer, loopSteer, budgetText, doneText, exploration.steer?.message].filter(Boolean).concat(handoffText ? [handoffText] : []).join('\n\n') || null;
        messages.push({ role: 'user', content: steer ? [...resultBlocks, { type: 'text', text: steer }] : resultBlocks });
        messageTs.push(Date.now());
        if (steer) platformMsgIdx.add(messages.length - 1);

        // Budget guardrail (CostGuard / D5) — stop honestly, never silently.
        if (maxBudgetUsd !== undefined && billed() >= maxBudgetUsd) {
          const summary = `Budget reached ($${usdAmount(billed())} of $${maxBudgetUsd.toFixed(2)}). Your work is saved — continue to keep building.`;
          await persist('stopped');
          events.emit({ type: 'done', ok: false, summary, ts: Date.now() });
          // T1-budget-ux: a budget stop is a resumable PAUSE, not a failure — flag it so the client offers
          // an honest "continue" (each continue is a fresh run with a fresh budget window).
          return { ok: false, summary, steps, usage, billedUsd: billed(), budgetReached: true, ...(readyMark ? { readyAt: readyMark } : {}) };
        }

        // Mid-build checkpoint: the turn (assistant + tool results) is persisted so a reconnect
        // resumes from here, not from the start.
        await persist('running');

        // Slice 2 — weak-tier EVIDENCE checkpoint. On a weak build (flag on), every N steps run the
        // FREE deterministic readiness scan and, ONLY for a completeness-independent build-breaker
        // (server-only Node lib in the browser, high-severity security), inject ONE corrective steer
        // so the weak model fixes it now instead of drifting to the step cap with a broken app. The
        // false-alarm filter (weakBuildCheckpoint.ts) deliberately IGNORES "unresolved import" /
        // low-score blockers — those are normal for an incomplete app. Bounded, best-effort: a scan
        // error or a slow scan never blocks or fails the build.
        if (shouldRunWeakCheckpoint({ isWeakBuild: weakBuild, cfg: weakCkptCfg, step: steps, toolUses: totalToolUses, nudgesUsed: checkpointNudges })) {
          try {
            const readiness = await dispatcher.assessBuildReadiness();
            const steer = weakCheckpointSteer(readiness);
            if (steer) {
              pushPlatformTurn(steer);
              checkpointNudges++;
              events.emit({ type: 'narration', agent: agentRole, text: '🔎 Checkpoint: fixing a build-breaker before adding more…', ts: Date.now() });
            }
          } catch { /* checkpoint is best-effort — a scan error never blocks a build */ }
        }

        // Slice 2 — error-trend checkpoint (all artifact builds; kill: AGENTV3_ERRTREND_CHECKPOINT=off).
        if (expectsArtifacts && trendCfg.enabled && !trendFired && endgameRepairEnabled()
          && steps > 0 && steps % trendCfg.interval === 0) {
          try {
            const io = dispatcher.endgameIo();
            const count = parseTscErrors(await withTimeout(io.runTsc(), 20_000, 'errtrend-tsc')).length;
            trendCounts.push(count);
            if (shouldTriggerMidBuildRepair(trendCounts)) {
              trendFired = true; // once per run — the step-cap endgame remains the final net
              events.emit({ type: 'narration', agent: agentRole, text: '🔎 Checkpoint: compile errors are not going down — fixing them all in one pass…', ts: Date.now() });
              const verdict = await withDeadline(
                // The build's signal is the deadline's PARENT, so the one signal below fires on the
                // 150 s deadline OR a user's Stop — and `llmRepair` cancels on either (Q-1011).
                (signal) => runEndgameRepair({ ...io, signal, llmRepair: endgameBatchRepair, log: (msg) => events.emit({ type: 'narration', agent: agentRole, text: msg, ts: Date.now() }) }),
                150_000, 'errtrend-repair', this.opts.signal,
              );
              if (verdict.attempted && verdict.errorsAfter < verdict.errorsBefore && !verdict.tscUnverified) {
                // Tell the model the grind is over so it spends the remaining steps on FEATURES.
                pushPlatformTurn(`[BUILD CHECKPOINT] ${verdict.errorsBefore - verdict.errorsAfter} compile error(s) were just auto-fixed for you (${verdict.errorsAfter} remain). Do NOT re-fix them one by one — run tsc once to confirm, then continue completing the app's remaining FEATURES.`);
              }
            }
          } catch { /* trend checkpoint is best-effort — never blocks or fails a build */ }
        }
      }

      // Step cap — judge by EVIDENCE, not by how the loop ended. The old unconditional ok:false
      // reported a build whose files were written (and whose compile/readiness checks pass) as a
      // FAILURE just because the model kept polishing until the cap — the "working app shown as
      // failed" bug from the admin's build diagnostics. The wall-clock watchdog above already
      // treats builtSomething as success; this exit now applies the SAME policy, and when the
      // readiness gate is enabled the success claim must still be EARNED by the objective scan.
      {
        const builtSomething = builtSomethingNow();
        let ok = expectsArtifacts && builtSomething;
        let summary = ok
          ? `Step limit reached (${stepCap}) — stopping here. Your files are saved; send another message to continue.`
          : `Step limit reached (${stepCap}). Stopped without completing.`;
        let buildHealth: { score: number; ready: boolean; blockers: string[]; warnings: string[]; tier: string; unassessed?: boolean } | undefined;
        if (ok && readinessGate) {
          try {
            const readiness = await dispatcher.assessBuildReadiness();
            buildHealth = { score: readiness.score, ready: readiness.ready, blockers: readiness.blockers, warnings: readiness.warnings, tier: readiness.tier, ...(readiness.unassessed ? { unassessed: true } : {}) };
            if (readiness.unassessed) {
              // TD-2 / D-6: not verified. ok stays unchanged unless AGENTV3_UNASSESSED_FAILS=on.
              summary = `Step limit reached (${stepCap}) — your files are saved. The readiness check did not finish in time, so this app is NOT verified yet; send another message to continue.`;
              if (unassessedFailsBuild()) ok = false;
            } else if (readiness.ready) {
              // "verified READY" claimed more than this check knows (failedbr #2623, Q-3800): it scores the build, it does not
              // open the app as a user. The real-browser checks run after this line is written, and when one failed the
              // same reply read "verified READY (92/100)" and "it did not pass … I have NOT confirmed that it works".
              summary = `Step limit reached (${stepCap}) — the app passed its build checks (score ${readiness.score}/100). Files are saved; send another message to keep improving it.`;
            } else {
              ok = false;
              // User-facing: short + plain (admin 2026-08-02). The exact blockers stay on the health card +
              // admin report; AGENTV3_VERBOSE_READINESS=on restores the detailed line for debugging.
              summary = (process.env.AGENTV3_VERBOSE_READINESS ?? '').trim().toLowerCase() === 'on'
                ? `Step limit reached (${stepCap}) — and the build is NOT ready (score ${readiness.score}/100).${readiness.blockers.length ? ` Must fix: ${readiness.blockers.join('; ')}.` : ''}`
                : NOT_READY_HEADLINE_CONTINUE;
              // ENDGAME REPAIR (QuizArena autopsy 2026-07-17, Slice 1): the builder died grinding the
              // last compile errors ONE per 4-5 step round-trip. Fix them OUTSIDE the step loop —
              // deterministic tsc-error fixers first (unused imports, import/export drift — pure code,
              // no tokens), then ONE batch LLM call for the residue — and re-earn the readiness
              // verdict. Only runs on an already-failing build, so it can only improve the outcome.
              if (endgameRepairEnabled()) {
                try {
                  const io = dispatcher.endgameIo();
                  const verdict = await withDeadline((signal) => runEndgameRepair({
                    ...io,
                    signal,
                    llmRepair: endgameBatchRepair,
                    log: (msg) => events.emit({ type: 'narration', agent: agentRole, text: msg, ts: Date.now() }),
                    // Q-1011: the build's signal is the deadline's parent, so one signal ends the
                    // repair on the deadline OR a Stop, and the model call sees it.
                  }), 150_000, 'endgame-repair', this.opts.signal);
                  if (verdict.attempted && verdict.errorsAfter < verdict.errorsBefore && !verdict.tscUnverified) {
                    const after = await dispatcher.assessBuildReadiness();
                    buildHealth = { score: after.score, ready: after.ready, blockers: after.blockers, warnings: after.warnings, tier: after.tier, ...(after.unassessed ? { unassessed: true } : {}) };
                    if (after.unassessed) {
                      summary = `Step limit reached (${stepCap}) — endgame repair cut the compile errors ${verdict.errorsBefore} → ${verdict.errorsAfter}, but the readiness check did not finish, so this app is NOT verified yet.`;
                    } else if (after.ready) {
                      ok = true;
                      summary = `Step limit reached (${stepCap}) — endgame repair then fixed the remaining ${verdict.errorsBefore} compile error(s) (${verdict.deterministicFixes.length} mechanically, ${verdict.llmFilesWritten} file(s) via one batch pass) and the app now passes its build checks (score ${after.score}/100).`;
                    } else {
                      summary = `Step limit reached (${stepCap}) — endgame repair cut the compile errors ${verdict.errorsBefore} → ${verdict.errorsAfter}, but the build is still NOT ready (score ${after.score}/100).${after.blockers.length ? ` Must fix: ${after.blockers.join('; ')}.` : ''}`;
                    }
                  }
                } catch { /* endgame is best-effort — the honest NOT-ready verdict above stands */ }
              }
            }
          } catch { /* gate is best-effort — a scan error never flips the evidence verdict */ }
        }
        // U-1 — LintGate (default-OFF) also applies at the step-cap exit.
        if (ok && lintGate) {
          try {
            const lint = await dispatcher.assessLintGate();
            if (lint.blocked) {
              ok = false;
              const detail = lint.blockers.length ? ` ${lint.blockers.slice(0, 3).join('; ')}.` : '';
              summary = `Step limit reached (${stepCap}) — and the lint gate found ${lint.errorCount} ESLint error${lint.errorCount === 1 ? '' : 's'}.${detail}`;
            }
          } catch { /* lint gate is best-effort — a scan error never flips the verdict */ }
        }
        // P-PIPE — build-end dependency-health advisory also applies at the step-cap exit (advisory-only).
        if (ok && depHealthGate && expectsArtifacts && totalToolUses > 0) {
          try {
            const advisory = await dispatcher.assessDependencyHealthGate();
            if (advisory) summary = `${summary}\n\n${advisory}`;
          } catch { /* advisory gate is best-effort — never fails a build */ }
        }
        // P-PIPE — build-end prettier advisory also applies at the step-cap exit (advisory-only, never blocks).
        if (ok && prettierGate && expectsArtifacts && totalToolUses > 0) {
          try {
            const advisory = await dispatcher.assessPrettierGate();
            if (advisory) summary = `${summary}\n\n${advisory}`;
          } catch { /* advisory gate is best-effort — never fails a build */ }
        }
        // Cap-4 injection — /health route injection also applies at the step-cap exit (additive, never blocks).
        if (ok && observabilityInject && expectsArtifacts && totalToolUses > 0) {
          try {
            const note = await dispatcher.injectObservability();
            if (note) summary = `${summary}\n\n${note}`;
          } catch { /* injection is best-effort — never fails a build */ }
        }
        // Slice 3 — AUTO-RESUME: a NOT-ready artifact build at the cap continues (bounded) instead of
        // dying; the model is steered at the remaining blockers so the extension is spent finishing,
        // not wandering. Chat runs / aborted runs / builds that produced nothing never extend.
        if (!ok && expectsArtifacts && builtSomething && stepResumesLeft > 0 && !this.opts.signal?.aborted) {
          stepResumesLeft--;
          stepCap += Math.max(20, Math.ceil(maxSteps / 2));
          const blockerNote = buildHealth?.blockers.length
            ? ` Remaining blockers to fix: ${buildHealth.blockers.join('; ')}.`
            : '';
          pushPlatformTurn(`[BUILD RESUME] The step budget was extended ONCE to let you finish — do not start over and do not rebuild what exists.${blockerNote} Fix what is listed, verify with tsc, and finish.`);
          events.emit({ type: 'narration', agent: agentRole, text: '🔁 The build hit its step budget while unfinished — extending once to complete the remaining blockers…', ts: Date.now() });
          continue stepResumeLoop;
        }
        // SIBLING of the notice above: this is the step-cap exit, a second and entirely separate `done`
        // emit. A long build is exactly the kind most likely to drop a feature, so leaving this one
        // silent would have hidden the worst cases.
        if (ok) summary = `${summary}${missingFeatureNotice(buildHealth?.warnings)}`;
        // Go-live PR 13: what this app needs to run, as Buy/Connect choices. AGENTV3_SERVICE_RECO
        // (default OFF) is checked FIRST so the off path does no I/O. Best-effort, never blocks.
        if (ok && expectsArtifacts && envFlag('AGENTV3_SERVICE_RECO')) {
          try {
            const snap = await dispatcher.projectSnapshot();
            const reco = snap ? serviceRecommendationEvent(snap) : null;
            if (reco) events.emit(reco);
          } catch { /* a recommendation must never fail a build */ }
        }
        await persist(ok ? 'complete' : 'stopped');
        events.emit({ type: 'done', ok, summary, ts: Date.now(), ...(buildHealth ? { readiness: buildHealth } : {}) });
        return { ok, summary, steps, usage, billedUsd: billed(), ...(readyMark ? { readyAt: readyMark } : {}) };
      }
      } // stepResumeLoop
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      await persist('error');
      events.emit({ type: 'error', message, ts: Date.now() });
      return { ok: false, summary: `Error: ${message}`, steps, usage, billedUsd: billed(), ...(readyMark ? { readyAt: readyMark } : {}) };
    }
  }
}
