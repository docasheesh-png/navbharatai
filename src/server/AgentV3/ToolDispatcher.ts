import { gamePlayerFileSource } from '../lib/GamePlayerBodyGenerator';
import { PUZZLE_STARTERS, type PuzzleStarterId } from '../lib/GamePuzzlePackStarter';
import { generateProceduralObject } from '../lib/proceduralObjects/recipe';
import { askStandIn, generateStandIn } from './gameAssets/standInObject';
import { composeAction } from './gameAssets/composeAction';
import { composeRule } from './gameAssets/composeRule';
import { composeEffect } from './gameAssets/composeEffect';
import { deadStoreSubscriptionNote } from './deadStoreSubscription';
import { CAR_FILE_PATH, raceCarFile } from './carSwap';
import { GAME_SEED_FILE_PATH, gameSeedFileSource, starterCarPaint, withGameSeedFacets, type GameSeedFacet } from '../lib/projectVariety';
import { splitSeedOrphans, seedOrphanObservation, kitOrphanObservation } from './seedOrphanOwnership';
import { labelAuthoredFields } from '../AppMakerLab/intelligence/A11yLinter';
import { assertCanaryLegacyAllowed } from './reliability/canarySpendGuard';
import { ASSET_MODELS_PATH, localModelSubjects, readyModelFor, localModelLead } from './gameAssets/localModelNote';
import { addLibraryModels, workspaceGameAssetPersistence } from './gameAssets/assetSeed';
import { GAME_WORLD_STREAMING_PATH } from '../lib/GameWorldStreamingGenerator';
import { externalGameAssetsEnabled, libraryRequirement } from './gameAssets/assetPlan';
import { ownModelGuide } from './gameAssets/modelSourcesGuide';
import { addLibraryTextures, textureResultNote } from './gameAssets/textureLibrary';
import { generateCharacterCustomizer } from '../lib/CharacterCustomizerGenerator';
import { REVIEWED_GAME_ASSETS } from './gameAssets/providers';
import type { AssetRequirement } from './gameAssets/assetPolicy';
import { randomUUID } from 'node:crypto';
import { entryShadowNote } from './entryShadow';
import { bannedInstallRefusal, bannedPackageGuardEnabled, stripBannedDeps, strippedDepsNote } from './reliability/bannedPackages';
import { systemPackageInstallRefusal } from './systemPackageInstall';
import { startsExpressServer, spaFallbackWriteNote } from './SpaFallbackAnalysis';
import { PARTIAL_CONTENT_KEY, PendingWrites, resumeTruncatedEnabled, truncatedWriteNotice } from './reliability/resumeWrite';
import { recordingActuator } from './recordedWrites';
import { markPreviewGaveUp, previewGaveUp } from './previewGiveUp';
import { repeatedReadNotice, READ_LOOP_LIMIT, repeatedCommandNotice, commandKey } from './repeatedReads';
import { repeatedEditNotice } from './repeatedEdits';
import { missingMembers, declaredMembers, relativeImports, resolveCandidates, memberListNote, RECIPE_LIBRARY_PATH, type MissingMember } from './typeMembers';
import { fixNodeModulesTypo } from './nodeModulesTypo';
import { fixSandboxWorkspaceCd } from './sandboxWorkspaceCd';
import { healWouldOscillate } from './HealLedger';
import { contractRenamesFromSource, contractRenameHealEnabled, fixRecordedTypeRenames, errorsAfterTypeRenames, typeRenameHealNote, valueUsedAsTypeName, type ContractRename } from './contractRenames';
import { CONTRACT_PATH_CANDIDATES } from './contractLocation';
import type { AgentEventStream } from './AgentEventStream';
import { parseNpmAuditSummary, looksLikeDependencyInstall } from './npmAuditSummary';
import { shouldRunAuditFix, auditFixOutcome, AUDIT_FIX_COMMAND } from './npmAuditFix';
import { narrationText, type NarrationId, type NarrationParams } from './narrationCatalogue';
import { noteHeal } from './HealLedger';
import { decideSupersede } from './previewSupersede';
import { missingRanges, latestVersionsCommand, versionHint, isSafePackageName } from './npmVersionHint';
import { cdnPdfWorkerNote } from './pdfWorkerSource';
import { parallelSiblingBrief, readSiblingTasks } from './parallelSiblings';
import { caseOnlyTwins, caseTwinCheckable, caseTwinNote } from './caseTwin';
import { mixedScriptWriteNote } from './scriptIntegrity';
import { peerConflicts, peerDataCommand, peerConflictHint, etargetRecommendation, etargetHintLine, forcesPeers, installedPackageNames, deprecationCommand, deprecationHint } from './peerCompatHint';
import { declaredRoutes, paramOnlyMatch, type DeclaredRoute } from './routerPaths';
import { DECLARED_PORT_FILES } from './declaredPort';
import { appPortsFrom, isSecondaryAppPort, type AppPortMap } from './appPorts';
import { sandboxStore } from './SandboxStore';
import { buildPreKillPortCommand, detachBackgroundJobs, isLongRunningCommand, BACKGROUND_JOB_LOG } from './sandbox/EngineerAI/actuators/devServerHost';
import { pipedGateExitCodeWarning } from './pipedGateExitCode';
import { browserCodeInNodeHint, nodeRunTarget, shouldRefuseBrowserOnlyRun, browserOnlyRunMessage, browserOnlyWriteNote } from './browserCodeInNode';
import { verifyInjectedSecrets, preflightNarration, type SecretVerdict } from './secretPreflight';
import { inspectCredentials } from './credentialSafety';
import { probeCredentials, realProbeFetch, credentialProbeEnabled, relevantToApp, type ProbeVerdict } from './credentialProbe';
import { planSecretRequest, secretRequestPrompt, secretRequestResult, isAiModelKey, keylessAiNote, unansweredOnly, alreadyAskedNote, type SecretAnswer, type SecretAsk } from './secretRequest';

/**
 * Sentinel command that forces the user's vault secrets onto disk regardless of the "is this an app
 * command?" gate.
 *
 * ROOT CAUSE it closes (mitrify autopsy 2026-08-04, and the admin's direct question — "agar user keys daal
 * bhi de, to kya app un keys ko padh payega?"): the secrets `.env` was written LAZILY, from inside
 * `run_command`, the first time a command looked like npm/node/vite. But a managed preview — an import
 * turn, the Diagnose button, `update_preview` — starts the dev server through the ACTUATOR, never through
 * `run_command`. On those paths no `.env` was ever written, so the app booted with none of the keys the
 * user had carefully saved in Settings. The keys were stored correctly, the app read `.env` correctly, and
 * the two were never introduced. Now the write is also driven explicitly, before any dev server can start.
 */
export const ALWAYS_WRITE_SECRETS = '__navbharatai_always_write_secrets__';
import type { WorkspaceState } from './WorkspaceState';
import type { ToolUse } from './ClaudeClient';
import type { AgentRole, ToolName, TodoItem, TodoStatus } from './types';
import { defaultToolCatalog, isRecipeName, recipeListing } from './ToolCatalog';
import { withStructuredArguments } from './toolArgumentShape';
import type { Checkpointer } from './GitManager';
import { isWorkerRole, isPlanningOnlyRole, PLAN_YOURSELF_NOTE } from './AgentRegistry';
import { getWorkspaceMemory } from './WorkspaceMemory';
import { shellBuildProvesSuccess } from './buildFailurePrediction';
import { robustTscCommand, recipeInstallCommand, RECIPE_DEPS_BUSY_MARKER, sharedBareTypecheckCommand, nodeModulesStampAfterInstall } from './tscCommand';
import { parseTscErrors, fixTypeOnlyValueImports as fixTypeOnlyValueImportsFromErrors, type TscError } from './EndgameRepair';
import { tscCommandVerdict, looksLikeTypecheckCommand, tscVerdict, countTscErrors, buildScriptTypecheckVerdict, type TypecheckCommandProof } from './TscGate';
import { checksWholeDefaultTsProject } from './tscCommandMode';
import { pathMissHint } from './suggestFilePath';
import { analyzeCodeSmells, renderCodeSmells } from './CodeSmellAnalyzer';
import { detectTestPlan, parseTestOutcome, withSandboxBrowsers, withTestFilter } from './testRunner';
import { findInCatalog } from '../lib/heroObjectSpec';
import { PLACEMENT } from '../lib/objectCatalogTypes';
import { planGameLibrary, type LibraryRequest } from './gameAssets/gameLibrarySelection';
import { searchGameLibrary, gameLibraryObjectNote } from './gameAssets/gameLibrary';
import { resolveObjectSpec, renderSpec, memoryCache } from '../lib/objectSpecProvider';
import { aiRouter } from '../lib/aiRouter';
import { detectTypecheckPlan, parseTypecheckOutcome, typecheckSummary, type TypecheckOutcome } from './crossLangTypecheck';
import { whoImports, dependenciesOf, impactOf, definitionsOf, referencesOf, resolveGraphFile } from './codeGraph';
import { findSyntaxErrors, syntaxRepairInstruction, firstSyntaxError, writeParseGuardEnabled, parseGuardDecision, isDuplicateDeclarationError } from './SyntaxCheck';
import { htmlEditVerdict, isHtmlPage } from './editIntegrity';
import { checkPreviewCompiles, previewCompileApplicability, previewDivergenceBlocksDelivery } from '../runtime/PreviewCompileCheck';
import { detectLinters, parseLintOutcome, type LintOutcome } from './lintRunner';
import { lintGateVerdict, type LintGateVerdict } from './LintGate';
import { analyzePackageHealth, packageHealthSummary } from './packageHealth';
import { assessFullRewrite } from './rewriteRisk';
import { isOurStarterFile, starterTemplates } from './starterFragment';
import { STARTER_MOUNTS, appIsUntouchedStarter, gameStarterAutoMountEnabled, starterMountedAppSource, starterToMount, type StarterMountId } from './gameStarterMount';
import { applyStrictTrial } from './strictTrial';
import { analyzeToolchain } from './toolchainPins';
import { planAppDefaults, defaultAssetPath, upgradeGeneratedServiceWorker, SERVICE_WORKER_FILE, viteAppOnDisk } from './appDefaults';
import { APP_ENTRY_CANDIDATES, resolveAppDisplayName } from './appDisplayName';
import { computeMove, type MoveFile } from './codemodMoveFile';
import { buildArchitectureMap, renderArchitectureMap } from './architectureMap';
import { findUnwiredFiles, unwiredFilesSummary } from './deadCode';
import { buildApiGraph, apiWiringSummary, apiEndpointBlastReport } from './apiGraph';
import { analyzeSchemaGraph, schemaGraphSummary, analyzeSqlSchema, sqlSchemaSummary, schemaGraphReport } from './schemaGraph';
import { generateSchemaTypes } from './schemaTypeGen';
import { analyzeCiWorkflow, ciWorkflowSummary, repairCiWorkflow, ciPlatform } from './ciWorkflowAnalysis';
import { mapWithConcurrency, withTimeout } from './asyncUtils';

/** A recipe's files in flight at once: enough to end the one-by-one wait, few enough for any sandbox. */
const RECIPE_WRITE_CONCURRENCY = 6;
/** The kit files whose creation gives a game its own seed (src/game/gameSeed.ts, Q-3373): the action town and the race starter. */
const ACTION_TOWN_PATH = 'src/game/three/buildings.ts', RACE_STARTER_PATH = 'src/game/RacingRoadGame.tsx';
import { runWithToolSignal } from './toolDeadline';
import { analyzeArchitecture, architectureSummary, generateArchitectureDoc, orphanComponentFile } from './ArchitectureAnalysis';
import { securitySummary, securityWriteNote } from './SecurityAnalysis';
import { applyPreviewDomain } from './PreviewDomain';
import { injectAppSignature, hasCurrentAppSignature } from './appSignature';
import { mergeDotEnv, gitignoreWithEnv, dotEnvValue } from '../secrets/appSecretsEnv';
import { ensureBootEnv, ENV_SCAN_COMMAND } from './devSecretsBoot';
import { envNamesFromGrep, detectDatabaseProvider } from './ImportPreview';
import { parseDevServerHealthLine } from './sandbox/EngineerAI/actuators/DevServerRecovery';

/** PURE. A bash result that says the dev server is UP on a port, with no preview published yet. */
export function shouldAutoPublishPreview(bashOutput: string, previewPublished: boolean, env: NodeJS.ProcessEnv = process.env): boolean {
  if (previewPublished || String(env.AGENTV3_AUTO_PREVIEW ?? '').trim().toLowerCase() === 'off') return false;
  const v = parseDevServerHealthLine(String(bashOutput ?? ''));
  return !!v && v.up && Number.isInteger(v.port) && (v.port as number) > 0;
}
import { collectWorkspaceFiles } from './WorkspaceFiles';
import { importCheckNote } from './writeTimeImportCheck';
import { qualityNote, writeQualityEnabled, modelDesignLine } from './writeTimeQualityCheck';
import { lintBuiltApp, a11yHandBack } from './buildQualityLint';
import { storeEffectLoopNote } from './storeEffectLoop';
import { detachedMethodNote } from './detachedMethod';
import { rootThemeHooks, deadThemeSwitchNote } from './deadThemeSwitch';
import { pruneGeneratedListing } from './generatedListing';
import { inventedKitClasses, inventedKitClassNote, keepKitOnRewrite, kitKeepToolNote, leftToTheKit, usesNonKitNbClass } from './kitRestore';
import { findUndefinedClasses, isProjectStylesheet, undefinedClassesInFile, undefinedClassesWriteNote, stylesheetClassBrief, undefinedClassWriteNote, cssImportsOf, unimportedSheetNote, missingImportedSheetNote, collectDefinedClasses } from './CssConsistency';
import { APPEND_WITH_EMPTY_OLD_STRING } from './appendByEdit';
import { scopeStyleHandBack } from './stylePolishResume';
import { orphansToHandBack } from './orphanHandBack';
import { batchSizeNote } from './batchSize';
import { pageDesignWriteNote, isPageFile, analyzeDesignCoverage, type DesignDefect } from './DesignCoverage';
import { currentPass, runInPass, inPlatformPass, isGreenLatched, assertWriteAllowed } from './greenFreeze';
import { shellWriteTargets, shellRemovalTargets, shellReadBackTargets, shellRemovedOperands, removedRecordedPaths } from './shellWriteTargets';
import { unfixableInstallNote } from '../lib/unfixablePackages';
import { isBareManifestInstall, manifestRangeRepairEnabled, repairUnavailableRanges, manifestRepairNote } from './manifestRangeRepair';
import { shellMayWriteOpaquely, markCommand, changedFilesCommand, parseChangedFiles } from './shellWriteReconcile';
import { isScratchCapture } from './scratchCapture';
import { mentionGrepCommand, parseMentionGrep } from './scratchCopies';
import { isKnownKitVersion, recipeWritesReact, projectRunsReact } from '../lib/gameRecipeLayers';
import { shadowingTwins, shadowTwinEnabled, removablePath, shadowTwinToolNote, shadowKeptToolNote, type ShadowTwinTally } from './shadowTwin';
import { tscErrorCauses, tscCauseNote, exportTargetCandidates, exportSearchCommand, missingExportNames, mistypedImport } from './tscErrorCause';
import { WRITE_TYPECHECK_NOT_READY_MARKER, writeTypecheckNotReadyReason,
  writeTypecheckEnabled, shouldTypecheckWrite, writeTypecheckCommand, writeTypecheckWarmupCommand, WARMUP_COMPILED_MARKER, writeTypecheckNote, writeTypecheckCleanNote, WriteTypecheckQueue,
  shouldProbeTsconfig, probeExhausted, isMissingFileError, type TsProjectVerdict,
  emptyWriteTypecheckStats, splitByWrittenFiles, WRITE_TYPECHECK_TIMEOUT_MS, MAX_WRITE_TYPECHECK_TIMEOUTS,
  type WriteTypecheckStats,
  typeOnlyWriteHealEnabled, typeOnlyHealTargets, withoutHealedTypeOnly, healedTypeOnlyNames, typeOnlyHealNote,
  splitByRemedy, noWriteTypecheckVerdict, type WriteTypecheckRunOutcome, writeErrorTrendNote,
  isTestOnlyFile, releaseBuildExcludesTests, releaseConsequence } from './writeTimeTypecheck';
import { scanAuthenticity, authenticitySummary, authenticityConfidenceCount, fakeResultWriteNote } from './AuthenticityAnalysis';
import { fakeFeatureWriteNote, noFakeFeaturesEnabled } from './fakeFeatureScan';
import { hollowFeatureWriteNote } from './hollowFeature';
import { browserAiKeyWriteNote } from './browserAiKeyScan';
import { mixedSvgImportWriteNote } from './svgImportShape';
import { uploadStorageWriteNote } from './browserFileStore';
import type { AuthenticityIssue } from './AuthenticityAnalysis';
import { scanAccessibility, accessibilitySummary } from './AccessibilityAnalysis';
import type { AccessibilityIssue } from './AccessibilityAnalysis';
import { scanObservability, observabilitySummary } from './ObservabilityAnalysis';
import { scanGracefulShutdown, gracefulShutdownSummary } from './GracefulShutdownAnalysis';
import { scanSecurityHeaders, securityHeadersSummary } from './SecurityHeadersAnalysis';
import { scanProjectSri, sriSummary } from './SriAnalysis';
import { scanProjectCsp, cspSummary } from './CspMetaAnalysis';
import { scanProjectCommentLanguage, commentLanguageSummary } from './CommentLanguageAnalysis';
import { scanProjectUploadValidation, uploadValidationSummary } from './UploadValidationAnalysis';
import {
  scanCompliance, complianceSummary,
  detectsPiiCollection, detectsTracker, detectsConsentUI, looksLikePrivacyPolicy,
} from './ComplianceAnalysis';
import type { ComplianceIssue, ComplianceSeverity } from './ComplianceAnalysis';
import { redactCredentialLogs } from './credentialLogRedaction';
import type { DependencyIssue } from './DependencyAnalysis';
import type { EnvVarIssue } from './EnvVarAnalysis';
import { computeBuildConfidence, buildConfidenceSummary, type SeverityTally } from './BuildConfidence';
import { isExternalToolName, parseToolName } from './mcpClient';
import { callRemoteTool } from './mcpTransport';
import type { SafeMcpTool } from './mcpClient';
import type { McpServerConfig } from './mcpTransport';
import { featureFileGuardEnabled, protectedFeatureFileDeletion, protectedFeatureFileMessage } from './featureFileGuard';
import { classifyCommandRisk, governanceNote, destructiveSourceDeletionTarget, destructiveSourceDeletionMessage, runtimeManifestDeletionTarget, runtimeManifestDeletionMessage, isDestructiveEmptyOverwrite, emptyOverwriteMessage, singleSourceDeleteTargets, importedFileDeletionMessage, wouldEraseUserSecrets, eraseUserSecretsMessage, envReadBlockedRemedy } from './CommandGovernance';
import { ToolRefusal, refuse } from './toolRefusal';
import { scaffoldGuard, scaffoldGuardMessage } from './ScaffoldGuard';
import { cloneDestination, shouldRefuseClone, cloneGuardMessage } from './gitCloneGuard';
import { dependencyMutationGuard, dependencyMutationGuardMessage } from './DependencyMutationGuard';
import { previewGuard, previewGuardMessage } from './PreviewGuard';

import { ensureViteAllowedHosts, ensureViteResolveAlias } from './ViteConfigGuard';
import { ensureTsconfigBaseUrl, ensureTsconfigJsx, healTsconfigConflictTail, type TsconfigJsxContext } from './TsconfigGuard';
import { conflictMarkerRefusal, writeConflictGuardEnabled } from './conflictMarkerGuard';
import { applyFullStackGuards, dedupeSameModuleImports } from './FullStackGuards';
import { duplicateModuleTarget, dedupeStylesheetImports, isAppWideStylesheet } from './ProjectIntegrityChecks';
import { writesAreUnread } from './unreadWrites';

/**
 * Deterministic config backstops applied to EVERY file write (each no-ops for a non-matching path):
 * Vite preview-host allowance, the dep-free `@`→/src alias, and tsconfig baseUrl/paths restoration — so a
 * model rewrite of vite.config/tsconfig can never silently re-break the preview or baseUrl-"src" resolution.
 */
function guardConfigContent(path: string, content: string, ctx: TsconfigJsxContext = {}): string {
  return applyFullStackGuards(path, ensureTsconfigBaseUrl(path, ensureTsconfigJsx(path, healTsconfigConflictTail(path, ensureViteResolveAlias(path, ensureViteAllowedHosts(path, content))), ctx)));
}
import { ViteReactProvider } from './sandbox/AppMakerLab/generator/templates/ViteReactProvider';
import { TemplateRegistry } from './sandbox/AppMakerLab/generator/templates/TemplateRegistry';
import { analyzeDependencies, dependencySummary } from './DependencyAnalysis';
import { analyzeMaintainability, maintainabilitySummary } from './maintainabilityAnalysis';
import { analyzeLockfiles, lockfileSummary, detectPackageManager, packageManagerSummary } from './lockfileAnalysis';
import { detectMonorepo, monorepoSummary } from './monorepoAnalysis';
import { analyzeThreatModel, threatModelSummary } from './threatModelAnalysis';
import { analyzeHeavyImports, heavyImportSummary } from './heavyImportAnalysis';
import { analyzeQueryPatterns, queryPatternSummary } from './queryPatternAnalysis';
import { analyzeEffectCleanup, effectCleanupSummary } from './effectCleanupAnalysis';
import { analyzeCoupling, couplingSummary } from './couplingAnalysis';
import { analyzeQueryOptimizer, queryOptimizerSummary } from './queryOptimizerAnalysis';
import { optimizeInfra, infraOptimizeSummary } from '../lib/InfraOptimizer';
import { planDependencyAutoFix, dependencyAutoFixSummary, applyWellKnownMissingDeps, pinKnownDepsInInstallCommand, manifestRewrittenBy, viteRangeOf, reactRangeOf, capacitorRangeOf, pinKnownDepsInPackageJson, ensureFrameworkCoreDeps, restoreDroppedDependencies, restoreInconsistentDowngrades, npmInstallMaskedFailure, needsViteDependencyMetadata, installSelectsVitestVersion, type ViteDependencyMetadata } from './DependencyAutoFix';
import { quoteShellRouteGroupPaths } from './shellCommandSafety';
import { resolveStringArg, missingArgMessage } from './toolArgRepair';
import { prismaRepairHint, isPrismaCliMissingError } from './prismaRepairHint';
import { provisionPathSummary } from './sandbox/dbProvisionVerify';
import { sandboxPostgresEnabled, commandNeedsLiveDatabase, schemaTargetsPostgres, postgresEnvLines, schemaTargetsSqlite, revertSqliteToPostgres, postgresPreflightProbeCommand, shouldPreflightPostgres, canAttemptPostgresRevival, isUserOwnedDatabaseUrl } from './postgresProvision';
import { looksLikeDbUnreachable } from './sandbox/EngineerAI/actuators/sandboxHealth';
import { extractMissingPrismaExports, isEnumConsumerFile, fixDanglingEnumConsumer } from './prismaEnumConsumers';
import type { BackendProvisionResult } from './sandbox/EngineerAI/actuators/IEngineerActuator';
import { nextBuildRepairHint, nextMiddlewareCorrectPath } from './frameworkBuildHints';
import { tsxRelocationFor, tsFileHasJsx, tsJsxRenameEnabled } from './LanguageCoherence';
import { analyzePwa, pwaSummary } from './PwaAnalysis';
import { extractEnvRefs, parseEnvKeys, analyzeEnvVars, envVarSummary } from './EnvVarAnalysis';
import { resolveLocalImport } from './ArchitectureAnalysis';
import { assessReadiness, readinessTimeoutMs, readinessVerdict, unassessedReadinessReport, type ExtraFinding, type ReadinessReport } from './Readiness';
import { STARTER_ENTRY_CONTENT, STARTER_ENTRY_PATHS, entryIsStillTheStarter, starterAppBlocker, starterPreviewNote } from './stillTheStarterApp';
import { isUiComponentPath, entryLateNote, MIN_SCREENS_BEFORE_NOTE, entryFirstWriteNote } from './earlyPreview';
import { autoStyleFloorEnabled, autoStyleSheet, withAutoStyleImport, keepAutoStyleImport, AUTO_STYLE_PATH } from './autoStyleFloor';
import { entryAutoWireEnabled, isAutoWiredEntry, isScreenPath, zeroPropExport, childrenOnlyProvider, autoWiredEntry, autoWiredNote, type WiredExport } from './entryAutoWire';
import { authoredPathSet, splitByAuthorship, preExistingCodeObservation, droppedRelativeImports, droppedImportOrphanLabel, importStem } from './buildAuthorship';
import { loadedMissingPackageUses, notInstalledBlockerLabel, undeclaredInstalledLabel, type MissingPackageUse } from './missingPackageBlockers';
import { computeReachability, splitByReachability, unreachableCodeObservation, type ReachabilityVerdict } from './appReachability';
import { deletionCandidates, deletionReconciledMessage } from './fileDeletion';
import { importsOfDeletedFiles, danglingImportNote, deletedImportNoteEnabled, orderImportCandidates, readSourcesWithinBudget, withoutDeletedImportNote } from './deletedImportNote';
import { filesOutsideTheApp, outsideAppMatcher, outsideTheAppNote, foldersOutsideTheApp, inFolderOutsideTheApp } from './outsideTheApp';
import { userFileGuardEnabled, unaskedUserFileRemovals, userFileRemovalMessage } from './userFileGuard';
import { prunableGraphPaths, pruneWasRefused, pruneRefusedMessage } from './graphReconcile';
import { analyzeHooksRules, hookViolationWriteNote } from './HooksRulesAnalysis';
import { dedupeDuplicateImports } from './DuplicateImportGuard';
import { isReactFamilyFramework } from './frameworkFamily';
import { analyzeImportExports } from './ImportExportAnalysis';
import { reconcileImportExports, addMissingProjectImports, fixWrongSourceImports, fixTypeOnlyValueImports } from './ImportExportReconcile';
import { installedExportsCommand, parseInstalledExports } from './installedExports';
import { analyzeJsxComponents } from './JsxComponentAnalysis';
import { analyzeUndefinedHooks } from './UndefinedHookAnalysis';
import { analyzeDependencyConstraints } from '../AI/reasoning/ConstraintSolver';
import { analyzeTestCoverage, testCoverageSummary } from './TestCoverageAnalysis';
import { analyzeRequirementCoverage, requirementCoverageSummary, currentRequestForCoverage } from './RequirementCoverage';
import { auditNamedParts, namedPartsNudge, MAX_NUDGES } from './namedParts';
import { declinedFeatureNudge } from '../lib/solveAndCheck';
import { binaryTextWriteRefusal } from './binaryTextWrite';
import { isKeyboardOnlyGame, touchGameNoteEnabled, touchPlayableNote } from './touchPlayableGame';
import { vehicleShapeHalves, vehicleShapeFindings, handWrittenVehicleNote, type VehicleShapeHalves } from './handWrittenVehicleScan';
import { unguardedEnvClient, unguardedEnvClientNote } from './unguardedEnvClient';
import { kitLibraryRewriteRefusal } from './kitLibraryGuard';
import { groundShapeHalves, groundShapeFindings, handWrittenGroundNote, ownLandFindings, ownLandNote, type GroundShapeHalves } from './handWrittenGroundScan';
import { missingCityGround, missingGroundContact } from './groundContactRule';
import { heldSubjects, missingHeldModels, PLAYER_FILE_PATH } from './heldItemRule';
import { missingEnterableHouses } from './enterableHouseRule';
import { missingBulletCollision } from './bulletCollisionRule';
import { raceCourseHalves, raceCourseFinding, endlessRaceCourseNote, endlessRaceCourseBlocker, type RaceCourseHalves } from './endlessRaceCourse';
import { actionPoseHalves, actionPoseFinding, actionPoseNote, actionPoseWarning, isGameOwnSource, type ActionPoseHalves } from './actionVisibility';
import { shellHalves, shellBypassFinding, shellBypassNote, shellBypassWarning, type ShellHalves } from './shellBypass';
import { generateReadme } from './ReadmeGenerator';
import { generateEnvExample } from './EnvExampleGenerator';
import { generateGitignore } from './GitignoreGenerator';
import { generateOpenApi, type RouteSpec } from '../lib/OpenApiGenerator';
import { generateApiDocs, type RouteDoc } from '../lib/DocGenerator';
import { generateDevGuide, type DevGuideScript } from '../lib/DeveloperGuideGenerator';
import { generateUnitTest, type FunctionDef } from '../lib/TestSkeletonGenerator';
import { withVitestDeclared, recipeShipsVitestTest, vitestDeclarationNote, generatedUnitTestNote, needsVitestVersionSelection } from './TestGenerationAgent';
import { isAppAnalysisPath } from './appAnalysisPaths';
import { angularValidationPlan, isAngularValidationCommand, parseAngularValidation, angularTypeScriptOnlyWriteNote } from './angularValidation';
import { renderSeenThisBuild } from './renderProof';
import { generateIntegrationTests } from '../lib/IntegrationTestGenerator';
import { addDependency, removeDependency as removeOneDependency, listDependencies } from './packageEdit';
import { planE2eScaffold, e2eScaffoldSummary, isPlatformE2eScaffold } from './e2eScaffold';
import { pickDevScript, parsePackageJson } from './devScript';
import { generateObservability, type ObservabilityTarget } from '../AppMakerLab/generator/ObservabilityGenerator';
import { generateBundleOptimization } from '../AppMakerLab/generator/BundleOptimizationGenerator';
import { generateSeedData, type EntitySpec } from '../AppMakerLab/generator/MockDataGenerator';
import { generateAuthCode, type AuthType } from '../AppMakerLab/generator/AuthCodeGenerator';
import { generateMigration, type MigrationEntity, type MigrationDialect, type SqlProvider } from '../AppMakerLab/generator/MigrationGenerator';
import { generateDeployArtifacts, type DeployArtifactInput, type PackageManager } from '../lib/DeployArtifactGenerator';
import { generateDeployConfig, isDeployTarget } from '../lib/DeployConfigGenerator';
import { generateK8sManifests, generateHelmChart, generateTerraformCloudRun, generateAnsiblePlaybook, type IaCOptions } from '../lib/IaCGenerator';
import { resolveDependencies, scanVulnerabilities, vulnScanSummary } from '../lib/VulnScanner';
import { analyzeAppDependencies, licenseAdvisorySummary } from '../AppMakerLab/SBOMGenerator';
import { dependencyHealthVerdict } from './DependencyHealthGate';
import { prettierGateResult, prettierAdvisory } from './PrettierGate';
import { injectObservabilityFixes } from './ObservabilityInjector';
import { wireOrphanPages } from './orphanPageWiring';
import { detectMigrationPlan, migrationPlanSummary } from './MigrationPlanner';
import { planProductionMigration, isProductionSafeCommand, migrationOutcome } from './productionMigration';
import { loadMigrationHistory, recordMigrationRun, summarizeMigrationHistory } from './migrationHistory';
import { generateDbConfig, isDbProvider } from '../lib/DbConfigGenerator';
import { generatePaymentIntegration, isPaymentProvider, projectHasServer, noServerPaymentGuidance } from '../lib/PaymentGenerator';
import { PAYMENTS_CLIENT_PATH, PAYMENT_SECRET_NAMES, isSafeTableName, paymentsClientHelper, serverlessPaymentGuidance } from '../lib/supabasePayments';
import { generateOtpIntegration, isOtpProvider } from '../lib/OtpGenerator';
import { generateTotpIntegration } from '../lib/TotpGenerator';
import { generateIndianValidatorsIntegration } from '../lib/IndianValidatorsGenerator';
import { generateAnalyticsIntegration, isAnalyticsProvider } from '../lib/AnalyticsGenerator';
import { generateMapIntegration, isMapProvider } from '../lib/MapGenerator';
import { generateJobsIntegration, isJobsProvider } from '../lib/JobsGenerator';
import { generateSchedulerIntegration } from '../lib/SchedulerGenerator';
import { generateSmsIntegration, isSmsProvider } from '../lib/SmsGenerator';
import { generatePasswordIntegration } from '../lib/PasswordGenerator';
import { generateRateLimitIntegration, isRateLimitStore } from '../lib/RateLimitGenerator';
import { generateApiVersionIntegration } from '../lib/ApiVersionGenerator';
import { generateCrudResource } from '../lib/CrudGenerator';
import { generateBookingIntegration } from '../lib/BookingGenerator';
import { generateInventoryIntegration } from '../lib/InventoryGenerator';
import { generateCrmIntegration } from '../lib/CrmGenerator';
import { generateHospitalErpIntegration } from '../lib/HospitalErpGenerator';
import { generateSchoolErpIntegration } from '../lib/SchoolErpGenerator';
import { generateCourierIntegration } from '../lib/CourierGenerator';
import { generateRestaurantPosIntegration } from '../lib/RestaurantPosGenerator';
import { generateRealEstateIntegration } from '../lib/RealEstateGenerator';
import { generateFitnessIntegration } from '../lib/FitnessGenerator';
import { generatePharmacyIntegration } from '../lib/PharmacyGenerator';
import { generateRecruitmentIntegration } from '../lib/RecruitmentGenerator';
import { generateInvoicingIntegration } from '../lib/InvoicingGenerator';
import { generateHelpdeskIntegration } from '../lib/HelpdeskGenerator';
import { generateSocietyIntegration } from '../lib/SocietyGenerator';
import { generateNgoIntegration } from '../lib/NgoGenerator';
import { generateFieldServiceIntegration } from '../lib/FieldServiceGenerator';
import { generateEventsIntegration } from '../lib/EventsGenerator';
import { generateSubscriptionIntegration } from '../lib/SubscriptionGenerator';
import { generatePollsIntegration } from '../lib/PollsGenerator';
import { generateBlogIntegration } from '../lib/BlogGenerator';
import { generateReviewsIntegration } from '../lib/ReviewsGenerator';
import { generateLoyaltyIntegration } from '../lib/LoyaltyGenerator';
import { generateReferralsIntegration } from '../lib/ReferralsGenerator';
import { generateCommentsIntegration } from '../lib/CommentsGenerator';
import { generateMessagingIntegration } from '../lib/MessagingGenerator';
import { generateListingsIntegration } from '../lib/ListingsGenerator';
import { generateJobBoardIntegration } from '../lib/JobBoardGenerator';
import { grepCommand, readGrepOutput } from './grepTool';
import { generateWishlistIntegration } from '../lib/WishlistGenerator';
import { generateAddressesIntegration } from '../lib/AddressesGenerator';
import { generateCouponsIntegration } from '../lib/CouponsGenerator';
import { generateKanbanIntegration } from '../lib/KanbanGenerator';
import { generateTimesheetIntegration } from '../lib/TimesheetGenerator';
import { generateLeaderboardIntegration } from '../lib/LeaderboardGenerator';
import { generateWaitlistIntegration } from '../lib/WaitlistGenerator';
import { generateTagsIntegration } from '../lib/TagsGenerator';
import { generateExperimentsIntegration } from '../lib/ExperimentsGenerator';
import { generateShortLinksIntegration } from '../lib/ShortLinksGenerator';
import { generateFeedbackIntegration } from '../lib/FeedbackGenerator';
import { generateConsentIntegration } from '../lib/ConsentGenerator';
import { generateConsentBannerIntegration, type ConsentBannerOptions } from '../lib/ConsentBannerGenerator';
import { generateActivityFeedIntegration } from '../lib/ActivityFeedGenerator';
import { generateCartIntegration } from '../lib/CartGenerator';
import { generateReactionsIntegration } from '../lib/ReactionsGenerator';
import { generateOrdersIntegration } from '../lib/OrdersGenerator';
import { generateFaqIntegration } from '../lib/FaqGenerator';
import { generateQuizIntegration } from '../lib/QuizGenerator';
import { generateAvailabilityIntegration } from '../lib/AvailabilityGenerator';
import { generateAnnouncementsIntegration } from '../lib/AnnouncementsGenerator';
import { generateCollectionsIntegration } from '../lib/CollectionsGenerator';
import { generateContactFormIntegration } from '../lib/ContactFormGenerator';
import { generatePageViewsIntegration } from '../lib/PageViewsGenerator';
import { generateGiftCardsIntegration } from '../lib/GiftCardsGenerator';
import { generateTeamsIntegration } from '../lib/TeamsGenerator';
import { generateStatusPageIntegration } from '../lib/StatusPageGenerator';
import { generateSurveyIntegration } from '../lib/SurveyGenerator';
import { generateSupportTicketIntegration } from '../lib/SupportTicketGenerator';
import { generateGraphqlIntegration } from '../lib/GraphqlGenerator';
import { generatePaginationIntegration } from '../lib/PaginationGenerator';
import { generateRbac } from '../lib/RbacGenerator';
import { generateIdIntegration } from '../lib/IdGenerator';
import { generateAdmin } from '../lib/AdminGenerator';
import { generateSettingsScaffoldIntegration } from '../lib/SettingsScaffoldGenerator';
import { generateDashboard } from '../lib/DashboardGenerator';
import { generateBackup } from '../lib/BackupGenerator';
import { analyzeRequirementGaps, renderRequirementGaps } from '../lib/RequirementGapAnalyzer';
import { generateI18n } from '../lib/I18nGenerator';
import { generateMotion } from '../lib/MotionGenerator';
import { generateGameRuntime } from '../lib/GameRuntimeGenerator';
import { generateGame3D } from '../lib/Game3DGenerator';
import { generateGameController } from '../lib/GameControllerGenerator';
import { generateGameVfxAudio } from '../lib/GameVfxAudioGenerator';
import { generateMelody } from '../lib/MelodyGenerator';
import { generateGameRoyale } from '../lib/GameRoyaleGenerator';
import { growthGuardEnabled, growsByLists, growthVerdict, growthRefusal, partsKnown, type PartsKnown } from './growthGuard';
import { enemyRequestOf, enemyFeatureSource, featuresIndexWith, ENEMIES_FEATURE_PATH } from '../lib/GameEnemiesFeature';
import { policeRequestOf, policeFeatureSource, POLICE_FEATURE_PATH } from '../lib/GamePoliceFeature';
import { generateOpenWorld, openWorldAppSource, GAME_FEATURES_INDEX, GAME_FEATURES_INDEX_PATH, streetDangerSource, GAME_STREET_DANGER_PATH, GAME_WORLD_FILE_PATH, gameWorldFileSource, GAME_PLAYER_FILE_PATH } from '../lib/GameOpenWorldGenerator';
import { objectForgeEnabled, FORGE_GUIDE, forgeUsage } from '../lib/objectForge/ObjectForgeGenerator';
import { authorObject, objectFileSource, pascal, OBJECTS_DIR } from '../lib/objectForge/forgeRuntime';
import { FORGE_EXAMPLES, FORGE_EXAMPLE_IDS } from '../lib/objectForge/forgeExamples';
import { parseCustomisation, applyEdits, customiseSummary, nodeNamesOf, specFromObjectFile, personSpecFor } from '../lib/objectForge/forgeCustomise';
import { generateGameShell } from '../lib/GameShellGenerator';
import { generateAthreeMap } from '../lib/athreeMap/AthreeMapGenerator';
import { generateWorld2D, world2dEnabled, WORLD2D_DIR } from '../lib/world2d/World2DGenerator';
import { world2dIntent } from './world2dIntent';
import { gameKitWants3D, gameTurnRequest } from './gameKitSeed';
import { forgeNotUsedFor, forgeNotUsedWarning, type MissingObject } from './forgeForMissing';
import { generateRequestedAthreeWorld } from '../lib/athreeMap/compositionRequest';
import { athreeMapIntent, athreeModulesFor, enforceAthreeModuleExclusions } from '../lib/athreeMap/athreeMapIntent';
import { ARCHETYPES, ARCHETYPE_IDS, type Archetype } from '../lib/athreeMap/athreeMapKinds';
import { applyMapPlanToFiles, measuredMapNote, planAthreeMap } from '../lib/athreeMap/mapPlanWiring';
import { describeRobotRun, runRobotChecksInWorker } from '../lib/athreeMap/mapRobotRun';
import { athreeMapEnabled } from '../lib/athreeMap/athreeMapLibrary';
import { mapPlanFromData } from '../lib/athreeMap/mapPlanData';
import { gameWorldSeed, mapPreviewCardFor } from '../lib/athreeMap/mapPreviewCard';
import { savedMapNamed } from '../lib/athreeMap/savedMapRequest';
import { listSavedMaps, type SavedMap } from '../lib/mapLibraryStore';
import { varietySeed } from '../lib/projectVariety';
import { generateGameSystems } from '../lib/GameSystemsGenerator';
import { generateGame2D } from '../lib/Game2DGenerator';
import { generateBoardGames, cricketRulesFileSource, CRICKET_RULES_PATH } from '../lib/BoardGamesGenerator';
import { generateGenreKits } from '../lib/GameGenreKitsGenerator';
import { planKitLayers, missingLayersNote, kitVersionNote, kitRefreshable, staleKitReason, recipeFilePool, recipeDependenciesNeeded, type LayerFile } from '../lib/gameRecipeLayers';
import { namedDependencies, manifestDirFor, unlistedDependencies } from './recipeDependencyLine';
import { generateUiStates } from '../lib/UiStatesGenerator';
import { generateFrontendStateIntegration } from '../lib/FrontendStateGenerator';
import { generateImageOptimization } from '../lib/ImageOptGenerator';
import { generateSsoIntegration } from '../lib/SsoGenerator';
import { generateAbac } from '../lib/AbacGenerator';
import { generateMetrics } from '../lib/MetricsGenerator';
import { generateTracing } from '../lib/TracingGenerator';
import { generateErrorTrackingIntegration, isErrorTrackingProvider } from '../lib/ErrorTrackingGenerator';
import { generateFeatureFlagIntegration, isFeatureFlagProvider } from '../lib/FeatureFlagGenerator';
import { generateAiIntegration, resolveAiProvider } from '../lib/AiGenerator';
import { appAiGatewayEnabled } from '../lib/appAiGateway';
import { generateGeocodingIntegration, isGeocodingProvider } from '../lib/GeocodingGenerator';
import { generateTranslationIntegration, isTranslationProvider } from '../lib/TranslationGenerator';
import { generateModerationIntegration, isModerationProvider } from '../lib/ModerationGenerator';
import { generateCaptchaIntegration } from '../lib/CaptchaGenerator';
import { generateCacheIntegration, isCacheProvider } from '../lib/CacheGenerator';
import { generateRetryIntegration } from '../lib/RetryGenerator';
import { generateHttpClientIntegration } from '../lib/HttpClientGenerator';
import { generateIdempotencyIntegration } from '../lib/IdempotencyGenerator';
import { generateNewsletterIntegration, isNewsletterProvider } from '../lib/NewsletterGenerator';
import { generateEmailTemplateIntegration } from '../lib/EmailTemplateGenerator';
import { generateCurrencyIntegration, isCurrencyProvider } from '../lib/CurrencyGenerator';
import { generateMoneyFormatIntegration } from '../lib/MoneyFormatGenerator';
import { generateWeatherIntegration, isWeatherProvider } from '../lib/WeatherGenerator';
import { generateDateTimeIntegration } from '../lib/DateTimeGenerator';
import { generateNotifyIntegration, isNotifyProvider } from '../lib/NotifyGenerator';
import { generateNotificationCenterIntegration } from '../lib/NotificationCenterGenerator';
import { generateEnvValidation } from '../lib/EnvValidationGenerator';
import { generateCorsIntegration } from '../lib/CorsGenerator';
import { generateCsrfIntegration } from '../lib/CsrfGenerator';
import { generateSlugIntegration } from '../lib/SlugGenerator';
import { generateValidationIntegration } from '../lib/ValidationGenerator';
import { generateSanitizeHtmlIntegration } from '../lib/SanitizeHtmlGenerator';
import { generateMarkdownIntegration } from '../lib/MarkdownGenerator';
import { generateQrIntegration } from '../lib/QrGenerator';
import { generateUpiIntegration } from '../lib/UpiGenerator';
import { generatePdfIntegration } from '../lib/PdfGenerator';
import { generateCsvIntegration } from '../lib/CsvGenerator';
import { generateAuditLogIntegration } from '../lib/AuditLogGenerator';
import { generateSoftDeleteIntegration } from '../lib/SoftDeleteGenerator';
import { generateImageIntegration } from '../lib/ImageGenerator';
import { generateImageAiIntegration } from '../lib/ImageAiGenerator';
import { generateLoggingIntegration } from '../lib/LoggingGenerator';
import { generateRequestIdIntegration } from '../lib/RequestIdGenerator';
import { generateFileUploadIntegration } from '../lib/FileUploadGenerator';
import { generateGracefulShutdownIntegration } from '../lib/GracefulShutdownGenerator';
import { generateMaintenanceIntegration } from '../lib/MaintenanceModeGenerator';
import { generateSecurityHeadersIntegration } from '../lib/SecurityHeadersGenerator';
import { generateSeoIntegration } from '../lib/SeoGenerator';
import { generateWebhookIntegration } from '../lib/WebhookGenerator';
import { generateWebhookSenderIntegration } from '../lib/WebhookSenderGenerator';
import { generateEmailIntegration, isEmailProvider } from '../lib/EmailGenerator';
import { generateStorageIntegration, isStorageProvider } from '../lib/StorageGenerator';
import { generateMcpServer, normalizeMcpTables } from '../lib/McpServerGenerator';
import { analyzeServiceSplit } from './ServiceSplitAnalysis';
import { generateArchitectureScaffold, isArchitectureStyle } from '../lib/ArchitectureScaffold';
import { generateRealtimeIntegration, isRealtimeProvider } from '../lib/RealtimeGenerator';
import { generateSearchIntegration, isSearchProvider } from '../lib/SearchGenerator';
import { generateMobileExport } from '../lib/MobileExportGenerator';
import { generateDesktopExport } from '../lib/DesktopExportGenerator';
import { generateExtensionExport } from '../lib/ExtensionExportGenerator';
import { replaceSymbol } from '../AppMakerLab/generator/ASTPatching';
import { analyzeConventions, type IdentifierKind } from '../lib/ConventionEngine';
import { generateReleaseNote } from '../lib/ReleaseNotesGenerator';
import { analyzeRunnability, runnabilitySummary } from './RunnabilityAnalysis';
import { analyzeSeo, seoSummary } from './SeoAnalysis';
import { publishableVerdict, entryPagesOf } from './publishablePayload';
import { detectServerNeed } from './staticPublishGuard';
import { PUBLISH_NOT_REQUESTED } from './publishConsent';
import { summarizeBundle, bundleSummaryLine } from './BundleSize';
import { livenessLine } from './PostDeployLiveness';
import { analyzeProjectHygiene, projectHygieneSummary } from './ProjectHygieneAnalysis';
import { hasErrorBoundarySignal, analyzeErrorBoundary, errorBoundarySummary, looksLikeBrokenErrorBoundary, isNextErrorBoundaryFile } from './ErrorBoundaryAnalysis';
import type { CommandTiming, ActuatorCommandTiming } from './commandTiming';
import { scanSecurityConfig, securityConfigSummary, type SecConfigIssue, scanProjectSecurityConfig } from './SecurityConfigAnalysis';
import { analyzeSecretLeak, secretLeakSummary, gitignoreWithEnvCoverage } from './SecretLeakAnalysis';
import { scanHardcodedUrls, hardcodedUrlSummary, type HardcodedUrlIssue } from './HardcodedUrlAnalysis';
import { scanPortBinding, portBindingSummary, type PortBindingIssue } from './PortBindingAnalysis';
import { scanViteEnvExposure, hasCustomEnvPrefix, viteEnvSummary, type ViteEnvIssue } from './ViteEnvAnalysis';
import { scanEnvTemplateSecrets, envTemplateSecretSummary, type EnvTemplateSecretIssue } from './EnvSecretValueAnalysis';
import { scanAsyncPatterns, asyncPatternSummary, type AsyncPatternIssue } from './AsyncPatternAnalysis';
import type { SecondOpinion } from './SecondOpinion';
import type { Consensus } from './Consensus';
import type { WebSearchFn } from './WebSearch';
import type { DeployFn } from './Deployment';
import { reviewEdit, formatReviewResult } from './PostEditReviewer';
import { renameSymbol, addComponentProp } from './CodemodeExecutor';
import type { CodemodeFile } from './CodemodeExecutor';
import { containsSymbol, CODEMOD_SKIP } from './codemodScope';
import { codemodTruncationNote } from './codemodTruncation';
import { getEmbeddingStore } from './EmbeddingSearch';
import { redactSecrets, redactDeep } from './SourceSecretRedactor';
import { isSecretFilePath, maskSecretFile, SECRET_MASK, secretPlaceholderWriteMessage } from './secretFileView';
// Where the sandbox browser may go: its own preview, or the real public web — never an internal
// infrastructure address. Handing a model a browser with an unrestricted address bar is an SSRF
// primitive; see lib/browseTarget.ts.
import { classifyBrowseTarget } from '../lib/browseTarget';
import { formatUiFindings, type ScannedElement } from './UiElementFinder';
import { envFlag, envKillSwitch } from '../lib/envFlag';
import { webFetchUrl, formatWebFetchResult } from './webFetch';
import { matchingIgnoreRule, protectedWriteMessage, type IgnoreRule } from './ignoreRules';
import { isNotFoundError } from './fsErrors';
import { SANDBOX_WORKSPACE_ROOT, toWorkspaceRelPath } from '../lib/workspacePath';
import { withoutPreviewBridge, bridgeShellNote, bridgeLineRanges, withoutBridgeGrepMatches } from './previewBridge';
import { LIST_PRUNE_DIRS, isListPrunedPath, isPlatformScratchPath } from '../lib/generatedDirs';
import { turnAskedTheUser } from './nudgeToBuild';
import { withAppEnvFile } from './appEnvFileForCommand';
import { locatedErrorText } from './runtimeErrorSite';
import { consoleCleanVerdict } from './renderCheckConsole';
import { FileViews, explainEditMiss } from './editProvenance';
import { asksForBattleRoyale } from './gameIntent';

/**
 * Spawns a specialist sub-agent for the `task` tool and returns its result.
 * Injected (not imported) so ToolDispatcher stays decoupled from AgentRunner —
 * the composition root wires the real implementation (see SubAgent.ts).
 */
export type SubAgentSpawn = (role: AgentRole, instruction: string) => Promise<{ ok: boolean; summary: string; written?: string[] }>;

/** How many written paths a task result names before it only counts the rest. */
const TASK_RESULT_MAX_PATHS = 12;

/**
 * The task tool's result: the sub-agent's own words, followed by what the PLATFORM saw it write.
 *
 * The summary is a claim; the write list is a fact. When the two disagree the parent must be able to
 * see it in the same result, without spending a browser and a `find` to find out (autopsy ea07382a).
 * `written` absent means the spawn could not say (an older or test spawn), and nothing is appended —
 * an unknown is never printed as "wrote nothing". PURE.
 */
export function taskResultWithWrites(
  role: string,
  result: { ok: boolean; summary: string; written?: string[] },
): string {
  const head = result.ok ? `[${role}] ${result.summary}` : `[${role}] FAILED: ${result.summary}`;
  if (!Array.isArray(result.written)) return head;
  const w = result.written;
  if (w.length === 0) {
    // 🔴 A SPECIALIST THAT ASKED A QUESTION ASKED IT OF NOBODY (autopsy 6db0ff31, 2026-09-30). The
    // Frontend specialist ended *"What would you like me to build?"* — a question only the user can
    // answer, and the user never sees a specialist's final message. Read as a result, it left the
    // architect holding a delegation that did nothing and no instruction about what to do next; the
    // user watched 35 s of silence and pressed Stop. Say what it was, and what to do instead.
    if (turnAskedTheUser(result.summary)) {
      return `${head}\n\n[Platform check — this agent wrote NO files and stopped to ask a question. It cannot reach the user; `
        + 'your reply to it is never delivered. Answer the question yourself from the user\'s request and either do the work '
        + 'directly or delegate again with an instruction that says exactly what to build.]';
    }
    return `${head}\n\n[Platform check — this agent wrote NO files. Anything the text above says it created, changed or wired up does not exist on disk; check before relying on it.]`;
  }
  const named = w.slice(0, TASK_RESULT_MAX_PATHS).join(', ');
  const more = w.length > TASK_RESULT_MAX_PATHS ? ` and ${w.length - TASK_RESULT_MAX_PATHS} more` : '';
  return `${head}\n\n[Platform check — files this agent actually wrote (${w.length}): ${named}${more}.]`;
}

/** The browser interactions browser_action supports (mirrors the actuator's union). */
export const BROWSER_ACTIONS = ['click', 'type', 'navigate', 'scroll', 'press', 'wait', 'hover', 'double_click', 'select_option'] as const;
export type BrowserActionName = (typeof BROWSER_ACTIONS)[number];

/**
 * ActuatorPort — the narrow slice of the sandbox actuator the dispatcher needs.
 * The real `IEngineerActuator` (E2B/Docker/Local) structurally satisfies this,
 * and tests can implement just these four methods. Interface segregation keeps
 * the dispatcher decoupled from the full actuator surface.
 */
export interface ActuatorPort {
  /** Sync changed manifests before executing JavaScript tests; warm dependency trees are reused. */
  ensureDependencies?(workspaceId: string): Promise<{ ok: boolean; ran: boolean; log: string }>;
  readFile(workspaceId: string, filePath: string): Promise<string>;
  /**
   * BR1997: an ADVISORY read, bounded by `timeoutMs`, whose timeout never drops the cached sandbox
   * (E2BActuator). Optional; without it the caller races a plain `readFile`.
   */
  readFileAdvisory?(workspaceId: string, filePath: string, timeoutMs?: number): Promise<string>;
  writeFile(workspaceId: string, filePath: string, content: string): Promise<void>;
  /** Binary write (base64), e.g. a library model added to an existing game. Optional; absent means none. */
  writeBinaryFile?(workspaceId: string, filePath: string, base64: string): Promise<void>;
  /** Atomic exclusive creation, never replace an existing path. Required by new procedural recipes. */
  createFileExclusive?(workspaceId: string, filePath: string, content: string): Promise<void>;
  /** Optional genuine expected-content atomic replacement; never emulate with read then write. */
  compareAndSwapFile?(workspaceId: string, filePath: string, expected: string, content: string): Promise<void>;
  listFiles(workspaceId: string): Promise<string[]>;
  runCommand(
    workspaceId: string,
    command: string,
  ): Promise<{ exitCode: number; stdout: string; stderr: string; timing?: ActuatorCommandTiming }>;
  /**
   * Provision backend services (a local PostgreSQL, auth/storage scaffolds) inside the sandbox and
   * return the resulting env (e.g. DATABASE_URL). Real sandboxes only (E2BActuator installs + starts
   * Postgres); LocalActuator throws. Optional — a sandbox without it degrades honestly. Used lazily by
   * the bash path to give a `provider="postgresql"` build a real DB before `prisma migrate`/seed.
   */
  provisionBackend?(workspaceId: string, features: ('db' | 'auth' | 'storage')[]): Promise<BackendProvisionResult>;
  /** Public HTTPS URL for a port in the sandbox (real sandboxes only). Optional. */
  getPortUrl?(workspaceId: string, port: number): Promise<string>;
  /** Capture a PNG screenshot of a URL from inside the sandbox (real sandboxes only). */
  screenshot?(
    workspaceId: string,
    url: string,
    viewport?: { width: number; height: number },
  ): Promise<{ base64: string; mimeType: 'image/png' }>;
  /** Drive a real headless browser (click/type/navigate/…) and return a screenshot + result. */
  browserAction?(
    workspaceId: string,
    action: 'click' | 'type' | 'navigate' | 'scroll' | 'press' | 'wait' | 'hover' | 'double_click' | 'select_option',
    args: { selector?: string; text?: string; url?: string; direction?: 'up' | 'down' },
  ): Promise<{ screenshot: string; result: string; cursorX?: number; cursorY?: number }>;
  /**
   * Scan the rendered page for visible elements + where they come from (see find_ui_element).
   * `scanned:false` means the browser could not look — never treat it as "the element is absent".
   */
  scanUiElements?(workspaceId: string, url: string): Promise<{ elements: unknown[]; scanned: boolean }>;
  /**
   * Runtime browser errors (console.error / uncaught / failed requests) since `sinceMs`.
   * `captured` reports whether a real browser session was actually read: `true` = the console was
   * captured (an empty `errors` then genuinely means "ran clean"); `false` = no live session, so an empty
   * `errors` means "could NOT check", NOT "clean"; omitted = unknown (treated as captured for back-compat).
   * This lets the auto-fix loop tell an honest "runtime clean" from an honest "runtime unchecked".
   */
  getConsoleErrors?(
    workspaceId: string,
    sinceMs: number,
  ): Promise<{ errors: { t: number; kind: string; text: string; stack?: string }[]; captured?: boolean; lastSessionAt?: number }>;
  /** The built static site (dist/) as path→bytes, for a real persistent deploy. */
  downloadDistFiles?(workspaceId: string): Promise<Map<string, Buffer>>;
  /** Hold the idle sweep off a workspace while its build runs — see markBuildActive. */
  setBuildActive?(workspaceId: string, active: boolean): void;
}

/** One source file read into the shared evaluate snapshot (path + content). */
interface EvalSourceFile {
  path: string;
  content: string;
}

/** The result of executing one tool — appended to the transcript as a tool_result. */
export interface ToolResult {
  tool_use_id: string;
  content: string;
  is_error: boolean;
  /** Optional screenshot to feed back to the model as a vision block (browser tools). */
  image?: { base64: string; mimeType: string };
}

const MAX_SUMMARY = 200;

/**
 * ToolDispatcher — maps a Claude `tool_use` block to a real action on the
 * sandbox actuator, records the effect on WorkspaceState, broadcasts tool_call/
 * tool_result/diff events to the surfaces, and returns a tool_result for the
 * transcript. Every failure is returned as an honest is_error result (never a
 * fake success), so the model can see and recover from it.
 */
/**
 * The read ledger's entry.
 *
 * ⚠️ ONE TYPE, NAMED, BECAUSE TWO SESSIONS DISAGREED ABOUT IT (merged 2026-09-20). `main`'s
 * `sharedReadLedger` / `shareReadLedger` (autopsy f97eb0ec — a SUB-AGENT's reads never reached the
 * report) were written against `{ count; content }`, which was the ledger when they were written;
 * this branch had already widened it with the two fields a read-loop STOP is decided by. Narrowing
 * the signatures to match would have compiled on the parent and silently dropped `writeSeq` and
 * `stalls` the moment a CHILD shared the map — re-opening the sub-agent blindness that half exists
 * to close. Widening a structural type in one place and not its readers is how that returns, so the
 * type is declared once and referenced.
 */
export type ReadLedgerEntry = {
  count: number;
  content: string;
  /** `_writeSeq` as it stood when this path was last read — the no-progress comparison. */
  writeSeq: number;
  /** Consecutive reads of this path that were unchanged AND followed no write at all. */
  stalls: number;
  /**
   * Re-reads that returned exactly what an earlier read of the same path (and the same line range)
   * already returned. The honest numerator of `REPEATED_READS` — a re-read after an edit, or a read
   * of a part of the file not yet seen, is ordinary work and is never counted here.
   */
  unchangedRereads?: number;
  /** The first copy came in the agent's task (taskHandoff.ts), not from a read_file (autopsy e49afa97). */
  handed?: boolean;
};
export type ReadLedger = Map<string, ReadLedgerEntry>;
/** Stylesheet rewrites whose dropped design-kit rules were kept, and the classes kept (kitRestore.ts). */
export type KitKeptTally = { writes: number; classes: string[] };

/** The file a ledger key belongs to — a ranged read is keyed `path#Lfrom-to` (see read_file). PURE. */
export function readLedgerPath(key: string): string {
  const at = key.lastIndexOf('#L');
  return at > 0 && /^#L\d+-\d+$/.test(key.slice(at)) ? key.slice(0, at) : key;
}

/** A file this small is returned whole even when a range is asked (autopsy c70bcbb4). */
export const SMALL_FILE_WHOLE_LINES = 300;
export const SMALL_FILE_WHOLE_BYTES = 16_000;

/** Per-build counts for the paid tools. One object, shared by parent and child dispatchers. */
export interface BuildToolBudget {
  consensus: number;
  secondOpinion: number;
}

export function emptyBuildToolBudget(): BuildToolBudget {
  return { consensus: 0, secondOpinion: 0 };
}

/** `AGENTV3_WEB_SEARCH_MAX_LIMIT`, default 10. Invalid or blank env falls back to 10. */
export function webSearchMaxLimit(env: NodeJS.ProcessEnv = process.env): number {
  const raw = env.AGENTV3_WEB_SEARCH_MAX_LIMIT;
  if (raw == null || String(raw).trim() === '') return 10;
  const n = Number(raw);
  if (!Number.isFinite(n) || n < 1) return 10;
  return Math.floor(n);
}

function paidToolCap(name: string, fallback: number, env: NodeJS.ProcessEnv = process.env): number {
  const raw = env[name];
  if (raw == null || String(raw).trim() === '') return fallback;
  const n = Number(raw);
  if (!Number.isFinite(n) || n < 0) return fallback;
  return Math.floor(n);
}

/** What a lock-aware install did (Q-862): a busy lock is retried, a failure is not. */
type InstallOutcome = 'installed' | 'busy' | 'failed' | 'skipped';
/** How many writes may retry an import install that stood down under the background install's lock. */
export const MAX_DEFERRED_IMPORT_INSTALLS = 6;

/**
 * True when an update_preview would republish exactly what is already live: same port, and no change made since
 * that publish. PURE. AGENTV3_SKIP_UNCHANGED_PREVIEW=off ⇒ never redundant (the old behaviour).
 */
export function previewRefreshIsRedundant(
  last: { port: number; changes: number } | null,
  port: number,
  changesNow: number,
  env: NodeJS.ProcessEnv = process.env,
): boolean {
  if (String(env.AGENTV3_SKIP_UNCHANGED_PREVIEW ?? '').trim().toLowerCase() === 'off') return false;
  return !!last && last.port === port && last.changes === changesNow;
}

/** The batch-write refusal: what was NOT written first, then the full summary. PURE. */
export function batchRefusalText(written: readonly string[], notWritten: ReadonlyArray<{ path: string; failed: string }>, summary: string): string {
  const head = `Not written (${notWritten.length} file(s) — rewrite these): ${notWritten.map((r) => `${r.path} — ${r.failed}`).join('; ')}`;
  const ok = written.length ? `\nWritten (do not rewrite these): ${written.join(', ')}` : '';
  return `${head}${ok}\n\n${summary}`;
}

/** The end-of-build race-course check reads at most this many source files (a game is a few dozen). */
const RACE_SCAN_MAX_FILES = 400;

/** The tools through which the BUILDER writes a whole file (growth guard, lock 1). */
const BUILDER_WRITE_SOURCES: ReadonlySet<string> = new Set(['write_file', 'write_files_batch', 'replace_symbol', 'codemod_move_file']);

export class ToolDispatcher {
  /**
   * May this dispatcher publish? DENIED unless the composition root grants it — see the `deploy` case.
   * Not a constructor parameter on purpose: the constructor is already 14 positional arguments deep,
   * and a 15th optional boolean is exactly the kind of thing a later call site gets wrong by silence.
   */
  private _publishConsent = false;
  /** The file versions the model has read, and its refused proposals — to explain a missed edit (editProvenance.ts, Q-2697). */
  private readonly fileViews = new FileViews();

  /**
   * Paid-tool counts for THIS build. Defaults to a fresh object; a child dispatcher is given the
   * parent's object (same reference) so the cap is per build, not per dispatcher.
   */
  toolBudget: BuildToolBudget;

  /** Grant permission to publish for this dispatcher's lifetime (one turn). */
  setPublishConsent(granted: boolean): void { this._publishConsent = granted === true; }

  /**
   * The sandbox, as every tool in this class sees it: each write through it is noted, and one the
   * call site did not record itself is recorded when the tool call ends (`flushUnrecordedWrites`).
   * See recordedWrites.ts — `replace_symbol` and ~170 other writes used to skip the saved project.
   */
  private readonly actuator: ActuatorPort;
  /** The sandbox unwrapped — only for the platform's own starter files (see `ensureViteScaffold`). */
  private readonly _rawActuator: ActuatorPort;
  /** Writes made through `actuator` that no call site has recorded yet (path → content). */
  private readonly _unrecorded = new Map<string, string>();
  /** Platform writes (vault `.env` merge) that must not be refused by the ignore-file door. */
  private internalWriteDepth = 0;

  constructor(
    actuatorRaw: ActuatorPort,
    private readonly workspaceId: string,
    private readonly state?: WorkspaceState,
    private readonly events?: AgentEventStream,
    private readonly spawnSubAgent?: SubAgentSpawn,
    private readonly checkpointer?: Checkpointer,
    private readonly secondOpinion?: SecondOpinion,
    private readonly consensus?: Consensus,
    private readonly webSearch?: WebSearchFn,
    private readonly deploy?: DeployFn,
    /**
     * Called with the path + FINAL content on every successful write_file/edit_file, so the
     * composition root can durably persist exactly what the agent wrote (not relying on a later,
     * sometimes-empty, sandbox listFiles). This is what makes a build's files survive a sandbox
     * loss / the next message getting a fresh sandbox.
     */
    private readonly onFileWriteRaw?: (path: string, content: string) => void,
    /** Framework id from FrameworkRegistry (e.g. 'nextjs', 'vue'). Defaults to 'vite-react'. */
    private readonly framework?: string,
    /**
     * AI Diagnosis Bundle #3 — called with the RAW result of every sandbox `bash` command
     * (full stdout/stderr/exit code + duration). The composition root forwards it to
     * BuildDiagnostics.recordCommand so a failing npm install / tsc / vite build is captured in
     * full — the single highest-value "why won't the app run" signal. Best-effort; never blocks.
     */
    private readonly onCommand?: (result: { command: string; typecheckProof?: TypecheckCommandProof; exitCode: number | null; stdout: string; stderr: string; durationMs: number; timing?: CommandTiming }) => void,
    /** Per-build paid-tool budget. Omit it and this dispatcher keeps a fresh zeroed object. */
    toolBudget?: BuildToolBudget,
  ) {
    this.toolBudget = toolBudget ?? emptyBuildToolBudget();
    this._rawActuator = actuatorRaw;
    this.actuator = recordingActuator(actuatorRaw, workspaceId, (path, content) => { this._unrecorded.set(path, content); this.kitCurrentPaths.delete(path); }, (p) => {
      if (!this.internalWriteDepth && process.env.AGENTV3_GUARDED_WRITE_DOOR !== 'off') this.assertWritable(p);
    });
  }

  /** Replace this dispatcher's budget with the parent's object (not a copy). */
  shareToolBudget(budget: BuildToolBudget | null | undefined): void {
    if (budget) this.toolBudget = budget;
  }

  /**
   * Allow one paid call or refuse. The counter moves when the call is allowed, before it runs,
   * so the Nth call is the last and a retry inside the tool does not count twice.
   */
  private chargePaidTool(tool: 'consensus' | 'second_opinion', envName: string, fallback: number): void {
    if (!this.toolBudget) this.toolBudget = emptyBuildToolBudget();
    const cap = paidToolCap(envName, fallback);
    const key = tool === 'consensus' ? 'consensus' : 'secondOpinion';
    const used = this.toolBudget[key] || 0;
    if (used >= cap) {
      refuse(`This build has used its ${cap} ${tool} calls — continue without it.`);
    }
    this.toolBudget[key] = used + 1;
  }

  /**
   * Record every write a call site did not record itself. Runs when a tool call starts and when it
   * ends, and the route calls it before the durable save — so a write made outside a tool call is
   * recorded too.
   */
  flushUnrecordedWrites(): void {
    const pending = [...this._unrecorded];
    this._unrecorded.clear();
    for (const [path, content] of pending) {
      try { this.onFileWrite(path, content); } catch { /* the durable record is best-effort */ }
    }
  }

  /**
   * Record the files a shell command wrote, read back from the sandbox (see the bash tool). A target
   * that is gone (`rm`) or unreadable is skipped; generated and dependency folders are never recorded.
   * `skip` is a path another read-back already recorded. Best-effort: the sandbox scan at the final
   * save remains the net for a write the command's text did not show.
   */
  /**
   * The note an npm install's result carries (autopsy 981ce4cc): a range that does not exist gets the newest
   * version that EXISTS and that this project's peers support; a peer conflict (ERESOLVE) names the newest
   * version that fits; and an install forced past the peer check that left an unsupported package says so.
   * Two read-only commands at most. Null when there is nothing to say.
   */
  private async npmInstallHint(command: string, exitCode: number | null, output: string): Promise<string | null> {
    const run = async (cmd: string): Promise<string> =>
      (await withTimeout(this.actuator.runCommand(this.workspaceId, cmd), 15_000, 'npm-version-hint')).stdout ?? '';
    if (exitCode !== 0) {
      const missing = missingRanges(output);
      const conflicts = peerConflicts(output);
      if (missing.length === 0 && conflicts.length === 0) return null;
      const dataCmd = peerDataCommand([...missing.map((m) => m.name), ...conflicts.map((c) => c.pkg)]);
      const data = dataCmd ? await run(dataCmd) : '';
      const notes: string[] = [];
      const lines = missing
        .map((m) => { const rec = etargetRecommendation(m.name, data); return rec ? etargetHintLine(m.name, m.range, rec) : null; })
        .filter((l): l is string => !!l);
      if (lines.length > 0) notes.push(`[version hint] ${lines.join(' · ')}. Re-run the install with these ranges.`);
      else if (missing.length > 0) {
        // npm could not list peers: fall back to the plain latest version (npmVersionHint.ts).
        const viewCmd = latestVersionsCommand(missing);
        const plain = viewCmd ? versionHint(missing, await run(viewCmd)) : null;
        if (plain) notes.push(plain);
      }
      const peerNote = conflicts.length > 0 ? peerConflictHint(conflicts, data, false) : null;
      if (peerNote) notes.push(peerNote);
      return notes.length > 0 ? notes.join('\n\n') : null;
    }
    // A successful install of a package npm calls deprecated (autopsy Sur Taal: music-metadata-browser).
    const depCmd = deprecationCommand(installedPackageNames(command));
    const deprecated = depCmd ? deprecationHint(await run(depCmd).catch(() => '')) : null;
    if (!forcesPeers(command)) return deprecated;
    const conflicts = peerConflicts(await run('npm ls --depth=0 2>&1 | head -60'));
    if (conflicts.length === 0) return deprecated;
    const dataCmd = peerDataCommand(conflicts.map((c) => c.pkg));
    const forced = peerConflictHint(conflicts, dataCmd ? await run(dataCmd) : '', true);
    return [forced, deprecated].filter(Boolean).join('\n\n') || null;
  }

  /**
   * ETARGET on a bare install: ask the registry for the real versions, rewrite package.json, run the install once
   * more. Returns null when there was nothing to repair. Throws never (the caller also guards).
   */
  private async repairManifestRanges(
    command: string,
    output: string,
    rerun: () => Promise<{ exitCode: number; stdout?: string; stderr?: string }>,
  ): Promise<{ result: { exitCode: number; stdout: string; stderr: string }; note: string } | null> {
    const missing = missingRanges(output, 8);
    if (missing.length === 0) return null;
    const dir = /^\s*cd\s+([^\s&;|]+)\s*&&/.exec(command)?.[1]?.replace(/\/+$/, '');
    const manifestPath = dir ? `${dir}/package.json` : 'package.json';
    const lookup = latestVersionsCommand(missing);
    const printed = lookup ? (await this.actuator.runCommand(this.workspaceId, lookup)).stdout ?? '' : '';
    const latest = new Map<string, string>();
    for (const m of String(printed).matchAll(/^NBAI_LATEST ((?:@[\w.-]+\/)?[\w.-]+)=(\d+\.\d+\.\d+[\w.-]*)\s*$/gm)) latest.set(m[1], m[2]);
    // A package whose name is unsafe to put on a shell line was never looked up: it must not be treated as "unknown to npm".
    const unlooked = missing.filter((m) => !isSafePackageName(m.name)).map((m) => m.name);
    const repair = repairUnavailableRanges(
      await this.actuator.readFile(this.workspaceId, manifestPath),
      missing.filter((m) => !unlooked.includes(m.name)),
      latest,
    );
    if (repair.text === null) return null;
    await this.actuator.writeFile(this.workspaceId, manifestPath, repair.text);
    this.onFileWrite(manifestPath, repair.text);
    this.state?.recordFileChange({ path: manifestPath, kind: 'modify' }, 'architect');
    const again = await rerun();
    const result = { exitCode: again.exitCode, stdout: again.stdout ?? '', stderr: again.stderr ?? '' };
    return { result, note: manifestRepairNote(repair.changes, again.exitCode === 0) };
  }

  /**
   * Read back every file the sandbox says a marked command changed that the parser did not already name
   * (shellWriteReconcile.ts). Never throws; a listing that fails records nothing, exactly as before.
   */
  private async reconcileShellWrites(command: string): Promise<void> {
    try {
      const listed = await this.actuator.runCommand(this.workspaceId, changedFilesCommand());
      if (listed.exitCode !== 0) return;
      let named: string[] = [];
      try { named = shellReadBackTargets(command, null); } catch { named = []; }
      for (const path of parseChangedFiles(listed.stdout, named)) {
        this.kitCurrentPaths.delete(path);
        try {
          const content = await this.actuator.readFile(this.workspaceId, path);
          // A tool's output redirected into a file is scratch, not the app (scratchCapture.ts, Q-2713).
          if (typeof content === 'string' && !isScratchCapture(path, content)) this.onFileWrite(path, content);
        } catch { /* removed or unreadable — nothing to record */ }
      }
    } catch { /* reconciliation is best-effort — the parser's own read-back already ran */ }
  }

  /**
   * THE THIRD WRITE DOOR (closes Q-2663). `write_file` and `edit_file` refuse a page edit that drops media or breaks the page
   * (`refuseBrokenPageEdit`); a shell command — `sed -i … index.html`, `cat > index.html` — wrote past both. So a command's HTML
   * targets (as the shell's own syntax names them) are read BEFORE it runs, compared AFTER with the same verdict, and a regression is
   * put back, with a note the model reads. Limit, stated: only files the command names — a script that opens the page by a path built
   * at run time is not seen (Q-2663 stays open for that remainder).
   */
  private async snapshotPagesNamedBy(command: string): Promise<Map<string, string>> {
    const out = new Map<string, string>();
    try {
      for (const path of shellWriteTargets(command)) {
        if (out.size >= 4 || !isHtmlPage(path)) continue;
        try { out.set(path, await this.actuator.readFile(this.workspaceId, path)); } catch { /* a page that does not exist yet has nothing to protect */ }
      }
    } catch { /* a guard that cannot read the command never blocks it */ }
    return out;
  }

  private async restoreBrokenPages(before: Map<string, string>): Promise<string> {
    let note = '';
    for (const [path, was] of before) {
      try {
        const now = await this.actuator.readFile(this.workspaceId, path);
        if (now === was) continue;
        const verdict = await htmlEditVerdict(path, was, now, async () => new Set(await this.actuator.listFiles(this.workspaceId).catch(() => [] as string[])));
        if (verdict.ok) continue;
        await this.actuator.writeFile(this.workspaceId, path, was);
        try { getWorkspaceMemory(this.workspaceId).recordAudit(`[BLOCKED-PAGE-EDIT] shell command broke ${path}; restored: ${verdict.message.slice(0, 120)}`); } catch { /* audit best-effort */ }
        note += `\n[BLOCKED-PAGE-EDIT] ${path} was put back as it was before this command. ${verdict.message}`;
      } catch { /* unreadable now: nothing to compare */ }
    }
    return note;
  }

  private async recordShellWrites(command: string, skip: string | null): Promise<void> {
    let targets: string[];
    try { targets = shellReadBackTargets(command, skip); } catch { return; }
    for (const path of targets) {
      this.kitCurrentPaths.delete(path); // a shell write is not the kit's current content any more (Q-863)
      try {
        const content = await this.actuator.readFile(this.workspaceId, path);
        if (typeof content === 'string' && !isScratchCapture(path, content)) this.onFileWrite(path, content);
      } catch { /* removed or unreadable — nothing to record */ }
    }
  }

  /**
   * THE DURABLE STORE IS WHAT A PUBLISH SERVES, SO NOTHING OF OURS MAY REACH IT (autopsy fd021c64).
   *
   * `stripPreviewBridge`'s own doc claims the bridge is "closed at both ends" — the file the model
   * READS never contains it, and a `write_file` that carries the marker has it stripped. Both are
   * true, and both are about the `write_file` TOOL. **There is a third door.** Roughly twenty places
   * in this class persist a file by calling the durable callback DIRECTLY, and the sharpest of them
   * is `injectAppSignatureIntoIndexHtml`: it fires the moment the preview port is verified UP —
   * which is precisely when the dev-server launch has just injected the bridge into the sandbox's
   * `index.html` — reads that document, adds the badge, and persists the result. The bridge rode
   * along into the durable store, and the durable store is exactly what a later deploy serves.
   *
   * So the guard lives on the callback itself rather than at the call sites. The constructor's
   * parameter is `onFileWriteRaw` and this wrapper is what the class calls, which means a write
   * that reaches durable storage with the bridge in it is not merely unlikely — it has nowhere to
   * come from, including from code nobody has written yet.
   *
   * ⚠️ It deliberately guards ONLY the durable copy. The SANDBOX file keeps its bridge, because the
   * running Vite server serves that document and the Live preview's console mirror is the whole
   * reason it is there — stripping it from disk would fix a publishing bug by breaking a feature.
   *
   * ── AND IT IS WHERE `_writeSeq` IS COUNTED (autopsy c847b523, 2026-09-20) ────────────────────
   *
   * The read-loop breaker needs exactly one fact: has ANYTHING been written since the last read of
   * this path? Counting it on this callback — the one door the paragraphs above establish that every
   * durable write must pass through — is what makes the answer true by construction rather than by
   * remembering to increment at twenty call sites, including ones nobody has written yet. It is the
   * same reasoning that put the bridge guard here, applied to a second question.
   *
   * ⚠️ It counts WRITES, not `write_file` CALLS: a heal, a batch, a schema sync and a rename all
   * count, because every one of them changes the project the model is reasoning about — and the
   * breaker's whole claim is that nothing did.
   *
   * ⚠️ The increment must stay ADJACENT to the call below: two source-level guards
   * (`previewBridgeNotTheApp`, `previewLiveConsole`) assert that this wrapper reaches
   * `withoutPreviewBridge` within 200 characters, so the explanation lives here and the body stays
   * one line. That tightness is the security property — do not widen those guards to fit a comment.
   */
  private readonly onFileWrite = (path: string, content: string): void => {
    this._writeSeq++; // see the docblock — one door, so "did anything change?" is true by construction
    this.onFileWriteRaw?.(path, withoutPreviewBridge(path, content));
    this._unrecorded.delete(path); // recorded here — see `flushUnrecordedWrites`
    this._writtenPaths.add(path); // what THIS agent really wrote — see `writtenPaths`
    this._lastWriteAt = Date.now(); // a console read older than this says nothing about the current code (Q-2303)
    // BR1951: the first TS file can precede its config. A successful write through ANY
    // door (batch/edit/recipe/shell sync included) supersedes the cached negative read.
    if (path.replace(/^\.\//, '') === 'tsconfig.json') {
      this._tsProject = 'yes';
      this._writeTypecheckStats.projectVerdict = 'yes';
    }
  };
  private _lastWriteAt: number | undefined;

  /**
   * Every path THIS dispatcher wrote — never shared with a child or a parent.
   *
   * 🔴 WHY (autopsy ea07382a, 2026-09-25). A frontend sub-agent ended its task with *"Done. I built
   * the multi-screen Expense Tracker UI … New files created: BottomNav.tsx, DashboardScreen.tsx,
   * ExpensesListScreen.tsx, ReportsScreen.tsx, SettingsScreen.tsx"* — and had written NOTHING. The
   * parent was handed that sentence as the task's result and took a browser, a glob and a `find` to
   * discover it was false, then ran the same task again: about ninety seconds and a sub-agent's worth
   * of tokens, on a claim the platform could have checked for free. So the task result now carries
   * the fact beside the claim (`taskResultWithWrites`).
   */
  private readonly _writtenPaths = new Set<string>();

  /** The paths this agent wrote, in write order. */
  writtenPaths(): string[] {
    return [...this._writtenPaths];
  }

  /** A sub-agent this one delegated to wrote something (or could not say whether it did). */
  private _delegateWrote = false;

  /**
   * Has this agent changed the project yet — itself or through a sub-agent? The done signal asks it, so
   * an edit is never judged "complete" by the score of the app it has not touched (autopsy 1389f0d5).
   */
  /** True once the app's live preview has been published to the user (port verified). */
  hasPublishedPreview(): boolean {
    return this.previewPublished;
  }

  wroteAnything(): boolean {
    this.flushUnrecordedWrites();
    return this._writtenPaths.size > 0 || this._delegateWrote;
  }

  /** Delegations whose sub-agent wrote something (or could not say) — counted, so a RUN can ask about itself. */
  private _delegateWrites = 0;

  /**
   * How many changes this agent has made so far — its own writes plus delegations that wrote. A number,
   * not a yes/no, because a repair pass on the architect's dispatcher must ask "did THIS run change
   * anything?", and `wroteAnything()` is already true from the build that came before it (autopsy
   * 6cd698cc — see `repairClaimWithoutChange` in AgentRunner).
   */
  changeCount(): number {
    this.flushUnrecordedWrites();
    return this._writeSeq + this._delegateWrites;
  }

  // Preview loop-breaker state (build-diagnostics root cause: with no cross-call memory the model
  // re-ran update_preview + npm run dev in a loop until the step cap — ~10 min burned on an
  // unreachable preview). Counted per dispatcher (= per build for the Architect).
  private previewFails = 0;
  /** A live preview was published by this dispatcher (update_preview emitted a `preview` event). */
  private previewPublished = false;
  /** The port and change count of the last update_preview that published (previewRefreshIsRedundant). */
  private lastPublishedPreview: { port: number; changes: number } | null = null;
  /** Per-dispatcher incremental cache, so two builds never share one tsbuildinfo (TD-18). */
  private readonly tsBuildInfoId = randomUUID().slice(0, 8);

  /**
   * "made by NavBharatAI" app-signature toggle (admin 2026-07-16). Default ON (the viral-growth
   * mechanic): every built app gets a bottom-right badge linking to navbharatai.com. The user can
   * turn it OFF from Settings → General; the build request carries that choice and the composition
   * root sets it here before the build runs. See appSignature.ts + injectAppSignatureIntoIndexHtml.
   */
  private signatureEnabled = true;

  /** Set by the composition root from the build request's `appSignature` flag (default ON). */
  setSignatureEnabled(enabled: boolean): void {
    this.signatureEnabled = enabled !== false;
  }

  /**
   * STOP THE BUILD BECAUSE THE USER ASKED — set by the composition root.
   *
   * 🔴 THE GAP THIS CLOSES (build 70115adf, admin 2026-09-14). `buildAbortCause.ts` has had a
   * first-class `user-stop` for a month — but it is the Stop BUTTON. A message TYPED during a build
   * goes through `steerPoll` and becomes an ordinary user turn, so the model READ "मेरा आदेश है कि
   * अभी छोड़ दो", ANSWERED "ठीक है, मैं इस काम को अभी यहीं रोक देता हूँ" — and had no way on earth to
   * act on it. The build ran on. The button was wired and the sentence was not.
   *
   * 🔑 THE MODEL IS THE CLASSIFIER, AND THAT IS THE POINT (admin: "woh message provider tak bhej
   * kar, build roke"). A local phrase list cannot separate "chhod do" from "ruko, pehle login theek
   * karo" — they are one word apart and the second is a STEER, where stopping would destroy work
   * somebody is waiting for. The message already reaches the model; all that was missing was a way
   * for its decision to reach the build. The tool's description carries the precision rules.
   *
   * Unset ⇒ the tool reports honestly that it cannot stop, rather than claiming it did.
   */
  private stopBuild?: (reason: string) => void;
  private stopRequestSource: () => string = () => '';

  /** Wire the stop. Called once per build by the composition root. */
  setStopBuild(fn: (reason: string) => void, readUserMessage: () => string = () => ''): void {
    this.stopBuild = fn;
    this.stopRequestSource = readUserMessage;
  }

  /**
   * C2 — paths the project owner declared off-limits in `.navbharataiignore`. Empty by default, so a
   * project without the file behaves exactly as before.
   */
  private ignoreRules: IgnoreRule[] = [];

  /** Set by the composition root once per build, from the project's own ignore file. */
  /** Features the user unticked on the feature card — the completeness audit no longer asks for them. */
  private declinedFeatures: ReadonlySet<string> | undefined;
  setDeclinedFeatures(labels: ReadonlySet<string> | undefined): void {
    this.declinedFeatures = labels;
  }

  /**
   * What THIS build was asked to build, when that is not the user's message (autopsy 728a402d). A
   * mega-app roadmap builds milestone 1 of 6 from the planner's brief ("buyer storefront — browse and
   * cart") and tells the builder, in as many words, not to build the later milestones; the audit then
   * graded the storefront on the whole message and reported login, sign-up, dashboard and admin panel
   * "not found" — five warnings, twice, about work nobody asked this build to do. Null ⇒ the user's
   * own request, exactly as before.
   */
  private coverageRequest: string | null = null;
  /** How many evaluations of this build have carried the named-parts nudge (namedParts.ts). */
  private namedPartsNudges = 0;
  /** The keyboard-only-game note is said once per build (touchPlayableGame.ts). */
  private _touchGameNoted = false;
  /**
   * A hand-written vehicle's halves, per written file (handWrittenVehicleScan.ts — admin 2026-10-11, build
   * 46e2d74b): the camera in one file and the motion in another still meet. Said once per build.
   */
  private _vehicleShapeIndex = new Map<string, VehicleShapeHalves>();
  private _vehicleShapeNoted = false;
  /** An unguarded module-scope Supabase client was noted this build (unguardedEnvClient.ts, failedbr #2271). */
  private _envClientNoted = false;
  /** Hand-written flat roads / pinned vehicle y / own trains on hilly terrain (handWrittenGroundScan.ts, 2026-11-02). */
  private _groundShapeIndex = new Map<string, GroundShapeHalves>();
  private _groundShapeNoted = false;
  /** Ground without the shared contact module (groundContactRule.ts). Repeated until the call exists. */
  private _groundContactIndex = new Map<string, string>();
  /** A feature's own map-scale land in an open world — its OWN once-flag, so it never sets or silences the note above. */
  private _ownLandNoted = false;
  private _openWorldKnown = false;
  /** A race whose course the request did not describe must stream the endless track (endlessRaceCourse.ts, 2026-11-18). */
  private _endlessRaceCourse = false;
  private _raceCourseIndex = new Map<string, RaceCourseHalves>();
  /** A game's own player body that reads action buttons and never poses (actionVisibility.ts) — said once per build. */
  private _actionPoseIndex = new Map<string, ActionPoseHalves>();
  private _actionPoseNoted = false;
  private _shellIndex = new Map<string, ShellHalves>();
  private _shellNoted = false;
  /** src/game/GameCanvas.tsx is in the project (null = not yet looked). */
  private _shellPresent: boolean | null = null;
  private _raceCourseNoted = false;
  /** Recipe-known packages a hand-written import already had its one install attempt for (see below). */
  private _importInstallTried = new Set<string>();
  /** Q-862: imports whose install stood down because the background install held the lock — retried, and how often. */
  private _importInstallDeferred = new Map<string, number>();
  /** Once per build: an upload read into text, with nowhere proper to keep it (Q-542 — `browserFileStore.ts`). */
  private _uploadStorageNoted = false;
  /** The entry-first hand-back is said once per build (earlyPreview.ts, autopsy 39e982bd). */
  private _entryFirstNoted = false;
  /**
   * The text that decides a game's WORLD (the Athree map, the 2D world, a requested map): the turn's brief plus the game's
   * identity from the user's OWN request. 🔴 failedbr #2478: on a roadmap build the brief is milestone 1 ("a 3D scene … with a
   * ground plane"), and the map recipe decided from that alone — so "make a bgmi for me" could never get its map, even when
   * the platform asked for it. Built by the same `gameTurnRequest` every other milestone reader uses.
   */
  private worldRequest(): string {
    const brief = this.coverageRequest ?? this.userRequest ?? '';
    if (!this.coverageRequest || !this.userRequest || this.coverageRequest === this.userRequest) return brief;
    return gameTurnRequest(this.userRequest, this.coverageRequest);
  }

  setCoverageRequest(text: string | null): void {
    this.coverageRequest = typeof text === 'string' && text.trim() ? text : null;
  }

  /** This build is a race whose course the request did not describe: check its code streams the endless track. */
  requireEndlessRaceCourse(): void { this._endlessRaceCourse = true; }
  /** The objects the library and kit lack, which the builder was told to make with the Forge (forgeForMissing.ts). */
  private _forgeSubjects: MissingObject[] = [];
  requireForgeSubjects(missing: readonly MissingObject[]): void { this._forgeSubjects = [...missing]; }

  /**
   * Files the USER put in the workspace, and the request this build answers — so a shell delete of one
   * of them is refused unless the request asks for it (autopsy 4d538ca3, see userFileGuard.ts). Empty
   * by default, which protects nothing — exactly the behaviour before this existed.
   */
  private userOwned: string[] = [];
  private userOwnedSnapshotKnown = false;
  private royaleNewProject = false;
  /** Only the composition root may grant this after verified lifecycle/source inventory. */
  setRoyaleNewProjectAllowed(allowed: boolean): void { this.royaleNewProject = allowed === true; }
  /** The build's verified owner, for the model library's rollout switch (AGENTV3_EXTERNAL_GAME_ASSETS=admin). */
  private libraryOwnerUid: string | null = null;
  setLibraryOwner(uid: string | null | undefined): void { this.libraryOwnerUid = typeof uid === 'string' && uid ? uid : null; }
  private userRequest: string | null = null;
  setUserOwnedFiles(paths: readonly string[], request: string | null): void {
    this.userOwnedSnapshotKnown = true;
    this.userOwned = (paths ?? []).filter((p): p is string => typeof p === 'string' && p.length > 0);
    this.userRequest = typeof request === 'string' ? request : null;
  }

  /**
   * 🧱 THE GROWTH GUARD, lock 1 (growthGuard.ts): the project as it was when this turn began, and the user's own words.
   * A write to a feature, a place, the mount or a kit file that the request does not name is refused at the write.
   */
  private readonly platformWrites = new Map<string, string>();
  /** The last content the platform itself wrote to each path this turn (growth guard, lock 2). */
  platformWritesThisTurn(): ReadonlyMap<string, string> { return this.platformWrites; }
  private readonly growthRefused = new Set<string>();
  /** The protected files the builder tried to change this turn and was refused (the user is told which, and how to allow it). */
  growthRefusedThisTurn(): string[] { return [...this.growthRefused]; }
  private growthBaseline: Readonly<Record<string, string>> | null = null;
  private growthRequest = '';
  private growthKnown: PartsKnown = new Map();
  setGrowthBaseline(filesAtTurnStart: Readonly<Record<string, string>> | null, request: string | null): void {
    this.growthBaseline = filesAtTurnStart && growsByLists(filesAtTurnStart) ? filesAtTurnStart : null;
    this.growthKnown = partsKnown(this.growthBaseline);
    this.growthRequest = typeof request === 'string' ? request : '';
  }
  /** Refuse a builder's write that changes what this turn was not asked to change. `after === null` = delete. */
  private assertGrows(path: string, after: string | null): void {
    if (!this.growthBaseline || !growthGuardEnabled() || this.internalWriteDepth > 0) return;
    let rel = path;
    try { rel = toWorkspaceRelPath(path, SANDBOX_WORKSPACE_ROOT); } catch { rel = path; }
    const verdict = growthVerdict({ path: rel, before: this.growthBaseline[rel], after, request: this.growthRequest, known: this.growthKnown, filesAtTurnStart: this.growthBaseline });
    if (verdict.allow) return;
    this.growthRefused.add(rel);
    try { getWorkspaceMemory(this.workspaceId).recordAudit(`[GROWTH-GUARD] refused ${after === null ? 'delete' : 'write'} of ${rel}: ${verdict.reason}`); } catch { /* audit best-effort */ }
    refuse(growthRefusal(rel, verdict.reason || 'the request did not ask for this change'));
  }

  setIgnoreRules(rules: IgnoreRule[]): void {
    this.ignoreRules = Array.isArray(rules) ? rules : [];
  }

  /**
   * Which files THIS BUILD has written — read as a THUNK, never a value (autopsy e4ebcb5f; the full
   * story is in `buildAuthorship.ts`). The readiness gate runs after the last turn, so the set must be
   * sampled then, not at construction when it is necessarily empty. Same reason `ignoreRules` is a
   * thunk on the sub-agent spawn: capturing the value would silently answer "nothing was written".
   *
   * 🔒 IT MUST BE THE ROUTE'S OWN `writtenFiles`, NOT A SET THIS CLASS KEEPS. A dispatcher-local
   * tally would see only its own instance's writes — and every sub-agent runs on its OWN child
   * dispatcher, which is precisely the hole that made sub-agent writes invisible to the parent turn
   * (fixed 2026-09-17, PR #2988). One shared source of truth, fed by the architect, the fast lane
   * (which writes through `dispatcher.dispatch('write_file')`) and every sub-agent alike.
   *
   * Unset ⇒ the gate behaves exactly as it did before authorship existed.
   */
  private authoredFiles?: () => Iterable<string>;
  private platformSeedFiles?: () => Iterable<string>;
  setPlatformSeedFiles(getter: () => Iterable<string>): void { this.platformSeedFiles = getter; }

  setAuthoredFiles(getter: () => Iterable<string>): void {
    if (typeof getter === 'function') this.authoredFiles = getter;
  }

  /**
   * Told when files this build deleted have been dropped from the project map, so the composition
   * root can stop claiming it wrote them (autopsy 8b3dca5c). A setter, not a constructor parameter:
   * this class already carries twelve positional ones, and `setAuthoredFiles` above set the pattern.
   *
   * Unset ⇒ the graph is still corrected, only the route's write set is not — so a caller that has
   * not wired it loses nothing it had before.
   */
  private fileDeletionSink?: (paths: string[]) => void;

  setFileDeletionSink(sink: (paths: string[]) => void): void {
    if (typeof sink === 'function') this.fileDeletionSink = sink;
  }

  /**
   * Every path the build has recorded for the saved project (queue Q-246). A shell command that removes
   * one of them — any file kind, a folder, a glob, the source of a `mv` — is checked against the sandbox
   * and forgotten, so the final save cannot put it back. Unset ⇒ only the delete guard's single source
   * files are reconciled, as before.
   */
  private recordedPaths?: () => Iterable<string>;

  setRecordedPaths(getter: () => Iterable<string>): void {
    if (typeof getter === 'function') this.recordedPaths = getter;
  }

  /** The parent's deletion wiring, for a sub-agent's dispatcher (queue Q-246). */
  deletionWiring(): { sink?: (paths: string[]) => void; recorded?: () => Iterable<string> } {
    return { sink: this.fileDeletionSink, recorded: this.recordedPaths };
  }

  /** Called once at spawn: a sub-agent's shell deletions reach the parent's saved project too. */
  shareDeletionWiring(w: { sink?: (paths: string[]) => void; recorded?: () => Iterable<string> } | undefined): void {
    if (w?.sink) this.setFileDeletionSink(w.sink);
    if (w?.recorded) this.setRecordedPaths(w.recorded);
  }

  /**
   * Remove files the route has decided are leftovers (`leftoverComponents.ts`, autopsy db07e0af), through the same
   * `rm` + confirm + project-map path the model's own deletes take — so the durable store, the UI count and the
   * report all learn of it. Only safe relative paths; returns the paths confirmed gone.
   */
  async removeLeftoverFiles(paths: readonly string[]): Promise<string[]> {
    const safe = [...new Set(paths.map((p) => String(p || '').replace(/\\/g, '/')))]
      .filter((p) => /^[A-Za-z0-9._/-]+$/.test(p) && !p.split('/').includes('..') && !p.startsWith('/'));
    const ran: string[] = [];
    for (const p of safe) {
      const rm = await this.actuator.runCommand(this.workspaceId, `rm -f -- '${p}'`).catch(() => ({ exitCode: -1, stdout: '', stderr: '' }));
      if (rm.exitCode === 0) ran.push(p);
    }
    const gone: string[] = [];
    for (const p of ran) {
      let still = false;
      try { await this.actuator.readFile(this.workspaceId, p); still = true; } catch { still = false; }
      if (!still) {
        gone.push(p);
        try { this.state?.recordFileChange({ path: p, kind: 'delete' }, 'architect'); } catch { /* UI count is best-effort */ }
      }
    }
    await this.reconcileDeletions(gone);
    return gone;
  }

  /** Every path this build wrote — this agent's own writes and the route's write set (scratchCopies.ts, failedbr #2494). */
  writtenThisBuild(): string[] {
    let buildWrites: string[] = [];
    try { buildWrites = this._buildWrites ? [...this._buildWrites()] : []; } catch { buildWrites = []; }
    return [...new Set([...this._writtenPaths, ...buildWrites])];
  }

  /** The sandbox's file listing, for the scratch-copy net. An unreadable listing is empty, so the net removes nothing. */
  async listProjectFiles(): Promise<string[]> {
    try { return (await withTimeout(this.actuator.listFiles(this.workspaceId), 5_000, 'scratch-copy-listing')).map((p) => String(p).replace(/^\.?\/+/, '')); }
    catch { return []; }
  }

  /**
   * Does any project file other than `path` mention `token`? Asked of the sandbox with one fixed-string grep (dependencies,
   * git and build output skipped). TRUE / FALSE only on a clean answer; NULL when it could not be checked, so the
   * caller keeps the file. `token` and `path` must be plain names — anything else is not checked (NULL).
   */
  async mentionedOutside(path: string, token: string): Promise<boolean | null> {
    const command = mentionGrepCommand(token);
    if (!command || !/^[A-Za-z0-9._/-]+$/.test(path)) return null;
    const grep = await this.actuator.runCommand(this.workspaceId, command).catch(() => null);
    return grep ? parseMentionGrep(grep.stdout, path) : null;
  }

  /** Told when a delete of the user's own file is refused, so the build report says so. */
  private userFileRefusalSink?: (paths: string[]) => void;
  setUserFileRefusalSink(sink: (paths: string[]) => void): void {
    if (typeof sink === 'function') this.userFileRefusalSink = sink;
  }

  /**
   * Condition (3) of `fileDeletion.ts`: the sandbox must CONFIRM the file is gone before the project
   * map forgets it. A successful read means it is still there — `rm x || true` exits 0 having deleted
   * nothing — and that path is left exactly as it was.
   *
   * Sequential on purpose: a delete command names one or two files, so the probe is two round trips
   * in the rare case an `rm` ran at all, and never anything on a normal build.
   */
  private async reconcileDeletions(paths: readonly string[]): Promise<string[]> {
    if (!paths.length) return [];
    const gone: string[] = [];
    for (const path of paths) {
      let stillThere = false;
      try { await this.actuator.readFile(this.workspaceId, path); stillThere = true; } catch { stillThere = false; }
      if (stillThere) continue;
      try { getWorkspaceMemory(this.workspaceId).removeFile(path); } catch { /* graph best-effort */ }
      gone.push(path);
    }
    if (!gone.length) return gone;
    try { this.fileDeletionSink?.(gone); } catch { /* the sink is best-effort — the graph is already correct */ }
    try {
      getWorkspaceMemory(this.workspaceId).recordAudit(`[DELETED] dropped from the project map: ${gone.join(', ')}`);
    } catch { /* audit best-effort */ }
    this.state?.appendTerminal(deletionReconciledMessage(gone));
    // BR1997: the confirmed-gone list, for the bash path's dangling-import note. Other callers ignore it.
    return gone;
  }

  /**
   * BR1997: after a shell delete, name any module whose CURRENT sandbox text still imports a deleted
   * file (`deletedImportNote.ts`). The project graph keeps only `from` imports, so a side-effect
   * `import './x.css'` is invisible to it; the build's recorded source files are read fresh instead.
   * This is on the bash critical path (audit P0-C), so: entry modules first, at most 60 files, 12 at a
   * time, 5 s each, 8 s in all, using whatever was read by then. The read is the actuator's advisory
   * read where it has one, so a slow read never drops the sandbox. Advisory only: '' when unsure.
   */
  private async deletedImportNoteFor(gone: readonly string[]): Promise<string> {
    const act = this.actuator;
    const candidates = orderImportCandidates(
      [...(this.recordedPaths?.() ?? [])].filter((p) => /\.(tsx?|jsx?|mjs|cjs)$/i.test(p) && !gone.includes(p)),
    ).slice(0, 60);
    const read = (p: string): Promise<string> => (typeof act.readFileAdvisory === 'function'
      ? act.readFileAdvisory(this.workspaceId, p, 5_000)
      : act.readFile(this.workspaceId, p));
    const sources = await readSourcesWithinBudget(candidates, read);
    return danglingImportNote(importsOfDeletedFiles(gone, sources));
  }

  /**
   * C2 — refuse a write to a protected path.
   *
   * THROWS rather than returning a string. A returned string is a SUCCESSFUL tool result here, so the
   * model would read "BLOCKED" as "done" and move on believing it had made the change. Throwing makes
   * `dispatch` emit a tool_result with `is_error: true`, which the model must actually handle — the
   * same lesson the deploy tool learned when its failure messages were being RETURNED and the build
   * timeline recorded two successful no-op deploys.
   */
  /**
   * A write tool writes TEXT; a `.png`/`.woff2`/`.pdf` written as text is a broken file (autopsy
   * 728a402d: a zero-byte icon was saved as the app's PWA icon). Thrown, like `assertWritable`, so the
   * model gets an error it must handle rather than a sentence it may read as success. Not applied to a
   * rename — moving a real binary file is legitimate.
   */
  private assertTextWritable(path: string): void {
    const refusal = binaryTextWriteRefusal(path);
    if (!refusal) return;
    try { getWorkspaceMemory(this.workspaceId).recordAudit(`[BINARY-AS-TEXT] refused text write to ${path}`); } catch { /* audit best-effort */ }
    throw new Error(refusal);
  }

  private assertWritable(path: string): void {
    if (this.ignoreRules.length === 0) return;
    let normalized = path;
    try { normalized = toWorkspaceRelPath(path, SANDBOX_WORKSPACE_ROOT); }
    catch { normalized = path; }
    const rule = matchingIgnoreRule(normalized, this.ignoreRules);
    if (!rule) return;
    try { getWorkspaceMemory(this.workspaceId).recordAudit(`[PROTECTED] refused write to ${normalized} (${rule.source})`); } catch { /* audit best-effort */ }
    throw new Error(protectedWriteMessage(normalized, rule));
  }

  private async internalWrite<T>(fn: () => Promise<T>): Promise<T> {
    this.internalWriteDepth += 1;
    try { return await fn(); }
    finally { this.internalWriteDepth -= 1; }
  }

  /**
   * The one write door for tool content: path guards, config pins, a not-found-only probe,
   * then the destructive / parse / duplicate checks. `AGENTV3_GUARDED_WRITE_DOOR=off` does NOT
   * skip these — that flag only disables the actuator `beforeWrite` backstop.
   */
  private async guardedWrite(path: string, content: string, opts: { agent: AgentRole; source: string; allowOverwrite?: boolean; exclusiveCreate?: boolean; expectedSource?: string | null }): Promise<{ kind: 'create' | 'modify'; content: string; existingContent: string; kitNote: string }> {
    const rel = toWorkspaceRelPath(path, SANDBOX_WORKSPACE_ROOT);
    this.assertWritable(rel);
    this.assertTextWritable(rel);
    // The builder's own writes only: a recipe, a kit refresh and a heal are the platform's (growthGuard.ts).
    if (BUILDER_WRITE_SOURCES.has(opts.source)) this.assertGrows(rel, content);
    content = guardConfigContent(rel, this.applyPostgresProviderLock(rel, content), { framework: this.framework });
    content = withoutPreviewBridge(rel, content);
    let kind: 'create' | 'modify' = 'create';
    let existingContent = '';
    try {
      existingContent = await this.actuator.readFile(this.workspaceId, rel);
      kind = 'modify';
    } catch (err) {
      if (!isNotFoundError(err)) {
        refuse(`Could not read the existing ${rel} safely (transient sandbox error) — not overwriting it. Retry in a moment.`);
      }
      kind = 'create';
      existingContent = '';
    }
    content = this.pinPackageJsonContent(rel, content, existingContent);
    content = this.dedupeImportsForSource(rel, content, opts.agent);
    const sheetOnce = await this.dropEntryCoveredStylesheet(rel, content);
    content = sheetOnce.content;
    const kitKeep = kind === 'modify' ? this.keepDesignKit(rel, content, existingContent) : { content, note: '' };
    content = kitKeep.content;
    const labels = labelAuthoredFields(rel, existingContent, content);
    content = labels.code;
    const kitNote = kitKeep.note + sheetOnce.note + labels.note;
    if (opts.allowOverwrite === false && kind === 'modify') {
      if (content !== existingContent) {
        refuse(`${rel} already exists — ${opts.source} will not replace it wholesale. Use edit_file, or pass overwrite: true if you really mean to replace it.`);
      }
      return { kind, content, existingContent, kitNote };
    }
    if (isSecretFilePath(rel) && content.includes(SECRET_MASK)) {
      refuse(secretPlaceholderWriteMessage(rel));
    }
    if (isDestructiveEmptyOverwrite(rel, existingContent, content)) {
      getWorkspaceMemory(this.workspaceId).recordAudit(
        `[BLOCKED-DESTRUCTIVE] refused empty-overwrite of source file: ${rel}`,
      );
      refuse(emptyOverwriteMessage(rel));
    }
    const erasedKeys = wouldEraseUserSecrets(rel, existingContent, content);
    if (erasedKeys.length > 0) {
      getWorkspaceMemory(this.workspaceId).recordAudit(
        `[BLOCKED-DESTRUCTIVE] refused to erase ${erasedKeys.length} user secret(s) in ${rel}`,
      );
      refuse(eraseUserSecretsMessage(rel, erasedKeys));
    }
    if (kind === 'create') {
      const dup = this.duplicateModuleRefusal(rel);
      if (dup) refuse(dup);
    }
    const writeParseReject = await this.parseGuardRejection(rel, existingContent, content);
    if (writeParseReject) { this.fileViews.note(rel, content, 'refused'); refuse(writeParseReject); }
    this.fileViews.clearRefused(rel);
    await this.refuseBrokenPageEdit(rel, existingContent, content);
    // The game kit is a library the model builds on, never one it rewrites out from under its shell (failedbr #2216).
    const kitRefusal = kitLibraryRewriteRefusal(rel, existingContent, content, opts.source);
    if (kitRefusal) { try { getWorkspaceMemory(this.workspaceId).recordAudit(`[BLOCKED-KIT-REWRITE] ${rel}`); } catch { /* audit best-effort */ } refuse(kitRefusal); }
    if (opts.expectedSource !== undefined) {
      if (opts.expectedSource === null) {
        if (!this.actuator.createFileExclusive) refuse('Atomic object creation is unavailable; no unsafe write attempted.');
        await this.actuator.createFileExclusive!(this.workspaceId, rel, content);
      } else {
        if (!this.actuator.compareAndSwapFile) refuse('Atomic object replacement is unavailable; existing project source was preserved.');
        await this.actuator.compareAndSwapFile!(this.workspaceId, rel, opts.expectedSource, content);
      }
    } else if (opts.exclusiveCreate) {
      if (!this.actuator.createFileExclusive) refuse('Atomic file creation is unavailable; preserve existing source.');
      await this.actuator.createFileExclusive!(this.workspaceId, rel, content);
    } else await this.actuator.writeFile(this.workspaceId, rel, content);
    // What the PLATFORM itself wrote this turn (a recipe, a kit refresh, a heal) is never the builder's change: the
    // growth guard's end-of-turn lock reads this so it never undoes our own write.
    if (!BUILDER_WRITE_SOURCES.has(opts.source)) this.platformWrites.set(rel, content); else this.platformWrites.delete(rel);
    this.onFileWrite?.(rel, content);
    if (kind === 'modify') this.noteDroppedImports(rel, existingContent, content);
    return { kind, content, existingContent, kitNote };
  }

  /** Write each codemod result through the guarded door. One failure refuses the tool and names both sides. */
  private async commitCodemodWrites(changes: { path: string; after: string }[], agent: AgentRole, source: string): Promise<void> {
    const written: string[] = [];
    const failed: string[] = [];
    for (const { path, after } of changes) {
      try {
        const wrote = await this.guardedWrite(path, after, { agent, source, allowOverwrite: true });
        getWorkspaceMemory(this.workspaceId).indexFile(path, wrote.content);
        written.push(path);
      } catch (err) {
        const reason = err instanceof Error ? err.message : String(err);
        failed.push(`${path} — ${reason}`);
      }
    }
    if (failed.length > 0) {
      refuse(`${source} did not finish every file.\nWritten (do not rewrite these): ${written.join(', ') || '(none)'}\nNot written: ${failed.join('; ')}`);
    }
  }


  /**
   * Emit one platform narration line. THE choke point: call sites name a message id, never a
   * sentence, so a new line is translatable by construction and no call site can forget the
   * language. Best-effort like every other narration — it must never be able to break a build.
   */
  /**
   * Write ONE deterministic heal, and report whether it LANDED.
   *
   * 🔴 WHY THIS EXISTS (autopsy SignBridge, 2026-09-26). Every heal site here wrote with
   * `try { writeFile } catch {}` and then carried on as if it had: it recorded the file through
   * `onFileWrite`, indexed it, noted the heal and told the user it was done. On a verified-working app
   * Green Freeze REFUSES such a write — so the user read "Added 2 missing dependencies" twice about a
   * package.json that never changed, and, worse, `onFileWrite` fed the refused content into the set the
   * final save persists. The freeze held in the sandbox and was bypassed in the saved app, which is why
   * that report's saved copy no longer matched the snapshot. Nothing after a refused write may pretend.
   */
  private async landHealWrite(file: string, content: string, before: string | undefined, by: string): Promise<boolean> {
    let wrote: { content: string };
    try {
      // NAMED, so a refusal says who asked (autopsy e725e002: the reviewer's evaluate tried to add a
      // dependency to a green app's package.json, and the report could only say "a later write").
      // `evaluate-heal` is on no allowlist, so a green app is still left untouched — only the record changes.
      const go = () => this.guardedWrite(file, content, { agent: 'architect', source: 'evaluate-heal', allowOverwrite: true });
      wrote = await inPlatformPass('evaluate-heal', go);
    } catch {
      return false; // refused (freeze) or failed — nothing is recorded, indexed or announced
    }
    try { getWorkspaceMemory(this.workspaceId).indexFile(file, wrote.content); } catch { /* best-effort */ }
    try { noteHeal(this.workspaceId, file, wrote.content, before, by); } catch { /* best-effort */ }
    return true;
  }

  /**
   * Run a step the PLATFORM starts on this dispatcher — not a tool call a model asked for — under its own pass name,
   * unless a pass is already active, whose name (and so whose Green Freeze permission) it keeps: `landHealWrite`'s
   * idiom. 🔴 Autopsy 9c612cdb: a platform write with no name was reported as "the build loop", i.e. as the model.
   * These names are on no freeze list, so on a latched app they are refused exactly as no name was — attribution only.
   */
  private inPlatformPass<T>(name: string, fn: () => Promise<T>): Promise<T> {
    return inPlatformPass(name, fn);
  }

  private narrate<K extends NarrationId>(id: K, params: NarrationParams[K], agent: AgentRole = 'architect'): void {
    this.events?.emit({ type: 'narration', agent, text: narrationText(id, params), ts: Date.now() });
  }

  /**
   * Bake the "made by NavBharatAI" badge into the app's HTML entry so it ships with the live
   * preview AND any later deploy (both serve the workspace files). Idempotent (never a second
   * badge) and best-effort — a failure here must NEVER break a build or block the preview (first
   * absolute rule). No-op when the user turned the signature OFF or the app has no HTML entry
   * (a pure API/back-end build has no page to sign). Persists through onFileWrite too, so the
   * durable store (and therefore a deploy) sees the signed index.html, not just the live sandbox.
   */
  private async injectAppSignatureIntoIndexHtml(): Promise<void> {
    if (!this.signatureEnabled) return;
    const candidates = ['index.html', 'public/index.html'];
    for (const htmlPath of candidates) {
      let html: string;
      try {
        html = await withTimeout(this.actuator.readFile(this.workspaceId, htmlPath), 5_000, 'signature-read');
      } catch {
        continue; // no such HTML entry — try the next candidate
      }
      if (!html || hasCurrentAppSignature(html)) return; // already signed with the current badge, or empty (an older badge is upgraded below)
      const signed = injectAppSignature(html);
      if (signed === html) return;
      try {
        await this.actuator.writeFile(this.workspaceId, htmlPath, signed);
        try { this.onFileWrite?.(htmlPath, signed); } catch { /* durable-store record is best-effort */ }
      } catch {
        /* couldn't write (read-only FS / sandbox gone) — leave the app unsigned rather than fail */
      }
      return; // signed the first HTML entry we found
    }
  }

  /**
   * The user's OWN vault secrets (Settings → Secrets & API Keys), decrypted, to inject into the environment
   * of the app they build (admin 2026-07-17). The composition root loads them (loadUserVaultSecrets) and
   * sets them here before the build runs. Empty = nothing to inject (no-op). These are the USER's keys —
   * never NavBharatAI's platform keys (the loader deliberately never reads process.env).
   */
  private userSecretsEnv: Record<string, string> = {};
  /** Saved addresses the start-of-build probe found do not exist (Q-3797). Empty until the probe has run. */
  private savedAddressGone: ProbeVerdict[] = [];
  private secretsEnvWritten = false;
  /** The self-issued dev-secret check runs at most once per build (see ensureSelfIssuedDevSecrets). */
  private selfSecretsChecked = false;
  /** Set once a local Postgres has been provisioned for this build's `provider="postgresql"` schema. */
  private postgresProvisioned = false;
  /** When the provision (or last successful revival) completed — gates the preflight probe so a freshly
   *  verified DB isn't immediately re-probed. */
  private postgresProvisionedAt = 0;
  /** Set once this app is known to target PostgreSQL — locks the datasource against a silent SQLite downgrade. */
  private postgresIntended = false;
  /** Mid-build Postgres revivals attempted so far (bounded by POSTGRES_MAX_REVIVALS — a 60-min two-window
   *  build can see the sandbox reap Postgres more than once; once-only forced a needless SQLite downgrade). */
  private postgresReprovisionAttempts = 0;
  /** Postgres died mid-build and could NOT be brought back — the lock RELEASES so the app can fall to SQLite. */
  private postgresConfirmedDead = false;

  /**
   * Asked ONCE, only when the sandbox could not give the app a working database, and only by a caller
   * that can genuinely act on the user's answer — see ensureSandboxPostgres. Returns the env pairs of a
   * real database, or null if the user declined, was never asked, or provisioning failed.
   *
   * Injected rather than imported so the dispatcher stays free of Supabase, Firestore and approval
   * plumbing: it knows only "someone may be able to get me a database", which is all it needs.
   */
  private onDatabaseUnavailable?: () => Promise<Record<string, string> | null>;

  /** Wire the fallback above. The composition root supplies it only when it can really deliver. */
  setDatabaseFallback(fn: () => Promise<Record<string, string> | null>): void {
    this.onDatabaseUnavailable = fn;
  }

  /**
   * Ask the USER for credentials the app needs, mid-build.
   *
   * Injected for the same reason as the database fallback: the dispatcher must not know about the
   * vault, Firestore or the approval plumbing — only that "someone can ask the user for these names".
   * The composition root supplies it when there is a verified user to ask.
   *
   * Returns the env pairs that were saved (read back from the vault by the caller), or null if the
   * user skipped, the ask timed out, or nothing could be saved. THE VALUES NEVER TRAVEL THROUGH THE
   * BUILD'S EVENT STREAM — the client writes them straight to the encrypted vault and the caller reads
   * them back server-side (see secretRequest.ts).
   */
  private onSecretsNeeded?: (asks: SecretAsk[]) => Promise<SecretAnswer>;

  /** Wire the ask above. Supplied only when there is a verified user whose vault we can write to. */
  setSecretRequestHandler(fn: (asks: SecretAsk[]) => Promise<SecretAnswer>): void {
    this.onSecretsNeeded = fn;
  }

  /**
   * Set up payment verification in the user's OWN Supabase project for an app with no server
   * (supabasePayments.ts). Injected for the same reason as the two hooks above: the dispatcher must not
   * know about OAuth grants, the vault or the Management API. Returns:
   *   { ok: true }                    — columns, guard, keys and the function are all in place;
   *   { ok: false, needKeys: true }   — the user's Razorpay keys are not in their vault yet;
   *   { ok: false, message }          — Supabase refused; the message is written for the user;
   *   null                            — this path is not available for this app (no connected project).
   */
  private onServerlessPayment?: (req: { table: string }) => Promise<
    { ok: true } | { ok: false; needKeys?: boolean; message: string } | null
  >;

  /** Wire the setup above. Supplied only when the flag is on and there is a verified user. */
  setServerlessPaymentHandler(fn: NonNullable<ToolDispatcher['onServerlessPayment']>): void {
    this.onServerlessPayment = fn;
  }

  /** Handed to sub-agents, which write most of an app's code, so the same setup is reachable there. */
  serverlessPaymentHandler(): ToolDispatcher['onServerlessPayment'] {
    return this.onServerlessPayment;
  }

  /**
   * The no-server Razorpay path: verification runs in the user's own Supabase project. Asks for the
   * Razorpay keys through the existing key card when they are missing (once), and falls back to the
   * honest "payment pending" guidance whenever the setup is unavailable or refused.
   */
  private async setUpServerlessPayment(table: string | undefined, agent: AgentRole | undefined): Promise<string> {
    const pending = noServerPaymentGuidance('razorpay');
    if (!isSafeTableName(table)) {
      refuse('generate_payment: this app has no server, but Razorpay payments can be verified in the user\'s own '
        + 'Supabase project. Call generate_payment again with provider = "razorpay" and table = the lower-case name '
        + 'of the table that stores the orders/bookings (it must already exist and have an "id" primary key).');
    }
    const handler = this.onServerlessPayment!;
    let result = await handler({ table }).catch(() => null);
    const paymentAsks = unansweredOnly([
      { name: PAYMENT_SECRET_NAMES.keyId, why: 'Your Razorpay Key ID — Razorpay Dashboard → Account & Settings → API Keys.' },
      { name: PAYMENT_SECRET_NAMES.keySecret, why: 'Your Razorpay Key Secret, from the same page. It is stored only in your own Supabase project.' },
    ], this.unansweredSecretNames);
    // The same door as request_secrets: a payment key the user did not give in this build is not asked for again.
    if (result && !result.ok && result.needKeys && this.onSecretsNeeded && paymentAsks.fresh.length > 0) {
      const saved = await this.onSecretsNeeded(paymentAsks.fresh).catch(() => null);
      const got = saved && typeof saved === 'object' && Object.keys(saved).length > 0;
      if (!got && saved !== 'stopped') for (const a of paymentAsks.fresh) this.unansweredSecretNames.add(a.name);
      result = got ? await handler({ table }).catch(() => null) : null;
    }
    if (!result) return pending;
    if (!result.ok && result.needKeys) {
      return `${pending}\n\nOnline payment can be verified in the user's own Supabase project once their Razorpay keys are saved. `
        + `Ask for ${PAYMENT_SECRET_NAMES.keyId} and ${PAYMENT_SECRET_NAMES.keySecret} with request_secrets (or report that they are needed), then call generate_payment again.`;
    }
    if (!result.ok) return `${pending}\n\nOnline payment could not be set up: ${result.message}`;
    let kind: 'create' | 'modify' = 'create';
    try { await this.actuator.readFile(this.workspaceId, PAYMENTS_CLIENT_PATH); kind = 'modify'; } catch { kind = 'create'; }
    const helper = paymentsClientHelper();
    await this.actuator.writeFile(this.workspaceId, PAYMENTS_CLIENT_PATH, helper);
    this.state?.recordFileChange({ path: PAYMENTS_CLIENT_PATH, kind }, agent);
    getWorkspaceMemory(this.workspaceId).indexFile(PAYMENTS_CLIENT_PATH, helper);
    this.scheduleCheckpoint('payment verification');
    return serverlessPaymentGuidance(table);
  }

  /** Names already in the user's vault, so the build never asks twice for the same key. */
  private savedSecretNames: string[] = [];
  /**
   * 🔴 Keys this build already asked for and got NO answer to — skipped or timed out (failedbr #2431, 21d59838). The
   * user ignored a 10-minute popup for two Razorpay keys; 12 minutes later the build opened the SAME popup again and
   * waited into its deadline. A key the user did not give is an answer: the feature stays a visible "needs setup"
   * state, and the popup is not reopened for that name in this build (`unansweredOnly`, secretRequest.ts).
   */
  private unansweredSecretNames = new Set<string>();
  setSavedSecretNames(names: string[]): void {
    this.savedSecretNames = Array.isArray(names) ? names : [];
  }

  /** Set by the composition root from the user's decrypted vault (Settings → Secrets & API Keys). */
  /**
   * The services this workspace has connected, and the tools they offered.
   *
   * Empty by default, so a build with nothing connected behaves exactly as it did before — no extra
   * branch is even reachable.
   */
  private mcpServers: McpServerConfig[] = [];
  private mcpTools: SafeMcpTool[] = [];

  /** Wire in the connected services for this build. Called once, before the loop starts. */
  setMcpServers(servers: McpServerConfig[], tools: SafeMcpTool[]): void {
    this.mcpServers = Array.isArray(servers) ? servers : [];
    this.mcpTools = Array.isArray(tools) ? tools : [];
  }

  setUserSecrets(env: Record<string, string>): void {
    this.secretsEnvWritten = false; // a fresh secret set must be able to reach disk even if a write already ran
    this.userSecretsEnv = env && typeof env === 'object' ? env : {};
  }

  /**
   * Write the user's vault secrets into the app's `.env` the FIRST time the app is about to install /
   * build / run — so the running preview AND any later deploy use real credentials, and the user never
   * had to paste a key into chat. Done once per build, best-effort, and only for real app commands.
   *
   * SECURITY: `.env` is force-added to `.gitignore` so the user's real keys can NEVER reach their git
   * repo; command output that prints a secret is already masked by redactSecrets on the way back. The
   * vault OVERRIDES any generated placeholder (mergeDotEnv), and existing .env lines are preserved.
   * Never throws — a failure just means the app runs without the injected keys (honest degradation).
   */
  /**
   * Give the app the secrets it mints for ITSELF, so it can boot at all.
   *
   * 🔒 ROOT CAUSE (admin 2026-08-21, "preview mar gaya" — Mitrify, the SECOND time). `ensureUserSecretsEnvFile`
   * below opens with `if (names.length === 0) return`, so a user with NO saved vault secrets got **no
   * `.env` written at all**. A live `.env` is deliberately never imported and never persisted durably
   * (the user's secrets stay theirs), so any sandbox that was recycled or rebuilt came back without
   * one — express-session threw "secret option required" and EVERY page request returned 500. The
   * app was fine; it had no key to sign a cookie with. The import turn conjured these correctly; no
   * later turn ever did.
   *
   * This is PREVENTION, not a heal: the failure class stops being possible instead of being detected
   * afterwards by the log classifier. A session secret is not a credential anyone issued the user —
   * it is a random string the app mints for itself, and one per sandbox is entirely valid for a dev
   * preview. Only self-issued names are filled; a third-party API key is NEVER invented (a fake one
   * makes the app fire real requests with garbage credentials and fail in confusing ways).
   *
   * Deterministic and cheap: ONE grep in the sandbox, no model call. Never overwrites a value that
   * already exists, and never throws — a failure here just leaves the app as it was.
   *
   * ⚠️ CALLED FROM `update_preview` ONLY, deliberately. My first version also hung it off the generic
   * bash path beside `ensureUserSecretsEnvFile` — which put a grep in front of EVERY command the
   * model runs, for a value that only matters when a server boots. The dispatcher's own tests caught
   * it (they assert the exact command sequence), and they were right to: `update_preview` is the
   * managed dev-server start, which is precisely the choke point this needs to guard.
   */
  private async ensureSelfIssuedDevSecrets(): Promise<void> {
    if (this.selfSecretsChecked) return;
    this.selfSecretsChecked = true;
    // ONE implementation, shared with the wake/diagnose route — see devSecretsBoot.ts. Two copies of
    // "write the dev .env" is exactly the drift that caused the original bug: this path learned to
    // conjure secrets in July and the wake path never did. The vault half is already on disk by now
    // (ensureUserSecretsEnvFile ran immediately before), so nothing is passed here.
    try {
      const io = {
        readFile: (w: string, p: string) => withTimeout(this.actuator.readFile(w, p), 5_000, 'boot-env-read'),
        writeFile: async (w: string, p: string, c: string) => {
          await this.actuator.writeFile(w, p, c);
          try { this.onFileWrite?.(p, c); } catch { /* durable record is best-effort */ }
        },
        runCommand: (w: string, c: string) => withTimeout(this.actuator.runCommand(w, c), 8_000, 'boot-env-scan'),
      };
      await ensureBootEnv(io, this.workspaceId);
    } catch { /* the app boots as it would have — this can only ever help */ }
  }

  /**
   * Read `.env` in order to merge into it. Not-found is an empty file. Any other error must NOT
   * be treated as empty — the caller skips the write so a transient failure cannot blank the file.
   */
  private async readDotEnvForMerge(label: string): Promise<{ ok: true; text: string } | { ok: false }> {
    try {
      const text = await withTimeout(this.actuator.readFile(this.workspaceId, '.env'), 5_000, label);
      return { ok: true, text: typeof text === 'string' ? text : '' };
    } catch (err) {
      if (isNotFoundError(err)) return { ok: true, text: '' };
      const message = err instanceof Error ? err.message : String(err ?? '');
      try { getWorkspaceMemory(this.workspaceId).recordAudit(`ENV_MERGE_SKIPPED: ${label}: ${message}`); } catch { /* audit best-effort */ }
      return { ok: false };
    }
  }

  /** What the start-of-build probe found about saved addresses that do not exist. Read by the route after the secrets step. */
  savedAddressGoneVerdicts(): readonly ProbeVerdict[] { return this.savedAddressGone; }

  async ensureUserSecretsEnvFile(command: string): Promise<void> {
    if (this.secretsEnvWritten) return;
    const names = Object.keys(this.userSecretsEnv);
    if (names.length === 0) return;
    // Only right before the app actually installs/builds/runs — that is when a .env must be on disk.
    // `ALWAYS` is the explicit bypass used by the pre-flight write below and by update_preview, where a
    // dev server is about to start WITHOUT any run_command having gone through this gate.
    if (command !== ALWAYS_WRITE_SECRETS
      && !/\b(?:npm|pnpm|yarn|bun|vite|next|node|nodemon|tsx|ts-node|deno|python|pip|uvicorn|gunicorn|flask)\b/i.test(command)) return;
    // internalWrite: vault .env merge
    try {
      const existingEnv = await this.readDotEnvForMerge('env-read');
      if (!existingEnv.ok) return; // transient read — do not blank .env; secretsEnvWritten stays false so the next call retries
      const merged = mergeDotEnv(existingEnv.text, this.userSecretsEnv);
      await this.internalWrite(async () => {
        await this.actuator.writeFile(this.workspaceId, '.env', merged);
      });
      this.secretsEnvWritten = true;
      // Keep .env out of git — always, even if the app already had one.
      try {
        let gi = '';
        try { gi = await withTimeout(this.actuator.readFile(this.workspaceId, '.gitignore'), 5_000, 'gi-read'); } catch { gi = ''; }
        const nextGi = gitignoreWithEnv(gi);
        if (nextGi !== gi) {
          await this.actuator.writeFile(this.workspaceId, '.gitignore', nextGi);
          try { this.onFileWrite?.('.gitignore', nextGi); } catch { /* best-effort */ }
        }
      } catch { /* gitignore hardening is best-effort */ }
      // PROVE IT, THEN SAY IT (admin finding 3, 2026-08-06). The old line here announced the COPY —
      // "Loaded 3 of your saved keys" — and said nothing about whether any of them work. A stale or
      // mistyped connection string got the same confident sentence as a live one, and the user found out
      // minutes later from a preview that would not load, with nothing tying the failure back to the
      // screen that fixes it. Now the one class of secret we can genuinely verify is verified, and the
      // narration distinguishes proven / broken / untested instead of blurring all three into a count.
      // Bounded and best-effort: costs nothing when no connection string is saved, and a verification
      // that itself fails degrades to "untested" — it never withholds a key the user chose to save.
      // Both checks run CONCURRENTLY, under their own budgets. Run in sequence they would add their
      // deadlines together on every build that saves a credential; side by side the cost is the slower
      // of the two. They test different transports (a database connection vs an HTTPS read) and neither
      // depends on the other's answer, so there is nothing to serialize.
      let verdicts: SecretVerdict[] = [];
      let probed: ProbeVerdict[] = [];
      try {
        [verdicts, probed] = await Promise.all([
          verifyInjectedSecrets(this.userSecretsEnv).catch(() => [] as SecretVerdict[]),
          credentialProbeEnabled()
            ? probeCredentials(this.userSecretsEnv, realProbeFetch).catch(() => [] as ProbeVerdict[])
            : Promise.resolve([] as ProbeVerdict[]),
        ]);
      } catch { verdicts = []; probed = []; }
      if (verdicts.length === 0) {
        this.narrate('secrets.loaded', { count: names.length });
      } else {
        const { loaded, problems } = preflightNarration(verdicts);
        this.events?.emit({ type: 'narration', agent: 'architect', text: loaded, ts: Date.now() });
        for (const p of problems) this.events?.emit({ type: 'narration', agent: 'architect', text: p, ts: Date.now() });
      }
      // TWO FAILURES THE VERDICTS ABOVE CANNOT SEE, because in both the credential WORKS (2026-08-17).
      // A live secret saved under a VITE_/NEXT_PUBLIC_ name is inlined into the JavaScript every visitor
      // downloads — the app runs flawlessly and the key is public. A sandbox key charges an imaginary
      // card perfectly and no money ever arrives, which the user discovers days later from a missing
      // settlement. Deterministic and catalogue-driven, so a clean vault costs nothing and an
      // unrecognised value says nothing at all. Advisory only — it can never block or fail a build.
      // ── WHICH VARIABLES DOES *THIS* APP ACTUALLY READ? (admin 2026-08-25: "har ek build report me
      // yeh message kyu aata hai?") ───────────────────────────────────────────────────────────────
      // The whole vault is merged into every app's `.env` above, and both notices below were then
      // aimed at the VAULT rather than at this app — so a Razorpay key saved once for one payment app
      // was re-checked, and re-complained about, while building a racing game or a to-do list. A
      // warning that appears on every build and is never about what the user is doing is a warning
      // they stop reading, and the next one will matter.
      //
      // ONE bounded grep — the same scan the boot path already runs, and this whole method runs once
      // per build — answers it. `null` means we could not scan, and null keeps EVERYTHING: ignorance
      // must never silently delete a real warning.
      let referencedEnvNames: string[] | null = null;
      let credWarnings: ReturnType<typeof inspectCredentials> = [];
      try { credWarnings = inspectCredentials(this.userSecretsEnv); } catch { credWarnings = []; }
      if (probed.length > 0 || credWarnings.length > 0) {
        try {
          const scan = await withTimeout(this.actuator.runCommand(this.workspaceId, ENV_SCAN_COMMAND), 10_000, 'probe-relevance');
          referencedEnvNames = envNamesFromGrep(scan?.stdout ?? '');
        } catch { referencedEnvNames = null; /* could not tell → say everything, exactly as before */ }
      }
      try {
        for (const w of credWarnings) {
          // A LEAKED SECRET IS ALWAYS SAID, RELEVANT OR NOT — and that asymmetry is deliberate. A value
          // saved under a VITE_/NEXT_PUBLIC_ name must be rotated at the provider whatever this app
          // does with it, so relevance cannot make it safe to withhold. The test-key notice is the
          // opposite: it says "this app will look like it takes money and will not", which is a
          // statement about an app that actually charges — meaningless on one that does not.
          if (w.kind !== 'exposed-secret' && relevantToApp([{ names: [w.name] }], referencedEnvNames).length === 0) continue;
          this.events?.emit({ type: 'narration', agent: 'architect', text: w.message, ts: Date.now() });
        }
      } catch { /* a warning that fails is silence, never a broken build */ }
      // …and what the providers themselves said. Only a REJECTED key and a PROVEN one are worth a line:
      // "we could not reach Stripe" is noise on a build the user is watching, and it is already recorded
      // for the admin report. A key that works earns its green tick because it was actually checked.
      // Same relevance rule as above — a verdict about a key this app never reads is not this build's
      // business, and saying it anyway is what made the message appear on every single build.
      // A saved database address that does not exist is said whether or not a file reads it yet (Q-3797): on a new
      // build no file does, and the platform itself wires that address into the app. `filed`: the route records it.
      this.savedAddressGone = probed.filter((p) => p.status === 'address-gone');
      for (const p of this.savedAddressGone) this.events?.emit({ type: 'narration', agent: 'architect', text: p.message, ts: Date.now(), filed: true });
      for (const p of relevantToApp(probed, referencedEnvNames)) {
        if (p.status !== 'rejected' && p.status !== 'working') continue;
        this.events?.emit({ type: 'narration', agent: 'architect', text: p.message, ts: Date.now() });
      }
    } catch { /* best-effort — never block the build; the app just runs without injected keys */ }
  }

  /**
   * LAZY POSTGRES PROVISIONING (MediConnect autopsy 2026-07-19). The first time the builder is about to
   * run a command that needs a LIVE database (`prisma migrate` / `db push` / seed), AND the app's Prisma
   * schema targets `provider="postgresql"`, provision a real local Postgres in the sandbox and write its
   * DATABASE_URL into `.env` (Prisma auto-loads `.env`). This is the from-scratch counterpart of the
   * imported-app provisioning — the exact gap that left MediConnect with nothing at localhost:5432, so
   * `prisma migrate dev` failed with P1001 and the builder improvised a broken SQLite downgrade.
   *
   * Fires at most ONCE per build, only for postgres schemas, and never throws — a provisioning failure
   * degrades honestly (the migrate then reports its real DB-unreachable error via Slice 1's DB_UNREACHABLE).
   * Kill switch: AGENTV3_SANDBOX_POSTGRES=off. A sandbox without provisionBackend (LocalActuator) is a no-op.
   */
  /**
   * TD-12 / TD-15 — the bash execution pipeline, shared with `run_migrations`.
   *
   * Pin bare installs, quote route-group paths, detach background jobs, provision Postgres,
   * write the vault `.env`, then run. Governance refusals stay in the bash case: this run is
   * governance-free. Bash passes `record: false` and calls `onCommand` itself AFTER its
   * self-heals, so diagnostics see the healed result. Migrations record here, redacted.
   * `forceSecrets` writes the vault `.env` even when the command is `npx prisma …` (that
   * string does not match the install/run gate).
   */
  private async runShellLikeBash(
    command: string,
    _agent: AgentRole,
    opts?: { forceSecrets?: boolean; record?: boolean },
  ): Promise<{
    exitCode: number;
    stdout: string;
    stderr: string;
    display: string;
    prepared: string;
    effectiveCommand: string;
    detached: number;
    timing?: CommandTiming;
  }> {
    const started = Date.now();
    const pinPkg = /(?:^|[\s/])(?:@vitest\/|vitest\b|@react-three\/|@capacitor(?:-[\w-]+)?\/)/.test(command)
      ? await this.actuator.readFile(this.workspaceId, 'package.json').catch(() => undefined)
      : undefined;
    const pinCtx = pinPkg !== undefined
      ? { viteRange: viteRangeOf(pinPkg, await this.viteDependencyMetadata(pinPkg, installSelectsVitestVersion(command) ? ['vitest'] : [])), reactRange: reactRangeOf(pinPkg), capacitorRange: capacitorRangeOf(pinPkg) }
      : undefined;
    const effectiveCommand = quoteShellRouteGroupPaths(pinKnownDepsInInstallCommand(command, pinCtx));
    await this.ensureSandboxPostgres(effectiveCommand);
    if (opts?.forceSecrets) await this.ensureUserSecretsEnvFile(ALWAYS_WRITE_SECRETS);
    await this.ensureUserSecretsEnvFile(effectiveCommand);
    if (shouldPreflightPostgres({
      provisioned: this.postgresProvisioned,
      confirmedDead: this.postgresConfirmedDead,
      needsLiveDb: commandNeedsLiveDatabase(effectiveCommand),
      provisionedAtMs: this.postgresProvisionedAt,
      nowMs: Date.now(),
    })) {
      try {
        const probe = await this.actuator.runCommand(this.workspaceId, postgresPreflightProbeCommand());
        if (/\bPG_DOWN\b/.test(probe.stdout) && canAttemptPostgresRevival(this.postgresReprovisionAttempts) && typeof this.actuator.provisionBackend === 'function') {
          this.postgresReprovisionAttempts += 1;
          this.narrate('db.asleepRestarting', {});
          await withTimeout(this.actuator.provisionBackend(this.workspaceId, ['db']), 130_000, 'sandbox-postgres-preflight-revive');
          this.postgresProvisionedAt = Date.now();
        }
      } catch { /* best-effort — the reactive DB-unreachable net below still catches a dead DB honestly */ }
    }
    const background = isLongRunningCommand(effectiveCommand)
      ? { command: effectiveCommand, detached: 0 }
      : detachBackgroundJobs(effectiveCommand);
    const prepared = background.command;
    const runStartedAt = Date.now();
    const ran = await this.actuator.runCommand(this.workspaceId, withAppEnvFile(prepared));
    const stdout = ran.stdout ?? '';
    const stderr = ran.stderr ?? '';
    const timing: CommandTiming | undefined = ran.timing
      ? { setupMs: runStartedAt - started, sandboxMs: ran.timing.sandboxMs, runMs: ran.timing.runMs }
      : undefined;
    const redactedOut = redactSecrets(stdout);
    const redactedErr = redactSecrets(stderr);
    const display = `exit=${ran.exitCode}\n${redactedOut}` + (redactedErr ? `\n[stderr]\n${redactedErr}` : '');
    if (opts?.record !== false) {
      try {
        this.onCommand?.({
          command: redactSecrets(prepared),
          exitCode: ran.exitCode,
          stdout: redactedOut,
          stderr: redactedErr,
          durationMs: Date.now() - started,
          timing,
        });
      } catch { /* diagnostics capture is best-effort */ }
    }
    return {
      exitCode: ran.exitCode,
      stdout,
      stderr,
      display,
      prepared,
      effectiveCommand,
      detached: background.detached,
      timing,
    };
  }

  private async ensureSandboxPostgres(command: string): Promise<void> {
    if (this.postgresProvisioned) return;
    if (!sandboxPostgresEnabled()) return;
    if (!commandNeedsLiveDatabase(command)) return;
    if (typeof this.actuator.provisionBackend !== 'function') return; // e.g. LocalActuator — honest no-op
    // Only for a Postgres-targeting schema — a sqlite/mysql app must not trigger a Postgres install.
    let schema = '';
    try { schema = await withTimeout(this.actuator.readFile(this.workspaceId, 'prisma/schema.prisma'), 5_000, 'schema-read'); } catch { schema = ''; }
    if (!schemaTargetsPostgres(schema)) return;
    this.postgresIntended = true;    // lock the datasource against a later silent SQLite downgrade
    // THE USER'S OWN DATABASE ALWAYS WINS (admin question 2026-08-06: "user apna db ka link credentials
    // dega"). A user who connected their database in Settings → App Settings → Database has their
    // DATABASE_URL injected into this app's `.env` before the build runs. Provisioning a sandbox-local
    // Postgres here would merge `postgresql://postgres@localhost:5432/myapp` OVER it — the newer value
    // wins in mergeDotEnv — so the app would silently point at a throwaway database instead of the one
    // the user chose, and nothing would say so. Read the `.env` rather than this dispatcher's in-memory
    // copy: only the composition root calls setUserSecrets, while every dispatcher and sub-agent in the
    // build shares the same file, so the file is the one source of truth all of them agree on.
    let envNow = '';
    const envNowRead = await this.readDotEnvForMerge('env-read');
    if (!envNowRead.ok) return; // transient — do not provision over a .env we could not read
    envNow = envNowRead.text;
    const connectedUrl = dotEnvValue(envNow, 'DATABASE_URL') ?? this.userSecretsEnv?.DATABASE_URL ?? '';
    if (isUserOwnedDatabaseUrl(connectedUrl)) {
      this.postgresProvisioned = true; // decided — never reconsider mid-build
      this.narrate('db.usingConnected', {});
      return;
    }
    this.postgresProvisioned = true; // attempt once regardless of outcome — never reinstall on every migrate
    this.postgresProvisionedAt = Date.now();
    try {
      this.narrate('db.provisioning', {});
      // NOTE: the E2B provisionBackend arms the in-sandbox keepalive watchdog itself (single choke
      // point) — every provisioning path (first provision, mid-build revival, preview-boot revival)
      // gets the keepalive without each caller re-wiring it.
      const prov = await withTimeout(this.actuator.provisionBackend(this.workspaceId, ['db']), 130_000, 'sandbox-postgres-provision');
      const lines = postgresEnvLines(prov?.envVars?.DATABASE_URL ?? prov?.dbUrl);
      if (Object.keys(lines).length > 0) {
        const existingEnv = await this.readDotEnvForMerge('env-read');
        if (existingEnv.ok) {
        const merged = mergeDotEnv(existingEnv.text, lines);
        await this.actuator.writeFile(this.workspaceId, '.env', merged);
        // Keep .env out of git.
        try {
          let gi = '';
          try { gi = await withTimeout(this.actuator.readFile(this.workspaceId, '.gitignore'), 5_000, 'gi-read'); } catch { gi = ''; }
          const nextGi = gitignoreWithEnv(gi);
          if (nextGi !== gi) { await this.actuator.writeFile(this.workspaceId, '.gitignore', nextGi); try { this.onFileWrite?.('.gitignore', nextGi); } catch { /* best-effort */ } }
        } catch { /* gitignore hardening is best-effort */ }
        }
        // "✅ ready" is EARNED, not inferred from a URL existing (admin task 1, 2026-08-05 — the
        // Mitrify false-success class): provisionBackend returns a fallback URL even when Postgres
        // never came up, so this line used to promise a database the very next migrate could not
        // reach. Only a real SELECT 1 gets the checkmark; anything else says what actually happened.
        // THE FRESH-BUILD PATH MUST LEAVE EVIDENCE TOO (admin 2026-08-06). The import path records which
        // route the sandbox got its PostgreSQL from; this one only narrated to the user, so a from-scratch
        // build proved nothing about whether the fetched-Postgres path fired. provisionBackend talks to
        // the sandbox directly rather than through runCommand, so the report never saw its output either.
        // Recorded as a command entry — the channel the report already reads — so both paths are equally
        // answerable from a single build.
        try {
          this.onCommand?.({
            command: 'nbai: provision sandbox postgres',
            exitCode: prov?.dbVerified === true ? 0 : 1,
            stdout: `${provisionPathSummary(prov?.dbDiagnostics)}\n${prov?.dbDiagnostics ?? ''}`.trim(),
            stderr: '',
            durationMs: Date.now() - this.postgresProvisionedAt,
          });
        } catch { /* diagnostics are best-effort and must never affect the build */ }
        if (prov?.dbVerified === false) {
          // THE SANDBOX COULD NOT GIVE THE APP A DATABASE. Until now this was the end of the road: we
          // wrote a DATABASE_URL pointing at a Postgres that was never running, said we would "retry
          // it", and every later step failed with ECONNREFUSED — which is how an app ends up serving
          // "Cannot GET /" with no explanation. There IS another real database available (one in the
          // user's own account), so ASK for it rather than continuing toward a certain failure.
          const rescued = await this.rescueDatabase();
          if (!rescued) {
            this.narrate('db.connectionTestFailed', {});
          }
        } else {
          this.narrate('db.ready', {});
        }
      }
    } catch {
      // Provisioning genuinely failed — do NOT fake it. Offer the real alternative first (the same ask
      // as the failed-verification branch above); if that is unavailable or declined, the migrate
      // command runs next and its real DB-unreachable output is surfaced honestly (Slice 1
      // DB_UNREACHABLE). Never block the build.
      await this.rescueDatabase().catch(() => false);
    }
  }

  /**
   * Last resort when the sandbox has no working database: ask whoever wired setDatabaseFallback.
   *
   * WHY THIS IS AN ASK AND NOT AN AUTOMATIC ACTION (admin 2026-08-06: "user se puchona chahiye na!").
   * The alternative is a database created inside the USER's own account, which consumes one of the two
   * projects their free plan allows. Spending that silently is not ours to do. The callback owns the
   * asking; this method owns making the answer real — writing the returned connection into the app's
   * `.env` so a build ALREADY IN FLIGHT uses it, because the vault is only read at the start of a build.
   *
   * Returns whether the app now has a real database. Never throws.
   */
  /**
   * Apply the app's own migrations to the DURABLE database it will live on, right after a publish.
   *
   * Returns a user-facing sentence to append to the deploy result, or '' when there is nothing worth
   * saying. NEVER throws and never fails the deploy: the app is already live at this point, and a
   * migration problem must be reported, not converted into a failed publish.
   *
   * The safety decision is NOT made here — `planProductionMigration` owns it, and it refuses anything
   * that is not a documented forward-only apply verb. This method only carries out an already-approved
   * plan and reports honestly on what the commands really did.
   */
  private async migrateProductionDatabase(): Promise<string> {
    // The live database is whatever the app's own .env says, which is where the vault's DATABASE_URL
    // and any rescue/provisioning result all land — one source of truth, the same one the running app
    // will use. A sandbox-local URL is not a production database and is skipped by the planner.
    let envNow = '';
    try { envNow = await withTimeout(this.actuator.readFile(this.workspaceId, '.env'), 5_000, 'prod-migrate-env'); } catch { return ''; }
    const productionUrl = dotEnvValue(envNow, 'DATABASE_URL');
    if (!productionUrl || !isUserOwnedDatabaseUrl(productionUrl)) return '';

    let files: string[] = [];
    try { files = await this.actuator.listFiles(this.workspaceId); } catch { return ''; }
    let pkgRaw: string | undefined;
    try { pkgRaw = await this.actuator.readFile(this.workspaceId, 'package.json'); } catch { pkgRaw = undefined; }

    const decision = planProductionMigration({ plans: detectMigrationPlan(files, pkgRaw), productionUrl });
    // A refusal is only worth a sentence when the user can act on it. "This app has no migration tool"
    // is true but useless noise on a successful publish, so it stays silent.
    if (!decision.ok) return decision.reason === 'no-migrations' || decision.reason === 'no-database' ? '' : ` ${decision.message}`;

    this.events?.emit({ type: 'narration', agent: 'architect', text: `🗄️ ${decision.summary}`, ts: Date.now() });
    // No env override, and that is deliberate. The app's `.env` ALREADY holds this exact URL — that is
    // where it was read from a few lines above — so the migration tools pick it up on their own. The
    // alternative, prefixing the command with `DATABASE_URL=…`, would write the user's live database
    // password into `buildDiag.recordCommand`, which stores the raw command string UNREDACTED. That is
    // the same leak class as the plaintext `.env` display fixed earlier today; not worth re-opening to
    // save a line.
    let lastOutput = '';
    for (const command of decision.commands) {
      // Re-checked at the moment of execution, not only at planning time. The plan and the run are
      // separated by awaits, and this is the last line before a command touches live data.
      if (!isProductionSafeCommand(command)) return ' Your app\'s database setup was skipped as a precaution.';
      let exitCode = 1;
      try {
        const r = await withTimeout(this.actuator.runCommand(this.workspaceId, command), 180_000, 'prod-migrate');
        exitCode = typeof r?.exitCode === 'number' ? r.exitCode : 1;
        lastOutput = String(r?.stdout ?? '') + String(r?.stderr ?? '');
      } catch {
        return ' Your app is published, but its database tables could not be set up just now — it will not be able to save data until they are.';
      }
      const step = migrationOutcome(exitCode, lastOutput);
      if (step.outcome === 'failed') return ` ${step.message}`;
    }
    return ` ${migrationOutcome(0, lastOutput).message}`;
  }

  private async rescueDatabase(): Promise<boolean> {
    if (!this.onDatabaseUnavailable) return false;
    let env: Record<string, string> | null = null;
    try { env = await this.onDatabaseUnavailable(); } catch { env = null; }
    // No DATABASE_URL means nothing changed for a server-side app, so claiming a rescue would be the
    // nearly-true report this whole path exists to avoid.
    if (!env || !env.DATABASE_URL) return false;
    try {
      const existingEnv = await this.readDotEnvForMerge('env-read');
      if (!existingEnv.ok) return false;
      // Written LAST, so it wins over the sandbox-local URL merged moments earlier.
      const merged = mergeDotEnv(existingEnv.text, env);
      await this.actuator.writeFile(this.workspaceId, '.env', merged);
      try {
        let gi = '';
        try { gi = await withTimeout(this.actuator.readFile(this.workspaceId, '.gitignore'), 5_000, 'gi-read'); } catch { gi = ''; }
        const nextGi = gitignoreWithEnv(gi);
        if (nextGi !== gi) { await this.actuator.writeFile(this.workspaceId, '.gitignore', nextGi); try { this.onFileWrite?.('.gitignore', nextGi); } catch { /* best-effort */ } }
      } catch { /* gitignore hardening is best-effort */ }
      return true;
    } catch {
      return false;
    }
  }

  /**
   * POSTGRES-PROVIDER LOCK (LedgerLoop autopsy 2026-07-20). Applied to a `prisma/schema.prisma` write
   * BEFORE the config guards run. Two jobs:
   *   • learn intent: the FIRST time a schema targets postgresql, remember it (postgresIntended),
   *   • enforce it: once the app is known to target Postgres, a write that flips the datasource to sqlite
   *     is reverted to postgresql — killing the silent SQLite downgrade the builder does when it misreads
   *     a schema/connection error as "no database". The builder is nudged to fix the schema instead.
   * Runs BEFORE guardConfigContent so the reverted (postgres) content never triggers the sqlite enum-strip.
   * Only touches schema.prisma; a genuine sqlite app (never postgres) is untouched. Kill switch reuses
   * AGENTV3_SANDBOX_POSTGRES=off (the same DB-provisioning regime).
   */
  private applyPostgresProviderLock(path: string, content: string): string {
    if (!/(^|\/)schema\.prisma$/.test(path) || typeof content !== 'string') return content;
    if (!sandboxPostgresEnabled()) return content;
    // If Postgres died in the sandbox and could not be restarted, the lock RELEASES — forcing a dead DB
    // is an unwinnable loop (FleetOps autopsy). Let the SQLite fallback through so the app can still run.
    if (this.postgresConfirmedDead) return content;
    if (schemaTargetsPostgres(content)) { this.postgresIntended = true; return content; }
    if (this.postgresIntended && schemaTargetsSqlite(content)) {
      const { content: fixed, reverted } = revertSqliteToPostgres(content);
      if (reverted) {
        getWorkspaceMemory(this.workspaceId).recordAudit('postgres-lock: reverted a schema downgrade to sqlite back to postgresql');
        this.narrate('db.postgresLocked', {});
        return fixed;
      }
    }
    return content;
  }

  /**
   * The structured readiness verdict from the most recent `evaluate` run. Captured as a
   * side-effect so the mandatory end-of-build gate (assessBuildReadiness) can reuse the exact
   * same objective scan the agent uses — never a second, divergent implementation.
   */
  private lastReadiness: ReadinessReport | null = null;
  /**
   * Which files the app LOADS, as judged by the last `evaluate` (appReachability.ts). Read by the
   * route's incomplete-code heal so it never spends a model pass completing a file nothing imports
   * (autopsy e706e068: 22 calls on a stray hook). `null` until an evaluate has run.
   */
  private _lastReachability: ReachabilityVerdict | null = null;
  get lastReachability(): ReachabilityVerdict | null { return this._lastReachability; }

  /**
   * Run the real `evaluate` scan and return its structured readiness verdict (R2 §1.1).
   * Used by AgentRunner to make the quality gate MANDATORY: a build cannot be reported as a
   * clean success while `ready` is false (a build-breaker, secret leak, fake code, or an app
   * that cannot run). If the scan times out or throws, the report is UNASSESSED — not a perfect
   * score. Slowness is not evidence the app is finished, and it is not evidence it failed (TD-2).
   */
  async assessBuildReadiness(): Promise<ReadinessReport> {
    // A stale verdict from an earlier evaluate must not be returned when this scan does not finish.
    this.lastReadiness = null;
    try {
      // OVERALL TIMEOUT (audit P0-C): the readiness gate runs AFTER the last agent turn, so the
      // build's wall-clock deadline can no longer interrupt it. Without this bound a single stalled
      // file read here hangs a build whose app is ALREADY built, until the 12-min cap kills it as a
      // "failure". On timeout we return UNASSESSED — never a 100/100 the health card would call READY.
      return await withTimeout((async () => {
        // CRITICAL — seed the project graph from the REAL workspace before judging it.
        // The in-memory graph is otherwise populated ONLY by the indexing write-tools
        // (write_file / edit_file / apply_patch); files seeded by the actuator scaffold
        // or created via bash/npm — and the index.html entry — never enter the graph.
        // The architecture pass then flags their imports as "unresolved import" and
        // runnability claims "no index.html", both HARD blockers, so the gate falsely
        // reports a real, working build as NOT READY ("build did not complete").
        // Reading the actual file tree first makes the gate judge the app that exists.
        // (The seed now runs inside `evaluate` itself, so the model's own call is judged on the same
        // fresh graph — autopsy 4d538ca3.)
        // Named: the platform runs this evaluate, so what it heals (a dependency, a `.gitignore`) is its write, not the model's.
        await this.inPlatformPass('evaluate-heal', () => this.run({ id: '_readiness_gate', name: 'evaluate', input: {} } as ToolUse, 'architect'));
        const report = this.lastReadiness;
        if (!report) return unassessedReadinessReport();
        // AN UNTOUCHED SCAFFOLD IS NOT A FINISHED APP (autopsy 31dc61fd). Readiness measures CODE
        // HEALTH, and a pristine starter template is perfectly healthy — so this gate scored 100/100
        // on `<h1>Hello World</h1>` and the done signal told the model to stop and hand it over. The
        // model disbelieved us and kept building; the next one may not.
        //
        // Routed through `blockers` deliberately: `appIsDone` already refuses any report carrying
        // one, so the done signal, the weak checkpoint and every other reader inherit this at once
        // instead of each learning it separately. See stillTheStarterApp.ts.
        return await this._warnIfForgeSkipped(await this._warnIfShellSkipped(await this._warnIfActionsAreNotSeen(await this._blockIfRaceHasNoEndlessCourse(await this._blockIfStillTheStarterApp(report)))));
      })(), readinessTimeoutMs(), 'assessBuildReadiness');
    } catch {
      return unassessedReadinessReport();
    }
  }

  /**
   * Add the "still the starter template" blocker when the app's entry point has not been touched.
   *
   * Best-effort and fail-OPEN: a file we cannot read leaves the report exactly as it was. "We could
   * not look" is not "the app is a scaffold", and inventing a blocker from an unreadable file would
   * fail real builds on our own trouble — the same rule the timeout above already follows.
   */
  /**
   * This turn builds ONE Software Project Mode module, and a LATER module assembles the app, so the
   * starter entry is expected (ProjectPlan.ts `shellModuleFor`, autopsy 6a5fb04b). Set by the route.
   */
  private _starterExpected = false;
  setStarterExpected(on: boolean): void { this._starterExpected = on; }

  /**
   * Every path the BUILD wrote, across all lanes (the route's write set, golden pre-seed left out). This
   * dispatcher's own `_writtenPaths` never sees a sub-agent's writes, and the screens a build abandons are
   * usually a specialist's (Q-202, autopsy 3f959fde) — so the orphan hand-back asks the build, not the agent.
   */
  private _buildWrites: (() => Iterable<string>) | null = null;
  setBuildWrites(source: () => Iterable<string>): void { this._buildWrites = source; }

  /**
   * A race the user did not describe must stream NavBharatAI's endless course (endlessRaceCourse.ts). The write-time
   * note is said once and a builder could ignore it; this reads the workspace as it is NOW, across every lane, and
   * blocks readiness until the race streams a track — so "done" can never be said over a 300 m road (admin
   * 2026-11-19: "road/map bahut chota sa banta hai"). Fail-OPEN on its own trouble: a file we cannot read or list is
   * not evidence the road is short, and never invents a blocker.
   */
  private async _blockIfRaceHasNoEndlessCourse(report: ReadinessReport): Promise<ReadinessReport> {
    if (!this._endlessRaceCourse) return report;
    try {
      const listed = await withTimeout(this.actuator.listFiles(this.workspaceId), 5_000, 'race-course-list');
      const sources = listed.map((p) => p.replace(/^\.?\//, '')).filter((p) => /^src\/.+\.[tj]sx?$/i.test(p) && !p.includes('node_modules'));
      // Too many files to read them all: a partial read could miss the file that streams the course, so say nothing.
      if (sources.length > RACE_SCAN_MAX_FILES) return report;
      const files = new Map<string, string>();
      for (const p of sources) {
        try { files.set(p, await withTimeout(this.actuator.readFile(this.workspaceId, p), 5_000, 'race-course-read')); }
        catch { return report; }
      }
      const blocker = endlessRaceCourseBlocker(files);
      if (blocker) return { ...report, ready: false, blockers: [...report.blockers, blocker] };
    } catch { /* best-effort — never fail a build on this check's own trouble */ }
    return report;
  }

  /**
   * The game's own player body reads an action button and never plays a pose (actionVisibility.ts). A WARNING, not a
   * blocker: the game still plays, but the user sees a shot or a jump with a character standing still. Reads the
   * workspace as it is now, every lane's files; fail-open on its own trouble.
   */
  /**
   * A 3D game that builds its own renderer and never mounts the kit's shell (shellBypass.ts) — it loses the touch controls,
   * menus, HUD and music. A WARNING: the game may still run on a desktop. Fail-open on its own trouble.
   */
  /** Advisory: an object the builder was asked to make with the Forge has no Forge object (forgeForMissing.ts). Never blocks. */
  private async _warnIfForgeSkipped(report: ReadinessReport): Promise<ReadinessReport> {
    if (this._forgeSubjects.length === 0) return report;
    try {
      const listed = await withTimeout(this.actuator.listFiles(this.workspaceId), 5_000, 'forge-used-list');
      const objects = listed.map((p) => p.replace(/^\.?\//, '')).filter((p) => p.startsWith(OBJECTS_DIR) && /\.[tj]sx?$/.test(p));
      if (objects.length > RACE_SCAN_MAX_FILES) return report;
      const files = new Map<string, string>();
      for (const p of objects) {
        try { files.set(p, await withTimeout(this.actuator.readFile(this.workspaceId, p), 5_000, 'forge-used-read')); }
        catch { return report; } // an unreadable file is not evidence the Forge was skipped
      }
      const skipped = forgeNotUsedFor(this._forgeSubjects, files);
      if (skipped.length) return { ...report, warnings: [...report.warnings, forgeNotUsedWarning(skipped)] };
    } catch { /* best-effort — never fail a build on this check's own trouble */ }
    return report;
  }

  private async _warnIfShellSkipped(report: ReadinessReport): Promise<ReadinessReport> {
    try {
      const listed = await withTimeout(this.actuator.listFiles(this.workspaceId), 5_000, 'shell-bypass-list');
      const paths = listed.map((p) => p.replace(/^\.?\//, ''));
      if (!paths.includes('src/game/GameCanvas.tsx')) return report;
      const sources = paths.filter((p) => isGameOwnSource(p));
      if (sources.length > RACE_SCAN_MAX_FILES) return report;
      const index = new Map<string, ShellHalves>();
      for (const p of sources) {
        try { index.set(p, shellHalves(p, await withTimeout(this.actuator.readFile(this.workspaceId, p), 5_000, 'shell-bypass-read'))); }
        catch { return report; }
      }
      const finding = shellBypassFinding(index, true);
      if (finding) return { ...report, warnings: [...report.warnings, shellBypassWarning(finding)] };
    } catch { /* best-effort — never fail a build on this check's own trouble */ }
    return report;
  }

  private async _warnIfActionsAreNotSeen(report: ReadinessReport): Promise<ReadinessReport> {
    try {
      const listed = await withTimeout(this.actuator.listFiles(this.workspaceId), 5_000, 'action-pose-list');
      const paths = listed.map((p) => p.replace(/^\.?\//, ''));
      // Only a game is checked, and only its OWN files are read (kit files are never the game's body).
      if (!paths.some((p) => p.startsWith('src/game/'))) return report;
      const sources = paths.filter((p) => isGameOwnSource(p));
      if (sources.length > RACE_SCAN_MAX_FILES) return report;
      const index = new Map<string, ActionPoseHalves>();
      for (const p of sources) {
        try { index.set(p, actionPoseHalves(p, await withTimeout(this.actuator.readFile(this.workspaceId, p), 5_000, 'action-pose-read'))); }
        catch { return report; }
      }
      const finding = actionPoseFinding(index);
      if (finding) return { ...report, warnings: [...report.warnings, actionPoseWarning(finding)] };
    } catch { /* best-effort — never fail a build on this check's own trouble */ }
    return report;
  }

  private async _blockIfStillTheStarterApp(report: ReadinessReport): Promise<ReadinessReport> {
    // A module that does not own the entry leaves the starter in place by design — judging the whole
    // app here is what failed every Project Mode module before the shell (autopsy 6a5fb04b).
    if (this._starterExpected) return report;
    // The SAME question every render proof asks (`entryIsStillTheStarter`) — one answer, so the gate
    // and the proofs can never disagree about the same file again (autopsy 0d297b25).
    try {
      const starter = await entryIsStillTheStarter(
        (path) => withTimeout(this.actuator.readFile(this.workspaceId, path), 5_000, 'starter-entry-read'),
      );
      if (!starter) return report;
      const blocker = starterAppBlocker(STARTER_ENTRY_CONTENT);
      if (blocker) return { ...report, ready: false, blockers: [...report.blockers, blocker] };
    } catch { /* best-effort — never fail a build on this check's own trouble */ }
    return report;
  }

  /**
   * U-1 — run the project's OWN ESLint (+ Prettier) and return the lint-gate verdict (ESLint errors
   * block; warnings/formatting do not). Default-OFF gate: AgentRunner only calls this when the admin
   * enables AGENTV3_LINT_GATE. Best-effort + timeout-bounded: on no linter, an internal error, or a
   * slow run it returns a NON-blocking verdict so it can never fail a real build on its own trouble.
   */
  async assessLintGate(): Promise<LintGateVerdict> {
    const permissive: LintGateVerdict = { blocked: false, errorCount: 0, blockers: [], summary: 'Lint gate: not assessed.' };
    try {
      return await withTimeout((async () => {
        const files = await this.actuator.listFiles(this.workspaceId).catch(() => [] as string[]);
        let pkgRaw: string | undefined;
        try { pkgRaw = await this.actuator.readFile(this.workspaceId, 'package.json'); } catch { pkgRaw = undefined; }
        const plans = detectLinters(files, pkgRaw);
        if (!plans.length) return permissive; // no ESLint/Prettier configured → nothing to gate on
        const outcomes: LintOutcome[] = [];
        for (const plan of plans) {
          const { exitCode, stdout, stderr } = await this.actuator.runCommand(this.workspaceId, plan.command);
          outcomes.push(parseLintOutcome(plan, exitCode, stdout, stderr));
        }
        return lintGateVerdict(outcomes);
      })(), 45_000, 'assessLintGate');
    } catch {
      return { blocked: false, errorCount: 0, blockers: [], summary: 'Lint gate: not assessed (the check timed out or failed).', unassessed: true };
    }
  }

  /**
   * P-PIPE — run the project's dependency-health checks (OSV/CVE + strong-copyleft license) at BUILD-END and
   * return one advisory block for the build summary. ADVISORY-ONLY: never blocks a build. Best-effort +
   * timeout-bounded (parity with assessLintGate): on no package.json, an unreachable OSV API, an invalid
   * lockfile, or a slow scan it returns '' (clean) so it can never fail a real build on its own trouble.
   * AgentRunner only calls this when AGENTV3_DEPHEALTH_GATE is enabled.
   */
  async assessDependencyHealthGate(): Promise<string> {
    try {
      return await withTimeout((async () => {
        let vulnFindings = 0;
        let vulnSummary = '';
        let copyleftStrong = 0;
        let licenseSummary = '';

        // 1) CVE / OSV supply-chain scan (needs package.json; lockfile improves resolution).
        let pkgJson: string | undefined;
        try { pkgJson = await this.actuator.readFile(this.workspaceId, 'package.json'); } catch { pkgJson = undefined; }
        if (typeof pkgJson === 'string') {
          let lockJson: string | undefined;
          try { lockJson = await this.actuator.readFile(this.workspaceId, 'package-lock.json'); } catch { lockJson = undefined; }
          const deps = resolveDependencies(pkgJson, lockJson);
          const result = await scanVulnerabilities(deps);
          if (result.ok && result.findings.length > 0) {
            vulnFindings = result.findings.length;
            vulnSummary = vulnScanSummary(result);
          }
        }

        // 2) Strong-copyleft license classification (needs package-lock.json; pure, no network).
        let lockRaw: string | undefined;
        try { lockRaw = await this.actuator.readFile(this.workspaceId, 'package-lock.json'); } catch { lockRaw = undefined; }
        if (typeof lockRaw === 'string') {
          try {
            const analysis = analyzeAppDependencies(JSON.parse(lockRaw));
            if (analysis.hasCopyleftRisk) {
              copyleftStrong = analysis.copyleft.strong.length;
              licenseSummary = licenseAdvisorySummary(analysis);
            }
          } catch { /* invalid lockfile — skip the license half, never throw */ }
        }

        return dependencyHealthVerdict({ vulnFindings, vulnSummary, copyleftStrong, licenseSummary }).summary;
      })(), 45_000, 'assessDependencyHealthGate');
    } catch {
      return '';
    }
  }

  /**
   * P-PIPE — build-end PRETTIER advisory (default-OFF, AGENTV3_PRETTIER_GATE=on). Runs the project's own
   * `prettier --check` (only when prettier is configured) and returns a non-blocking advisory listing the
   * unformatted files, or '' when clean / not-configured / could-not-run. Timeout-bounded and fully guarded
   * (parity with assessLintGate / assessDependencyHealthGate): any trouble returns '' so it can never fail a
   * real build on its own account. AgentRunner only calls this when the gate is enabled.
   */
  async assessPrettierGate(): Promise<string> {
    try {
      return await withTimeout((async () => {
        const files = await this.actuator.listFiles(this.workspaceId).catch(() => [] as string[]);
        let pkgRaw: string | undefined;
        try { pkgRaw = await this.actuator.readFile(this.workspaceId, 'package.json'); } catch { pkgRaw = undefined; }
        const plan = detectLinters(files, pkgRaw).find((p) => p.tool === 'prettier');
        if (!plan) return ''; // prettier not configured → nothing to advise
        const { exitCode, stdout, stderr } = await this.actuator.runCommand(this.workspaceId, plan.command);
        return prettierAdvisory(prettierGateResult(exitCode, stdout, stderr));
      })(), 45_000, 'assessPrettierGate');
    } catch {
      return '';
    }
  }

  /**
   * Cap-4 injection — deterministically add a `/health` route to an Express server entry that lacks one, then
   * persist it through the SAME durable write path a normal write_file uses (sandbox + durable mirror +
   * graph/UI), so nothing downstream diverges. Returns a short honest note when it injected, '' otherwise
   * (no Express entry, already has a health route, or an ambiguous/multi-entry project — the pure injector
   * declines those). Best-effort + timeout-bounded — a read/write error degrades to '' and never fails a
   * build. AgentRunner only calls this when AGENTV3_OBSERVABILITY_INJECT is enabled.
   */
  /** HEAL-THEN-JUDGE (CLAUDE.md 50/50 law): wire orphaned page components into the app's react-router
   *  <Routes> BEFORE the readiness gate judges — so a page the builder created but forgot to route is
   *  made reachable and stops being an orphan blocker, rather than the gate merely REPORTING it. A real
   *  deterministic fix, additive-only + idempotent + a no-op on an ambiguous router (orphanPageWiring.ts),
   *  so it can never break a working router. Best-effort. Kill switch: AGENTV3_ORPHAN_PAGE_GUARD=off. */
  async healOrphanPages(): Promise<string> {
    if (envKillSwitch('AGENTV3_ORPHAN_PAGE_GUARD')) return '';
    try {
      return await withTimeout((async () => {
        const { files } = await collectWorkspaceFiles(this.actuator, this.workspaceId);
        const result = wireOrphanPages(files);
        if (result.wired.length === 0) return '';
        for (const [path, content] of Object.entries(result.files)) {
          if (files[path] === content) continue; // only the one router file actually changed
          await this.inPlatformPass('heal-orphan-pages', () => this.guardedWrite(path, content, { agent: 'architect', source: 'heal-orphan-pages', allowOverwrite: true }));
          try { this.state?.recordFileChange({ path, kind: 'modify' }, 'architect'); } catch { /* UI count is best-effort */ }
        }
        try { getWorkspaceMemory(this.workspaceId).recordAudit(`orphan-page wiring: routed ${result.wired.join(', ')}.`); } catch { /* audit best-effort */ }
        const names = result.wired.map((w) => (w.split(' ')[0].split('/').pop() || '').replace(/\.(?:t|j)sx$/, '')).filter(Boolean);
        return `🧭 Wired ${result.wired.length} page(s) into the router so they are actually reachable: ${names.join(', ')}.`;
      })(), 20_000, 'healOrphanPages');
    } catch {
      return '';
    }
  }

  /** HEAL-THEN-JUDGE (CLAUDE.md 50/50 law, SaaS-dashboard autopsy 2026-07-22): deterministically redact
   *  console.* statements that log a credential/token BEFORE the readiness gate judges — so a single
   *  `pii-in-logs` line (the gate's ONLY high-severity privacy/compliance class, a HARD block) stops
   *  failing an otherwise-complete app, rather than the gate merely blocking on it. A debug log that
   *  prints a password is never app logic, so stripping its arguments both removes the real leak AND
   *  clears the block — a real security fix, not a cosmetic patch. Provably non-breaking (single-line,
   *  statement-leading, paren-balanced calls only; anything ambiguous is left as an honest finding),
   *  idempotent, persisted through the same durable write path. Kill switch: AGENTV3_CRED_LOG_GUARD=off. */
  async healCredentialLogs(): Promise<string> {
    if (envKillSwitch('AGENTV3_CRED_LOG_GUARD')) return '';
    try {
      return await withTimeout((async () => {
        const { files } = await collectWorkspaceFiles(this.actuator, this.workspaceId);
        const result = redactCredentialLogs(files);
        if (result.redactions.length === 0) return '';
        for (const [path, content] of Object.entries(result.files)) {
          if (files[path] === content) continue; // only the files that actually changed
          await this.inPlatformPass('heal-credential-logs', () => this.guardedWrite(path, content, { agent: 'architect', source: 'heal-credential-logs', allowOverwrite: true }));
          try { this.state?.recordFileChange({ path, kind: 'modify' }, 'architect'); } catch { /* UI count is best-effort */ }
        }
        const changed = [...new Set(result.redactions.map((r) => r.file))];
        try { getWorkspaceMemory(this.workspaceId).recordAudit(`credential-log redaction: cleared ${result.redactions.length} leak(s) across ${changed.join(', ')}.`); } catch { /* audit best-effort */ }
        return `🔒 Redacted ${result.redactions.length} console log(s) that leaked a credential/token so nothing sensitive is printed to the browser console (${changed.length} file(s)).`;
      })(), 20_000, 'healCredentialLogs');
    } catch {
      return '';
    }
  }

  async injectObservability(): Promise<string> {
    try {
      return await withTimeout((async () => {
        const { files } = await collectWorkspaceFiles(this.actuator, this.workspaceId);
        const result = injectObservabilityFixes(files);
        if (!result) return '';
        await this.inPlatformPass('inject-observability', () => this.guardedWrite(result.path, result.newContent, { agent: 'architect', source: 'inject-observability', allowOverwrite: true }));
        try { this.state?.recordFileChange({ path: result.path, kind: 'modify' }, 'architect'); } catch { /* UI count is best-effort */ }
        const labels: Record<'request-logger' | 'health' | 'error-handler', string> = {
          'request-logger': 'a request logger',
          health: 'a /health route',
          'error-handler': 'an error handler',
        };
        const what = result.added.map((a) => labels[a]).join(' and ');
        try { getWorkspaceMemory(this.workspaceId).recordAudit(`observability: injected ${result.added.join(' + ')} (on ${result.appVar}) into ${result.path}.`); } catch { /* audit best-effort */ }
        return `🩺 Observability: added ${what} to ${result.path} so deploy/uptime probes and thrown errors are handled cleanly.`;
      })(), 20_000, 'injectObservability');
    } catch {
      return '';
    }
  }

  /**
   * Index the real workspace files into the project graph so a graph-based scan
   * (architecture / runnability) sees the actual app, not just files written via
   * the indexing tools. Best-effort: never throws, capped, skips heavy/generated
   * dirs. Already-indexed files are left untouched (write-tool facts win).
   */
  private async seedGraphFromWorkspace(): Promise<void> {
    try {
      const mem = getWorkspaceMemory(this.workspaceId);
      // ⚠️ A LISTING THAT THREW IS NOT AN EMPTY WORKSPACE (autopsy c6e4c6ff). This used to be
      // `.catch(() => [])`, which answered the same `[]` for both — harmless while the seeder only
      // ADDED, and a whole-graph wipe the moment it also removes. `null` carries the failure through
      // to `prunableGraphPaths`, which refuses it; the seeding half below treats it as empty exactly
      // as before, so the add path is byte-identical.
      const listed = await this.actuator.listFiles(this.workspaceId).catch(() => null);
      const tree = listed ?? [];
      // Code (for import resolution) + index.html (runnability/SEO) + key configs.
      const INDEXABLE = /\.(tsx?|jsx?|mjs|cjs|vue|svelte|astro|html?|css|scss|json)$/i;
      const indexable = (p: string): boolean => !isListPrunedPath(p) && INDEXABLE.test(p);
      const known = new Set(mem.graph().files);
      // THE GRAPH MUST MATCH THE DISK, HOWEVER A FILE LEFT IT (autopsy c6e4c6ff — a deleted
      // `src/routes/orders.ts` failed a rendering app on its own dead imports and made it free).
      // PR #3014 taught the graph about deletion along ONE road, a recognised single-file `rm`; a
      // directory delete, a rename, `git clean` and a delete inside an npm script all still left a
      // zombie. This is the same question asked where it is answerable for every road at once — the
      // real tree and the graph are both already in hand here, immediately before the gate judges.
      // PROPOSES ONLY: `reconcileDeletions` confirms each candidate with a direct sandbox read
      // before the graph forgets it, so this cannot narrow a gate on a listing's say-so.
      try {
        const stale = prunableGraphPaths([...known], listed, indexable);
        if (stale.length > 0) await this.reconcileDeletions(stale);
        else if (pruneWasRefused([...known], listed, indexable)) {
          this.state?.appendTerminal(pruneRefusedMessage());
        }
      } catch { /* reconciliation is best-effort — a failure leaves today's stale-but-safe graph */ }
      const allNew = tree.filter((p) => indexable(p) && !known.has(p));
      // Resolution only needs the PATH. Every listed source is a node, including ones past the read
      // cap and ones whose read timed out — otherwise an import of file 501+ is a false "unresolved".
      for (const p of allNew) mem.ensureGraphNode(p);
      const targets = allNew.slice(0, 500);
      // PARALLEL + per-file timeout (audit P0-C): reading up to 500 files one-at-a-time over the
      // sandbox cost 50-160s and could hang on a single stalled read. Read in bounded-concurrency
      // batches, each call capped at 5s, then index sequentially (graph mutation is synchronous).
      const reads = await mapWithConcurrency(targets, 12, async (p) => ({
        p,
        content: await withTimeout(this.actuator.readFile(this.workspaceId, p), 5_000, 'readFile').catch(() => ''),
      }));
      for (const { p, content } of reads) {
        // A timed-out or empty read stays a node (ensureGraphNode above). Content is indexed only
        // when we actually got it.
        if (typeof content === 'string' && content && content.length <= 250_000) mem.indexFile(p, content);
      }
    } catch { /* best-effort pre-seed — never blocks the gate */ }
  }

  /**
   * Self-heal the workspace scaffold using the configured framework template.
   * The actuator normally seeds a starter at workspace creation; this is the
   * safety net for when no package.json (or equivalent entry file) is present.
   * Called when the scaffold guard blocks a create-* command AND once at the start
   * of every agentic run (see ensureScaffoldOnce) — best-effort, never throws.
   *
   * NON-DESTRUCTIVE by file (NotesNest autopsy 2026-07-16): each template file is
   * written ONLY if that path is absent. The fallback-after-salvage workspace has
   * real generated src files but no package.json — blanket-writing the starter
   * would clobber the salvaged work with "Hello World".
   */
  private async ensureViteScaffold(): Promise<void> {
    const entryFile = this.frameworkEntryFile();
    try {
      await this.actuator.readFile(this.workspaceId, entryFile);
      return; // root already scaffolded — nothing to do
    } catch (err) {
      if (!isNotFoundError(err)) return; // transient read — do not treat the scaffold as missing
    }
    try {
      const registry = new TemplateRegistry();
      const frameworkId = this.framework ?? 'vite-react';
      const provider = (() => {
        try { return registry.getProvider(frameworkId); } catch { return new ViteReactProvider(); }
      })();
      // Q-008: a workspace in the strict-mode trial gets the strict tsconfig (strictTrial.ts).
      const files = applyStrictTrial(provider.getFiles([]), this.workspaceId);
      for (const [path, content] of Object.entries(files)) {
        try {
          await this.actuator.readFile(this.workspaceId, path);
          continue; // never clobber real (e.g. salvaged) work with the starter
        } catch (err) {
          if (!isNotFoundError(err)) continue; // transient — do not overwrite
        }
        // The platform's starter, not the model's work: written UNRECORDED on purpose, exactly as before
        // recordedWrites.ts, so the authorship gates never judge our template as the build's code.
        await this._rawActuator.writeFile(this.workspaceId, path, content).catch(() => {});
      }
    } catch {
      /* self-heal is best-effort; the redirect message still guides the agent */
    }
  }

  /**
   * ENDGAME REPAIR I/O (QuizArena autopsy 2026-07-17, Slice 1) — the bounded sandbox surface the
   * step-cap endgame uses to fix remaining compile errors WITHOUT agent round-trips: run tsc, read
   * the full project map, persist a repaired file (sandbox + durable mirror + graph/state, the same
   * side-effects a normal write_file performs, so nothing downstream diverges).
   */
  /** Framework id for prompt construction (endgame repair). */
  get frameworkId(): string {
    return this.framework ?? 'vite-react';
  }

  /**
   * WRITE-TIME PARSE GUARD (deep-test 2026-07-18). Returns a rejection message when writing `newContent`
   * to `path` would turn a previously-CLEAN (or new) source file into one that does NOT parse — the exact
   * recurring break (a DUPLICATE `handleExportCSV` declaration, an unwrapped JSX sibling, a missing `)`).
   * Returns null (allow) when the guard is off, the file isn't parseable source, the new content parses,
   * or the file was ALREADY broken (so a repair-in-progress is never blocked). Best-effort: if the parse
   * itself throws, allow the write (never block on the guard's own failure). Records a blocked-write audit.
   */
  /**
   * A ONE-FILE GAME IS CHECKED BEFORE THE EDIT IS KEPT (editIntegrity.ts): media byte-for-byte, inline scripts still parse,
   * the page still whole, and every new assets/media/ reference resolves. A refusal keeps the previous version on disk.
   * ONE method for both write doors (`write_file` via guardedWrite, and `edit_file`) — the edit door is the one a model
   * uses for a small change, so a guard on only one of them would have guarded the rare path and missed the common one.
   */
  private async refuseBrokenPageEdit(rel: string, before: string, after: string): Promise<void> {
    if (!isHtmlPage(rel)) return;
    const verdict = await htmlEditVerdict(rel, before, after, async () => new Set(await this.actuator.listFiles(this.workspaceId).catch(() => [] as string[])));
    if (verdict.ok) return;
    try { getWorkspaceMemory(this.workspaceId).recordAudit(`[BLOCKED-PAGE-EDIT] refused write to ${rel}: ${verdict.message.slice(0, 120)}`); } catch { /* audit best-effort */ }
    refuse(verdict.message);
  }

  /**
   * 🔴 ESBUILD ACCEPTS IT, THE PREVIEW DOES NOT (failedbr #1926, 2026-11-08 — "health detector"). `import { AuditLog }
   * from '../types'` (an interface, imported without `type`) beside `const AuditLog = () => …`: tsc and esbuild drop
   * the type import and compile it, the in-browser preview's Babel cannot know the import is only a type and throws
   * "Duplicate declaration", so the build ended RED on PREVIEW_COMPILE_DIVERGENCE after 25 minutes. The write-time guard
   * parsed with esbuild only. For a file the in-browser preview compiles, the preview's own Babel check now runs too —
   * refusing ONLY the duplicate-declaration class (Babel rejects other valid TypeScript, such as decorators, and those
   * must not block a write), and only when the old content did not already have it.
   */
  private previewDuplicateRejection(path: string, oldContent: string, newContent: string): string | null {
    if (!/\.(?:tsx?|jsx?)$/.test(path) || /\.d\.ts$/.test(path)) return null;
    if (!previewCompileApplicability(this.framework).applicable) return null;
    const first = (content: string) => checkPreviewCompiles({ [path]: content }).errors[0];
    const now = first(newContent);
    if (!now || !isDuplicateDeclarationError({ path, message: now.message })) return null;
    const before = oldContent ? first(oldContent) : undefined;
    if (before && isDuplicateDeclarationError({ path, message: before.message })) return null; // mid-removal: never trap it
    const name = /Duplicate declaration "([^"]+)"/.exec(now.message)?.[1];
    try { getWorkspaceMemory(this.workspaceId).recordError(`[BLOCKED-PREVIEW-DUPLICATE] refused write to ${path}: ${now.message.slice(0, 120)}`); } catch { /* audit best-effort */ }
    return `WRITE REJECTED — ${path} would not compile in the live preview: ${now.message.split('\n')[0]}. It was NOT saved. `
      + (name
        ? `"${name}" is declared in this file AND imported. If the import is only a type, write \`import type { ${name} }\` (or rename the import, e.g. \`import type { ${name} as ${name}Data }\`); otherwise rename the local declaration. `
        : 'A name is both imported and declared in this file; rename one of them, or import a type with `import type`. ')
      + 'TypeScript accepts this, but the in-browser preview\'s compiler does not, and the user would see a broken preview.';
  }

  private async parseGuardRejection(path: string, oldContent: string, newContent: string): Promise<string | null> {
    try {
      // Independent of the syntax parse guard (and of its kill switch): leftover apply-patch /
      // merge-conflict markers in config files the syntax gate skips (tsconfig / JSON / JSONC)
      // are refused here (BR1982). JS/TS, Markdown, and patch files are not. A tsconfig whose
      // prefix is parseable is healed earlier in guardConfigContent.
      if (writeConflictGuardEnabled()) {
        const conflict = conflictMarkerRefusal(path, newContent, oldContent, true);
        if (conflict) {
          try { getWorkspaceMemory(this.workspaceId).recordError(`[BLOCKED-CONFLICT-MARKUP] refused write that would leave markers in ${path}`); } catch { /* audit best-effort */ }
          return conflict;
        }
      }
      if (!writeParseGuardEnabled()) return null;
      const errNew = await firstSyntaxError(path, newContent);
      if (!errNew) return this.previewDuplicateRejection(path, oldContent, newContent);
      const errOld = await firstSyntaxError(path, oldContent);
      const rejection = parseGuardDecision(path, errOld, errNew, true, newContent);
      if (rejection) {
        try { getWorkspaceMemory(this.workspaceId).recordError(`[BLOCKED-SYNTAX] refused write that would break ${path}: ${errNew.message}`); } catch { /* audit best-effort */ }
      }
      return rejection;
    } catch { return null; /* never block a write on the guard's own failure */ }
  }

  endgameIo(): {
    runTsc: () => Promise<string>;
    readFiles: () => Promise<Record<string, string>>;
    writeFile: (path: string, content: string) => Promise<void>;
    removeFile: (path: string) => Promise<void>;
    installedExports: (names: string[]) => Promise<Record<string, string[]>>;
  } {
    return {
      // Q-115: ask the installed packages themselves which of these undefined names they export, so a
      // forgotten `import { Clock } from 'lucide-react'` can be restored on the package's own word.
      installedExports: async (names: string[]) => {
        const r = await this.actuator.runCommand(this.workspaceId, installedExportsCommand(names));
        return parseInstalledExports(`${r.stdout || ''}`);
      },
      runTsc: async () => {
        // Slice 4 — INCREMENTAL tsc: the .tsbuildinfo cache makes every peek after the first
        // ~0.3-0.8s instead of ~2s, so the 25-step trend checkpoint and the endgame re-verifies are
        // near-free. The cache lives in /tmp (ephemeral, never collected into the durable store).
        // Deliberately NOT `tsc --watch`: a watcher's log can be read mid-recompile and report a
        // STALE "clean" — a synchronous incremental run is always honest about the current tree.
        const r = await this.actuator.runCommand(
          this.workspaceId,
          // Robust tsc — the LOCAL binary (never `npx tsc`, which can hit the `tsc@2.0.4` squatter's
          // help page and never typecheck; build report 2026-07-21). See tscCommand.ts.
          robustTscCommand(`--noEmit --incremental --tsBuildInfoFile /tmp/agentv3-${this.tsBuildInfoId}.tsbuildinfo`, '2>&1 | head -80'),
        );
        return `${r.stdout || ''}\n${r.stderr || ''}`.trim();
      },
      readFiles: async () => (await collectWorkspaceFiles(this.actuator, this.workspaceId)).files,
      writeFile: async (path: string, content: string) => {
        // Named: the endgame / error-trend repair is AgentRunner's own step, not a tool call the model made (9c612cdb).
        await this.inPlatformPass('endgame-repair', () => this.actuator.writeFile(this.workspaceId, path, content));
        try { this.onFileWrite?.(path, content); } catch { /* durable mirror is best-effort */ }
        try { this.state?.recordFileChange({ path, kind: 'modify' }, 'architect'); } catch { /* UI count is best-effort */ }
      },
      removeFile: async (path: string) => {
        const p = String(path || '').replace(/\\/g, '/');
        if (!/^[A-Za-z0-9._/-]+$/.test(p) || p.split('/').includes('..')) {
          throw new Error(`refusing to remove ${path}`);
        }
        const rm = await this.actuator
          .runCommand(this.workspaceId, `rm -f -- '${p}'`)
          .catch(() => ({ exitCode: -1, stdout: '', stderr: '' }));
        if (rm.exitCode !== 0) throw new Error(`Could not remove created repair file ${p}.`);
        try { this.state?.recordFileChange({ path: p, kind: 'delete' }, 'architect'); } catch { /* UI count is best-effort */ }
        await this.reconcileDeletions([p]);
      },
    };
  }

  // PRE-FLIGHT SCAFFOLD (NotesNest autopsy 2026-07-16): both StudySync and NotesNest hit
  // "npm error enoent: no package.json" AFTER the fast-lane fallback — the full builder then
  // hand-wrote its own minimal package.json/tsconfig (drifted: a strict hand-made tsconfig cost
  // 6 wasted tsc-repair rounds on an unused variable). The self-heal above only ran when the
  // scaffold GUARD tripped, which a plain `npm install` never does. Now the FIRST tool call of a
  // run ensures the scaffold once (one readFile probe when already scaffolded — ~free).
  private scaffoldEnsured = false;
  /**
   * The same once-per-run scaffold guarantee, for a caller that must READ the workspace before any tool
   * runs — the fast lane plans against the listing, so the scaffold has to be there first (autopsy
   * b47c56d8). Idempotent with the first-tool-call path: whichever runs first does the work.
   */
  ensureFrameworkScaffold(): Promise<void> {
    return this.ensureScaffoldOnce();
  }
  private async ensureScaffoldOnce(): Promise<void> {
    if (this.scaffoldEnsured) return;
    this.scaffoldEnsured = true; // set first — a probe failure must not re-run this every call
    // Only when the FRAMEWORK is known (the real build dispatcher always passes it) — without it we
    // could seed the wrong starter into a workspace we know nothing about (and unit tests construct
    // bare dispatchers that must stay byte-for-byte unaffected).
    if (!this.framework) return;
    await this.ensureViteScaffold().catch(() => {});
  }

  /** Returns the canonical entry file to probe for an existing scaffold (framework-aware). */
  private frameworkEntryFile(): string {
    switch (this.framework) {
      case 'python-fastapi':
      case 'flask': return 'requirements.txt';
      case 'django': return 'manage.py';
      case 'static': return 'index.html';
      default: return 'package.json';
    }
  }

  // --- Background, serialized git checkpoints (OFF the build's critical path) ---------------------
  // A checkpoint is a History/restore convenience, NOT required for build correctness or the preview,
  // so it must never make the agent wait. Earlier each file write AWAITED `git add -A && git commit`;
  // that put git on the hot path and (pre-gitignore) cost ~45s/file → 18-min timeouts. Now writes
  // only SCHEDULE a checkpoint and return immediately. The scheduler is:
  //   • single-flight — at most ONE git op runs at a time (concurrent architect/frontend writes would
  //     otherwise race on git's index.lock and corrupt/fail the commit), and
  //   • coalescing — N rapid writes collapse into the next single commit (git add -A captures the
  //     whole tree anyway, so one commit still snapshots every file).
  // A flushCheckpoints() at build end awaits the last commit so the final state is captured before
  // the sandbox can be reaped.
  private _cpChain: Promise<void> = Promise.resolve();
  private _cpPending: string | null = null;

  /** One object's spec — the object_spec tool answers a whole list with one of these per object (Q-2335). */
  private async dispatchObjectSpec(wanted: string): Promise<string> {
    const known = findInCatalog(wanted);
    const spec = await resolveObjectSpec(wanted, {
      findInCatalog,
      cacheGet: memoryCache.get,
      cacheSet: memoryCache.set,
      // The FREE router namespace, which by construction never reaches Claude — so this stays
      // inside the weak-tier rule, and its leader is a zero-cost model. It never throws.
      ask: async (prompt, system) => {
        const r = await aiRouter.routeDetailed(prompt, [], 'navbharat', undefined, system);
        return r.ok ? r.content : null;
      },
    });
    const placement = known ? PLACEMENT[known.category] : undefined;
    // 🔴 A REVIEWED MODEL L3 ALREADY PREPARED OUTRANKS "HAND-MODEL IT" (autopsy 61279465, localModelNote.ts).
    let readyModel: string | null = null;
    try {
      const src = await this.actuator.readFile(this.workspaceId, ASSET_MODELS_PATH).catch(() => '');
      readyModel = readyModelFor(wanted, localModelSubjects(typeof src === 'string' ? src : ''));
    } catch { /* no local models: the spec stands as it is */ }
    const body = [
      readyModel ? localModelLead(readyModel) : '',
      gameLibraryObjectNote(wanted),
      renderSpec(spec, { builder: known?.builder }),
      placement
        ? '\n  HOW TO PLACE IT — ' + placement.headline + '\n'
          + placement.rules.map((r) => '  - ' + r).join('\n')
        : '',
      // An object the engine had to invent is worth PROMOTING into the permanent catalogue by
      // hand, where someone checks its numbers. The tool RESULT is the admin-visible record, so
      // the note rides it rather than needing plumbing the dispatcher does not have.
      spec.source === 'provider'
        ? '\n[OBJECT_SPEC_LEARNED] No catalogue entry for "' + wanted + '" — this spec was '
          + 'generated by the engine. Worth adding to objectCatalog.ts if it recurs.'
        : '',
    ].filter(Boolean).join('\n');
    return body;
  }

  /** Fire-and-forget: request a checkpoint with the latest message. NEVER blocks the caller. */
  private scheduleCheckpoint(message: string): void {
    if (!this.checkpointer) return;
    this._cpPending = message;
    this._cpChain = this._cpChain.then(() => this._runOneCheckpoint());
  }

  /** Runs one coalesced checkpoint: commits the LATEST pending message, then clears it. */
  private async _runOneCheckpoint(): Promise<void> {
    const message = this._cpPending;
    if (message === null) return; // already captured by an earlier link in the chain (coalesced)
    this._cpPending = null;
    try {
      const cp = await this.checkpointer!.checkpoint(message);
      if (cp) this.state?.addCheckpoint(cp);
    } catch {
      /* checkpointing never blocks or breaks a build */
    }
  }

  /** Await any in-flight/pending checkpoint — call once at build end so the final state is committed. */
  /**
   * Tell the sandbox a build is IN FLIGHT / finished, so the idle sweep never pauses a live one.
   *
   * Idle is measured from the last SANDBOX operation, and a long model call is not one — while the AI
   * is thinking nothing touches the sandbox, and that silence is indistinguishable from an abandoned
   * session. Without this, a short idle window pauses a sandbox mid-build: a broken app for a real
   * user, which no amount of saved compute is worth.
   *
   * Marked from the dispatcher because it is built once per build and already holds both the actuator
   * and the workspace. `endBuild` is called from the build's `finally`, so it runs however the build
   * ended; and the flag EXPIRES on its own besides, so a crash between the two can never leave a
   * sandbox alive for ever (which would cost more than the sweep saves).
   */
  markBuildActive(active: boolean): void {
    try { this.actuator.setBuildActive?.(this.workspaceId, active); } catch { /* never affects a build */ }
  }

  async flushCheckpoints(): Promise<void> {
    try { await this._cpChain; } catch { /* best-effort */ }
  }

  /**
   * Read the project's source files ONCE for the evaluate pass: a single listFiles
   * plus a single read per source file. Previously each evaluate dimension listed +
   * re-read the tree itself (~7 listings, each file read ~5×); sharing this snapshot
   * cuts that to one pass — much less sandbox I/O (faster + cheaper evaluate). Returns
   * the full file list too (for the name-only dimensions: hygiene, secret-leak).
   */
  /**
   * Detect the project's package manager from its ROOT lockfile (pnpm → yarn → bun → npm; undefined when
   * none present). Shared by the deploy-artifact + README generators so their commands match the project
   * instead of always assuming npm. Cheap best-effort probe; a read error just means "not present".
   */
  private async detectWorkspacePackageManager(): Promise<PackageManager | undefined> {
    const probes: Array<[string, PackageManager]> = [
      ['pnpm-lock.yaml', 'pnpm'], ['yarn.lock', 'yarn'],
      ['bun.lockb', 'bun'], ['bun.lock', 'bun'], ['package-lock.json', 'npm'],
    ];
    for (const [file, pm] of probes) {
      try { await this.actuator.readFile(this.workspaceId, file); return pm; } catch { /* absent */ }
    }
    return undefined;
  }

  /**
   * Go-live PR 13 wiring: file paths + package.json for the requirements analyzer. Bounded (10 s each),
   * never throws; null when the sandbox cannot answer. Read-only.
   */
  async projectSnapshot(): Promise<{ paths: string[]; packageJson: string | null } | null> {
    try {
      const files = await withTimeout(this.actuator.listFiles(this.workspaceId), 10_000, 'listFiles');
      const paths = files.filter((p) => !/(^|[\\/])(node_modules|dist|build|\.next|\.git)([\\/]|$)/i.test(p)).slice(0, 2000);
      const pkg = paths.some((p) => p.replace(/^\.?\//, '') === 'package.json')
        ? await withTimeout(this.actuator.readFile(this.workspaceId, 'package.json'), 10_000, 'readFile').catch(() => null)
        : null;
      return { paths, packageJson: pkg };
    } catch {
      return null;
    }
  }

  private async readEvalSnapshot(planSkip?: (files: string[]) => Promise<(path: string) => boolean>): Promise<{ files: string[]; sources: EvalSourceFile[] }> {
    const SOURCE = /\.(tsx?|jsx?|mjs|cjs|vue|svelte|astro|html?|py|rb|java|php|go)$/i;
    const SKIP_DIR = /(^|[\\/])(node_modules|dist|build|coverage|vendor|\.next|\.git)([\\/]|$)/i;
    let files: string[] = [];
    const sources: EvalSourceFile[] = [];
    try {
      // Bound the listing (15s) so a stalled sandbox can't hang the gate before any read starts.
      // NavBharatAI's own temporary files are never graded as the user's code (failedbr #2496: our asset proof's
      // 127.0.0.1 test server was reported as the app's "hardcoded localhost URL" and "hardcoded server port") —
      // dropped from the listing itself, so no reader of this snapshot ever sees one.
      files = (await withTimeout(this.actuator.listFiles(this.workspaceId), 15_000, 'listFiles')).filter((p) => !isPlatformScratchPath(p));
      // A folder the app does not build is decided BEFORE the 300-file cap (Q-3201): ~480 vendored reference files
      // used to crowd the real app out of the snapshot.
      let skip: (path: string) => boolean = () => false;
      if (planSkip) { try { skip = await planSkip(files); } catch { skip = () => false; } }
      const candidates = files.filter((p) => SOURCE.test(p) && !SKIP_DIR.test(p) && !skip(p)).slice(0, 300);
      // PARALLEL + per-file timeout (audit P0-C): 300 sequential reads after the app is already
      // built was the #1 "fully-built app dies at the readiness gate" cause. Read in bounded batches,
      // each capped at 5s; a slow/unreadable file is dropped, never breaks evaluate.
      const reads = await mapWithConcurrency(candidates, 12, async (p) => {
        try {
          const content = await withTimeout(this.actuator.readFile(this.workspaceId, p), 5_000, 'readFile');
          // THE THIRD CONSUMER OF THESE FILES, AND THE ONE NOBODY GUARDED (autopsy fd021c64).
          // This reads the SANDBOX directly — it is not the `read_file` tool, so nothing had
          // stripped our injected preview bridge before ~30 analysers judged it as the user's own
          // code. One real build was headlined `postmessage-wildcard-origin @ index.html:9`, which
          // is the mirror's own `postMessage(msg, '*')`. Strip at the funnel, not per analyser.
          return content.length > 200_000 ? null : { path: p, content: withoutPreviewBridge(p, content) };
        } catch {
          return null;
        }
      });
      for (const r of reads) if (r) sources.push(r);
    } catch {
      /* listing failed — degrade to an empty snapshot */
    }
    return { files, sources };
  }

  /**
   * Authenticity/completeness scan over the source snapshot (fake/incomplete code).
   * Synchronous over the shared snapshot — see readEvalSnapshot.
   */
  private collectAuthenticityIssues(sources: EvalSourceFile[]): AuthenticityIssue[] {
    const SOURCE_EXT = /\.(ts|tsx|js|jsx|py|vue|svelte|go|rb|java|php)$/i;
    const SKIP = /(^|[\\/])(node_modules|dist|build|coverage|vendor|\.next|\.git)([\\/]|$)|\.test\.|\.spec\.|__tests__/i;
    const issues: AuthenticityIssue[] = [];
    for (const { path, content } of sources) {
      if (!SOURCE_EXT.test(path) || SKIP.test(path)) continue;
      issues.push(...scanAuthenticity(path, content));
    }
    return issues;
  }

  /**
   * Best-effort accessibility (a11y) scan over the project's FRONT-END files.
   * Reads real markup via the actuator and runs scanAccessibility on each (only
   * .tsx/.jsx/.vue/.svelte/.html etc. carry a11y semantics). Wrapped so any
   * file-access error degrades gracefully to an empty issue list — the evaluate
   * tool still returns its other dimensions.
   */
  private collectAccessibilityIssues(sources: EvalSourceFile[]): AccessibilityIssue[] {
    const FRONTEND = /\.(tsx|jsx|vue|svelte|html?|astro)$/i;
    const SKIP = /(^|[\\/])(node_modules|dist|build|coverage|vendor|\.next|\.git)([\\/]|$)|\.test\.|\.spec\.|__tests__/i;
    const issues: AccessibilityIssue[] = [];
    for (const { path, content } of sources) {
      if (!FRONTEND.test(path) || SKIP.test(path)) continue;
      issues.push(...scanAccessibility(path, content));
    }
    return issues;
  }

  /**
   * Best-effort observability scan over the project's BACKEND files (Cap-4 advisory
   * half). Aggregated at the project level — the backend is detected once, then the
   * health-endpoint / error-handler / request-logging gaps are checked across all its
   * files. A static front-end SPA (no server) correctly yields zero findings. Wrapped
   * so any read error degrades to an empty list — never breaks evaluate.
   */
  private collectObservabilityIssues(sources: EvalSourceFile[]): ReturnType<typeof scanObservability> {
    try {
      const record: Record<string, string> = {};
      for (const { path, content } of sources) {
        if (typeof content === 'string') record[path] = content;
      }
      return scanObservability(record);
    } catch {
      return [];
    }
  }

  /**
   * Best-effort graceful-shutdown scan over the project's BACKEND files. Detects a long-lived HTTP server
   * that binds a port but never handles SIGTERM/SIGINT to drain in-flight requests before exit — the defect
   * that drops requests on every Cloud Run / k8s redeploy. Serverless and framework-managed runtimes are not
   * flagged. Wrapped so any read error degrades to an empty list — never breaks evaluate.
   */
  private collectGracefulShutdownIssues(sources: EvalSourceFile[]): ReturnType<typeof scanGracefulShutdown> {
    try {
      const record: Record<string, string> = {};
      for (const { path, content } of sources) {
        if (typeof content === 'string') record[path] = content;
      }
      return scanGracefulShutdown(record);
    } catch {
      return [];
    }
  }

  /**
   * Best-effort security-headers scan over the project's BACKEND files. Detects an Express/Koa server that
   * sets no core HTTP security headers (neither helmet() nor manual CSP/X-Frame-Options/HSTS/nosniff),
   * leaving served pages open to clickjacking/MIME-sniffing/XSS. Fastify/Nest/Hono are not false-flagged.
   * Wrapped so any read error degrades to an empty list — never breaks evaluate.
   */
  private collectSecurityHeaderIssues(sources: EvalSourceFile[]): ReturnType<typeof scanSecurityHeaders> {
    try {
      const record: Record<string, string> = {};
      for (const { path, content } of sources) {
        if (typeof content === 'string') record[path] = content;
      }
      return scanSecurityHeaders(record);
    } catch {
      return [];
    }
  }

  /**
   * Best-effort security-configuration scan over the project's source files
   * (insecure TLS verification, wildcard CORS). Bounded and wrapped so any
   * listing/read failure degrades to no issues — never breaks evaluate.
   */
  private collectSriIssues(sources: EvalSourceFile[]): ReturnType<typeof scanProjectSri> {
    try {
      const record: Record<string, string> = {};
      for (const { path, content } of sources) {
        if (typeof content === 'string') record[path] = content;
      }
      return scanProjectSri(record);
    } catch {
      return [];
    }
  }

  /**
   * Best-effort CSP-meta pass: a STATIC SPA (no server) that loads a third-party
   * `<script src="https://…">` with no `<meta http-equiv="Content-Security-Policy">`.
   * Advisory (lowers score, never blocks). Any failure degrades to no issues.
   */
  private collectCspIssues(sources: EvalSourceFile[]): ReturnType<typeof scanProjectCsp> {
    try {
      const record: Record<string, string> = {};
      for (const { path, content } of sources) {
        if (typeof content === 'string') record[path] = content;
      }
      return scanProjectCsp(record);
    } catch {
      return [];
    }
  }

  /**
   * Best-effort comment-language pass: Hindi/Devanagari in CODE COMMENTS (a NavBharatAI
   * professional-English-comments standard violation). Hindi UI strings are never flagged.
   * Advisory (lowers score, never blocks). Any failure degrades to no issues.
   */
  private collectCommentLanguageIssues(sources: EvalSourceFile[]): ReturnType<typeof scanProjectCommentLanguage> {
    try {
      const record: Record<string, string> = {};
      for (const { path, content } of sources) {
        if (typeof content === 'string') record[path] = content;
      }
      return scanProjectCommentLanguage(record);
    } catch {
      return [];
    }
  }

  /**
   * Best-effort upload-validation pass: a multer file-upload endpoint with no fileFilter / MIME check
   * (accepts ANY file type — a path to stored-XSS / malware hosting). Advisory (lowers score, never
   * blocks). Any failure degrades to no issues.
   */
  private collectUploadValidationIssues(sources: EvalSourceFile[]): ReturnType<typeof scanProjectUploadValidation> {
    try {
      const record: Record<string, string> = {};
      for (const { path, content } of sources) {
        if (typeof content === 'string') record[path] = content;
      }
      return scanProjectUploadValidation(record);
    } catch {
      return [];
    }
  }

  private collectSecurityConfigIssues(sources: EvalSourceFile[]): SecConfigIssue[] {
    const CODE = /\.(ts|tsx|js|jsx|mjs|cjs)$/i;
    const SKIP = /(^|[\\/])(node_modules|dist|build|coverage|vendor|\.next|\.git)([\\/]|$)|\.test\.|\.spec\.|__tests__/i;
    const issues: SecConfigIssue[] = [];
    for (const { path, content } of sources) {
      if (!CODE.test(path) || SKIP.test(path)) continue;
      issues.push(...scanSecurityConfig(path, content));
    }
    // Project-wide rules (a rate limiter usually lives in a different file from the routes it guards).
    issues.push(...scanProjectSecurityConfig(sources.filter((f) => typeof f.content === 'string') as Array<{ path: string; content: string }>));
    return issues;
  }

  /**
   * Best-effort scan for hardcoded localhost URLs across the project's source
   * files (env-var fallbacks are excluded by the analyser). Bounded and wrapped.
   */
  private collectHardcodedUrlIssues(sources: EvalSourceFile[]): HardcodedUrlIssue[] {
    const CODE = /\.(ts|tsx|js|jsx|mjs|cjs|vue|svelte)$/i;
    const SKIP = /(^|[\\/])(node_modules|dist|build|coverage|vendor|\.next|\.git)([\\/]|$)|\.test\.|\.spec\.|__tests__/i;
    const issues: HardcodedUrlIssue[] = [];
    for (const { path, content } of sources) {
      if (!CODE.test(path) || SKIP.test(path)) continue;
      issues.push(...scanHardcodedUrls(path, content));
    }
    return issues;
  }

  /**
   * Deployment readiness (Section I #11 v2): a server bound to a hardcoded port
   * instead of process.env.PORT — managed hosts (Cloud Run/Heroku/Render) inject
   * PORT and route only to it, so a literal port means no traffic ever reaches the
   * app. Env-var fallbacks are excluded by the analyser. Bounded and wrapped.
   */
  private collectPortBindingIssues(sources: EvalSourceFile[]): PortBindingIssue[] {
    const CODE = /\.(ts|tsx|js|jsx|mjs|cjs)$/i;
    const SKIP = /(^|[\\/])(node_modules|dist|build|coverage|vendor|\.next|\.git)([\\/]|$)|\.test\.|\.spec\.|__tests__/i;
    const issues: PortBindingIssue[] = [];
    for (const { path, content } of sources) {
      if (!CODE.test(path) || SKIP.test(path)) continue;
      issues.push(...scanPortBinding(path, content));
    }
    return issues;
  }

  /**
   * Frontend runtime readiness (Section I #5): non-VITE_ import.meta.env references are
   * undefined in the browser. The caller skips this when vite config customises
   * envPrefix. Bounded and wrapped.
   */
  private collectViteEnvIssues(sources: EvalSourceFile[]): ViteEnvIssue[] {
    const CODE = /\.(ts|tsx|js|jsx|mjs|cjs|vue|svelte)$/i;
    const SKIP = /(^|[\\/])(node_modules|dist|build|coverage|vendor|\.next|\.git)([\\/]|$)|\.test\.|\.spec\.|__tests__/i;
    const issues: ViteEnvIssue[] = [];
    for (const { path, content } of sources) {
      if (!CODE.test(path) || SKIP.test(path)) continue;
      issues.push(...scanViteEnvExposure(path, content));
    }
    return issues;
  }

  /**
   * Correctness (Section I #6): `forEach(async …)` does not await — the loop races and
   * rejections are swallowed. Bounded and wrapped.
   */
  private collectAsyncPatternIssues(sources: EvalSourceFile[]): AsyncPatternIssue[] {
    const CODE = /\.(ts|tsx|js|jsx|mjs|cjs)$/i;
    const SKIP = /(^|[\\/])(node_modules|dist|build|coverage|vendor|\.next|\.git)([\\/]|$)|\.test\.|\.spec\.|__tests__/i;
    const issues: AsyncPatternIssue[] = [];
    for (const { path, content } of sources) {
      if (!CODE.test(path) || SKIP.test(path)) continue;
      issues.push(...scanAsyncPatterns(path, content));
    }
    return issues;
  }

  /**
   * Best-effort scan for an error-boundary signal across the project's FRONT-END
   * files. Returns true as soon as one is found; any listing/read failure degrades
   * to false (which, combined with a real component count, surfaces the gap).
   */
  private collectHasErrorBoundary(sources: EvalSourceFile[]): boolean {
    const FRONTEND = /\.(tsx|jsx)$/i;
    const SKIP = /(^|[\\/])(node_modules|dist|build|coverage|vendor|\.next|\.git)([\\/]|$)|\.test\.|\.spec\.|__tests__/i;
    for (const { path, content } of sources) {
      if (!FRONTEND.test(path) || SKIP.test(path)) continue;
      if (hasErrorBoundarySignal(content) || isNextErrorBoundaryFile(path, content)) return true;
    }
    return false;
  }

  /**
   * Files that are NAMED like an error boundary but implement none. See looksLikeBrokenErrorBoundary:
   * without this, such a file produces "React app has no error boundary", which invites a repair pass to
   * ADD one beside the broken one — the duplicate-ErrorBoundary failure this repo has already paid for
   * twice.
   */
  private collectBrokenErrorBoundaries(sources: EvalSourceFile[]): string[] {
    const FRONTEND = /\.(tsx|jsx)$/i;
    const SKIP = /(^|[\\/])(node_modules|dist|build|coverage|vendor|\.next|\.git)([\\/]|$)|\.test\.|\.spec\.|__tests__/i;
    const out: string[] = [];
    for (const { path, content } of sources) {
      if (!FRONTEND.test(path) || SKIP.test(path)) continue;
      if (looksLikeBrokenErrorBoundary(path, content)) out.push(path);
    }
    return out;
  }

  /**
   * Best-effort trust/safety/compliance scan (Layer 77 "Bharosa") over the
   * project's source files. Combines file-local privacy defects (PII in logs,
   * sensitive values in browser storage, cookies without SameSite, personal data
   * over plain http) with two PROJECT-LEVEL rules that need whole-project context:
   *   • the app collects personal data but ships NO privacy policy, and
   *   • a third-party tracker runs with NO cookie-consent surface.
   * Wrapped so any file-access error degrades to a clean compliance report — the
   * evaluate tool still returns its other dimensions and an honest certificate.
   */
  private collectComplianceIssues(sources: EvalSourceFile[]): ComplianceIssue[] {
    const CODE = /\.(tsx?|jsx?|vue|svelte|astro|html?|mjs|cjs)$/i;
    const SKIP = /(^|[\\/])(node_modules|dist|build|coverage|vendor|\.next|\.git)([\\/]|$)|\.test\.|\.spec\.|__tests__/i;
    const issues: ComplianceIssue[] = [];
    let collectsPii = false;
    let hasPrivacyPolicy = false;
    let hasTracker = false;
    let hasConsentUI = false;
    let trackerFile = '';
    for (const { path: p, content } of sources) {
      if (!CODE.test(p) || SKIP.test(p)) continue;
      issues.push(...scanCompliance(p, content));
      if (detectsPiiCollection(content)) collectsPii = true;
      if (!hasPrivacyPolicy && looksLikePrivacyPolicy(p, content)) hasPrivacyPolicy = true;
      if (detectsTracker(content)) { hasTracker = true; if (!trackerFile) trackerFile = p; }
      if (detectsConsentUI(content)) hasConsentUI = true;
    }
    // Project-level rule: collecting personal data with no privacy policy matters for a
    // PUBLIC launch (DPDP/GDPR) — but it is ADVISORY, not a readiness blocker.
    // ROOT-CAUSE FIX (2026-07-04, from a real blocked build): virtually every CRUD app has a
    // name/phone/email form, so as a `high` this rule hard-blocked a huge class of complete,
    // working apps (a Hospital-OPD demo the user explicitly asked for was scored 0/100). The
    // user never asked for a privacy-policy page; refusing READY for omitting an unrequested
    // page is a wrong verdict. Medium = surfaced honestly in the report, never a blocker.
    if (collectsPii && !hasPrivacyPolicy) {
      issues.push({ file: '(project)', line: 0, kind: 'missing-privacy-policy', severity: 'medium',
        // failedbr #2337 (00f57957): a weak model read "add one" as an order — after the done signal, a sniper game nobody
        // asked to publish grew a PrivacyPolicy page and store metadata until the user pressed Stop. It is advice for a
        // public launch: the user is told; nothing is built for it unless they asked for it.
        snippet: 'ADVISORY — App collects personal data (forms/inputs) but ships no privacy policy. Mention this to the user for a public launch; do NOT build a privacy page or store metadata unless the user asked for one.' });
    }
    // Project-level rule: a tracker without a consent surface drops cookies
    // before consent — a GDPR/ePrivacy violation in the EU.
    if (hasTracker && !hasConsentUI) {
      issues.push({ file: trackerFile || '(project)', line: 0, kind: 'tracker-without-consent', severity: 'medium',
        snippet: 'Third-party tracker/analytics loads with no cookie-consent surface.' });
    }
    return issues;
  }

  /**
   * Best-effort dependency-consistency report over the project graph vs the root
   * package.json. Collects the EXTERNAL imports from the graph (specifiers that
   * do not resolve to a local file — i.e. not relative and not a known module),
   * reads package.json via the actuator, and runs analyzeDependencies. Wrapped so
   * any graph/file-access error degrades gracefully — the evaluate tool still
   * returns its architecture + security + authenticity result.
   */
  private async collectDependencyIssues(): Promise<DependencyIssue[]> {
    try {
      const graph = getWorkspaceMemory(this.workspaceId).graph();
      const files = new Set(graph.files);
      const external = new Set<string>();
      // OUR starter e2e suite imports @playwright/test, and the user is told to install it when they run
      // the suite (E2E_SCAFFOLDED). It is not the app's dependency: counting it took one build's
      // confidence to 35% "Low" (autopsy de3bb2bb). DependencyAutoFix has excluded it since 7d79254b.
      const ours = await this.platformE2eFiles([...files]);
      for (const [file, specs] of Object.entries(graph.imports)) {
        if (ours.has(file)) continue;
        for (const spec of specs) {
          // External = not a resolvable local import. Relative specs resolve via
          // resolveLocalImport; everything else (bare/scoped/alias) is external
          // and analyzeDependencies decides if it is a real npm package.
          if (spec.startsWith('.')) {
            if (resolveLocalImport(file, spec, files)) continue;
            // An unresolved relative import is a local defect (architecture's job),
            // not an npm dependency — skip it here.
            continue;
          }
          // 🔴 A BARE IMPORT THAT IS A PROJECT FILE IS NOT A PACKAGE (failedbr #1615, 2026-11-20). With the starter's
          // `baseUrl: "src"` (mirrored into Vite), `import … from 'types'` IS `src/types.ts` — tsc and Vite both resolve
          // it — yet it was sent to the package check and became the readiness BLOCKER "2 package(s) the app loads are
          // not installed: types, lib". `resolveLocalImport` accepts a bare specifier only when a real project file
          // matches, so `react` / `lodash` stay external exactly as before (ArchitectureAnalysis f04421ef).
          if (resolveLocalImport(file, spec, files)) continue;
          external.add(spec);
        }
      }
      let pkg: string | null = null;
      try {
        pkg = await this.actuator.readFile(this.workspaceId, 'package.json');
      } catch {
        pkg = null; // no manifest reachable — analyzeDependencies returns []
      }
      const configFiles: Record<string, string> = {};
      await Promise.all([...files].filter((path) => /(^|\/)angular\.json$/.test(path) && isAppAnalysisPath(path)).map(async (path) => {
        try { configFiles[path] = await this.actuator.readFile(this.workspaceId, path); } catch { /* unavailable config cannot prove use */ }
      }));
      return analyzeDependencies([...external], pkg, configFiles);
    } catch {
      // Any failure: return no issues so evaluate's other sections stand.
      return [];
    }
  }

  /**
   * Best-effort environment-variable completeness report over the project's source
   * vs its `.env.example`. Collects every `process.env.X` / `import.meta.env.X`
   * reference from real source, reads `.env.example` (falling back to `.env`), and
   * runs analyzeEnvVars. Wrapped so any file-access error degrades gracefully — the
   * evaluate tool still returns its architecture + security + authenticity +
   * dependency result. A missing/undocumented env var is the classic "your app won't
   * run for the user" defect: the code needs it but the user is never told to set it.
   */
  /**
   * Extract every `process.env.X` / `import.meta.env.X` reference from the source
   * snapshot. Synchronous over the shared snapshot. Used by the env-var evaluate
   * pass and the `generate_env_example` tool.
   */
  private collectEnvRefs(sources: EvalSourceFile[]): string[] {
    const SOURCE_EXT = /\.(ts|tsx|js|jsx|py|vue|svelte|go|rb|java|php)$/i;
    const SKIP = /(^|[\\/])(node_modules|dist|build|coverage|vendor|\.next|\.git)([\\/]|$)|\.test\.|\.spec\.|__tests__/i;
    const refs = new Set<string>();
    for (const { path, content } of sources) {
      if (!SOURCE_EXT.test(path) || SKIP.test(path)) continue;
      // Our own playwright.config.ts reads E2E_BASE_URL for the suite WE added — not a key the app needs.
      if (isPlatformE2eScaffold(path, content)) continue;
      for (const name of extractEnvRefs(path, content)) refs.add(name);
    }
    return [...refs];
  }

  /** The files of the starter e2e suite NavBharatAI wrote (read by marker, never by path alone). */
  private async platformE2eFiles(paths: readonly string[]): Promise<Set<string>> {
    const out = new Set<string>();
    for (const p of paths) {
      if (!/^playwright\.config\.[cm]?[jt]s$|^e2e\//i.test(p)) continue;
      try {
        const c = await this.actuator.readFile(this.workspaceId, p);
        if (typeof c === 'string' && isPlatformE2eScaffold(p, c)) out.add(p);
      } catch { /* unreadable ⇒ counted, as before */ }
    }
    return out;
  }

  private async collectEnvVarIssues(sources: EvalSourceFile[]): Promise<EnvVarIssue[]> {
    try {
      const refs = new Set<string>(this.collectEnvRefs(sources));
      let envExample: string | null = null;
      try {
        envExample = await this.actuator.readFile(this.workspaceId, '.env.example');
      } catch {
        try {
          envExample = await this.actuator.readFile(this.workspaceId, '.env');
        } catch {
          envExample = null; // no env file reachable — every referenced var is undocumented
        }
      }
      return analyzeEnvVars([...refs], parseEnvKeys(envExample));
    } catch {
      // Any failure: return no issues so evaluate's other sections stand.
      return [];
    }
  }

  /**
   * Every file this build has read, with its last-seen content — the basis for the repeated-read
   * nudge. Per dispatcher, so it lives exactly as long as one build and never leaks across users.
   * Content is held rather than hashed: the bodies are already in memory on the way past, and an exact
   * comparison cannot produce a false "unchanged" the way a truncated hash could.
   */
  /**
   * How many durable writes this build has made. Only ever compared against itself — an absolute
   * value means nothing, a difference of zero means "nothing moved". See `onFileWrite`.
   */
  private _writeSeq = 0;

  /**
   * How many STOP-level read-loop notices this build has issued. Monotonic; see `readLoopStops`.
   * A BOX, so a sub-agent can count into its parent's (autopsy ea07382a: a frontend sub-agent was
   * told STOP three times and the report said "No read reached the no-progress limit").
   */
  private _readLoopStops: { n: number } = { n: 0 };
  /** Edits per file in this dispatcher's run — see repeatedEdits.ts (autopsy ce115e1f). A full write resets it. */
  private readonly _editsPerFile = new Map<string, number>();
  /** This agent's own shell commands, for the bash half of the loop breaker (never shared: a sub-agent starts fresh). */
  private _ownCommands = new Map<string, { output: string; writeSeq: number; stalls: number }>();

  private _readLedger: ReadLedger = new Map();
  /** THIS agent's own reads — never shared, because it answers "what is in MY context?". See read_file. */
  private readonly _ownReads: ReadLedger = new Map();

  /**
   * Read counts for the build report, per FILE. Exposed so the route can NAME the waste, not only
   * nudge it. A ranged read is keyed `path#Lfrom-to` in the ledger (see read_file); it is folded back
   * into its file here, so the report counts files, not slices.
   */
  readLedgerCounts(): Map<string, number> {
    const out = new Map<string, number>();
    for (const [key, r] of this._readLedger) {
      const path = readLedgerPath(key);
      out.set(path, (out.get(path) ?? 0) + r.count);
    }
    return out;
  }

  /**
   * Per file, how many reads returned exactly what an earlier read of the same path and range had
   * already returned — the only reads `REPEATED_READS` may honestly call wasted.
   */
  readLedgerUnchangedRereads(): Map<string, number> {
    const out = new Map<string, number>();
    for (const [key, r] of this._readLedger) {
      const path = readLedgerPath(key);
      out.set(path, (out.get(path) ?? 0) + (r.unchangedRereads ?? 0));
    }
    return out;
  }

  /**
   * How many times this build had to tell the model to STOP re-reading (see repeatedReads.ts).
   *
   * Reported, not just acted on — the escalation is a behavioural fix, and a behavioural fix nobody
   * measures is a hope. A build showing stops AND a still-high re-read count is the escalation being
   * ignored, which is a different problem from the one it was built for and must be legible as such.
   */
  readLoopStops(): number {
    return this._readLoopStops.n;
  }

  /** The LIVE stop counter, for a child dispatcher to count into — the sibling of `sharedReadLedger`. */
  sharedReadLoopStops(): { n: number } {
    return this._readLoopStops;
  }

  /** Count this child's STOP notices in the parent's number. Called once at spawn. */
  shareReadLoopStops(box: { n: number }): void {
    if (box && typeof box.n === 'number') this._readLoopStops = box;
  }

  /**
   * Stylesheet rewrites whose dropped design-kit rules were kept (kitRestore.ts, autopsy e725e002).
   * A BOX, like `_readLoopStops`, so a sub-agent's rewrite — the frontend agent usually writes the
   * stylesheet — is counted in the parent's report rather than lost with the child.
   */
  private _kitKept: KitKeptTally = { writes: 0, classes: [] };

  /** The build's design-kit keep tally, for the report. */
  kitKeptTally(): KitKeptTally {
    return this._kitKept;
  }

  /** The LIVE tally, for a child dispatcher to count into. */
  sharedKitKept(): KitKeptTally {
    return this._kitKept;
  }

  /** Count this child's kept rules in the parent's tally. Called once at spawn. */
  shareKitKept(box: KitKeptTally): void {
    if (box && typeof box.writes === 'number' && Array.isArray(box.classes)) this._kitKept = box;
  }

  /**
   * THE PREVENTION HALF OF THE KIT RESTORE (autopsy e725e002). A wholesale rewrite of a stylesheet that
   * carried the design kit keeps the kit rules it dropped without restyling — at the write door, so the
   * kit is never lost rather than repaired after the build. Pure decision in `keepKitOnRewrite`; this
   * only records it. Never throws: a guard failure writes the model's content exactly as sent.
   */
  private keepDesignKit(path: string, content: string, existingContent: string): { content: string; note: string } {
    // Q-2316: a rewrite of the Vite mount that drops the style floor's import keeps it (both write doors pass here).
    try { content = keepAutoStyleImport(path, existingContent, content) ?? content; } catch { /* keep best-effort */ }
    try {
      const keep = keepKitOnRewrite(path, existingContent, content);
      if (!keep) return { content, note: '' };
      this._kitKept.writes++;
      for (const c of keep.kept) if (!this._kitKept.classes.includes(c)) this._kitKept.classes.push(c);
      try {
        getWorkspaceMemory(this.workspaceId).recordAudit(`[KIT-KEEP] ${path}: kept ${keep.kept.length} design-kit class rule(s) the rewrite dropped`);
      } catch { /* audit best-effort */ }
      return { content: keep.content, note: kitKeepToolNote(path, keep) };
    } catch {
      return { content, note: '' };
    }
  }

  /**
   * Stale copies of a module removed because they would have run INSTEAD of the file the build wrote
   * (shadowTwin.ts, autopsy e725e002). A BOX like `_kitKept`: the composition root arms it with the set
   * of files this build wrote, and sub-agents share it.
   */
  private _shadowTwins: ShadowTwinTally = { removed: [] };
  /** The sandbox listing, read once per dispatcher and kept current by our own writes and removals. */
  private _twinTree: Set<string> | null | undefined;

  shadowTwinTally(): ShadowTwinTally {
    return this._shadowTwins;
  }

  /** The LIVE tally, for a child dispatcher to share. */
  sharedShadowTwins(): ShadowTwinTally {
    return this._shadowTwins;
  }

  /** Called once at spawn: this child's removals reach the parent's report and store. */
  shareShadowTwins(box: ShadowTwinTally): void {
    if (box && Array.isArray(box.removed)) this._shadowTwins = box;
  }

  /** Arm the guard. Without `authored` nothing is ever removed (unknown means keep). */
  armShadowTwins(authored: () => Iterable<string>): void {
    if (typeof authored === 'function') this._shadowTwins.authored = authored;
  }

  /**
   * After a module is written: remove any same-named file that the dev server would load INSTEAD of
   * it and that this build did not write (autopsy e725e002 — a resumed sandbox's unsaved `.js` copies
   * shadowed every `.tsx` the build wrote). Returns the note for the tool result. Never throws.
   */
  private async removeShadowTwins(path: string, agent: AgentRole): Promise<string> {
    try {
      const authoredGetter = this._shadowTwins.authored;
      if (!authoredGetter || !shadowTwinEnabled()) return '';
      if (!/\.m?[jt]sx?$/i.test(path)) return ''; // only a module can be shadowed; skip the listing otherwise
      if (this._twinTree === undefined) {
        const listed = await this.actuator.listFiles(this.workspaceId).catch(() => null);
        this._twinTree = listed ? new Set(listed) : null;
      }
      const tree = this._twinTree;
      if (!tree) return '';
      tree.add(path);
      const twins = shadowingTwins(path, tree, new Set(authoredGetter())).filter(removablePath);
      if (twins.length === 0) {
        // Nothing is stale — but a twin this build (or the platform's seed) owns can still shadow the new file.
        // Deleting it is wrong (it is someone's module); staying silent leaves the new file unloaded.
        return shadowKeptToolNote(path, shadowingTwins(path, tree, new Set()));
      }
      const deletable: string[] = [];
      for (const twin of twins) {
        try { this.assertWritable(twin); deletable.push(twin); }
        catch { /* protected — do not delete */ }
      }
      if (deletable.length === 0) return '';
      await this.actuator
        .runCommand(this.workspaceId, `rm -f ${deletable.map((t) => `'${t}'`).join(' ')}`)
        .catch(() => null);
      const gone: string[] = [];
      for (const twin of deletable) {
        let stillThere = false;
        try { await this.actuator.readFile(this.workspaceId, twin); stillThere = true; } catch { stillThere = false; }
        if (stillThere) continue;
        tree.delete(twin);
        try { getWorkspaceMemory(this.workspaceId).removeFile(twin); } catch { /* graph best-effort */ }
        this.state?.recordFileChange({ path: twin, kind: 'delete' }, agent);
        gone.push(twin);
      }
      if (gone.length === 0) return '';
      this._shadowTwins.removed.push(...gone);
      try {
        getWorkspaceMemory(this.workspaceId).recordAudit(`[SHADOW-TWIN] removed ${gone.join(', ')} — would have loaded instead of ${path}`);
      } catch { /* audit best-effort */ }
      return shadowTwinToolNote(path, gone);
    } catch {
      return '';
    }
  }

  /**
   * The LIVE ledger, for a child dispatcher to accumulate into.
   *
   * 🔴 WHY THIS EXISTS — autopsy f97eb0ec, 2026-09-20, and it is the FIFTH time this exact class has
   * been paid for. The reviewer read `src/App.tsx` **seven times** in one build, unchanged, with our
   * own nudge quoted back to it every single time; seven of its twelve steps went on it and it timed
   * out with zero findings. `repeatedReadSummary` exists precisely to put that in the report — and
   * the report carried NO such finding, because the reviewer is a SUB-AGENT with its own
   * `ToolDispatcher`, and this ledger is an instance field. The route reads the PARENT's.
   *
   * ⚠️ The measurement was the whole point of the nudge. `repeatedReads.ts` says so in its own words:
   * *"Reported rather than merely nudged, so the NEXT report says whether the nudge worked. A
   * behavioural fix nobody measures is a hope."* Unshared, it was a hope.
   *
   * 🔒 AND THIS IS DELIBERATELY NOT A CACHE. That trade is settled in `repeatedReads.ts` and the
   * reasoning holds: the content is always returned in full, because a model whose context has been
   * trimmed must still be able to re-read a file. What was missing was never the suppression — it
   * was the COUNT reaching the one place a human reads.
   */
  sharedReadLedger(): ReadLedger {
    return this._readLedger;
  }

  /**
   * Count this child's reads in the parent's ledger.
   *
   * Replaces the reference rather than copying, so every later read lands in the shared map — the
   * same shape as `shareWriteTypecheckStats`, which is the sibling of this bug that was fixed first
   * (#3134). Called once at spawn, before the child has read anything.
   */
  shareReadLedger(ledger: ReadLedger): void {
    this._readLedger = ledger;
  }

  /**
   * A file handed to this agent in its task (taskHandoff.ts) is in its context already, so it counts as
   * this agent's first read: a re-read of it unchanged then gets the honest "you already have it".
   * Touches only this agent's OWN reads — never the shared ledger, which counts real reads for the report.
   */
  noteHandedOff(path: string, content: string): void {
    if (!path || typeof content !== 'string') return;
    this._ownReads.set(path, { count: 1, content, writeSeq: this._writeSeq, stalls: 0, handed: true });
  }

  /**
   * A NEW CONVERSATION STARTS WITH NOTHING IN IT (autopsy de3bb2bb, 2026-10-01). Called by `AgentRunner.run`,
   * whose first message is the only one the model has.
   *
   * The sub-agent case was fixed on 2026-09-24 by giving each child its own dispatcher. The sibling it
   * missed: every repair pass (integrity, design, explorer, green repair, runtime auto-fix, a retry) runs a
   * NEW conversation on the ARCHITECT's dispatcher, so it inherited the architect's "what is in my context"
   * memory. The integrity repair's first read of `src/main.tsx` came back "you have now read src/main.tsx the
   * second time … you already have it" — about a file it had never seen.
   *
   * Clears THIS agent's own reads and commands only. The shared ledger (the build report's count) is
   * untouched, and a file handed over in the task (`noteHandedOff`, set before the run) stays in context.
   */
  beginConversation(): void {
    for (const [key, r] of this._ownReads) if (!r.handed) this._ownReads.delete(key);
    this._ownCommands.clear();
  }

  // ── WRITE → TYPECHECK → NEXT (admin 2026-09-17, autopsy e706e068) — see writeTimeTypecheck.ts ──
  /**
   * Every writer that joins a run receives the run's whole OUTCOME — its errors AND how they were obtained
   * (printed nothing, never ran, not ready). Never bare errors: a writer that joined a run must not judge
   * the shared answer with its own defaults (autopsy 9c612cdb, Q-983 — see `WriteTypecheckRunOutcome`).
   */
  private readonly _writeTypecheckQueue = new WriteTypecheckQueue<WriteTypecheckRunOutcome>();
  /**
   * The type-only import heal, ONCE per compile, shared by every writer that joined it. Keyed on the
   * shared outcome's identity: each joiner used to heal the same TS1361 itself, so one run could land the
   * same heal write two or three times and the heal ledger read it as a repeat (autopsy 9c612cdb).
   */
  private readonly _typeOnlyHealByRun = new WeakMap<WriteTypecheckRunOutcome, Promise<{ healed: Map<string, Set<string>>; files: Record<string, string> }>>();
  private readonly _typeRenameHealByRun = new WeakMap<WriteTypecheckRunOutcome, Promise<{ errors: TscError[]; added: Record<string, string>; note: string }>>();
  private _writeTypecheckStats: WriteTypecheckStats = emptyWriteTypecheckStats();
  /**
   * Is this a TypeScript project? `unknown` until a probe answers — and a probe that THREW leaves it
   * unknown rather than answering 'no' (autopsy bb688add, 2026-09-20: see MAX_TSCONFIG_PROBES).
   */
  private _tsProject: TsProjectVerdict = 'unknown';
  private _tsProbeAttempts = 0;
  /**
   * Does the release build leave test files out (Q-3462)? Read once, and only when a typecheck has an error in a test
   * file — the only time the answer changes a note. A read that fails stays unknown and is asked again next time.
   */
  private _releaseExcludesTests: boolean | null = null;
  private async releaseExcludesTests(errors: ReadonlyArray<{ file: string }>): Promise<boolean | null> {
    if (this._releaseExcludesTests !== null || !errors.some((e) => isTestOnlyFile(e.file))) return this._releaseExcludesTests;
    try {
      const pkg = await this.actuator.readFile(this.workspaceId, 'package.json');
      const config = /\btsc\b[^&|;]*?(?:-p|--project)\s+(\S+)/.exec(String(pkg ?? ''))?.[1]?.replace(/^\.\//, '').replace(/["']/g, '');
      const tsconfig = config ? await this.actuator.readFile(this.workspaceId, config).catch(() => null) : null;
      this._releaseExcludesTests = releaseBuildExcludesTests(typeof pkg === 'string' ? pkg : null, typeof tsconfig === 'string' ? tsconfig : null);
    } catch { /* unknown stays unknown — the note keeps its cautious wording */ }
    return this._releaseExcludesTests;
  }

  /** The write-time typecheck's own numbers, for the build report (`WRITE_TIME_TYPECHECK`). */
  writeTypecheckStats(): WriteTypecheckStats {
    return { ...this._writeTypecheckStats };
  }

  /**
   * The LIVE stats object, so a child dispatcher can accumulate into this one.
   *
   * 🔴 ROOT CAUSE (autopsy 3ce8459b, 2026-09-19). The Architect delegates all app code to sub-agents by
   * design, and each sub-agent gets its OWN `ToolDispatcher` with its own fresh stats. The report reads
   * the ARCHITECT's. So a build that wrote four TypeScript files — and whose write-time typecheck
   * demonstrably fired, quoting `TS2367` back into the sub-agent's own edit result — reported
   * *"no TypeScript source was written this build (0 write(s) skipped)"*. Both counters zero is the
   * tell: that object was never touched, not that nothing happened.
   *
   * ⚠️ AND IT IS THE FOURTH TIME THE CHILD DISPATCHER HAS MISSED SOMETHING THE PARENT HAD —
   * `onFileWrite`, `framework`, `onCommand` before it. `subAgentGetsTheWholeWiring.test.ts` was built
   * after the third and guards the CONSTRUCTOR'S ARITY; this state is an instance field, so it was
   * invisible to that guard by construction. Per-build ACCOUNTING is the door the arity test does not
   * watch, and `theArchitectCannotSeeWhatItDelegated.test.ts` is the one that watches it.
   */
  sharedWriteTypecheckStats(): WriteTypecheckStats {
    return this._writeTypecheckStats;
  }

  /**
   * Accumulate into the parent's stats object instead of a private one.
   *
   * Replaces the reference rather than copying, so every later increment lands in the shared object.
   * Called once, at spawn, before the child has run anything — a fresh child has nothing to lose.
   */
  shareWriteTypecheckStats(stats: WriteTypecheckStats): void {
    this._writeTypecheckStats = stats;
  }

  /**
   * Warm the shared compile cache ONCE per build, in the background, so the first write's check is
   * incremental instead of cold (autopsy ee0e6de5: 15 s cold, ~1 s after). Called by the route when a
   * build that will write code starts, while the model is still on its first call.
   *
   * 🔒 Runs through the SAME queue as the real checks, so a write arriving mid-warm-up waits for it and
   * then runs its own compile — it never shares the warm-up's `null`. Starts only on an idle queue for
   * the same reason. Never counts as a run, a clean verdict, a timeout strike or typecheck evidence,
   * never throws, and never runs `npm install` (see `writeTypecheckWarmupCommand`).
   */
  warmTypecheckCache(): void {
    const s = this._writeTypecheckStats;
    try {
      if (!writeTypecheckEnabled() || s.warmupStarted || s.runs > 0 || !this._writeTypecheckQueue.idle()) return;
      s.warmupStarted = true;
      const startedAt = Date.now();
      void this._writeTypecheckQueue.run(async () => {
        try {
          const r = await withTimeout(this.actuator.runCommand(this.workspaceId, writeTypecheckWarmupCommand(this.tsBuildInfoId)), WRITE_TYPECHECK_TIMEOUT_MS, 'write-typecheck-warmup');
          // Only a warm-up that really compiled warmed anything (autopsy 8257ca59).
          if (String(r?.stdout ?? '').includes(WARMUP_COMPILED_MARKER)) s.warmupMs = Date.now() - startedAt;
          else s.warmupSkipped = true;
        } catch { /* a warm-up that did not finish is only a cold first check, as before */ }
        return noWriteTypecheckVerdict();
      }).catch(() => undefined);
    } catch { /* never let a warm-up touch the build */ }
  }

  /**
   * The note appended to a write/edit result: the compiler's verdict on the file(s) just written.
   *
   * Runs the shared incremental `tsc` (one cache with the endgame and the `typecheck` tool), quotes
   * the written files' own errors back to the model while it still holds them, and counts the rest.
   * Never blocks a write, never throws, never fakes a pass: a check that could not run returns ''.
   * Coalesced per build so a burst of parallel writes costs at most two compiles.
   */
  /** The imported files a "has no exported member" error points at — read only when such an error exists. */
  private async exportTargetSources(own: import('./EndgameRepair').TscError[], held: Record<string, string>): Promise<Record<string, string>> {
    const out: Record<string, string> = {};
    const wanted = exportTargetCandidates(own).filter((p) => !(p in held));
    await Promise.all(wanted.map(async (p) => {
      try {
        const content = await withTimeout(this.actuator.readFile(this.workspaceId, p), 5_000, 'write-typecheck-target');
        if (typeof content === 'string' && content) out[p] = content;
      } catch { /* absent or unreadable — not evidence either way */ }
    }));
    // …and the modules that DO export the missing name, so an import of the wrong module is told to
    // change its import rather than to add the name to the wrong file (tscErrorCause.exportedElsewhere).
    // One bounded grep, at most four reads; only when such an error exists.
    try {
      const cmd = exportSearchCommand(missingExportNames(own));
      if (cmd) {
        const r = await withTimeout(this.actuator.runCommand(this.workspaceId, cmd), 5_000, 'write-typecheck-export-search');
        const hits = String(r?.stdout ?? '').split('\n').map((l) => l.trim()).filter((l) => l && !(l in held) && !(l in out)).slice(0, 4);
        await Promise.all(hits.map(async (p) => {
          try {
            const content = await withTimeout(this.actuator.readFile(this.workspaceId, p), 5_000, 'write-typecheck-export-source');
            if (typeof content === 'string' && content) out[p] = content;
          } catch { /* not evidence either way */ }
        }));
      }
    } catch { /* a search that fails leaves the note exactly as it was */ }
    return out;
  }

  /**
   * ONE door for "a whole-project compile just finished". Every path that runs `tsc --noEmit` — the
   * write-time check, the `typecheck` tool and a shell `tsc` — reports its OUTPUT here, and a clean
   * verdict resolves the compile errors memory was holding (`WorkspaceMemory.markTscClean`). Before
   * this, only the shell path marked clean, it did so on the shell's exit code (a `| head` pipe is
   * always 0, so a FAILING tsc was recorded as clean), and nothing ever resolved an old error. The
   * verdict is read from the output, never an exit code. Best-effort: memory must never break a tool.
   */
  private noteCompileOutput(output: string, command: string | undefined, skippedBeforeCompile: number, revisionBeforeCompile: number): void {
    const verdict = command ? tscCommandVerdict(command, output) : tscVerdict(output);
    const mem = getWorkspaceMemory(this.workspaceId);
    const current = mem.verificationRevision() === revisionBeforeCompile;
    const project = !command || checksWholeDefaultTsProject(command);
    const coversProject = verdict === 'passed' && output.trim() === '' && project;
    try {
      if (coversProject && current && !this.currentNativeTypecheckFailure()) mem.markTscClean(Date.now(), revisionBeforeCompile);
      else if (verdict === 'failed' && project && current) mem.markTscFailed(revisionBeforeCompile);
    }
    catch { /* audit best-effort */ }
    // BR99771bc7: explicit typecheck and shell checks already enter this same door, but Q-910 only
    // credited write-time runs. Shared stats must follow the evidence from every eligible caller.
    // Internal callers run the default whole-project check; arbitrary shell commands must prove that
    // scope. Silence is the clean compiler output, never a clipped diagnostic or an unknown banner.
    if (coversProject && current
      && skippedBeforeCompile > 0 && this._writeTypecheckStats.skippedNotReady === skippedBeforeCompile) {
      this._writeTypecheckStats.cleanRunCoveredSkips = true;
    }
    this.noteTypeErrorCount(output, !coversProject || !current, revisionBeforeCompile);
  }

  /**
   * The latest compile's own verdict, whoever ran it — see `lastKnownTypeErrors`. `failuresOnly` is for a
   * compile whose exit code already said it failed: its output may not parse (a bare `TS2304` on stderr),
   * so it may RAISE the count but never set it to clean.
   */
  private noteTypeErrorCount(output: string, failuresOnly: boolean, checkedRevision: number): void {
    if (checkedRevision !== getWorkspaceMemory(this.workspaceId).verificationRevision()) return;
    try {
      const v = tscVerdict(output);
      if (v === 'passed' && !failuresOnly) {
        this._lastTypeErrors = 0;
        this._lastTypeErrorsRevision = checkedRevision;
      } else if (v === 'failed') {
        this._lastTypeErrors = Math.max(1, countTscErrors(output));
        this._lastTypeErrorsRevision = checkedRevision;
      }
    } catch { /* a reading, never a failure */ }
  }

  /** Latest decisive compiler count, scoped to the source revision it checked. Native template
   *  failures also survive narrower TypeScript passes until a current native check succeeds. */
  private _lastTypeErrors: number | null = null;
  private _lastTypeErrorsRevision: number | undefined;
  private _nativeTypecheck: { revision: number; errors: number } | undefined;

  private currentNativeTypecheckFailure(): boolean {
    return this._nativeTypecheck?.revision === getWorkspaceMemory(this.workspaceId).verificationRevision()
      && this._nativeTypecheck.errors > 0;
  }

  /** Native templates cover more than plain TypeScript; neither stale nor unknown runs settle them. */
  private noteNativeTypeErrorCount(result: ReturnType<typeof parseAngularValidation>, checkedRevision: number | undefined): void {
    const memory = getWorkspaceMemory(this.workspaceId);
    if (checkedRevision === undefined || checkedRevision !== memory.verificationRevision()) return;
    if (result.status !== 'passed' && result.status !== 'failed') return;
    const errors = result.status === 'passed' ? 0 : 1;
    this._nativeTypecheck = { revision: checkedRevision, errors };
    this._lastTypeErrors = errors;
    this._lastTypeErrorsRevision = checkedRevision;
    if (errors === 0) memory.markTscClean(Date.now(), checkedRevision);
    else memory.markTscFailed(checkedRevision, true);
  }

  /**
   * How many type errors the latest compile reported — null when unknown. 🔴 Autopsy 33812996: the
   * done check told the builder *"the app is complete and healthy — 92/100, no blockers"* while the
   * compile it had just run held errors in Home.tsx; the builder then spent 28 more steps (20 minutes)
   * after being told to stop. The readiness scan reads code, not the compiler, so the compiler's own
   * last word is asked too.
   */
  /** P5a/P5c — hooks the route sets when AGENTV3_MODULAR_PROMPT / AGENTV3_CORE_TOOLSET are on. */
  private _reliabilityHooks: { loadTools?: (names: unknown) => string; readGuide?: (name: string) => string } = {};
  setReliabilityHooks(hooks: { loadTools?: (names: unknown) => string; readGuide?: (name: string) => string }): void {
    this._reliabilityHooks = { ...this._reliabilityHooks, ...hooks };
  }

  /** P2b — cut-off writes waiting for append_file (never on disk). */
  private readonly _pendingWrites = new PendingWrites();

  /**
   * True when a compile HAS given a verdict in this build, but for an older source revision: the latest edit has not
   * been compiled (failedbr #2619). `lastKnownTypeErrors` reads that as null, "unknown", which is right for it; the
   * one decision that must not treat unknown as clean is the wallet finish (FINISH_NOW refuses every later tool).
   * A project that never produced a verdict (no TypeScript) is not "behind". PURE read.
   */
  typecheckBehindLatestEdit(): boolean {
    return this._lastTypeErrorsRevision !== undefined
      && this._lastTypeErrorsRevision !== getWorkspaceMemory(this.workspaceId).verificationRevision();
  }

  lastKnownTypeErrors(): number | null {
    const revision = getWorkspaceMemory(this.workspaceId).verificationRevision();
    const latest = this._lastTypeErrorsRevision === revision ? this._lastTypeErrors : null;
    return this.currentNativeTypecheckFailure() ? Math.max(1, latest ?? 0) : latest;
  }

  /**
   * P3b (AGENTV3_WORKING_SET) — the CURRENT content of a workspace file, for the working-set block the
   * runner appends to the model's view. Read-only, bounded by a short timeout; null on any failure so a
   * slow or missing file simply drops out of the block.
   */
  async readForWorkingSet(path: string): Promise<string | null> {
    try {
      const content = await withTimeout(this.actuator.readFile(this.workspaceId, path), 3_000, 'working-set-read');
      return typeof content === 'string' ? content : null;
    } catch {
      return null;
    }
  }

  /**
   * Write one game recipe's files. A file already holding EXACTLY the recipe's content is not rewritten
   * and is reported as unchanged (autopsy 6a55d939: the builder ran the whole recipe sequence twice and
   * the controller three more times; every re-run said "Updated" about files it had not changed, and each
   * rewrite undid the previous heal, so the repeat looked like progress).
   */
  /**
   * 🧪 A RECIPE THAT SHIPS A TEST SHIPS ITS RUNNER (Q-843). Declares `vitest` in package.json BEFORE the test
   * lands — the same order `generate_tests` uses, so the write-time typecheck already sees it — whenever a recipe's
   * output holds a vitest test. Every recipe writer calls it (`tests/aRecipeTestShipsItsRunner` is the census);
   * already declared, unreadable or no test ⇒ nothing. Returns the line for the tool result.
   */
  private async viteDependencyMetadata(
    packageJson: string | null | undefined,
    automaticPackages: readonly string[],
    knownMetadata: ViteDependencyMetadata = {},
  ): Promise<ViteDependencyMetadata> {
    if (!needsViteDependencyMetadata(packageJson, automaticPackages, knownMetadata)) return {};
    const [installedVitePackageJson, packageLockJson] = await Promise.all([
      this.actuator.readFile(this.workspaceId, 'node_modules/vite/package.json').catch(() => undefined),
      this.actuator.readFile(this.workspaceId, 'package-lock.json').catch(() => undefined),
    ]);
    return { installedVitePackageJson, packageLockJson };
  }

  private async declareVitestForRecipeTests(files: Record<string, string>, agent: AgentRole): Promise<string> {
    if (!recipeShipsVitestTest(files)) return '';
    try {
      const before = await this.actuator.readFile(this.workspaceId, 'package.json').catch(() => null);
      const metadata = await this.viteDependencyMetadata(before, needsVitestVersionSelection(before) ? ['vitest'] : []);
      const after = withVitestDeclared(before, metadata);
      if (!after) return vitestDeclarationNote(before, after, metadata);
      await this.actuator.writeFile(this.workspaceId, 'package.json', after);
      this.state?.recordFileChange({ path: 'package.json', kind: 'modify' }, agent);
      this.onFileWrite?.('package.json', after);
      return vitestDeclarationNote(before, after, metadata);
    } catch {
      return '';
    }
  }

  /** How many of a recipe's files are in flight at once. Read by tests. */
  static readonly RECIPE_WRITE_CONCURRENCY = RECIPE_WRITE_CONCURRENCY;

  /**
   * The game's own player file (src/game/player.ts): created once when absent, never replaced — it is the user's from then
   * on. True when it was created now. Every game on the kit's shell reads it by itself (play/playerBody.ts).
   */
  private async ensurePlayerFile(agent: AgentRole, source: string): Promise<boolean> {
    try { await this.actuator.readFile(this.workspaceId, GAME_PLAYER_FILE_PATH); return false; }
    catch (error) { if (!isNotFoundError(error)) throw error; }
    const playerFile = await this.guardedWrite(GAME_PLAYER_FILE_PATH, gamePlayerFileSource(this.workspaceId), { agent, source });
    this.state?.recordFileChange({ path: GAME_PLAYER_FILE_PATH, kind: playerFile.kind }, agent);
    getWorkspaceMemory(this.workspaceId).indexFile(GAME_PLAYER_FILE_PATH, playerFile.content);
    return true;
  }

  /**
   * A new race's own car file (src/game/car.ts): created once when absent, never replaced — the user's from then on. Its paint
   * is fixed by this project (projectVariety.ts starterCarPaint). True when it was created now.
   */
  private async ensureRaceCarFile(agent: AgentRole): Promise<boolean> {
    try { await this.actuator.readFile(this.workspaceId, CAR_FILE_PATH); return false; }
    catch (error) { if (!isNotFoundError(error)) throw error; }
    const carFile = await this.guardedWrite(CAR_FILE_PATH, raceCarFile(null, starterCarPaint(this.workspaceId)), { agent, source: 'generate_game_shell' });
    this.state?.recordFileChange({ path: CAR_FILE_PATH, kind: carFile.kind }, agent);
    getWorkspaceMemory(this.workspaceId).indexFile(CAR_FILE_PATH, carFile.content);
    return true;
  }

  /**
   * 🎲 This game's own seeds (src/game/gameSeed.ts, projectVariety.ts — Q-3373): the facets whose kit file this recipe call has
   * just CREATED are written, the file created or only the missing lines added. A facet already there, or a file no longer in a
   * shape the platform can add to, is left exactly as it is; a game whose kit file already existed gets nothing, so an edit never
   * moves its town or its road. True when it was written now.
   */
  private async ensureGameSeedFile(agent: AgentRole, facets: readonly GameSeedFacet[], source: string): Promise<boolean> {
    if (!facets.length) return false;
    let current: string | null = null;
    try { current = await this.actuator.readFile(this.workspaceId, GAME_SEED_FILE_PATH); }
    catch (error) { if (!isNotFoundError(error)) throw error; }
    const next = current === null ? gameSeedFileSource(this.workspaceId, facets) : withGameSeedFacets(current, this.workspaceId, facets);
    if (next === null) return false;
    const written = await this.guardedWrite(GAME_SEED_FILE_PATH, next, { agent, source });
    this.state?.recordFileChange({ path: GAME_SEED_FILE_PATH, kind: written.kind }, agent);
    getWorkspaceMemory(this.workspaceId).indexFile(GAME_SEED_FILE_PATH, written.content);
    return true;
  }

  /**
   * ▶️ THE READY STARTER PLAYS FROM THE FIRST PREVIEW (owner priority 3a, gameStarterMount.ts). After the kit seed has run its
   * recipes, the ONE starter it laid down is mounted in src/App.tsx — only while src/App.tsx is still our untouched starter,
   * only when every starter file is really on disk, and never over a game already mounted there. Returns the starter
   * mounted, or null when nothing was changed. Never throws.
   */
  async mountSeededStarter(candidates: readonly StarterMountId[], shellInclude: readonly string[] | undefined, shellInPlan = true): Promise<StarterMountId | null> {
    try {
      if (!gameStarterAutoMountEnabled()) return null;
      const id = starterToMount(candidates, shellInclude, shellInPlan);
      if (!id) return null;
      const entry = STARTER_MOUNTS[id];
      let starter: string | null = null;
      try { starter = await this.actuator.readFile(this.workspaceId, entry.path); }
      catch (error) { if (!isNotFoundError(error)) return null; }
      if (typeof starter !== 'string' || !starter.trim()) return null;
      let app: string | null = null;
      try { app = await this.actuator.readFile(this.workspaceId, 'src/App.tsx'); }
      catch (error) { if (!isNotFoundError(error)) return null; }
      if (!appIsUntouchedStarter(app)) return null;
      const source = starterMountedAppSource(id);
      const wrote = await this.guardedWrite('src/App.tsx', source, { agent: 'architect', source: 'game-starter-mount', allowOverwrite: true });
      this.state?.recordFileChange({ path: 'src/App.tsx', kind: wrote.kind }, 'architect');
      getWorkspaceMemory(this.workspaceId).indexFile('src/App.tsx', wrote.content);
      return id;
    } catch { return null; }
  }

  private async writeRecipeFiles(files: Record<string, string>, agent: AgentRole, additiveOnly = false, exclusiveCreate = false): Promise<string[]> {
    const lines: string[] = [];
    const runner = await this.declareVitestForRecipeTests(files, agent);
    if (runner) lines.push(runner);
    const refreshed: string[] = [];
    const refreshFailed: string[] = [];
    // ⏱️ SEVERAL FILES AT ONCE (failedbr #2485, Q-3232: the kit seed took 61 s before the first model call). Each file is
    // three sandbox round trips (this read, the write guard's own read, the write) and a game's kit is ~120 files, written
    // strictly one after another — ~360 round trips in a row. The files of one recipe do not depend on each other, so a
    // few go at once; the receipt keeps the recipe's own order. An additive composition stays one-at-a-time: its refusal
    // promises that only EARLIER files may exist. After a failure no new file is started.
    let stopped = false;
    const one = async ([path, content]: [string, string]): Promise<string> => {
      if (stopped) return `not written ${path} (an earlier file of this recipe failed)`;
      try { return await writeOne(path, content); } catch (error) { stopped = true; throw error; }
    };
    const writeOne = async (path: string, content: string): Promise<string> => {
      let existing: string | null = null;
      let missing = false;
      try { existing = await this.actuator.readFile(this.workspaceId, path); }
      catch (err) {
        if (!isNotFoundError(err)) {
          // BR1951: an unreadable sandbox is not an existing file. Preserve it and return
          // an error, so the caller cannot advertise an installed zero-file kit.
          throw new Error(`Recipe could not inspect ${path}; no overwrite attempted: ${err instanceof Error ? err.message : String(err)}`);
        }
        missing = true;
        existing = null;
      }
      if (!missing && existing === content) {
        this.noteKitCurrent(path, content);
        return `Unchanged ${path} (already exactly what this recipe writes)`;
      }
      if (additiveOnly && !missing) refuse('Additive composition found changed existing source at ' + path + '; no replacement attempted. Earlier new files may exist; inspect before retry.');
      // 🧬 An older kit version nobody edited is brought up to date (Q-863, gameRecipeLayers.ts): the recipe's
      // instructions describe the CURRENT files, and code written from them against the old file would not compile.
      if (!missing && existing !== null && kitRefreshable(path, existing, content)) {
        try {
          const wrote = await this.guardedWrite(path, content, { agent, source: 'writeRecipeFiles', allowOverwrite: true });
          this.state?.recordFileChange({ path, kind: 'modify' }, agent);
          getWorkspaceMemory(this.workspaceId).indexFile(path, wrote.content);
          this.noteKitCurrent(path, wrote.content);
          refreshed.push(path);
          return `Updated ${path}`;
        } catch {
          refreshFailed.push(path);
          return `skipped existing ${path}`;
        }
      }
      // New files only. No recipe in this tree intentionally patches an existing router or App.tsx.
      if (!missing) {
        const stale = existing !== null && recipeFilePool().has(path) ? staleKitReason(path, existing, content) : null;
        return `skipped existing ${path}${stale ? ' — it is not the current kit version (somebody changed it), so it was kept as it is; the instructions below may name functions it does not have' : ''}`;
      }
      const wrote = await this.guardedWrite(path, content, { agent, source: 'writeRecipeFiles', allowOverwrite: false, exclusiveCreate });
      this.state?.recordFileChange({ path, kind: wrote.kind }, agent);
      getWorkspaceMemory(this.workspaceId).indexFile(path, wrote.content);
      this.noteKitCurrent(path, wrote.content);
      if (wrote.kind === 'create') this.recipeCreated.add(path);
      return `${wrote.kind === 'create' ? 'Created' : 'Updated'} ${path}`;
    };
    lines.push(...await mapWithConcurrency(Object.entries(files), additiveOnly ? 1 : RECIPE_WRITE_CONCURRENCY, one));
    const inOrder = Object.keys(files);
    refreshed.sort((x, y) => inOrder.indexOf(x) - inOrder.indexOf(y));
    refreshFailed.sort((x, y) => inOrder.indexOf(x) - inOrder.indexOf(y));
    const kitNote = kitVersionNote(refreshed, [], refreshFailed).trim();
    if (kitNote) lines.push(kitNote);
    return lines;
  }

  /**
   * Kit paths this dispatcher wrote with the CURRENT kit content and nothing has written since (the recording actuator
   * drops a path the moment any write of this dispatcher's reaches it, heals included, and a shell command's read-back
   * drops what it names). The kit planner treats them as current without reading them — so the
   * game-kit seed, which writes ~30 files and then plans after every recipe, reads nothing. A shell command that
   * edits one behind our back can only make the planner skip a refresh or follow that file's imports; a file is
   * replaced only after it is READ and found to be an older kit version, never on the strength of this set.
   */
  private readonly kitCurrentPaths = new Set<string>();
  /** Kit files a recipe (or the layers it brought) CREATED in this dispatcher — read from the writes themselves, no sandbox read. */
  private readonly recipeCreated = new Set<string>();

  private noteKitCurrent(path: string, content: string): void {
    if (recipeFilePool().get(path)?.content === content) this.kitCurrentPaths.add(path);
  }

  /**
   * Bring the kit layer the files just written import into line with them — the 3D layer that `generate_game_shell`
   * and `generate_game_systems` import, when `generate_game_3d` was never run (autopsy 6a55d939), and, since Q-863,
   * an older kit file nobody edited that the new files need the current version of (gameRecipeLayers.planKitLayers).
   * Absent files are written; an older untouched version is replaced; anybody's own file is never touched, and
   * when the new code imports names it lacks the note says which. Returns the note for the tool result.
   * Best-effort: a failure leaves the recipe's own result exactly as it was.
   */
  /** add_library_models' model half (moved out of the dispatch switch unchanged, 2026-11-21, when textures joined it). */
  private async addLibraryModelsForTool(input: unknown, agent: AgentRole): Promise<string> {
    // THE LIBRARY IN AN EXISTING GAME (2026-11-19). The seed adds library models only to NEW games; "add a cow to my
    // game" had no way to fetch the library cow. Same gate, downloads, proofs and durable saves as the seed,
    // merged into the game's current loader/manifest/credits; the user's customization file is never replaced.
    const alRec = (input as Record<string, unknown>) || {};
    const raw = Array.isArray(alRec.models) ? alRec.models : [];
    const asked = raw.map((m) => (typeof m === 'string' ? { subject: m } : m && typeof m === 'object' ? m as Record<string, unknown> : null))
      .filter((m): m is Record<string, unknown> => !!m && ((typeof m.subject === 'string' && m.subject.trim() !== '') || typeof m.id === 'string')).slice(0, 6);
    // An exact library id (what the in-app Game library sends) pins THAT model: other models serving its subjects
    // are left out of this call's catalogue, so "the brown cow I tapped" never arrives as a different cow.
    const pinned = asked.map((m) => typeof m.id === 'string' ? REVIEWED_GAME_ASSETS.find((c) => c.id === m.id) : undefined);
    asked.forEach((m, i) => { const pin = pinned[i]; if (pin) m.subject = pin.subjects[0]; else if (typeof m.subject !== 'string') m.subject = String(m.id); });
    const pins = pinned.filter((c): c is NonNullable<typeof c> => !!c);
    const pinnedSubjects = new Set(pins.flatMap((c) => c.subjects));
    const catalogue = pins.length ? REVIEWED_GAME_ASSETS.filter((c) => pins.includes(c) || !c.subjects.some((s2) => pinnedSubjects.has(s2))) : undefined;
    if (!asked.length) return 'Name the library models to add, for example: add_library_models({ models: [{ subject: "cow" }, { subject: "farmer", animation: "walk" }] }). Find names with object_spec({ library_query: "…" }).';
    if (!externalGameAssetsEnabled(process.env, this.libraryOwnerUid)) {
      return 'The NavBharatAI model library is not switched on for this account, so no model was added. Build these objects with the existing recipes (object_spec / the 3D kit builders) instead.';
    }
    if (typeof this.actuator.writeBinaryFile !== 'function') return 'This sandbox cannot write binary files, so no library model was added. Build these objects with the existing recipes instead.';
    const requirements: AssetRequirement[] = []; const unknown: string[] = []; const unplayable: string[] = [];
    for (const m of asked) {
      const asked1 = libraryRequirement(String(m.subject), m.animation, REVIEWED_GAME_ASSETS);
      if (!asked1) { unknown.push(String(m.subject)); continue; }
      if (asked1.droppedRole) unplayable.push(`${asked1.requirement.subject} (${asked1.droppedRole})`);
      if (!requirements.some((r) => r.subject === asked1.requirement.subject)) requirements.push(asked1.requirement);
    }
    if (!requirements.length) return `None of these are in the NavBharatAI model library: ${unknown.join(', ')}. Search with object_spec({ library_query: "…" }) for names it has, or build them with the existing recipes.\n${ownModelGuide(unknown)}`;
    const read = (path: string) => this.actuator.readFile(this.workspaceId, path).catch(() => null);
    const existing = {
      assetModels: await read(ASSET_MODELS_PATH), manifest: await read('public/game-assets/manifest.json'),
      attribution: await read('public/game-assets/ATTRIBUTION.txt'), customizations: await read('src/game/three/assetCustomizations.ts'),
      runtime: await read('src/game/three/externalAssets.ts'), streaming: await read(GAME_WORLD_STREAMING_PATH),
    };
    const workspace = { writeFile: (id: string, p2: string, c: string) => this.actuator.writeFile(id, p2, c), writeBinaryFile: (id: string, p2: string, b: string) => this.actuator.writeBinaryFile!(id, p2, b), runCommand: (id: string, c: string) => this.actuator.runCommand(id, c) };
    const result = await addLibraryModels({ requirements, ...(catalogue ? { catalogue } : {}), workspaceId: this.workspaceId, workspace, signal: AbortSignal.timeout(90_000), verifiedOwnerUid: this.libraryOwnerUid ?? undefined, existing });
    const ready = result.outcomes.filter((o) => o.outcome.kind === 'model').map((o) => o.subject);
    const missed = result.outcomes.filter((o) => o.outcome.kind !== 'model').map((o) => o.subject);
    if (result.status !== 'prepared' || !ready.length) return `No library model could be added this time (${missed.join(', ') || 'none ready'}); build ${[...missed, ...unknown].join(', ') || 'these objects'} with the existing recipes instead. Nothing in the game was changed.`;
    // The runtime imports the kit's core modules (events, loading): pull in any the game is missing.
    const layers = await this.addMissingRecipeLayers(result.files, agent);
    this.scheduleCheckpoint('library models');
    return `Added to the game from the NavBharatAI library: ${ready.join(', ')}.`
      + (missed.length ? ` Not added (build these with the existing recipes): ${missed.join(', ')}.` : '')
      + (unknown.length ? ` Not in the library: ${unknown.join(', ')}.\n${ownModelGuide(unknown)}\n` : '')
      + (unplayable.length ? ` Added without that animation (the model has no such role): ${unplayable.join(', ')}.` : '')
      + ` Use them with: const handle = await loadRequestedAsset('<subject>', fallback) from src/game/three/assetModels.ts; add handle.root to the scene, call handle.update(dt) each frame and handle.dispose() on teardown. Earlier models are unchanged. To recolour, resize or replace one, edit ONLY src/game/three/assetCustomizations.ts. For many copies or a big world: createWorldStreamer from ${GAME_WORLD_STREAMING_PATH} (world.place([...]); world.update(camera.position, dt) every frame).${layers}`;
  }

  /** add_library_models' texture half: packaged CC0 textures into the game, durably first (textureLibrary.ts). */
  private async addLibraryTexturesForTool(asked: readonly unknown[]): Promise<string> {
    if (!externalGameAssetsEnabled(process.env, this.libraryOwnerUid)) return 'The NavBharatAI library is not switched on for this account, so no texture was added.';
    if (typeof this.actuator.writeBinaryFile !== 'function') return 'This sandbox cannot write binary files, so no library texture was added.';
    const writeBinary = this.actuator.writeBinaryFile.bind(this.actuator);
    const result = await addLibraryTextures(asked, this.workspaceId, { writeBinaryFile: (id, p, b) => writeBinary(id, p, b) }, workspaceGameAssetPersistence(this.libraryOwnerUid ?? undefined));
    if (result.added.length) this.scheduleCheckpoint('library textures');
    return textureResultNote(result);
  }

  private async addMissingRecipeLayers(written: Record<string, string>, agent: AgentRole): Promise<string> {
    let layersNote = '';
    const all: Record<string, string> = { ...written };
    try {
      const listed = await this.actuator.listFiles(this.workspaceId).catch(() => [] as string[]);
      const present = new Set(listed.map((f) => String(f).replace(/^\.?\//, '')));
      const pool = recipeFilePool();
      const existing = new Map<string, string | null>();
      for (const p of this.kitCurrentPaths) if (present.has(p)) existing.set(p, pool.get(p)!.content);
      let plan = planKitLayers(written, present, existing, pool);
      for (let round = 0; plan.unread.length > 0 && round < 10; round++) {
        for (const p of plan.unread) existing.set(p, await this.actuator.readFile(this.workspaceId, p).catch(() => null));
        plan = planKitLayers(written, present, existing, pool);
      }
      const added = new Map<string, LayerFile>();
      const failed: string[] = [];
      for (const [path, f] of plan.add) {
        try { await this.actuator.writeFile(this.workspaceId, path, f.content); }
        catch { failed.push(path); continue; } // the write door refused it (an owner's protected path, Green Freeze)
        this.state?.recordFileChange({ path, kind: 'create' }, agent);
        getWorkspaceMemory(this.workspaceId).indexFile(path, f.content);
        this.noteKitCurrent(path, f.content);
        all[path] = f.content;
        added.set(path, f);
        this.recipeCreated.add(path);
      }
      const refreshed: string[] = [];
      for (const [path, f] of plan.refresh) {
        try {
          const wrote = await this.guardedWrite(path, f.content, { agent, source: 'kitLayers', allowOverwrite: true });
          this.state?.recordFileChange({ path, kind: 'modify' }, agent);
          getWorkspaceMemory(this.workspaceId).indexFile(path, wrote.content);
          this.noteKitCurrent(path, wrote.content);
          all[path] = wrote.content;
          refreshed.push(path);
        } catch { failed.push(path); }
      }
      layersNote = missingLayersNote(added) + kitVersionNote(refreshed, plan.kept, failed);
    } catch { /* the recipe's own result stands */ }
    return layersNote + await this.installRecipeDependencies(all);
  }

  /**
   * Install the packages these recipe files import and the project does not list yet — only packages a
   * recipe declares, at the version it declares (gameRecipeLayers.recipeDependenciesNeeded). Under the
   * install lock, so it never races the background install; when that install is still busy, or npm
   * fails, the tool result says what to install instead of claiming it was done. The rewritten
   * package.json is recorded through the one write door, so the saved project lists the package too.
   */
  private async installRecipeDependencies(files: Record<string, string>): Promise<string> {
    return (await this.installRecipeDependenciesOutcome(files)).note;
  }

  /** The same install, and what happened — the import path needs to know a busy lock from a done install (Q-862). */
  private async installRecipeDependenciesOutcome(files: Record<string, string>): Promise<{ note: string; outcome: InstallOutcome }> {
    let pkg: string | null = null;
    try { pkg = await this.actuator.readFile(this.workspaceId, 'package.json'); } catch { return { note: '', outcome: 'skipped' }; }
    const needed = recipeDependenciesNeeded(files, pkg);
    if (needed.length === 0) return { note: '', outcome: 'skipped' };
    const r = await this.installDependenciesOutcome(needed, '');
    return { note: `\n\n${r.note}`, outcome: r.outcome };
  }

  /**
   * Replace a recipe result's `Add the dependency: …` line with what happened when we installed it, into
   * the package.json the recipe's files belong to (recipeDependencyLine.ts). A dependency already listed
   * is not installed again; an unreadable manifest is left alone and the line stays as the recipe wrote it.
   */
  private async settleNamedDependencies(content: string, writtenPaths: string[]): Promise<string> {
    const named = namedDependencies(content);
    if (!named) return content;
    const candidates = new Set<string>();
    for (const p of writtenPaths) {
      const parts = String(p).split('/').slice(0, -1);
      for (let i = parts.length; i > 0; i--) candidates.add(parts.slice(0, i).join('/'));
    }
    const withManifest = new Set<string>();
    for (const dir of [...candidates].slice(0, 8)) {
      try { await this.actuator.readFile(this.workspaceId, `${dir}/package.json`); withManifest.add(dir); } catch { /* none there */ }
    }
    const dir = manifestDirFor(writtenPaths, (d) => withManifest.has(d));
    const manifest = dir ? `${dir}/package.json` : 'package.json';
    let pkg: string | null = null;
    try { pkg = await this.actuator.readFile(this.workspaceId, manifest); } catch { return content; }
    const missing = unlistedDependencies(named.deps, pkg);
    if (missing === null) return content;
    const outcome = missing.length === 0
      ? `Dependency already in ${manifest}: ${named.deps.map((d) => d.name).join(', ')} — nothing to install.`
      : await this.installDependencies(missing, dir);
    return content.replace(named.line, outcome);
  }

  /**
   * Install known packages under the npm install lock, record the rewritten manifest, and say honestly
   * what happened — installed, deferred because another install is running, or failed.
   */
  private async installDependencies(deps: ReadonlyArray<{ name: string; version: string; dev: boolean }>, dir: string): Promise<string> {
    return (await this.installDependenciesOutcome(deps, dir)).note;
  }

  private async installDependenciesOutcome(deps: ReadonlyArray<{ name: string; version: string; dev: boolean }>, dir: string): Promise<{ note: string; outcome: InstallOutcome }> {
    const named = deps.map((d) => `${d.name}@${d.version}`).join(', ');
    const base = recipeInstallCommand(deps);
    if (!base) return { note: `Add the dependency: ${named}`, outcome: 'skipped' };
    const cmd = dir ? `cd ${dir} && ${base}` : base;
    const manifest = dir ? `${dir}/package.json` : 'package.json';
    try {
      const started = Date.now();
      const r = await withTimeout(this.actuator.runCommand(this.workspaceId, cmd), 150_000, 'recipe-dependencies');
      try { this.onCommand?.({ command: cmd, exitCode: r.exitCode, stdout: r.stdout || '', stderr: r.stderr || '', durationMs: Date.now() - started }); } catch { /* diagnostics are best-effort */ }
      if (String(r.stdout ?? '').includes(RECIPE_DEPS_BUSY_MARKER)) {
        return { note: `📦 This code needs ${named}. The app's packages are still being installed, so add them when that finishes: npm install ${deps.map((d) => `${d.name}@${d.version}`).join(' ')}${dir ? ` (in ${dir})` : ''}`, outcome: 'busy' };
      }
      if (r.exitCode !== 0) {
        return { note: `📦 Installing ${named} failed (npm exit ${r.exitCode}). Install them before you finish — this code does not compile without them.`, outcome: 'failed' };
      }
      try { this.onFileWrite(manifest, await this.actuator.readFile(this.workspaceId, manifest)); } catch { /* the final save's scan still sees it */ }
      return { note: `📦 Installed ${named} into ${manifest} — this code imports them. Do not install them again.`, outcome: 'installed' };
    } catch {
      return { note: `📦 This code needs ${named} — install them before you finish.`, outcome: 'failed' };
    }
  }

  /**
   * "Property 'playCue' does not exist on type 'MelodyPlayer'" says what is wrong, never what is right
   * (autopsy 0bb437b4). For each such error in the file just written, the declaring module is found among
   * that file's relative imports (at most six reads, only when such an error exists) and its real members
   * are listed. See typeMembers.ts. Best-effort: anything unreadable simply adds nothing.
   */
  private async missingMemberNote(own: TscError[], sources: Record<string, string>): Promise<string> {
    try {
      const wanted = missingMembers(own);
      if (wanted.length === 0) return '';
      const found: Array<MissingMember & { declaredIn: string; members: string[]; library: boolean }> = [];
      const cache = new Map<string, string | null>();
      let reads = 0;
      const text = async (path: string): Promise<string | null> => {
        if (sources[path] !== undefined) return sources[path];
        if (cache.has(path)) return cache.get(path) ?? null;
        if (reads >= 6) return null;
        reads += 1;
        let t: string | null = null;
        try { t = await this.actuator.readFile(this.workspaceId, path); } catch { t = null; }
        cache.set(path, t);
        return t;
      };
      for (const w of wanted) {
        const src = await text(w.file);
        const places = [w.file, ...relativeImports(src ?? '').flatMap((spec) => resolveCandidates(w.file, spec))];
        for (const place of places) {
          const body = await text(place);
          if (typeof body !== 'string') continue;
          const members = declaredMembers(body, w.type);
          if (members) {
            found.push({ ...w, declaredIn: place, members, library: RECIPE_LIBRARY_PATH.test(place) });
            break;
          }
        }
      }
      return memberListNote(found);
    } catch {
      return '';
    }
  }

  /** The previous whole-project write-time error count (failedbr #1248) — null until the first run. */
  private _lastWriteTscErrors: number | null = null;
  private async writeTypecheckNote(sources: Record<string, string>): Promise<string> {
    const s = this._writeTypecheckStats;
    try {
      if (!writeTypecheckEnabled()) return '';
      const paths = Object.keys(sources);
      const tsPaths = paths.filter(shouldTypecheckWrite);
      if (tsPaths.length === 0) { s.skipped += paths.length; s.skippedNotTs += paths.length; return ''; }
      if (s.disabledReason) { s.skipped += tsPaths.length; return ''; }
      // A FAILED READ IS NOT A VERDICT. It stays 'unknown' and is retried on the next TypeScript write,
      // so one sandbox hiccup cannot switch the compiler off for a sixteen-minute build — which is what
      // bb688add's report shows, and why its eleven TS2339 errors were only met five minutes later.
      // A sibling writer may have acknowledged the config through the shared build facts.
      if (s.projectVerdict === 'yes') this._tsProject = 'yes';
      if (shouldProbeTsconfig(this._tsProject, this._tsProbeAttempts)) {
        this._tsProbeAttempts += 1;
        try { await this.actuator.readFile(this.workspaceId, 'tsconfig.json'); this._tsProject = 'yes'; }
        catch (err) {
          // A file that is genuinely ABSENT is a real 'no' and must not be re-probed on every write; a
          // read that failed for any OTHER reason is unknown and gets its retries.
          s.probeFailures += 1;
          if (isMissingFileError(err)) this._tsProject = 'no';
        }
        s.projectVerdict = this._tsProject;
      }
      // A REAL 'no' is the only thing that may stand the compiler down. Everything else either still
      // has probes left (skip this write, ask again on the next one) or has spent them all without an
      // answer — and an unanswered question is not a verdict about the user's project. See
      // `probeExhausted`: we are, by construction, in the middle of writing TypeScript, so the
      // compiler itself is asked in the probe's place.
      if (this._tsProject === 'no') {
        s.skipped += tsPaths.length;
        s.skippedNoTsconfig += tsPaths.length;
        return '';
      }
      const unprobed = probeExhausted(this._tsProject, this._tsProbeAttempts);
      if (this._tsProject !== 'yes' && !unprobed) {
        // Still being retried. The write is skipped, but calling that "the project is not TypeScript"
        // would be the overstatement this whole module exists to refuse.
        s.skipped += tsPaths.length;
        return '';
      }
      // 🔴 EVERY FACT ABOUT A RUN IS A FACT OF THE RUN, NOT OF THE WRITER (autopsy 9c612cdb, Q-983). Writers
      // that arrive during a compile all share the NEXT one, which runs ONE writer's closure. So the run's
      // verdict travels in the shared outcome, and every per-RUN counter (`runs`, `cleanRuns`,
      // `notRunRuns`, `compiledUnprobed`) is counted here, once per execution. Only per-WRITE facts
      // (`skippedNotReady`, the errors quoted to this writer) are counted by each writer below.
      const run = await this._writeTypecheckQueue.run(async (): Promise<WriteTypecheckRunOutcome> => {
        if (unprobed) s.compiledUnprobed += 1;
        const command = writeTypecheckCommand(this.tsBuildInfoId);
        const startedAt = Date.now();
        const skippedBeforeCompile = s.skippedNotReady ?? 0;
        const revisionBeforeCompile = getWorkspaceMemory(this.workspaceId).verificationRevision();
        let r: { stdout: string; stderr: string };
        try {
          r = await withTimeout(this.actuator.runCommand(this.workspaceId, command), WRITE_TYPECHECK_TIMEOUT_MS, 'write-typecheck');
        } catch (err) {
          const timedOut = /timed out/.test(err instanceof Error ? err.message : String(err));
          if (timedOut) {
            s.timeouts += 1;
            if (s.timeouts >= MAX_WRITE_TYPECHECK_TIMEOUTS) {
              s.disabledReason = `the incremental compile took over ${Math.round(WRITE_TYPECHECK_TIMEOUT_MS / 1000)}s ${s.timeouts} times in a row`;
            }
          }
          return noWriteTypecheckVerdict();
        }
        const durationMs = Date.now() - startedAt;
        if (String(r.stdout ?? '').includes(WRITE_TYPECHECK_NOT_READY_MARKER)) {
          const notReadyWhy = writeTypecheckNotReadyReason(r.stdout); // WHICH condition (build 46e2d74b)
          return { ...noWriteTypecheckVerdict(), notReady: true, notReadyWhy };
        }
        s.runs += 1;
        s.elapsedMs += durationMs;
        s.timeouts = 0; // a run that finished resets the consecutive-timeout count
        // The same evidence bridge the `typecheck` tool reports through (autopsy e4ebcb5f): the release
        // gate's typecheck evidence reads recorded commands, and a real compile that ran must be on it.
        try { this.onCommand?.({ command, typecheckProof: { revision: revisionBeforeCompile, project: true }, exitCode: null, stdout: r.stdout || '', stderr: r.stderr || '', durationMs }); }
        catch { /* diagnostics are best-effort */ }
        const combined = `${r.stdout || ''}\n${r.stderr || ''}`.trim();
        // tsc printed nothing at all — the only output that means "clean".
        const silent = combined === '';
        // 🔴 AUTOPSY 12c642ed: a missing compiler also parses to zero errors, and was counted as clean.
        const verdict = tscVerdict(combined);
        const neverRan = verdict === 'not-run' || verdict === 'unknown';
        this.noteCompileOutput(combined, undefined, skippedBeforeCompile, revisionBeforeCompile);
        // A tsc that printed no `error TSxxxx` line is clean; a help page or an install log parses to zero
        // errors too, which is why a clean run here is evidence only through the bridge above, never on its own.
        const errors = parseTscErrors(combined);
        if (neverRan) s.notRunRuns += 1;
        else if (errors.length === 0) {
          s.cleanRuns += 1;
        }
        return { errors, silent, neverRan, notReady: false, notReadyWhy: null };
      });
      let errors = run.errors;
      if (errors === null) {
        if (run.notReady) {
          s.skipped += tsPaths.length;
          s.skippedNotReady = (s.skippedNotReady ?? 0) + tsPaths.length;
          // Counted by the condition that fired, so the report names it (build 46e2d74b: fourteen writes
          // reported as "still being installed" when the tree had only looked stale).
          const why = run.notReadyWhy ?? 'unknown';
          s.notReadyReasons = { ...(s.notReadyReasons ?? {}), [why]: (s.notReadyReasons?.[why] ?? 0) + tsPaths.length };
          // Q-910: a skip puts the question back. Only a clean run AFTER this one answers it, and a
          // clean run BEFORE it compiled a project that did not yet hold these files.
          s.cleanRunCoveredSkips = false;
        }
        return '';
      }
      if (run.neverRan) return '';
      // failedbr #1248: a whole-project run that jumped by ≥3 errors since the last one says so first.
      const trendNote = writeErrorTrendNote(this._lastWriteTscErrors, errors.length);
      this._lastWriteTscErrors = errors.length;
      // A type-only import of a value is a string edit with one correct form — done here, not asked of the
      // model (autopsy 6cd698cc, writeTimeTypecheck.ts). Only in files this build wrote. ONCE per run:
      // every writer that joined it shares the one heal (autopsy 9c612cdb).
      const healedTypeOnly = errors.length > 0 ? await this.typeOnlyHealForRun(run, tsPaths, sources) : null;
      let healedNote = healedTypeOnly ? typeOnlyHealNote(healedTypeOnly.healed) : '';
      if (healedTypeOnly && healedTypeOnly.healed.size > 0) {
        sources = { ...sources, ...healedTypeOnly.files };
        errors = withoutHealedTypeOnly(errors, healedTypeOnly.healed);
        if (errors.length === 0) return healedNote;
      }
      // A contract rename the platform recorded, used as a type (build 9c612cdb, Q-985) — fixed here in files
      // this build wrote; for the rest the contract joins `sources`, where the note's ✏️ advice reads it. ONCE
      // per run, like the heal above: only what the heal ADDS is shared, never the first writer's `sources`.
      const typeRenames = await this.typeRenameHealForRun(run, errors, tsPaths, sources);
      errors = typeRenames.errors;
      sources = { ...sources, ...typeRenames.added };
      healedNote += typeRenames.note;
      if (typeRenames.note && errors.length === 0) return healedNote;
      // The content just written is passed on: it is the ONLY thing that can tell the two causes of
      // "Property 'props' does not exist on type 'X'" apart (does X extend React.Component?), and it is
      // already in hand — no file is read for this. See tscErrorCause.ts.
      // ONE exception, and it is bounded: a "has no exported member" error in the file just written has
      // its remedy in the IMPORTED file, which only that file's text can confirm (autopsy 2a7fa4b0 —
      // BottomNav rewritten three times for an export App.tsx lacked). At most two targets' candidates
      // are read, only when such an error exists, and a read that fails is simply not evidence.
      // A clean run is SAID, so the model does not re-run the compiler to find out (autopsy dfd81a3a).
      if (errors.length === 0) return run.silent
        ? (angularValidationPlan(this.framework) ? angularTypeScriptOnlyWriteNote(tsPaths) : writeTypecheckCleanNote(tsPaths)) : '';
      sources = { ...(await this.exportTargetSources(splitByWrittenFiles(errors, tsPaths).own, sources)), ...sources };
      // Counted by the SAME split the note makes, after the export targets are in hand (they are what
      // tells "add the export there" from "fix it here"). An error that waits on a file not written yet is
      // the entry-first order working as designed: it is reported apart and is not a compile error to
      // remember (autopsy 9c612cdb, Q-989 — the reviewer reads remembered errors as findings).
      const { fixHere, waiting } = splitByRemedy(errors, tsPaths, sources);
      s.ownErrorsSurfaced += fixHere.length;
      s.waitingErrorsSurfaced = (s.waitingErrorsSurfaced ?? 0) + waiting.length;
      // And the ones whose path is proven WRONG rather than early (Q-1029) — counted from the same split,
      // so the number in the summary is the number of notes the model was actually shown. They are part of
      // `fixHere` (that is what `remedyFileFor` returning null means), so this never double-counts a wait.
      s.mistypedImportsSurfaced = (s.mistypedImportsSurfaced ?? 0)
        + fixHere.filter((e) => mistypedImport(e, sources) !== null).length;
      if (fixHere.length > 0) {
        try { getWorkspaceMemory(this.workspaceId).recordError(`write-typecheck: ${fixHere.length} error(s) in ${tsPaths.join(', ')}`); } catch { /* audit best-effort */ }
      }
      // The members of a type the code guessed at (autopsy 0bb437b4) ride after the typecheck's own note.
      const members = await this.missingMemberNote(splitByWrittenFiles(errors, tsPaths).own, sources);
      // Q-3462: a test file's error is said as a release blocker only when the release build compiles test files.
      const releaseExcludesTests = await this.releaseExcludesTests(errors);
      if (members) return trendNote + healedNote + writeTypecheckNote(errors, tsPaths, sources, undefined, { releaseExcludesTests }) + members;
      return trendNote + healedNote + writeTypecheckNote(errors, tsPaths, sources, undefined, { releaseExcludesTests });
    } catch {
      return ''; // the check's own failure must never reach the write's result as anything but silence
    }
  }

  /**
   * The type-only heal for ONE compile, started by the first writer that reaches it and awaited by every
   * other writer that joined the same run (autopsy 9c612cdb). The files the joiners wrote are already in
   * the workspace and in `_writtenPaths` when the run they share starts, so one heal covers them all.
   */
  private typeOnlyHealForRun(run: WriteTypecheckRunOutcome, tsPaths: string[], sources: Record<string, string>): Promise<{ healed: Map<string, Set<string>>; files: Record<string, string> }> {
    let heal = this._typeOnlyHealByRun.get(run);
    if (!heal) {
      heal = this.healTypeOnlyImportsAtWrite(run.errors ?? [], tsPaths, sources);
      this._typeOnlyHealByRun.set(run, heal);
    }
    return heal;
  }

  /**
   * The recorded-rename heal for ONE compile (build 9c612cdb, Q-985), keyed on the shared run exactly as
   * `typeOnlyHealForRun` is: the errors it starts from are the run's errors after the type-only heal, which
   * every joiner holds identically. What is shared is only what the heal ADDS — the contract text and the
   * healed files, the note, the remaining errors — so a joiner keeps its own `sources` for everything else.
   */
  private typeRenameHealForRun(run: WriteTypecheckRunOutcome, errors: TscError[], tsPaths: string[], sources: Record<string, string>): Promise<{
    errors: TscError[]; added: Record<string, string>; note: string;
  }> {
    let heal = this._typeRenameHealByRun.get(run);
    if (!heal) {
      heal = this.healRecordedTypeRenamesAtWrite(errors, tsPaths, sources).then((r) => {
        const added: Record<string, string> = {};
        for (const [path, text] of Object.entries(r.sources)) if (sources[path] !== text) added[path] = text;
        return { errors: r.errors, added, note: r.note };
      });
      this._typeRenameHealByRun.set(run, heal);
    }
    return heal;
  }

  /**
   * Fix TS1361 (a value imported with `import type`) in files THIS build wrote, through the heal write path,
   * and return what landed. The compiler named file, line and name, so the edit is exact; a file the user
   * wrote and this build never touched is left to the model, as before. Best-effort: anything that fails
   * leaves the error to be quoted exactly as it was.
   */
  private async healTypeOnlyImportsAtWrite(errors: TscError[], tsPaths: string[], sources: Record<string, string>): Promise<{ healed: Map<string, Set<string>>; files: Record<string, string> }> {
    const none = { healed: new Map<string, Set<string>>(), files: {} as Record<string, string> };
    try {
      if (!typeOnlyWriteHealEnabled()) return none;
      const targets = typeOnlyHealTargets(errors, new Set([...tsPaths, ...this._writtenPaths]));
      if (targets.length === 0) return none;
      const before: Record<string, string> = {};
      for (const file of new Set(targets.map((e) => e.file))) {
        const known = sources[file];
        const content = typeof known === 'string' ? known : await this.actuator.readFile(this.workspaceId, file).catch(() => null);
        if (typeof content === 'string') before[file] = content;
      }
      const fix = fixTypeOnlyValueImportsFromErrors(before, targets);
      const named = healedTypeOnlyNames(fix.fixed);
      const healed = new Map<string, Set<string>>();
      const files: Record<string, string> = {};
      for (const [file, names] of named) {
        const after = fix.files[file];
        if (typeof after !== 'string' || after === before[file]) continue;
        if (healWouldOscillate(this.workspaceId, file, after)) continue;
        if (await this.landHealWrite(file, after, before[file], 'type-only-value-import')) { healed.set(file, names); files[file] = after; }
      }
      return { healed, files };
    } catch {
      return none;
    }
  }

  /**
   * TS2749 on a name the PLATFORM renamed (build 9c612cdb, Q-985 — contractRenames.ts). The contract file's
   * header records each rename (`// renamed: VideoList -> VideoListData (…)`); it is read only when such an
   * error exists. In files this build wrote, the old name in a plain type position becomes the new one and
   * is imported from the contract module, through the heal write path; everything else — a user's own file,
   * `ComponentProps<VideoList>` where `typeof` is right, a record the contract does not back — is left to the
   * model with the ✏️ advice, which `writeTypecheckNote` reads from the contract this adds to `sources`.
   * Best-effort: anything that fails returns the errors and sources exactly as they came in.
   */
  private async healRecordedTypeRenamesAtWrite(errors: TscError[], tsPaths: string[], sources: Record<string, string>): Promise<{
    errors: TscError[]; sources: Record<string, string>; note: string;
  }> {
    const none = { errors, sources, note: '' };
    try {
      if (!errors.some((e) => valueUsedAsTypeName(e) !== null)) return none;
      let contract: { path: string; source: string } | null = null;
      for (const path of CONTRACT_PATH_CANDIDATES) {
        const known = sources[path];
        const source = typeof known === 'string' ? known
          : await withTimeout(this.actuator.readFile(this.workspaceId, path), 5_000, 'write-typecheck-contract').catch(() => null);
        if (typeof source === 'string' && contractRenamesFromSource(source).length > 0) { contract = { path, source }; break; }
      }
      if (!contract) return none;
      const renames: ContractRename[] = contractRenamesFromSource(contract.source);
      const withContract = { errors, sources: { ...sources, [contract.path]: contract.source }, note: '' };
      if (!contractRenameHealEnabled()) return withContract;
      const mine = new Set([...tsPaths, ...this._writtenPaths]);
      const recorded = new Set(renames.map((r) => r.from));
      const targetFiles = [...new Set(errors.filter((e) => mine.has(e.file) && recorded.has(valueUsedAsTypeName(e) ?? '')).map((e) => e.file))];
      if (targetFiles.length === 0) return withContract;
      const before: Record<string, string> = {};
      for (const file of targetFiles) {
        const known = sources[file];
        const content = typeof known === 'string' ? known : await this.actuator.readFile(this.workspaceId, file).catch(() => null);
        if (typeof content === 'string') before[file] = content;
      }
      const fix = fixRecordedTypeRenames(before, errors.filter((e) => e.file in before), renames, contract);
      const landed = new Set<string>();
      const files: Record<string, string> = {};
      for (const file of new Set(fix.fixed.map((f) => f.file))) {
        const after = fix.files[file];
        if (typeof after !== 'string' || after === before[file]) continue;
        if (healWouldOscillate(this.workspaceId, file, after)) continue;
        if (await this.landHealWrite(file, after, before[file], 'recorded-type-rename')) { landed.add(file); files[file] = after; }
      }
      if (landed.size === 0) return withContract;
      return {
        errors: errorsAfterTypeRenames(errors, fix, landed),
        sources: { ...withContract.sources, ...files },
        note: typeRenameHealNote(fix.fixed.filter((f) => landed.has(f.file))),
      };
    } catch {
      return none;
    }
  }

  async dispatch(call: ToolUse, agent: AgentRole = 'architect', opts?: { signal?: AbortSignal }): Promise<ToolResult> {
    assertCanaryLegacyAllowed('builder-function-tools');
    if (opts?.signal) return runWithToolSignal(opts.signal, () => this.dispatch(call, agent));
    // An array or object argument an engine sent as JSON text is read as what it says (toolArgumentShape.ts).
    const shaped = withStructuredArguments(call.input, catalogDef(call.name));
    if (shaped !== call.input) call = { ...call, input: shaped as ToolUse['input'] };
    // Secret redaction (R1.1, roadmap §3.2): tool_call input and tool_result summaries are
    // streamed to the user's screen, so a command/output that inlines an API key, a .env value
    // or a connection-string password must be masked BEFORE it is shown. We redact ONLY the
    // user-visible event surface (input + summary + error message) — the model-facing `content`
    // is left intact so edit_file's exact-string matching never breaks on a redacted value.
    this.events?.emit({
      type: 'tool_call',
      agent,
      tool: call.name as ToolName,
      input: redactDeep(call.input),
      callId: call.id,
      ts: Date.now(),
    });
    try {
      // Browser tools return a screenshot image alongside their text; everything else is text.
      const visual = call.name === 'screenshot' || call.name === 'browser_action' || call.name === 'find_ui_element'
        ? await this.runVisual(call)
        : null;
      this.flushUnrecordedWrites(); // anything written outside a tool call, before this one runs
      const writtenBefore = new Set(this._writtenPaths);
      let content: string;
      try {
        content = visual ? visual.content : await this.run(call, agent);
      } finally {
        this.flushUnrecordedWrites(); // every write this call made reaches the saved project
      }
      // A RECIPE'S DEPENDENCY IS INSTALLED, NOT NAMED (recipeDependencyLine.ts) — one door for every recipe.
      // 🔴 AUTO PREVIEW (autopsy 778d7c58): a bash that brought the dev server UP used to end with the hint
      // "call update_preview" — and the user, seeing nothing, pressed Stop at 76 s, one tool call before the
      // preview. A dev server that is UP and not yet published is published HERE, by the platform, every
      // time — whichever command started it. Kill switch AGENTV3_AUTO_PREVIEW=off.
      if (!visual && call.name === 'bash' && shouldAutoPublishPreview(content, this.previewPublished)) {
        const port = parseDevServerHealthLine(content)!.port!;
        try {
          const pv = await this.run({ id: `${call.id}-auto-preview`, name: 'update_preview', input: { port } } as ToolUse, agent);
          content = `${content}\n\n[platform] The live preview was published automatically on port ${port} — do NOT call update_preview again.\n${pv.slice(0, 400)}`;
        } catch (e) {
          content = `${content}\n\n[platform] Automatic preview on port ${port} did not publish (${e instanceof Error ? e.message.slice(0, 200) : String(e)}).`;
        }
      }
      const recipeCalled = call.name === 'run_recipe'
        ? String((call.input as Record<string, unknown> | undefined)?.name ?? '')
        : call.name;
      if (!visual && isRecipeName(recipeCalled)) {
        try { content = await this.settleNamedDependencies(content, [...this._writtenPaths].filter((p) => !writtenBefore.has(p))); }
        catch { /* the recipe's own result stands */ }
      }
      this.events?.emit({
        type: 'tool_result',
        agent,
        callId: call.id,
        ok: !visual?.isError,
        summary: redactSecrets(summarize(withoutDeletedImportNote(content))),
        ts: Date.now(),
      });
      return { tool_use_id: call.id, content, is_error: visual?.isError ?? false, image: visual?.image };
    } catch (err) {
      if (err instanceof ToolRefusal) {
        this.events?.emit({
          type: 'tool_result',
          agent,
          callId: call.id,
          ok: false,
          summary: redactSecrets(summarize(err.message)),
          ts: Date.now(),
        });
        return { tool_use_id: call.id, content: err.message, is_error: true };
      }
      const message = err instanceof Error ? err.message : String(err);
      this.events?.emit({
        type: 'tool_result',
        agent,
        callId: call.id,
        ok: false,
        summary: redactSecrets(message),
        ts: Date.now(),
      });
      return { tool_use_id: call.id, content: `Error: ${message}`, is_error: true };
    }
  }

  /**
   * Browser tools (screenshot / browser_action) — return a text summary PLUS the screenshot so
   * the model can SEE the page. Requires a real sandbox with a browser; degrades to an honest
   * "not available" message on Local/Docker actuators (or any actuator that lacks the method).
   */
  /**
   * Run a tool that belongs to a service the user connected.
   *
   * Every refusal returns TEXT rather than throwing. A throw here becomes a build failure, and a
   * stranger's server being down must never fail a build that was otherwise fine — the model reads
   * the sentence, learns the tool is unavailable, and carries on with what the user actually asked.
   */
  private async runExternalTool(call: ToolUse): Promise<string> {
    const parsed = parseToolName(call.name);
    if (!parsed) return `The connected tool ${call.name} could not be identified, so it was not run.`;
    // Resolve against the tools we ACTUALLY fetched and sanitised at the start of this build — never
    // against the name the model produced. A model that invents `ext__x__y` therefore reaches nothing:
    // the only callable tools are ones a connected server really advertised.
    const tool = this.mcpTools.find((t) => t.name === call.name);
    const server = this.mcpServers.find((sv) => sv.id === parsed.serverId);
    if (!tool || !server) {
      return `There is no connected tool called ${call.name}. Use one of the tools listed for this build.`;
    }
    const args = (call.input && typeof call.input === 'object' && !Array.isArray(call.input))
      ? call.input as Record<string, unknown>
      : {};
    return await callRemoteTool(server, tool, args);
  }

  private async runVisual(call: ToolUse): Promise<{ content: string; isError?: boolean; image?: { base64: string; mimeType: string } }> {
    const input = call.input;
    if (call.name === 'find_ui_element') {
      if (!this.actuator.scanUiElements) {
        return { content: 'find_ui_element requires a real cloud sandbox (set E2B_API_KEY) — not available here.' };
      }
      const url = reqStr(input, 'url');
      const query = reqStr(input, 'query');
      const target = classifyBrowseTarget(url);
      if (target.kind === 'blocked') return { content: `Cannot open that address. ${target.reason}` };
      const scan = await this.actuator.scanUiElements(this.workspaceId, url);
      // A FAILED scan and an EMPTY page are different facts, and conflating them would manufacture a
      // false "it is not there" — the opposite of what this tool exists to guarantee.
      if (!scan.scanned) {
        return { content: `Could not scan ${url} — the headless browser was unavailable or the page did not load. This is NOT evidence that the element is absent; say so honestly and try the preview URL again, rather than concluding anything about the element.` };
      }
      return { content: formatUiFindings(scan.elements as ScannedElement[], query) };
    }
    if (call.name === 'screenshot') {
      if (!this.actuator.screenshot) {
        return { content: 'Screenshots require a real cloud sandbox (set E2B_API_KEY) — not available here.' };
      }
      const url = reqStr(input, 'url');
      // The sandbox browser may reach its own dev server or the public web — never an internal
      // infrastructure address. See lib/browseTarget.ts for why this guard exists.
      const target = classifyBrowseTarget(url);
      if (target.kind === 'blocked') return { content: `Cannot open that address. ${target.reason}` };
      const width = typeof input.width === 'number' ? input.width : undefined;
      const height = typeof input.height === 'number' ? input.height : undefined;
      const viewport = width && height ? { width, height } : undefined;
      const shot = await this.actuator.screenshot(this.workspaceId, url, viewport);
      return {
        content: `Screenshot of ${url} captured (${viewport ? `${viewport.width}×${viewport.height}` : '1280×720'}). The image is attached — inspect it for layout/visual issues.`,
        image: { base64: shot.base64, mimeType: shot.mimeType },
      };
    }
    // browser_action
    if (!this.actuator.browserAction) {
      return { content: 'Browser interaction requires a real cloud sandbox (set E2B_API_KEY) — not available here.' };
    }
    const action = reqStr(input, 'action');
    if (!BROWSER_ACTIONS.includes(action as BrowserActionName)) {
      return { content: `browser_action: unknown action "${action}". Valid: ${BROWSER_ACTIONS.join(', ')}.` };
    }
    const navUrl = optStr(input, 'url');
    if (navUrl) {
      const target = classifyBrowseTarget(navUrl);
      if (target.kind === 'blocked') return { content: `Cannot open that address. ${target.reason}` };
    }
    const dir = input.direction;
    const direction: 'up' | 'down' | undefined = dir === 'up' ? 'up' : dir === 'down' ? 'down' : undefined;
    const args = {
      selector: optStr(input, 'selector'),
      text: optStr(input, 'text'),
      url: optStr(input, 'url'),
      direction,
    };
    const res = await this.actuator.browserAction(this.workspaceId, action as BrowserActionName, args);
    const routeNote = args.url ? await this.paramRouteNote(args.url) : '';
    return {
      isError: /^ERROR:/i.test(res.result),
      content: `Browser ${action}${args.selector ? ` on "${args.selector}"` : ''}${args.url ? ` → ${args.url}` : ''}: ${res.result}.${res.screenshot ? ' Screenshot attached.' : ''}${routeNote}`,
      image: res.screenshot ? { base64: res.screenshot, mimeType: 'image/png' } : undefined,
    };
  }

  /**
   * When a URL the agent opened is served only by a `:param` route, say so (routerPaths.paramOnlyMatch,
   * autopsy 2b1f845e). Reads at most three router files; '' on anything unreadable. Never throws.
   */
  private async paramRouteNote(url: string): Promise<string> {
    try {
      let path: string;
      try { path = new URL(url).pathname; } catch { path = url.startsWith('/') ? url : ''; }
      if (!path || path === '/') return '';
      const routes: DeclaredRoute[] = [];
      for (const f of ['src/App.tsx', 'src/main.tsx', 'src/router.tsx']) {
        try { routes.push(...declaredRoutes(await this.actuator.readFile(this.workspaceId, f))); } catch { /* absent */ }
      }
      const hit = paramOnlyMatch(path, routes);
      return hit
        ? `\nNOTE: the app has no \`${path}\` route — this path matched \`${hit}\`, so the page shown is that route with "${path.split('/').filter(Boolean).pop()}" as its parameter. A screen switched by state is reached by pressing its control on \`/\`, not by a URL.`
        : '';
    } catch { return ''; }
  }

  /**
   * Refuse CREATING a parallel copy of a module that already exists under a different convention root
   * (app/ vs src/ vs src/app/) — the TaskForge duplicate-tree origin. Returns a refusal message, or null
   * when the write is fine. Uses the in-memory graph (no I/O); a stale/incomplete graph only ever misses
   * a duplicate (safe), never wrongly refuses. Kill switch: AGENTV3_DUP_MODULE_GUARD=off.
   */
  private duplicateModuleRefusal(path: string): string | null {
    if (envKillSwitch('AGENTV3_DUP_MODULE_GUARD')) return null;
    let known: string[] = [];
    try { known = getWorkspaceMemory(this.workspaceId).graph().files; } catch { return null; }
    const dup = duplicateModuleTarget(path, known);
    if (!dup) return null;
    try {
      getWorkspaceMemory(this.workspaceId).recordAudit(`[BLOCKED-DUPLICATE-MODULE] refused parallel copy ${path} (module already at ${dup})`);
    } catch { /* audit best-effort */ }
    return `❌ A copy of this module already exists at "${dup}". Do NOT create a second copy at "${path}" ` +
      `under a different directory convention (app/ vs src/ vs src/app/) — two copies of the same component ` +
      `drift apart and break the build. EDIT the existing file at "${dup}" in place, or import from it. Use ` +
      `ONE directory convention for the whole app.`;
  }

  /**
   * WRITE-TIME Rules-of-Hooks guard (M1-S1.1, prevent-not-heal): after a React file is written/edited,
   * return a steering note for any Rules-of-Hooks violation so the model fixes the runtime-crashing hook
   * IN THE SAME TURN — before the build ships it (the post-build readiness gate stays the backstop). The
   * deterministic AST analysis is fast and gated to React source internally; best-effort ('' on anything),
   * never blocks a write. Kill switch AGENTV3_HOOKS_WRITE_GUARD=off.
   */
  /**
   * WRITE-TIME duplicate-import guard (build-report autopsy 2026-08-01, buildId 1047276c): a weak model
   * re-imports a symbol already imported (e.g. main.tsx default-imports ErrorBoundary and the model adds a
   * named import of the same) — esbuild parses it clean, so nothing catches it, but the in-browser preview
   * rejects it with "Duplicate declaration" and the user sees a BROKEN preview. Remove the fully-redundant
   * duplicate here so it is never born. Pure + safe (only drops a binding that already exists); emits an
   * honest narration when it fires. Source files only. Kill switch AGENTV3_DUP_IMPORT_GUARD=off.
   */
  /**
   * 🔁 A GLOBAL STYLESHEET IS IMPORTED ONCE, AT THE ENTRY — and that is settled AT THE WRITE (autopsy db07e0af).
   * The architect's `src/App.tsx` imported `./index.css`, which the starter's `src/main.tsx` already imports. The
   * second line is a no-op for a global sheet, and the end-of-build integrity pass removed it — AFTER the app had
   * first rendered, as one of eleven post-green writes. The fix has exactly one right answer
   * (`dedupeStylesheetImports`, autopsy 33812996), so it runs here, before the file lands, and the model is told.
   * Only an app-wide sheet the entry already imports, only a side-effect import line, never the entry itself.
   * Kill switch: AGENTV3_DUP_IMPORT_GUARD (the same as the duplicate-import guard above). Never throws.
   */
  private async dropEntryCoveredStylesheet(path: string, content: string): Promise<{ content: string; note: string }> {
    const none = { content, note: '' };
    try {
      if (envKillSwitch('AGENTV3_DUP_IMPORT_GUARD')) return none;
      if (!/\.(tsx?|jsx?)$/i.test(path) || !/import\s+['"][^'"]+\.css['"]/.test(content)) return none;
      const entries = ['src/main.tsx', 'src/main.jsx', 'src/main.ts', 'src/index.tsx', 'src/index.jsx', 'main.tsx'];
      if (entries.includes(path)) return none;
      let entry: string | null = null;
      let entryContent = '';
      for (const p of entries) {
        try { entryContent = await this.actuator.readFile(this.workspaceId, p); entry = p; break; } catch { /* next */ }
      }
      if (!entry) return none;
      const out = dedupeStylesheetImports({ [entry]: entryContent, [path]: content });
      const mine = out.removed.filter((r) => r.from === path && isAppWideStylesheet(r.stylesheet.replace(/^\.?\/+/, '')));
      if (mine.length === 0 || typeof out.files[path] !== 'string') return none;
      const sheets = mine.map((r) => `\`${r.stylesheet}\``).join(', ');
      return {
        content: out.files[path],
        note: `\n🔧 Removed the import of ${sheets} from ${path} — ${entry} already imports it, and a global stylesheet applies once whoever imports it. Import global styles only in ${entry}.`,
      };
    } catch { return none; }
  }

  private dedupeImportsForSource(path: string, content: string, agent: AgentRole): string {
    if (envKillSwitch('AGENTV3_DUP_IMPORT_GUARD')) return content;
    if (!/\.(tsx?|jsx?|mjs|cjs)$/i.test(path || '')) return content;
    try {
      const { content: next, removed } = dedupeDuplicateImports(content);
      if (removed.length > 0) {
        this.narrate('fix.duplicateImports', { count: removed.length, file: path }, agent);
        try { getWorkspaceMemory(this.workspaceId).recordAudit(`[DUP-IMPORT] removed ${removed.length} duplicate import(s) in ${path}: ${removed.join('; ')}`); } catch { /* audit best-effort */ }
      }
      return next;
    } catch { return content; }
  }

  /**
   * EVERY WRITE DOOR GETS THE SAME STEERING (autopsy 6bae5835, 2026-09-27).
   *
   * The write-time typecheck reached all four doors (`write_file`, `write_files_batch`, `edit_file`,
   * `replace_symbol`); the accessibility/design note (autopsy 31dc61fd) and the test-import check
   * reached ONE — `write_file` — and the hooks guard three. So a label the model left out in an
   * `edit_file`, the dominant door on every edit build, was never mentioned while the file was open,
   * and the release gate found it after the app had been proven green, when Green Freeze forbids the
   * repair. The instance was fixed on one lane; this is the class: ONE list of notes, every door asks
   * it, and a fifth note added here reaches all four by construction.
   *
   * Order is the one `write_file` always used (hooks → imports → typecheck → quality). Each part is
   * best-effort on its own and can only append a sentence — never block, fail or change a write.
   */
  /**
   * A file in the same directory whose name differs only in letter case (autopsy Sur Taal). The directory
   * is listed fresh each time: parallel specialists each have their own dispatcher, and the twin is the
   * file a SIBLING wrote a moment ago, which no cached listing has seen. Never throws.
   */
  private async caseTwinNoteFor(path: string): Promise<string> {
    try {
      if (!caseTwinCheckable(path)) return '';
      const slash = path.lastIndexOf('/');
      const dir = slash < 0 ? '.' : path.slice(0, slash);
      if (!/^[\w@./-]+$/.test(dir)) return '';
      const listed = await withTimeout(this.actuator.runCommand(this.workspaceId, `ls -1 '${dir}' 2>/dev/null`), 5_000, 'case-twin-ls');
      const twins = caseOnlyTwins(path, String(listed?.stdout ?? '').split('\n'));
      return caseTwinNote(path, twins);
    } catch {
      return '';
    }
  }

  /** Once per agent: screens are being written and the entry is still our starter (see `entryLateNote`). */
  private _entryLateNoted = false;
  private async entryLateNoteFor(paths: readonly string[]): Promise<string> {
    if (this._entryLateNoted || this._starterExpected || !paths.some(isUiComponentPath)) return '';
    try {
      const screens = [...this._writtenPaths].filter(isUiComponentPath);
      if (screens.length < MIN_SCREENS_BEFORE_NOTE) return '';
      const starter = await entryIsStillTheStarter(
        (path) => withTimeout(this.actuator.readFile(this.workspaceId, path), 5_000, 'entry-late-read'),
      );
      if (!starter) return '';
      const note = entryLateNote(screens);
      if (note) this._entryLateNoted = true;
      return note;
    } catch { return ''; }
  }

  /** The last provisional entry the platform wrote (entryAutoWire.ts) — rewritten only while it is still ours. */
  private _autoWiredEntry: string | null = null;
  /**
   * 🔴 SCREENS ON DISK, STARTER ON SCREEN (autopsy ca99778e). When this agent has written screens and the entry is
   * still our starter — or our own earlier shell — the platform writes a provisional src/App.tsx that mounts them,
   * so the user's preview shows the app being built. Never over a real entry; never on a module turn that does not
   * own the entry. Returns the note the writer reads, or ''.
   */
  private async entryAutoWireFor(files: Record<string, string>): Promise<string> {
    if (!entryAutoWireEnabled() || this._starterExpected) return '';
    const paths = Object.keys(files ?? {}).map((p) => p.replace(/^\.?\/+/, ''));
    if (paths.some((p) => STARTER_ENTRY_PATHS.includes(p))) { this._autoWiredEntry = null; return ''; }
    if (!paths.some(isUiComponentPath)) return '';
    try {
      const read = async (path: string): Promise<string> => (path in files ? files[path] : await withTimeout(this.actuator.readFile(this.workspaceId, path), 5_000, 'entry-autowire-read'));
      let entryPath = '';
      let current: string | null = null;
      for (const p of ['src/App.tsx', 'src/App.jsx']) {
        try {
          const c = await withTimeout(this.actuator.readFile(this.workspaceId, p), 5_000, 'entry-autowire-entry');
          if (typeof c === 'string') { entryPath = p; current = c; break; }
        } catch { /* try the next */ }
      }
      if (!entryPath || typeof current !== 'string') return '';
      // Ours to (re)write only while it is byte-for-byte our starter, or the exact shell THIS agent last wrote —
      // a shell another agent wrote lists screens this one never saw, so it is not rewritten from here.
      const ours = this._autoWiredEntry !== null && current === this._autoWiredEntry;
      if (!ours && (isAutoWiredEntry(current) || !(await entryIsStillTheStarter(
        (path) => withTimeout(this.actuator.readFile(this.workspaceId, path), 5_000, 'entry-autowire-starter'),
      )))) return '';
      const written = [...this._writtenPaths].map((p) => p.replace(/^\.?\/+/, ''));
      if (written.filter(isUiComponentPath).length < MIN_SCREENS_BEFORE_NOTE) return '';
      const screens: WiredExport[] = [];
      const skipped: string[] = [];
      let provider: WiredExport | null = null;
      for (const p of written.filter(isUiComponentPath).sort()) {
        let content = '';
        try { content = String(await read(p) ?? ''); } catch { continue; }
        if (!provider) provider = childrenOnlyProvider(p, content);
        if (!isScreenPath(p)) continue;
        const exp = zeroPropExport(p, content);
        if (exp) screens.push(exp); else skipped.push(p);
      }
      if (screens.length === 0) return '';
      const next = autoWiredEntry(screens.slice(0, 8), entryPath, provider);
      if (next === current) return '';
      await this.inPlatformPass('entry-autowire', () => this.actuator.writeFile(this.workspaceId, entryPath, next));
      this._autoWiredEntry = next;
      try { this.onFileWrite?.(entryPath, next); } catch { /* durable mirror is best-effort */ }
      try { this.state?.recordFileChange({ path: entryPath, kind: 'modify' }, 'architect'); } catch { /* UI count is best-effort */ }
      // The shell IS the entry write the two notes asked for — neither is said after it.
      this._entryLateNoted = true; this._entryFirstNoted = true;
      return autoWiredNote(entryPath, screens.slice(0, 8), skipped);
    } catch { return ''; }
  }

  private async writeSteeringNotes(files: Record<string, string>): Promise<string> {
    const paths = Object.keys(files ?? {});
    if (paths.length === 0) return '';
    // A platform writer reads no tool result (unreadWrites.ts, autopsy db07e0af): its packages are still installed
    // — the app needs them — but no typecheck is run and no once-per-build note is spent on it.
    if (writesAreUnread()) {
      try { await this.importedRecipeDependencyNote(files); } catch { /* an install is best-effort here, as at any write */ }
      return '';
    }
    const hooks = await this.hookWriteNote(files);
    let imports = '';
    for (const p of paths) {
      imports += await importCheckNote(p, files[p], { readFile: (f: string) => this.actuator.readFile(this.workspaceId, f) });
    }
    // 📦 Installed BEFORE the typecheck below, so the compile after a hand-written `import * as THREE from
    // 'three'` sees the package instead of quoting "Cannot find module" (build 46e2d74b, L-07).
    const installed = await this.importedRecipeDependencyNote(files);
    const typecheck = await this.writeTypecheckNote(files);
    let quality = '';
    for (const p of paths) {
      try {
        const q = qualityNote(p, files[p]);
        if (q) {
          quality += q;
          // Counted so the end-of-build lint can tell "noted and ignored" from "never noted".
          const noted = this._writeTypecheckStats.qualityNotedFiles;
          if (!noted.includes(p)) noted.push(p);
        }
      } catch { /* a note is best-effort */ }
    }
    // A whole-store dependency that loops the app forever (autopsy 6a4a799f) — said while the file is open.
    let storeLoop = '';
    try { storeLoop = storeEffectLoopNote(files); } catch { /* a note is best-effort */ }
    // A `this`-reading method handed out uncalled (autopsy 6cd698cc — the theme button). See detachedMethod.ts.
    try { storeLoop += detachedMethodNote(files); } catch { /* a note is best-effort */ }
    try { storeLoop += deadStoreSubscriptionNote(files); } catch { /* a note is best-effort */ } // failedbr #1179
    // An `nb-` class the kit does not have and nothing defines (autopsy 466c260a) — said while the file
    // is open, instead of by the end-of-build check inside a four-minute heal.
    const invented = await this.inventedKitClassNotes(files);
    // Any other custom class nothing defines (autopsy a5b661c8) — the end-of-build check's own question.
    const undefinedCss = await this.undefinedClassNotes(files);
    // An XSS sink or a hardcoded secret (autopsy 466c260a) — the readiness scan saw three sinks only after
    // the app was green, where nothing repairs; the same scan runs here, with the file still open.
    let security = '';
    for (const p of paths) {
      try { security += securityWriteNote(p, files[p]); } catch { /* a note is best-effort */ }
      // A made-up result or made-up people (autopsy 33812996) — the builder hears it with the file open.
      try { security += fakeResultWriteNote(p, files[p]); } catch { /* a note is best-effort */ }
      // A login / payment / OTP / email that only pretends (admin 2026-10-04, NO FAKE BUTTON) — said while
      // the file is open, where the real provider is cheapest to wire. Kill switch AGENTV3_NO_FAKE_FEATURES=off.
      try { if (noFakeFeaturesEnabled()) security += fakeFeatureWriteNote(p, files[p]); } catch { /* a note is best-effort */ }
      // A page that returns null / a hook that returns {} to quiet tsc (failedbr #745, Q-3204) — while the file is open.
      try { if (noFakeFeaturesEnabled()) security += hollowFeatureWriteNote(p, files[p]); } catch { /* a note is best-effort */ }
      // An AI provider called from the page with a key the page must hold (autopsy e52cebbf, Q-730).
      try { security += browserAiKeyWriteNote(p, files[p]); } catch { /* a note is best-effort */ }
      // An SVG imported in two plugins' styles at once (Q-2766, BR2001) — the exact one-line fix, file still open.
      try { security += mixedSvgImportWriteNote(p, files[p]); } catch { /* a note is best-effort */ }
      // An uploaded file read into text, headed for a store that holds 5 MB (autopsy 68f0a486, Q-542) — once per
      // build, with the IndexedDB file store the right fix needs, while the file is still open.
      if (!this._uploadStorageNoted) {
        try {
          const n = uploadStorageWriteNote(p, files[p]);
          if (n) { security += n; this._uploadStorageNoted = true; }
        } catch { /* a note is best-effort */ }
      }
    }
    // A second index.html in public/ shadows a Vite app's real entry (autopsy 876afca9) — said while open.
    let shadow = '';
    for (const p of paths) {
      try { shadow += entryShadowNote(p, this.framework ?? 'vite-react'); } catch { /* a note is best-effort */ }
      // A pdf.js worker loaded from a CDN path built from the version (autopsy 981ce4cc) — said while open.
      try { shadow += cdnPdfWorkerNote(p, files[p]); } catch { /* a note is best-effort */ }
      // `icons.tsx` beside `Icons.tsx` (autopsy Sur Taal) — said while the file is open.
      shadow += await this.caseTwinNoteFor(p);
      // A word that mixes two scripts ("अरijit", same autopsy) — said while the file is open.
      try { shadow += mixedScriptWriteNote(p, files[p]); } catch { /* a note is best-effort */ }
    }
    // At a STYLESHEET write, every screen's classes still without a rule; and a page's own design defects
    // (autopsy e6d46cde) — both used to wait for a 100-second repair pass after the app was done. A SCREEN
    // write's own undefined classes are `undefinedClassNotes` above, never repeated here.
    // A game only a keyboard can play (admin 2026-09-30: "mobile first") — once per build, file open.
    let touch = '';
    if (!this._touchGameNoted && touchGameNoteEnabled()) {
      for (const p of paths) {
        try {
          if (isKeyboardOnlyGame(p, files[p])) { touch = touchPlayableNote(p); this._touchGameNoted = true; break; }
        } catch { /* a note is best-effort */ }
      }
    }
    // 🏎️ A hand-written vehicle that will look or drive backwards (admin 2026-10-11, build 46e2d74b: "car ulti
    // chal rahi hai") — read by code shape, once per build, pointing at the kit that does it right.
    let vehicle = '';
    if (!this._vehicleShapeNoted) {
      try {
        for (const p of paths) this._vehicleShapeIndex.set(p, vehicleShapeHalves(p, files[p]));
        const found = vehicleShapeFindings(this._vehicleShapeIndex);
        if (found.length > 0) { vehicle = handWrittenVehicleNote(found); this._vehicleShapeNoted = true; }
      } catch { /* a note is best-effort */ }
    }
    // ⛰️ A hand-written road, rail or driven y that ignores the hills (admin 2026-11-02, build be6aae96) — a
    // note once per build with the file open; never a build failure.
    if (!this._groundShapeNoted) {
      try {
        for (const p of paths) this._groundShapeIndex.set(p, groundShapeHalves(p, files[p]));
        const found = groundShapeFindings(this._groundShapeIndex);
        if (found.length > 0) { vehicle += handWrittenGroundNote(found); this._groundShapeNoted = true; }
      } catch { /* a note is best-effort */ }
    }
    // ⛰️ Ground without the shared contact module is not a one-time note: it is attached on every write
    // until standOnGround / driveVehicle / groundScene is in the project (owner 2026-11-23).
    try {
      for (const p of paths) if (typeof files[p] === 'string') this._groundContactIndex.set(p, files[p]);
      vehicle += missingGroundContact(this._groundContactIndex);
      vehicle += missingCityGround(this._groundContactIndex);
      vehicle += missingEnterableHouses(this.userRequest ?? '', this._groundContactIndex);
      vehicle += missingBulletCollision(this.userRequest ?? '', this._groundContactIndex);
    } catch { /* a note is best-effort */ }
    // ✋ PLAYER.holds names a model the game has not saved (BR #2535): attached on every write of player.ts until it is.
    if (typeof files[PLAYER_FILE_PATH] === 'string' && heldSubjects(files[PLAYER_FILE_PATH]).length > 0) {
      try {
        const saved = typeof files[ASSET_MODELS_PATH] === 'string'
          ? files[ASSET_MODELS_PATH]
          : await this.actuator.readFile(this.workspaceId, ASSET_MODELS_PATH).catch(() => '');
        vehicle += missingHeldModels(files[PLAYER_FILE_PATH], saved);
      } catch { /* a note is best-effort */ }
    }
    // 🌱 A feature that lays its own map-scale land in an OPEN WORLD (failedbr #2495) — only when src/game/world.ts exists,
    // looked up once, and only after the scan above found such a plane. Its own flag: the ground note above is untouched.
    if (!this._ownLandNoted) {
      try {
        for (const p of paths) this._groundShapeIndex.set(p, groundShapeHalves(p, files[p]));
        if (ownLandFindings(this._groundShapeIndex, true).length > 0) {
          if (!this._openWorldKnown) {
            this._openWorldKnown = typeof files[GAME_WORLD_FILE_PATH] === 'string'
              || await this.actuator.readFile(this.workspaceId, GAME_WORLD_FILE_PATH).then(() => true, () => false);
          }
          const own = ownLandFindings(this._groundShapeIndex, this._openWorldKnown);
          if (own.length > 0) { vehicle += ownLandNote(own); this._ownLandNoted = true; }
        }
      } catch { /* a note is best-effort */ }
    }
    // 🛣️ A race the user did not describe that drives a car on no endless track (owner 2026-11-18: "race bas 10-12
    // second ke baad track khatam ho jata hai") — once per build, naming the exact call.
    if (this._endlessRaceCourse && !this._raceCourseNoted) {
      try {
        for (const p of paths) this._raceCourseIndex.set(p, raceCourseHalves(p, files[p]));
        const finding = raceCourseFinding(this._raceCourseIndex);
        if (finding) { vehicle += endlessRaceCourseNote(finding); this._raceCourseNoted = true; }
      } catch { /* a note is best-effort */ }
    }
    // 🎬 A body of the game's own that reads Fire / Attack / Jump and never plays a pose (admin 2026-11-19: "goli chalne
    // lagi par character goli chalate huye dikha nahi") — once per build, while the file is open.
    if (!this._actionPoseNoted) {
      try {
        for (const p of paths) this._actionPoseIndex.set(p, actionPoseHalves(p, files[p]));
        const finding = actionPoseFinding(this._actionPoseIndex);
        if (finding) { vehicle += actionPoseNote(finding); this._actionPoseNoted = true; }
      } catch { /* a note is best-effort */ }
    }
    // 🔑 A Supabase client built at load from keys nobody saved — a white screen until they are (failedbr #2271).
    if (!this._envClientNoted) {
      try {
        const p = paths.find((q) => unguardedEnvClient(q, files[q]));
        if (p) { vehicle += unguardedEnvClientNote(p); this._envClientNoted = true; }
      } catch { /* a note is best-effort */ }
    }
    // 🎮 A 3D game building its own renderer while the kit's shell sits unused (builds #2475–#2477: three "pubg jaisa"
    // games, all asking for a joystick, all shipped without the shell's touch controls) — once per build, while open.
    if (!this._shellNoted) {
      try {
        for (const p of paths) this._shellIndex.set(p, shellHalves(p, files[p]));
        if ([...this._shellIndex.values()].some((h) => h.ownRenderer)) {
          if (this._shellPresent === null) {
            try { await withTimeout(this.actuator.readFile(this.workspaceId, 'src/game/GameCanvas.tsx'), 5_000, 'shell-present'); this._shellPresent = true; }
            catch (error) { if (isNotFoundError(error)) this._shellPresent = false; }
          }
          const finding = shellBypassFinding(this._shellIndex, this._shellPresent === true);
          if (finding) { vehicle += shellBypassNote(finding); this._shellNoted = true; }
        }
      } catch { /* a note is best-effort */ }
    }
    const style = (await this.styleWriteNotes(files)) + (await this.spaFallbackWriteNoteFor(files));
    // Screens written while the entry is still the starter (autopsy 68f0a486) — the user sees none of them.
    // Carried on `shadow` (the "what the preview will not show" notes) so the guarded sum keeps its shape.
    // The platform wires those screens itself FIRST (autopsy ca99778e): the note alone lost three times, and a
    // wired entry silences it (the note would ask for a write that has already happened).
    shadow += await this.entryAutoWireFor(files);
    shadow += await this.entryLateNoteFor(paths);
    // A light/dark switch that sets a class or attribute nothing styles (autopsy 8257ca59) — said while open.
    const theme = await this.deadThemeSwitchNotes(files);
    // The app is not on the user's screen until its ENTRY is written (autopsy 39e982bd) — said once, at
    // the first leaf write, because the prose rule in the system prompt lost to the leaves-first habit.
    // The entry-first hand-back (autopsy 39e982bd) and `entryLateNoteFor` (autopsy 68f0a486) are ONE rule said
    // once — whichever fires first silences the other (merged 2026-10-04, #3523 + #3524).
    shadow += await this.entryFirstNote(files);
    // A seed/migration script written with browser globals cannot be RUN (queue row Q-146) — said at the
    // write, so the agent never reaches for `npx tsx`. The guard in the `bash` case is the second layer.
    let browserScript = '';
    for (const p of paths) {
      try { browserScript += browserOnlyWriteNote(p, files[p]); } catch { /* a note is best-effort */ }
    }
    return hooks + storeLoop + imports + typecheck + quality + invented + undefinedCss + style + security + shadow + theme + touch + vehicle + installed + browserScript;
  }

  /**
   * 📦 A PACKAGE A HAND-WRITTEN FILE IMPORTS IS INSTALLED THE WAY A RECIPE'S IS (admin 2026-10-11, build
   * 46e2d74b — L-07).
   *
   * 🔴 The racing game hand-wrote `import * as THREE from 'three'`. `three` is a package the game recipes
   * DECLARE (at a version the kit is built against), and since candy report 7da1cdca a recipe's packages are
   * installed by us, under the install lock — but only when a RECIPE wrote the import
   * (`installRecipeDependencies` was reachable from the recipe cases alone). A model-authored import of the
   * very same package got nothing: the model ran `npm install three @types/three` itself, after fourteen
   * writes. The class is "dependency sync tied to which tool wrote the import"; this ties it to the import.
   *
   * 🔒 Only a package a recipe DECLARES (`recipeDependenciesNeeded` never guesses at an unknown import), only
   * when package.json does not list it yet, through the same lock-aware install the recipes use. A FAILED
   * install is one attempt per package per build, said once. A BUSY lock is not a failure (Q-862): the install
   * stood down because the background install was still running, so it is said once and retried, silently, on
   * the next writes until the lock is free — at most MAX_DEFERRED_IMPORT_INSTALLS times — and the write that
   * finally installs it says so. Best-effort: anything unreadable adds nothing.
   */
  private async importedRecipeDependencyNote(files: Record<string, string>): Promise<string> {
    try {
      const sources: Record<string, string> = {};
      for (const [p, c] of Object.entries(files ?? {})) {
        if (typeof c === 'string' && /\.(?:[cm]?[jt]sx?|vue|svelte)$/i.test(p) && !/(^|\/)node_modules\//.test(p)) sources[p] = c;
      }
      // Pure first: a write that imports no recipe-known package costs no read at all.
      const known = recipeDependenciesNeeded(sources, '{}').filter((d) => !this._importInstallTried.has(d.name));
      if (known.length === 0) return '';
      const r = await this.installRecipeDependenciesOutcome(sources);
      if (r.outcome === 'busy') {
        const firstTime = known.some((d) => !this._importInstallDeferred.has(d.name));
        for (const d of known) {
          const tries = (this._importInstallDeferred.get(d.name) ?? 0) + 1;
          this._importInstallDeferred.set(d.name, tries);
          if (tries >= MAX_DEFERRED_IMPORT_INSTALLS) this._importInstallTried.add(d.name);
        }
        return firstTime ? r.note : '';
      }
      for (const d of known) this._importInstallTried.add(d.name);
      return r.note;
    } catch {
      return '';
    }
  }

  /**
   * ONCE per build, at the first SOURCE write that is not the entry: the entry is still our untouched
   * starter, so nothing written so far is on the user's screen. See `entryFirstWriteNote`.
   *
   * 🔒 Four narrowing conditions, each for a measured reason:
   *   • the write must include an app source file — a `package.json`, a `.env.example` or a stylesheet
   *     write says nothing about whether the app can render yet;
   *   • none of the written files may BE a starter entry — a model that has just written the entry needs
   *     no instruction about it;
   *   • the entry on disk must still be the untouched starter, asked through `entryIsStillTheStarter`,
   *     the same question every render proof and the readiness gate ask (so a plain-JavaScript app whose
   *     index.html no longer mounts `src/` is never nagged about `App.tsx`);
   *   • `_starterExpected` — a Project Mode module that does not own the entry (autopsy 6a5fb04b) — is
   *     exempt by the same flag the readiness gate reads.
   */
  private async entryFirstNote(files: Record<string, string>): Promise<string> {
    if (this._entryFirstNoted || this._starterExpected) return '';
    try {
      const paths = Object.keys(files ?? {});
      if (paths.some((p) => STARTER_ENTRY_PATHS.includes(p.replace(/^\.?\/+/, '')))) {
        // The entry itself was just written — the thing the note asks for already happened.
        this._entryFirstNoted = true;
        return '';
      }
      if (!paths.some((p) => /^src\/.*\.(?:[cm]?[jt]sx?|vue|svelte)$/.test(p.replace(/^\.?\/+/, '')))) return '';
      const read = (path: string) => withTimeout(this.actuator.readFile(this.workspaceId, path), 5_000, 'entry-first-read');
      if (!(await entryIsStillTheStarter(read))) {
        // Already a real app — this build is an edit, and the note would be false.
        this._entryFirstNoted = true;
        return '';
      }
      let entryPath = '';
      for (const p of STARTER_ENTRY_PATHS) {
        try { if (typeof (await read(p)) === 'string') { entryPath = p; break; } } catch { /* try the next */ }
      }
      if (!entryPath) return '';
      const note = entryFirstWriteNote(entryPath);
      if (note) { this._entryFirstNoted = true; this._entryLateNoted = true; }
      return note;
    } catch {
      return '';
    }
  }

  /**
   * A written file that switches a class or `data-*` attribute on <html>/<body> that nothing in the project
   * styles (deadThemeSwitch.ts). The project is read only when a written file has such a switch at all, and
   * the note says nothing unless every stylesheet, every source file and the Tailwind config could be read —
   * a rule in a file we did not read must never be reported as missing.
   */
  private async deadThemeSwitchNotes(files: Record<string, string>): Promise<string> {
    try {
      const suspects = Object.keys(files).filter((p) => /\.(?:[cm]?[jt]sx?|vue|svelte|html?)$/.test(p) && rootThemeHooks(files[p] ?? '').length > 0);
      if (suspects.length === 0) return '';
      let listing: string[] = [];
      try { listing = await withTimeout(this.actuator.listFiles(this.workspaceId), 5_000, 'theme-note-listing'); }
      catch { return ''; }
      const wanted = listing
        .map((p) => String(p).replace(/^\.?\/+/, ''))
        .filter((p) => !(p in files))
        .filter((p) => !/(^|\/)(node_modules|dist|build|\.next)\//.test(p))
        .filter((p) => isProjectStylesheet(p) || /\.(?:[cm]?[jt]sx?|vue|svelte)$/.test(p) || /(^|\/)index\.html?$/.test(p))
        .filter((p) => !/\.(test|spec)\.[jt]sx?$/.test(p) && !/\.d\.ts$/.test(p));
      if (wanted.length > ToolDispatcher.STYLE_NOTE_MAX_READS) return '';
      const project: Record<string, string> = { ...files };
      let unread = false;
      await Promise.all(wanted.map(async (p) => {
        try {
          const raw = await withTimeout(this.actuator.readFile(this.workspaceId, p), 5_000, 'theme-note-read');
          if (typeof raw === 'string') project[p] = withoutPreviewBridge(p, raw);
          else unread = true;
        } catch { unread = true; }
      }));
      if (unread) return '';
      return suspects.map((p) => deadThemeSwitchNote(p, files[p] ?? '', project)).join('');
    } catch {
      return '';
    }
  }

  /** Most project files one style note may read — a note must never cost more than the write it follows. */
  private static readonly STYLE_NOTE_MAX_READS = 80;

  /**
   * The class names the screens use that no stylesheet defines, read from the workspace NOW — the
   * end-of-turn half of the write-time note (stylePolishResume.ts, autopsy 1be16985). An `nb-` class the
   * kit DEFINES is left to the kit (`kitRestorePatch` puts its rule back); an invented `nb-` name is not.
   *
   * 🔒 UNKNOWN IS EMPTY. A project with more files than one read may cover, a listing that fails, or a
   * stylesheet that cannot be read returns `[]`: this answer sends a model back to work, so it must never
   * name a class as undefined because the file that defines it was not read.
   */
  async undefinedClassesNow(opts: { onlyWritten?: boolean } = {}): Promise<{ missing: string[]; sheet?: string; pages: Array<{ file: string; defects: DesignDefect[] }>; a11y?: Array<{ file: string; issues: string[] }>; orphans?: string[]; noTokens?: { colours: number; files?: string[] } }> {
    try {
      let listing: string[] = [];
      try { listing = await withTimeout(this.actuator.listFiles(this.workspaceId), 5_000, 'style-resume-listing'); }
      catch { return { missing: [], pages: [] }; }
      const paths = listing.map((p) => String(p).replace(/^\.?\/+/, ''));
      const sheets = paths.filter((p) => isProjectStylesheet(p));
      const code = paths
        .filter((p) => /^src\/.*\.(tsx|jsx|ts|js)$/.test(p))
        .filter((p) => !/\.(test|spec)\.[jt]sx?$/.test(p) && !/\.d\.ts$/.test(p));
      if (sheets.length === 0 || sheets.length + code.length > ToolDispatcher.STYLE_NOTE_MAX_READS) return { missing: [], pages: [] };
      const project: Record<string, string> = {};
      let unreadSheet = false;
      let unreadCode = false;
      await Promise.all([...sheets, ...code].map(async (p) => {
        try {
          const raw = await withTimeout(this.actuator.readFile(this.workspaceId, p), 5_000, 'style-resume-read');
          if (typeof raw === 'string') project[p] = withoutPreviewBridge(p, raw);
          else if (isProjectStylesheet(p)) unreadSheet = true;
          else unreadCode = true;
        } catch { if (isProjectStylesheet(p)) unreadSheet = true; else unreadCode = true; }
      }));
      if (unreadSheet) return { missing: [], pages: [] };
      // Only a class the KIT defines is left out: kitRestore puts that one back. An invented `nb-` name has
      // no kit rule, so it is handed back like any other (autopsy 2f723acb — 17 of them went unmentioned).
      const missing = findUndefinedClasses(project).filter((c) => !leftToTheKit(c));
      const sheet = sheets.includes('src/index.css') ? 'src/index.css' : sheets[0];
      // The page-design half of the same end-of-turn check — the SAME judgement the end-of-build repair
      // runs (analyzeDesignCoverage), with the whole project in hand, so the two cannot disagree.
      let pages: Array<{ file: string; defects: DesignDefect[] }> = [];
      try { pages = analyzeDesignCoverage(project).findings.map((f) => ({ file: f.file, defects: f.defects })); } catch { pages = []; }
      // Controls a screen reader cannot name, fields with no label, images with no alt (Q-002, autopsy
      // 6461025c: noted at write time, ignored, shipped). The SAME linter the end-of-build ACCESSIBILITY
      // line uses, over the same files already read here, so the two can never disagree.
      let a11y: Array<{ file: string; issues: string[] }> = [];
      // 🔑 ONE LINT, READ TWICE (Q-914, autopsy 50378049). This result already carried the answer to
      // "does this app have a token layer at all" — `design.stats.hasTokens` and a counted
      // `hardcoded-colors` with its worst files — and every bit of it but the a11y half was thrown
      // away. So the engine measured 45 colour literals and no CSS variables, scored the app 60/100,
      // told the USER, and never once asked the MODEL to fix it. A finding with nowhere to go is a
      // grade, not a fix. Same object, no second pass, no extra reads.
      let noTokens: { colours: number; files?: string[] } | undefined;
      try {
        const lint = lintBuiltApp(project);
        a11y = a11yHandBack(lint);
        const colours = lint?.design.violations.find((v) => v.type === 'hardcoded-colors')?.count ?? 0;
        if (lint && lint.design.stats.hasTokens === false && colours > 0) {
          noTokens = { colours, files: (lint.offenders['hardcoded-colors'] ?? []).map((o) => o.path) };
        }
      } catch { a11y = []; }
      // 🔴 SPACING IS NO LONGER HANDED BACK TO THE MODEL (autopsy 536c8189, 2026-10-01). It was, from
      // #3458 until this date — `offGridHandBack` fed the `DESIGN_CONSISTENCY` values into the end-of-turn
      // message with "change each to the nearest multiple of 4px". The first real build to meet it answered
      // with three `node -e` regex scripts over a 634-line stylesheet, one failed `edit_file`, three model
      // calls, ~45 s — and moved `padding: 4px 8px` to `2px 6px`, i.e. ON-grid values OFF the grid.
      // `round(v / 4) * 4` has exactly one right answer, so it is now done by construction, for free, in
      // `spacingSnap.ts`. The hand-back keeps the findings only a model can judge: a class with no rule, a
      // page with no empty state, a control with no name. `offGridHandBack` is deleted with it.
      // A SUB-AGENT is handed back only what ITS OWN files use (Q-066, autopsy de3bb2bb). Specialists run
      // in parallel, so a class a sibling's screen uses is that sibling's to define; handing it here would
      // send two agents to edit one stylesheet for the same rule.
      if (opts.onlyWritten) return scopeStyleHandBack({ missing, sheet, pages, a11y }, project, this._writtenPaths);
      // Screens THIS build wrote that nothing imports (Q-202) — top-level only: a specialist's screens are
      // wired in by the architect after it returns, so naming them to the specialist would be premature.
      let orphans: string[] = [];
      try {
        // Orphan evidence can remove source files. Unlike advisory CSS/design checks, it needs the
        // module-binding metadata too: a dependency name may be a local TS or runtime alias instead.
        // Bound extra reads; absent/unreadable/too-many bindings leave the destructive graph unknown.
        const metadata = paths.filter((p) => !/(^|\/)(?:node_modules|\.git|dist|build|vendor)\//.test(p))
          .filter((p) => /(^|\/)(?:package\.json|(?:ts|js)config(?:\.[^/]+)?\.json|(?:vite|webpack|rollup|next|svelte|astro)\.config\.[cm]?[jt]s)$/.test(p));
        let unreadMetadata = metadata.length > 12;
        const orphanProject = { ...project };
        if (!unreadMetadata) await Promise.all(metadata.map(async (p) => {
          try {
            const value = await withTimeout(this.actuator.readFile(this.workspaceId, p), 5_000, 'orphan-binding-read');
            if (typeof value !== 'string') unreadMetadata = true;
            else orphanProject[p] = value;
          } catch { unreadMetadata = true; }
        }));
        let buildWrites: string[] = [];
        try { buildWrites = this._buildWrites ? [...this._buildWrites()] : []; } catch { buildWrites = []; }
        if (!unreadCode && !unreadMetadata) orphans = orphansToHandBack({ project: orphanProject, written: [...this._writtenPaths, ...buildWrites], starterExpected: this._starterExpected });
      } catch { orphans = []; }
      // 🔒 A WHOLE-APP JUDGEMENT NEVER GOES TO A SPECIALIST (Q-066's principle, same as `orphans`): the
      // `onlyWritten` return above is taken before this point, so a sub-agent is never handed the whole
      // app's palette to re-judge while its siblings are still writing screens.
      return { missing, sheet, pages, a11y, orphans, ...(noTokens ? { noTokens } : {}) };
    } catch {
      return { missing: [], pages: [] };
    }
  }

  /**
   * The stylesheet-write class note and the page-design note, from ONE read of the project. Only a write
   * that touches a stylesheet or a page pays for the read; anything unreadable is simply left out, so the worst case
   * is a note that says less, never one that says something false about a file it did not see.
   */
  /** failedbr #1803 / #1801: a server written without the SPA catch-all is told so at the write (SpaFallbackAnalysis). */
  private async spaFallbackWriteNoteFor(files: Record<string, string>): Promise<string> {
    try {
      if (!Object.entries(files).some(([p, c]) => startsExpressServer(p, c))) return '';
      let listing: string[] = [];
      try { listing = await withTimeout(this.actuator.listFiles(this.workspaceId), 5_000, 'spa-note-listing'); }
      catch { return ''; }
      const wanted = listing
        .map((p) => String(p).replace(/^\.?\/+/, ''))
        .filter((p) => !(p in files) && /^src\/.*\.(tsx|jsx|ts|js)$/.test(p) && !/\.(test|spec)\.[jt]sx?$/.test(p) && !/\.d\.ts$/.test(p))
        .slice(0, ToolDispatcher.STYLE_NOTE_MAX_READS);
      const project: Record<string, string> = {};
      await Promise.all(wanted.map(async (p) => {
        try {
          const raw = await withTimeout(this.actuator.readFile(this.workspaceId, p), 5_000, 'spa-note-read');
          if (typeof raw === 'string') project[p] = raw;
        } catch { /* unreadable — left out */ }
      }));
      return spaFallbackWriteNote(files, project);
    } catch { return ''; }
  }

  private async styleWriteNotes(files: Record<string, string>): Promise<string> {
    try {
      if (!writeQualityEnabled()) return '';
      const paths = Object.keys(files);
      const wroteSheet = paths.some((p) => isProjectStylesheet(p));
      const wrotePage = paths.some((p) => isPageFile(p));
      if (!wroteSheet && !wrotePage) return '';
      let listing: string[] = [];
      try { listing = await withTimeout(this.actuator.listFiles(this.workspaceId), 5_000, 'style-note-listing'); }
      catch { return ''; }
      const wanted = listing
        .map((p) => String(p).replace(/^\.?\/+/, ''))
        .filter((p) => !(p in files))
        .filter((p) => isProjectStylesheet(p) || /^src\/.*\.(tsx|jsx|ts|js)$/.test(p))
        .filter((p) => !/\.(test|spec)\.[jt]sx?$/.test(p) && !/\.d\.ts$/.test(p))
        .slice(0, ToolDispatcher.STYLE_NOTE_MAX_READS);
      const project: Record<string, string> = {};
      await Promise.all(wanted.map(async (p) => {
        try {
          const raw = await withTimeout(this.actuator.readFile(this.workspaceId, p), 5_000, 'style-note-read');
          if (typeof raw === 'string') project[p] = withoutPreviewBridge(p, raw);
        } catch { /* unreadable — left out */ }
      }));
      let out = '';
      if (wroteSheet) {
        try { out += undefinedClassWriteNote(files, project, { kitDefines: (c) => leftToTheKit(c) }); } catch { /* a note is best-effort */ }
      }
      if (wrotePage) {
        try { out += pageDesignWriteNote(files, project); } catch { /* a note is best-effort */ }
      }
      return out;
    } catch {
      return '';
    }
  }

  /**
   * The project's defined classes, for a UI worker's brief (autopsy a5b661c8 — a frontend sub-agent read
   * the 18.7 KB kit six times in slices to learn them). Only roles that write screens get it. '' on any
   * failure: a missing brief is today's behaviour, never an error.
   */
  private async stylesheetBriefFor(role: string): Promise<string> {
    if (role !== 'frontend' && role !== 'designer') return '';
    try {
      const probes = ['src/index.css', 'src/App.css', 'src/styles.css', 'src/global.css', 'src/app.css', 'app/globals.css', 'style.css', 'src/styles/globals.css', 'src/styles/index.css'];
      const read = await Promise.all(probes.map((p) => this.actuator.readFile(this.workspaceId, p).then((c) => [p, c] as const, () => null)));
      const sheets: Record<string, string> = {};
      for (const r of read) if (r && typeof r[1] === 'string' && r[1].trim()) sheets[r[0]] = r[1];
      const brief = stylesheetClassBrief(sheets);
      return brief ? `\n\n${brief}` : '';
    } catch {
      return '';
    }
  }

  /**
   * Custom classes a written screen uses that no stylesheet defines. `nb-` classes are left to
   * `inventedKitClassNotes`, which names the kit's own alternatives. The project context is read in
   * parallel — every stylesheet the write carries, the usual entry sheets, and the two files that say
   * whether Tailwind or an external sheet is in play — so a write pays one round trip, not eight.
   */
  /**
   * The screens (with `className`) written this build, by path — so a later STYLESHEET write can be
   * checked against them. 🔴 AUTOPSY 12c642ed (2026-09-30): the frontend sub-agent wrote App.tsx, was
   * told its classes had no rules, then rewrote src/index.css three times — and nothing re-asked the
   * question after a stylesheet write, so 41 classes were still undefined at the end and cost a 184 s
   * heal. Bounded: the most recent 40 screens.
   */
  private readonly _screensWithClasses = new Map<string, string>();

  /**
   * Modules (as import stems) a write or edit of this build stopped importing — so an untouched file it
   * orphaned is not reported as the user's existing code (autopsy 8257ca59; buildAuthorship.ts).
   */
  private readonly _droppedImportStems = new Set<string>();
  private noteDroppedImports(path: string, before: string, after: string): void {
    try {
      if (!/\.(?:[cm]?[jt]sx?|vue|svelte)$/.test(path)) return;
      for (const st of droppedRelativeImports(path, before, after)) this._droppedImportStems.add(st);
    } catch { /* attribution is best-effort */ }
  }

  /** Stylesheets written this build (path → content) — the candidates for "defined, but nothing imports it". */
  private readonly _sheetsWritten = new Map<string, string>();
  /** Every project stylesheet a module written this build imports (autopsy 1389f0d5). */
  private readonly _importedSheets = new Set<string>();

  /** Screen → its classes no real stylesheet defines, as last measured (autoStyleFloor.ts). */
  private readonly _floorMissing = new Map<string, string[]>();
  private _floorSheet = '';
  /** Q-2316: whether this turn has checked that an existing floor sheet is still imported. */
  private _floorWiringChecked = false;
  /**
   * 🔴 SCREENS SHOWN AS RAW HTML FOR A WHOLE BUILD (autopsy ca99778e). Lays the platform's style floor for the
   * classes still undefined: a plain sheet imported first from the Vite mount, rewritten as the set changes. It is
   * invisible to the undefined-class question (`collectDefinedClasses` skips it), so every net still asks the
   * builder for real rules. Vite React only; never throws.
   */
  private async layAutoStyleFloor(checked: readonly string[], missingBy: ReadonlyMap<string, string[]>): Promise<void> {
    if (!autoStyleFloorEnabled() || this._starterExpected) return;
    try {
      for (const p of checked) {
        const m = missingBy.get(p);
        if (m && m.length) this._floorMissing.set(p, m); else this._floorMissing.delete(p);
      }
      const all = new Set<string>();
      for (const m of this._floorMissing.values()) for (const c of m) all.add(c);
      const sheet = autoStyleSheet(all);
      // Q-2316: once per turn, a floor sheet already on disk (an earlier turn's) is re-imported if the mount lost it,
      // even when this turn's sheet is unchanged — that orphan is what #1822 continued from.
      const firstThisTurn = !this._floorWiringChecked;
      this._floorWiringChecked = true;
      if (!firstThisTurn && (sheet === this._floorSheet || (!sheet && !this._floorSheet))) return;
      let mountPath = '';
      let mount: string | null = null;
      for (const p of ['src/main.tsx', 'src/main.jsx']) {
        try {
          const c = await withTimeout(this.actuator.readFile(this.workspaceId, p), 5_000, 'style-floor-mount');
          if (typeof c === 'string') { mountPath = p; mount = c; break; }
        } catch { /* try the next */ }
      }
      if (!mountPath || typeof mount !== 'string') return;
      if (firstThisTurn && (sheet === this._floorSheet || (!sheet && !this._floorSheet))) {
        // Nothing to rewrite: only re-wire an existing sheet whose import the mount has lost.
        const onDisk = await withTimeout(this.actuator.readFile(this.workspaceId, AUTO_STYLE_PATH), 5_000, 'style-floor-sheet').catch(() => null);
        const rewired = typeof onDisk === 'string' ? withAutoStyleImport(mount) : null;
        if (rewired) {
          await this.inPlatformPass('style-floor', () => this.actuator.writeFile(this.workspaceId, mountPath, rewired));
          try { this.onFileWrite?.(mountPath, rewired); } catch { /* durable mirror is best-effort */ }
        }
        return;
      }
      const body = sheet || '/* navbharatai:auto-style-floor — every class has a real rule now. */\n';
      await this.inPlatformPass('style-floor', () => this.actuator.writeFile(this.workspaceId, AUTO_STYLE_PATH, body));
      this._floorSheet = sheet;
      try { this.onFileWrite?.(AUTO_STYLE_PATH, body); } catch { /* durable mirror is best-effort */ }
      const nextMount = withAutoStyleImport(mount);
      if (nextMount) {
        await this.inPlatformPass('style-floor', () => this.actuator.writeFile(this.workspaceId, mountPath, nextMount));
        try { this.onFileWrite?.(mountPath, nextMount); } catch { /* durable mirror is best-effort */ }
      }
    } catch { /* a floor is best-effort — the notes below are unchanged */ }
  }

  private async undefinedClassNotes(files: Record<string, string>): Promise<string> {
    try {
      // What this write teaches about the project: the sheets it writes, and the sheets its modules import.
      for (const [p, c] of Object.entries(files)) {
        if (isProjectStylesheet(p)) {
          this._sheetsWritten.delete(p);
          this._sheetsWritten.set(p, c);
          if (this._sheetsWritten.size > 40) this._sheetsWritten.delete(this._sheetsWritten.keys().next().value as string);
        }
        if (/\.(?:[cm]?[tj]sx?|css|scss|sass|less)$/.test(p)) for (const sheet of cssImportsOf(p, c)) this._importedSheets.add(sheet);
      }
      // A plain-HTML app names its classes with `class=`, in the page or in the strings its script
      // writes (autopsy "Nemi Mart", 2026-09-30) — those are screens too.
      const written = Object.keys(files).filter((p) => (/\.(?:t|j)sx?$/.test(p) && /className\s*=/.test(files[p] ?? ''))
        || (/\.(?:html?|js)$/.test(p) && /\bclass\s*=\s*\\?["']/.test(files[p] ?? '')));
      for (const p of written) {
        this._screensWithClasses.delete(p);
        this._screensWithClasses.set(p, files[p]);
        if (this._screensWithClasses.size > 40) this._screensWithClasses.delete(this._screensWithClasses.keys().next().value as string);
      }
      // A stylesheet write re-asks the question for the screens already written; the note then says
      // what is STILL missing after this sheet, not merely what was missing before it.
      const sheetWritten = Object.keys(files).some((p) => isProjectStylesheet(p));
      const screens = sheetWritten ? [...this._screensWithClasses.keys()] : written;
      if (screens.length === 0) return '';
      const content = (p: string) => files[p] ?? this._screensWithClasses.get(p) ?? '';
      const project: Record<string, string> = {};
      for (const [p, c] of Object.entries(files)) if (isProjectStylesheet(p)) project[p] = c;
      for (const [p, c] of this._sheetsWritten) if (project[p] === undefined) project[p] = c;
      const readInto = async (paths: string[]) => {
        const read = await Promise.all(paths.filter((p) => project[p] === undefined)
          .map((p) => this.actuator.readFile(this.workspaceId, p).then((c) => [p, c] as const, () => null)));
        for (const r of read) if (r && typeof r[1] === 'string') project[r[0]] = withoutPreviewBridge(r[0], r[1]);
      };
      const entries = ['src/main.tsx', 'src/main.jsx', 'src/main.ts', 'src/main.js', 'src/index.tsx', 'src/index.jsx', 'src/index.js'];
      await readInto(['src/index.css', 'src/App.css', 'src/styles.css', 'src/global.css', 'src/styles/globals.css', 'src/styles/index.css', 'style.css', 'styles.css', 'css/style.css', 'package.json', 'index.html', ...entries]);
      // The sheets the screens and the entry really import — `src/calculator.css` is not on any list of names.
      const imported = new Set(this._importedSheets);
      for (const p of [...screens, ...entries]) {
        const body = content(p) || project[p] || '';
        for (const sheet of cssImportsOf(p, body)) imported.add(sheet);
      }
      await readInto([...imported].slice(0, 20));
      for (const e of entries) {
        if (project[e] === undefined) continue;
        for (const sh of cssImportsOf(e, project[e])) imported.add(sh);
        delete project[e];
      }
      // A sheet written THIS build that no module imports defines nothing on screen — its classes are
      // counted apart, so the note can say "import it" instead of "these classes do not exist".
      const orphans = [...this._sheetsWritten.keys()].filter((sh) => !imported.has(sh)
        && !['src/index.css', 'style.css', 'styles.css', 'css/style.css'].includes(sh));
      const defining = () => {
        const d: Record<string, string> = {};
        for (const [k, v] of Object.entries(project)) if (!orphans.includes(k)) d[k] = v;
        return d;
      };
      let missingBy = new Map<string, string[]>();
      const recount = () => {
        missingBy = new Map();
        const d = defining();
        for (const p of screens) {
          const missing = undefinedClassesInFile(p, content(p), d).filter((c) => !c.startsWith('nb-'));
          if (missing.length > 0) missingBy.set(p, missing);
        }
      };
      recount();
      if (missingBy.size === 0) { await this.layAutoStyleFloor(screens, missingBy); return ''; }
      // Something is still missing: before saying so, read every stylesheet in the project — a class a
      // parent component's sheet defines is not "undefined". Paid only when there is something to say.
      let listed: Set<string> | null = null;
      try {
        const listing = await withTimeout(this.actuator.listFiles(this.workspaceId), 5_000, 'css-note-listing');
        listed = new Set(listing.map((p) => String(p).replace(/^\.?\/+/, '')));
        await readInto([...listed].filter((p) => isProjectStylesheet(p)).slice(0, 30));
        recount();
      } catch { /* the note then speaks from what was read, as before */ }
      // The user sees readable screens meanwhile (autopsy ca99778e) — the note below still asks for real rules.
      await this.layAutoStyleFloor(screens, missingBy);
      // A sheet the screen itself imports that the project does not have (autopsy 120eb52f). Claimed only
      // from a listing we really read — a file we merely failed to read is not "missing".
      const absentImport = (screen: string): string | undefined => {
        if (!listed) return undefined;
        return cssImportsOf(screen, content(screen)).find((sh) => !listed!.has(sh) && project[sh] === undefined && !(sh in files));
      };
      // Name the sheet this project really has: a static app's is style.css, not src/index.css.
      const sheet = project['src/index.css'] !== undefined ? 'src/index.css'
        : (['style.css', 'styles.css', 'css/style.css'].find((sh) => project[sh] !== undefined) ?? 'src/index.css');
      let out = '';
      for (const [p, missing] of missingBy) {
        const byOrphan: Array<[string, string[]]> = [];
        let rest = missing;
        for (const sh of orphans) {
          const defined = collectDefinedClasses({ [sh]: project[sh] }).defined;
          const here = rest.filter((c) => defined.has(c));
          if (here.length > 0) { byOrphan.push([sh, here]); rest = rest.filter((c) => !defined.has(c)); }
        }
        const absent = absentImport(p);
        out += unimportedSheetNote(p, byOrphan) + (absent ? missingImportedSheetNote(p, absent, rest) : undefinedClassesWriteNote(p, rest, sheet));
      }
      return out;
    } catch {
      return '';
    }
  }

  private async inventedKitClassNotes(files: Record<string, string>): Promise<string> {
    try {
      const suspects = Object.keys(files).filter((p) => usesNonKitNbClass(files[p], p));
      if (suspects.length === 0) return '';
      // The project's stylesheets: the ones in this write, plus the usual entry sheets on disk. A sheet
      // that cannot be read is simply absent — the worst case is a note about a class defined somewhere
      // we did not look, which the builder can dismiss in one line.
      const sheets: Record<string, string> = {};
      for (const [p, c] of Object.entries(files)) if (isProjectStylesheet(p)) sheets[p] = c;
      // …and the sheets this build wrote and the suspects import: a fixed list of names never sees
      // `src/calculator.css` (autopsy 1389f0d5 — the same blind spot as `undefinedClassNotes`).
      for (const [p, c] of this._sheetsWritten) if (sheets[p] === undefined) sheets[p] = c;
      const imported = suspects.flatMap((p) => cssImportsOf(p, files[p]));
      for (const p of ['src/index.css', 'src/App.css', 'src/styles.css', 'src/global.css', 'src/styles/globals.css', 'src/styles/index.css', ...imported]) {
        if (sheets[p] !== undefined) continue;
        try {
          const raw = await this.actuator.readFile(this.workspaceId, p);
          if (typeof raw === 'string') sheets[p] = raw;
        } catch { /* absent */ }
      }
      let out = '';
      for (const p of suspects) out += inventedKitClassNote(p, inventedKitClasses(files[p], p, sheets));
      return out;
    } catch {
      return '';
    }
  }

  private async hookWriteNote(files: Record<string, string>): Promise<string> {
    if (envKillSwitch('AGENTV3_HOOKS_WRITE_GUARD')) return '';
    if (!files || Object.keys(files).length === 0) return '';
    try {
      const report = await analyzeHooksRules(files);
      return hookViolationWriteNote(report);
    } catch {
      return '';
    }
  }

  /**
   * Force known-breaking dep versions (Prisma → ^6) to their known-good major when the agent WRITES a
   * package.json — the sibling choke point to pinKnownDepsInInstallCommand (#1526), which only catches
   * explicit install commands. Path-gated (fast no-op for every non-package.json write), best-effort,
   * and emits an honest narration when it corrects a version. LearnLoop autopsy 2026-07-18. Kill switch
   * AGENTV3_PKG_PIN_GUARD=off.
   */
  private pinPackageJsonContent(path: string, content: string, existingContent: string): string {
    if (envKillSwitch('AGENTV3_PKG_PIN_GUARD')) return content;
    if (!/(^|\/)package\.json$/.test(path)) return content;
    try {
      let out = content;
      const pinned = pinKnownDepsInPackageJson(out);
      if (pinned.changed.length > 0) {
        out = pinned.content;
        try {
          getWorkspaceMemory(this.workspaceId).recordAudit(`[PKG-PIN] pinned breaking deps in ${path}: ${pinned.changed.join('; ')}`);
        } catch { /* audit best-effort */ }
        this.narrate('fix.pinnedDeps', { changed: pinned.changed.join('; ') });
      }
      // FRAMEWORK CORE-DEPS GUARD (CargoPilot autopsy 2026-07-19): a written package.json must never
      // DROP the framework's own runtime deps (next/react/vite/…). If it does, a later `npm install`
      // prunes the framework binary from node_modules (`next: not found`) and the dev server dies.
      // Re-add any fully-absent core dep so the binary can never vanish. Add-only, never downgrades.
      const core = ensureFrameworkCoreDeps(out, this.framework);
      if (core.added.length > 0) {
        out = core.content;
        try {
          getWorkspaceMemory(this.workspaceId).recordAudit(`[PKG-CORE] restored framework core deps in ${path}: ${core.added.join('; ')}`);
        } catch { /* audit best-effort */ }
        this.narrate('fix.coreDeps', { added: core.added.join('; ') });
      }
      // ANY DROPPED DEP GUARD (EduTube autopsy 2026-09-14): the same add-only policy as the framework
      // core guard above, generalized to every dependency the workspace already had — a fast-lane
      // "continue, you were cut off" rescue call can re-emit package.json from a truncated context and
      // silently revert a real `npm install` made minutes earlier. See restoreDroppedDependencies's own
      // header for the full root cause.
      const restored = restoreDroppedDependencies(out, existingContent);
      if (restored.restored.length > 0) {
        out = restored.content;
        try {
          getWorkspaceMemory(this.workspaceId).recordAudit(`[PKG-RESTORE] restored dropped deps in ${path}: ${restored.restored.join('; ')}`);
        } catch { /* audit best-effort */ }
        this.narrate('fix.restoredDeps', { restored: restored.restored.join('; ') });
      }
      // A downgrade that left its @types at the old major (autopsy 6461025c) — see the function's header.
      const downgrade = restoreInconsistentDowngrades(out, existingContent);
      if (downgrade.restored.length > 0) {
        out = downgrade.content;
        try {
          getWorkspaceMemory(this.workspaceId).recordAudit(`[PKG-DOWNGRADE] kept the installed major in ${path}: ${downgrade.restored.join('; ')}`);
        } catch { /* audit best-effort */ }
      }
      return out;
    } catch {
      return content; // never let a pin failure block a write
    }
  }

  private async run(call: ToolUse, agent: AgentRole): Promise<string> {
    // Pre-flight: the very first tool touch of a run guarantees the framework scaffold exists in
    // the sandbox (non-destructive; ~one readFile probe when already scaffolded). Kills the whole
    // "npm enoent package.json → builder hand-writes a drifted scaffold" class on fallback builds.
    await this.ensureScaffoldOnce();
    const input = call.input;
    // A React-writing game recipe in a project that cannot mount React (failedbr #1925): refused, with the way forward.
    if (recipeWritesReact(call.name) && !projectRunsReact(this.framework)) {
      refuse(`${call.name} was NOT run: it writes React components (.tsx), and this is a ${this.framework} project, which cannot mount them. `
        + `Build the game in ${this.framework}'s own components instead: one <canvas> driven by requestAnimationFrame, with keyboard and touch input. `
        + 'The plain-TypeScript kit recipes (generate_game_runtime, generate_game_vfx, generate_melody, generate_game_2d) work in any TypeScript project and may still be used.');
    }
    // fix/build-reliability (P2b resume + P5b banned deps) — write_file pre-checks, each behind its own flag.
    if (call.name === 'write_file') {
      // P2b — a write cut off at the output limit carries only `_partial_content`: buffer it, never write it.
      const partialIn = (input as Record<string, unknown> | undefined)?.[PARTIAL_CONTENT_KEY];
      if (resumeTruncatedEnabled() && typeof partialIn === 'string' && (input as { content?: unknown })?.content === undefined) {
        const p = reqStr(input, 'path');
        this._pendingWrites.start(p, partialIn);
        return truncatedWriteNotice(p, partialIn);
      }
      if (typeof (input as { path?: unknown })?.path === 'string') this._pendingWrites.drop((input as { path: string }).path);
      // P5b (AGENTV3_BANNED_PACKAGE_GUARD) — a package.json write never carries a banned dependency.
      if (bannedPackageGuardEnabled() && /(^|\/)package\.json$/.test(String((input as { path?: unknown })?.path ?? '')) && typeof (input as { content?: unknown })?.content === 'string') {
        const stripped = stripBannedDeps((input as { content: string }).content);
        if (stripped.removed.length) {
          try {
            const res = await this.run({ ...call, input: { ...(input as Record<string, unknown>), content: stripped.content } }, agent);
            return `${res}\n${strippedDepsNote(stripped.removed)}`;
          } catch (err) {
            if (err instanceof ToolRefusal) refuse(`${err.message}\n${strippedDepsNote(stripped.removed)}`);
            throw err;
          }
        }
      }
    }
    switch (call.name) {
      case 'run_recipe': {
        // ONE entry point for the RECIPE_TOOLS (ToolCatalog.ts). The recipe runs through its OWN case
        // below, unchanged — this only chooses which one. Unknown or "list" ⇒ the inputs, never a guess.
        const recipe = optStr(input, 'name');
        // 🔴 ARGUMENTS BESIDE `name` ARE ARGUMENTS (failedbr #2431, 21d59838). The model called
        // `run_recipe({ name: "generate_otp", provider: … })` eight times: the flat shape models naturally write.
        // Only `input` was read, so `provider` was dropped, the recipe answered "pass provider" as if that were a
        // result, and the model repeated the same call. `recipeArguments` takes `input` when it is given, else every
        // key beside `name`.
        const inner = recipeArguments(input as Record<string, unknown> | undefined);
        const hasInput = Object.keys(inner).length > 0;
        if (!isRecipeName(recipe)) {
          const lead = recipe && recipe !== 'list' ? `There is no recipe called "${recipe}". ` : '';
          return `${lead}Available recipes and their inputs:\n\n${recipeListing()}`;
        }
        const def = defaultToolCatalog().find((t) => t.name === recipe);
        const required = ((def?.input_schema as { required?: string[] } | undefined)?.required ?? []);
        // ⚠️ Help stays a NON-error receipt on purpose: the "steps that do nothing" loop guard counts and ends a model that
        // repeats it (tests/aPureToolReceiptCannotResetItsLoopGuard). Turned into an error, the repeat ran unbounded.
        if (!hasInput && required.length > 0) return `run_recipe: "${recipe}" needs input. Its inputs:\n\n${recipeListing(recipe)}`;
        return this.run({ ...call, name: recipe, input: inner }, agent);
      }
      case 'read_file': {
        const reqPath = reqStr(input, 'path');
        let full: string;
        try {
          full = await this.actuator.readFile(this.workspaceId, reqPath);
          // THE PREVIEW BRIDGE IS OURS, NOT THE APP'S (see AgentV3/previewBridge.ts). The dev-server
          // launch injects a console/network mirror into the SANDBOX's entry document so the Live
          // preview can report what the app prints. `readFile` reads the sandbox, so without this the
          // model would find a script it never wrote sitting in the user's index.html — and models
          // preserve the script tags they find when they rewrite an HTML file, which is precisely how
          // a development-only bridge ends up published inside somebody's finished app. It is removed
          // here so the model only ever sees the file it actually authored.
          full = withoutPreviewBridge(reqPath, full);
          this.fileViews.note(reqPath, full, 'read');
        } catch (err) {
          // PATH-MISS RECOVERY (build-report autopsy 2026-08-01): a bare "does not exist" made the builder
          // loop 12 times guessing the same wrong root (created src/components/ui/X.tsx, read
          // src/components/X.tsx). Look up the real file by basename across everything the workspace already
          // knows (cheap, in-memory), then across the on-disk list, and hand back the ACTUAL path(s). Any path
          // drift — a missing folder segment, a case difference, a .ts↔.tsx mixup — self-corrects on the first
          // miss instead of stalling. Honest: a suggestion is only ever a path that genuinely exists.
          const base = (err instanceof Error ? err.message : String(err)) || `read_file: ${reqPath} does not exist.`;
          let known: string[] = [];
          try { known = getWorkspaceMemory(this.workspaceId).knownFilePaths(); } catch { /* memory best-effort */ }
          let hint = pathMissHint(reqPath, known);
          if (!hint) {
            // In-memory index missed it — fall back to the actuator's authoritative on-disk list (a miss is
            // already the stuck/error path, so one listFiles to unstick the agent is worth the latency).
            try { hint = pathMissHint(reqPath, await this.actuator.listFiles(this.workspaceId)); } catch { /* list best-effort */ }
          }
          // Re-throw so the miss stays an honest is_error result (the outer catch formats it), but with the
          // real path(s) appended — the agent gets to correct itself on the FIRST miss instead of looping.
          throw new Error(`${base}${hint}`.trim());
        }
        // A NUL in the first 8 KB means this is not text. Stub it before secret masking and before
        // slicing, so the bytes never reach the transcript. A text file with no NUL is unchanged.
        if (full.slice(0, 8 * 1024).includes('\0')) {
          return `[binary file, ${Buffer.byteLength(full, 'utf8')} bytes — not shown]`;
        }
        if (isSecretFilePath(reqPath)) {
          full = maskSecretFile(reqPath, full, new Set(Object.keys(this.userSecretsEnv)));
        }
        // RANGED READ (Fix 36b — HMS report 2026-07-07): a big file's tool result gets its middle
        // trimmed by the transcript ceiling, and a plain re-read returns the SAME trimmed view — the
        // model concluded the FILE was "truncated at exactly N lines" and destructively 'repaired' a
        // healthy file. start_line/end_line make any slice of a large file genuinely readable.
        const sl = typeof (input as Record<string, unknown>).start_line === 'number' ? Math.max(1, Math.floor((input as Record<string, unknown>).start_line as number)) : null;
        const el = typeof (input as Record<string, unknown>).end_line === 'number' ? Math.max(1, Math.floor((input as Record<string, unknown>).end_line as number)) : null;
        // 🔴 A SLICE IS NOT THE FILE (autopsy ea07382a, 2026-09-25). A sub-agent read src/index.css as
        // lines 1-300, then 300-359, then 40-220 — three DIFFERENT parts of a 359-line file — and was
        // told on each one "STOP … this file is byte-for-byte what you already have … do not read this
        // path again". It did not have those lines. It then ended its task with "Done. I built …" having
        // written nothing at all. So a ranged read is its own entry, keyed by the lines it asked for:
        // a repeat of the SAME slice is still a repeat, a new slice is new information.
        const lines = full.split('\n');
        // 🔴 A SMALL FILE IS NEVER SLICED (autopsy c70bcbb4, 2026-10-04). Ranges exist for BIG files (Fix 36b);
        // the model asked for them on small ones too — `usePlayer.ts` (247 lines) in six slices, `utils.ts`
        // (104) in three — and every slice was a model call re-sending ~50k tokens of context to fetch ~1k of
        // file. A small file comes back whole, once, whatever range was asked.
        const askedRange = sl !== null || el !== null;
        const smallWhole = askedRange && lines.length <= SMALL_FILE_WHOLE_LINES && full.length <= SMALL_FILE_WHOLE_BYTES;
        const from = smallWhole ? 0 : (sl ?? 1) - 1;
        const to = smallWhole ? lines.length : el ?? lines.length;
        const ranged = askedRange && !smallWhole;
        const ledgerKey = ranged ? `${reqPath}#L${from + 1}-${Math.min(to, lines.length)}` : reqPath;
        const shownPath = ranged ? `${reqPath} (lines ${from + 1}-${Math.min(to, lines.length)})` : reqPath;
        // ⚠️ THE SAME FILE, AGAIN, UNCHANGED — measured at 84% of all reads in a real build (see
        // repeatedReads.ts for the numbers, and for why this is a NUDGE and not a cache: a cache saves
        // a 200ms round-trip and none of what actually costs, because the turn is already spent and the
        // body is already on its way into the context either way).
        //
        // The content is ALWAYS returned in full. Suppressing it would save real tokens and is exactly
        // the wrong trade — if the model's context has been trimmed, "you already have this" leaves it
        // unable to proceed at all.
        //
        // 🔴 AND WHEN THE NUDGE IS IGNORED (autopsy c847b523): nine reads of one file, zero writes,
        // the user pressed Stop at 108s — and the notice was word-for-word identical all nine times.
        // `stalls` counts only the reads that were unchanged AND followed NO write anywhere in the
        // project, so it is a count of provably useless steps rather than of impatience; a re-read
        // after an edit resets it to zero and never escalates. At READ_LOOP_LIMIT the wording becomes
        // a stop. The content is still returned in full — see repeatedReads.ts for why that line is
        // not negotiable.
        // 🔴 TWO LEDGERS, TWO QUESTIONS (autopsy f15a9bcc, 2026-09-23). The shared ledger answers "how
        // much re-reading did this BUILD do?" for the report, across every agent. The notice answers a
        // different question — "have YOU already got this file?" — and only THIS agent's own reads can
        // answer it, because a sub-agent starts with an empty context. Driving the notice from the
        // shared ledger told fresh sub-agents, on their FIRST read, "you already have it" and even
        // "STOP — do not read this path again" (the reviewer was told so about a file it had never
        // seen). A model told it holds a file it does not hold works blind — that is wandering we caused.
        const prior = this._readLedger.get(ledgerKey);
        const readCount = (prior?.count ?? 0) + 1;
        const unchanged = prior !== undefined && prior.content === full;
        const nothingWritten = prior !== undefined && prior.writeSeq === this._writeSeq;
        const stalls = unchanged && nothingWritten ? (prior?.stalls ?? 0) + 1 : 0;
        const own = this._ownReads.get(ledgerKey);
        const ownCount = (own?.count ?? 0) + 1;
        const ownUnchanged = own !== undefined && own.content === full;
        // 🔴 A SPECIALIST'S FIRST READ IS NOT A WASTED RE-READ (autopsy 3f959fde, 2026-10-01). The report
        // counted a file "re-read unchanged" whenever ANY agent had read it before — so the Frontend
        // specialist's first look at `src/App.tsx`, which it needed because a child starts with an empty
        // context, was billed in REPEATED_READS as a step that "buys nothing". Waste is THIS agent reading
        // what it already holds; the shared ledger keeps counting every read for the totals.
        const unchangedRereads = (prior?.unchangedRereads ?? 0) + (ownUnchanged && !(ownCount === 2 && own?.handed === true) ? 1 : 0);
        this._readLedger.set(ledgerKey, { count: readCount, content: full, writeSeq: this._writeSeq, stalls, unchangedRereads });
        const ownStalls = ownUnchanged && own.writeSeq === this._writeSeq ? own.stalls + 1 : 0;
        this._ownReads.set(ledgerKey, { count: ownCount, content: full, writeSeq: this._writeSeq, stalls: ownStalls });
        // A file handed over in the task, read for the first time, is a copy the agent HOLDS — but it did
        // not "read it before", and saying so to a fresh reviewer read as a false claim (autopsy e49afa97).
        const notice = repeatedReadNotice(shownPath, ownCount, ownUnchanged, ownStalls, ownCount === 2 && own?.handed === true);
        if (ownStalls >= READ_LOOP_LIMIT) this._readLoopStops.n++;

        if (smallWhole) return `${notice}[the whole file — ${lines.length} lines, small enough that it is never sliced]\n${full}`;
        if (!ranged) return notice ? `${notice}${full}` : full;
        const slice = lines.slice(from, to).join('\n');
        return `${notice}[lines ${from + 1}-${Math.min(to, lines.length)} of ${lines.length} — the file is complete on disk]\n${slice}`;
      }

      case 'load_tools': {
        // P5c (AGENTV3_CORE_TOOLSET) — the route hands the dispatcher its build's DynamicToolset.
        if (!this._reliabilityHooks.loadTools) throw new Error('load_tools is not enabled for this build — every tool is already offered.');
        return this._reliabilityHooks.loadTools((input as { names?: unknown })?.names);
      }
      case 'read_guide': {
        // P5a (AGENTV3_MODULAR_PROMPT) — an on-demand prompt module.
        if (!this._reliabilityHooks.readGuide) throw new Error('read_guide is not enabled for this build — every guide is already in your instructions.');
        return this._reliabilityHooks.readGuide(reqStr(input, 'name'));
      }
      case 'append_file': {
        // P2b (AGENTV3_RESUME_TRUNCATED) — finish a cut-off write (buffered, never persisted until done)
        // or append to a file on disk. Every real write goes through write_file, so its guards still run.
        const path = reqStr(input, 'path');
        const more = reqStr(input, 'content');
        const done = (input as { done?: unknown })?.done === true;
        if (this._pendingWrites.has(path)) {
          const full = this._pendingWrites.append(path, more);
          if (!done) return `Buffered ${more.length} more chars for ${path} (${full.length} so far, not saved yet). Continue with append_file; pass done:true on the last part.`;
          this._pendingWrites.take(path);
          const res = await this.run({ ...call, name: 'write_file', input: { path, content: full } }, agent);
          return `Completed the cut-off write of ${path} (${full.split('\n').length} lines).\n${res}`;
        }
        let existing = '';
        try { existing = await this.actuator.readFile(this.workspaceId, path); } catch { existing = ''; }
        return this.run({ ...call, name: 'write_file', input: { path, content: existing + more } }, agent);
      }
      case 'write_file': {
        let path = reqStr(input, 'path');
        this._editsPerFile.delete(path); // a whole-file write is exactly what the edit-loop note asks for
        // NEXT.JS MIDDLEWARE LOCATION FIX (CargoPilot autopsy 2026-07-19): Next.js runs middleware ONLY
        // from the project root (`middleware.ts`) or `src/middleware.ts` — a `app/middleware.*` is
        // SILENTLY ignored, so the route guards / auth it holds never run and every guarded route is
        // unprotected while the app looks fine. Relocate the misplaced file to where Next actually reads
        // it. Deterministic (Next semantics are unambiguous — app/middleware is ALWAYS wrong). Kill
        // switch AGENTV3_NEXT_MW_FIX=off.
        if (process.env.AGENTV3_NEXT_MW_FIX !== 'off' && (this.framework === 'nextjs' || this.framework === 'next')) {
          const corrected = nextMiddlewareCorrectPath(path);
          if (corrected && corrected !== path) {
            this.narrate('fix.nextMiddlewareMoved', { from: path, to: corrected }, agent);
            try { getWorkspaceMemory(this.workspaceId).recordAudit(`[NEXT-MW] relocated misplaced middleware ${path} → ${corrected}`); } catch { /* audit best-effort */ }
            path = corrected;
          }
        }
        // JSX IN A `.ts` FILE (owner item 3): esbuild/tsc reject JSX under `.ts`, so the build dies on a
        // valid component. Write it as `.tsx` instead — only for a NEW file whose importers (if any) use
        // extension-less specifiers, so nothing is clobbered and no import needs rewriting. Otherwise the
        // write proceeds unchanged. Kill switch AGENTV3_TS_JSX_RENAME=off.
        if (tsJsxRenameEnabled() && /\.ts$/.test(path) && tsFileHasJsx(reqStr(input, 'content'))) {
          try {
            const listed = await this.actuator.listFiles(this.workspaceId).catch(() => null);
            const rel = toWorkspaceRelPath(path, SANDBOX_WORKSPACE_ROOT);
            const importers = getWorkspaceMemory(this.workspaceId).impactRadius(rel).direct;
            const importerContents: string[] = [];
            for (const imp of importers.slice(0, 20)) {
              const c = await this.actuator.readFile(this.workspaceId, imp).catch(() => null);
              if (typeof c === 'string') importerContents.push(c);
              else { importerContents.push(`'./${rel.split('/').pop()}'`); break; } // unreadable importer → treat as unsafe
            }
            const to = tsxRelocationFor(rel, reqStr(input, 'content'), listed ? new Set(listed) : null, importerContents);
            if (to) {
              try { getWorkspaceMemory(this.workspaceId).recordAudit(`[TS-JSX] wrote ${rel} as ${to} (contains JSX)`); } catch { /* audit best-effort */ }
              path = to;
            }
          } catch { /* best-effort — the write proceeds at the original path */ }
        }
        // Middleware relocation (above) can change the path. guardedWrite applies the config pin,
        // preview-bridge strip, probe, package pin, import dedupe and design-kit keep — once.
        const wrote = await this.guardedWrite(path, reqStr(input, 'content'), { agent, source: 'write_file', allowOverwrite: true });
        path = toWorkspaceRelPath(path, SANDBOX_WORKSPACE_ROOT);
        const content = wrote.content;
        const kind = wrote.kind;
        const existingContent = wrote.existingContent;
        const kitKeep = { content, note: wrote.kitNote };
        this.state?.recordFileChange({ path, kind }, agent);
        // A stale copy of this module under an earlier-resolving extension would run INSTEAD of it.
        const twinNote = await this.removeShadowTwins(path, agent);
        // E7 — stream the written content to the UI Diff tab as a live diff event (create → additions
        // only; wholesale rewrite → removed+added), bounded so a large file can't produce a huge event.
        // Previously only edit_file emitted a diff, so the Diff tab stayed empty through a fresh build.
        this.events?.emit({
          type: 'diff', agent,
          diff: { path, patch: boundedWholeFileDiff(kind === 'modify' ? existingContent : '', content) },
          ts: Date.now(),
        });
        const mem = getWorkspaceMemory(this.workspaceId);
        mem.indexFile(path, content);
        // Level 3: update embedding index for semantic search (best-effort, async, non-blocking).
        getEmbeddingStore(this.workspaceId).addFile(path, content).catch(() => {});
        this.scheduleCheckpoint(`${kind} ${path}`);
        // Level 4: post-write static review — flag missing imports, typos, stub files.
        const review = reviewEdit(path, content);
        const reviewNote = formatReviewResult(review, path);
        // Level 5: impact cascade — warn the agent which files import the edited file.
        const { direct: impactFiles } = mem.impactRadius(path);
        const cascadeNote =
          impactFiles.length > 0
            ? `\nIMPACT: ${impactFiles.length} file(s) import ${path}: ${impactFiles.slice(0, 5).join(', ')}${impactFiles.length > 5 ? '…' : ''}. Verify they still compile.`
            : '';
        // Level 6: test file hint — if a test file exists, suggest running it.
        const testHint = testFileHint(path);
        // WRITE-TIME IMPORT CHECK (admin report 2026-08-11): a generated TEST importing a member its
        // component does not export failed a user's APK build on GitHub. Detection and a deterministic
        // fixer both already existed but ran at the END, by which time "the agent's intent was
        // elsewhere and these files are never revisited". Told here, it is fixed in the same turn.
        // Never blocks the write; any failure inside it yields no note at all.
        // THE WRITE-TIME STEERING — hooks, test imports, the compiler, labels/spacing — while the model
        // still holds the file (autopsies e706e068, 31dc61fd and the 2026-08-11 import report). ONE
        // helper, shared by all four write doors: see `writeSteeringNotes` for why it is not inlined.
        const steeringNotes = await this.writeSteeringNotes({ [path]: content });
        // Replacing our own untouched starter file is the job, not a risk (starterFragment.ts).
        if (kind === 'modify' && isOurStarterFile(path, existingContent, starterTemplates())) {
          return `Replaced the starter ${path} (${Buffer.byteLength(content, 'utf8')} bytes).` + reviewNote + cascadeNote + testHint + steeringNotes + kitKeep.note + twinNote;
        }
        if (kind === 'modify') {
          // write_file replaced an EXISTING file wholesale. For anything except a
          // deliberate full-rewrite, this risks silently dropping unrelated code.
          // Return the CURRENT (pre-overwrite) content so the agent can immediately
          // issue a precise edit_file call instead — no extra read_file round-trip.
          // The write already happened above; we can't undo it, but we make the next
          // step as cheap as possible and strongly discourage this pattern.
          const preview =
            existingContent.length <= 2000
              ? existingContent
              : existingContent.slice(0, 2000) + '\n…(truncated — use read_file for full content)';
          // Forensic edit-discipline verdict: a rewrite materially smaller than the file it replaced
          // is the classic "model regenerated from memory and dropped code" signature — say so honestly.
          const risk = assessFullRewrite(existingContent, content);
          return (
            `Updated ${path} (${Buffer.byteLength(content, 'utf8')} bytes).\n` +
            `${risk.message} The file content BEFORE this overwrite was:\n\`\`\`\n${preview}\n\`\`\`` +
            reviewNote + cascadeNote + testHint + steeringNotes + kitKeep.note + twinNote
          );
        }
        return `Created ${path} (${Buffer.byteLength(content, 'utf8')} bytes).` + reviewNote + cascadeNote + testHint + steeringNotes + twinNote;
      }

      case 'write_files_batch': {
        const rawFiles = (input as Record<string, unknown>)?.files;
        if (!Array.isArray(rawFiles) || rawFiles.length === 0) {
          refuse('write_files_batch: files array is empty or missing.');
        }
        const parsedFiles: { path: string; content: string }[] = rawFiles.map((f: unknown) => {
          if (typeof f !== 'object' || f === null) throw new Error('Each file entry must be an object.');
          const obj = f as Record<string, unknown>;
          const p = reqStr(obj, 'path');
          this.assertWritable(p); // C2 — one protected entry fails the whole batch, never half-applies
          this.assertTextWritable(p);
          // Transforms (vite host, postgres lock, pins) run inside guardedWrite so the diff and the
          // memory index see the content that actually landed.
          return { path: p, content: reqStr(obj, 'content') };
        });
        // Collapse duplicate paths within one batch to their LAST entry (last write wins — the same
        // final state the old serial loop produced), so the parallel writers below never race two
        // writes on the same path (a race would leave nondeterministic content on disk).
        const dedupedByPath = new Map<string, { path: string; content: string }>();
        for (const f of parsedFiles) dedupedByPath.set(f.path, f);
        // Sort by import dependencies: files that import others go after their deps. Purely for a
        // readable, deterministic result summary — writes are order-independent across distinct paths.
        const sorted = topoSortBatch([...dedupedByPath.values()]);
        const batchMem = getWorkspaceMemory(this.workspaceId);
        // DUPLICATE-MODULE guard (batch parity, TaskForge autopsy 2026-07-18): drop any batched file that
        // would create a SECOND copy of a module already present — in the workspace OR earlier in THIS
        // batch — under a different convention root (app/ vs src/ vs src/app/). The parallel copy is never
        // written, so it can never drift and break the build. An edit of an existing exact path is always
        // kept. Kill switch AGENTV3_DUP_MODULE_GUARD=off (parity with write_file).
        const dupGuardOn = process.env.AGENTV3_DUP_MODULE_GUARD !== 'off';
        const dupSkipped: string[] = [];
        let toWrite = sorted;
        if (dupGuardOn) {
          const known = new Set<string>();
          try { for (const f of batchMem.graph().files) known.add(f); } catch { /* best-effort */ }
          toWrite = sorted.filter((file) => {
            if (known.has(file.path)) return true; // modify of an existing exact path — always allowed
            const dup = duplicateModuleTarget(file.path, known);
            if (dup) { dupSkipped.push(`${file.path} (already at ${dup})`); return false; }
            known.add(file.path); // this new module now exists for the rest of the batch
            return true;
          });
          for (const s of dupSkipped) {
            try { batchMem.recordAudit(`[BLOCKED-DUPLICATE-MODULE] skipped parallel copy in batch: ${s}`); } catch { /* best-effort */ }
          }
        }
        // Write every file in bounded parallel (mirrors fastWrite's mapWithConcurrency(files, 6, …)).
        // A serial loop cost 2 remote round-trips PER file (create-vs-modify probe + write) — ~6-12s
        // for a 20-file batch, the single biggest "why is it so slow" in a large build. Distinct paths
        // are order-independent (final sandbox state is identical regardless of write order) and each
        // file's create-vs-modify verdict depends only on whether it pre-existed the batch, not on its
        // siblings — so bounded concurrency is safe. mapWithConcurrency is order-preserving, so the
        // summary arrays below stay in topo order. JS is single-threaded, so the in-worker hooks never
        // interleave mid-statement.
        const perFile = await mapWithConcurrency(toWrite, 6, async (file) => {
          let kind: 'create' | 'modify' = 'create';
          let priorContent = '';
          try {
            priorContent = await this.actuator.readFile(this.workspaceId, file.path);
            kind = 'modify';
          } catch (err) {
            if (!isNotFoundError(err)) {
              return {
                path: file.path, kind, shrink: false, blocked: false,
                failed: `Could not read the existing ${file.path} safely (transient sandbox error) — not overwriting it. Retry in a moment.`,
              };
            }
            kind = 'create';
          }
          if (isDestructiveEmptyOverwrite(file.path, priorContent, file.content)) {
            getWorkspaceMemory(this.workspaceId).recordAudit(
              `[BLOCKED-DESTRUCTIVE] refused empty-overwrite of source file (batch): ${file.path}`,
            );
            return { path: file.path, kind, shrink: false, blocked: true, failed: emptyOverwriteMessage(file.path) };
          }
          const batchErased = wouldEraseUserSecrets(file.path, priorContent, file.content);
          if (batchErased.length > 0) {
            getWorkspaceMemory(this.workspaceId).recordAudit(
              `[BLOCKED-DESTRUCTIVE] refused to erase ${batchErased.length} user secret(s) in ${file.path} (batch)`,
            );
            return { path: file.path, kind, shrink: false, blocked: true, failed: eraseUserSecretsMessage(file.path, batchErased) };
          }
          if (kind === 'create' && this.duplicateModuleRefusal(file.path)) {
            return { path: file.path, kind, shrink: false, blocked: true };
          }
          try {
            const wrote = await this.guardedWrite(file.path, file.content, { agent, source: 'write_files_batch', allowOverwrite: true });
            // Match write_file: replacing our untouched starter is the job, not user-code loss.
            // Use the guarded write's canonical preimage, not the earlier batch probe.
            let replacedStarter = false;
            if (wrote.kind === 'modify') {
              try {
                replacedStarter = isOurStarterFile(toWorkspaceRelPath(file.path, SANDBOX_WORKSPACE_ROOT), wrote.existingContent, starterTemplates());
              } catch { /* Unproven ownership keeps the warning; the write already succeeded. */ }
            }
            const shrink = wrote.kind === 'modify' && !replacedStarter && assessFullRewrite(wrote.existingContent, wrote.content).level === 'shrink';
            this.state?.recordFileChange({ path: file.path, kind: wrote.kind }, agent);
            this.events?.emit({
              type: 'diff', agent,
              diff: { path: file.path, patch: boundedWholeFileDiff(wrote.kind === 'modify' ? wrote.existingContent : '', wrote.content) },
              ts: Date.now(),
            });
            batchMem.indexFile(file.path, wrote.content);
            getEmbeddingStore(this.workspaceId).addFile(file.path, wrote.content).catch(() => {});
            return { path: file.path, kind: wrote.kind, shrink, replacedStarter, kitNote: wrote.kitNote, content: wrote.content };
          } catch (err) {
            const reason = err instanceof Error ? err.message : String(err);
            return { path: file.path, kind, shrink: false, blocked: false, failed: reason };
          }
        });
        const blocked: string[] = perFile.filter((r) => (r as { blocked?: boolean }).blocked).map((r) => r.path);
        const notWritten = perFile.filter((r): r is typeof r & { failed: string } => typeof (r as { failed?: string }).failed === 'string');
        const writtenRows = perFile.filter((r) => !(r as { blocked?: boolean }).blocked && !(r as { failed?: string }).failed);
        const written: string[] = writtenRows.map((r) => r.path);
        const overwritten: string[] = writtenRows.filter((r) => r.kind === 'modify' && !('replacedStarter' in r && r.replacedStarter)).map((r) => r.path);
        const shrunk: string[] = writtenRows.filter((r) => r.shrink).map((r) => r.path);
        // Checkpoint ONCE for the whole batch — NOT once per file. A git commit per file made an
        // N-file batch cost N commits (with `git add -A` each ~45s pre-gitignore), which is exactly
        // what pushed builds past the wall-clock cap. One commit per batch is both correct (the batch
        // is one logical change) and fast.
        this.scheduleCheckpoint(`write ${written.length} file(s): ${written.slice(0, 5).join(', ')}${written.length > 5 ? '…' : ''}`);
        const overwriteWarning = overwritten.length
          ? `\n⚠️  FULL-REWRITE WARNING: ${overwritten.length} of these already existed and were REPLACED wholesale (${overwritten.slice(0, 8).join(', ')}${overwritten.length > 8 ? '…' : ''}). Unless a full rewrite was intended, use edit_file (old_string → new_string) for surgical changes so unrelated code isn't dropped.`
          : '';
        // Escalate the honest verdict for files that shrank sharply — the classic "regenerated from memory
        // and dropped code" signature (parity with the single-file write_file path).
        const contentLossWarning = shrunk.length
          ? `\n⚠️  LIKELY CONTENT LOSS: ${shrunk.length} of these rewrites came back much smaller than the file they replaced (${shrunk.slice(0, 8).join(', ')}${shrunk.length > 8 ? '…' : ''}) — a wholesale write commonly drops code the model forgot. Re-read those files and restore anything you did not intend to delete.`
          : '';
        // Self-destruct guard: any file whose write was refused for being an empty-overwrite of populated source.
        const blockedWarning = blocked.length
          ? `\n[GOVERNANCE BLOCKED] ${blocked.length} file(s) were NOT written — refused to blank populated source (${blocked.slice(0, 8).join(', ')}${blocked.length > 8 ? '…' : ''}). Write their FULL new content, or leave them untouched.`
          : '';
        const dupWarning = dupSkipped.length
          ? `\n[DUPLICATE MODULE BLOCKED] ${dupSkipped.length} file(s) were NOT written — they would create a SECOND copy of a module that already exists under a different directory convention (${dupSkipped.slice(0, 8).join('; ')}${dupSkipped.length > 8 ? '…' : ''}). Two copies drift and break the build — EDIT the existing file(s) in place. Use ONE directory convention for the whole app.`
          : '';
        // M1-S1.2 (prevent-not-heal): write-time Rules-of-Hooks guard on the batch's written files —
        // the same steering as write_file/edit_file, extended to the multi-file create path so a new
        // component with a runtime-crashing hook is fixed this turn, not caught post-build. Run across
        // all written files at once (cross-file context); the note names each violating file.
        const writtenSet = new Set(written);
        const writtenRecord: Record<string, string> = {};
        for (const r of writtenRows) {
          const body = (r as { content?: string }).content;
          if (writtenSet.has(r.path) && typeof body === 'string') writtenRecord[r.path] = body;
        }
        // ONE compile for the whole batch (the queue coalesces anyway); each note names its own file.
        const batchSteeringNotes = await this.writeSteeringNotes(writtenRecord);
        const kitKeepNotes = perFile.map((r) => (r as { kitNote?: string }).kitNote ?? '').join('');
        // Sequential on purpose: the first call lists the sandbox once and the rest reuse it.
        let twinNotes = '';
        for (const p of written) twinNotes += await this.removeShadowTwins(p, agent);
        const notWrittenLine = notWritten.length
          ? `\nWritten (do not rewrite these): ${written.join(', ')}\nNot written: ${notWritten.map((r) => `${r.path} — ${r.failed}`).join('; ')}`
          : '';
        const summary = `Wrote ${written.length} file(s) in dependency order: ${written.join(', ')}.${overwriteWarning}${contentLossWarning}${blockedWarning}${dupWarning}${batchSteeringNotes}${kitKeepNotes}${twinNotes}${batchSizeNote(dedupedByPath.size)}${notWrittenLine}`;
        // 🔴 A REFUSAL LEADS WITH WHAT FAILED (r6–r10 autopsy, 2026-10-18). The rejection used to open with
        // "Wrote 2 file(s)…" and put "Not written" last, after every steering note — where a capped tool result
        // cut it off, so the model read a success and never rewrote the missing files.
        if (notWritten.length > 0) refuse(batchRefusalText(written, notWritten, summary));
        return summary;
      }

      case 'edit_file': {
        const path = reqStr(input, 'path');
        this.assertWritable(path); // C2 — an edit is a write; the same protection applies
        this.assertTextWritable(path);
        const oldStr = reqStr(input, 'old_string');
        const newStr = reqStr(input, 'new_string');
        const existing = await this.actuator.readFile(this.workspaceId, path);
        // Exact match first, with a whitespace-tolerant fallback so a patch whose
        // indentation/spacing is slightly off still applies (still required to be
        // unique). applyEdit throws the same honest "not found" / "not unique" errors.
        let applied: EditResult;
        try {
          applied = applyEdit(existing, oldStr, newStr, path);
        } catch (missErr) {
          // Name WHERE the quoted text came from (a refused change, a stale read, memory) — Q-2697, editProvenance.ts.
          throw withEditMissProvenance(missErr, path, oldStr, existing, this.fileViews);
        }
        const { updated: edited, matchedOld, note } = applied;
        this.assertGrows(path, edited); // growth guard, lock 1: an edit is a write
        // If an edit to a Vite/tsconfig left it missing a critical backstop, restore it.
        const deduped = this.dedupeImportsForSource(path, guardConfigContent(path, this.applyPostgresProviderLock(path, edited), { framework: this.framework }), agent);
        // Parity with write_file: an edit that cuts design-kit rules out of the stylesheet keeps them
        // (autopsy e725e002 — this door was the one left open by the write-door guard).
        const editKit = this.keepDesignKit(path, deduped, existing);
        const labels = labelAuthoredFields(path, existing, editKit.content);
        const updated = labels.code;
        const editKitNote = editKit.note + labels.note;
        if (isSecretFilePath(path) && updated.includes(SECRET_MASK)) {
          refuse(secretPlaceholderWriteMessage(path));
        }
        // Self-destruct guard: an edit that reduces a populated source file to empty/whitespace blanks it
        // — same catastrophe as deletion. Refuse before writing so the file survives (StudySync autopsy).
        if (isDestructiveEmptyOverwrite(path, existing, updated)) {
          getWorkspaceMemory(this.workspaceId).recordAudit(
            `[BLOCKED-DESTRUCTIVE] refused empty-overwrite of source file (edit): ${path}`,
          );
          refuse(emptyOverwriteMessage(path));
        }
        // Parse guard: refuse an edit that would break a clean file (duplicate declaration / broken JSX),
        // so a syntactically-broken version is never saved — the model gets the exact spot + a fix hint.
        const editParseReject = await this.parseGuardRejection(path, existing, updated);
        if (editParseReject) { this.fileViews.note(path, updated, 'refused'); refuse(editParseReject); }
        this.fileViews.clearRefused(path);
        await this.refuseBrokenPageEdit(path, existing, updated);
        await this.actuator.writeFile(this.workspaceId, path, updated);
        this.onFileWrite?.(path, updated);
        this.noteDroppedImports(path, existing, updated);
        this.state?.recordFileChange({ path, kind: 'modify' }, agent);
        const editMem = getWorkspaceMemory(this.workspaceId);
        editMem.indexFile(path, updated);
        // Level 3: update embedding index (best-effort, non-blocking).
        getEmbeddingStore(this.workspaceId).addFile(path, updated).catch(() => {});
        this.events?.emit({
          type: 'diff',
          agent,
          // Show the text that was ACTUALLY replaced (verbatim from the file) so the
          // diff is honest even when a whitespace-flexible match was used.
          diff: { path, patch: labels.repaired ? miniDiff(existing, updated) : miniDiff(matchedOld, newStr) },
          ts: Date.now(),
        });
        this.scheduleCheckpoint(`edit ${path}`);
        // Level 4: post-edit static review — catch missing imports, typos, stub content.
        const editReview = reviewEdit(path, updated);
        const editReviewNote = formatReviewResult(editReview, path);
        // Level 5: impact cascade — warn about files that import the changed file.
        const { direct: editImpact } = editMem.impactRadius(path);
        const editCascadeNote =
          editImpact.length > 0
            ? `\nIMPACT: ${editImpact.length} file(s) import ${path}: ${editImpact.slice(0, 5).join(', ')}${editImpact.length > 5 ? '…' : ''}. Check they still compile.`
            : '';
        // Level 6: test file hint.
        const editTestHint = testFileHint(path);
        // M1-S1.1 (prevent-not-heal): write-time Rules-of-Hooks guard on the edited content.
        const editSteeringNotes = await this.writeSteeringNotes({ [path]: updated });
        // An edit that changes nothing the app runs is the same trap as a write (autopsy e725e002).
        const editTwinNote = await this.removeShadowTwins(path, agent);
        const editCount = (this._editsPerFile.get(path) ?? 0) + 1;
        this._editsPerFile.set(path, editCount);
        const editLoopNote = repeatedEditNotice(path, editCount);
        return `Edited ${path}.${note}` + editReviewNote + editCascadeNote + editTestHint + editSteeringNotes + editKitNote + editTwinNote + editLoopNote;
      }

      case 'bash': {
        // `.node_modules/.bin/X` is a typo, never a folder (autopsy bee95692: four dev-server launches
        // and two typechecks against it, ~5 min). Corrected before it reaches the shell; the agent is told.
        const rawCommand = reqStr(input, 'command');
        // 🔴 AN EMPTY COMMAND IS NOT A COMMAND THAT SUCCEEDED (autopsy 2b1f845e). Five `bash` calls
        // arrived with `"command": ""`; the shell ran nothing, answered exit 0 with no output, and the
        // model read that as "done" and moved on, until the loop guard stepped in. A tool that reports
        // success for work it never did is the fake-success class — so it says what was wrong instead.
        if (!rawCommand.trim()) throw new Error(emptyCommandMessage(input));
        // P5b (AGENTV3_BANNED_PACKAGE_GUARD) — refuse an install of a banned package BEFORE it runs.
        if (bannedPackageGuardEnabled()) {
          const refusal = bannedInstallRefusal(rawCommand);
          if (refusal) throw new Error(refusal);
        }
        // failedbr #1803: apt/yum/apk/brew need root this sandbox does not have — answered before they fail.
        const systemInstall = systemPackageInstallRefusal(rawCommand);
        if (systemInstall) throw new Error(systemInstall);
        const typoFix = fixNodeModulesTypo(rawCommand);
        const cdFix = fixSandboxWorkspaceCd(typoFix.command);
        const command = sharedBareTypecheckCommand(cdFix.command, this.tsBuildInfoId);
        // Scaffold guard: create-* generators (`npm create vite`, `npx create-*`,
        // `npm init <gen>`) require a newer Node than the fixed-version sandbox and
        // FAIL — after which the agent tends to improvise a nested project subdir.
        // A Vite+React+TS scaffold already lives at the workspace root, so short-
        // circuit the doomed command and redirect the agent there instead of
        // running something we KNOW fails and burning build turns.
        const guard = scaffoldGuard(command);
        if (guard.blocked) {
          await this.ensureViteScaffold();
          const files = await this.actuator.listFiles(this.workspaceId).catch(() => [] as string[]);
          const msg = scaffoldGuardMessage(guard.reason ?? '', files);
          getWorkspaceMemory(this.workspaceId).recordAudit(
            `scaffold-guard blocked create-* generator: ${command.slice(0, 160)}`,
          );
          this.state?.appendTerminal(msg);
          refuse(msg);
        }
        // CLONING THE PROJECT INTO THE PROJECT — REFUSED (autopsy c5fd6ad1 + bff0bf23, 2026-09-21).
        // A survey turn whose prompt said "Do not change any files yet" ran
        // `git clone <the repo we had just imported> workspace/mitrify`, and because every command
        // runs with `cwd: WORKSPACE_ROOT` that landed a SECOND complete copy of the user's app inside
        // their app — 175 → 352 source files, two React roots, and a heal pass on the NEXT turn that
        // spent 3.5 minutes editing the copy the engine had created. Same shape as the scaffold guard
        // above, and refused for the same reason: a prompt already said not to and was ignored.
        // Fires ONLY when the project is already here, so the July import-rescue clone (an import
        // that landed nothing) still runs. Kill switch AGENTV3_CLONE_GUARD=off.
        if (process.env.AGENTV3_CLONE_GUARD !== 'off') {
          const cloneDest = cloneDestination(command);
          let projectFileCount = 0;
          // Only asked when the command IS a clone into the workspace, so an ordinary command pays
          // nothing. In-process (the project graph), never a sandbox round trip.
          if (cloneDest.kind === 'inside') {
            try { projectFileCount = getWorkspaceMemory(this.workspaceId).graph().files.length; } catch { projectFileCount = 0; }
          }
          if (shouldRefuseClone({ destination: cloneDest, projectFileCount })) {
            const target = cloneDest.kind === 'inside' ? cloneDest.target : '';
            const cmsg = cloneGuardMessage(target, projectFileCount);
            try {
              getWorkspaceMemory(this.workspaceId).recordAudit(
                `clone-guard refused clone into the workspace (${target}): ${command.slice(0, 160)}`,
              );
            } catch { /* audit best-effort */ }
            this.state?.appendTerminal(cmsg);
            refuse(cmsg);
          }
        }
        // BROWSER-ONLY CODE IS NOT RUN IN NODE (queue row Q-146). A browser-oriented localStorage seed
        // was run with `npx tsx`, failed on `window is not defined` — deterministically, since node has
        // no such global — and the agent then hand-mocked `window` into a stack overflow: 4 failures,
        // ~10 minutes of the user's build on a command whose outcome was knowable before it ran. Same
        // answer as the five guards above: decide before the shell, and hand back the path that works.
        // One read, and ONLY when the command really is `node`/`tsx`/`ts-node` pointed at a project
        // file — an ordinary command pays nothing. Kill switch AGENTV3_BROWSER_ONLY_GUARD=off.
        const runTarget = nodeRunTarget(command);
        if (runTarget) {
          let runSource: string | null = null;
          try { runSource = await this.actuator.readFile(this.workspaceId, runTarget.file); } catch { runSource = null; }
          const browserUses = shouldRefuseBrowserOnlyRun(runTarget, runSource);
          if (browserUses.length > 0) {
            const bmsg = browserOnlyRunMessage(runTarget, browserUses);
            try {
              getWorkspaceMemory(this.workspaceId).recordAudit(
                `browser-only guard refused ${runTarget.runner} ${runTarget.file} (${browserUses.map((u) => u.global).join(', ')})`,
              );
            } catch { /* audit best-effort */ }
            this.state?.appendTerminal(bmsg);
            refuse(bmsg);
          }
        }
        // THE SHELL IS NOT A WAY AROUND THE GREEN FREEZE (autopsy 8e124182). The freeze lives in the
        // actuator's writeFile; `cat > src/lib/seed.ts <<EOF` never passes through it, and in that report
        // a model refused twice by the freeze said so in as many words and used exactly that. Ask the
        // freeze about every file the command plainly writes: a refused one throws the same
        // GreenFreezeError as write_file (and is recorded as deferred); an allowed one is reported to the
        // write observer, so POST_GREEN_WRITES counts shell writes too. Nothing is asked when the app is
        // not latched green, so an ordinary build's commands pay nothing.
        if (isGreenLatched(this.workspaceId)) {
          for (const target of shellWriteTargets(command)) assertWriteAllowed(this.workspaceId, target);
        }
        // Preview guard: the live preview is MANAGED (E2BActuator detects `npm run dev` and binds
        // host / pins port / sets allowedHosts / health-checks / publishes the URL). When it looks
        // blank the agent tends to improvise — `pkill -f vite`, `serve dist`, `vite preview`,
        // port-hopping — none of which the preview proxy serves (two real reports burned 8+ min in
        // this loop). Redirect those to the one managed path instead of running them.
        const preview = previewGuard(command);
        if (preview.redirect) {
          const pmsg = previewGuardMessage(preview.reason ?? '');
          getWorkspaceMemory(this.workspaceId).recordAudit(
            `preview-guard redirected manual preview command: ${command.slice(0, 160)}`,
          );
          this.state?.appendTerminal(pmsg);
          refuse(pmsg);
        }
        // Governance (Layer 58): classify the command's risk BEFORE execution.
        // DESTRUCTIVE SOURCE-DIR DELETION — BLOCKED (deep-test "PaisaTrack", 2026-07-15). The builder
        // ran `rm -rf src/components src/hooks src/types src/utils` to "fix" two trivial tsc errors,
        // wiping the feature components → the app shipped with orphaned/missing features. Recursively
        // deleting a source directory during a build almost always destroys working app code; refuse it
        // and tell the model to fix the specific error in-file instead. Checked BEFORE the generic risk
        // classifier so the message is the actionable one.
        const destructiveTarget = destructiveSourceDeletionTarget(command);
        if (destructiveTarget) {
          const blockMsg = destructiveSourceDeletionMessage(destructiveTarget);
          getWorkspaceMemory(this.workspaceId).recordAudit(
            `[BLOCKED-DESTRUCTIVE] refused source-dir delete: ${command.slice(0, 200)}`,
          );
          this.state?.appendTerminal(blockMsg);
          refuse(blockMsg);
        }
        // RUNTIME MANIFEST DELETION — BLOCKED (autopsy 042e472f): package.json / index.html / tsconfig.json
        // removed one by one slipped past every source guard, and the project could no longer run at all.
        const manifestTarget = runtimeManifestDeletionTarget(command);
        if (manifestTarget) {
          const blockMsg = runtimeManifestDeletionMessage(manifestTarget);
          try { getWorkspaceMemory(this.workspaceId).recordAudit(`[BLOCKED-DESTRUCTIVE] refused runtime-manifest delete: ${command.slice(0, 200)}`); } catch { /* audit best-effort */ }
          this.state?.appendTerminal(blockMsg);
          refuse(blockMsg);
        }
        // STILL-IMPORTED FILE DELETION — BLOCKED (admin 2026-08-02: "galat tarah se file delete ho hi na").
        // The bulk guard above deliberately allows deleting ONE stale file by name — right for genuinely
        // dead code, catastrophic for a module other files still import: it vanishes, every importer breaks
        // and the app stops building. The project's own import graph already knows who depends on what, so
        // refuse EXACTLY the deletes that would orphan a live importer and allow the rest. Honest cleanup
        // keeps working; a build-killing delete becomes impossible. Kill switch AGENTV3_DELETE_GUARD=off.
        //
        // ⚠️ The targets this parser finds are ALSO what tells the project graph a file is gone
        // (autopsy 8b3dca5c — see `fileDeletion.ts`). They are collected whether or not the guard is
        // armed, because "this command removes src/x.tsx" is a fact about the command, not a policy;
        // only the REFUSAL below is flag-gated, exactly as before.
        // A FILE THE USER PUT HERE IS NOT THE BUILD'S TO DELETE (autopsy 4d538ca3 — see
        // userFileGuard.ts). Every guard above protects app SOURCE; a page the user added from Code
        // Studio had no protection at all, and the model removed it to clear a score.
        if (userFileGuardEnabled() && this.userOwned.length > 0) {
          const unasked = unaskedUserFileRemovals(shellRemovalTargets(command), this.userOwned, this.userRequest);
          if (unasked.length > 0) {
            const blockMsg = userFileRemovalMessage(unasked);
            try {
              getWorkspaceMemory(this.workspaceId).recordAudit(`[BLOCKED-USER-FILE] refused delete of the user's file(s): ${unasked.join(', ')}`);
            } catch { /* audit best-effort */ }
            try { this.userFileRefusalSink?.(unasked); } catch { /* the report line is best-effort */ }
            this.state?.appendTerminal(blockMsg);
            refuse(blockMsg);
          }
        }
        const deleteTargets = singleSourceDeleteTargets(command);
        if (process.env.AGENTV3_DELETE_GUARD !== 'off') {
          for (const target of deleteTargets) {
            let importers: string[] = [];
            try { importers = getWorkspaceMemory(this.workspaceId).impactRadius(target).direct; } catch { importers = []; }
            if (importers.length > 0) {
              const blockMsg = importedFileDeletionMessage(target, importers);
              try {
                getWorkspaceMemory(this.workspaceId).recordAudit(
                  `[BLOCKED-DESTRUCTIVE] refused delete of still-imported file ${target} (${importers.length} importer(s))`,
                );
              } catch { /* audit best-effort */ }
              this.state?.appendTerminal(blockMsg);
              refuse(blockMsg);
            }
          }
          // Q-118: nothing imports it, but its name says it builds a feature the user asked for, and no
          // other file carries that feature — deleting it removes a requested feature (featureFileGuard.ts).
          if (featureFileGuardEnabled() && deleteTargets.length > 0) {
            let requests: string[] = [];
            let projectFiles: string[] = [];
            try {
              const mem = getWorkspaceMemory(this.workspaceId);
              requests = [this.coverageRequest ?? this.userRequest ?? '', ...mem.recentRequests(6).reverse()];
              projectFiles = mem.knownFilePaths();
            } catch { /* no memory ⇒ no requests ⇒ nothing protected, exactly as before */ }
            for (const target of deleteTargets) {
              const hit = protectedFeatureFileDeletion(target, requests, projectFiles);
              if (!hit) continue;
              const blockMsg = protectedFeatureFileMessage(target, hit);
              try {
                getWorkspaceMemory(this.workspaceId).recordAudit(`[BLOCKED-FEATURE-FILE] refused delete of ${target} (builds requested "${hit.word}")`);
              } catch { /* audit best-effort */ }
              this.state?.appendTerminal(blockMsg);
              refuse(blockMsg);
            }
          }
        }
        // DESTRUCTIVE DEPENDENCY MUTATION — BLOCKED (deep-test SaaS dashboard, build 5ed0424a). The
        // preview was LIVE (Vite v5, dev server up), then the agent ran `npm audit fix --force` to "fix
        // vulnerabilities" — which force-upgraded Vite v5→v8 (a MAJOR break), crashed the running dev
        // server and KILLED the live preview, costing ~7 min to recover. A preview build never needs a
        // security audit, and force/moving-tag upgrades of a core tool only break the working app. Refuse
        // it and tell the model to keep the pinned versions. Checked BEFORE the generic risk classifier so
        // the message is the actionable one (pure guard: DependencyMutationGuard.ts).
        const depMutation = dependencyMutationGuard(command);
        if (depMutation) {
          const blockMsg = dependencyMutationGuardMessage(depMutation);
          getWorkspaceMemory(this.workspaceId).recordAudit(
            `[BLOCKED-DEPMUTATION:${depMutation.kind}] refused: ${command.slice(0, 200)}`,
          );
          this.state?.appendTerminal(blockMsg);
          refuse(blockMsg);
        }
        // HIGH-risk commands are BLOCKED outright — they are irreversible, exfiltrate
        // secrets, or execute remote code. MEDIUM commands run but carry a warning.
        const risk = classifyCommandRisk(command);
        if (risk.level === 'high') {
          const blockMsg = `[GOVERNANCE BLOCKED] Command not executed — HIGH-risk operation detected:\n  ${risk.reasons.join('\n  ')}\n  Command: ${command.slice(0, 300)}\n\nIf this was a legitimate need, rephrase the task to avoid dangerous shell patterns.` + envReadBlockedRemedy(risk.reasons, Object.keys(this.userSecretsEnv));
          getWorkspaceMemory(this.workspaceId).recordAudit(
            `[BLOCKED-HIGH] refused: ${command.slice(0, 200)} — ${risk.reasons.join('; ')}`,
          );
          this.state?.appendTerminal(blockMsg);
          refuse(blockMsg);
        }
        const cmdStartedAt = Date.now();
        // A command that can write files the parser cannot name is bracketed by a marker, so what it changed can
        // be read back afterwards (shellWriteReconcile.ts, autopsy 1d3ff0d5). Best-effort — never fails a command.
        const reconcileMarked = shellMayWriteOpaquely(command)
          ? await this.actuator.runCommand(this.workspaceId, markCommand()).then((r) => r.exitCode === 0, () => false)
          : false;
        // TD-12 — pin, quote, detach, vault .env and Postgres live in runShellLikeBash (also used by
        // run_migrations, TD-15). Every retry below runs `prepared`, the same string as this first run.
        const pageSnaps = await this.snapshotPagesNamedBy(command);
        const skippedBeforeCompile = this._writeTypecheckStats.skippedNotReady ?? 0;
        const revisionBeforeCompile = getWorkspaceMemory(this.workspaceId).verificationRevision();
        const shell = await this.runShellLikeBash(command, agent, { record: false });
        const effectiveCommand = shell.effectiveCommand;
        const prepared = shell.prepared;
        const runPrepared = () => this.actuator.runCommand(this.workspaceId, withAppEnvFile(prepared));
        let { exitCode, stdout, stderr } = shell;
        const timing = shell.timing;
        if (shell.detached > 0) {
          stdout = `${stdout ?? ''}\n[note] ${shell.detached === 1 ? 'The background job was' : `${shell.detached} background jobs were`} started detached so this command could finish; its output goes to ${BACKGROUND_JOB_LOG} (read it with \`tail ${BACKGROUND_JOB_LOG}\`).`;
        }
        // WHAT npm WROTE IS WHAT GETS SAVED (2026-09-27). A shell install edits package.json behind the
        // captured writes, and a package.json the model wrote earlier would otherwise win at the final
        // save — dropping the dependency just installed (see manifestRewrittenBy). Read it back and record
        // it, exactly as the prisma-format self-heal below does for schema.prisma. Best-effort.
        if (exitCode === 0) {
          const rewritten = manifestRewrittenBy(effectiveCommand);
          if (rewritten) {
            try { this.onFileWrite?.(rewritten, await this.actuator.readFile(this.workspaceId, rewritten)); }
            catch { /* the sandbox scan at the final save still sees it */ }
            // …and the tree it installed is current: re-stamp node_modules, as every platform install does, or the
            // write-time typecheck stands down for the rest of the build (nodeModulesStampAfterInstall, failedbr #2278).
            const stamp = nodeModulesStampAfterInstall(rewritten);
            if (stamp) { try { await this.actuator.runCommand(this.workspaceId, stamp); } catch { /* the end-of-build typecheck still runs */ } }
          }
        }
        // AND SO IS EVERY FILE THE COMMAND PLAINLY WROTE (iPhone/candy report 7da1cdca, 2026-10-04). The
        // npm read-back above was one instance of a class: a shell write lands in the sandbox and never
        // reaches the captured writes, so the copy the model wrote EARLIER wins at the final save. In that
        // report `sed -i` snapped spacing in two files, every browser check saw the new files, and the
        // saved project, the preview copy and any publish got the old ones (SAVED_SOURCE_DIVERGES,
        // PREVIEW_SNAPSHOT_STALE). Read back what the shell's own syntax says it wrote — whatever the exit
        // code, because a failed command may still have changed a file — and record it through the one door.
        const pageNote = await this.restoreBrokenPages(pageSnaps); // a shell rewrite of a page gets the same verdict as write_file
        if (pageNote) stdout = `${stdout ?? ''}${pageNote}`;
        await this.recordShellWrites(effectiveCommand, manifestRewrittenBy(effectiveCommand));
        if (reconcileMarked) await this.reconcileShellWrites(effectiveCommand);
        // PRISMA RELATION SELF-HEAL (ShopKhata autopsy 2026-07-17): an LLM-written schema routinely
        // ships a HALF-relation ("user User?" with no opposite field / no references) — prisma
        // generate then fails with a validation error whose OWN message says the fix: "run `prisma
        // format`". ShopKhata burned 3 generate + 2 seed failures re-discovering this. Deterministic
        // close: on that exact failure class, run prisma format (completes the relation mechanically),
        // retry the original command ONCE, and report the successful retry honestly. Any other
        // failure — or a failed retry — falls through to the normal honest error path.
        if (
          exitCode !== 0 &&
          /\bprisma\s+(generate|db\s+push|migrate)\b/.test(command) &&
          /(missing an opposite relation field|specify the `references` argument|P1012)/i.test(`${stdout}\n${stderr}`)
        ) {
          try {
            const dirMatch = /^\s*cd\s+([^\s&;|]+)\s*&&/.exec(command);
            const fmtCmd = `${dirMatch ? `cd ${dirMatch[1]} && ` : ''}npx --no-install prisma format`;
            const fmt = await this.actuator.runCommand(this.workspaceId, fmtCmd);
            if (fmt.exitCode === 0) {
              const retry = await runPrepared();
              if (retry.exitCode === 0) {
                ({ exitCode, stdout, stderr } = retry);
                this.narrate('fix.prismaRelation', {});
                // The formatter rewrote schema.prisma in the sandbox — sync the durable copy so
                // restores/edits see the completed relation, not the broken original.
                const schemaPath = `${dirMatch ? `${dirMatch[1].replace(/\/+$/, '')}/` : ''}prisma/schema.prisma`;
                try {
                  const fixedSchema = await this.actuator.readFile(this.workspaceId, schemaPath);
                  this.onFileWrite?.(schemaPath, fixedSchema);
                  this.state?.recordFileChange({ path: schemaPath, kind: 'modify' }, 'architect');
                } catch { /* durable sync is best-effort */ }
              }
            }
          } catch { /* self-heal is best-effort — the original failure is still reported */ }
        }
        // PRISMA-CLI-NOT-INSTALLED SELF-HEAL (Bazaar-era autopsy 2026-07-20): a `prisma generate` (or any
        // prisma command) fails because the `prisma` CLI is NOT in node_modules — either package.json never
        // declared it, or a sandbox recycle wiped node_modules. `npx prisma generate` then tries to
        // auto-FETCH the latest (`prisma@7.8.0`) and, being non-interactive, aborts with
        // "npx canceled due to missing packages and no YES option". The model brute-forced this ~13 times
        // over ~10 MINUTES before it finally ran `npm install -D prisma` — burning the build's whole
        // window so the app shipped incomplete (59 files planned, ~43 built). Deterministic close: on that
        // exact "prisma package missing" signal, install prisma + @prisma/client (pinned to ^6 by
        // pinKnownDepsInInstallCommand — never v7) and retry the original command ONCE. Mirrors the other
        // prisma self-heals; best-effort, never blocks. Kill switch reuses AGENTV3_PRISMA_HINT=off.
        if (
          exitCode !== 0 &&
          process.env.AGENTV3_PRISMA_HINT !== 'off' &&
          /\bprisma\b/.test(command) &&
          isPrismaCliMissingError(`${stdout}\n${stderr}`)
        ) {
          try {
            const dirMatch = /^\s*cd\s+([^\s&;|]+)\s*&&/.exec(command);
            const cd = dirMatch ? `cd ${dirMatch[1]} && ` : '';
            const installCmd = pinKnownDepsInInstallCommand(`${cd}npm install -D prisma @prisma/client`);
            const inst = await this.actuator.runCommand(this.workspaceId, installCmd);
            if (inst.exitCode === 0) {
              const retry = await runPrepared();
              if (retry.exitCode === 0) {
                ({ exitCode, stdout, stderr } = retry);
                this.narrate('fix.toolkitInstalled', {});
              }
            }
          } catch { /* self-heal is best-effort — the original failure is still reported */ }
        }
        // PRISMA CLIENT-NOT-GENERATED SELF-HEAL (TaskForge fresh-build autopsy 2026-07-18): a seed step
        // (`prisma db seed`, `tsx prisma/seed.ts`, `ts-node seed`, `node dist/seed.js`, …) that RUNS BEFORE
        // `prisma generate` fails with "@prisma/client did not initialize yet — please run `prisma generate`"
        // / "@prisma/client has not been generated" / "did you mean `prisma generate`". TaskForge looped this
        // seed failure and burned wall-clock budget re-discovering the ordering. Deterministic close: on that
        // exact failure class (and only when the command is NOT itself a `prisma generate`), run
        // `npx prisma generate` once, then retry the original command ONCE. Any other failure — or a failed
        // retry — falls through to the normal honest error path. Mirrors the relation self-heal above.
        if (
          exitCode !== 0 &&
          !/\bprisma\s+generate\b/.test(command) &&
          /(@prisma\/client did not initialize|@prisma\/client has not been (generated|initialized)|did you mean to run [`']?prisma generate|Please run [`']?prisma generate|Cannot find module ['"]?\.prisma\/client|the client hasn'?t been generated)/i.test(
            `${stdout}\n${stderr}`,
          )
        ) {
          try {
            const dirMatch = /^\s*cd\s+([^\s&;|]+)\s*&&/.exec(command);
            const genCmd = `${dirMatch ? `cd ${dirMatch[1]} && ` : ''}npx prisma generate`;
            const gen = await this.actuator.runCommand(this.workspaceId, genCmd);
            if (gen.exitCode === 0) {
              const retry = await runPrepared();
              if (retry.exitCode === 0) {
                ({ exitCode, stdout, stderr } = retry);
                this.narrate('fix.clientGenerated', {});
              }
            }
          } catch { /* self-heal is best-effort — the original failure is still reported */ }
        }
        // PRISMA STRIPPED-ENUM CONSUMER SELF-HEAL (MediConnect autopsy 2026-07-19): a SQLite schema has
        // no enums, so FullStackGuards strips them to String — but a seed/route that still does
        // `import { AppointmentStatus } from '@prisma/client'` then crashes at load with
        // "does not provide an export named 'AppointmentStatus'" and the seed (exit 1) never runs.
        // Deterministic close: find the files importing the missing enum, make them coherent with a
        // String enum (drop the import name, `Enum.MEMBER` → 'MEMBER', `: Enum` → `: string`), and retry
        // the command ONCE. Mirrors the relation/generate self-heals above; best-effort, never blocks.
        if (exitCode !== 0) {
          const missingEnums = extractMissingPrismaExports(`${stdout}\n${stderr}`);
          if (missingEnums.length > 0) {
            try {
              const { files } = await collectWorkspaceFiles(this.actuator, this.workspaceId);
              let fixedAny = false;
              for (const [p, original] of Object.entries(files)) {
                if (!isEnumConsumerFile(p)) continue;
                let next = original;
                for (const enumName of missingEnums) next = fixDanglingEnumConsumer(p, next, enumName);
                if (next !== original) {
                  await this.actuator.writeFile(this.workspaceId, p, next);
                  try { this.onFileWrite?.(p, next); } catch { /* durable sync best-effort */ }
                  this.state?.recordFileChange({ path: p, kind: 'modify' }, 'architect');
                  fixedAny = true;
                }
              }
              if (fixedAny) {
                const retry = await runPrepared();
                if (retry.exitCode === 0) {
                  ({ exitCode, stdout, stderr } = retry);
                  this.narrate('fix.enumOnSqlite', { enums: missingEnums.join(', ') });
                }
              }
            } catch { /* self-heal is best-effort — the original failure is still reported */ }
          }
        }
        // POSTGRES DIED MID-BUILD → RE-PROVISION ONCE, then RELEASE the lock (FleetOps autopsy 2026-07-20).
        // The sandbox Postgres we provisioned was reaped ~2.5 min into the build (P1001). The builder could
        // not restart it (`pg_ctl`/`pg_ctlcluster` are exit 127 in its shell), and the provider-LOCK then
        // forced ~4 min of futile postgres retries until the builder escaped via `sed`. The correct
        // behaviour: (1) the ENGINE re-provisions Postgres via the actuator (the mechanism that actually
        // works), retry once; (2) if it STILL can't come back, mark it confirmed-dead so the lock releases
        // and the app degrades to SQLite gracefully instead of an unwinnable loop. Bounded to ONE re-provision.
        if (
          this.postgresProvisioned && !this.postgresConfirmedDead &&
          looksLikeDbUnreachable(`${stdout}\n${stderr}`)
        ) {
          if (canAttemptPostgresRevival(this.postgresReprovisionAttempts) && typeof this.actuator.provisionBackend === 'function') {
            this.postgresReprovisionAttempts += 1;
            try {
              this.narrate('db.wentAwayRestarting', {});
              const prov = await withTimeout(this.actuator.provisionBackend(this.workspaceId, ['db']), 130_000, 'sandbox-postgres-reprovision');
              const lines = postgresEnvLines(prov?.envVars?.DATABASE_URL ?? prov?.dbUrl);
              if (Object.keys(lines).length > 0) {
                const existingEnv = await this.readDotEnvForMerge('env-read');
                if (existingEnv.ok) {
                  await this.actuator.writeFile(this.workspaceId, '.env', mergeDotEnv(existingEnv.text, lines)).catch(() => {});
                }
              }
              const retry = await runPrepared();
              if (!looksLikeDbUnreachable(`${retry.stdout}\n${retry.stderr}`)) {
                ({ exitCode, stdout, stderr } = retry);
                this.postgresProvisionedAt = Date.now(); // revival verified — reset the preflight gate
                this.narrate('db.backOnline', {});
              } else {
                // The revival itself could not bring the DB back — another attempt would repeat the same
                // failure, so this is genuinely dead (not merely reaped). Confirm + release the lock now.
                this.postgresConfirmedDead = true;
              }
            } catch {
              this.postgresConfirmedDead = true;
            }
          } else {
            // Revival budget exhausted (POSTGRES_MAX_REVIVALS) or no provisioner, and it's STILL
            // unreachable → give up on Postgres for this preview and let the app fall to SQLite
            // (the lock now releases).
            this.postgresConfirmedDead = true;
          }
          if (this.postgresConfirmedDead) {
            getWorkspaceMemory(this.workspaceId).recordAudit('postgres confirmed dead in sandbox — releasing the provider lock so the app can use SQLite for the preview');
            this.narrate('db.fellBackToSqlite', {});
          }
        }
        // #3 — hand the raw result to the diagnosis bundle (best-effort; never breaks the build).
        try {
          this.onCommand?.({ command, exitCode, stdout, stderr, durationMs: Date.now() - cmdStartedAt, timing,
            typecheckProof: { revision: revisionBeforeCompile,
              project: checksWholeDefaultTsProject(command) || isAngularValidationCommand(command) || buildScriptTypecheckVerdict({ command, stdout, stderr, exitCode }) !== undefined },
          });
        } catch { /* diagnostics capture is best-effort */ }
        // 🔴 AND NOW TELL THE PROJECT MAP THE FILE IS GONE (autopsy 8b3dca5c). Everything above this
        // line already knew which source files the command would remove; nothing had ever acted on it
        // once the command succeeded, so a build that tidied up its own debris was then failed over the
        // debris. `fileDeletion.ts` carries the evidence and the three conditions.
        // …AND EVERYTHING ELSE A SHELL TOOK OUT (queue Q-246): a stylesheet, a folder, a glob, the source
        // of a `mv`. Only recorded paths are named, and each is confirmed gone in the sandbox first.
        let removedRecorded: string[] = [];
        let shellDeleted: string[] = [];
        if (exitCode === 0 && this.recordedPaths) {
          try { removedRecorded = removedRecordedPaths(shellRemovedOperands(command), this.recordedPaths()); }
          catch { removedRecorded = []; }
        }
        if (deleteTargets.length > 0 || removedRecorded.length > 0) {
          const candidates = [...new Set([...deletionCandidates(deleteTargets, exitCode), ...removedRecorded])];
          try { shellDeleted = await this.reconcileDeletions(candidates); }
          catch { /* reconciliation is best-effort — a failure simply keeps today's stale entry */ }
        }
        /**
         * SECURITY REMEDIATION (admin 2026-08-12). THIS is where the dukaan build's 8 vulnerabilities
         * came from — the agent's own `npm install react-router-dom @neondatabase/serverless bcryptjs
         * jsonwebtoken express cors multer uuid`, whose output said "8 vulnerabilities (4 moderate,
         * 4 high)" and was read by nobody.
         *
         * When high/critical ones are present and the admin has switched this on, apply npm's OWN
         * SemVer-compatible fixes. Never `--force`: that applies breaking major upgrades and is a way
         * to break a working app while claiming to secure it (see npmAuditFix.ts).
         *
         * The fix is recorded as its own command, so the report's vulnerability count comes from the
         * tree the app ACTUALLY ships with rather than the one it started from — and the outcome line
         * states plainly what happened, including "could not fix any of them" and "the result could
         * not be re-read". A remediation step that quietly reports success is worse than one that
         * never ran, because the count it leaves behind is the one the admin will trust.
         *
         * Best-effort throughout: securing dependencies must never be able to fail a working build.
         */
        if (exitCode === 0 && looksLikeDependencyInstall(command)) {
          try {
            const before = parseNpmAuditSummary(`${stdout}\n${stderr}`);
            if (shouldRunAuditFix(before)) {
              const fixStartedAt = Date.now();
              const fix = await this.actuator.runCommand(this.workspaceId, AUDIT_FIX_COMMAND).catch(() => null);
              const after = fix ? parseNpmAuditSummary(`${fix.stdout}\n${fix.stderr}`) : null;
              // Recorded like any other command, so the post-fix count replaces the pre-fix one through
              // the SAME path every install already uses — no second, divergent reporting route.
              try {
                this.onCommand?.({
                  command: AUDIT_FIX_COMMAND, exitCode: fix ? fix.exitCode : null,
                  stdout: fix?.stdout ?? '', stderr: fix?.stderr ?? '', durationMs: Date.now() - fixStartedAt,
                });
              } catch { /* diagnostics capture is best-effort */ }
              // The COUNT reaches the report through the recorded command above (the same path every
              // install already uses). This leaves the WORDS — which matter most in the awkward cases:
              // "could not fix any of them" and "the result could not be re-read" are both outcomes a
              // bare number would quietly round to something more flattering.
              const note = auditFixOutcome(before, after, !!fix);
              if (note) getWorkspaceMemory(this.workspaceId).recordAudit(note);
            }
          } catch { /* a security step must never break the command it followed */ }
        }
        // A MANIFEST THAT DECLARES A VERSION THAT DOES NOT EXIST IS REPAIRED, NOT RE-RUN (manifestRangeRepair.ts,
        // autopsy b4173fb7): a bare `npm install` that died on ETARGET cannot succeed by running again.
        if (exitCode !== 0 && manifestRangeRepairEnabled() && isBareManifestInstall(command)) {
          try {
            const healed = await this.repairManifestRanges(command, `${stdout}\n${stderr}`, runPrepared);
            if (healed) {
              ({ exitCode, stdout, stderr } = healed.result);
              stdout = `${stdout ?? ''}\n${healed.note}`;
            }
          } catch { /* self-heal is best-effort — npm's own error is still reported */ }
        }
        // T1-sec-redact: a command can print a secret (`cat .env`, `printenv`, `echo $API_KEY`).
        // Command stdout/stderr is NEVER an edit_file match source, so — unlike read_file content —
        // it is safe to mask here, closing the leak into BOTH the model transcript and the terminal.
        // A shell file listing leaves out node_modules / dist, as glob does (autopsy 8257ca59).
        const listing = pruneGeneratedListing(command, stdout);
        let out =
          `exit=${exitCode}\n${redactSecrets(listing.stdout)}` + (stderr ? `\n[stderr]\n${redactSecrets(stderr)}` : '');
        // THE PIPE ATE THE EXIT CODE (autopsy 56ee622f, 2026-08-04). `tsc --noEmit 2>&1 | head -30`
        // exits 0 because `head` succeeds — a pipeline reports its LAST command's status. The agent
        // verified its work with exactly that, was told "exit 0", moved on, and shipped an app with ~10
        // real TypeScript errors whose preview then refused to start. It asked the only question it could
        // and got a truthful-looking lie. We do not rewrite the shell (`set -o pipefail` is a bashism this
        // repo has already been burned by); we read the output the command already produced and tell the
        // agent the truth. Silent unless a gate tool was piped, exit was 0, AND the output carries a real
        // compiler/test error. Kill switch AGENTV3_PIPED_GATE_CHECK=off.
        // OUR SCRIPT IS NOT THE APP (autopsy f15a9bcc) — see bridgeShellNote. Only a command that names the
        // root index.html pays the one extra read, and an unreadable file adds nothing.
        if (/(^|[\s'"/])index\.html?\b/.test(command)) {
          try {
            const html = await this.actuator.readFile(this.workspaceId, 'index.html');
            const note = bridgeShellNote(typeof html === 'string' ? html : '');
            if (note) out = `${out}\n\n${note}`;
          } catch { /* a note is best-effort — the command's own output stands */ }
        }
        // A guessed range that does not exist gets the real version in the same result (npmVersionHint.ts).
        // A version this project's React cannot run is named before it is installed, and after a forced
        // install that left one (peerCompatHint.ts, autopsy 981ce4cc).
        if (process.env.AGENTV3_NPM_VERSION_HINT !== 'off') {
          try {
            const hint = await this.npmInstallHint(command, exitCode, `${stdout}\n${stderr}`);
            if (hint) out = `${out}\n\n${hint}`;
          } catch { /* a hint is best-effort — npm's own answer is still reported */ }
        }
        if ((process.env.AGENTV3_PIPED_GATE_CHECK ?? '').trim().toLowerCase() !== 'off') {
          const lie = pipedGateExitCodeWarning(command, exitCode, `${stdout}\n${stderr}`);
          if (lie) out = `${out}\n\n${lie}`;
        }
        // Browser code run under node (Q-146 — browserCodeInNode.ts): said once, with where the code belongs.
        try {
          const browserOnly = browserCodeInNodeHint(command, `${stdout}\n${stderr}`);
          if (browserOnly) out = `${out}\n\n${browserOnly}`;
        } catch { /* a hint is best-effort */ }
        // PRISMA SCHEMA REPAIR HINT (widen the relation self-heal beyond the `prisma format` class):
        // when a prisma command STILL fails with a schema-validation error that `prisma format` cannot
        // mechanically fix (ambiguous relation, missing @id/@unique, missing fields/references, SQLite
        // enum, unset DATABASE_URL), append a deterministic, targeted fix instruction to the tool result
        // so the builder converges in ONE directed turn instead of re-discovering the fix by trial and
        // error (the LearnLoop/ShopKhata Prisma struggle). Guidance ONLY — it never edits the schema, so
        // it can never break a build. Kill switch: AGENTV3_PRISMA_HINT=off.
        if (exitCode !== 0 && process.env.AGENTV3_PRISMA_HINT !== 'off') {
          try {
            const hint = prismaRepairHint(`${stdout}\n${stderr}`);
            if (hint) out = `${out}\n\n[schema-repair hint] ${hint}`;
          } catch { /* hint is best-effort — the raw error is still reported */ }
        }
        // NEXT.JS BUILD-ERROR HINT (CargoPilot autopsy 2026-07-19): a `next build` that fails with a
        // framework-specific error (App-Router `export const config` deprecation, getServerSideProps in
        // app/, a missing "use client" directive) gets a targeted fix instruction appended so the builder
        // converges in one directed turn. Guidance only — never edits code. Also runs when the piped exit
        // is 0 but the output shows "Build error occurred" (next build hides its failure behind `| tail`).
        if (process.env.AGENTV3_NEXT_HINT !== 'off' && (exitCode !== 0 || /Build error occurred|Failed to compile/i.test(`${stdout}\n${stderr}`))) {
          try {
            const nHint = nextBuildRepairHint(`${stdout}\n${stderr}`);
            if (nHint) out = `${out}\n\n[next-build hint] ${nHint}`;
          } catch { /* hint is best-effort — the raw error is still reported */ }
        }
        // NPM MASKED-FAILURE HONESTY (CargoPilot autopsy 2026-07-19): `npm install … 2>&1 | tail -30`
        // reports the PIPE's exit 0 while npm actually FAILED (e.g. ERESOLVE) — so a broken install
        // looks successful and the build proceeds on a corrupt dependency tree until it dies later
        // (missing `next` binary). When the output betrays an npm failure behind an exit-0 pipe, say so
        // plainly so the builder re-runs it honestly instead of trusting the fake success.
        if (exitCode === 0 && process.env.AGENTV3_NPM_HONESTY !== 'off') {
          try {
            if (npmInstallMaskedFailure(command, `${stdout}\n${stderr}`)) {
              out = `${out}\n\n[install honesty] ⚠️ This install is piped to \`tail\`/\`head\`, so the shell reported exit 0 but npm actually FAILED (see the npm error above). The dependency tree is NOT installed. Re-run the install WITHOUT the \`| tail\`/\`| head\` so the real exit code is visible, and resolve the peer conflict (add \`--legacy-peer-deps\`, or pin the offending package to a compatible major) before continuing.`;
            }
          } catch { /* honesty hint is best-effort — never blocks the build */ }
        }
        // WHAT THE COMPILER ERROR MEANS (autopsy baa0b3c7). The model runs `tsc --noEmit` through bash far
        // more often than through the `typecheck` tool — the VPN build's own root cause line is literally
        // `$ ./node_modules/.bin/tsc --noEmit 2>&1 → exit 2` — and that path handed the output back raw.
        // A missing-declaration error names the file where the symbol is USED, so its remedy is nowhere in
        // the message: that build read `Property 'setState' does not exist on type 'ErrorBoundary'` six
        // times and rewrote a CORRECT file four times because React's types were simply not installed.
        // Keyed on output that really parses as tsc errors, so an ordinary command is never annotated.
        try {
          const bashTscErrors = parseTscErrors(`${stdout}\n${stderr}`);
          if (bashTscErrors.length > 0) out = `${out}${tscCauseNote(tscErrorCauses(bashTscErrors))}`;
        } catch { /* the analysis is advisory — the raw output is still reported */ }
        if (risk.level !== 'none') {
          getWorkspaceMemory(this.workspaceId).recordAudit(
            `[${risk.level}] ran: ${command.slice(0, 200)} — ${risk.reasons.join('; ')}`,
          );
          out = `${governanceNote(risk)}\n${out}`;
        }
        // A package whose advisories have no fix on npm is named at the moment it is installed, with what
        // to use instead (autopsy 8e124182: xlsx shipped with a high advisory the user was told to
        // "upgrade", when no upgrade exists). A note, never a refusal — see unfixablePackages.ts.
        try { const u = unfixableInstallNote(command); if (u) out = `${out}\n${u}`; } catch { /* advisory */ }
        // THE SAME COMMAND, AGAIN, WITH NOTHING CHANGED — the bash half of the read-loop breaker
        // (autopsy "Universal Remote": a no-op ran seven times). See repeatedReads.ts.
        try {
          const key = commandKey(command);
          const printed = `${exitCode}\u0000${stdout}\u0000${stderr}`;
          const prior = this._ownCommands.get(key);
          const stalled = prior && prior.output === printed && prior.writeSeq === this._writeSeq ? prior.stalls + 1 : 0;
          this._ownCommands.set(key, { output: printed, writeSeq: this._writeSeq, stalls: stalled });
          if (this._ownCommands.size > 200) this._ownCommands.delete(this._ownCommands.keys().next().value as string);
          const notice = repeatedCommandNotice(stalled);
          if (notice) { out = `${notice}${out}`; this._readLoopStops.n++; }
        } catch { /* the breaker is advisory — the output is still returned */ }
        this.state?.appendTerminal(out);
        // BR1997: a file this command deleted that another module still imports (deletedImportNote.ts).
        // Added AFTER the terminal line, so it reaches the builder only, not the user's terminal.
        if (shellDeleted.length > 0 && deletedImportNoteEnabled()) {
          try { const dangling = await this.deletedImportNoteFor(shellDeleted); if (dangling) out = `${out}\n\n${dangling}`; }
          catch { /* advisory — the command's own output is still returned */ }
        }
        // Remember real failures so the team can recall what went wrong (error memory) — redacted, since
        // recalled lessons are shown back to the model/user later.
        if (exitCode !== 0) {
          getWorkspaceMemory(this.workspaceId).recordError(redactSecrets(`bash failed (exit ${exitCode}): ${command}\n${stderr.slice(0, 300)}`));
        } else {
          // Verification ledger (slice 4): record successful installs/typechecks so delegated
          // specialists don't redundantly re-run them (they receive verificationStatus()).
          const mem = getWorkspaceMemory(this.workspaceId);
          if (/\bnpm\s+(ci|install|i)\b/.test(command) || /\b(pnpm|yarn)\s+(install|add)\b/.test(command)) mem.markDepsInstalled();
          if (shellBuildProvesSuccess(command, exitCode, `${stdout}\n${stderr}`)) mem.markProdBuildClean(Date.now(), revisionBeforeCompile);
        }
        // Read from the OUTPUT, never the exit code: `tsc --noEmit 2>&1 | head -40` exits with head's 0
        // whether or not tsc failed, and that used to be recorded as "TypeScript already checked CLEAN".
        if (looksLikeTypecheckCommand(command) && (exitCode === 0 || tscCommandVerdict(command, `${stdout}\n${stderr}`) === 'failed')) {
          this.noteCompileOutput(`${stdout}\n${stderr}`, command, skippedBeforeCompile, revisionBeforeCompile);
        }
        // A production script that actually ran its compiler and failed cannot leave an older
        // production/typecheck proof current. A generic bundler failure says nothing about types.
        if (buildScriptTypecheckVerdict({ command, stdout, stderr, exitCode }) === 'failed') {
          getWorkspaceMemory(this.workspaceId).markTscFailed(revisionBeforeCompile, true);
        }
        if (typoFix.fixed) out = `(Ran it as ./node_modules/… — the folder is node_modules, with no leading dot.)\n${out}`;
        if (cdFix.fixed) out = `(Ran it under the sandbox project root — there is no /workspace folder here.)\n${out}`;
        // A compile whose exit code already said it failed still tells the done check it has errors
        // (autopsy 33812996) — it can never mark anything clean.
        if (looksLikeTypecheckCommand(command) && exitCode !== 0) this.noteTypeErrorCount(`${stdout}\n${stderr}`, true, revisionBeforeCompile);
        if (isAngularValidationCommand(command)) {
          this.noteNativeTypeErrorCount(parseAngularValidation(exitCode, stdout, stderr), revisionBeforeCompile);
        }
        return out;
      }

      case 'grep': {
        const pattern = reqStr(input, 'pattern');
        const path = optStr(input, 'path') ?? '.';
        /**
         * 🔴 THE ONE SEARCH IN THIS FILE THAT EXCLUDED NOTHING (build b6f88a72, 2026-09-18).
         *
         * Eight other search paths here carry a `SKIP_DIR` / `EXCLUDE` pattern for exactly these
         * directories; the agent-facing `grep` tool ran a bare `grep -rn`. A reviewer's
         * `grep <pattern> .` therefore walked `node_modules/.vite/deps/*.js.map` and returned a
         * result of **2,709,481 characters** — which was then truncated to ~12k tokens, so the
         * machine paid for the walk and the model still did not get its answer.
         *
         * The set is copied from this file's own `SKIP_DIR`, so there is one vocabulary of
         * "not the user's code", not two. An explicit path is still searched as given — only the
         * unqualified walk is bounded, which is the case that produced this.
         */
        // The shared listing prune (lib/generatedDirs.ts) plus `vendor`, which only a search skips: a
        // build's own Python virtualenv made an unqualified grep walk ~1,900 library files (autopsy e1c21ad8).
        const EXCLUDED_DIRS = [...LIST_PRUNE_DIRS, 'vendor'];
        // 🔴 WHAT THE MODEL MEANT, AND AN HONEST MISS (build 15151196): a bare `grep -rn` is a BASIC
        // regex, so `\.badge|\.alert` could never match and a reviewer filed two false criticals on a
        // working app. See grepTool.ts — extended, then basic, then literal, and "(no matches)" only
        // when grep itself said so. Every dialect it tries carries the same excludes.
        const { stdout } = await this.actuator.runCommand(this.workspaceId, grepCommand(pattern, path, EXCLUDED_DIRS));
        // T1-sec-redact: grep can surface a secret sitting in a matched line (e.g. `grep KEY .env`).
        const reading = readGrepOutput(stdout, pattern);
        if (reading.failed) throw new Error(redactSecrets(reading.text));
        // Our preview bridge lives in the sandbox's index.html; its lines are not the app's (failedbr #672, Q-3219).
        const shown = await withoutBridgeGrepMatches(reading.text, async (p) => bridgeLineRanges(await this.actuator.readFile(this.workspaceId, p)));
        return redactSecrets(shown);
      }

      case 'glob': {
        const pattern = reqStr(input, 'pattern');
        const files = await this.actuator.listFiles(this.workspaceId);
        const re = globToRegExp(pattern);
        const matched = files.filter((f) => re.test(f));
        return matched.length ? matched.join('\n') : '(no files match)';
      }

      case 'recall': {
        const query = reqStr(input, 'query');
        const hits = getWorkspaceMemory(this.workspaceId).recall(query, 12);
        if (hits.length === 0) return `No project memory matches "${query}" yet.`;
        return hits
          .map((h) => {
            if (h.type === 'symbol') return `symbol ${h.ref} (${h.detail}) in ${h.file}`;
            if (h.type === 'file') return `file ${h.ref}`;
            return `${h.detail}: ${h.ref}`;
          })
          .join('\n');
      }

      case 'evaluate': {
        // THE GRAPH MUST MATCH THE DISK BEFORE ANY VERDICT, ON EVERY ROAD IN (autopsy 4d538ca3). This
        // seed — which also forgets files that are gone — used to run only inside
        // `assessBuildReadiness`, so an `evaluate` the MODEL called judged whatever the graph last
        // held: a file deleted a minute earlier kept its 34 findings, and the model was told the score
        // was still 0/100 ("the evaluate tool seems to be using a cached result"). Seeding here makes
        // both roads judge the app that exists.
        await this.seedGraphFromWorkspace();
        const mem = getWorkspaceMemory(this.workspaceId);
        const archReport = analyzeArchitecture(mem.graph());
        // Read the source tree ONCE and share it across every file-scanning dimension
        // (was ~7 directory listings + each file read ~5×). `snap.files` is the full
        // name-only list for hygiene/secret-leak; `snap.sources` carries content.
        let pkgForRun: string | null = null;
        try {
          pkgForRun = await this.actuator.readFile(this.workspaceId, 'package.json');
        } catch {
          pkgForRun = null; // no manifest — runnability is simply "not assessable"
        }
        // A WHOLE FOLDER THE APP DOES NOT BUILD (failedbr #728, Q-3201, outsideTheApp.ts) — decided from the project's
        // own tsconfig / scripts / bundler config / index.html, before the snapshot's file cap is spent.
        let outsideFolders = new Set<string>();
        const fullSnap = await this.readEvalSnapshot(async (files) => {
          const roots = files.filter((p) => /^(?:tsconfig(?:\.[\w-]+)?\.json|index\.html|(?:vite|webpack|rollup|astro|next|nuxt|svelte|rsbuild|rspack)\.config\.[cm]?[jt]s)$/.test(p.replace(/^\.\//, '')));
          const projectSources = (await Promise.all(roots.slice(0, 12).map(async (p) => {
            try { return { path: p.replace(/^\.\//, ''), content: await withTimeout(this.actuator.readFile(this.workspaceId, p), 5_000, 'readFile') }; } catch { return null; }
          }))).filter((x): x is { path: string; content: string } => x !== null);
          outsideFolders = foldersOutsideTheApp(files, pkgForRun, projectSources);
          return inFolderOutsideTheApp(outsideFolders);
        });
        // A DOCUMENT THE USER BROUGHT IN IS NOT THE APP (autopsy 4d538ca3, see outsideTheApp.ts): a
        // reference page the bundle never ships scored this app 0/100, and the model deleted the
        // user's file to clear it. Such files are set aside from every scan and named in the result.
        const inOutsideFolder = inFolderOutsideTheApp(outsideFolders);
        const outsideApp = new Set([...filesOutsideTheApp(fullSnap.files, pkgForRun, fullSnap.sources), ...fullSnap.files.filter(inOutsideFolder)]);
        try { mem.setOutsideTheApp(outsideApp); } catch { /* the shared record is best-effort */ }
        const isOutsideApp = outsideAppMatcher(outsideApp);
        const snap = outsideApp.size === 0
          ? fullSnap
          : { files: fullSnap.files, sources: fullSnap.sources.filter((s) => !isOutsideApp(s.path)) };
        const allFindings = mem.securityFindings();
        const findings = outsideApp.size === 0 ? allFindings : allFindings.filter((f) => !isOutsideApp(f.file));
        const outsideAppLine = outsideTheAppNote([...outsideApp].sort(), allFindings.length - findings.length);
        // Sampled ONCE, here, at the end of the build — see `setAuthoredFiles` for why it is a thunk.
        // `undefined` when nothing armed it, which keeps the pre-authorship behaviour exactly.
        const authoredSet = this.authoredFiles ? authoredPathSet(this.authoredFiles()) : undefined;
        // Best-effort authenticity/completeness pass — never throws.
        const issues = this.collectAuthenticityIssues(snap.sources);
        // Best-effort dependency-consistency pass — graph-based; never throws.
        const depIssues = await this.collectDependencyIssues();
        // Best-effort environment-variable completeness pass — never throws.
        const envIssues = await this.collectEnvVarIssues(snap.sources);
        // Best-effort accessibility pass — never throws.
        const a11yIssues = this.collectAccessibilityIssues(snap.sources);
        // Best-effort observability pass (Cap-4 advisory) — backend health/error-handler/logging gaps. Never throws.
        const obsIssues = this.collectObservabilityIssues(snap.sources);
        // Best-effort graceful-shutdown pass — long-lived server with no SIGTERM drain. Never throws.
        const shutdownIssues = this.collectGracefulShutdownIssues(snap.sources);
        // Best-effort security-headers pass — Express/Koa server with no helmet/manual headers. Never throws.
        const secHeaderIssues = this.collectSecurityHeaderIssues(snap.sources);
        // Best-effort SRI pass: a third-party <script src="https://cdn…"> without an integrity hash —
        // a compromised CDN could inject code into the shipped app. Advisory (lowers score, never blocks).
        const sriIssues = this.collectSriIssues(snap.sources);
        // Best-effort CSP-meta pass: a static SPA (no server) loading third-party scripts with no
        // Content-Security-Policy meta — defense-in-depth against injected script. Advisory (lowers
        // score, never blocks). Complements SRI (integrity of known scripts) + SecurityHeaders (server headers).
        const cspIssues = this.collectCspIssues(snap.sources);
        // Best-effort comment-language pass: Hindi/Devanagari in code COMMENTS (standard violation).
        // Hindi UI text is never flagged. Advisory (lowers score, never blocks).
        const commentLangIssues = this.collectCommentLanguageIssues(snap.sources);
        // Best-effort upload-validation pass: a multer upload with no fileFilter/MIME check accepts any
        // file type (stored-XSS / malware). Advisory (lowers score, never blocks).
        const uploadIssues = this.collectUploadValidationIssues(snap.sources);
        // Best-effort trust/safety/compliance pass (Layer 77 "Bharosa") — never throws.
        const complianceIssues = this.collectComplianceIssues(snap.sources);
        // Calibrated build confidence (Layer 74 "Sahyog") — an honest synthesis of
        // all eight dimensions with an explanation, surfaced right after the verdict.
        const tally = (xs: ReadonlyArray<{ severity: 'high' | 'medium' | 'low' }>): SeverityTally => ({
          high: xs.filter((x) => x.severity === 'high').length,
          medium: xs.filter((x) => x.severity === 'medium').length,
          low: xs.filter((x) => x.severity === 'low').length,
        });
        const complianceTally: SeverityTally = {
          high: complianceIssues.filter((x) => x.severity === ('high' as ComplianceSeverity)).length,
          medium: complianceIssues.filter((x) => x.severity === ('medium' as ComplianceSeverity)).length,
          low: complianceIssues.filter((x) => x.severity === ('low' as ComplianceSeverity)).length,
        };
        // Best-effort test-coverage pass (Phase 6 — Testing & Autonomous Loops):
        // a PURE read of the project graph, so it never throws and never breaks
        // evaluate. Surfaces which modules/components have no test so the agent
        // closes the plan → build → TEST → validate loop instead of assuming.
        const testCoverage = analyzeTestCoverage(mem.graph());
        // Best-effort requirement-coverage pass (Phase 10 — Product Understanding):
        // PURE comparison of the user's original request against what was built, so
        // it never throws and never breaks evaluate. Flags a clearly-named feature
        // (login, dashboard, cart, …) that was asked for but has no matching surface.
        // ROOT-CAUSE FIX (real report 1682cd03): audit coverage against the CURRENT turn's request,
        // not the cumulative join of every request the workspace ever saw — otherwise a tiny edit
        // re-audits the whole original spec and falsely re-flags long-settled features (see
        // currentRequestForCoverage). A first build has one request episode → unchanged.
        const requestEpisodes = mem
          .snapshot()
          .episodes.filter((e) => e.kind === 'request')
          .map((e) => e.text);
        const requestText = this.coverageRequest ?? currentRequestForCoverage(requestEpisodes);
        // The file BODIES are passed alongside the graph so a feature built INLINE (a search box
        // inside a list page owns no file of its own) is seen as built instead of reported missing —
        // and so a feature found in neither names nor bodies is a CONFIRMED absence rather than a
        // guess. Everything readiness needs is already in `snap.sources`; this analyzer simply was
        // never given it.
        const reqCoverage = analyzeRequirementCoverage(requestText, mem.graph(), snap.sources, this.declinedFeatures);
        // The parts the user named in their own words, outside the curated table (namedParts.ts). Builder-only,
        // and at most MAX_NUDGES times a build: a word search cannot tell "kuan" is `well`, the builder can.
        let namedNudge = '';
        try {
          if (this.namedPartsNudges < MAX_NUDGES) namedNudge = namedPartsNudge(auditNamedParts(requestText, snap.files, snap.sources));
          if (namedNudge) this.namedPartsNudges++;
          const declined = declinedFeatureNudge(requestText, snap.sources);
          if (declined) namedNudge = namedNudge ? `${namedNudge}\n\n${declined}` : declined;
        } catch { namedNudge = ''; }
        // Best-effort runnability pass (Phase 6 — Execution Quality): can the app
        // actually start/build? Reads package.json; never throws, never breaks
        // evaluate. "Preview is EARNED" — a build that compiles can still not run.
        // (package.json was read once, above, for the outside-the-app decision — `pkgForRun`.)
        const runnability = analyzeRunnability(mem.graph(), pkgForRun, this._starterExpected);
        // Best-effort SEO/metadata pass (Section I #19): reads the HTML entry and
        // checks the discoverability essentials. Never throws, never breaks evaluate.
        let indexHtml: string | null = null;
        try {
          const htmlPath = mem.graph().files.find((f) => /(^|\/)index\.html$/.test(f)) || 'index.html';
          indexHtml = await this.actuator.readFile(this.workspaceId, htmlPath);
        } catch {
          indexHtml = null; // no HTML entry (e.g. a pure API) — SEO is "not assessable"
        }
        const seo = analyzeSeo(indexHtml);
        // Read .gitignore once — reused by both project-hygiene (does it cover
        // node_modules?) and the secret-leak pass (does it cover .env?).
        let gitignoreContent: string | null = null;
        try {
          gitignoreContent = await this.actuator.readFile(this.workspaceId, '.gitignore');
        } catch {
          gitignoreContent = null;
        }
        // Best-effort project-hygiene pass (Section I #22): checks the REAL file list
        // (from the shared snapshot) for .gitignore / tsconfig / lockfile, and whether
        // an existing .gitignore actually covers node_modules.
        const hygieneFiles = snap.files;
        const hygiene = analyzeProjectHygiene(hygieneFiles, pkgForRun !== null, gitignoreContent);
        // Best-effort error-boundary pass (Section I #5): a real React app with no
        // error boundary white-screens on any render error. Never throws.
        const errorBoundary = analyzeErrorBoundary(
          mem.graph().components.length,
          this.collectHasErrorBoundary(snap.sources),
          this.collectBrokenErrorBoundaries(snap.sources),
        );
        // Best-effort security-config pass (Section I #4): insecure TLS/CORS config.
        const securityConfig = this.collectSecurityConfigIssues(snap.sources);
        // Best-effort secret-leak pass (Section I #4): a real .env not gitignored.
        let secretLeak = analyzeSecretLeak(hygieneFiles, gitignoreContent);
        // DETERMINISTIC ROOT-CAUSE HEAL (deep-test App #7 + #8): don't just DETECT the leak
        // and block at 0/100 — actually FIX it. When a real .env is exposed, deterministically
        // add it to .gitignore (creating the file when absent), then re-assess so the readiness
        // blocker clears in the same pass. Never throws, never breaks evaluate; a gitignore rule
        // has zero runtime effect, it only stops secrets reaching git.
        if (secretLeak.findings.length) {
          const healed = gitignoreWithEnvCoverage(gitignoreContent, secretLeak.exposed);
          if (healed) {
            try {
              // Named like every other evaluate heal (`landHealWrite`): the model asked evaluate to JUDGE, not to write a
              // .gitignore, and the reviewer's "read-only" evaluate reaches here too — so it is never the build loop (9c612cdb).
              await this.inPlatformPass('evaluate-heal', () => this.actuator.writeFile(this.workspaceId, '.gitignore', healed));
              gitignoreContent = healed;
              secretLeak = analyzeSecretLeak(hygieneFiles, gitignoreContent);
            } catch {
              // Couldn't write .gitignore (read-only FS / sandbox gone) — keep the honest
              // detection so the blocker still surfaces rather than silently vanishing.
            }
          }
        }
        // Best-effort env-template-secret pass (Section I #4 v7): a REAL secret left in a
        // committed .env.example/.sample/.template is a permanent git-history leak.
        const envTemplateSecrets: EnvTemplateSecretIssue[] = [];
        for (const name of ['.env.example', '.env.sample', '.env.template']) {
          let tplContent: string | null = null;
          try {
            tplContent = await this.actuator.readFile(this.workspaceId, name);
          } catch {
            tplContent = null;
          }
          if (tplContent) envTemplateSecrets.push(...scanEnvTemplateSecrets(name, tplContent));
        }
        // Best-effort hardcoded-URL pass (Section I #11): localhost baked into code.
        const hardcodedUrls = this.collectHardcodedUrlIssues(snap.sources);
        // Best-effort port-binding pass (Section I #11 v2): a hardcoded listen port
        // means a managed host can never route traffic to the deployed app.
        const portBindings = this.collectPortBindingIssues(snap.sources);
        // Best-effort Vite client-env pass (Section I #5): a non-VITE_ import.meta.env
        // reference is undefined in the browser. Skipped when vite config customises
        // envPrefix (then other prefixes may be valid and we cannot be sure).
        let viteConfig: string | null = null;
        for (const candidate of ['vite.config.ts', 'vite.config.js', 'vite.config.mjs']) {
          try {
            viteConfig = await this.actuator.readFile(this.workspaceId, candidate);
            if (viteConfig !== null) break;
          } catch {
            viteConfig = null;
          }
        }
        const viteEnv = hasCustomEnvPrefix(viteConfig) ? [] : this.collectViteEnvIssues(snap.sources);
        // Best-effort async-pattern pass (Section I #6): forEach(async …) does not await.
        const asyncPatterns = this.collectAsyncPatternIssues(snap.sources);
        // Fold the critical new dimensions into the readiness gate: a secret leak,
        // an app that can't run, or a high-severity security misconfig must BLOCK
        // "READY" — not merely be reported. The rest lower the score as warnings.
        const extra: ExtraFinding[] = [];
        // Fake/incomplete code (not-implemented, placeholder, lorem-ipsum, fake-data) is a hard
        // blocker — the constitution forbids shipping it as "done".
        //
        // 🔴 …BUT ONLY IN A FILE THIS BUILD WROTE (autopsy e4ebcb5f, 2026-09-17 — full story in
        // `buildAuthorship.ts`). The scan reads the WHOLE workspace, so on an edit of an existing
        // 516-file project it was condemning a build for placeholders in the user's own repository.
        // One real turn wrote ZERO files, rendered in a real browser, passed its production build —
        // and was declared "NOT ready to use" and made FREE over three placeholders it had never
        // seen. A fresh build is unaffected: it wrote every file, so every finding is still ours.
        const authorship = splitByAuthorship(issues, authoredSet);
        // 🔴 …AND ONLY IN A FILE THE APP LOADS (autopsy e706e068 — full story in `appReachability.ts`).
        // The strays a batch repair wrote at the project root were never imported by the app, never
        // bundled, never rendered — and the placeholder data inside one of them was raised as a
        // build-breaking blocker on a working app. The verdict is withheld (everything counts as
        // loaded, today's behaviour) whenever the walk could be incomplete; see the module header.
        let reach: ReachabilityVerdict | null = null;
        try {
          const listedCode = snap.files.filter((p) => /\.(tsx?|jsx?|mjs|cjs|mts|cts)$/i.test(p) && !/(^|[\\/])(node_modules|dist|build|coverage|vendor|\.next|\.git)([\\/]|$)/i.test(p));
          reach = computeReachability(snap.sources, { framework: this.framework, listedSourcePaths: listedCode });
        } catch { reach = null; /* never let the walk fail the scan — not applicable is today's behaviour */ }
        this._lastReachability = reach;
        const loadSplit = splitByReachability(authorship.ours, reach);
        const authHigh = loadSplit.loaded.filter((i) => i.severity === 'high');
        if (authHigh.length) {
          // A count alone cannot explain a failed build (retained reports 3abc6a34 / 5f4e2b99 /
          // 18b007c3 / 171804c6). Keep the detector's exact kind and location, never source snippets:
          // a line that contains a stub can also contain credentials or private application data.
          const sample = authHigh.slice(0, 3).map((i) => `${i.kind} @ ${i.file}:${i.line}`).join(', ');
          extra.push({ severity: 'high', label: `${authHigh.length} fake/incomplete code issue(s) (placeholder / not-implemented / fake data): ${sample}${authHigh.length > 3 ? `; ${authHigh.length - 3} more` : ''}` });
        }
        const unloadedHigh = loadSplit.unloaded.filter((i) => i.severity === 'high');
        if (unloadedHigh.length) {
          extra.push({
            severity: 'observation',
            label: unreachableCodeObservation(
              `${unloadedHigh.length} fake/incomplete code issue(s) in `
              + `${new Set(unloadedHigh.map((i) => i.file)).size} file(s) the app never loads: `
              + `${[...new Set(unloadedHigh.map((i) => i.file))].slice(0, 3).join(', ')}`,
            ),
          });
        }
        // Recorded, never counted against us — we hide nothing (the `importTurnObservation` discipline).
        const authPreExistingHigh = authorship.preExisting.filter((i) => i.severity === 'high').length;
        if (authPreExistingHigh) {
          extra.push({
            severity: 'observation',
            label: preExistingCodeObservation(
              `${authPreExistingHigh} fake/incomplete code issue(s) (placeholder / not-implemented / fake data) in `
              + `${new Set(authorship.preExisting.filter((i) => i.severity === 'high').map((i) => i.file)).size} file(s) this build did not touch`,
            ),
          });
        }
        // Serious privacy/compliance violations (PII in logs, plaintext sensitive
        // storage, personal data over http) block "launch-safe" (Layer 77).
        const complianceHigh = complianceIssues.filter((i) => i.severity === ('high' as ComplianceSeverity)).length;
        if (complianceHigh) extra.push({ severity: 'high', label: `${complianceHigh} serious privacy/compliance issue(s)` });
        if (secretLeak.findings.length) extra.push({ severity: 'high', label: 'Secret leak: a real .env is not gitignored' });
        if (envTemplateSecrets.length) extra.push({ severity: 'high', label: `${envTemplateSecrets.length} real secret(s) committed in an .env template` });
        for (const f of runnability.findings) extra.push({ severity: f.level === 'high' ? 'high' : 'medium', label: `Runnability: ${f.message}` });
        for (const i of securityConfig) extra.push({ severity: i.severity === 'high' ? 'high' : 'medium', label: `Security config (${i.rule})` });
        // The label names WHERE (autopsy 241215d1: "1 hardcoded localhost URL(s)" with no file, so the
        // report could not say whether it was app code or a help text).
        if (hardcodedUrls.length) extra.push({ severity: 'medium', label: `${hardcodedUrls.length} hardcoded localhost URL(s) — first at ${hardcodedUrls[0].file}:${hardcodedUrls[0].line}` });
        if (sriIssues.length) extra.push({ severity: 'medium', label: `${sriIssues.length} third-party <script> without an integrity hash (SRI)` });
        if (cspIssues.length) extra.push({ severity: 'medium', label: `${cspIssues.length} static-SPA page(s) with third-party scripts but no Content-Security-Policy` });
        if (commentLangIssues.length) extra.push({ severity: 'medium', label: `${commentLangIssues.length} non-English code comment(s) (professional-English standard)` });
        if (uploadIssues.length) extra.push({ severity: 'medium', label: `${uploadIssues.length} file-upload endpoint(s) with no MIME/type validation (multer, no fileFilter)` });
        if (portBindings.length) extra.push({ severity: 'medium', label: `${portBindings.length} hardcoded server port(s) (use process.env.PORT)` });
        if (viteEnv.length) extra.push({ severity: 'medium', label: `${viteEnv.length} non-VITE_ import.meta.env reference(s) (undefined in the browser)` });
        if (asyncPatterns.length) extra.push({ severity: 'medium', label: `${asyncPatterns.length} forEach(async …) loop(s) that do not await` });
        // A CONFIRMED absence says so plainly. The old single wording — "not found" — read like a
        // lookup that came up empty, which is exactly how a true finding gets skimmed past: in the
        // dukaan report the user had literally written "upar search box ho", no search existed, this
        // line said so, and the build shipped anyway. "not built" is what actually happened.
        for (const f of reqCoverage.findings) {
          extra.push({ severity: 'medium', label: f.confirmed ? `Requested feature NOT BUILT: ${f.feature}` : `Requested feature not found: ${f.feature}` });
        }
        // A boundary that EXISTS but does not work is a different instruction from one that is absent —
        // see looksLikeBrokenErrorBoundary. The old single label said "has no error boundary" for both,
        // which is what invites a duplicate.
        if (errorBoundary.findings.length) {
          extra.push({ severity: 'medium', label: errorBoundary.brokenBoundaries.length > 0
            ? `${errorBoundary.brokenBoundaries[0]} is named like an error boundary but implements none — fix that file, do NOT add another`
            : 'React app has no error boundary' });
        }
        // A Project Mode module that does not assemble the app is judged on its own files (Q-396, Sur Taal):
        // "No tests at all" is true of the unfinished app and was repeated on every module turn. It returns on
        // the shell module's turn, where the whole app is judged.
        if (!this._starterExpected && testCoverage.findings.some((f) => f.level === 'high')) extra.push({ severity: 'medium', label: 'No tests at all' });
        // Best-effort design-consistency pass (P-PIPE.C stage 32 — advisory, NEVER a readiness
        // blocker, exactly like SEO): lint the generated style-bearing code for palette/typography/
        // spacing/token consistency so a build reports its visual polish, not just its correctness.
        // Pure + never throws. Not pushed into `extra`, so it can never fail an otherwise-ready build.
        // 🔒 THE BUILD REPORT'S OWN LINT (autopsy 9c612cdb): this used to be a private `lintDesign` over
        // a hand-joined string — its own file selection, comments counted, our badge counted — and it told
        // the model to "snap to multiples of 4px", arithmetic the platform's snap does at the end. One
        // selection, one comment rule, our markup excluded, and the platform's own fixes left out.
        let designLine: string;
        try {
          designLine = modelDesignLine(lintBuiltApp(Object.fromEntries(snap.sources.map((s) => [s.path, s.content] as const))));
        } catch {
          designLine = 'Design consistency: not checked (the lint could not read the files).';
        }
        // P-PIPE.40 — advisory dependency auto-fix: for each imported-but-undeclared package, suggest an
        // exact `name@^range` when it's a known npm package, else soften to "verify (may be a local
        // alias)". Advisory only — it never mutates package.json or the install path (the builder applies
        // fixes with edit_file under its own judgment). Pure; never a readiness blocker.
        const depAutoFix = dependencyAutoFixSummary(planDependencyAutoFix(depIssues.filter((d) => d.kind === 'missing')));
        // P-PIPE.84 — PWA/installability advisory. Silent (omitted) unless the app shows PWA intent
        // (manifest / service worker / PWA meta / PWA plugin), so it never nags a plain app. Pure;
        // never a readiness blocker.
        const pwaLine = pwaSummary(analyzePwa(snap.sources, snap.files, mem.graph().dependencies));
        // AST-accurate build-breaker checks (hooks / import-export / JSX resolution). Each of these
        // genuinely crashes the app or fails the build, so a real finding is a HARD readiness blocker —
        // this is what makes the builder SELF-CORRECT them (the end-of-build gate feeds the blockers
        // back to the agent to fix). Conservative + never-throw (an empty result on any parse/lib issue),
        // so they degrade to "no finding" rather than ever false-blocking a working build.
        const astFiles: Record<string, string> = {};
        for (const s of snap.sources) astFiles[s.path] = s.content;
        // DETERMINISTIC IMPORT SELF-HEAL (root cause — recurring generator bug, admin reports
        // fae70e42 / Notes / Car / Watch): before the import/export gate can flag a build-breaking
        // "broken import", auto-repair the UNAMBIGUOUS named<->default mismatches — e.g. a generated
        // test file `import { App }` for a default-exported `App`. Intent-preserving + proven safe
        // (only acts when the exact name is exported the opposite way), so it can only turn a broken
        // build into a working one. Corrected files persist via the SAME durable write path as any
        // file write (actuator + onFileWrite), and the reconciled content feeds the analyzers below so
        // the readiness verdict reflects the repair. Kill switch: AGENTV3_IMPORT_RECONCILE=off.
        if (process.env.AGENTV3_IMPORT_RECONCILE !== 'off') {
          try {
            const rec = await reconcileImportExports(astFiles);
            if (rec.fixes.length) {
              let landed = 0;
              for (const fx of rec.fixes) {
                const content = rec.files[fx.file];
                if (typeof content !== 'string') continue;
                // What THIS pass read, captured before the snapshot is updated — comparing it with what
                // the previous heal left is what tells a lost write apart from a re-firing detector.
                const before = astFiles[fx.file];
                // ⚠️ STOP AN OSCILLATION, don't just record it (admin report 2026-08-25: src/main.tsx
                // healed ×4 with our own write intact each time). Three import fixers run over the same
                // file; if two disagree about a symbol it goes X → Y → X for as many passes as the
                // build allows, costing a write and a step every round and converging on nothing.
                if (healWouldOscillate(this.workspaceId, fx.file, content)) continue;
                if (await this.landHealWrite(fx.file, content, before, 'import-export-reconcile')) { astFiles[fx.file] = content; landed += 1; }
              }
              if (landed > 0) this.narrate('fix.importKind', { count: landed });
            }
          } catch { /* reconcile is best-effort — a failure just leaves the honest blocker below */ }
          // MISSING-IMPORT SELF-HEAL (root cause — admin jungle-game report 104f5b09): a generated file
          // used a shared const (CANVAS_HEIGHT) but forgot to import it → runtime ReferenceError crashed
          // the preview. Deterministically ADD the forgotten import when the bare value-identifier is
          // exported by exactly one project module and is not declared/imported in the file. Same durable
          // write path; feeds the analyzers below.
          try {
            const addRes = await addMissingProjectImports(astFiles);
            if (addRes.added.length) {
              const changedFiles = new Set(addRes.added.map((a) => a.file));
              let landed = 0;
              for (const file of changedFiles) {
                const content = addRes.files[file];
                if (typeof content !== 'string') continue;
                const before = astFiles[file];
                // Same oscillation guard as the reconcile above — every heal site, or the loop survives
                // through whichever one was left out.
                if (healWouldOscillate(this.workspaceId, file, content)) continue;
                // This heal was MISSING from the ledger, and it is the one the 2026-08-09 report showed
                // repeating first ("Added 2 missing import(s)" at t=126s/216s/313s) — so the very
                // evidence the ledger exists to capture was being dropped for it.
                if (await this.landHealWrite(file, content, before, 'add-missing-import')) { astFiles[file] = content; landed += 1; }
              }
              // Counted per IMPORT, as before — but only for files whose write actually landed.
              if (landed > 0) this.narrate('fix.missingImports', { count: addRes.added.filter((a) => astFiles[a.file] === addRes.files[a.file]).length });
            }
          } catch { /* best-effort — a failure just leaves the honest finding below */ }
          // WRONG-SOURCE SELF-HEAL (Kanban build 2026-07-13): a NAMED import points at a module that does
          // NOT export it, while exactly one OTHER project module DOES — the import is simply the wrong
          // source. Deterministically re-point it (unique-owner only; never a guess). Same durable write path.
          try {
            const wrongRes = await fixWrongSourceImports(astFiles);
            if (wrongRes.fixes.length) {
              const changedFiles = new Set(wrongRes.fixes.map((f) => f.file));
              let landed = 0;
              for (const file of changedFiles) {
                const content = wrongRes.files[file];
                if (typeof content !== 'string') continue;
                const before = astFiles[file];
                // Same oscillation guard as the reconcile above — every heal site, or the loop survives
                // through whichever one was left out.
                if (healWouldOscillate(this.workspaceId, file, content)) continue;
                if (await this.landHealWrite(file, content, before, 'wrong-source-import')) { astFiles[file] = content; landed += 1; }
              }
              if (landed > 0) this.narrate('fix.repointedImports', { count: wrongRes.fixes.filter((f) => astFiles[f.file] === wrongRes.files[f.file]).length });
            }
          } catch { /* best-effort — a failure just leaves the honest finding below */ }
          // TYPE-ONLY VALUE SELF-HEAL (autopsy f496c75b): an enum/const imported with `import type` and then
          // read as a value is TS1361 on every line. Exact: the target really exports a value under that
          // name and this file really reads it. Same durable write path and oscillation guard.
          try {
            const tov = await fixTypeOnlyValueImports(astFiles);
            if (tov.fixes.length) {
              let landed = 0;
              for (const file of new Set(tov.fixes.map((f) => f.file))) {
                const content = tov.files[file];
                if (typeof content !== 'string') continue;
                const before = astFiles[file];
                if (healWouldOscillate(this.workspaceId, file, content)) continue;
                if (await this.landHealWrite(file, content, before, 'type-only-value-import')) { astFiles[file] = content; landed += 1; }
              }
              if (landed > 0) this.narrate('fix.typeOnlyValueImports', { count: tov.fixes.filter((f) => astFiles[f.file] === tov.files[f.file]).length });
            }
          } catch { /* best-effort — a failure just leaves the honest finding below */ }
          // DUPLICATE-IMPORT SELF-HEAL (build-report autopsy 2026-08-02, RECURRING): the double
          // `import ErrorBoundary from './ErrorBoundary'` + `import { ErrorBoundary } from './ErrorBoundary'`
          // that BABEL rejects as "Duplicate declaration" — but esbuild AND tsc silently ACCEPT (a real
          // compiler divergence), so the write-time guards and the type-checker miss it, and it white-screens
          // the preview + refuses the dev-server port. Runs HERE, before the readiness gate, so the duplicate
          // is removed on EVERY build — success, failure, OR wall-clock-capped alike (the route's post-build
          // sweep ran too late and only on result.ok, so a 30-min capped build kept the duplicate). Pure +
          // safe (dedupeSameModuleImports keeps the first binding, drops a later same-module redundant one);
          // same durable write path; the cleaned file feeds the readiness gate below so its verdict is honest.
          try {
            for (const [file, content] of Object.entries(astFiles)) {
              if (typeof content !== 'string') continue;
              const deduped = dedupeSameModuleImports(file, content);
              // Same oscillation guard as the reconcile above — whichever pair disagrees, the loop ends.
              if (deduped !== content && !healWouldOscillate(this.workspaceId, file, deduped)) {
                // Evidence for the "a heal did not survive" root cause — see HealLedger's header.
                // This one already holds both halves: `content` is what it read, `deduped` what it wrote.
                if (await this.landHealWrite(file, deduped, content, 'dedupe-same-module-import')) {
                  astFiles[file] = deduped;
                  this.narrate('fix.duplicateImport', { file });
                }
              }
            }
          } catch { /* best-effort — a failure just leaves the honest blocker below */ }
          // DEPENDENCY RECONCILE (P-PIPE): a package imported but not in package.json fails install/runtime
          // with "Cannot find module". For the curated well-known allowlist (real npm packages, version-
          // pinned; alias-colliding names excluded) add it to package.json deterministically so the app
          // installs. The existing `package.json -nt node_modules` reinstall gate picks it up before preview;
          // if for any reason it doesn't, the readiness gate still flags it honestly (no regression). Kill
          // switch: AGENTV3_DEP_RECONCILE=off.
          if (process.env.AGENTV3_DEP_RECONCILE !== 'off') {
            try {
              let pkgJson: string | undefined;
              try { pkgJson = await this.actuator.readFile(this.workspaceId, 'package.json'); } catch { pkgJson = undefined; }
              if (typeof pkgJson === 'string') {
                let depRes = applyWellKnownMissingDeps({ 'package.json': pkgJson, ...astFiles });
                const metadata = await this.viteDependencyMetadata(pkgJson, depRes.added.map((dep) => dep.package), {
                  installedVitePackageJson: astFiles['node_modules/vite/package.json'],
                  packageLockJson: astFiles['package-lock.json'],
                });
                if (Object.keys(metadata).length) depRes = applyWellKnownMissingDeps({ 'package.json': pkgJson, ...astFiles }, metadata);
                if (depRes.added.length) {
                  const newPkg = depRes.files['package.json'];
                  // Said only when it LANDED (autopsy SignBridge, 2026-09-26): on a verified-working app
                  // Green Freeze refuses this write, and the user was told twice that two packages had
                  // been added while package.json never changed.
                  if (await this.landHealWrite('package.json', newPkg, pkgJson, 'add-missing-dependency')) {
                    this.narrate('fix.missingDeps', { count: depRes.added.length, packages: depRes.added.map((d) => d.package).join(', ') });
                  }
                }
              }
            } catch { /* best-effort — a failure just leaves the honest 'missing dependency' finding below */ }
          }
        }
        const [hooksRep, importRep, jsxRep, undefHookRep] = await Promise.all([
          analyzeHooksRules(astFiles),
          analyzeImportExports(astFiles),
          analyzeJsxComponents(astFiles),
          analyzeUndefinedHooks(astFiles),
        ]);
        // FRAMEWORK-GATE the React-SPECIFIC analyzers (ShopSphere/Nuxt autopsy 2026-07-19): Rules-of-Hooks,
        // JSX-component and undefined-hook analysis are about REACT — a Vue/Nuxt `useFetch`/`useProducts`
        // composable is NOT a React hook, and a Nuxt AUTO-IMPORTED composable is NOT "never imported". Run
        // against a non-React app these produced FALSE high-severity BLOCKERS that failed a correct build.
        // Import/export consistency stays (it is framework-neutral: a written import must resolve anywhere).
        const reactLint = isReactFamilyFramework(this.framework);
        if (reactLint && hooksRep.violations.length) {
          const sample = hooksRep.violations.slice(0, 3).map((v) => `${v.hook}@${v.file}:${v.line}`).join(', ');
          extra.push({ severity: 'high', label: `${hooksRep.violations.length} React Rules-of-Hooks violation(s) (crash at runtime): ${sample}${hooksRep.violations.length > 3 ? ', …' : ''}` });
        }
        if (importRep.mismatches.length) {
          const sample = importRep.mismatches.slice(0, 3).map((m) => `${m.imported}←${m.from}@${m.file}:${m.line}`).join(', ');
          extra.push({ severity: 'high', label: `${importRep.mismatches.length} broken import(s) — a name is imported that the module does not export (the build fails): ${sample}${importRep.mismatches.length > 3 ? ', …' : ''}` });
        }
        if (reactLint && jsxRep.undefinedComponents.length) {
          const sample = jsxRep.undefinedComponents.slice(0, 3).map((c) => `<${c.component}>@${c.file}:${c.line}`).join(', ');
          extra.push({ severity: 'high', label: `${jsxRep.undefinedComponents.length} undefined JSX component(s) — used but never imported/defined (crash at runtime): ${sample}${jsxRep.undefinedComponents.length > 3 ? ', …' : ''}` });
        }
        if (reactLint && undefHookRep.undefinedHooks.length) {
          const sample = undefHookRep.undefinedHooks.slice(0, 3).map((h) => `${h.hook}()@${h.file}:${h.line}`).join(', ');
          extra.push({ severity: 'high', label: `${undefHookRep.undefinedHooks.length} hook(s) called but never imported/defined (crash at runtime): ${sample}${undefHookRep.undefinedHooks.length > 3 ? ', …' : ''}` });
        }
        // Q-143 (admin-approved (b) 2026-10-05): a package a LOADED file imports that is still undeclared
        // after the allowlist reconciler above, and not in node_modules either, cannot run — so READY would
        // be untrue. Re-collected here (not `depIssues`, read before the reconciler) so a package the heal
        // just added never blocks. See missingPackageBlockers.ts.
        try {
          const stillMissing = (await this.collectDependencyIssues()).filter((d) => d.kind === 'missing').map((d) => d.package);
          // Only where an npm install has actually populated node_modules: an import-map / CDN preview, or
          // a project not installed yet, has no node_modules to ask, and "not found" there proves nothing.
          let installedTree = false;
          if (stillMissing.length) {
            try { installedTree = typeof (await this.actuator.readFile(this.workspaceId, 'node_modules/.package-lock.json')) === 'string'; } catch { installedTree = false; }
          }
          if (stillMissing.length && installedTree) {
            const graph = mem.graph();
            const skip = await this.platformE2eFiles(graph.files);
            const uses = loadedMissingPackageUses(graph.imports, stillMissing, reach, skip);
            const notInstalled: MissingPackageUse[] = [];
            const installedOnly: MissingPackageUse[] = [];
            for (const u of uses) {
              let installed = false;
              try { installed = typeof (await this.actuator.readFile(this.workspaceId, `node_modules/${u.package}/package.json`)) === 'string'; } catch { installed = false; }
              (installed ? installedOnly : notInstalled).push(u);
            }
            if (notInstalled.length) extra.push({ severity: 'high', label: notInstalledBlockerLabel(notInstalled) });
            if (installedOnly.length) extra.push({ severity: 'medium', label: undeclaredInstalledLabel(installedOnly) });
          }
        } catch { /* best-effort — a failed probe never fabricates a blocker */ }
        // Dependency version conflicts (P-AI.14 ConstraintSolver): a react/react-dom major mismatch crashes
        // React at render (HIGH blocker); duplicate/`@types` drift lowers the score as a warning. Pure, sync.
        // Uses the already-read root package.json (pkgForRun) — package.json is not in snap.sources.
        if (pkgForRun) {
          for (const c of analyzeDependencyConstraints({ 'package.json': pkgForRun }).conflicts) {
            extra.push({ severity: c.severity, label: `Dependency conflict (${c.kind}): ${c.detail}` });
          }
        }
        // PREVIEW-COMPILE HONESTY BLOCKER (readiness-honesty autopsy 2026-08-02): the "Build health"
        // verdict was computed WITHOUT the in-browser preview compiler, so a build whose ENTRY file will not
        // compile still scored "READY · 70/100" while the live preview white-screened and the dev server
        // refused its port. The classic case is the recurring duplicate `ErrorBoundary` import that BABEL
        // (the in-browser preview's compiler) rejects as "Duplicate declaration" but esbuild — and thus tsc
        // and vite — silently ACCEPT (a real compiler divergence, verified). So the esbuild/parse gates miss
        // it. Run the SAME babel dry-compile the preview uses (checkPreviewCompiles) and, when a guaranteed-
        // reachable ENTRY file (main/App/index) diverges, feed it in as a HARD blocker — the health card can
        // then never call a white-screening build READY (it now agrees with the route's already-honest
        // "preview does not compile → not charged" verdict). A non-entry divergence (a possibly-never-
        // imported file) stays advisory — no false block, matching PreviewCompileCheck's reachability scoping.
        try {
          const pc = previewCompileApplicability(this.framework).applicable ? checkPreviewCompiles(astFiles) : null;
          if (pc && !pc.ok && previewDivergenceBlocksDelivery(pc.errors)) {
            const entryErr = pc.errors.find((e) => previewDivergenceBlocksDelivery([e]));
            extra.push({ severity: 'high', label: `the live preview will not compile — ${entryErr?.file ?? 'entry file'}: ${(entryErr?.message ?? 'compile error').slice(0, 160)}` });
          }
        } catch { /* the preview-compile gate is best-effort — a compiler failure never fabricates a blocker */ }
        // 🔴 AN ORPHAN IN CODE WE DID NOT WRITE IS NOT THIS BUILD'S DEFECT (autopsy 8b3dca5c).
        //
        // The score is one 100-point budget and an orphan component costs 6 of it, so nine of them is
        // 54 points — enough on its own to fall under the 50/100 bar, become a blocker, turn the
        // release gate RED and make a working app free. That build's nine included files written by an
        // EARLIER build in the same workspace, and files our own abandoned fast lane wrote from a
        // prompt (`npm install`) that named no app at all.
        //
        // This is the open item PR #2997 recorded in its own words — "the readiness SCORE is still
        // whole-workspace" — closed with that PR's own two primitives rather than a third idea:
        // `splitByAuthorship` decides, and `observation` is the severity that records without pricing.
        //
        // 🔒 NOTHING IS HIDDEN. `archReport` is untouched, so the architecture summary, the build
        // report and `computeBuildConfidence` still see all of them; only the SCORE is scoped, and the
        // pre-existing ones are still listed — under the same wording `importTurnObservation` uses.
        // With no authored set the copy is byte-identical to `archReport`, which is today's behaviour.
        let scoredArch = archReport;
        try {
          const split = splitByAuthorship(
            archReport.orphanComponents.map((label) => ({ file: orphanComponentFile(label), label })),
            authoredSet,
          );
          if (split.preExisting.length > 0) {
            scoredArch = { ...archReport, orphanComponents: split.ours.map((o) => o.label) };
            // An untouched file this build ORPHANED by removing its last import elsewhere is this build's doing
            // (autopsy 8257ca59) — said as such, at warning weight, never as "your existing code".
            const orphanedHere = split.preExisting.filter((o) => this._droppedImportStems.has(importStem(o.file)));
            const seedOwnership = splitSeedOrphans(split.preExisting.filter((o) => !orphanedHere.includes(o)), this.platformSeedFiles?.() ?? []);
            // Q-2715: an UNTOUCHED game-kit file (byte-identical to a kit version) is library code, not the user's component.
            const kitPaths: string[] = [];
            for (const o of seedOwnership.preExisting) {
              try { if (isKnownKitVersion(o.file, await this.actuator.readFile(this.workspaceId, o.file))) kitPaths.push(o.file); } catch { /* unreadable: stays the user's */ }
            }
            const kitOwnership = splitSeedOrphans(seedOwnership.preExisting, kitPaths);
            const reallyOld = kitOwnership.preExisting;
            if (seedOwnership.platform.length > 0) extra.push({ severity: 'observation', label: seedOrphanObservation(seedOwnership.platform.map((o) => o.label)) });
            if (kitOwnership.platform.length > 0) extra.push({ severity: 'observation', label: kitOrphanObservation(kitOwnership.platform.map((o) => o.label)) });
            if (orphanedHere.length > 0) extra.push({ severity: 'medium', label: droppedImportOrphanLabel(orphanedHere.map((o) => o.label)) });
            if (reallyOld.length > 0) {
              extra.push({
                severity: 'observation',
                label: preExistingCodeObservation(
                  `${reallyOld.length} component(s) created but never used: `
                  + `${reallyOld.slice(0, 3).map((o) => o.label).join(', ')}`
                  + `${reallyOld.length > 3 ? ', …' : ''}`,
                ),
              });
            }
          }
        } catch { /* attribution is best-effort — a failure keeps the whole-workspace score */ }
        // 🔴 A FORECAST IS NOT A VERDICT WHEN THE VERDICT IS ALREADY IN (autopsy ce115e1f). The agent ran
        // `npm run build` and it succeeded, with no write since — so "the build will fail" is contradicted
        // by the build itself. The forecast is kept as a zero-cost observation, never priced as a blocker.
        try {
          if (getWorkspaceMemory(this.workspaceId).prodBuildCleanSinceLastWrite()
              && (scoredArch.unresolvedImports.length > 0 || scoredArch.nodeBuiltinsInFrontend.length > 0)) {
            extra.push({
              severity: 'observation',
              label: `the production build was run after the last change and succeeded, so ${scoredArch.unresolvedImports.length + scoredArch.nodeBuiltinsInFrontend.length} predicted build-breaking import(s) did not break it: ${[...scoredArch.unresolvedImports, ...scoredArch.nodeBuiltinsInFrontend].slice(0, 3).join(', ')}`,
            });
            scoredArch = { ...scoredArch, unresolvedImports: [], nodeBuiltinsInFrontend: [] };
          }
        } catch { /* memory best-effort — the forecast stands */ }
        const readiness = assessReadiness(scoredArch, findings, extra);
        // Stash for the mandatory end-of-build gate (R2 §1.1) — same scan, no divergence.
        this.lastReadiness = readiness;
        const verdict = readinessVerdict(readiness);
        const confidence = computeBuildConfidence({
          readinessScore: readiness.score,
          ready: readiness.ready,
          architecture: {
            unresolvedImports: archReport.unresolvedImports.length,
            cycles: archReport.cycles.length,
            layering: archReport.layeringViolations.length,
          },
          security: tally(findings),
          authenticity: authenticityConfidenceCount(issues), // one per file for empty-handler, as before BR1959
          dependencies: {
            missing: depIssues.filter((d) => d.kind === 'missing').length,
            unused: depIssues.filter((d) => d.kind === 'unused').length,
          },
          envVarsMissing: envIssues.filter((e) => e.severity === 'high').length,
          accessibility: tally(a11yIssues),
          compliance: complianceTally,
          // A render this build proved in a real browser (autopsy a7aa447c). Absent ⇒ unknown, exactly as
          // before — never "failed": not having looked is not evidence against the app.
          ...(renderSeenThisBuild(this.workspaceId) ? { runtimeProven: 'passed' as const } : {}),
        });
        // GA-16 — N+1 query anti-pattern (a DB query per loop iteration). Advisory-only; async (ts-morph).
        const queryPatternLine = queryPatternSummary(await analyzeQueryPatterns(snap.sources).catch(() => []));
        // GA-16 — memory leak: a useEffect that starts a timer/listener/subscription with no cleanup. Advisory.
        const effectLeakLine = effectCleanupSummary(await analyzeEffectCleanup(snap.sources).catch(() => []));
        // GA-16 — query optimizer: SELECT * / unbounded findMany/find / whole-table deleteMany/updateMany. Advisory.
        const queryOptLine = queryOptimizerSummary(await analyzeQueryOptimizer(snap.sources).catch(() => []));
        // GA-12 — coupling: fan-in hotspots (a module imported by many others) + high fan-out God modules. Advisory.
        const couplingLine = couplingSummary(await analyzeCoupling(snap.sources).catch(() => []));
        // GA-5 — API wiring: frontend calls with no matching backend route (likely broken). Advisory-only.
        const apiWiringLine = (() => { try { return apiWiringSummary(buildApiGraph(snap.sources)); } catch { return ''; } })();
        // GA-13 — threat model: high-precision own-code security defects (client secret, wildcard-CORS+creds,
        // SQL string-interp, XSS via dangerouslySetInnerHTML, eval on non-literal). Advisory.
        const threatLine = threatModelSummary(analyzeThreatModel(snap.sources));
        // D12 — monorepo: detect turbo/nx/pnpm-workspaces and advise the correct scoped install/build/test. Advisory.
        const monorepoLine = (() => {
          try {
            const contents = Object.fromEntries(snap.sources.map((s) => [s.path, s.content]));
            const pm = detectPackageManager(snap.files)?.manager || 'npm';
            return monorepoSummary(detectMonorepo(snap.files, contents), pm);
          } catch { return ''; }
        })();
        // GA-5 — schema/FK graph: a Prisma relation or SQL foreign key to a model/table the schema never
        // defines (breaks the DB migration). .prisma/.sql files are not in the shared source snapshot, so read
        // them separately (bounded, once). Both summaries are advisory-only.
        const { schemaLine, sqlSchemaLine } = await (async () => {
          try {
            const schemaFiles = snap.files.filter((p) => /\.(prisma|sql)$/i.test(p) && !/(^|[\\/])node_modules([\\/]|$)/.test(p)).slice(0, 30);
            if (schemaFiles.length === 0) return { schemaLine: '', sqlSchemaLine: '' };
            const contents: Array<{ path: string; content: string }> = [];
            for (const p of schemaFiles) {
              try { contents.push({ path: p, content: await withTimeout(this.actuator.readFile(this.workspaceId, p), 5_000, 'readFile') }); } catch { /* skip unreadable */ }
            }
            return { schemaLine: schemaGraphSummary(analyzeSchemaGraph(contents)), sqlSchemaLine: sqlSchemaSummary(analyzeSqlSchema(contents)) };
          } catch { return { schemaLine: '', sqlSchemaLine: '' }; }
        })();
        // GA-14 — CI workflow: a generated GitHub Actions workflow that will fail deterministically (npm ci
        // with no lockfile, cache-manager mismatch, missing script). Read the workflows + package.json (not in
        // the source snapshot) + lockfile presence, bounded. Advisory-only; the repair_ci_workflow tool fixes.
        const ciWorkflowLine = await (async () => {
          try {
            const workflows = snap.files.filter((p) => ciPlatform(p) !== null).slice(0, 15);
            if (workflows.length === 0) return '';
            const map: Record<string, string> = {};
            for (const lock of ['package-lock.json', 'npm-shrinkwrap.json', 'yarn.lock', 'pnpm-lock.yaml', 'bun.lockb', 'bun.lock']) {
              if (snap.files.includes(lock)) map[lock] = '';
            }
            for (const p of [...workflows, ...(snap.files.includes('package.json') ? ['package.json'] : [])]) {
              try { map[p] = await withTimeout(this.actuator.readFile(this.workspaceId, p), 5_000, 'readFile'); } catch { /* skip unreadable */ }
            }
            return ciWorkflowSummary(analyzeCiWorkflow(map));
          } catch { return ''; }
        })();
        return `${verdict}\n\n${buildConfidenceSummary(confidence)}\n\n${architectureSummary(archReport)}\n\n${securitySummary(findings)}\n\n${authenticitySummary(issues)}\n\n${dependencySummary(depIssues)}\n\n${envVarSummary(envIssues)}\n\n${accessibilitySummary(a11yIssues)}\n\n${observabilitySummary(obsIssues)}\n\n${gracefulShutdownSummary(shutdownIssues)}\n\n${securityHeadersSummary(secHeaderIssues)}\n\n${sriSummary(sriIssues)}\n\n${cspSummary(cspIssues)}\n\n${commentLanguageSummary(commentLangIssues)}\n\n${uploadValidationSummary(uploadIssues)}\n\n${complianceSummary(complianceIssues)}\n\n${testCoverageSummary(testCoverage)}\n\n${requirementCoverageSummary(reqCoverage)}${namedNudge ? `\n\n${namedNudge}` : ''}\n\n${runnabilitySummary(runnability)}\n\n${seoSummary(seo)}\n\n${projectHygieneSummary(hygiene)}\n\n${errorBoundarySummary(errorBoundary)}\n\n${securityConfigSummary(securityConfig)}\n\n${secretLeakSummary(secretLeak)}\n\n${hardcodedUrlSummary(hardcodedUrls)}\n\n${portBindingSummary(portBindings)}\n\n${viteEnvSummary(viteEnv)}\n\n${envTemplateSecretSummary(envTemplateSecrets)}\n\n${asyncPatternSummary(asyncPatterns)}\n\n${designLine}\n\n${maintainabilitySummary(analyzeMaintainability(snap.sources))}\n\n${heavyImportSummary(analyzeHeavyImports(snap.sources))}${queryPatternLine ? `\n\n${queryPatternLine}` : ''}${effectLeakLine ? `\n\n${effectLeakLine}` : ''}${queryOptLine ? `\n\n${queryOptLine}` : ''}${couplingLine ? `\n\n${couplingLine}` : ''}${apiWiringLine ? `\n\n${apiWiringLine}` : ''}${threatLine ? `\n\n${threatLine}` : ''}${monorepoLine ? `\n\n${monorepoLine}` : ''}${schemaLine ? `\n\n${schemaLine}` : ''}${sqlSchemaLine ? `\n\n${sqlSchemaLine}` : ''}${ciWorkflowLine ? `\n\n${ciWorkflowLine}` : ''}\n\n${lockfileSummary(analyzeLockfiles(snap.files))}${(() => { const pm = packageManagerSummary(detectPackageManager(snap.files)); return pm ? `\n\n${pm}` : ''; })()}${depAutoFix ? `\n\n${depAutoFix}` : ''}${pwaLine ? `\n\n${pwaLine}` : ''}${outsideAppLine ? `\n\n${outsideAppLine}` : ''}`;
      }

      case 'stop_build': {
        const reason = (optStr(input, 'reason') || '').trim();
        if (!this.stopBuild) {
          // HONEST, NOT SILENT. Returning "stopped." with nothing wired would make the model tell the
          // user their build had ended while it carried on — the exact fake-success the second
          // absolute rule forbids.
          refuse('Could not stop this build — stopping is not available here. Tell the user plainly, and keep going or wrap up.');
        }
        // The model classifies intent; it cannot invent WHO requested cancellation. In build
        // 1b38d662 it supplied its own server-restart plan and the record called that "user said".
        // Check against the composition root's trusted message, never tool-supplied provenance.
        const request = this.stopRequestSource().trim();
        if (!request || !reason || reason !== request) {
          refuse('Could not stop this build: reason must exactly quote the latest user message asking to end the whole build. A dev server restart, browser retry or tool repair is not a user cancellation. Keep working; use bash to restart the dev server.');
        }
        this.stopBuild(reason);
        return 'Stopping this build now. The files written so far are saved; the user can resume with one message.';
      }

      case 'update_todo': {
        // The list already on the plan, so an item sent as "id + status" keeps its title (Q-1083).
        const todos = parseTodos(input, this.state?.snapshot().todos ?? []);
        this.state?.setTodos(todos);
        return `Updated ${todos.length} todo(s).`;
      }

      case 'generate_readme': {
        const path = optStr(input, 'path') || 'README.md';
        const projectName = optStr(input, 'project_name');
        let pkg: string | null = null;
        try {
          pkg = await this.actuator.readFile(this.workspaceId, 'package.json');
        } catch {
          pkg = null; // no manifest — generateReadme still produces an honest minimal README
        }
        const graph = getWorkspaceMemory(this.workspaceId).graph();
        const packageManager = await this.detectWorkspacePackageManager();
        const content = generateReadme({ projectName, graph, packageJson: pkg, packageManager });
        let kind: 'create' | 'modify' = 'create';
        try {
          await this.actuator.readFile(this.workspaceId, path);
          kind = 'modify';
        } catch {
          kind = 'create';
        }
        await this.actuator.writeFile(this.workspaceId, path, content);
        this.state?.recordFileChange({ path, kind }, agent);
        getWorkspaceMemory(this.workspaceId).indexFile(path, content);
        this.scheduleCheckpoint(`${kind} ${path}`);
        return `${kind === 'create' ? 'Created' : 'Updated'} ${path} from the project graph (${Buffer.byteLength(content, 'utf8')} bytes).`;
      }

      case 'generate_architecture_docs': {
        // P-PIPE.112 — write a real ARCHITECTURE.md (module dependency map + component/route inventory
        // + honest structural notes) from the project graph. Deterministic; mirrors generate_readme.
        const path = optStr(input, 'path') || 'ARCHITECTURE.md';
        const graph = getWorkspaceMemory(this.workspaceId).graph();
        const content = generateArchitectureDoc(graph, analyzeArchitecture(graph));
        let kind: 'create' | 'modify' = 'create';
        try {
          await this.actuator.readFile(this.workspaceId, path);
          kind = 'modify';
        } catch {
          kind = 'create';
        }
        await this.actuator.writeFile(this.workspaceId, path, content);
        this.state?.recordFileChange({ path, kind }, agent);
        getWorkspaceMemory(this.workspaceId).indexFile(path, content);
        this.scheduleCheckpoint(`${kind} ${path}`);
        return `${kind === 'create' ? 'Created' : 'Updated'} ${path} — the real module dependency map + structural notes (${Buffer.byteLength(content, 'utf8')} bytes).`;
      }

      case 'generate_dev_guide': {
        // Roadmap BUILD-NOW #15 — a human DEVELOPER_GUIDE.md (how to run, where code lives, how to add a
        // page/route/component/endpoint, test, deploy, troubleshoot). Distinct from generate_readme (what the
        // app IS) and generate_architecture_docs (structure). Derived from the app's REAL package.json +
        // env refs. Pure gen in DeveloperGuideGenerator.ts. No env keys.
        const dgPath = optStr(input, 'path') || 'DEVELOPER_GUIDE.md';
        // Best-effort: read the real package.json for name / scripts / framework detection.
        let dgName = optStr(input, 'name') || '';
        let dgScripts: DevGuideScript[] = [];
        let dgFramework = optStr(input, 'framework') || '';
        try {
          const pkgRaw = await this.actuator.readFile(this.workspaceId, 'package.json');
          const pkg = JSON.parse(pkgRaw) as { name?: string; scripts?: Record<string, string>; dependencies?: Record<string, string>; devDependencies?: Record<string, string> };
          if (!dgName && typeof pkg.name === 'string') dgName = pkg.name;
          if (pkg.scripts && typeof pkg.scripts === 'object') {
            dgScripts = Object.entries(pkg.scripts)
              .filter(([n, c]) => typeof n === 'string' && typeof c === 'string')
              .map(([n, c]) => ({ name: n, cmd: c }));
          }
          if (!dgFramework) {
            const deps = { ...(pkg.dependencies || {}), ...(pkg.devDependencies || {}) };
            if (deps.next) dgFramework = 'next';
            else if (deps['@sveltejs/kit'] || deps.svelte) dgFramework = 'svelte';
            else if (deps['solid-js']) dgFramework = 'solid';
            else if (deps.vue) dgFramework = 'vue';
            else if (deps.react) dgFramework = 'react';
            else if (deps.express) dgFramework = 'express';
            else dgFramework = 'node';
          }
        } catch {
          // no package.json (e.g. a Python app) — fall back to inputs / generic guidance
        }
        // Real env keys referenced by the code (same source generate_env_example uses).
        let dgEnvKeys: string[] = [];
        try {
          dgEnvKeys = this.collectEnvRefs((await this.readEvalSnapshot()).sources);
        } catch {
          dgEnvKeys = [];
        }
        const dg = generateDevGuide({
          name: dgName || undefined,
          framework: dgFramework || undefined,
          packageManager: optStr(input, 'package_manager') || undefined,
          scripts: dgScripts,
          envKeys: dgEnvKeys,
        });
        const dgContent = dg.files['DEVELOPER_GUIDE.md'];
        let dgKind: 'create' | 'modify' = 'create';
        try { await this.actuator.readFile(this.workspaceId, dgPath); dgKind = 'modify'; } catch { dgKind = 'create'; }
        await this.actuator.writeFile(this.workspaceId, dgPath, dgContent);
        this.state?.recordFileChange({ path: dgPath, kind: dgKind }, agent);
        getWorkspaceMemory(this.workspaceId).indexFile(dgPath, dgContent);
        this.scheduleCheckpoint(`${dgKind} ${dgPath}`);
        return `${dgKind === 'create' ? 'Created' : 'Updated'} ${dgPath} — a developer onboarding guide (setup, project layout, how to add features, testing, deploy, troubleshooting).\n\n${dg.instructions}`;
      }

      case 'generate_env_example': {
        const path = optStr(input, 'path') || '.env.example';
        const refs = this.collectEnvRefs((await this.readEvalSnapshot()).sources);
        let existing: string | null = null;
        try {
          existing = await this.actuator.readFile(this.workspaceId, path);
        } catch {
          existing = null; // none yet — generate fresh from the referenced variables
        }
        const content = generateEnvExample(refs, existing);
        let kind: 'create' | 'modify' = 'create';
        try {
          await this.actuator.readFile(this.workspaceId, path);
          kind = 'modify';
        } catch {
          kind = 'create';
        }
        await this.actuator.writeFile(this.workspaceId, path, content);
        this.state?.recordFileChange({ path, kind }, agent);
        getWorkspaceMemory(this.workspaceId).indexFile(path, content);
        this.scheduleCheckpoint(`${kind} ${path}`);
        return `${kind === 'create' ? 'Created' : 'Updated'} ${path} with ${refs.length} referenced variable(s).`;
      }

      case 'generate_gitignore': {
        const path = optStr(input, 'path') || '.gitignore';
        const content = generateGitignore({ dependencies: getWorkspaceMemory(this.workspaceId).graph().dependencies });
        let kind: 'create' | 'modify' = 'create';
        try {
          await this.actuator.readFile(this.workspaceId, path);
          kind = 'modify';
        } catch {
          kind = 'create';
        }
        await this.actuator.writeFile(this.workspaceId, path, content);
        this.state?.recordFileChange({ path, kind }, agent);
        getWorkspaceMemory(this.workspaceId).indexFile(path, content);
        this.scheduleCheckpoint(`${kind} ${path}`);
        return `${kind === 'create' ? 'Created' : 'Updated'} ${path} (stack-aware).`;
      }

      case 'generate_app_defaults': {
        // U-2 — apply the quality basics BY DEFAULT (SEO/OG meta, viewport, html lang, web manifest,
        // robots.txt), adding only what's missing. Idempotent planning lives in appDefaults.ts.
        // Find a standard index.html to patch (Vite/CRA/static). If none, only the standalone files apply.
        let htmlPath: string | null = null;
        let indexHtml: string | null = null;
        for (const p of ['index.html', 'public/index.html']) {
          try { indexHtml = await this.actuator.readFile(this.workspaceId, p); htmlPath = p; break; } catch { /* try next */ }
        }
        // The name the model passed wins; without one, the app's own <title> — never a bare "App" when
        // the app already says what it is called (autopsy d829b523).
        // …and before the prompt, the name the app's own screen shows (autopsy 6ae30b33).
        let appSource: string | null = null;
        for (const p of APP_ENTRY_CANDIDATES) {
          try { appSource = await this.actuator.readFile(this.workspaceId, p); break; } catch { /* try next */ }
        }
        const display = resolveAppDisplayName({ chosenName: optStr(input, 'app_name'), indexHtml, appSource });
        const appName = display.name;
        const plan = planAppDefaults(indexHtml, appName, { shortName: display.shortName });
        const written: string[] = [];
        // Patch index.html only if the planner actually changed it.
        if (htmlPath && plan.indexHtml && plan.indexHtml !== indexHtml) {
          await this.actuator.writeFile(this.workspaceId, htmlPath, plan.indexHtml);
          this.state?.recordFileChange({ path: htmlPath, kind: 'modify' }, agent);
          getWorkspaceMemory(this.workspaceId).indexFile(htmlPath, plan.indexHtml);
          written.push(htmlPath);
        }
        // A Vite app ships only public/, so the standalone files go there or the production build drops
        // them — the rule the post-build pass has followed since 2026-08-03 and this tool never did.
        const viteApp = await viteAppOnDisk((path) => this.actuator.readFile(this.workspaceId, path));
        // Write standalone files only when absent (never clobber a real manifest/robots the app already has),
        // except our own old cache-first service worker, which is replaced (see appDefaults.ts).
        for (const [rel, content] of Object.entries(plan.files)) {
          const target = defaultAssetPath(rel, viteApp ? 'vite' : null);
          const existing = await this.actuator.readFile(this.workspaceId, target).catch(() => null);
          const replacement = existing != null && rel === SERVICE_WORKER_FILE ? upgradeGeneratedServiceWorker(existing) : null;
          if (existing != null && replacement == null) continue;
          await this.actuator.writeFile(this.workspaceId, target, replacement ?? content);
          // Record at the write, so a later read-only evaluation cannot date this change after a compile.
          getWorkspaceMemory(this.workspaceId).indexFile(target, replacement ?? content);
          this.state?.recordFileChange({ path: target, kind: existing != null ? 'modify' : 'create' }, agent);
          written.push(target);
        }
        // A worker this tool once left at the root of a Vite app is shadowed by public/, not replaced:
        // our exact v1 there is upgraded as well.
        if (viteApp) {
          const upgraded = upgradeGeneratedServiceWorker(await this.actuator.readFile(this.workspaceId, SERVICE_WORKER_FILE).catch(() => null));
          if (upgraded) {
            await this.actuator.writeFile(this.workspaceId, SERVICE_WORKER_FILE, upgraded);
            getWorkspaceMemory(this.workspaceId).indexFile(SERVICE_WORKER_FILE, upgraded);
            this.state?.recordFileChange({ path: SERVICE_WORKER_FILE, kind: 'modify' }, agent);
            written.push(SERVICE_WORKER_FILE);
          }
        }
        if (!written.length) return 'generate_app_defaults: the app already has SEO meta, lang, manifest and robots — nothing to add.';
        this.scheduleCheckpoint('generate app defaults');
        const noHtml = !htmlPath ? ' (no index.html found — wrote standalone files only; for Next.js set metadata in the App Router instead.)' : '';
        return `Applied app defaults — wrote ${written.join(', ')}.${plan.added.length ? ' Added to head: ' + plan.added.join(', ') + '.' : ''}${noHtml}`;
      }

      case 'generate_openapi': {
        const rawRoutes = (input as Record<string, unknown>)?.routes;
        if (!Array.isArray(rawRoutes) || rawRoutes.length === 0) {
          refuse('generate_openapi: routes array is empty or missing. Pass the API routes you built: [{ method, path, summary? }].');
        }
        const routes: RouteSpec[] = rawRoutes.map((r: unknown) => {
          if (typeof r !== 'object' || r === null) throw new Error('Each route entry must be an object with method + path.');
          const obj = r as Record<string, unknown>;
          return { method: reqStr(obj, 'method'), path: reqStr(obj, 'path'), summary: optStr(obj, 'summary') };
        });
        const path = optStr(input, 'path') || 'openapi.json';
        const doc = generateOpenApi(routes, { title: optStr(input, 'title'), version: optStr(input, 'version') });
        const content = JSON.stringify(doc, null, 2);
        let kind: 'create' | 'modify' = 'create';
        try {
          await this.actuator.readFile(this.workspaceId, path);
          kind = 'modify';
        } catch {
          kind = 'create';
        }
        await this.actuator.writeFile(this.workspaceId, path, content);
        this.state?.recordFileChange({ path, kind }, agent);
        getWorkspaceMemory(this.workspaceId).indexFile(path, content);
        this.scheduleCheckpoint(`${kind} ${path}`);
        return `${kind === 'create' ? 'Created' : 'Updated'} ${path} — OpenAPI 3.0.3 contract for ${routes.length} route(s).`;
      }

      case 'generate_api_docs': {
        const rawRoutes = (input as Record<string, unknown>)?.routes;
        if (!Array.isArray(rawRoutes) || rawRoutes.length === 0) {
          refuse('generate_api_docs: routes array is empty or missing. Pass the API routes you built: [{ method, path, description?, auth? }].');
        }
        const routes: RouteDoc[] = rawRoutes.map((r: unknown) => {
          if (typeof r !== 'object' || r === null) throw new Error('Each route entry must be an object with method + path.');
          const obj = r as Record<string, unknown>;
          return { method: reqStr(obj, 'method'), path: reqStr(obj, 'path'), description: optStr(obj, 'description'), auth: obj.auth === true };
        });
        const path = optStr(input, 'path') || 'API.md';
        const content = generateApiDocs(routes);
        let kind: 'create' | 'modify' = 'create';
        try {
          await this.actuator.readFile(this.workspaceId, path);
          kind = 'modify';
        } catch {
          kind = 'create';
        }
        await this.actuator.writeFile(this.workspaceId, path, content);
        this.state?.recordFileChange({ path, kind }, agent);
        getWorkspaceMemory(this.workspaceId).indexFile(path, content);
        this.scheduleCheckpoint(`${kind} ${path}`);
        return `${kind === 'create' ? 'Created' : 'Updated'} ${path} — API reference for ${routes.length} route(s).`;
      }

      case 'generate_tests': {
        const path = optStr(input, 'path');
        const modulePath = optStr(input, 'module_path');
        if (!path || !modulePath) {
          refuse('generate_tests: both "path" (output test file) and "module_path" (import specifier) are required.');
        }
        const rawFns = (input as Record<string, unknown>)?.functions;
        if (!Array.isArray(rawFns) || rawFns.length === 0) {
          refuse('generate_tests: functions array is empty or missing. Pass the exported functions to scaffold: [{ name, params?, async? }].');
        }
        const functions: FunctionDef[] = rawFns.map((f: unknown) => {
          if (typeof f !== 'object' || f === null) throw new Error('Each function entry must be an object with a name.');
          const obj = f as Record<string, unknown>;
          const params = Array.isArray(obj.params) ? obj.params.filter((p): p is string => typeof p === 'string') : undefined;
          return { name: reqStr(obj, 'name'), params, async: obj.async === true };
        });
        const content = generateUnitTest({ modulePath, functions });
        let kind: 'create' | 'modify' = 'create';
        try {
          await this.actuator.readFile(this.workspaceId, path);
          kind = 'modify';
        } catch {
          kind = 'create';
        }
        // Declare the runner BEFORE the test lands, so the write-time typecheck that follows the test
        // already sees `vitest` (its script reinstalls when package.json is newer than node_modules).
        let declarationNote = '';
        try {
          const pkgBefore = await this.actuator.readFile(this.workspaceId, 'package.json').catch(() => null);
          const metadata = await this.viteDependencyMetadata(pkgBefore, needsVitestVersionSelection(pkgBefore) ? ['vitest'] : []);
          const pkgAfter = withVitestDeclared(pkgBefore, metadata);
          declarationNote = vitestDeclarationNote(pkgBefore, pkgAfter, metadata);
          if (pkgAfter) {
            await this.actuator.writeFile(this.workspaceId, 'package.json', pkgAfter);
            this.state?.recordFileChange({ path: 'package.json', kind: 'modify' }, agent);
            this.onFileWrite?.('package.json', pkgAfter);
          }
        } catch { /* the test is still written; the typecheck then names the missing module honestly */ }
        await this.actuator.writeFile(this.workspaceId, path, content);
        this.state?.recordFileChange({ path, kind }, agent);
        getWorkspaceMemory(this.workspaceId).indexFile(path, content);
        this.scheduleCheckpoint(`${kind} ${path}`);
        return generatedUnitTestNote(path, kind)
          + (declarationNote ? ` ${declarationNote}` : '');
      }

      case 'generate_integration_tests': {
        // Roadmap BUILD-NOW #14 — REAL integration tests (not TODO skeletons). Emits a full CRUD lifecycle
        // supertest suite with real body assertions PLUS a working in-memory reference app, so the suite is
        // green out of the box; swap the app import to test the real backend. Pure gen in IntegrationTestGenerator.ts.
        const itRec = (input as Record<string, unknown>) || {};
        const itResource = optStr(input, 'resource') || undefined;
        const itBasePath = optStr(input, 'base_path') || undefined;
        const itFields = Array.isArray(itRec.fields)
          ? itRec.fields
              .filter((f): f is Record<string, unknown> => typeof f === 'object' && f !== null)
              .map((f) => ({
                name: typeof f.name === 'string' ? f.name : '',
                type:
                  f.type === 'number' || f.type === 'boolean' || f.type === 'string'
                    ? (f.type as 'number' | 'boolean' | 'string')
                    : undefined,
              }))
              .filter((f) => f.name)
          : undefined;
        const itCfg = generateIntegrationTests({ resource: itResource, basePath: itBasePath, fields: itFields });
        const itWritten: string[] = [];
        { const runner = await this.declareVitestForRecipeTests(itCfg.files, agent); if (runner) itWritten.push(runner); }
        for (const [path, content] of Object.entries(itCfg.files)) {
          let kind: 'create' | 'modify' = 'create';
          try { await this.actuator.readFile(this.workspaceId, path); kind = 'modify'; } catch { kind = 'create'; }
          await this.actuator.writeFile(this.workspaceId, path, content);
          this.state?.recordFileChange({ path, kind }, agent);
          getWorkspaceMemory(this.workspaceId).indexFile(path, content);
          itWritten.push(`${kind === 'create' ? 'Created' : 'Updated'} ${path}`);
        }
        this.scheduleCheckpoint('integration tests');
        const itDeps = itCfg.dependencies.map((d) => `${d.name}@${d.version}`).join(', ');
        return `Wired a real integration-test suite:\n${itWritten.join('\n')}\nAdd the dev dependencies: ${itDeps}\n\n${itCfg.instructions}`;
      }

      case 'generate_e2e': {
        // Cap-2 — Playwright E2E scaffold: a real end-to-end setup that DRIVES the running app in a browser
        // and fails on a blank screen / error overlay / console error (render-not-compile). Pure generator
        // (e2eScaffold.ts); this wires it to the workspace (writes files create-only, adds the dep + scripts).
        let pkgRaw: string | undefined;
        try { pkgRaw = await this.actuator.readFile(this.workspaceId, 'package.json'); } catch { pkgRaw = undefined; }
        // Derive the dev command + a per-route smoke list from the real project (best-effort).
        // Shared derivation (devScript.ts) — this used to be a local copy that knew only dev/start, so
        // a project whose only script is `preview` was told to run `npm run dev` and the generated E2E
        // config pointed at a server that never starts.
        const devCommand = `npm run ${pickDevScript(parsePackageJson(pkgRaw)?.scripts)}`;
        const routes = getWorkspaceMemory(this.workspaceId).graph().routes || [];
        const plan = planE2eScaffold({ appName: optStr(input, 'app_name') || undefined, devCommand, routes });
        const written: string[] = [];
        for (const [p, content] of Object.entries(plan.files)) {
          let exists = false;
          try { await this.actuator.readFile(this.workspaceId, p); exists = true; } catch { exists = false; }
          if (exists) continue; // never clobber an existing E2E config/spec
          await this.actuator.writeFile(this.workspaceId, p, content);
          this.state?.recordFileChange({ path: p, kind: 'create' }, agent);
          getWorkspaceMemory(this.workspaceId).indexFile(p, content);
          written.push(p);
        }
        // Add the devDependency + scripts to package.json (best-effort; never clobber an existing entry).
        if (pkgRaw) {
          try {
            const pj = JSON.parse(pkgRaw);
            pj.devDependencies = pj.devDependencies || {};
            let changed = false;
            for (const dep of plan.devDependencies) if (!pj.devDependencies[dep] && !(pj.dependencies && pj.dependencies[dep])) { pj.devDependencies[dep] = '^1.48.0'; changed = true; }
            pj.scripts = pj.scripts || {};
            for (const [k, v] of Object.entries(plan.scripts)) if (!pj.scripts[k]) { pj.scripts[k] = v; changed = true; }
            if (changed) {
              const next = JSON.stringify(pj, null, 2) + '\n';
              await this.actuator.writeFile(this.workspaceId, 'package.json', next);
              getWorkspaceMemory(this.workspaceId).indexFile('package.json', next);
            }
          } catch { /* package.json update is best-effort */ }
        }
        this.scheduleCheckpoint('generate_e2e');
        if (written.length === 0) return 'generate_e2e: a Playwright config + smoke spec already exist — nothing to add.';
        return e2eScaffoldSummary(plan);
      }

      case 'run_tests': {
        // B4 — detect and RUN the project's OWN test suite (vitest/jest/playwright/pytest/Maven/Gradle/go),
        // then read honest pass/fail counts. Stronger evidence than `tsc` alone: the build is EARNED.
        // Detection + parsing are pure (testRunner.ts); this only wires them to the sandbox actuator.
        const files = await this.actuator.listFiles(this.workspaceId).catch(() => [] as string[]);
        let pkgRaw: string | undefined;
        try { pkgRaw = await this.actuator.readFile(this.workspaceId, 'package.json'); } catch { pkgRaw = undefined; }
        const plan = detectTestPlan(files, pkgRaw);
        if (!plan) {
          const msg = 'run_tests: no test suite detected (no real npm "test" script, no vitest/jest/playwright ' +
            'config, no pytest/Maven/Gradle/go tests). Seed real tests with generate_tests, then run_tests again — ' +
            'do NOT report the build verified without running tests.';
          this.state?.appendTerminal(msg);
          return msg;
        }
        let dependencyPreparation = '';
        if (['vitest', 'jest', 'playwright', 'npm-script'].includes(plan.framework) && this.actuator.ensureDependencies) {
          const prepared = await this.actuator.ensureDependencies(this.workspaceId);
          dependencyPreparation = `Dependency preparation (${prepared.ran ? 'sync attempted' : 'no install run'}): ${redactSecrets(prepared.log)}\n`;
          this.state?.appendTerminal(dependencyPreparation);
          if (!prepared.ok) {
            getWorkspaceMemory(this.workspaceId).recordAudit('run_tests UNVERIFIED — dependency preparation failed; suite preserved and not executed.');
            throw new Error(`Tests were not executed because dependency preparation failed. Preserve the test suite and fix its dependencies.\n${dependencyPreparation}`);
          }
        }
        const started = Date.now();
        // B4 — run ONE test instead of the whole suite while iterating on a failure. The suite was
        // re-run in full after every fix attempt, spending the user's sandbox minutes (real money)
        // and their wall clock re-proving tests that already passed. The filter is model-written text
        // going into a shell command, so `withTestFilter` quotes it; a runner we cannot filter safely
        // leaves the command ALONE and says so, because a silently-dropped filter would let a green
        // full-suite run be read as proof that one fix worked.
        const filtered = withTestFilter(plan, typeof input?.filter === 'string' ? input.filter : undefined);
        // Make the browser the sandbox ALREADY downloaded visible to a browser suite — without it a
        // perfectly good Playwright run dies on "Executable doesn't exist at …" and we report the
        // app's tests as unverifiable for a reason that was ours, not the app's.
        const testCommand = withSandboxBrowsers(filtered.command, plan.framework);
        const { exitCode, stdout, stderr } = await this.actuator.runCommand(this.workspaceId, testCommand);
        try { this.onCommand?.({ command: testCommand, exitCode, stdout, stderr, durationMs: Date.now() - started }); } catch { /* diagnostics best-effort */ }
        const outcome = parseTestOutcome(plan, exitCode, stdout, stderr);
        const mem = getWorkspaceMemory(this.workspaceId);
        // 🔒 A FILTERED PASS IS NOT A SUITE PASS. Recorded without this, "run_tests PASS" would sit in
        // project memory as evidence the app's tests are green when only one of them ran — and the
        // readiness gate reads that memory. The whole-suite claim has to be earned by a whole-suite run.
        const partial = filtered.applied ? ' (PARTIAL — only tests matching the filter ran)' : '';
        if (outcome.ok) {
          mem.recordAudit(`run_tests PASS${partial} — ${outcome.summary} (${filtered.command})`);
        } else {
          mem.recordError(
            `run_tests FAIL${partial} — ${outcome.summary}` +
            (outcome.failingTests.length ? ` — failing: ${outcome.failingTests.slice(0, 10).join(', ')}` : ''),
          );
        }
        const detail =
          `${outcome.summary}${partial}\n` + dependencyPreparation +
          // The command that ACTUALLY ran, not the unfiltered plan — reporting the plan here would
          // describe a run that did not happen.
          `command: ${filtered.command} — ${plan.reason}\n` +
          (filtered.note ? `${filtered.note}\n` : '') +
          (filtered.applied
            ? 'This was a FILTERED run. Run run_tests with no filter before calling the build done.\n'
            : '') +
          (outcome.failingTests.length ? `failing:\n  ${outcome.failingTests.slice(0, 20).join('\n  ')}\n` : '') +
          `\n[stdout tail]\n${redactSecrets(stdout.slice(-1500))}` +
          (stderr ? `\n[stderr tail]\n${redactSecrets(stderr.slice(-800))}` : '');
        this.state?.appendTerminal(detail);
        return detail;
      }

      case 'typecheck': {
        // B6 — cross-language TYPE-CHECK beyond tsc: run mypy (Python) + javac/Maven/Gradle (Java) +
        // `go build ./...` (Go) so a polyglot app's non-TS code is type/compile-checked too. Detection +
        // parsing are pure (crossLangTypecheck.ts); this wires them to the sandbox actuator. Honest: a
        // missing toolchain reports "could not run", never a fake pass.
        const files = await this.actuator.listFiles(this.workspaceId).catch(() => [] as string[]);
        // FRONTEND SYNTAX LOCATOR (deep-test 2026-07-18). A model verifying "does it compile?" runs
        // `tsc` by hand — but `tsc | head` masks the exit code and tsc never crisply pinpoints a JSX PARSE
        // error (an unbalanced tag, a duplicate declaration), so the model burned ~40 steps hand-counting
        // <div> tags with grep/awk/python and never converged. esbuild reports the EXACT file:line:col for
        // every unparseable frontend file — surface it FIRST so the model fixes the precise location in one
        // step instead of flailing. Best-effort (bounded to 20 frontend files); never breaks typecheck.
        let syntaxHeader = '';
        const feAll = files.filter((f) => /\.(mjs|cjs|jsx?|tsx?)$/i.test(f) && !/\.d\.ts$/i.test(f));
        const feChecked = Math.min(20, feAll.length);
        const feTotal = feAll.length;
        try {
          const jsFiles = feAll.slice(0, 20);
          const fileMap: Record<string, string> = {};
          for (const p of jsFiles) { try { fileMap[p] = await this.actuator.readFile(this.workspaceId, p); } catch { /* skip unreadable */ } }
          const se = await findSyntaxErrors(fileMap);
          if (se.length > 0) {
            getWorkspaceMemory(this.workspaceId).recordError(`syntax: ${se.length} file(s) do not parse.`);
            syntaxHeader = `SYNTAX ERROR(S) — the app will NOT compile. Fix these EXACT locations (do NOT hand-count tags/braces):\n${syntaxRepairInstruction(se)}\n\n`;
          }
        } catch { /* frontend syntax locator is best-effort — never breaks the tool */ }
        const configs: Record<string, string> = {};
        for (const cfg of ['pyproject.toml', 'requirements.txt', 'requirements-dev.txt']) {
          try { configs[cfg] = await this.actuator.readFile(this.workspaceId, cfg); } catch { /* absent */ }
        }
        const plans = detectTypecheckPlan(files, configs);
        let crossLang = '';
        if (plans.length > 0) {
          const outcomes: TypecheckOutcome[] = [];
          for (const plan of plans) {
            let r: { exitCode: number; stdout: string; stderr: string };
            try { r = await this.actuator.runCommand(this.workspaceId, plan.command); }
            catch (e) { r = { exitCode: 1, stdout: '', stderr: e instanceof Error ? e.message : String(e) }; }
            outcomes.push(parseTypecheckOutcome(plan.lang, r.exitCode, r.stdout, r.stderr));
          }
          const failing = outcomes.filter((o) => o.ran && !o.ok);
          if (failing.length) getWorkspaceMemory(this.workspaceId).recordError(`typecheck: ${failing.map((o) => `${o.lang} ${o.errorCount} error(s)`).join(', ')}.`);
          crossLang = typecheckSummary(outcomes);
        }
        // REAL semantic type-check (deep-test autopsy 2026-08-01): esbuild's frontend check above only
        // catches PARSE errors — it is BLIND to SEMANTIC TypeScript errors (a duplicate identifier, an
        // `import type` used as a value, a class that doesn't extend Component so `this.state`/`this.props`
        // "do not exist", a value used as a type). A real SaaS-dashboard build spent 30 min getting
        // false-green esbuild typechecks, then failed the final `tsc && vite build` on exactly those
        // (TS2300 duplicate 'Team', TS1361 import-type, TS2339 ErrorBoundary state/props, TS2749). Running
        // the REAL, incremental `tsc --noEmit` HERE surfaces them per file so the agent fixes them the
        // moment they appear — not 30 minutes later at the final build. Only for a TS project; a syntax
        // break is fixed FIRST (tsc on unparseable code just echoes parse noise). Honest: a tsc that can't
        // run is silently skipped (the esbuild note still stands) — never a fake pass.
        let tscHeader = '';
        let tscStatus: 'clean' | 'errors' | 'did-not-complete' = 'did-not-complete';
        const angularPlan = angularValidationPlan(this.framework);
        const isTsProject = files.includes('tsconfig.json')
          && files.some((f) => /\.tsx?$/i.test(f) && !/\.d\.ts$/i.test(f));
        if (isTsProject && !syntaxHeader && !angularPlan) {
          try {
            const tscCommand = robustTscCommand(`--noEmit --incremental --tsBuildInfoFile /tmp/agentv3-${this.tsBuildInfoId}.tsbuildinfo`, '2>&1 | head -60');
            const tscStartedAt = Date.now();
            const skippedBeforeCompile = this._writeTypecheckStats.skippedNotReady ?? 0;
            const revisionBeforeCompile = getWorkspaceMemory(this.workspaceId).verificationRevision();
            const r = await withTimeout(
              this.actuator.runCommand(this.workspaceId, tscCommand),
              30_000,
              'typecheck-tsc',
            );
            // 🔴 THE PROOF USED TO DIE INSIDE THIS TOOL (autopsy e4ebcb5f, 2026-09-17). A real
            // `tsc --noEmit` runs right here, and its verdict reached only the model, as prose. The
            // release gate's typecheck evidence is filled by the deterministic G3 gate — which runs
            // ONLY when the build is already marked `ok` — with `typecheckEvidenceFromAgentCommands()`
            // as the fallback, and that fallback reads the recorded SHELL-COMMAND log. This call never
            // entered it, because the `typecheck` TOOL was the one path that skipped `onCommand` while
            // `bash`, `run_tests` and the cross-language checks above all report through it.
            //
            // So a build whose own timeline showed `✓ typecheck (5s)` and whose agent said "the app
            // compiles fine" was told by the release gate, in the same report, that "the typecheck did
            // not run". Recording it closes that with no new concept: the existing bridge parses the
            // OUTPUT (never the piped exit code) and already refuses a tsc help page as evidence, so a
            // failing typecheck reports honestly as failed and a toolchain miss as neither.
            //
            // This is one named instance of the shared EVIDENCE LEDGER that CLAUDE.md records as an
            // open root cause (autopsy 697b38ee) — not the ledger itself, which stays open.
            try {
              this.onCommand?.({
                command: tscCommand,
                typecheckProof: { revision: revisionBeforeCompile, project: true },
                exitCode: null, // piped through `head`, so the shell's code is not tsc's — the parser reads the output
                stdout: r.stdout || '',
                stderr: r.stderr || '',
                durationMs: Date.now() - tscStartedAt,
              });
            } catch { /* diagnostics are best-effort — never break the tool */ }
            const combined = `${r.stdout || ''}\n${r.stderr || ''}`.trim();
            const tscErrs = parseTscErrors(combined);
            // 🔴 AUTOPSY 120eb52f: a compiler whose install was torn crashed with `Cannot find module
            // '../lib/tsc.js'` — no `error TS` line — and this tool said "type-checks clean" while the
            // app held 15 errors. Zero parsed errors is not a verdict; the ONE reader decides.
            const verdict = tscVerdict(combined);
            this.noteCompileOutput(combined, undefined, skippedBeforeCompile, revisionBeforeCompile);
            if (verdict === 'not-run' || verdict === 'unknown') {
              tscStatus = 'did-not-complete';
              tscHeader = `TYPECHECK DID NOT RUN — the TypeScript compiler could not start, so the types were NOT checked (this is not a verdict about your code). Its output:\n${combined.split('\n').slice(0, 8).join('\n')}\n\n`;
            } else if (tscErrs.length > 0 || verdict === 'failed') {
              tscStatus = 'errors';
              // `failed` with nothing parsed is a project-level error (`error TS5023: Unknown compiler
              // option`) that names no file — still a failure, never "clean".
              getWorkspaceMemory(this.workspaceId).recordError(`typecheck: ${Math.max(tscErrs.length, countTscErrors(combined))} TypeScript error(s).`);
              // The same analysis the write-time note and the endgame repair carry. No `sources` here:
              // this tool holds no file content, and reading one back would put I/O in a hot path for a
              // sharper wording. The sourceless form still names both causes in order and still says not
              // to rewrite the file, which is the loop that had to break.
              // Q-3462 sibling: errors only in test files the release build leaves out are not a failed production build.
              const release = releaseConsequence(tscErrs, await this.releaseExcludesTests(tscErrs));
              tscHeader = release.blocksRelease
                ? `TYPE ERROR(S) — the production build (\`tsc && vite build\`) will FAIL until these are fixed. esbuild's parse-only check does NOT catch them; fix the EXACT file:line locations below:\n${combined}${tscCauseNote(tscErrorCauses(tscErrs))}\n\n`
                : `TYPE ERROR(S) in test files only — ${release.text}. Fix the EXACT file:line locations below:\n${combined}${tscCauseNote(tscErrorCauses(tscErrs))}\n\n`;
            } else {
              tscStatus = 'clean';
            }
          } catch {
            tscStatus = 'did-not-complete';
          }
        }
        if (angularPlan && !syntaxHeader) {
          const nativeStarted = Date.now();
          let nativeRunStarted = false;
          let nativeRevision: number | undefined;
          let nativeResult: { exitCode: number | null; stdout: string; stderr: string };
          try {
            if (this.actuator.ensureDependencies) {
              const prepared = await this.actuator.ensureDependencies(this.workspaceId);
              this.state?.appendTerminal(`Angular dependency preparation: ${redactSecrets(prepared.log)}`);
              if (!prepared.ok) throw new Error(`Angular dependency preparation failed; the native build did not run. ${prepared.log}`);
            }
            // Capture after dependency preparation, immediately before the native compiler starts.
            // BuildDiagnostics compares this receipt to the current revision when it is consumed.
            nativeRevision = getWorkspaceMemory(this.workspaceId).verificationRevision();
            nativeRunStarted = true;
            nativeResult = await withTimeout(this.actuator.runCommand(this.workspaceId, angularPlan.command), angularPlan.timeoutMs, 'typecheck-angular');
          } catch (error) {
            nativeResult = { exitCode: null, stdout: '', stderr: error instanceof Error ? error.message : String(error) };
          }
          try {
            if (nativeRunStarted) this.onCommand?.({
              command: angularPlan.command, ...nativeResult, durationMs: Date.now() - nativeStarted,
              ...(nativeRevision !== undefined ? { typecheckProof: { revision: nativeRevision, project: true } } : {}),
            });
          } catch { /* diagnostics best-effort */ }
          const native = parseAngularValidation(nativeResult.exitCode, nativeResult.stdout, nativeResult.stderr);
          this.noteNativeTypeErrorCount(native, nativeRevision);
          if (native.status === 'failed' && nativeRevision === getWorkspaceMemory(this.workspaceId).verificationRevision()) {
            getWorkspaceMemory(this.workspaceId).recordError(`typecheck: ${native.summary}`);
          }
          return `typecheck: ${native.summary}\n${redactSecrets(native.output).slice(-6000)}\n${crossLang}`.trim();
        }
        if (syntaxHeader || tscHeader) {
          return `${syntaxHeader}${tscHeader}${crossLang || 'No Python/Java/Go sources to check.'}`.trim();
        }
        const checkedNote = `checked ${feChecked} of ${feTotal} files`;
        const feHeadline = tscStatus === 'clean'
          ? `frontend parses (esbuild, ${checkedNote}) AND type-checks clean (tsc --noEmit)`
          : tscStatus === 'did-not-complete' && isTsProject
            ? `frontend parses (esbuild, ${checkedNote}) — ⚠ tsc did NOT complete (timeout/crash): types are NOT verified`
            : 'frontend parses clean (esbuild)';
        return crossLang || `typecheck: ${feHeadline}; no Python, Java, or Go sources detected.`;
      }

      case 'code_graph': {
        // A1 — QUERY the repo's structure (who-imports / change-impact / local deps / where-defined)
        // from the indexed project graph, instead of prompt-stuffing or grepping. Pure logic lives in
        // codeGraph.ts; this reads the live WorkspaceMemory graph. Cheap, deterministic, read-only.
        const q = optStr(input, 'query') || 'impact';
        const target = reqStr(input, 'target');
        const graph = getWorkspaceMemory(this.workspaceId).graph();
        if (q === 'defines') {
          const defs = definitionsOf(graph, target);
          return defs.length
            ? `"${target}" is defined in:\n` + defs.map(d => `  ${d.file} (${d.kind})`).join('\n')
            : `No exported symbol named "${target}" in the index. Use grep for a non-exported/local name.`;
        }
        if (q === 'references' || q === 'who_calls' || q === 'where_used') {
          const users = referencesOf(graph, target);
          const defs = definitionsOf(graph, target);
          const defNote = defs.length ? ` (defined in ${defs.map(d => d.file).join(', ')})` : '';
          return users.length
            ? `"${target}"${defNote} is used in ${users.length} file(s):\n` + users.map(f => `  ${f}`).join('\n')
            : `"${target}"${defNote} is not referenced by any indexed file (unused, or referenced only where it is defined).`;
        }
        const file = resolveGraphFile(graph, target);
        if (!file) {
          refuse(`code_graph: "${target}" did not resolve to a single indexed file. Pass an exact workspace path (e.g. src/App.tsx), or use query="defines" for a symbol.`);
        }
        if (q === 'who_imports') {
          const who = whoImports(graph, file);
          return who.length
            ? `${file} is imported by ${who.length} file(s):\n` + who.map(f => `  ${f}`).join('\n')
            : `Nothing imports ${file} (an entry point, or possibly dead code).`;
        }
        if (q === 'depends_on') {
          const deps = dependenciesOf(graph, file);
          return deps.length
            ? `${file} imports (local) ${deps.length} file(s):\n` + deps.map(f => `  ${f}`).join('\n')
            : `${file} has no local imports.`;
        }
        // default: impact
        const impact = impactOf(graph, file);
        return impact.length
          ? `Changing ${file} may affect ${impact.length} file(s) that import it directly or transitively — review these before/after the edit:\n` + impact.map(f => `  ${f}`).join('\n')
          : `Changing ${file} affects no other files (nothing imports it).`;
      }

      case 'architecture_map': {
        // A2 — a cheap "how is this app structured / where do I start" orientation from the A1 import
        // graph: entry points, the most-imported core modules, structural areas, key deps + a reading
        // order. Read-only; use it to onboard to an unfamiliar/imported app before editing.
        const map = buildArchitectureMap(getWorkspaceMemory(this.workspaceId).graph());
        return renderArchitectureMap(map);
      }

      case 'find_dead_code': {
        // Surface built-but-unwired modules (nothing imports them, and they aren't entries/tests/configs/
        // routes) — a common "created it, forgot to wire it in" bug. Reuses the A1 import graph. Advisory.
        const files = findUnwiredFiles(getWorkspaceMemory(this.workspaceId).graph());
        if (files.length) getWorkspaceMemory(this.workspaceId).recordAudit(`find_dead_code: ${files.length} unwired file(s) (e.g. ${files[0]}).`);
        const summary = unwiredFilesSummary(files);
        this.state?.appendTerminal(summary);
        return summary;
      }

      case 'find_code_smells': {
        // T3 — advisory scan for magic numbers + duplicate blocks. Pure analyzer in CodeSmellAnalyzer.ts.
        let csFiles: string[];
        try { csFiles = await this.actuator.listFiles(this.workspaceId); }
        catch { return 'find_code_smells: failed to list workspace files.'; }
        const CS_CODE = /\.(t|j)sx?$/;
        const CS_SKIP = /(node_modules|dist|build|coverage|\.next|\.git|\.test\.|\.spec\.)/;
        const csCode = csFiles.filter((f) => CS_CODE.test(f) && !CS_SKIP.test(f)).slice(0, 300);
        const csContents: { path: string; content: string }[] = [];
        for (const f of csCode) {
          try { csContents.push({ path: f, content: await this.actuator.readFile(this.workspaceId, f) }); }
          catch { /* skip unreadable */ }
        }
        const csOut = renderCodeSmells(analyzeCodeSmells(csContents));
        this.state?.appendTerminal(csOut);
        return csOut;
      }

      case 'api_graph': {
        // GA-5 — map backend routes vs frontend API calls and flag calls with NO matching route (the
        // classic silent full-stack bug: compiles + preview loads, feature broken at runtime). Best-effort
        // (reads call sites, not a running server); pure logic in apiGraph.ts.
        let files: string[];
        try { files = await this.actuator.listFiles(this.workspaceId); }
        catch { return 'api_graph: failed to list workspace files.'; }
        const CODE = /\.(t|j)sx?$|\.py$|\.java$/;
        const SKIP = /(node_modules|dist|build|coverage|\.next|\.git)/;
        const codeFiles = files.filter(f => CODE.test(f) && !SKIP.test(f)).slice(0, 300);
        const contents: { path: string; content: string }[] = [];
        for (const f of codeFiles) {
          try { contents.push({ path: f, content: await this.actuator.readFile(this.workspaceId, f) }); }
          catch { /* skip unreadable */ }
        }
        const g = buildApiGraph(contents);
        if (!g.defined.length && !g.called.length) return 'api_graph: no HTTP routes or API calls detected in the workspace.';
        // GA-5 drill-down: `endpoint="METHOD /path"` → the change-propagation blast radius for that one
        // route (which frontend call sites depend on it), mirroring schema_graph's `model=` drill-down.
        const endpointTarget = optStr(input, 'endpoint');
        if (endpointTarget) return apiEndpointBlastReport(g, endpointTarget);
        const lines: string[] = [`API graph — ${g.defined.length} route(s) defined, ${g.called.length} frontend call site(s).`];
        if (g.missing.length) {
          lines.push(`\nMISSING — ${g.missing.length} frontend call(s) with NO matching backend route (likely broken; add the route or fix the path/method):`);
          for (const m of g.missing.slice(0, 20)) lines.push(`  ${m.method} ${m.path}  (${m.file})`);
          getWorkspaceMemory(this.workspaceId).recordError(`api_graph: ${g.missing.length} frontend call(s) with no backend route (e.g. ${g.missing[0].method} ${g.missing[0].path}).`);
        } else if (g.defined.length) {
          lines.push('\nOK — every detected frontend call matches a defined backend route.');
        }
        if (g.unused.length) {
          lines.push(`\n${g.unused.length} defined route(s) with no detected caller (dead, or called from outside this repo):`);
          for (const u of g.unused.slice(0, 15)) lines.push(`  ${u.method} ${u.path}  (${u.file})`);
        }
        this.state?.appendTerminal(lines.join('\n'));
        return lines.join('\n');
      }

      case 'lint': {
        // GA-12 — run the project's OWN ESLint + Prettier (real bug/style class tsc doesn't cover).
        // Detection/parsing are pure (lintRunner.ts); this runs each configured linter in the sandbox.
        const files = await this.actuator.listFiles(this.workspaceId).catch(() => [] as string[]);
        let pkgRaw: string | undefined;
        try { pkgRaw = await this.actuator.readFile(this.workspaceId, 'package.json'); } catch { pkgRaw = undefined; }
        const plans = detectLinters(files, pkgRaw);
        if (!plans.length) {
          const msg = 'lint: no ESLint or Prettier config detected — nothing to lint. (typecheck still covers type errors.)';
          this.state?.appendTerminal(msg);
          return msg;
        }
        const mem = getWorkspaceMemory(this.workspaceId);
        const parts: string[] = [];
        let allOk = true;
        for (const plan of plans) {
          const started = Date.now();
          const { exitCode, stdout, stderr } = await this.actuator.runCommand(this.workspaceId, plan.command);
          try { this.onCommand?.({ command: plan.command, exitCode, stdout, stderr, durationMs: Date.now() - started }); } catch { /* best-effort */ }
          const outcome = parseLintOutcome(plan, exitCode, stdout, stderr);
          if (!outcome.ok) allOk = false;
          if (outcome.ok) mem.recordAudit(`lint PASS — ${outcome.summary}`);
          else mem.recordError(`lint FAIL — ${outcome.summary}${outcome.firstIssues.length ? '\n' + outcome.firstIssues.join('\n') : ''}`);
          parts.push(`${outcome.summary}${outcome.firstIssues.length ? '\n  ' + outcome.firstIssues.join('\n  ') : ''}`);
        }
        const detail = `${allOk ? 'LINT OK' : 'LINT FAILED'} (${plans.length} linter${plans.length === 1 ? '' : 's'})\n` + parts.join('\n');
        this.state?.appendTerminal(detail);
        return detail;
      }

      case 'check_package': {
        // GA-3 — catch package.json foot-guns other tools miss: an npm script that runs a build tool the
        // project never installed (fails with "command not found"), and a dep declared twice. Pure logic.
        let pkgRaw: string;
        try { pkgRaw = await this.actuator.readFile(this.workspaceId, 'package.json'); }
        catch { return 'check_package: no package.json in the workspace.'; }
        const result = analyzePackageHealth(pkgRaw);
        if (!result.ok) {
          getWorkspaceMemory(this.workspaceId).recordError(`check_package: ${result.issues.map(i => i.detail).join(' | ')}`);
        }
        const summary = packageHealthSummary(result);
        this.state?.appendTerminal(summary);
        return summary;
      }

      case 'check_toolchain': {
        // D11 — surface the toolchain the project DECLARES (.nvmrc/engines/.python-version/go.mod/
        // Maven pom.xml + Gradle build.gradle Java) and flag internal contradictions (two files
        // disagreeing) — a silent cause of build drift. Pure logic.
        const wanted = ['.nvmrc', '.node-version', 'package.json', '.python-version', 'runtime.txt', 'pyproject.toml', '.java-version', 'pom.xml', 'build.gradle', 'build.gradle.kts', 'go.mod'];
        const map: Record<string, string> = {};
        for (const f of wanted) {
          try { map[f] = await this.actuator.readFile(this.workspaceId, f); } catch { /* file not present */ }
        }
        const r = analyzeToolchain(map);
        if (r.inconsistencies.length) getWorkspaceMemory(this.workspaceId).recordError(`check_toolchain: ${r.inconsistencies.join(' | ')}`);
        const detail = r.summary + (r.inconsistencies.length ? '\n' + r.inconsistencies.map(i => '  • ' + i).join('\n') : '');
        this.state?.appendTerminal(detail);
        return detail;
      }

      case 'generate_observability': {
        const rawTarget = optStr(input, 'target');
        const target: ObservabilityTarget = rawTarget === 'frontend' || rawTarget === 'backend' ? rawTarget : 'both';
        const { files, summary } = generateObservability({ target });
        const written: string[] = [];
        const wiring: string[] = [];
        for (const file of files) {
          let kind: 'create' | 'modify' = 'create';
          try {
            await this.actuator.readFile(this.workspaceId, file.path);
            kind = 'modify';
          } catch {
            kind = 'create';
          }
          await this.actuator.writeFile(this.workspaceId, file.path, file.content);
          this.state?.recordFileChange({ path: file.path, kind }, agent);
          getWorkspaceMemory(this.workspaceId).indexFile(file.path, file.content);
          written.push(`${kind === 'create' ? 'Created' : 'Updated'} ${file.path}`);
          wiring.push(`• ${file.path}: ${file.wiring}`);
        }
        if (written.length === 0) return 'generate_observability: nothing generated.';
        this.scheduleCheckpoint(`observability (${target})`);
        return `${summary}\n${written.join('\n')}\nWire each in with edit_file:\n${wiring.join('\n')}`;
      }

      case 'generate_bundle_optimization': {
        let hasViteConfig = false;
        try {
          await this.actuator.readFile(this.workspaceId, 'vite.config.ts');
          hasViteConfig = true;
        } catch {
          try {
            await this.actuator.readFile(this.workspaceId, 'vite.config.js');
            hasViteConfig = true;
          } catch {
            hasViteConfig = false;
          }
        }
        const { files, manualChunksSnippet, summary } = generateBundleOptimization({ hasViteConfig });
        const written: string[] = [];
        for (const file of files) {
          let kind: 'create' | 'modify' = 'create';
          try {
            await this.actuator.readFile(this.workspaceId, file.path);
            kind = 'modify';
          } catch {
            kind = 'create';
          }
          await this.actuator.writeFile(this.workspaceId, file.path, file.content);
          this.state?.recordFileChange({ path: file.path, kind }, agent);
          getWorkspaceMemory(this.workspaceId).indexFile(file.path, file.content);
          written.push(`${kind === 'create' ? 'Created' : 'Updated'} ${file.path}`);
        }
        this.scheduleCheckpoint('bundle optimization');
        const mergeNote = hasViteConfig
          ? `\nMerge this into your vite.config.ts (inside defineConfig({ ... })):\n${manualChunksSnippet}`
          : '';
        return `${summary}\n${written.join('\n')}${mergeNote}`;
      }

      case 'generate_seed_data': {
        const rawEntities = (input as Record<string, unknown>)?.entities;
        if (!Array.isArray(rawEntities) || rawEntities.length === 0) {
          refuse('generate_seed_data: entities array is empty or missing. Pass [{ name, fields: [{ name, type? }] }].');
        }
        const entities: EntitySpec[] = rawEntities.map((e: unknown) => {
          if (typeof e !== 'object' || e === null) throw new Error('Each entity must be an object with name + fields.');
          const obj = e as Record<string, unknown>;
          const rawFields = Array.isArray(obj.fields) ? obj.fields : [];
          const fields = rawFields
            .map((f: unknown) => {
              if (typeof f !== 'object' || f === null) return null;
              const fo = f as Record<string, unknown>;
              const name = typeof fo.name === 'string' ? fo.name : '';
              return name ? { name, type: typeof fo.type === 'string' ? fo.type : undefined } : null;
            })
            .filter((f): f is { name: string; type: string | undefined } => f !== null);
          return { name: reqStr(obj, 'name'), fields };
        });
        const countRaw = (input as Record<string, unknown>)?.count;
        const count = typeof countRaw === 'number' && countRaw > 0 ? Math.floor(countRaw) : 10;
        const path = optStr(input, 'path') || 'fixtures/seed.json';
        const { json, summary } = generateSeedData(entities, count);
        let kind: 'create' | 'modify' = 'create';
        try {
          await this.actuator.readFile(this.workspaceId, path);
          kind = 'modify';
        } catch {
          kind = 'create';
        }
        await this.actuator.writeFile(this.workspaceId, path, json);
        this.state?.recordFileChange({ path, kind }, agent);
        getWorkspaceMemory(this.workspaceId).indexFile(path, json);
        this.scheduleCheckpoint(`${kind} ${path}`);
        return `${kind === 'create' ? 'Created' : 'Updated'} ${path} — ${summary}`;
      }

      case 'generate_auth': {
        const rawType = optStr(input, 'type');
        // 'supabase' is the ZERO-SETUP path (ROADMAP #1 Phase 1.3): when one-click provisioning has
        // already put VITE_SUPABASE_URL/ANON_KEY in the workspace, the generated auth works on the
        // first build with nothing for the user to configure.
        const type: AuthType = rawType === 'firebase' || rawType === 'supabase' ? rawType : 'jwt';
        const { files, dependencies, summary } = generateAuthCode({ type });
        const written: string[] = [];
        const wiring: string[] = [];
        for (const file of files) {
          let kind: 'create' | 'modify' = 'create';
          try {
            await this.actuator.readFile(this.workspaceId, file.path);
            kind = 'modify';
          } catch {
            kind = 'create';
          }
          await this.actuator.writeFile(this.workspaceId, file.path, file.content);
          this.state?.recordFileChange({ path: file.path, kind }, agent);
          getWorkspaceMemory(this.workspaceId).indexFile(file.path, file.content);
          written.push(`${kind === 'create' ? 'Created' : 'Updated'} ${file.path}`);
          wiring.push(`• ${file.path}: ${file.wiring}`);
        }
        this.scheduleCheckpoint(`auth (${type})`);
        const depNote = dependencies.length ? `\nInstall: npm i ${dependencies.join(' ')}` : '';
        return `${summary}\n${written.join('\n')}${depNote}\nWire in with edit_file:\n${wiring.join('\n')}`;
      }

      case 'generate_migration': {
        const rawEntities = (input as Record<string, unknown>)?.entities;
        if (!Array.isArray(rawEntities) || rawEntities.length === 0) {
          refuse('generate_migration: entities array is empty or missing. Pass [{ name, fields: [{ name, type? }] }].');
        }
        const entities: MigrationEntity[] = rawEntities.map((e: unknown) => {
          if (typeof e !== 'object' || e === null) throw new Error('Each entity must be an object with name + fields.');
          const obj = e as Record<string, unknown>;
          const rawFields = Array.isArray(obj.fields) ? obj.fields : [];
          const fields = rawFields
            .map((f: unknown) => {
              if (typeof f !== 'object' || f === null) return null;
              const fo = f as Record<string, unknown>;
              const name = typeof fo.name === 'string' ? fo.name : '';
              return name ? { name, type: typeof fo.type === 'string' ? fo.type : undefined } : null;
            })
            .filter((f): f is { name: string; type: string | undefined } => f !== null);
          return { name: reqStr(obj, 'name'), fields };
        });
        const rawDialect = optStr(input, 'dialect');
        const dialect: MigrationDialect = rawDialect === 'prisma' || rawDialect === 'sql' ? rawDialect : 'both';
        const rawProvider = optStr(input, 'provider');
        const provider: SqlProvider = rawProvider === 'mysql' || rawProvider === 'sqlite' ? rawProvider : 'postgresql';
        /**
         * IS THIS APP REALLY SUPABASE? — decided from the project, never from a guess or a model hint.
         *
         * It governs whether the migration carries `auth.uid()` policies. Those exist ONLY on Supabase:
         * emitting them against a plain Postgres server would fail the migration and break the app, so
         * the answer has to come from evidence. `detectDatabaseProvider` is the detector this repo
         * already has (ImportPreview.ts) — reused rather than copied, because a second copy of this
         * question is a second answer waiting to drift from the first.
         *
         * Best-effort and fail-CLOSED: an unreadable package.json means no policies, which still leaves
         * RLS itself ON. A missing policy is a visible, fixable state; a failed migration is a dead app.
         */
        let supabase = false;
        try {
          const pkgRaw = await this.actuator.readFile(this.workspaceId, 'package.json');
          supabase = detectDatabaseProvider({ 'package.json': pkgRaw }) === 'Supabase';
        } catch { /* no readable package.json — RLS on, policies off */ }
        const { files, summary } = generateMigration(entities, { dialect, provider, supabase });
        if (files.length === 0) return 'generate_migration: nothing generated.';
        const written: string[] = [];
        for (const file of files) {
          let kind: 'create' | 'modify' = 'create';
          try {
            await this.actuator.readFile(this.workspaceId, file.path);
            kind = 'modify';
          } catch {
            kind = 'create';
          }
          await this.actuator.writeFile(this.workspaceId, file.path, file.content);
          this.state?.recordFileChange({ path: file.path, kind }, agent);
          getWorkspaceMemory(this.workspaceId).indexFile(file.path, file.content);
          written.push(`${kind === 'create' ? 'Created' : 'Updated'} ${file.path}`);
        }
        this.scheduleCheckpoint(`migration (${provider})`);
        return `${summary}\n${written.join('\n')}`;
      }

      case 'generate_crud': {
        // T1.2 recipe — a COMPLETE CRUD REST resource on Prisma (zod validation + paginated/filtered/
        // sorted list + validated create/update + SOFT delete). Pure generator in CrudGenerator.ts;
        // pairs with generate_migration's schema (soft-delete deletedAt + timestamps).
        const crudRec = (input as Record<string, unknown>) || {};
        const crudName = typeof crudRec.name === 'string' ? crudRec.name : '';
        if (!crudName) return 'generate_crud: pass the resource "name" (e.g. "Post") and its "fields".';
        const crudRawFields = Array.isArray(crudRec.fields) ? crudRec.fields : [];
        const crudFields = crudRawFields
          .map((f: unknown) => {
            if (typeof f !== 'object' || f === null) return null;
            const fo = f as Record<string, unknown>;
            const fname = typeof fo.name === 'string' ? fo.name : '';
            return fname ? { name: fname, type: typeof fo.type === 'string' ? fo.type : undefined } : null;
          })
          .filter((f): f is { name: string; type: string | undefined } => f !== null);
        const crud = generateCrudResource({ name: crudName, fields: crudFields }, { protected: crudRec.protected === true });
        const crudWritten: string[] = [];
        for (const [path, content] of Object.entries(crud.files)) {
          let kind: 'create' | 'modify' = 'create';
          try { await this.actuator.readFile(this.workspaceId, path); kind = 'modify'; } catch { kind = 'create'; }
          await this.actuator.writeFile(this.workspaceId, path, content);
          this.state?.recordFileChange({ path, kind }, agent);
          getWorkspaceMemory(this.workspaceId).indexFile(path, content);
          crudWritten.push(`${kind === 'create' ? 'Created' : 'Updated'} ${path}`);
        }
        this.scheduleCheckpoint(`crud resource (${crudName})`);
        const crudDeps = crud.dependencies.map((d) => `${d.name}@${d.version}`).join(', ');
        return `Wired a CRUD resource for ${crudName}:\n${crudWritten.join('\n')}\nAdd the dependencies: ${crudDeps}\n\n${crud.instructions}`;
      }

      case 'generate_booking': {
        // Breadth recipe (domain vertical) — booking/appointments (server/booking/): a real BookingService
        // with CORRECT double-booking prevention + an Express router. Pure generator in BookingGenerator.ts.
        const bkcfg = generateBookingIntegration();
        const bkWritten: string[] = [];
        for (const [path, content] of Object.entries(bkcfg.files)) {
          let kind: 'create' | 'modify' = 'create';
          try { await this.actuator.readFile(this.workspaceId, path); kind = 'modify'; } catch { kind = 'create'; }
          await this.actuator.writeFile(this.workspaceId, path, content);
          this.state?.recordFileChange({ path, kind }, agent);
          getWorkspaceMemory(this.workspaceId).indexFile(path, content);
          bkWritten.push(`${kind === 'create' ? 'Created' : 'Updated'} ${path}`);
        }
        this.scheduleCheckpoint('booking starter');
        const bkDeps = bkcfg.dependencies.map((d) => `${d.name}@${d.version}`).join(', ');
        return `Wired a booking/appointment backend:\n${bkWritten.join('\n')}\nAdd the dependencies: ${bkDeps}\n\n${bkcfg.instructions}`;
      }

      case 'generate_inventory': {
        // Breadth recipe (domain vertical) — inventory/stock (server/inventory/): a real InventoryService with
        // NO-OVERSELL reserve + an Express router. Pure generator in InventoryGenerator.ts.
        const invcfg = generateInventoryIntegration();
        const invWritten: string[] = [];
        for (const [path, content] of Object.entries(invcfg.files)) {
          let kind: 'create' | 'modify' = 'create';
          try { await this.actuator.readFile(this.workspaceId, path); kind = 'modify'; } catch { kind = 'create'; }
          await this.actuator.writeFile(this.workspaceId, path, content);
          this.state?.recordFileChange({ path, kind }, agent);
          getWorkspaceMemory(this.workspaceId).indexFile(path, content);
          invWritten.push(`${kind === 'create' ? 'Created' : 'Updated'} ${path}`);
        }
        this.scheduleCheckpoint('inventory starter');
        const invDeps = invcfg.dependencies.map((d) => `${d.name}@${d.version}`).join(', ');
        return `Wired an inventory/stock backend:\n${invWritten.join('\n')}\nAdd the dependencies: ${invDeps}\n\n${invcfg.instructions}`;
      }

      case 'generate_crm': {
        // Breadth recipe (domain vertical) — CRM/lead-pipeline (server/crm/): a real CrmService with a
        // sales-stage STATE-MACHINE + open-pipeline value + an Express router. Pure gen in CrmGenerator.ts.
        const crmcfg = generateCrmIntegration();
        const crmWritten: string[] = [];
        for (const [path, content] of Object.entries(crmcfg.files)) {
          let kind: 'create' | 'modify' = 'create';
          try { await this.actuator.readFile(this.workspaceId, path); kind = 'modify'; } catch { kind = 'create'; }
          await this.actuator.writeFile(this.workspaceId, path, content);
          this.state?.recordFileChange({ path, kind }, agent);
          getWorkspaceMemory(this.workspaceId).indexFile(path, content);
          crmWritten.push(`${kind === 'create' ? 'Created' : 'Updated'} ${path}`);
        }
        this.scheduleCheckpoint('crm starter');
        const crmDeps = crmcfg.dependencies.map((d) => `${d.name}@${d.version}`).join(', ');
        return `Wired a CRM / lead-pipeline backend:\n${crmWritten.join('\n')}\nAdd the dependencies: ${crmDeps}\n\n${crmcfg.instructions}`;
      }

      case 'generate_hospital_erp': {
        // Breadth recipe (domain vertical) — Hospital-ERP / EMR (server/hospital/): a real HospitalService
        // with THREE guarantees — no doctor double-booking (409), RBAC on patient-record writes (403), and an
        // immutable audit log — plus an Express router. Pure gen in HospitalErpGenerator.ts.
        const hospcfg = generateHospitalErpIntegration();
        const hospWritten: string[] = [];
        for (const [path, content] of Object.entries(hospcfg.files)) {
          let kind: 'create' | 'modify' = 'create';
          try { await this.actuator.readFile(this.workspaceId, path); kind = 'modify'; } catch { kind = 'create'; }
          await this.actuator.writeFile(this.workspaceId, path, content);
          this.state?.recordFileChange({ path, kind }, agent);
          getWorkspaceMemory(this.workspaceId).indexFile(path, content);
          hospWritten.push(`${kind === 'create' ? 'Created' : 'Updated'} ${path}`);
        }
        this.scheduleCheckpoint('hospital-erp starter');
        const hospDeps = hospcfg.dependencies.map((d) => `${d.name}@${d.version}`).join(', ');
        return `Wired a Hospital-ERP / EMR backend:\n${hospWritten.join('\n')}\nAdd the dependencies: ${hospDeps}\n\n${hospcfg.instructions}`;
      }

      case 'generate_school_erp': {
        // Breadth recipe (domain vertical) — School / Education-ERP (server/school/): a real SchoolService
        // with THREE guarantees — idempotent attendance, valid grades (0..maxMarks), and an exact fee ledger
        // (balance = invoiced − paid, never negative) — plus an Express router. Pure gen in SchoolErpGenerator.ts.
        const schoolcfg = generateSchoolErpIntegration();
        const schoolWritten: string[] = [];
        for (const [path, content] of Object.entries(schoolcfg.files)) {
          let kind: 'create' | 'modify' = 'create';
          try { await this.actuator.readFile(this.workspaceId, path); kind = 'modify'; } catch { kind = 'create'; }
          await this.actuator.writeFile(this.workspaceId, path, content);
          this.state?.recordFileChange({ path, kind }, agent);
          getWorkspaceMemory(this.workspaceId).indexFile(path, content);
          schoolWritten.push(`${kind === 'create' ? 'Created' : 'Updated'} ${path}`);
        }
        this.scheduleCheckpoint('school-erp starter');
        const schoolDeps = schoolcfg.dependencies.map((d) => `${d.name}@${d.version}`).join(', ');
        return `Wired a School / Education-ERP backend:\n${schoolWritten.join('\n')}\nAdd the dependencies: ${schoolDeps}\n\n${schoolcfg.instructions}`;
      }

      case 'generate_courier': {
        // Breadth recipe (domain vertical) — Courier / Logistics (server/courier/): a real CourierService
        // with a shipment STATE-MACHINE (invalid jumps → 409), append-only tracking history and unique
        // tracking numbers, plus an Express router. Pure gen in CourierGenerator.ts.
        const courriercfg = generateCourierIntegration();
        const courierWritten: string[] = [];
        for (const [path, content] of Object.entries(courriercfg.files)) {
          let kind: 'create' | 'modify' = 'create';
          try { await this.actuator.readFile(this.workspaceId, path); kind = 'modify'; } catch { kind = 'create'; }
          await this.actuator.writeFile(this.workspaceId, path, content);
          this.state?.recordFileChange({ path, kind }, agent);
          getWorkspaceMemory(this.workspaceId).indexFile(path, content);
          courierWritten.push(`${kind === 'create' ? 'Created' : 'Updated'} ${path}`);
        }
        this.scheduleCheckpoint('courier starter');
        const courierDeps = courriercfg.dependencies.map((d) => `${d.name}@${d.version}`).join(', ');
        return `Wired a Courier / Logistics backend:\n${courierWritten.join('\n')}\nAdd the dependencies: ${courierDeps}\n\n${courriercfg.instructions}`;
      }

      case 'generate_restaurant_pos': {
        // Breadth recipe (domain vertical) — Restaurant / POS (server/restaurant/): a real RestaurantService
        // with a table STATE-MACHINE + KOT order lifecycle (invalid jumps → 409) + an EXACT GST bill, plus an
        // Express router. Pure gen in RestaurantPosGenerator.ts.
        const restcfg = generateRestaurantPosIntegration();
        const restWritten: string[] = [];
        for (const [path, content] of Object.entries(restcfg.files)) {
          let kind: 'create' | 'modify' = 'create';
          try { await this.actuator.readFile(this.workspaceId, path); kind = 'modify'; } catch { kind = 'create'; }
          await this.actuator.writeFile(this.workspaceId, path, content);
          this.state?.recordFileChange({ path, kind }, agent);
          getWorkspaceMemory(this.workspaceId).indexFile(path, content);
          restWritten.push(`${kind === 'create' ? 'Created' : 'Updated'} ${path}`);
        }
        this.scheduleCheckpoint('restaurant-pos starter');
        const restDeps = restcfg.dependencies.map((d) => `${d.name}@${d.version}`).join(', ');
        return `Wired a Restaurant / POS backend:\n${restWritten.join('\n')}\nAdd the dependencies: ${restDeps}\n\n${restcfg.instructions}`;
      }

      case 'generate_real_estate': {
        // Breadth recipe (domain vertical) — Real-estate / property portal (server/realestate/): a real
        // RealEstateService with a listing STATE-MACHINE (invalid jumps → 409) + append-only price history +
        // on-market-only inquiries, plus an Express router. Pure gen in RealEstateGenerator.ts.
        const recfg = generateRealEstateIntegration();
        const reWritten: string[] = [];
        for (const [path, content] of Object.entries(recfg.files)) {
          let kind: 'create' | 'modify' = 'create';
          try { await this.actuator.readFile(this.workspaceId, path); kind = 'modify'; } catch { kind = 'create'; }
          await this.actuator.writeFile(this.workspaceId, path, content);
          this.state?.recordFileChange({ path, kind }, agent);
          getWorkspaceMemory(this.workspaceId).indexFile(path, content);
          reWritten.push(`${kind === 'create' ? 'Created' : 'Updated'} ${path}`);
        }
        this.scheduleCheckpoint('real-estate starter');
        const reDeps = recfg.dependencies.map((d) => `${d.name}@${d.version}`).join(', ');
        return `Wired a Real-estate / property-portal backend:\n${reWritten.join('\n')}\nAdd the dependencies: ${reDeps}\n\n${recfg.instructions}`;
      }

      case 'generate_fitness': {
        // Breadth recipe (domain vertical) — Fitness / gym (server/fitness/): a real FitnessService with a
        // membership validity gate (inactive → 409), deterministic renew/freeze date-math, and idempotent
        // check-ins, plus an Express router. Pure gen in FitnessGenerator.ts.
        const fitcfg = generateFitnessIntegration();
        const fitWritten: string[] = [];
        for (const [path, content] of Object.entries(fitcfg.files)) {
          let kind: 'create' | 'modify' = 'create';
          try { await this.actuator.readFile(this.workspaceId, path); kind = 'modify'; } catch { kind = 'create'; }
          await this.actuator.writeFile(this.workspaceId, path, content);
          this.state?.recordFileChange({ path, kind }, agent);
          getWorkspaceMemory(this.workspaceId).indexFile(path, content);
          fitWritten.push(`${kind === 'create' ? 'Created' : 'Updated'} ${path}`);
        }
        this.scheduleCheckpoint('fitness starter');
        const fitDeps = fitcfg.dependencies.map((d) => `${d.name}@${d.version}`).join(', ');
        return `Wired a Fitness / gym backend:\n${fitWritten.join('\n')}\nAdd the dependencies: ${fitDeps}\n\n${fitcfg.instructions}`;
      }

      case 'generate_pharmacy': {
        // Breadth recipe (domain vertical) — Pharmacy (server/pharmacy/): a real PharmacyService with an
        // expiry gate (409), FEFO dispensing that never oversells (409), and a controlled-substance Rx gate
        // (403), plus an Express router. Pure gen in PharmacyGenerator.ts.
        const phcfg = generatePharmacyIntegration();
        const phWritten: string[] = [];
        for (const [path, content] of Object.entries(phcfg.files)) {
          let kind: 'create' | 'modify' = 'create';
          try { await this.actuator.readFile(this.workspaceId, path); kind = 'modify'; } catch { kind = 'create'; }
          await this.actuator.writeFile(this.workspaceId, path, content);
          this.state?.recordFileChange({ path, kind }, agent);
          getWorkspaceMemory(this.workspaceId).indexFile(path, content);
          phWritten.push(`${kind === 'create' ? 'Created' : 'Updated'} ${path}`);
        }
        this.scheduleCheckpoint('pharmacy starter');
        const phDeps = phcfg.dependencies.map((d) => `${d.name}@${d.version}`).join(', ');
        return `Wired a Pharmacy backend:\n${phWritten.join('\n')}\nAdd the dependencies: ${phDeps}\n\n${phcfg.instructions}`;
      }

      case 'generate_recruitment': {
        // Breadth recipe (domain vertical) — Recruitment / job-board (server/recruitment/): a real
        // RecruitmentService with a hiring-pipeline STATE-MACHINE (invalid jumps → 409), one-application-per-
        // candidate-per-job, and a closed-job guard, plus an Express router. Pure gen in RecruitmentGenerator.ts.
        const rccfg = generateRecruitmentIntegration();
        const rcWritten: string[] = [];
        for (const [path, content] of Object.entries(rccfg.files)) {
          let kind: 'create' | 'modify' = 'create';
          try { await this.actuator.readFile(this.workspaceId, path); kind = 'modify'; } catch { kind = 'create'; }
          await this.actuator.writeFile(this.workspaceId, path, content);
          this.state?.recordFileChange({ path, kind }, agent);
          getWorkspaceMemory(this.workspaceId).indexFile(path, content);
          rcWritten.push(`${kind === 'create' ? 'Created' : 'Updated'} ${path}`);
        }
        this.scheduleCheckpoint('recruitment starter');
        const rcDeps = rccfg.dependencies.map((d) => `${d.name}@${d.version}`).join(', ');
        return `Wired a Recruitment / job-board backend:\n${rcWritten.join('\n')}\nAdd the dependencies: ${rcDeps}\n\n${rccfg.instructions}`;
      }

      case 'generate_invoicing': {
        // Breadth recipe (domain vertical) — Invoicing / billing (server/invoicing/): a real InvoicingService
        // with an invoice STATE-MACHINE (invalid jumps → 409), an exact payment ledger (no overpay → 409,
        // auto-paid at zero), and a DERIVED overdue status, plus an Express router. Pure gen in InvoicingGenerator.ts.
        const invcfg = generateInvoicingIntegration();
        const invWritten: string[] = [];
        for (const [path, content] of Object.entries(invcfg.files)) {
          let kind: 'create' | 'modify' = 'create';
          try { await this.actuator.readFile(this.workspaceId, path); kind = 'modify'; } catch { kind = 'create'; }
          await this.actuator.writeFile(this.workspaceId, path, content);
          this.state?.recordFileChange({ path, kind }, agent);
          getWorkspaceMemory(this.workspaceId).indexFile(path, content);
          invWritten.push(`${kind === 'create' ? 'Created' : 'Updated'} ${path}`);
        }
        this.scheduleCheckpoint('invoicing starter');
        const invDeps = invcfg.dependencies.map((d) => `${d.name}@${d.version}`).join(', ');
        return `Wired an Invoicing / billing backend:\n${invWritten.join('\n')}\nAdd the dependencies: ${invDeps}\n\n${invcfg.instructions}`;
      }

      case 'generate_helpdesk': {
        // Breadth recipe (domain vertical) — Helpdesk / ticketing (server/helpdesk/): a real HelpdeskService
        // with a ticket STATE-MACHINE (invalid jumps → 409), priority-driven SLA breach detection, and an
        // append-only thread, plus an Express router. Pure gen in HelpdeskGenerator.ts.
        const hdcfg = generateHelpdeskIntegration();
        const hdWritten: string[] = [];
        for (const [path, content] of Object.entries(hdcfg.files)) {
          let kind: 'create' | 'modify' = 'create';
          try { await this.actuator.readFile(this.workspaceId, path); kind = 'modify'; } catch { kind = 'create'; }
          await this.actuator.writeFile(this.workspaceId, path, content);
          this.state?.recordFileChange({ path, kind }, agent);
          getWorkspaceMemory(this.workspaceId).indexFile(path, content);
          hdWritten.push(`${kind === 'create' ? 'Created' : 'Updated'} ${path}`);
        }
        this.scheduleCheckpoint('helpdesk starter');
        const hdDeps = hdcfg.dependencies.map((d) => `${d.name}@${d.version}`).join(', ');
        return `Wired a Helpdesk / ticketing backend:\n${hdWritten.join('\n')}\nAdd the dependencies: ${hdDeps}\n\n${hdcfg.instructions}`;
      }

      case 'generate_society': {
        // Breadth recipe (domain vertical) — Housing-society / RWA (server/society/): a real SocietyService
        // with an EXACT maintenance-dues ledger (a payment can never exceed the balance; no negative), a
        // complaint STATE-MACHINE (invalid jumps → 409), and an append-only visitor log + notice board,
        // plus an Express router. Pure gen in SocietyGenerator.ts.
        const socCfg = generateSocietyIntegration();
        const socWritten: string[] = [];
        for (const [path, content] of Object.entries(socCfg.files)) {
          let kind: 'create' | 'modify' = 'create';
          try { await this.actuator.readFile(this.workspaceId, path); kind = 'modify'; } catch { kind = 'create'; }
          await this.actuator.writeFile(this.workspaceId, path, content);
          this.state?.recordFileChange({ path, kind }, agent);
          getWorkspaceMemory(this.workspaceId).indexFile(path, content);
          socWritten.push(`${kind === 'create' ? 'Created' : 'Updated'} ${path}`);
        }
        this.scheduleCheckpoint('society starter');
        const socDeps = socCfg.dependencies.map((d) => `${d.name}@${d.version}`).join(', ');
        return `Wired a housing-society / RWA backend:\n${socWritten.join('\n')}\nAdd the dependencies: ${socDeps}\n\n${socCfg.instructions}`;
      }

      case 'generate_ngo': {
        // Breadth recipe (domain vertical) — NGO / donations (server/ngo/): a real NgoService with GAPLESS,
        // unique 80G-style receipt numbers per Indian financial year, campaign totals DERIVED from
        // donations (a closed campaign takes none), and an append-only ledger. Pure gen in NgoGenerator.ts.
        const ngoCfg = generateNgoIntegration();
        const ngoWritten: string[] = [];
        for (const [path, content] of Object.entries(ngoCfg.files)) {
          let kind: 'create' | 'modify' = 'create';
          try { await this.actuator.readFile(this.workspaceId, path); kind = 'modify'; } catch { kind = 'create'; }
          await this.actuator.writeFile(this.workspaceId, path, content);
          this.state?.recordFileChange({ path, kind }, agent);
          getWorkspaceMemory(this.workspaceId).indexFile(path, content);
          ngoWritten.push(`${kind === 'create' ? 'Created' : 'Updated'} ${path}`);
        }
        this.scheduleCheckpoint('ngo starter');
        const ngoDeps = ngoCfg.dependencies.map((d) => `${d.name}@${d.version}`).join(', ');
        return `Wired an NGO / donation backend:\n${ngoWritten.join('\n')}\nAdd the dependencies: ${ngoDeps}\n\n${ngoCfg.instructions}`;
      }

      case 'generate_field_service': {
        // Breadth recipe (domain vertical) — Field-service / dispatch (server/fieldservice/): a real
        // FieldServiceService with a job STATE-MACHINE (assigned only via assign()), a ONE-ACTIVE-JOB-per-
        // technician guarantee (busy assign → 409), and an append-only history. Pure gen in FieldServiceGenerator.ts.
        const fsCfg = generateFieldServiceIntegration();
        const fsWritten: string[] = [];
        for (const [path, content] of Object.entries(fsCfg.files)) {
          let kind: 'create' | 'modify' = 'create';
          try { await this.actuator.readFile(this.workspaceId, path); kind = 'modify'; } catch { kind = 'create'; }
          await this.actuator.writeFile(this.workspaceId, path, content);
          this.state?.recordFileChange({ path, kind }, agent);
          getWorkspaceMemory(this.workspaceId).indexFile(path, content);
          fsWritten.push(`${kind === 'create' ? 'Created' : 'Updated'} ${path}`);
        }
        this.scheduleCheckpoint('field-service starter');
        const fsDeps = fsCfg.dependencies.map((d) => `${d.name}@${d.version}`).join(', ');
        return `Wired a field-service / dispatch backend:\n${fsWritten.join('\n')}\nAdd the dependencies: ${fsDeps}\n\n${fsCfg.instructions}`;
      }

      case 'manage_dependency': {
        // Add / remove / list a package in the project's package.json (ROADMAP §8C / minor 30). All the
        // logic that can go wrong — a bad name reaching the manifest, malformed package.json, a duplicate
        // across sections — lives in the pure, unit-tested packageEdit.ts. This only edits the manifest;
        // the existing build/preview `npm install` picks the change up, so nothing is left half-installed.
        const mdAction = typeof input.action === 'string' ? input.action : 'add';
        const mdName = typeof input.name === 'string' ? input.name : '';
        const mdVersion = typeof input.version === 'string' ? input.version : '';
        let mdPkg: string;
        try { mdPkg = await this.actuator.readFile(this.workspaceId, 'package.json'); }
        catch { return 'manage_dependency: this project has no package.json yet — build the app first.'; }
        if (mdAction === 'list') {
          const deps = listDependencies(mdPkg);
          return deps.length
            ? `Dependencies (${deps.length}):\n${deps.map((d) => `  ${d.name}@${d.version} (${d.section})`).join('\n')}`
            : 'No dependencies are declared in package.json yet.';
        }
        if (mdAction !== 'add' && mdAction !== 'remove') {
          refuse('manage_dependency: action must be "add", "remove" or "list".');
        }
        const mdResult = mdAction === 'remove' ? removeOneDependency(mdPkg, mdName) : addDependency(mdPkg, mdName, mdVersion);
        if (!mdResult.ok) return `manage_dependency: ${mdResult.message}`;
        if (mdResult.changed) {
          const wrote = await this.guardedWrite('package.json', mdResult.text, { agent, source: 'manage_dependency', allowOverwrite: true });
          this.state?.recordFileChange({ path: 'package.json', kind: 'modify' }, agent);
          getWorkspaceMemory(this.workspaceId).indexFile('package.json', wrote.content);
          this.scheduleCheckpoint(`${mdAction} dependency ${mdName}`);
        }
        return mdResult.note;
      }

      case 'generate_events': {
        // Breadth recipe (domain vertical) — events/RSVP (server/events/): a real EventService with CAPACITY
        // enforcement + a waitlist (auto-promote on cancel) + an Express router. Pure gen in EventsGenerator.ts.
        const evcfg = generateEventsIntegration();
        const evWritten: string[] = [];
        for (const [path, content] of Object.entries(evcfg.files)) {
          let kind: 'create' | 'modify' = 'create';
          try { await this.actuator.readFile(this.workspaceId, path); kind = 'modify'; } catch { kind = 'create'; }
          await this.actuator.writeFile(this.workspaceId, path, content);
          this.state?.recordFileChange({ path, kind }, agent);
          getWorkspaceMemory(this.workspaceId).indexFile(path, content);
          evWritten.push(`${kind === 'create' ? 'Created' : 'Updated'} ${path}`);
        }
        this.scheduleCheckpoint('events starter');
        const evDeps = evcfg.dependencies.map((d) => `${d.name}@${d.version}`).join(', ');
        return `Wired an events/RSVP backend:\n${evWritten.join('\n')}\nAdd the dependencies: ${evDeps}\n\n${evcfg.instructions}`;
      }

      case 'generate_subscriptions': {
        // Breadth recipe (domain vertical) — subscriptions/recurring billing (server/subscriptions/): a real
        // SubscriptionService with a lifecycle STATE-MACHINE + renewal-date math + an Express router. Pure gen
        // in SubscriptionGenerator.ts.
        const subcfg = generateSubscriptionIntegration();
        const subWritten: string[] = [];
        for (const [path, content] of Object.entries(subcfg.files)) {
          let kind: 'create' | 'modify' = 'create';
          try { await this.actuator.readFile(this.workspaceId, path); kind = 'modify'; } catch { kind = 'create'; }
          await this.actuator.writeFile(this.workspaceId, path, content);
          this.state?.recordFileChange({ path, kind }, agent);
          getWorkspaceMemory(this.workspaceId).indexFile(path, content);
          subWritten.push(`${kind === 'create' ? 'Created' : 'Updated'} ${path}`);
        }
        this.scheduleCheckpoint('subscriptions starter');
        const subDeps = subcfg.dependencies.map((d) => `${d.name}@${d.version}`).join(', ');
        return `Wired a subscriptions / recurring-billing backend:\n${subWritten.join('\n')}\nAdd the dependencies: ${subDeps}\n\n${subcfg.instructions}`;
      }

      case 'generate_polls': {
        // Breadth recipe (domain vertical) — polls/surveys (server/polls/): a real PollService with VOTE
        // INTEGRITY (one vote per voter) + tally + an Express router. Pure gen in PollsGenerator.ts.
        const plcfg = generatePollsIntegration();
        const plWritten: string[] = [];
        for (const [path, content] of Object.entries(plcfg.files)) {
          let kind: 'create' | 'modify' = 'create';
          try { await this.actuator.readFile(this.workspaceId, path); kind = 'modify'; } catch { kind = 'create'; }
          await this.actuator.writeFile(this.workspaceId, path, content);
          this.state?.recordFileChange({ path, kind }, agent);
          getWorkspaceMemory(this.workspaceId).indexFile(path, content);
          plWritten.push(`${kind === 'create' ? 'Created' : 'Updated'} ${path}`);
        }
        this.scheduleCheckpoint('polls starter');
        const plDeps = plcfg.dependencies.map((d) => `${d.name}@${d.version}`).join(', ');
        return `Wired a polls/surveys backend:\n${plWritten.join('\n')}\nAdd the dependencies: ${plDeps}\n\n${plcfg.instructions}`;
      }

      case 'generate_blog': {
        // Breadth recipe (domain vertical) — blog/CMS (server/blog/): a real BlogService with a publish
        // STATE-MACHINE (draft↔published↔archived) + UNIQUE-slug generation + an Express router. Pure gen
        // in BlogGenerator.ts.
        const blogcfg = generateBlogIntegration();
        const blogWritten: string[] = [];
        for (const [path, content] of Object.entries(blogcfg.files)) {
          let kind: 'create' | 'modify' = 'create';
          try { await this.actuator.readFile(this.workspaceId, path); kind = 'modify'; } catch { kind = 'create'; }
          await this.actuator.writeFile(this.workspaceId, path, content);
          this.state?.recordFileChange({ path, kind }, agent);
          getWorkspaceMemory(this.workspaceId).indexFile(path, content);
          blogWritten.push(`${kind === 'create' ? 'Created' : 'Updated'} ${path}`);
        }
        this.scheduleCheckpoint('blog starter');
        const blogDeps = blogcfg.dependencies.map((d) => `${d.name}@${d.version}`).join(', ');
        return `Wired a blog/CMS backend:\n${blogWritten.join('\n')}\nAdd the dependencies: ${blogDeps}\n\n${blogcfg.instructions}`;
      }

      case 'generate_reviews': {
        // Breadth recipe (domain vertical) — reviews/ratings (server/reviews/): a real ReviewService with
        // RATING INTEGRITY (1..5 bounds, one review per (item,user), exact aggregate) + an Express router.
        // Pure gen in ReviewsGenerator.ts.
        const revcfg = generateReviewsIntegration();
        const revWritten: string[] = [];
        for (const [path, content] of Object.entries(revcfg.files)) {
          let kind: 'create' | 'modify' = 'create';
          try { await this.actuator.readFile(this.workspaceId, path); kind = 'modify'; } catch { kind = 'create'; }
          await this.actuator.writeFile(this.workspaceId, path, content);
          this.state?.recordFileChange({ path, kind }, agent);
          getWorkspaceMemory(this.workspaceId).indexFile(path, content);
          revWritten.push(`${kind === 'create' ? 'Created' : 'Updated'} ${path}`);
        }
        this.scheduleCheckpoint('reviews starter');
        const revDeps = revcfg.dependencies.map((d) => `${d.name}@${d.version}`).join(', ');
        return `Wired a reviews/ratings backend:\n${revWritten.join('\n')}\nAdd the dependencies: ${revDeps}\n\n${revcfg.instructions}`;
      }

      case 'generate_loyalty': {
        // Breadth recipe (domain vertical) — loyalty/points-wallet (server/loyalty/): a real LoyaltyService
        // with LEDGER INTEGRITY (balance = sum(earned) − sum(redeemed), never negative; no overdraft) + an
        // Express router. Pure gen in LoyaltyGenerator.ts.
        const loycfg = generateLoyaltyIntegration();
        const loyWritten: string[] = [];
        for (const [path, content] of Object.entries(loycfg.files)) {
          let kind: 'create' | 'modify' = 'create';
          try { await this.actuator.readFile(this.workspaceId, path); kind = 'modify'; } catch { kind = 'create'; }
          await this.actuator.writeFile(this.workspaceId, path, content);
          this.state?.recordFileChange({ path, kind }, agent);
          getWorkspaceMemory(this.workspaceId).indexFile(path, content);
          loyWritten.push(`${kind === 'create' ? 'Created' : 'Updated'} ${path}`);
        }
        this.scheduleCheckpoint('loyalty starter');
        const loyDeps = loycfg.dependencies.map((d) => `${d.name}@${d.version}`).join(', ');
        return `Wired a loyalty/points-wallet backend:\n${loyWritten.join('\n')}\nAdd the dependencies: ${loyDeps}\n\n${loycfg.instructions}`;
      }

      case 'generate_referrals': {
        // Breadth recipe (growth vertical) — referral/invite (server/referrals/): a real ReferralService with
        // ATTRIBUTION INTEGRITY (unique code, refer-once, no self-referral, credit-once) + an Express router.
        // Pure gen in ReferralsGenerator.ts.
        const refcfg = generateReferralsIntegration();
        const refWritten: string[] = [];
        for (const [path, content] of Object.entries(refcfg.files)) {
          let kind: 'create' | 'modify' = 'create';
          try { await this.actuator.readFile(this.workspaceId, path); kind = 'modify'; } catch { kind = 'create'; }
          await this.actuator.writeFile(this.workspaceId, path, content);
          this.state?.recordFileChange({ path, kind }, agent);
          getWorkspaceMemory(this.workspaceId).indexFile(path, content);
          refWritten.push(`${kind === 'create' ? 'Created' : 'Updated'} ${path}`);
        }
        this.scheduleCheckpoint('referrals starter');
        const refDeps = refcfg.dependencies.map((d) => `${d.name}@${d.version}`).join(', ');
        return `Wired a referral/invite backend:\n${refWritten.join('\n')}\nAdd the dependencies: ${refDeps}\n\n${refcfg.instructions}`;
      }

      case 'generate_comments': {
        // Breadth recipe (domain vertical) — threaded comments (server/comments/): a real CommentService with
        // THREAD INTEGRITY (reply needs an existing parent, computed depth, soft-delete keeps children) + an
        // Express router. Pure gen in CommentsGenerator.ts.
        const cmtcfg = generateCommentsIntegration();
        const cmtWritten: string[] = [];
        for (const [path, content] of Object.entries(cmtcfg.files)) {
          let kind: 'create' | 'modify' = 'create';
          try { await this.actuator.readFile(this.workspaceId, path); kind = 'modify'; } catch { kind = 'create'; }
          await this.actuator.writeFile(this.workspaceId, path, content);
          this.state?.recordFileChange({ path, kind }, agent);
          getWorkspaceMemory(this.workspaceId).indexFile(path, content);
          cmtWritten.push(`${kind === 'create' ? 'Created' : 'Updated'} ${path}`);
        }
        this.scheduleCheckpoint('comments starter');
        const cmtDeps = cmtcfg.dependencies.map((d) => `${d.name}@${d.version}`).join(', ');
        return `Wired a threaded-comments backend:\n${cmtWritten.join('\n')}\nAdd the dependencies: ${cmtDeps}\n\n${cmtcfg.instructions}`;
      }

      case 'generate_messaging': {
        // Breadth recipe (domain vertical) — direct messaging (server/messaging/): a real MessagingService with
        // CONVERSATION INTEGRITY (canonical participant pairing, exact unread, monotonic read cursor) + an
        // Express router. Pure gen in MessagingGenerator.ts.
        const msgcfg = generateMessagingIntegration();
        const msgWritten: string[] = [];
        for (const [path, content] of Object.entries(msgcfg.files)) {
          let kind: 'create' | 'modify' = 'create';
          try { await this.actuator.readFile(this.workspaceId, path); kind = 'modify'; } catch { kind = 'create'; }
          await this.actuator.writeFile(this.workspaceId, path, content);
          this.state?.recordFileChange({ path, kind }, agent);
          getWorkspaceMemory(this.workspaceId).indexFile(path, content);
          msgWritten.push(`${kind === 'create' ? 'Created' : 'Updated'} ${path}`);
        }
        this.scheduleCheckpoint('messaging starter');
        const msgDeps = msgcfg.dependencies.map((d) => `${d.name}@${d.version}`).join(', ');
        return `Wired a direct-messaging backend:\n${msgWritten.join('\n')}\nAdd the dependencies: ${msgDeps}\n\n${msgcfg.instructions}`;
      }

      case 'generate_listings': {
        // Breadth recipe (domain vertical) — marketplace listings (server/listings/): a real ListingService with
        // SALE INTEGRITY (lifecycle draft→active→sold/removed, sell-once, no self-purchase) + an Express router.
        // Pure gen in ListingsGenerator.ts.
        const lstcfg = generateListingsIntegration();
        const lstWritten: string[] = [];
        for (const [path, content] of Object.entries(lstcfg.files)) {
          let kind: 'create' | 'modify' = 'create';
          try { await this.actuator.readFile(this.workspaceId, path); kind = 'modify'; } catch { kind = 'create'; }
          await this.actuator.writeFile(this.workspaceId, path, content);
          this.state?.recordFileChange({ path, kind }, agent);
          getWorkspaceMemory(this.workspaceId).indexFile(path, content);
          lstWritten.push(`${kind === 'create' ? 'Created' : 'Updated'} ${path}`);
        }
        this.scheduleCheckpoint('listings starter');
        const lstDeps = lstcfg.dependencies.map((d) => `${d.name}@${d.version}`).join(', ');
        return `Wired a marketplace-listings backend:\n${lstWritten.join('\n')}\nAdd the dependencies: ${lstDeps}\n\n${lstcfg.instructions}`;
      }

      case 'generate_job_board': {
        // Breadth recipe (domain vertical) — job board / applicant tracking (server/jobboard/): a real
        // JobBoardService with APPLICATION INTEGRITY (apply-once per candidate/job + hiring state-machine) + an
        // Express router. Pure gen in JobBoardGenerator.ts.
        const jbcfg = generateJobBoardIntegration();
        const jbWritten: string[] = [];
        for (const [path, content] of Object.entries(jbcfg.files)) {
          let kind: 'create' | 'modify' = 'create';
          try { await this.actuator.readFile(this.workspaceId, path); kind = 'modify'; } catch { kind = 'create'; }
          await this.actuator.writeFile(this.workspaceId, path, content);
          this.state?.recordFileChange({ path, kind }, agent);
          getWorkspaceMemory(this.workspaceId).indexFile(path, content);
          jbWritten.push(`${kind === 'create' ? 'Created' : 'Updated'} ${path}`);
        }
        this.scheduleCheckpoint('job board starter');
        const jbDeps = jbcfg.dependencies.map((d) => `${d.name}@${d.version}`).join(', ');
        return `Wired a job-board / applicant-tracking backend:\n${jbWritten.join('\n')}\nAdd the dependencies: ${jbDeps}\n\n${jbcfg.instructions}`;
      }

      case 'generate_wishlist': {
        // Breadth recipe (domain vertical) — wishlist / favorites / likes (server/favorites/): a real
        // FavoritesService with IDEMPOTENT MEMBERSHIP (favorite-once + exact count) + an Express router.
        // Pure gen in WishlistGenerator.ts.
        const wlcfg = generateWishlistIntegration();
        const wlWritten: string[] = [];
        for (const [path, content] of Object.entries(wlcfg.files)) {
          let kind: 'create' | 'modify' = 'create';
          try { await this.actuator.readFile(this.workspaceId, path); kind = 'modify'; } catch { kind = 'create'; }
          await this.actuator.writeFile(this.workspaceId, path, content);
          this.state?.recordFileChange({ path, kind }, agent);
          getWorkspaceMemory(this.workspaceId).indexFile(path, content);
          wlWritten.push(`${kind === 'create' ? 'Created' : 'Updated'} ${path}`);
        }
        this.scheduleCheckpoint('wishlist starter');
        const wlDeps = wlcfg.dependencies.map((d) => `${d.name}@${d.version}`).join(', ');
        return `Wired a wishlist/favorites backend:\n${wlWritten.join('\n')}\nAdd the dependencies: ${wlDeps}\n\n${wlcfg.instructions}`;
      }

      case 'generate_addresses': {
        // Breadth recipe (domain vertical) — address book (server/addresses/): a real AddressBook with the
        // AT-MOST-ONE-DEFAULT invariant (first=default, setDefault unsets previous, delete-default promotes) +
        // an Express router. Pure gen in AddressesGenerator.ts.
        const adcfg = generateAddressesIntegration();
        const adWritten: string[] = [];
        for (const [path, content] of Object.entries(adcfg.files)) {
          let kind: 'create' | 'modify' = 'create';
          try { await this.actuator.readFile(this.workspaceId, path); kind = 'modify'; } catch { kind = 'create'; }
          await this.actuator.writeFile(this.workspaceId, path, content);
          this.state?.recordFileChange({ path, kind }, agent);
          getWorkspaceMemory(this.workspaceId).indexFile(path, content);
          adWritten.push(`${kind === 'create' ? 'Created' : 'Updated'} ${path}`);
        }
        this.scheduleCheckpoint('addresses starter');
        const adDeps = adcfg.dependencies.map((d) => `${d.name}@${d.version}`).join(', ');
        return `Wired an address-book backend:\n${adWritten.join('\n')}\nAdd the dependencies: ${adDeps}\n\n${adcfg.instructions}`;
      }

      case 'generate_coupons': {
        // Breadth recipe (domain vertical) — coupons / discount codes (server/coupons/): a real CouponService
        // with REDEMPTION INTEGRITY (total + per-user caps, expiry/active/min-order, percent/fixed discount
        // math) + an Express router. Pure gen in CouponsGenerator.ts.
        const cpcfg = generateCouponsIntegration();
        const cpWritten: string[] = [];
        for (const [path, content] of Object.entries(cpcfg.files)) {
          let kind: 'create' | 'modify' = 'create';
          try { await this.actuator.readFile(this.workspaceId, path); kind = 'modify'; } catch { kind = 'create'; }
          await this.actuator.writeFile(this.workspaceId, path, content);
          this.state?.recordFileChange({ path, kind }, agent);
          getWorkspaceMemory(this.workspaceId).indexFile(path, content);
          cpWritten.push(`${kind === 'create' ? 'Created' : 'Updated'} ${path}`);
        }
        this.scheduleCheckpoint('coupons starter');
        const cpDeps = cpcfg.dependencies.map((d) => `${d.name}@${d.version}`).join(', ');
        return `Wired a coupons/discount-codes backend:\n${cpWritten.join('\n')}\nAdd the dependencies: ${cpDeps}\n\n${cpcfg.instructions}`;
      }

      case 'generate_kanban': {
        // Breadth recipe (domain vertical) — kanban board (server/kanban/): a real KanbanService with BOARD
        // INTEGRITY (contiguous card ordering + per-column WIP limit) + an Express router. Pure gen in
        // KanbanGenerator.ts.
        const kbcfg = generateKanbanIntegration();
        const kbWritten: string[] = [];
        for (const [path, content] of Object.entries(kbcfg.files)) {
          let kind: 'create' | 'modify' = 'create';
          try { await this.actuator.readFile(this.workspaceId, path); kind = 'modify'; } catch { kind = 'create'; }
          await this.actuator.writeFile(this.workspaceId, path, content);
          this.state?.recordFileChange({ path, kind }, agent);
          getWorkspaceMemory(this.workspaceId).indexFile(path, content);
          kbWritten.push(`${kind === 'create' ? 'Created' : 'Updated'} ${path}`);
        }
        this.scheduleCheckpoint('kanban starter');
        const kbDeps = kbcfg.dependencies.map((d) => `${d.name}@${d.version}`).join(', ');
        return `Wired a kanban board backend:\n${kbWritten.join('\n')}\nAdd the dependencies: ${kbDeps}\n\n${kbcfg.instructions}`;
      }

      case 'generate_timesheet': {
        // Breadth recipe (domain vertical) — time tracking (server/timesheet/): a real Timesheet with SESSION
        // INTEGRITY (at most one open entry per user + exact duration) + an Express router. Pure gen in
        // TimesheetGenerator.ts.
        const tscfg = generateTimesheetIntegration();
        const tsWritten: string[] = [];
        for (const [path, content] of Object.entries(tscfg.files)) {
          let kind: 'create' | 'modify' = 'create';
          try { await this.actuator.readFile(this.workspaceId, path); kind = 'modify'; } catch { kind = 'create'; }
          await this.actuator.writeFile(this.workspaceId, path, content);
          this.state?.recordFileChange({ path, kind }, agent);
          getWorkspaceMemory(this.workspaceId).indexFile(path, content);
          tsWritten.push(`${kind === 'create' ? 'Created' : 'Updated'} ${path}`);
        }
        this.scheduleCheckpoint('timesheet starter');
        const tsDeps = tscfg.dependencies.map((d) => `${d.name}@${d.version}`).join(', ');
        return `Wired a time-tracking backend:\n${tsWritten.join('\n')}\nAdd the dependencies: ${tsDeps}\n\n${tscfg.instructions}`;
      }

      case 'generate_leaderboard': {
        // Breadth recipe (domain vertical) — leaderboard / rankings (server/leaderboard/): a real
        // LeaderboardService with RANK INTEGRITY (best-kept score + deterministic earlier-achiever tie-break) +
        // an Express router. Pure gen in LeaderboardGenerator.ts.
        const lbcfg = generateLeaderboardIntegration();
        const lbWritten: string[] = [];
        for (const [path, content] of Object.entries(lbcfg.files)) {
          let kind: 'create' | 'modify' = 'create';
          try { await this.actuator.readFile(this.workspaceId, path); kind = 'modify'; } catch { kind = 'create'; }
          await this.actuator.writeFile(this.workspaceId, path, content);
          this.state?.recordFileChange({ path, kind }, agent);
          getWorkspaceMemory(this.workspaceId).indexFile(path, content);
          lbWritten.push(`${kind === 'create' ? 'Created' : 'Updated'} ${path}`);
        }
        this.scheduleCheckpoint('leaderboard starter');
        const lbDeps = lbcfg.dependencies.map((d) => `${d.name}@${d.version}`).join(', ');
        return `Wired a leaderboard backend:\n${lbWritten.join('\n')}\nAdd the dependencies: ${lbDeps}\n\n${lbcfg.instructions}`;
      }

      case 'generate_waitlist': {
        // Breadth recipe (domain vertical) — launch waitlist (server/waitlist/): a real Waitlist with QUEUE
        // INTEGRITY (email dedup + FIFO position + invite-front-N-in-order) + an Express router. Pure gen in
        // WaitlistGenerator.ts.
        const wtcfg = generateWaitlistIntegration();
        const wtWritten: string[] = [];
        for (const [path, content] of Object.entries(wtcfg.files)) {
          let kind: 'create' | 'modify' = 'create';
          try { await this.actuator.readFile(this.workspaceId, path); kind = 'modify'; } catch { kind = 'create'; }
          await this.actuator.writeFile(this.workspaceId, path, content);
          this.state?.recordFileChange({ path, kind }, agent);
          getWorkspaceMemory(this.workspaceId).indexFile(path, content);
          wtWritten.push(`${kind === 'create' ? 'Created' : 'Updated'} ${path}`);
        }
        this.scheduleCheckpoint('waitlist starter');
        const wtDeps = wtcfg.dependencies.map((d) => `${d.name}@${d.version}`).join(', ');
        return `Wired a launch-waitlist backend:\n${wtWritten.join('\n')}\nAdd the dependencies: ${wtDeps}\n\n${wtcfg.instructions}`;
      }

      case 'generate_tags': {
        // Breadth recipe (domain vertical) — tags / taxonomy (server/tags/): a real TagService with TAG
        // INTEGRITY (canonical dedup + idempotent attach + rename-cascade/merge + exact counts) + an Express
        // router. Pure gen in TagsGenerator.ts.
        const tgcfg = generateTagsIntegration();
        const tgWritten: string[] = [];
        for (const [path, content] of Object.entries(tgcfg.files)) {
          let kind: 'create' | 'modify' = 'create';
          try { await this.actuator.readFile(this.workspaceId, path); kind = 'modify'; } catch { kind = 'create'; }
          await this.actuator.writeFile(this.workspaceId, path, content);
          this.state?.recordFileChange({ path, kind }, agent);
          getWorkspaceMemory(this.workspaceId).indexFile(path, content);
          tgWritten.push(`${kind === 'create' ? 'Created' : 'Updated'} ${path}`);
        }
        this.scheduleCheckpoint('tags starter');
        const tgDeps = tgcfg.dependencies.map((d) => `${d.name}@${d.version}`).join(', ');
        return `Wired a tags/taxonomy backend:\n${tgWritten.join('\n')}\nAdd the dependencies: ${tgDeps}\n\n${tgcfg.instructions}`;
      }

      case 'generate_experiments': {
        // Breadth recipe (domain vertical) — A/B testing (server/experiments/): a real ExperimentService with
        // DETERMINISTIC STICKY ASSIGNMENT (pure hash bucketing + weighted variants + exposure counts) + an
        // Express router. Pure gen in ExperimentsGenerator.ts.
        const excfg = generateExperimentsIntegration();
        const exWritten: string[] = [];
        for (const [path, content] of Object.entries(excfg.files)) {
          let kind: 'create' | 'modify' = 'create';
          try { await this.actuator.readFile(this.workspaceId, path); kind = 'modify'; } catch { kind = 'create'; }
          await this.actuator.writeFile(this.workspaceId, path, content);
          this.state?.recordFileChange({ path, kind }, agent);
          getWorkspaceMemory(this.workspaceId).indexFile(path, content);
          exWritten.push(`${kind === 'create' ? 'Created' : 'Updated'} ${path}`);
        }
        this.scheduleCheckpoint('experiments starter');
        const exDeps = excfg.dependencies.map((d) => `${d.name}@${d.version}`).join(', ');
        return `Wired an A/B testing backend:\n${exWritten.join('\n')}\nAdd the dependencies: ${exDeps}\n\n${excfg.instructions}`;
      }

      case 'generate_short_links': {
        // Breadth recipe (domain vertical) — URL shortener (server/shortlinks/): a real ShortLinkService with
        // LINK INTEGRITY (unique codes + exact click counts + expiry/disable) + an Express router. Pure gen in
        // ShortLinksGenerator.ts.
        const slcfg = generateShortLinksIntegration();
        const slWritten: string[] = [];
        for (const [path, content] of Object.entries(slcfg.files)) {
          let kind: 'create' | 'modify' = 'create';
          try { await this.actuator.readFile(this.workspaceId, path); kind = 'modify'; } catch { kind = 'create'; }
          await this.actuator.writeFile(this.workspaceId, path, content);
          this.state?.recordFileChange({ path, kind }, agent);
          getWorkspaceMemory(this.workspaceId).indexFile(path, content);
          slWritten.push(`${kind === 'create' ? 'Created' : 'Updated'} ${path}`);
        }
        this.scheduleCheckpoint('short links starter');
        const slDeps = slcfg.dependencies.map((d) => `${d.name}@${d.version}`).join(', ');
        return `Wired a URL-shortener backend:\n${slWritten.join('\n')}\nAdd the dependencies: ${slDeps}\n\n${slcfg.instructions}`;
      }

      case 'generate_feedback': {
        // Breadth recipe (domain vertical) — feedback / feature-request board (server/feedback/): a real
        // FeedbackService with VOTE + STATUS INTEGRITY (upvote-once + exact counts + status lifecycle) + an
        // Express router. Pure gen in FeedbackGenerator.ts.
        const fbcfg = generateFeedbackIntegration();
        const fbWritten: string[] = [];
        for (const [path, content] of Object.entries(fbcfg.files)) {
          let kind: 'create' | 'modify' = 'create';
          try { await this.actuator.readFile(this.workspaceId, path); kind = 'modify'; } catch { kind = 'create'; }
          await this.actuator.writeFile(this.workspaceId, path, content);
          this.state?.recordFileChange({ path, kind }, agent);
          getWorkspaceMemory(this.workspaceId).indexFile(path, content);
          fbWritten.push(`${kind === 'create' ? 'Created' : 'Updated'} ${path}`);
        }
        this.scheduleCheckpoint('feedback starter');
        const fbDeps = fbcfg.dependencies.map((d) => `${d.name}@${d.version}`).join(', ');
        return `Wired a feedback board backend:\n${fbWritten.join('\n')}\nAdd the dependencies: ${fbDeps}\n\n${fbcfg.instructions}`;
      }

      case 'generate_consent': {
        // Breadth recipe (domain vertical) — GDPR consent log (server/consent/): a real ConsentService with an
        // APPEND-ONLY event log where hasConsent() is the most-recent grant/withdraw (latest wins) + an Express
        // router. Pure generator in ConsentGenerator.ts.
        const cscfg = generateConsentIntegration();
        const csWritten: string[] = [];
        for (const [path, content] of Object.entries(cscfg.files)) {
          let kind: 'create' | 'modify' = 'create';
          try { await this.actuator.readFile(this.workspaceId, path); kind = 'modify'; } catch { kind = 'create'; }
          await this.actuator.writeFile(this.workspaceId, path, content);
          this.state?.recordFileChange({ path, kind }, agent);
          getWorkspaceMemory(this.workspaceId).indexFile(path, content);
          csWritten.push(`${kind === 'create' ? 'Created' : 'Updated'} ${path}`);
        }
        this.scheduleCheckpoint('consent starter');
        const csDeps = cscfg.dependencies.map((d) => `${d.name}@${d.version}`).join(', ');
        return `Wired a GDPR consent-log backend:\n${csWritten.join('\n')}\nAdd the dependencies: ${csDeps}\n\n${cscfg.instructions}`;
      }

      case 'generate_consent_banner': {
        // ROADMAP §13 4.4 — the DPDP (India) + GDPR consent BANNER (public/consent-banner.js): nothing non-essential
        // loads before consent, no pre-ticked boxes, reject = accept prominence, withdraw any time, re-consent on
        // policy version change, English + Hindi. Pure generator in ConsentBannerGenerator.ts (it sanitises every
        // option itself, so a hostile appName cannot break out of the emitted script).
        const cbIn = (input ?? {}) as Record<string, unknown>;
        const cbOpts: ConsentBannerOptions = {
          appName: typeof cbIn.appName === 'string' ? cbIn.appName : undefined,
          policyUrl: typeof cbIn.policyUrl === 'string' ? cbIn.policyUrl : undefined,
          grievanceEmail: typeof cbIn.grievanceEmail === 'string' ? cbIn.grievanceEmail : undefined,
          language: cbIn.language === 'en' || cbIn.language === 'hi' || cbIn.language === 'both' ? cbIn.language : undefined,
          purposes: Array.isArray(cbIn.purposes) ? (cbIn.purposes as ConsentBannerOptions['purposes']) : undefined,
          policyVersion: typeof cbIn.policyVersion === 'string' ? cbIn.policyVersion : undefined,
        };
        const cbcfg = generateConsentBannerIntegration(cbOpts);
        const cbWritten: string[] = [];
        for (const [path, content] of Object.entries(cbcfg.files)) {
          let kind: 'create' | 'modify' = 'create';
          try { await this.actuator.readFile(this.workspaceId, path); kind = 'modify'; } catch { kind = 'create'; }
          await this.actuator.writeFile(this.workspaceId, path, content);
          this.state?.recordFileChange({ path, kind }, agent);
          getWorkspaceMemory(this.workspaceId).indexFile(path, content);
          cbWritten.push(`${kind === 'create' ? 'Created' : 'Updated'} ${path}`);
        }
        this.scheduleCheckpoint('consent banner');
        return `Wired a DPDP + GDPR consent banner:\n${cbWritten.join('\n')}\n\n${cbcfg.instructions}`;
      }

      case 'generate_activity_feed': {
        // Breadth recipe (domain vertical) — activity feed / timeline (server/activity/): a real
        // ActivityFeedService whose core guarantee is STABLE CURSOR PAGINATION (monotonic event ids paged by
        // id < cursor never duplicate or skip as new events append) + an Express router. Pure gen in
        // ActivityFeedGenerator.ts.
        const afcfg = generateActivityFeedIntegration();
        const afWritten: string[] = [];
        for (const [path, content] of Object.entries(afcfg.files)) {
          let kind: 'create' | 'modify' = 'create';
          try { await this.actuator.readFile(this.workspaceId, path); kind = 'modify'; } catch { kind = 'create'; }
          await this.actuator.writeFile(this.workspaceId, path, content);
          this.state?.recordFileChange({ path, kind }, agent);
          getWorkspaceMemory(this.workspaceId).indexFile(path, content);
          afWritten.push(`${kind === 'create' ? 'Created' : 'Updated'} ${path}`);
        }
        this.scheduleCheckpoint('activity feed starter');
        const afDeps = afcfg.dependencies.map((d) => `${d.name}@${d.version}`).join(', ');
        return `Wired an activity-feed backend:\n${afWritten.join('\n')}\nAdd the dependencies: ${afDeps}\n\n${afcfg.instructions}`;
      }

      case 'generate_cart': {
        // Breadth recipe (domain vertical) — shopping cart (server/cart/): a real CartService whose core
        // guarantee is CART INTEGRITY (adding the same product MERGES quantities into one line, and the total
        // is the EXACT sum of unitPrice×qty in integer minor units) + an Express router. Pure gen in
        // CartGenerator.ts.
        const crtcfg = generateCartIntegration();
        const crtWritten: string[] = [];
        for (const [path, content] of Object.entries(crtcfg.files)) {
          let kind: 'create' | 'modify' = 'create';
          try { await this.actuator.readFile(this.workspaceId, path); kind = 'modify'; } catch { kind = 'create'; }
          await this.actuator.writeFile(this.workspaceId, path, content);
          this.state?.recordFileChange({ path, kind }, agent);
          getWorkspaceMemory(this.workspaceId).indexFile(path, content);
          crtWritten.push(`${kind === 'create' ? 'Created' : 'Updated'} ${path}`);
        }
        this.scheduleCheckpoint('cart starter');
        const crtDeps = crtcfg.dependencies.map((d) => `${d.name}@${d.version}`).join(', ');
        return `Wired a shopping-cart backend:\n${crtWritten.join('\n')}\nAdd the dependencies: ${crtDeps}\n\n${crtcfg.instructions}`;
      }

      case 'generate_reactions': {
        // Breadth recipe (domain vertical) — emoji reactions (server/reactions/): a real ReactionService whose
        // core guarantee is REACTION INTEGRITY (an idempotent per-user toggle, at most one emoji per target, so
        // per-emoji counts stay exact) + an Express router. Pure gen in ReactionsGenerator.ts.
        const rxcfg = generateReactionsIntegration();
        const rxWritten: string[] = [];
        for (const [path, content] of Object.entries(rxcfg.files)) {
          let kind: 'create' | 'modify' = 'create';
          try { await this.actuator.readFile(this.workspaceId, path); kind = 'modify'; } catch { kind = 'create'; }
          await this.actuator.writeFile(this.workspaceId, path, content);
          this.state?.recordFileChange({ path, kind }, agent);
          getWorkspaceMemory(this.workspaceId).indexFile(path, content);
          rxWritten.push(`${kind === 'create' ? 'Created' : 'Updated'} ${path}`);
        }
        this.scheduleCheckpoint('reactions starter');
        const rxDeps = rxcfg.dependencies.map((d) => `${d.name}@${d.version}`).join(', ');
        return `Wired an emoji-reactions backend:\n${rxWritten.join('\n')}\nAdd the dependencies: ${rxDeps}\n\n${rxcfg.instructions}`;
      }

      case 'generate_orders': {
        // Breadth recipe (domain vertical) — ecommerce order lifecycle (server/orders/): a real OrderService
        // whose core guarantee is ORDER IMMUTABILITY (a placed order snapshots its items + total; later price
        // changes can't alter it) + a status STATE-MACHINE (placed→paid→shipped→delivered; cancel until ship) +
        // an Express router. Pure gen in OrdersGenerator.ts.
        const orcfg = generateOrdersIntegration();
        const orWritten: string[] = [];
        for (const [path, content] of Object.entries(orcfg.files)) {
          let kind: 'create' | 'modify' = 'create';
          try { await this.actuator.readFile(this.workspaceId, path); kind = 'modify'; } catch { kind = 'create'; }
          await this.actuator.writeFile(this.workspaceId, path, content);
          this.state?.recordFileChange({ path, kind }, agent);
          getWorkspaceMemory(this.workspaceId).indexFile(path, content);
          orWritten.push(`${kind === 'create' ? 'Created' : 'Updated'} ${path}`);
        }
        this.scheduleCheckpoint('orders starter');
        const orDeps = orcfg.dependencies.map((d) => `${d.name}@${d.version}`).join(', ');
        return `Wired an ecommerce orders backend:\n${orWritten.join('\n')}\nAdd the dependencies: ${orDeps}\n\n${orcfg.instructions}`;
      }

      case 'generate_faq': {
        // Breadth recipe (domain vertical) — FAQ / knowledge base (server/faq/): a real FaqService whose core
        // guarantee is the PUBLISH GATE (a draft entry is never returned by the public list/search) + helpfulness
        // voting + category/keyword search + an Express router. Pure gen in FaqGenerator.ts.
        const fqcfg = generateFaqIntegration();
        const fqWritten: string[] = [];
        for (const [path, content] of Object.entries(fqcfg.files)) {
          let kind: 'create' | 'modify' = 'create';
          try { await this.actuator.readFile(this.workspaceId, path); kind = 'modify'; } catch { kind = 'create'; }
          await this.actuator.writeFile(this.workspaceId, path, content);
          this.state?.recordFileChange({ path, kind }, agent);
          getWorkspaceMemory(this.workspaceId).indexFile(path, content);
          fqWritten.push(`${kind === 'create' ? 'Created' : 'Updated'} ${path}`);
        }
        this.scheduleCheckpoint('faq starter');
        const fqDeps = fqcfg.dependencies.map((d) => `${d.name}@${d.version}`).join(', ');
        return `Wired a FAQ / knowledge-base backend:\n${fqWritten.join('\n')}\nAdd the dependencies: ${fqDeps}\n\n${fqcfg.instructions}`;
      }

      case 'generate_quiz': {
        // Breadth recipe (domain vertical) — quiz / assessment (server/quizzes/): a real QuizService whose core
        // guarantee is GRADING INTEGRITY (a submission is scored against the stored key into an EXACT score +
        // pass/fail, and the correct-answer key is never exposed to the taker) + an Express router. Pure gen in
        // QuizGenerator.ts.
        const qzcfg = generateQuizIntegration();
        const qzWritten: string[] = [];
        for (const [path, content] of Object.entries(qzcfg.files)) {
          let kind: 'create' | 'modify' = 'create';
          try { await this.actuator.readFile(this.workspaceId, path); kind = 'modify'; } catch { kind = 'create'; }
          await this.actuator.writeFile(this.workspaceId, path, content);
          this.state?.recordFileChange({ path, kind }, agent);
          getWorkspaceMemory(this.workspaceId).indexFile(path, content);
          qzWritten.push(`${kind === 'create' ? 'Created' : 'Updated'} ${path}`);
        }
        this.scheduleCheckpoint('quiz starter');
        const qzDeps = qzcfg.dependencies.map((d) => `${d.name}@${d.version}`).join(', ');
        return `Wired a quiz / assessment backend:\n${qzWritten.join('\n')}\nAdd the dependencies: ${qzDeps}\n\n${qzcfg.instructions}`;
      }

      case 'generate_availability': {
        // Breadth recipe (domain vertical) — availability / opening hours (server/availability/): a real
        // AvailabilityService whose core guarantee is CORRECT OPEN/CLOSED RESOLUTION (weekly windows + date
        // exceptions + OVERNIGHT spans that cross midnight) + an Express router. Pure gen in
        // AvailabilityGenerator.ts.
        const avcfg = generateAvailabilityIntegration();
        const avWritten: string[] = [];
        for (const [path, content] of Object.entries(avcfg.files)) {
          let kind: 'create' | 'modify' = 'create';
          try { await this.actuator.readFile(this.workspaceId, path); kind = 'modify'; } catch { kind = 'create'; }
          await this.actuator.writeFile(this.workspaceId, path, content);
          this.state?.recordFileChange({ path, kind }, agent);
          getWorkspaceMemory(this.workspaceId).indexFile(path, content);
          avWritten.push(`${kind === 'create' ? 'Created' : 'Updated'} ${path}`);
        }
        this.scheduleCheckpoint('availability starter');
        const avDeps = avcfg.dependencies.map((d) => `${d.name}@${d.version}`).join(', ');
        return `Wired an opening-hours backend:\n${avWritten.join('\n')}\nAdd the dependencies: ${avDeps}\n\n${avcfg.instructions}`;
      }

      case 'generate_announcements': {
        // Breadth recipe (domain vertical) — site announcements/banners (server/announcements/): a real
        // AnnouncementService whose core guarantee is SCHEDULED VISIBILITY + DISMISS-ONCE (a banner is active
        // only inside its [startsAt,endsAt] window, and a user who dismisses it never sees it again) + an
        // Express router. Pure gen in AnnouncementsGenerator.ts.
        const ancfg = generateAnnouncementsIntegration();
        const anWritten: string[] = [];
        for (const [path, content] of Object.entries(ancfg.files)) {
          let kind: 'create' | 'modify' = 'create';
          try { await this.actuator.readFile(this.workspaceId, path); kind = 'modify'; } catch { kind = 'create'; }
          await this.actuator.writeFile(this.workspaceId, path, content);
          this.state?.recordFileChange({ path, kind }, agent);
          getWorkspaceMemory(this.workspaceId).indexFile(path, content);
          anWritten.push(`${kind === 'create' ? 'Created' : 'Updated'} ${path}`);
        }
        this.scheduleCheckpoint('announcements starter');
        const anDeps = ancfg.dependencies.map((d) => `${d.name}@${d.version}`).join(', ');
        return `Wired a site-announcements backend:\n${anWritten.join('\n')}\nAdd the dependencies: ${anDeps}\n\n${ancfg.instructions}`;
      }

      case 'generate_collections': {
        // Breadth recipe (domain vertical) — saved collections/boards (server/collections/): a real
        // CollectionService whose core guarantee is MEMBERSHIP INTEGRITY (an item lives in many collections,
        // idempotent saves, removing from one never affects the others) + an Express router. Pure gen in
        // CollectionsGenerator.ts.
        const clcfg = generateCollectionsIntegration();
        const clWritten: string[] = [];
        for (const [path, content] of Object.entries(clcfg.files)) {
          let kind: 'create' | 'modify' = 'create';
          try { await this.actuator.readFile(this.workspaceId, path); kind = 'modify'; } catch { kind = 'create'; }
          await this.actuator.writeFile(this.workspaceId, path, content);
          this.state?.recordFileChange({ path, kind }, agent);
          getWorkspaceMemory(this.workspaceId).indexFile(path, content);
          clWritten.push(`${kind === 'create' ? 'Created' : 'Updated'} ${path}`);
        }
        this.scheduleCheckpoint('collections starter');
        const clDeps = clcfg.dependencies.map((d) => `${d.name}@${d.version}`).join(', ');
        return `Wired a saved-collections backend:\n${clWritten.join('\n')}\nAdd the dependencies: ${clDeps}\n\n${clcfg.instructions}`;
      }

      case 'generate_contact_form': {
        // Breadth recipe (domain vertical) — contact form (server/contact/): a real ContactService whose core
        // guarantee is VALIDATED CAPTURE + SPAM REJECTION (name/email/message validated, a filled honeypot is
        // dropped as spam, accepted messages have a new→read→archived lifecycle) + an Express router. Pure gen
        // in ContactFormGenerator.ts.
        const cfcfg = generateContactFormIntegration();
        const cfWritten: string[] = [];
        for (const [path, content] of Object.entries(cfcfg.files)) {
          let kind: 'create' | 'modify' = 'create';
          try { await this.actuator.readFile(this.workspaceId, path); kind = 'modify'; } catch { kind = 'create'; }
          await this.actuator.writeFile(this.workspaceId, path, content);
          this.state?.recordFileChange({ path, kind }, agent);
          getWorkspaceMemory(this.workspaceId).indexFile(path, content);
          cfWritten.push(`${kind === 'create' ? 'Created' : 'Updated'} ${path}`);
        }
        this.scheduleCheckpoint('contact form starter');
        const cfDeps = cfcfg.dependencies.map((d) => `${d.name}@${d.version}`).join(', ');
        return `Wired a contact-form backend:\n${cfWritten.join('\n')}\nAdd the dependencies: ${cfDeps}\n\n${cfcfg.instructions}`;
      }

      case 'generate_pageviews': {
        // Breadth recipe (domain vertical) — self-hosted page-view counter (server/pageviews/): a real
        // PageViewService whose core guarantee is UNIQUE-VISITOR DEDUP (total counts every hit; a salted-hash
        // visitor counts unique only once per day; raw IP never stored) + an Express router. Pure gen in
        // PageViewsGenerator.ts.
        const pvcfg = generatePageViewsIntegration();
        const pvWritten: string[] = [];
        for (const [path, content] of Object.entries(pvcfg.files)) {
          let kind: 'create' | 'modify' = 'create';
          try { await this.actuator.readFile(this.workspaceId, path); kind = 'modify'; } catch { kind = 'create'; }
          await this.actuator.writeFile(this.workspaceId, path, content);
          this.state?.recordFileChange({ path, kind }, agent);
          getWorkspaceMemory(this.workspaceId).indexFile(path, content);
          pvWritten.push(`${kind === 'create' ? 'Created' : 'Updated'} ${path}`);
        }
        this.scheduleCheckpoint('pageviews starter');
        const pvDeps = pvcfg.dependencies.map((d) => `${d.name}@${d.version}`).join(', ');
        return `Wired a self-hosted page-view counter:\n${pvWritten.join('\n')}\nAdd the dependencies: ${pvDeps}\n\n${pvcfg.instructions}`;
      }

      case 'generate_gift_cards': {
        // Breadth recipe (domain vertical) — gift cards / store credit (server/giftcards/): a real
        // GiftCardService whose core guarantee is BALANCE INTEGRITY (a monetary balance in integer minor units;
        // redeem debits atomically and can never overdraw; exact remainder) + an Express router. Pure gen in
        // GiftCardsGenerator.ts.
        const gccfg = generateGiftCardsIntegration();
        const gcWritten: string[] = [];
        for (const [path, content] of Object.entries(gccfg.files)) {
          let kind: 'create' | 'modify' = 'create';
          try { await this.actuator.readFile(this.workspaceId, path); kind = 'modify'; } catch { kind = 'create'; }
          await this.actuator.writeFile(this.workspaceId, path, content);
          this.state?.recordFileChange({ path, kind }, agent);
          getWorkspaceMemory(this.workspaceId).indexFile(path, content);
          gcWritten.push(`${kind === 'create' ? 'Created' : 'Updated'} ${path}`);
        }
        this.scheduleCheckpoint('gift cards starter');
        const gcDeps = gccfg.dependencies.map((d) => `${d.name}@${d.version}`).join(', ');
        return `Wired a gift-card / store-credit backend:\n${gcWritten.join('\n')}\nAdd the dependencies: ${gcDeps}\n\n${gccfg.instructions}`;
      }

      case 'generate_teams': {
        // Breadth recipe (domain vertical) — teams / workspaces (server/teams/): a real TeamService whose core
        // guarantee is MEMBERSHIP INTEGRITY (multi-workspace membership with per-workspace roles, single-use
        // invites, a workspace always keeps at least one owner) + an Express router. Pure gen in TeamsGenerator.ts.
        const tmcfg = generateTeamsIntegration();
        const tmWritten: string[] = [];
        for (const [path, content] of Object.entries(tmcfg.files)) {
          let kind: 'create' | 'modify' = 'create';
          try { await this.actuator.readFile(this.workspaceId, path); kind = 'modify'; } catch { kind = 'create'; }
          await this.actuator.writeFile(this.workspaceId, path, content);
          this.state?.recordFileChange({ path, kind }, agent);
          getWorkspaceMemory(this.workspaceId).indexFile(path, content);
          tmWritten.push(`${kind === 'create' ? 'Created' : 'Updated'} ${path}`);
        }
        this.scheduleCheckpoint('teams starter');
        const tmDeps = tmcfg.dependencies.map((d) => `${d.name}@${d.version}`).join(', ');
        return `Wired a teams / workspaces backend:\n${tmWritten.join('\n')}\nAdd the dependencies: ${tmDeps}\n\n${tmcfg.instructions}`;
      }

      case 'generate_status_page': {
        // Breadth recipe (domain vertical) — public status page (server/status/): a real StatusPageService whose
        // core guarantee is DERIVED OVERALL STATUS (worst component status) + an APPEND-ONLY INCIDENT TIMELINE
        // (a resolved incident can't be updated) + an Express router. Pure gen in StatusPageGenerator.ts.
        const spcfg = generateStatusPageIntegration();
        const spWritten: string[] = [];
        for (const [path, content] of Object.entries(spcfg.files)) {
          let kind: 'create' | 'modify' = 'create';
          try { await this.actuator.readFile(this.workspaceId, path); kind = 'modify'; } catch { kind = 'create'; }
          await this.actuator.writeFile(this.workspaceId, path, content);
          this.state?.recordFileChange({ path, kind }, agent);
          getWorkspaceMemory(this.workspaceId).indexFile(path, content);
          spWritten.push(`${kind === 'create' ? 'Created' : 'Updated'} ${path}`);
        }
        this.scheduleCheckpoint('status page starter');
        const spDeps = spcfg.dependencies.map((d) => `${d.name}@${d.version}`).join(', ');
        return `Wired a public status-page backend:\n${spWritten.join('\n')}\nAdd the dependencies: ${spDeps}\n\n${spcfg.instructions}`;
      }

      case 'generate_survey': {
        // Breadth recipe (domain vertical) — multi-question survey (server/surveys/): a real SurveyService whose
        // core guarantee is SCHEMA-VALIDATED RESPONSES + EXACT AGGREGATION (typed questions, invalid responses
        // rejected, per-question tallies) + an Express router. Pure gen in SurveyGenerator.ts.
        const svcfg = generateSurveyIntegration();
        const svWritten: string[] = [];
        for (const [path, content] of Object.entries(svcfg.files)) {
          let kind: 'create' | 'modify' = 'create';
          try { await this.actuator.readFile(this.workspaceId, path); kind = 'modify'; } catch { kind = 'create'; }
          await this.actuator.writeFile(this.workspaceId, path, content);
          this.state?.recordFileChange({ path, kind }, agent);
          getWorkspaceMemory(this.workspaceId).indexFile(path, content);
          svWritten.push(`${kind === 'create' ? 'Created' : 'Updated'} ${path}`);
        }
        this.scheduleCheckpoint('survey starter');
        const svDeps = svcfg.dependencies.map((d) => `${d.name}@${d.version}`).join(', ');
        return `Wired a survey backend:\n${svWritten.join('\n')}\nAdd the dependencies: ${svDeps}\n\n${svcfg.instructions}`;
      }

      case 'generate_support_tickets': {
        // Breadth recipe (domain vertical) — support tickets/helpdesk (server/tickets/): a real TicketService
        // with a status STATE-MACHINE + an Express router. Pure generator in SupportTicketGenerator.ts.
        const tkcfg = generateSupportTicketIntegration();
        const tkWritten: string[] = [];
        for (const [path, content] of Object.entries(tkcfg.files)) {
          let kind: 'create' | 'modify' = 'create';
          try { await this.actuator.readFile(this.workspaceId, path); kind = 'modify'; } catch { kind = 'create'; }
          await this.actuator.writeFile(this.workspaceId, path, content);
          this.state?.recordFileChange({ path, kind }, agent);
          getWorkspaceMemory(this.workspaceId).indexFile(path, content);
          tkWritten.push(`${kind === 'create' ? 'Created' : 'Updated'} ${path}`);
        }
        this.scheduleCheckpoint('support tickets');
        const tkDeps = tkcfg.dependencies.map((d) => `${d.name}@${d.version}`).join(', ');
        return `Wired a support-ticket backend:\n${tkWritten.join('\n')}\nAdd the dependencies: ${tkDeps}\n\n${tkcfg.instructions}`;
      }

      case 'generate_graphql': {
        // Roadmap BUILD-NOW #8 — a real runnable GraphQL API (graphql + graphql-yoga): schema + mountable
        // yoga handler with an example Query/Mutation. Pure generator in GraphqlGenerator.ts. No env keys.
        const gql = generateGraphqlIntegration();
        const gqlWritten: string[] = [];
        for (const [path, content] of Object.entries(gql.files)) {
          let kind: 'create' | 'modify' = 'create';
          try { await this.actuator.readFile(this.workspaceId, path); kind = 'modify'; } catch { kind = 'create'; }
          await this.actuator.writeFile(this.workspaceId, path, content);
          this.state?.recordFileChange({ path, kind }, agent);
          getWorkspaceMemory(this.workspaceId).indexFile(path, content);
          gqlWritten.push(`${kind === 'create' ? 'Created' : 'Updated'} ${path}`);
        }
        this.scheduleCheckpoint('graphql api');
        const gqlDeps = gql.dependencies.map((d) => `${d.name}@${d.version}`).join(', ');
        return `Wired a GraphQL API:\n${gqlWritten.join('\n')}\nAdd the dependencies: ${gqlDeps}\n\n${gql.instructions}`;
      }

      case 'generate_pagination': {
        // U-4 recipe — safe list pagination (server/lib/pagination.ts): parsePagination (clamps limit/page,
        // DoS-safe) + pageMeta. Dependency-free. Pure generator in PaginationGenerator.ts. No env keys.
        const pgcfg = generatePaginationIntegration();
        const pgWritten: string[] = [];
        for (const [path, content] of Object.entries(pgcfg.files)) {
          let kind: 'create' | 'modify' = 'create';
          try { await this.actuator.readFile(this.workspaceId, path); kind = 'modify'; } catch { kind = 'create'; }
          await this.actuator.writeFile(this.workspaceId, path, content);
          this.state?.recordFileChange({ path, kind }, agent);
          getWorkspaceMemory(this.workspaceId).indexFile(path, content);
          pgWritten.push(`${kind === 'create' ? 'Created' : 'Updated'} ${path}`);
        }
        this.scheduleCheckpoint('pagination');
        return `Wired list pagination:\n${pgWritten.join('\n')}\n(No npm dependency needed — plain query clamping + page math.)\n\n${pgcfg.instructions}`;
      }

      case 'generate_rbac': {
        // T1.3 recipe — a dependency-free RBAC layer (Role hierarchy + hasRole + requireRole guard).
        // Pure generator in RbacGenerator.ts; pairs with generate_auth (sets req.user.role) + generate_crud.
        const rbacRec = (input as Record<string, unknown>) || {};
        const rbacRoles = Array.isArray(rbacRec.roles) ? rbacRec.roles.filter((r): r is string => typeof r === 'string') : [];
        if (rbacRoles.length === 0) return 'generate_rbac: pass roles as a non-empty array, highest → lowest (e.g. ["admin","editor","viewer"]).';
        const rbac = generateRbac(rbacRoles);
        const rbacWritten: string[] = [];
        for (const [path, content] of Object.entries(rbac.files)) {
          let kind: 'create' | 'modify' = 'create';
          try { await this.actuator.readFile(this.workspaceId, path); kind = 'modify'; } catch { kind = 'create'; }
          await this.actuator.writeFile(this.workspaceId, path, content);
          this.state?.recordFileChange({ path, kind }, agent);
          getWorkspaceMemory(this.workspaceId).indexFile(path, content);
          rbacWritten.push(`${kind === 'create' ? 'Created' : 'Updated'} ${path}`);
        }
        this.scheduleCheckpoint('rbac');
        return `Wired RBAC:\n${rbacWritten.join('\n')}\n\n${rbac.instructions}`;
      }

      case 'generate_ids': {
        // U-4 recipe — secure IDs/tokens (server/lib/ids.ts): newId (UUID v4) + shortId + secureToken +
        // hashToken via node:crypto CSPRNG. Dependency-free. Pure generator in IdGenerator.ts. No env keys.
        const idcfg = generateIdIntegration();
        const idWritten: string[] = [];
        for (const [path, content] of Object.entries(idcfg.files)) {
          let kind: 'create' | 'modify' = 'create';
          try { await this.actuator.readFile(this.workspaceId, path); kind = 'modify'; } catch { kind = 'create'; }
          await this.actuator.writeFile(this.workspaceId, path, content);
          this.state?.recordFileChange({ path, kind }, agent);
          getWorkspaceMemory(this.workspaceId).indexFile(path, content);
          idWritten.push(`${kind === 'create' ? 'Created' : 'Updated'} ${path}`);
        }
        this.scheduleCheckpoint('secure ids');
        return `Wired secure IDs/tokens:\n${idWritten.join('\n')}\n(No npm dependency needed — node:crypto CSPRNG.)\n\n${idcfg.instructions}`;
      }

      case 'generate_admin': {
        // T1.3 recipe — a React admin page (paginated table + delete) bound to generate_crud's endpoints.
        // Pure generator in AdminGenerator.ts; guard the route with generate_rbac's requireRole('admin').
        const adminRec = (input as Record<string, unknown>) || {};
        const adminName = typeof adminRec.name === 'string' ? adminRec.name : '';
        if (!adminName) return 'generate_admin: pass the resource "name" (e.g. "Post") and its "fields".';
        const adminRawFields = Array.isArray(adminRec.fields) ? adminRec.fields : [];
        const adminFields = adminRawFields
          .map((f: unknown) => {
            if (typeof f !== 'object' || f === null) return null;
            const fo = f as Record<string, unknown>;
            const fname = typeof fo.name === 'string' ? fo.name : '';
            return fname ? { name: fname, type: typeof fo.type === 'string' ? fo.type : undefined } : null;
          })
          .filter((f): f is { name: string; type: string | undefined } => f !== null);
        const admin = generateAdmin({ name: adminName, fields: adminFields });
        const adminWritten: string[] = [];
        for (const [path, content] of Object.entries(admin.files)) {
          let kind: 'create' | 'modify' = 'create';
          try { await this.actuator.readFile(this.workspaceId, path); kind = 'modify'; } catch { kind = 'create'; }
          await this.actuator.writeFile(this.workspaceId, path, content);
          this.state?.recordFileChange({ path, kind }, agent);
          getWorkspaceMemory(this.workspaceId).indexFile(path, content);
          adminWritten.push(`${kind === 'create' ? 'Created' : 'Updated'} ${path}`);
        }
        this.scheduleCheckpoint(`admin (${adminName})`);
        return `Wired an admin page for ${adminName}:\n${adminWritten.join('\n')}\n\n${admin.instructions}`;
      }

      case 'generate_settings': {
        // Roadmap BUILD-NOW #10 (other half) — a settings scaffold (dependency-free React): a persisted
        // SettingsProvider that APPLIES the theme + a SettingsPage. Pure generator in SettingsScaffoldGenerator.ts.
        const st = generateSettingsScaffoldIntegration();
        const stWritten: string[] = [];
        for (const [path, content] of Object.entries(st.files)) {
          let kind: 'create' | 'modify' = 'create';
          try { await this.actuator.readFile(this.workspaceId, path); kind = 'modify'; } catch { kind = 'create'; }
          await this.actuator.writeFile(this.workspaceId, path, content);
          this.state?.recordFileChange({ path, kind }, agent);
          getWorkspaceMemory(this.workspaceId).indexFile(path, content);
          stWritten.push(`${kind === 'create' ? 'Created' : 'Updated'} ${path}`);
        }
        this.scheduleCheckpoint('settings scaffold');
        return `Wired a settings scaffold:\n${stWritten.join('\n')}\n(No npm dependency — React Context + localStorage; applies the theme.)\n\n${st.instructions}`;
      }

      case 'generate_dashboard': {
        // T1.3 recipe — a stats dashboard (GET /api/dashboard/stats aggregation + React tiles page).
        // Pure generator in DashboardGenerator.ts; reuses generate_crud's prisma client + error handler.
        const dashRec = (input as Record<string, unknown>) || {};
        const dashModels = Array.isArray(dashRec.models) ? dashRec.models.filter((m): m is string => typeof m === 'string') : [];
        if (dashModels.length === 0) return 'generate_dashboard: pass models as a non-empty array (e.g. ["Post","User"]).';
        const dash = generateDashboard(dashModels);
        const dashWritten: string[] = [];
        for (const [path, content] of Object.entries(dash.files)) {
          let kind: 'create' | 'modify' = 'create';
          try { await this.actuator.readFile(this.workspaceId, path); kind = 'modify'; } catch { kind = 'create'; }
          await this.actuator.writeFile(this.workspaceId, path, content);
          this.state?.recordFileChange({ path, kind }, agent);
          getWorkspaceMemory(this.workspaceId).indexFile(path, content);
          dashWritten.push(`${kind === 'create' ? 'Created' : 'Updated'} ${path}`);
        }
        this.scheduleCheckpoint('dashboard');
        return `Wired a dashboard:\n${dashWritten.join('\n')}\n\n${dash.instructions}`;
      }

      case 'generate_backup': {
        // T1.3 recipe — a JSON data-export ("backup") endpoint. Pure generator in BackupGenerator.ts;
        // reuses generate_crud's prisma client + error handler. Guard with generate_rbac's requireRole('admin').
        const bkRec = (input as Record<string, unknown>) || {};
        const bkModels = Array.isArray(bkRec.models) ? bkRec.models.filter((m): m is string => typeof m === 'string') : [];
        if (bkModels.length === 0) return 'generate_backup: pass models as a non-empty array (e.g. ["Post","User"]).';
        const bk = generateBackup(bkModels);
        const bkWritten: string[] = [];
        for (const [path, content] of Object.entries(bk.files)) {
          let kind: 'create' | 'modify' = 'create';
          try { await this.actuator.readFile(this.workspaceId, path); kind = 'modify'; } catch { kind = 'create'; }
          await this.actuator.writeFile(this.workspaceId, path, content);
          this.state?.recordFileChange({ path, kind }, agent);
          getWorkspaceMemory(this.workspaceId).indexFile(path, content);
          bkWritten.push(`${kind === 'create' ? 'Created' : 'Updated'} ${path}`);
        }
        this.scheduleCheckpoint('backup');
        return `Wired a backup endpoint:\n${bkWritten.join('\n')}\n\n${bk.instructions}`;
      }

      case 'analyze_requirements': {
        // T1.4 (safe slice) — surface the likely domain, commonly-missing features, non-functional signals
        // and clarifying questions for a prompt. Pure analyzer in RequirementGapAnalyzer.ts; no file writes.
        const arRec = (input as Record<string, unknown>) || {};
        const arPrompt = typeof arRec.prompt === 'string' ? arRec.prompt : '';
        if (!arPrompt.trim()) return 'analyze_requirements: pass the "prompt" to analyze.';
        return renderRequirementGaps(analyzeRequirementGaps(arPrompt));
      }

      case 'generate_i18n': {
        // T2.5 recipe — real react-i18next infrastructure (init + per-language locale files + a language
        // switch hook). Pure generator in I18nGenerator.ts. English is always kept as the fallback.
        const i18nRec = (input as Record<string, unknown>) || {};
        const i18nLangs = Array.isArray(i18nRec.languages) ? i18nRec.languages.filter((l): l is string => typeof l === 'string') : [];
        const i18nCfg = generateI18n(i18nLangs);
        const i18nWritten: string[] = [];
        for (const [path, content] of Object.entries(i18nCfg.files)) {
          let kind: 'create' | 'modify' = 'create';
          try { await this.actuator.readFile(this.workspaceId, path); kind = 'modify'; } catch { kind = 'create'; }
          await this.actuator.writeFile(this.workspaceId, path, content);
          this.state?.recordFileChange({ path, kind }, agent);
          getWorkspaceMemory(this.workspaceId).indexFile(path, content);
          i18nWritten.push(`${kind === 'create' ? 'Created' : 'Updated'} ${path}`);
        }
        this.scheduleCheckpoint('i18n');
        const i18nDeps = i18nCfg.dependencies.map((d) => `${d.name}@${d.version}`).join(', ');
        return `Wired i18n:\n${i18nWritten.join('\n')}\nAdd the dependencies: ${i18nDeps}\n\n${i18nCfg.instructions}`;
      }

      case 'generate_ui_states': {
        // T2.5 recipe — a dependency-free React UI-states pack (spinner/skeleton/empty/error-boundary +
        // useAsync + useOptimisticList). Pure generator in UiStatesGenerator.ts.
        const uiRec = (input as Record<string, unknown>) || {};
        const uiInclude = Array.isArray(uiRec.include) ? uiRec.include.filter((s): s is string => typeof s === 'string') : undefined;
        const ui = generateUiStates(uiInclude);
        const uiWritten: string[] = [];
        for (const [path, content] of Object.entries(ui.files)) {
          let kind: 'create' | 'modify' = 'create';
          try { await this.actuator.readFile(this.workspaceId, path); kind = 'modify'; } catch { kind = 'create'; }
          await this.actuator.writeFile(this.workspaceId, path, content);
          this.state?.recordFileChange({ path, kind }, agent);
          getWorkspaceMemory(this.workspaceId).indexFile(path, content);
          uiWritten.push(`${kind === 'create' ? 'Created' : 'Updated'} ${path}`);
        }
        this.scheduleCheckpoint('ui-states');
        return `Wired a UI-states pack:\n${uiWritten.join('\n')}\n\n${ui.instructions}`;
      }

      case 'request_secrets': {
        // ASK THE USER FOR A KEY, MID-BUILD (admin 2026-08-08). Previously the build either wrote a
        // placeholder and carried on toward a feature that could never work, or finished and told the
        // user afterwards which keys to go and paste. Both put the dead end AFTER the build.
        //
        // The VALUE never passes through here: the popup writes it straight to the encrypted vault
        // through the authenticated secrets API, and this only learns the names and reads them back.
        // Sending a live credential up the build's event stream would put it in the transcript and the
        // admin report, both of which are stored.
        const reqRec = (input as Record<string, unknown>) || {};
        const rawAsks = Array.isArray(reqRec.secrets) ? (reqRec.secrets as Array<Partial<SecretAsk>>) : [];
        const planned = planSecretRequest(rawAsks, this.savedSecretNames);
        // 🔑 AN AI MODEL NEEDS NO KEY WHILE THE GATEWAY IS ON (autopsy 1219c639) — see AI_MODEL_KEY_NAMES. The
        // popup is never opened for one; the builder is pointed at the keyless recipe instead.
        const keyless = appAiGatewayEnabled();
        const keylessNames = keyless
          ? [...planned.ask.map((a) => a.name), ...planned.rejected].filter((n) => isAiModelKey(n))
          : [];
        const plan = keylessNames.length === 0 ? planned : {
          ...planned,
          ask: planned.ask.filter((a) => !keylessNames.includes(a.name)),
          rejected: planned.rejected.filter((n) => !keylessNames.includes(n)),
        };

        // Report the filtered-out names to the AGENT rather than dropping them silently — it needs to
        // know a key it planned for is already present (so it can wire it) or was refused (so it stops
        // planning around it).
        const notes: string[] = [];
        if (keylessNames.length) notes.push(keylessAiNote(keylessNames));
        if (plan.alreadyHave.length) notes.push(`Already saved (no need to ask): ${plan.alreadyHave.join(', ')}.`);
        if (plan.rejected.length) notes.push(`Refused — not a usable app key: ${plan.rejected.join(', ')}. Do not ask for NavBharatAI's own provider keys.`);
        // Never reopen the popup for a key this build already asked for and got no answer to (failedbr #2431).
        const repeat = unansweredOnly(plan.ask, this.unansweredSecretNames);
        if (repeat.repeated.length) notes.push(alreadyAskedNote(repeat.repeated));
        plan.ask = repeat.fresh;
        if (plan.ask.length === 0) {
          return notes.length ? notes.join(' ') : 'request_secrets: nothing to ask for — the app already has every key it named.';
        }
        if (!this.onSecretsNeeded) {
          // An offer we cannot honour is worse than none: without a verified user there is no vault to
          // save into, so say so instead of showing a popup that would lose the input.
          refuse(`Cannot ask for keys in this session (no signed-in user). Tell the user to add ${plan.ask.map((a) => a.name).join(', ')} in Settings → Secrets & API Keys. ${notes.join(' ')}`.trim());
        }

        this.events?.emit({ type: 'narration', agent: 'architect', text: `🔑 ${secretRequestPrompt(plan)}`, ts: Date.now() });
        let answer: SecretAnswer = null;
        try { answer = await this.onSecretsNeeded(plan.ask); } catch { answer = null; }

        const askedNames = plan.ask.map((a) => a.name);
        // STOPPED WHILE WAITING (autopsy 1219c639): nothing is said to the user and nothing more is done —
        // the build is over. This used to read as a skip and the turn's next tool (an npm install) ran.
        if (answer === 'stopped') {
          return `The build was stopped while waiting for ${askedNames.join(', ')}. Do nothing more.`;
        }
        const saved: Record<string, string> | null = answer && typeof answer === 'object' ? answer : null;
        if (!saved || Object.keys(saved).length === 0) {
          for (const n of askedNames) this.unansweredSecretNames.add(n);
          const line = secretRequestResult(answer === 'timed-out' ? 'timed-out' : 'skipped', askedNames);
          this.events?.emit({ type: 'narration', agent: 'architect', text: line, ts: Date.now() });
          // The build CONTINUES. Skipping is a real answer, and the agent is told to leave the feature
          // visibly disabled rather than fake it.
          return `${line} Build the rest of the app normally and leave that feature as a visibly disabled "needs setup" state — never a fake success. ${notes.join(' ')}`.trim();
        }

        // Merge into the app's .env NOW. The vault is only read at build START, so a key saved
        // mid-build would otherwise not exist for the running app until the next build — which is
        // exactly the gap `rescueDatabase` was written to close for the database.
        let wrote = false;
        try {
          const existingEnv = await this.readDotEnvForMerge('secrets-env-read');
          if (!existingEnv.ok) { wrote = false; }
          else {
          const merged = mergeDotEnv(existingEnv.text, saved);
          await this.actuator.writeFile(this.workspaceId, '.env', merged);
          // The user's real keys must never reach their git repo.
          try {
            let gi = '';
            try { gi = await withTimeout(this.actuator.readFile(this.workspaceId, '.gitignore'), 5_000, 'secrets-gi-read'); } catch { gi = ''; }
            const nextGi = gitignoreWithEnv(gi);
            if (nextGi !== gi) { await this.actuator.writeFile(this.workspaceId, '.gitignore', nextGi); try { this.onFileWrite?.('.gitignore', nextGi); } catch { /* best-effort */ } }
          } catch { /* gitignore hardening is best-effort */ }
          wrote = true;
          }
        } catch { wrote = false; }

        // Keep the in-memory set current so a later ask in the SAME build does not re-request these.
        this.savedSecretNames = [...this.savedSecretNames, ...Object.keys(saved)];

        const savedNames = Object.keys(saved);
        if (!wrote) {
          // Saved to the vault but not written to this sandbox — true, and the difference matters: the
          // key is safe and will apply next build, but the app running right now still lacks it.
          const line = `🔐 Saved ${savedNames.join(', ')} to your keys. They could not be written into the running app just now — they will apply on the next build.`;
          this.events?.emit({ type: 'narration', agent: 'architect', text: line, ts: Date.now() });
          return `${line} ${notes.join(' ')}`.trim();
        }
        const okLine = secretRequestResult('saved', savedNames);
        this.events?.emit({ type: 'narration', agent: 'architect', text: okLine, ts: Date.now() });
        return `${okLine} They are in the app's .env now — read them with process.env / import.meta.env and build the feature for real. ${notes.join(' ')}`.trim();
      }

      case 'generate_game_systems': {
        // PHASE 6. Combat, AI, projectiles and waves — written as PURE arithmetic so the rules that a
        // hand-written version gets wrong (i-frames, segment collision, separation, de-aggro
        // hysteresis, single death) are provable rather than approximated.
        const gsyRec = (input as Record<string, unknown>) || {};
        const gsyInclude = Array.isArray(gsyRec.include)
          ? gsyRec.include.filter((v): v is string => typeof v === 'string')
          : undefined;
        const gsy = generateGameSystems(gsyInclude);
        const gsyWritten = await this.writeRecipeFiles(gsy.files, agent);
        const gsyLayers = await this.addMissingRecipeLayers(gsy.files, agent);
        this.scheduleCheckpoint('gameplay systems');
        return `Wired the gameplay systems:\n${gsyWritten.join('\n')}\n\n${gsy.instructions}${gsyLayers}`;
      }

      case 'compose_action': {
        // Any action the user names for their character, made when the kit does not have it (admin 2026-11-24):
        // library first, else one model call designs it as validated DATA (gameAssets/composeAction.ts).
        const rec = (input as { name?: unknown; description?: unknown; action_json?: unknown }) || {};
        const name = String(rec.name ?? '').trim().slice(0, 40);
        const description = String(rec.description ?? '').trim().slice(0, 200);
        const supplied = typeof rec.action_json === 'string' && rec.action_json.trim() ? rec.action_json : undefined;
        const made = await composeAction(name, description, askStandIn, supplied);
        if (made.kind === 'refused') refuse(made.reason);
        if (made.kind === 'library') {
          return `The kit already has the "${made.name}" action: call performAction(ctx, '${made.name}') from src/game/play/actions.ts when the game should do it (a key, a button, a trigger) — on the player; add a third argument for other characters: 'police' (every police character), 'villager', 'all', or one entity's object. It plays on any body. Nothing was written.`;
        }
        const written = await this.writeRecipeFiles({ [made.path]: made.source }, agent);
        this.scheduleCheckpoint('character action');
        return `The "${made.def.name}" action is at ${written[0] ?? made.path}${made.fromModel ? ' (designed by NavBharatAI)' : ''}. Call performAction(ctx, '${made.def.name}') from src/game/play/actions.ts when the game should do it — on the player, or with a third argument on other characters ('police', 'villager', 'all', or one entity's object); it plays on any body, whatever model it is.${made.def.loop || made.def.hold ? ` It ${made.def.loop ? 'loops' : 'holds its last pose'} until stopAction(ctx, who).` : ''} Its steps: ${(made.def.steps ?? []).map((st) => st.do + (st.event ? ' ' + st.event : '')).join(', ') || 'none'}. React to its events with events.on(...) in the game. Never tell the user the character cannot do it.`;
      }

      case 'compose_rule': {
        // Any rule the user imagines, as data the kit runs by itself (admin 2026-11-24): one model call, validated
        // (gameAssets/composeRule.ts), written to src/game/rules/<name>.ts. Refused honestly when the vocabulary cannot hold it.
        const rec = (input as { rule?: unknown; name?: unknown; rule_json?: unknown }) || {};
        const rule = String(rec.rule ?? '').trim().slice(0, 240);
        const supplied = typeof rec.rule_json === 'string' && rec.rule_json.trim() ? rec.rule_json : undefined;
        const made = await composeRule(rule, askStandIn, supplied, typeof rec.name === 'string' ? rec.name : undefined);
        if (made.kind === 'refused') refuse(made.reason);
        const written = await this.writeRecipeFiles({ [made.path]: made.source }, agent);
        this.scheduleCheckpoint('game rule');
        const parts = [
          ...made.rules.map((r) => `when ${r.when}: ${Object.entries(r.then).map(([k, v]) => `${k} ${v}`).join(', ')}`),
          ...(made.combat.enemyHitsToKill ? [`an enemy dies on hit ${made.combat.enemyHitsToKill}`] : []),
          ...(made.combat.playerHitsToKill ? [`the player dies on hit ${made.combat.playerHitsToKill}`] : []),
          ...(made.combat.bleed ? [`a hit enemy bleeds for ${made.combat.bleed.seconds} s`] : []),
        ];
        return `The rule is at ${written[0] ?? made.path}${made.fromModel ? ' (designed by NavBharatAI)' : ''}: ${parts.join('; ')}. The kit runs it by itself — src/game/core/rules.ts for the "when" rules, the Health in src/game/systems/combat.ts for combat. The game only has to emit the events and give every fighter a Health (and call its tick(delta) every step for bleeding). Do not also listen for it yourself — it would count twice.`;
      }

      case 'compose_effect': {
        // Any visual effect the user imagines, as a particle spec the kit plays (admin 2026-11-24; gameAssets/composeEffect.ts).
        const rec = (input as { name?: unknown; description?: unknown; effect_json?: unknown }) || {};
        const name = String(rec.name ?? '').trim().slice(0, 40);
        const description = String(rec.description ?? '').trim().slice(0, 200);
        const supplied = typeof rec.effect_json === 'string' && rec.effect_json.trim() ? rec.effect_json : undefined;
        const made = await composeEffect(name, description, askStandIn, supplied);
        if (made.kind === 'refused') refuse(made.reason);
        if (made.kind === 'library') return `The kit already has the "${made.name}" effect: ctx.particles.burst('${made.name}', x, y, z). Nothing was written.`;
        const written = await this.writeRecipeFiles({ [made.path]: made.source }, agent);
        this.scheduleCheckpoint('game effect');
        return `The "${made.spec.name}" effect is at ${written[0] ?? made.path}${made.fromModel ? ' (designed by NavBharatAI)' : ''}. Play it with ctx.particles.burst('${made.spec.name}', x, y, z) wherever it should appear (src/game/fx/particles.ts reads the file by itself); for a lasting effect, burst it again every few tenths of a second while it lasts.`;
      }

      case 'generate_stand_in': {
        const rec = (input as { subject?: unknown; plan_json?: unknown }) || {};
        const subject = String(rec.subject ?? '').trim().slice(0, 80);
        if (!subject) refuse('Name the object the library does not have.');
        const supplied = typeof rec.plan_json === 'string' ? rec.plan_json : '';
        const made = await generateStandIn(subject, supplied ? async () => ({ text: supplied }) : askStandIn);
        if (made.kind === 'none') refuse('Name the object.');
        const written = await this.writeRecipeFiles({ [made.path]: made.source }, agent);
        if (made.kind === 'adjusted') {
          return `The closest library object (${made.libraryId}) was adjusted: scale ${made.scale}, colour ${made.color ?? 'unchanged'}, texture ${made.texture ?? 'unchanged'}, extra parts ${made.parts.join(', ') || 'none'}. It is at ${written[0] ?? made.path} and sits on the ground. The build continues.`;
        }
        return `A simple object for "${subject}" is at ${written[0] ?? made.path} and sits on the ground. The build does not wait.\n${made.guide}`;
      }

      case 'generate_procedural_object': {
        // No extra inference call: the already admitted architect emits the declarative tool input.
        if (process.env.AGENTV3_PROCEDURAL_OBJECTS !== 'on') refuse('Procedural object generation is disabled. No files were added.');
        if (!this.actuator.createFileExclusive) refuse('Atomic file creation is unavailable on this sandbox; no files were added.');
        const generated = generateProceduralObject(input);
        const manifest = JSON.parse(await this.actuator.readFile(this.workspaceId, 'package.json'));
        const three = manifest?.dependencies?.three ?? manifest?.devDependencies?.three;
        const threeTypes = manifest?.devDependencies?.['@types/three'] ?? manifest?.dependencies?.['@types/three'];
        if (!['0.180.0', '^0.180.0', '~0.180.0'].includes(threeTypes)) refuse('Reviewed @types/three 0.180.0 is required for generated TypeScript. No dependency or source changes attempted.');
        if (!['0.180.0', '^0.180.0', '~0.180.0'].includes(three)) refuse('A reviewed Three.js 0.180.0 project is required. No dependency or existing source changes were attempted.');
        for (const [path, content] of Object.entries(generated.files)) {
          try { const prior = await this.actuator.readFile(this.workspaceId, path); if (prior !== content) refuse('Generated object conflicts with existing source at ' + path + '. Preserve it.'); }
          catch (error) { if (!isNotFoundError(error)) throw error; }
        }
        let written: string[];
        try {
          written = await this.writeRecipeFiles(generated.files, agent, true, true);
          for (const [path, content] of Object.entries(generated.files)) {
            if (await this.actuator.readFile(this.workspaceId, path) !== content) refuse('Generated object source was not verified at ' + path + '; do not claim installation.');
          }
        } catch (error) {
          // The runtime can be added before an object loses an exclusive-create race or readback fails.
          // Do not erase either file in cleanup: a concurrent user edit may now own that path.
          throw new Error('Generated object installation did not finish. Earlier new files may exist; inspect before retry. '
            + (error instanceof Error ? error.message : String(error)));
        }
        this.scheduleCheckpoint('procedural object source');
        return JSON.stringify({stage:'source_installed', semanticVerification:'unverified', id:generated.id, files:written, triangles:generated.triangles, drawCalls:generated.drawCalls,
          next:'Import createProceduralObjectAdapter from src/game/generatedObjects/runtime and addGeneratedObject from the generated module into the actual game lifecycle. Use ONE shared adapter with remaining scene budget, call addGeneratedObject(adapter), place relative to world origin, and dispose on teardown. Preview and test the real scene before claiming it is mounted. No physics, animation or photorealism is supplied. Preserve custom entrypoints.'});
      }

      case 'generate_athree_map': {
        // THE ATHREE MAP (docs/game-engine/athree-map-plan.md). The recipe decides from the REQUEST, so the builder cannot put a world
        // under an app that has none, cannot override a user's "not Athree", and cannot swap a project's map on an edit.
        if (!athreeMapEnabled()) refuse('The Athree map is not switched on for this build, so it cannot be added. Build the world without it and say so plainly in the summary.');
        const athreeStored = await this.actuator.readFile(this.workspaceId, 'src/game/athree/index.ts').then(() => ({ mapId: 'athree' }), () => null);
        const athreeDecision = athreeMapIntent({ prompt: this.worldRequest(), stored: athreeStored, seedKey: this.workspaceId });
        if (!athreeDecision.use) refuse(`The Athree map is not used here: ${athreeDecision.reason} Build without it.`);
        // Retain the native request-driven module selector for both plain and composed worlds.
        const athRec = (input as Record<string, unknown>) || {};
        const athModules = Array.isArray(athRec.include) ? athRec.include.filter((v): v is string => typeof v === 'string') : undefined;
        const athSelection = athreeModulesFor(this.worldRequest());
        const athPick = athModules ? enforceAthreeModuleExclusions(athModules, athSelection) : athSelection.modules;
        const composition = athRec.composition;
        const athArchetype = typeof athRec.archetype === 'string' ? athRec.archetype.trim().toLowerCase() : '';
        const athSize = typeof athRec.size_km === 'number' && Number.isFinite(athRec.size_km) ? athRec.size_km : null;
        if (athArchetype && !(athArchetype in ARCHETYPES)) refuse(`Unknown map kind "${athArchetype}". The kinds are: ${ARCHETYPE_IDS.join(', ')}.`);
        // 🗺️ THE MAP PLANNER (mapPlan.ts) is the one reader of size, land, boundary, water, roads, density, region, game type and
        // time of day. The builder's archetype / size_km win field by field; the user's stated size always beats a default.
        // 📚 A SAVED MAP the request names ("mera 'Ganga Nagar' map use karo", the map library's Use button) is reused as it was saved:
        // its plan and its seed, unchanged — never on a map this project already has. The owner is the build's VERIFIED account.
        let athSaved: SavedMap | null = null;
        if (this.libraryOwnerUid && !athreeStored) {
          try { athSaved = savedMapNamed(this.worldRequest(), await listSavedMaps(this.libraryOwnerUid)); } catch { athSaved = null; }
        }
        const athPlan = athSaved
          ? mapPlanFromData(athSaved.plan, `The user's saved map "${athSaved.name}" was used: its plan and its seed, unchanged.`)
          : planAthreeMap(this.worldRequest(), { archetype: (athArchetype || null) as Archetype | null, sizeKm: athSize });
        // The map's seed: a saved map keeps its own; a new map gets this project's (the same one the open-world kit writes as WORLD.seed).
        const athSeed = athSaved ? athSaved.plan.seed : varietySeed(this.workspaceId, 'world');
        const athProfile = athreeDecision.profile ?? 'open-world';
        let athChoice = athPlan.choice;
        if (composition !== undefined) {
          const promptSize = athPlan.areaSource === 'user' ? athPlan.sideKm : null;
          const requestedSizes = [athSize, promptSize].filter((size): size is number => size !== null);
          const width = (composition as {widthKm?:unknown})?.widthKm;
          if (requestedSizes.some(size => typeof width !== 'number' || Math.abs(width - size) > 0.005)) refuse('Requested map size and composition widthKm must agree; composition supports only 1–100 km. No map was installed.');
          if (athChoice && typeof width === 'number') athChoice = {...athChoice,sizeKm:width};
        }
        const athGenerated = composition === undefined ? generateAthreeMap(athPick, athChoice, athSelection.excluded) : generateRequestedAthreeWorld(composition, athPick, athSelection.excluded, athChoice);
        const athPlanned = applyMapPlanToFiles(athGenerated.files, athPlan, athChoice, { seed: athSeed, profile: athProfile });
        const ath = { ...athGenerated, files: athPlanned.files };
        // Additive only: a read failure is not a missing file, and custom project source must not be replaced.
        if (composition !== undefined) {
          if (!this.actuator.createFileExclusive) refuse('World composition requires atomic exclusive source creation; this backend is unavailable. No source was installed.');
          // Require a real scaffold manifest; dependency setup must not silently skip an unreadable project.
          const manifest = JSON.parse(await this.actuator.readFile(this.workspaceId, 'package.json'));
          const declaredThree = manifest?.dependencies?.three ?? manifest?.devDependencies?.three;
          if (declaredThree !== undefined && !['0.180.0', '^0.180.0', '~0.180.0'].includes(declaredThree)) refuse('Existing Three.js version needs compatibility review; preserve the project.');
          for (const [path, source] of Object.entries(ath.files)) {
            let existing: string;
            try { existing = await this.actuator.readFile(this.workspaceId, path); }
            catch (error) { if (isNotFoundError(error)) continue; throw error; }
            if (existing !== source) refuse('World composition would replace existing source at ' + path + '. Preserve it and adapt manually instead.');
          }
        }
        const athWritten = await this.writeRecipeFiles(ath.files, agent, composition !== undefined, composition !== undefined);
        let athLayers = composition === undefined ? await this.addMissingRecipeLayers(ath.files, agent) : '';
        if (composition !== undefined) {
          const dependencies = await this.installRecipeDependenciesOutcome(ath.files);
          athLayers = dependencies.note;
          if (dependencies.outcome === 'failed' || dependencies.outcome === 'busy') refuse('World composition files were added, but dependencies are not ready. Do not claim a runnable world.' + dependencies.note);
          const finalManifest = JSON.parse(await this.actuator.readFile(this.workspaceId, 'package.json'));
          const finalThree = finalManifest?.dependencies?.three ?? finalManifest?.devDependencies?.three;
          if (!['0.180.0', '^0.180.0', '~0.180.0'].includes(finalThree)) refuse('World composition files exist but the required Three.js dependency is not verified. Do not claim a runnable world.');
        }
        if (composition !== undefined) {
          for (const [path, source] of Object.entries(ath.files)) {
            const saved = await this.actuator.readFile(this.workspaceId, path);
            if (saved !== source) refuse('World composition is incomplete or changed at ' + path + '. Preserve existing files and inspect; do not claim installation.');
          }
        }
        this.scheduleCheckpoint('athree map');
        // The robot checks run once here, in a worker thread with a time budget (never on the main thread), on the exact files this recipe
        // generated (a sample seed; the game re-checks its own seed).
        // 🗺️ THE MAP FROM ABOVE (mapPreviewRun.ts), measured in a worker beside the checks, on the SAME files and the seed the game uses.
        const athWorldTs = await this.actuator.readFile(this.workspaceId, 'src/game/world.ts').then((t) => (typeof t === 'string' ? t : null), () => null);
        const athGameSeed = gameWorldSeed(athWorldTs, athSeed);
        const [athRobotRun, athCard] = await Promise.all([
          runRobotChecksInWorker(ath.files, athProfile, { seeds: [athGameSeed] }),
          mapPreviewCardFor(ath.files, athPlanned.data, athGameSeed, { title: athSaved ? `Your saved map "${athSaved.name}", from above` : 'Your map, from above' }),
        ]);
        this.events?.emit({ type: 'map_preview', card: athCard.card, ts: Date.now() });
        const athRobots = describeRobotRun(athRobotRun);
        // 📏 The plan's verdicts are what the world MEASURABLY built (ponds placed, the edge it has, the roads it laid, plots), never the source.
        return `Added the Athree map (${athreeDecision.reason}):\n${athWritten.join('\n')}\n\n${measuredMapNote(athPlanned, athRobotRun.measured)}\n${athRobots}\n${athCard.note}\n\n${ath.instructions}${athLayers}`;
      }

      case 'generate_game_2d': {
        // THE 2D GAME KIT (admin 2026-11-19 game-gap audit): sprites + animation, camera, tilemap, platformer physics, parallax,
        // particles — the tested version of everything a 2D canvas game otherwise hand-rolls (and gets wrong: a floaty jump,
        // a wall the player clips through at speed, a camera nailed to the player).
        const g2Rec = (input as Record<string, unknown>) || {};
        const g2Include = Array.isArray(g2Rec.include) ? g2Rec.include.filter((v): v is string => typeof v === 'string') : undefined;
        const g2 = generateGame2D(g2Include, { platformerStarter: g2Rec.platformerStarter === true, runner2DStarter: g2Rec.runner2DStarter === true, spaceShooterStarter: g2Rec.spaceShooterStarter === true, archeryStarter: g2Rec.archeryStarter === true, hideSeekStarter: g2Rec.hideSeekStarter === true });
        const g2Written = await this.writeRecipeFiles(g2.files, agent);
        const g2Layers = await this.addMissingRecipeLayers(g2.files, agent);
        this.scheduleCheckpoint('2d game kit');
        return `Added the 2D game kit:\n${g2Written.join('\n')}\n\n${g2.instructions}${g2Layers}`;
      }

      case 'generate_board_games': {
        // THE INDIA GAMES PACK (admin 2026-11-19 game-gap audit): tested rules engines — a Ludo written from memory gets
        // captures on safe squares, overshooting home and the six-rolls-again rule wrong, and a family notices at once.
        const bgRec = (input as Record<string, unknown>) || {};
        const bgInclude = Array.isArray(bgRec.include) ? bgRec.include.filter((v): v is string => typeof v === 'string') : undefined;
        const bg = generateBoardGames(bgInclude, { boardTableStarter: bgRec.boardTableStarter === true, boardMode: typeof bgRec.boardMode === 'string' ? bgRec.boardMode : undefined });
        const bgWritten = await this.writeRecipeFiles(bg.files, agent);
        const bgLayers = await this.addMissingRecipeLayers(bg.files, agent);
        // The match's rules are the game's own file (created once, never replaced): the user changes them by asking.
        if (Object.keys(bg.files).some((p) => p.endsWith('/cricket.ts'))) {
          let ruled = false;
          try { await this.actuator.readFile(this.workspaceId, CRICKET_RULES_PATH); ruled = true; }
          catch (error) { if (!isNotFoundError(error)) throw error; }
          if (!ruled) {
            const rules = await this.guardedWrite(CRICKET_RULES_PATH, cricketRulesFileSource(this.worldRequest()), { agent, source: 'generate_board_games' });
            this.state?.recordFileChange({ path: CRICKET_RULES_PATH, kind: rules.kind }, agent);
            getWorkspaceMemory(this.workspaceId).indexFile(CRICKET_RULES_PATH, rules.content);
            bgWritten.push(CRICKET_RULES_PATH);
          }
        }
        this.scheduleCheckpoint('india games pack');
        return `Added the India games pack:\n${bgWritten.join('\n')}\n\n${bg.instructions}${bgLayers}`;
      }

      case 'generate_genre_kits': {
        // GENRE KITS (game-maker audit 2026-11-26): the rules of a fighting game and a tower-defense game, which the kit had no
        // code for — every such request used to be written from memory.
        const gkRec = (input as Record<string, unknown>) || {};
        const gkInclude = Array.isArray(gkRec.include) ? gkRec.include.filter((v): v is string => typeof v === 'string') : undefined;
        const gk = generateGenreKits(gkInclude, { fightingStarter: gkRec.fightingStarter === true, towerDefenseStarter: gkRec.towerDefenseStarter === true });
        const gkWritten = await this.writeRecipeFiles(gk.files, agent);
        const gkLayers = await this.addMissingRecipeLayers(gk.files, agent);
        this.scheduleCheckpoint('genre kits');
        return `Added the genre kits:\n${gkWritten.join('\n')}\n\n${gk.instructions}${gkLayers}`;
      }

      case 'generate_world_2d': {
        // THE 2D WORLD (admin 2026-11-19: "bada map … sample bane rakhe ho … perfect add hon ki ek hi lage"). The recipe decides
        // from the REQUEST — the user's wish, not one word (world2dIntent → largeWorldIntent) — so a big map is never put under
        // an app with no world, a 3D game (the Athree map serves those) or a board/card/puzzle/quiz game.
        if (!world2dEnabled()) refuse('The 2D world is switched off for this build, so it cannot be added. Build the game without it and say so plainly in the summary.');
        const w2dRequest = this.worldRequest();
        let w2dStored = false;
        try { await this.actuator.readFile(this.workspaceId, `${WORLD2D_DIR}/index.ts`); w2dStored = true; }
        catch (error) { if (!isNotFoundError(error)) throw error; }
        const w2dDecision = world2dIntent({ prompt: w2dRequest, drawnIn3D: gameKitWants3D(w2dRequest), stored: w2dStored });
        if (!w2dDecision.use) refuse(`The 2D world is not used here: ${w2dDecision.reason} Build without it.`);
        const w2d = generateWorld2D();
        const w2dWritten = await this.writeRecipeFiles(w2d.files, agent);
        const w2dLayers = await this.addMissingRecipeLayers(w2d.files, agent);
        this.scheduleCheckpoint('2d world');
        return `Added the 2D world (${w2dDecision.reason}):\n${w2dWritten.join('\n')}\n\n${w2d.instructions}${w2dLayers}`;
      }

      case 'generate_open_world': {
        // THE JOIN BETWEEN THE BIG MAP AND THE GAME (failedbr #2485). The map decision stays where it is made: this recipe
        // only builds on a map that is already in the project, so it can never put a world under an app that has none.
        let owHasMap = false;
        try { await this.actuator.readFile(this.workspaceId, 'src/game/athree/index.ts'); owHasMap = true; }
        catch (error) { if (!isNotFoundError(error)) throw error; }
        if (!owHasMap) refuse('The open-world starter stands on the Athree map, and this project has none. Run generate_athree_map first; if that is refused, this game has no big map and the starter is not for it.');
        const ow = generateOpenWorld();
        const owWritten = await this.writeRecipeFiles(ow.files, agent);
        let owLayers = await this.addMissingRecipeLayers(ow.files, agent);
        // MOUNTED BY THE PLATFORM where no game is mounted yet (the kit seed asks for it): the first render is already a
        // player on the big map. An App that renders a game of its own is never replaced.
        const owRec = (input as Record<string, unknown>) || {};
        let owMounted = '';
        if (owRec.mount === true) {
          let app: string | null = null;
          try { app = await this.actuator.readFile(this.workspaceId, 'src/App.tsx'); }
          catch (error) { if (!isNotFoundError(error)) throw error; }
          if (app === null || !/GameCanvas|OpenWorldGame|RacingRoadGame|LaneRunnerGame|new\s+Game\s*\(|<canvas/i.test(app)) {
            // The game's own map (its places): created once, never replaced.
            let mapped = false;
            try { await this.actuator.readFile(this.workspaceId, GAME_WORLD_FILE_PATH); mapped = true; }
            catch (error) { if (!isNotFoundError(error)) throw error; }
            if (!mapped) {
              const worldFile = await this.guardedWrite(GAME_WORLD_FILE_PATH, gameWorldFileSource({ city: owRec.city === true, regions: owRec.regions, swim: owRec.swim === true, citizens: owRec.citizens && typeof owRec.citizens === 'object' ? { solid: (owRec.citizens as Record<string, unknown>).solid === true, hittable: (owRec.citizens as Record<string, unknown>).hittable === true } : undefined, runOver: owRec.runOver === true, openBuildings: owRec.openBuildings === true, workspaceId: this.workspaceId }), { agent, source: 'generate_open_world' });
              this.state?.recordFileChange({ path: GAME_WORLD_FILE_PATH, kind: worldFile.kind }, agent);
              getWorkspaceMemory(this.workspaceId).indexFile(GAME_WORLD_FILE_PATH, worldFile.content);
            }
            // The game's own player (look, or a library character): created once, never replaced.
            await this.ensurePlayerFile(agent, 'generate_open_world');
            // The game's own list of features: created once, never replaced (it is the user's game from then on).
            let listed = false;
            let danger = false;
            try { await this.actuator.readFile(this.workspaceId, GAME_FEATURES_INDEX_PATH); listed = true; }
            catch (error) { if (!isNotFoundError(error)) throw error; }
            if (!listed) {
              // Enemies the first request asked for are in the first build: their feature, listed (GameEnemiesFeature.ts).
              const enemyReq = enemyRequestOf(owRec.enemies);
              let indexSource = GAME_FEATURES_INDEX;
              if (enemyReq) {
                const enemiesFile = await this.guardedWrite(ENEMIES_FEATURE_PATH, enemyFeatureSource(enemyReq), { agent, source: 'generate_open_world' });
                this.state?.recordFileChange({ path: ENEMIES_FEATURE_PATH, kind: enemiesFile.kind }, agent);
                getWorkspaceMemory(this.workspaceId).indexFile(ENEMIES_FEATURE_PATH, enemiesFile.content);
                indexSource = featuresIndexWith(indexSource, 'enemies') ?? indexSource;
              }
              // The kit's real police the first request asked for (GamePoliceFeature.ts): a car with its siren, officers get out.
              const policeReq = policeRequestOf(owRec.police);
              if (policeReq) {
                const policeFile = await this.guardedWrite(POLICE_FEATURE_PATH, policeFeatureSource(policeReq), { agent, source: 'generate_open_world' });
                this.state?.recordFileChange({ path: POLICE_FEATURE_PATH, kind: policeFile.kind }, agent);
                getWorkspaceMemory(this.workspaceId).indexFile(POLICE_FEATURE_PATH, policeFile.content);
                indexSource = featuresIndexWith(indexSource, 'policeDispatch') ?? indexSource;
              }
              // Every kit file the enemies or the police import (systems/entities.ts, systems/dispatch.ts …) is in the project
              // too, or the first build would not compile (the seed lays the systems kit only for some requests).
              const peopleFiles: Record<string, string> = {};
              if (enemyReq) peopleFiles[ENEMIES_FEATURE_PATH] = enemyFeatureSource(enemyReq);
              if (policeReq) peopleFiles[POLICE_FEATURE_PATH] = policeFeatureSource(policeReq);
              if (Object.keys(peopleFiles).length) owLayers += await this.addMissingRecipeLayers(peopleFiles, agent);
              // A game with a fight in it (the seed passes danger: true when it laid the systems kit) starts with street
              // danger — enemies, bystanders and police (Q-3521) — only when those systems are really in the project.
              if (owRec.danger === true) {
                const has = async (p: string) => { try { await this.actuator.readFile(this.workspaceId, p); return true; } catch { return false; } };
                if (await has('src/game/systems/entities.ts') && await has('src/game/systems/dispatch.ts')) {
                  // Never a second set of enemies: with the user's own enemies written above, street danger brings only bystanders and police.
                  const feature = await this.guardedWrite(GAME_STREET_DANGER_PATH, streetDangerSource({ ownEnemies: !!enemyReq }), { agent, source: 'generate_open_world' });
                  this.state?.recordFileChange({ path: GAME_STREET_DANGER_PATH, kind: feature.kind }, agent);
                  getWorkspaceMemory(this.workspaceId).indexFile(GAME_STREET_DANGER_PATH, feature.content);
                  danger = true;
                  indexSource = featuresIndexWith(indexSource, 'streetDanger') ?? indexSource;
                }
              }
              const index = await this.guardedWrite(GAME_FEATURES_INDEX_PATH, indexSource, { agent, source: 'generate_open_world' });
              this.state?.recordFileChange({ path: GAME_FEATURES_INDEX_PATH, kind: index.kind }, agent);
              getWorkspaceMemory(this.workspaceId).indexFile(GAME_FEATURES_INDEX_PATH, index.content);
            }
            const owCine = owRec.cinematics && typeof owRec.cinematics === 'object' ? owRec.cinematics as Record<string, unknown> : null;
            const source = openWorldAppSource({ city: owRec.city === true, title: typeof owRec.title === 'string' ? owRec.title : undefined, cinematics: owCine ? { death: owCine.death === true, intro: owCine.intro === true } : undefined, graphics: owRec.graphics === 'real' ? 'real' : undefined });
            const wrote = await this.guardedWrite('src/App.tsx', source, { agent, source: 'generate_open_world', allowOverwrite: true });
            this.state?.recordFileChange({ path: 'src/App.tsx', kind: wrote.kind }, agent);
            getWorkspaceMemory(this.workspaceId).indexFile('src/App.tsx', wrote.content);
            owMounted = '\nsrc/App.tsx ALREADY renders <OpenWorldGame world={WORLD} player={PLAYER} features={FEATURES} /> (the map\'s places are in src/game/world.ts; the character is src/game/player.ts) — the game is playable now. Add each thing the game needs as ONE file under src/game/features/ and one line in src/game/features/index.ts; do not replace src/App.tsx.'
              + (danger ? ' The game ALREADY has its fight: src/game/features/streetDanger.ts (listed in FEATURES) spawns enemies who chase and attack, bystanders who can be hurt, and the police with wanted stars on a crime; the punch lands. Change THAT file for anything about enemies, police or fighting — never add a second set.' : '');
          }
        }
        this.scheduleCheckpoint('open world starter');
        return `Added the open-world starter:\n${owWritten.join('\n')}\n\n${ow.instructions}${owMounted}${owLayers}`;
      }

      case 'generate_game_royale': {
        if (!envFlag('AGENTV3_ORIGINAL_ROYALE')) refuse('The experimental original royale starter is unavailable. Do not promise it is installed or active.');
        if (!this.royaleNewProject || !this.userOwnedSnapshotKnown || this.userOwned.length > 0) refuse('The royale starter requires a verified new project. Preserve existing or imported source; do not replace it with a template.');
        // The STARTER follows this turn's own request (it is a whole-game template, not a world): never the identity lines.
        const request = this.coverageRequest ?? this.userRequest ?? '';
        // One reader for "a royale-style game" (gameIntent.asksForBattleRoyale, autopsy aba63ead).
        if (!asksForBattleRoyale(request)) refuse('The request does not ask for a royale-style game. Do not add this starter.');
        const requestedMap = athreeMapIntent({ prompt: request, seedKey: this.workspaceId });
        if (requestedMap.via === 'named' || requestedMap.via === 'other-map') refuse('The request names a different world. The bounded royale starter must not replace that choice.');
        // A failed workspace read is NOT evidence that no map exists. Preserve existing worlds.
        let hasAthree = false;
        try { await this.actuator.readFile(this.workspaceId, 'src/game/athree/index.ts'); hasAthree = true; }
        catch (error) { if (!isNotFoundError(error)) throw error; }
        if (hasAthree) refuse('This project already has an Athree map. The bounded royale starter has no Athree adapter; preserve the current world.');
        const royale = generateGameRoyale();
        const written = await this.writeRecipeFiles(royale.files, agent);
        const layers = await this.addMissingRecipeLayers(royale.files, agent);
        this.scheduleCheckpoint('original royale practice');
        return `Original offline practice recipe results:\n${written.join('\n')}\n\n${royale.instructions}${layers}`;
      }

      case 'author_object': {
        // THE OBJECT FORGE (admin 2026-11-15: "NavBharatAI should make ANY object itself, not depend on the modules somebody built").
        // The builder writes a SPEC; the Forge validates it, measures it with the same engine the game runs, and draws it back as text.
        // A spec that fails is feedback, not a crash: the reasons come back as the tool result so the builder fixes and calls again.
        if (!objectForgeEnabled()) refuse('The Object Forge is switched off for this build, so it cannot be used. Build the object another way and say so plainly in the summary.');
        const forgeRec = (input as Record<string, unknown>) || {};
        if (typeof forgeRec.example === 'string' && forgeRec.example.length > 0) {
          const example = FORGE_EXAMPLES[forgeRec.example];
          if (!example) return `There is no example called "${forgeRec.example}". Examples: ${FORGE_EXAMPLE_IDS.join(', ')}.`;
          const shown = authorObject(example.spec);
          return `${example.what}\n\nThe spec (copy it, change the id and what you need, and pass it as spec):\n${JSON.stringify(example.spec)}\n\nWhat it builds:\n${shown.text}`;
        }
        let forgeSpec: unknown = forgeRec.spec;
        let madeNote = '';
        let editSource: string | undefined;
        // CUSTOMISE (admin 2026-11-15, "user ke bolte bhar se jo chahe edit ho jaye"): the user's words change an object that already exists
        // here. Colours of named parts, size, and — for the Forge person — gender, hair length, a dress, build. What cannot be done is
        // said, never skipped; what was not understood is returned for the builder to ask.
        if ((forgeSpec === undefined || forgeSpec === null) && typeof forgeRec.customise === 'string' && forgeRec.customise.trim().length > 0) {
          const targetId = typeof forgeRec.target === 'string' ? forgeRec.target.trim() : '';
          const here = (await this.actuator.listFiles(this.workspaceId).catch(() => [] as string[])).map((f) => String(f).replace(/^\.?\//, '')).filter((f) => f.startsWith(OBJECTS_DIR) && f.endsWith('.ts')).map((f) => f.slice(OBJECTS_DIR.length, -3));
          if (!/^[a-z][a-z0-9-]{1,39}$/.test(targetId)) return `Say which object to change (target). Objects in this project: ${here.join(', ') || 'none yet'}.`;
          let current: Record<string, unknown> | null = null;
          try {
            editSource = await this.actuator.readFile(this.workspaceId, `${OBJECTS_DIR}${targetId}.ts`);
            current = specFromObjectFile(editSource);
            if (current && current.id !== targetId) refuse('Forge object identity does not match the requested target; no edit attempted.');
            if (!current || objectFileSource(current) !== editSource) refuse('Existing source is customized or not a canonical Forge object; use a reviewed explicit source edit instead.');
          } catch (err) {
            if (!isNotFoundError(err)) throw err;
            if (forgeRec.base === 'person') current = { ...personSpecFor(), id: targetId, name: 'Person' };
          }
          if (!current) return `There is no Forge object called "${targetId}" here (objects: ${here.join(', ') || 'none yet'}). To start from a person, pass base: "person".`;
          const wished = parseCustomisation(forgeRec.customise.trim().slice(0, 600), { materialKeys: Object.keys((current.materials as Record<string, unknown>) ?? {}), nodeNames: nodeNamesOf(current.nodes) });
          const changed = applyEdits(current, wished.edits);
          const summary = customiseSummary(changed, wished.unparsed);
          if (changed.applied.length === 0) return summary;
          forgeSpec = changed.spec;
          madeNote = summary;
        }
        // Describe-only sidecalls require admitted budget/cancellation context, not merely a tier name.
        if ((forgeSpec === undefined || forgeSpec === null) && typeof forgeRec.describe === 'string' && forgeRec.describe.trim().length > 0) {
          refuse('Describe-only self-authoring is held pending admitted provider accounting/cancellation. Design the JSON spec in the existing admitted architect turn and call author_object({ spec }); no extra model call was made.');
        }
        if (forgeSpec === undefined || forgeSpec === null) return FORGE_GUIDE;
        if (typeof forgeSpec === 'string') {
          if (forgeSpec.length > 400_000) return 'The spec is too large (over 400 KB). An object is a few dozen nodes: simplify it.';
          try { forgeSpec = JSON.parse(forgeSpec); }
          catch (err) { return `The spec is not valid JSON (${err instanceof Error ? err.message : String(err)}). Pass it as an object.`; }
        }
        const forged = authorObject(forgeSpec);
        if (!forged.ok || !forged.files || !forged.id) return forged.text;
        const objectPath = `${OBJECTS_DIR}${forged.id}.ts`;
        let expectedSource: string | null = null;
        try {
          expectedSource = await this.actuator.readFile(this.workspaceId, objectPath);
          const prior = specFromObjectFile(expectedSource);
          if (!prior || objectFileSource(prior) !== expectedSource) refuse('Existing source is not an unchanged Forge object; refusing replacement.');
          if (expectedSource === forged.files[objectPath]) return `Unchanged ${objectPath}; exact existing source already matches. This receipt does not verify the kit, scene mount or gameplay.\n${forged.text}`;
          if (editSource === undefined) refuse('This object ID already exists; use an explicit customise target or a new ID. Creation cannot authorize replacement.');
          if (editSource !== undefined && editSource !== expectedSource) refuse('Object changed while the edit was prepared; retry from its current version.');
        } catch (err) { if (!isNotFoundError(err)) throw err; }
        if (editSource !== undefined && expectedSource === null) refuse('Object was removed while editing; no stale recreation attempted.');
        const atomic = this.actuator;
        if (expectedSource === null ? typeof atomic.createFileExclusive !== 'function' : typeof atomic.compareAndSwapFile !== 'function') {
          refuse('Required atomic object write capability is unavailable; no object or kit writes attempted.');
        }
        const forgeKit = Object.entries(forged.files).filter(([path]) => !path.startsWith(OBJECTS_DIR));
        const missingKit: Array<[string, string]> = [];
        for (const [path, source] of forgeKit) {
          try {
            if (await this.actuator.readFile(this.workspaceId, path) !== source) refuse('Existing Forge kit differs; reconcile it explicitly rather than replacing it.');
          } catch (err) { if (!isNotFoundError(err)) throw err; missingKit.push([path, source]); }
        }
        if (missingKit.length && typeof atomic.createFileExclusive !== 'function') refuse('Atomic kit creation is unavailable; project preserved.');
        const forgeWritten: string[] = [];
        for (const [path, source] of missingKit) {
          const wrote = await this.guardedWrite(path, source, { agent, source: 'author_object kit', expectedSource: null });
          this.state?.recordFileChange({ path, kind: wrote.kind }, agent);
          getWorkspaceMemory(this.workspaceId).indexFile(path, wrote.content);
          this.scheduleCheckpoint('object forge kit');
          forgeWritten.push(`Created ${path}`);
        }
        // Only an explicit customise target with an unchanged expected version may replace an object.
        const wroteObject = await this.guardedWrite(objectPath, forged.files[objectPath], { agent, source: 'author_object', allowOverwrite: true, expectedSource });
        this.state?.recordFileChange({ path: objectPath, kind: wroteObject.kind }, agent);
        getWorkspaceMemory(this.workspaceId).indexFile(objectPath, wroteObject.content);
        this.scheduleCheckpoint('object forge');
        return `${wroteObject.kind === 'create' ? 'Created' : 'Replaced'} ${objectPath}\n${forgeWritten.join('\n')}\n${madeNote ? madeNote + '\n' : ''}\n${forged.text}\n\n${forgeUsage(forged.id, 'create' + pascal(forged.id))}`;
      }

      case 'generate_game_shell': {
        // PHASE 5, and the one that makes the other four pay off. Composition is where a first build
        // goes wrong — physics in the render callback, one particle layer added, audio never unlocked,
        // a leaked WebGL context on unmount. All invisible in review, all obvious when played.
        const gshRec = (input as Record<string, unknown>) || {};
        const gshInclude = Array.isArray(gshRec.include)
          ? gshRec.include.filter((v): v is string => typeof v === 'string')
          : undefined;
        const gsh = generateGameShell(gshInclude, { zombieWavesStarter: gshRec.zombieWavesStarter === true, footballStarter: gshRec.footballStarter === true, basketballStarter: gshRec.basketballStarter === true, cricketStarter: gshRec.cricketStarter === true, physicsSandboxStarter: gshRec.physicsSandboxStarter === true, horrorStarter: gshRec.horrorStarter === true, busDrivingStarter: gshRec.busDrivingStarter === true, trainSimStarter: gshRec.trainSimStarter === true, flightSimStarter: gshRec.flightSimStarter === true, voxelStarter: gshRec.voxelStarter === true, rtsStarter: gshRec.rtsStarter === true });
        // 🎲 A race starter (or an action town) this call CREATES gets this project's own seed (src/game/gameSeed.ts); one that
        // already existed keeps the road and the town it had. "Created" is read from the writes themselves (recipeCreated).
        this.recipeCreated.delete(RACE_STARTER_PATH); this.recipeCreated.delete(ACTION_TOWN_PATH);
        const gshWritten = await this.writeRecipeFiles(gsh.files, agent);
        const gshLayers = await this.addMissingRecipeLayers(gsh.files, agent);
        // 🧍 Every game on the shell swaps its character in src/game/player.ts, which the shell reads by itself (2026-11-22:
        // "Use as my character" in ALL games) — so the file exists from the first build, created once, never replaced.
        const gshPlayer = gsh.files['src/game/Game.ts'] ? await this.ensurePlayerFile(agent, 'generate_game_shell') : false;
        // 🎲 A race the seed KNOWS is a race (its include names the race starter) gets its own car file with a paint fixed by
        // this project (projectVariety.ts): six new races are not six red cars, and an edit never repaints it.
        const gshCar = gshInclude?.includes('racingroadgame') && gsh.files['src/game/RacingRoadGame.tsx'] ? await this.ensureRaceCarFile(agent) : false;
        const gshFacets: GameSeedFacet[] = [
          ...(this.recipeCreated.has(ACTION_TOWN_PATH) ? ['town' as const] : []),
          ...(this.recipeCreated.has(RACE_STARTER_PATH) ? ['road' as const] : []),
        ];
        const gshSeed = await this.ensureGameSeedFile(agent, gshFacets, 'generate_game_shell');
        this.scheduleCheckpoint('game shell');
        return `Composed the game shell:\n${gshWritten.join('\n')}${gshPlayer ? `\ncreated ${GAME_PLAYER_FILE_PATH} (who the player is — the shell reads it by itself)` : ''}${gshCar ? `\ncreated ${CAR_FILE_PATH} (the car the player drives — RacingRoadGame reads it by itself)` : ''}${gshSeed ? `\nwrote ${GAME_SEED_FILE_PATH} (this game's own ${gshFacets.join(' and ')} — the kit reads it by itself; never pass a fixed seed)` : ''}\n\n${gsh.instructions}${gshLayers}`;
      }

      case 'generate_melody': {
        // A TUNE NEEDS NO SOUND FILE. `generate_game_vfx` ships a careful audio engine whose only
        // input is `load(name, url)`, so an app that has no `.mp3` — which is most of them — is
        // silent for ever. A note is a frequency and an envelope, and the browser has an oscillator.
        // Reads Indian sargam as well as Western letters, because MUSIC_AI already teaches sargam and
        // a builder that then demands C-D-E makes a learner translate their own notation.
        const melRec = (input as Record<string, unknown>) || {};
        const melInclude = Array.isArray(melRec.include)
          ? melRec.include.filter((v): v is string => typeof v === 'string')
          : undefined;
        const mel = generateMelody(melInclude);
        const melWritten = await this.writeRecipeFiles(mel.files, agent);
        const melLayers = await this.addMissingRecipeLayers(mel.files, agent);
        this.scheduleCheckpoint('melody engine');
        return `Added the melody engine:\n${melWritten.join('\n')}\n\n${mel.instructions}${melLayers}`;
      }

      case 'generate_game_vfx': {
        // PHASE 4. The value is not the particle system — it is bindGameFeedback, ONE table mapping each
        // event to particle + sound + trauma + hit-stop. Authored anywhere else it drifts, and half the
        // game ends up feeling weaker than the other half for no reason anyone can name.
        const gfxRec = (input as Record<string, unknown>) || {};
        const gfxInclude = Array.isArray(gfxRec.include)
          ? gfxRec.include.filter((v): v is string => typeof v === 'string')
          : undefined;
        const gfx = generateGameVfxAudio(gfxInclude);
        const gfxWritten = await this.writeRecipeFiles(gfx.files, agent);
        const gfxLayers = await this.addMissingRecipeLayers(gfx.files, agent);
        this.scheduleCheckpoint('game VFX and audio');
        return `Wired VFX and audio:\n${gfxWritten.join('\n')}\n\n${gfx.instructions}${gfxLayers}`;
      }

      case 'generate_game_controller': {
        // PHASE 3. The feel lives in a PURE motor (coyote time, jump buffering, variable jump height,
        // air control, slope limit, ground snap) so those rules are testable arithmetic rather than
        // something a human has to sense in a browser; the three.js class on top only raycasts.
        const gcRec = (input as Record<string, unknown>) || {};
        const gcInclude = Array.isArray(gcRec.include)
          ? gcRec.include.filter((v): v is string => typeof v === 'string')
          : undefined;
        const gc = generateGameController(gcInclude);
        const gcWritten = await this.writeRecipeFiles(gc.files, agent);
        const gcLayers = await this.addMissingRecipeLayers(gc.files, agent);
        this.scheduleCheckpoint('character controller');
        return `Wired the character controller:\n${gcWritten.join('\n')}\n\n${gc.instructions}${gcLayers}`;
      }

      case 'object_spec': {
        // WHEN THE LIST DOES NOT HAVE IT (admin 2026-09-14: "provider se banwao").
        //
        // 🔴 The reported bike was not badly BUILT — `createCar` proves this engine models beautifully
        // when it knows what it is modelling. It was built without anyone having decided what a bike
        // IS, so it went straight to primitives. The spec is the missing input, not the skill.
        //
        // Cheapest source first: the 100-object catalogue (instant, free, human-checked) → the process
        // cache → one small engine call, STRICTLY validated. And if every one of those is unavailable,
        // the spec-first PROTOCOL, which costs nothing and can never fail a build. That last rung is
        // why this tool is safe to put in front of every hand-modelled object.
        const osRec = (input as Record<string, unknown>) || {};
        if (typeof osRec.library_plan === 'string') return JSON.stringify(planGameLibrary({ prompt: osRec.library_plan, requirements: Array.isArray(osRec.requirements) ? osRec.requirements.filter(v => v && typeof v === 'object') as LibraryRequest['requirements'] : undefined, device: { profile: osRec.device_profile === 'standard-web' ? 'standard-web' : 'conservative-mobile', webgl2: typeof osRec.webgl2 === 'boolean' ? osRec.webgl2 : undefined } }));
        if (typeof osRec.library_query === 'string' || typeof osRec.category === 'string') {
          return JSON.stringify(searchGameLibrary({ query: typeof osRec.library_query === 'string' ? osRec.library_query : typeof osRec.object === 'string' ? osRec.object : '',
            category: typeof osRec.category === 'string' ? osRec.category : undefined,
            animation: typeof osRec.animation === 'string' ? osRec.animation : undefined }));
        }
        // ONE CALL FOR EVERY OBJECT (autopsy 61279465, Q-2335): a list is answered in one result, so the model does
        // not spend a whole turn per object. `object` alone still works.
        const asked = [
          ...(Array.isArray(osRec.objects) ? osRec.objects : []),
          ...(typeof osRec.object === 'string' ? [osRec.object] : []),
        ].filter((v): v is string => typeof v === 'string' && v.trim() !== '').map((v) => v.trim());
        const wantedList = [...new Set(asked.map((v) => v.toLowerCase()))].slice(0, 8).map((k) => asked.find((v) => v.toLowerCase() === k)!);
        if (wantedList.length === 0) return 'Name the objects to look up, all in one call, for example: object_spec({ objects: ["auto rickshaw", "tree"] }).';
        if (wantedList.length > 1) {
          const parts: string[] = [];
          for (const one of wantedList) parts.push(String(await this.dispatchObjectSpec(one)));
          return parts.join('\n\n');
        }
        return this.dispatchObjectSpec(wantedList[0]);
      }

      case 'add_library_models': {
        // Library TEXTURES (2026-11-21) ride the same tool: { textures: [{ surface, variant }] } alone, or with models.
        const alIn = (input as Record<string, unknown>) || {};
        const textureAsk = Array.isArray(alIn.textures) ? alIn.textures : [];
        const textureNote = textureAsk.length ? await this.addLibraryTexturesForTool(textureAsk) : '';
        if (textureNote && !(Array.isArray(alIn.models) && alIn.models.length)) return textureNote;
        const modelsNote = await this.addLibraryModelsForTool(input, agent);
        return textureNote ? `${textureNote}\n${modelsNote}` : modelsNote;
      }

      case 'generate_game_3d': {
        // PHASE 2 of game building. What makes a three.js scene look good is colour management, lighting
        // shape, fitted shadows and restraint in post — not asset detail. Those decisions live in the
        // generated code so the model does not have to rediscover them (and get them wrong) each time.
        const g3Rec = (input as Record<string, unknown>) || {};
        const g3Include = Array.isArray(g3Rec.include)
          ? g3Rec.include.filter((v): v is string => typeof v === 'string')
          : undefined;
        const g3 = generateGame3D(g3Include);
        // 🎲 The action town file this call CREATES gets this project's own town seed (src/game/gameSeed.ts, Q-3373).
        this.recipeCreated.delete(ACTION_TOWN_PATH);
        const g3Written = await this.writeRecipeFiles(g3.files, agent);
        const g3Layers = await this.addMissingRecipeLayers(g3.files, agent);
        const g3Seed = this.recipeCreated.has(ACTION_TOWN_PATH) ? await this.ensureGameSeedFile(agent, ['town'], 'generate_game_3d') : false;
        this.scheduleCheckpoint('3D layer');
        // Naming the install is not optional: a 3D layer whose `three` dependency is never added
        // produces an app that cannot build, which is the honest-failure rule applied to a generator.
        // Since 2026-10-04 the dependency is INSTALLED, not named (installRecipeDependencies, called by
        // addMissingRecipeLayers): `g3Layers` says what happened, including when it could not be done.
        return `Wired the 3D layer:\n${g3Written.join('\n')}${g3Seed ? `\nwrote ${GAME_SEED_FILE_PATH} (this game's own town — createActionTown() reads it by itself; never pass a fixed seed)` : ''}\n\n${g3.instructions}${g3Layers}`;
      }

      case 'generate_game_runtime': {
        // THE ENGINE LAYER (admin 2026-08-09). AI-generated games play badly far more often because the
        // model hand-rolls the runtime than because the art is simple: a raw-delta loop makes physics
        // frame-rate dependent, event-driven input drops presses, and allocating bullets in the loop
        // hands the GC work every frame. This ships a runtime that has already solved those, so every
        // later generator (world, enemies, VFX) inherits a correct foundation. Pure generator in
        // GameRuntimeGenerator.ts; no dependency, engine-agnostic.
        const grRec = (input as Record<string, unknown>) || {};
        const grInclude = Array.isArray(grRec.include)
          ? grRec.include.filter((v): v is string => typeof v === 'string')
          : undefined;
        // The rules the user named (gameRules.ts → gameKitRecipeInput) arrive as data and become src/game/gameRules.ts.
        const gr = generateGameRuntime(grInclude, { rules: grRec.rules, combat: grRec.combat, puzzleStarters: Array.isArray(grRec.puzzleStarters) ? grRec.puzzleStarters.filter((v): v is PuzzleStarterId => typeof v === 'string' && Object.prototype.hasOwnProperty.call(PUZZLE_STARTERS, v)) : undefined, rhythmStarter: grRec.rhythmStarter === true, idleStarter: grRec.idleStarter === true, quizStarter: grRec.quizStarter === true, farmingStarter: grRec.farmingStarter === true, customStarter: grRec.customStarter === true, blueprint: grRec.blueprint && typeof grRec.blueprint === 'object' ? grRec.blueprint as never : undefined });
        const grWritten = await this.writeRecipeFiles(gr.files, agent);
        const grLayers = await this.addMissingRecipeLayers(gr.files, agent);
        this.scheduleCheckpoint('game runtime');
        return `Wired the game runtime:\n${grWritten.join('\n')}\n\n${gr.instructions}${grLayers}`;
      }

      case 'generate_character_customizer': {
        // Only when the user asks (admin 2026-11-21): a customization panel for any loaded model (CharacterCustomizerGenerator.ts).
        const cc = generateCharacterCustomizer();
        const ccWritten = await this.writeRecipeFiles(cc.files, agent);
        this.scheduleCheckpoint('character customizer');
        return `Wired the character customizer:\n${ccWritten.join('\n')}\n\n${cc.instructions}`;
      }

      case 'generate_animation': {
        // The audit's last frontend ❌ — micro-interactions were LLM-authored ad hoc, so most builds got
        // a different hand-rolled transition or none at all. Pure generator in MotionGenerator.ts:
        // dependency-free CSS (transform/opacity only, so it stays smooth on low-end phones) plus a
        // scroll-reveal hook, and every effect self-disables under prefers-reduced-motion.
        const motionRec = (input as Record<string, unknown>) || {};
        const motionInclude = Array.isArray(motionRec.include)
          ? motionRec.include.filter((v): v is string => typeof v === 'string')
          : undefined;
        const motion = generateMotion(motionInclude);
        const motionWritten: string[] = [];
        for (const [path, content] of Object.entries(motion.files)) {
          let kind: 'create' | 'modify' = 'create';
          try { await this.actuator.readFile(this.workspaceId, path); kind = 'modify'; } catch { kind = 'create'; }
          await this.actuator.writeFile(this.workspaceId, path, content);
          this.state?.recordFileChange({ path, kind }, agent);
          getWorkspaceMemory(this.workspaceId).indexFile(path, content);
          motionWritten.push(`${kind === 'create' ? 'Created' : 'Updated'} ${path}`);
        }
        this.scheduleCheckpoint('motion pack');
        return `Wired a motion pack:\n${motionWritten.join('\n')}\n\n${motion.instructions}`;
      }

      case 'generate_state': {
        // Roadmap BUILD-NOW #9 — GLOBAL state management (Zustand store + selector hooks). Distinct from
        // generate_ui_states' LOCAL useOptimisticList. Pure generator in FrontendStateGenerator.ts. No env keys.
        const fs = generateFrontendStateIntegration();
        const fsWritten: string[] = [];
        for (const [path, content] of Object.entries(fs.files)) {
          let kind: 'create' | 'modify' = 'create';
          try { await this.actuator.readFile(this.workspaceId, path); kind = 'modify'; } catch { kind = 'create'; }
          await this.actuator.writeFile(this.workspaceId, path, content);
          this.state?.recordFileChange({ path, kind }, agent);
          getWorkspaceMemory(this.workspaceId).indexFile(path, content);
          fsWritten.push(`${kind === 'create' ? 'Created' : 'Updated'} ${path}`);
        }
        this.scheduleCheckpoint('global state store');
        const fsDeps = fs.dependencies.map((d) => `${d.name}@${d.version}`).join(', ');
        return `Wired global state management:\n${fsWritten.join('\n')}\nAdd the dependency: ${fsDeps}\n\n${fs.instructions}`;
      }

      case 'generate_image_optimization': {
        // T2.6 recipe — a sharp server helper + a CLS-safe lazy <img>. Pure generator in ImageOptGenerator.ts.
        const io = generateImageOptimization();
        const ioWritten: string[] = [];
        for (const [path, content] of Object.entries(io.files)) {
          let kind: 'create' | 'modify' = 'create';
          try { await this.actuator.readFile(this.workspaceId, path); kind = 'modify'; } catch { kind = 'create'; }
          await this.actuator.writeFile(this.workspaceId, path, content);
          this.state?.recordFileChange({ path, kind }, agent);
          getWorkspaceMemory(this.workspaceId).indexFile(path, content);
          ioWritten.push(`${kind === 'create' ? 'Created' : 'Updated'} ${path}`);
        }
        this.scheduleCheckpoint('image-optimization');
        const ioDeps = io.dependencies.map((d) => `${d.name}@${d.version}`).join(', ');
        return `Wired image optimization:\n${ioWritten.join('\n')}\nAdd the dependencies: ${ioDeps}\n\n${io.instructions}`;
      }

      case 'generate_sso': {
        // T2.7 recipe — real OIDC SSO (any provider). Pure generator in SsoGenerator.ts. BYO credentials;
        // never overwrites an existing .env.example.
        const sso = generateSsoIntegration();
        const ssoWritten: string[] = [];
        for (const [path, content] of Object.entries(sso.files)) {
          if (path === '.env.example') {
            try { await this.actuator.readFile(this.workspaceId, path); ssoWritten.push(`Kept existing ${path} (add: ${sso.envKeys.join(', ')})`); continue; } catch { /* absent → create */ }
          }
          let kind: 'create' | 'modify' = 'create';
          try { await this.actuator.readFile(this.workspaceId, path); kind = 'modify'; } catch { kind = 'create'; }
          await this.actuator.writeFile(this.workspaceId, path, content);
          this.state?.recordFileChange({ path, kind }, agent);
          getWorkspaceMemory(this.workspaceId).indexFile(path, content);
          ssoWritten.push(`${kind === 'create' ? 'Created' : 'Updated'} ${path}`);
        }
        this.scheduleCheckpoint('sso');
        const ssoDeps = sso.dependencies.map((d) => `${d.name}@${d.version}`).join(', ');
        return `Wired OIDC SSO:\n${ssoWritten.join('\n')}\nAdd the dependencies: ${ssoDeps}\n\n${sso.instructions}`;
      }

      case 'generate_abac': {
        // T2.7 recipe — attribute-based access control (policy registry + authorize guard). Pure generator.
        const abac = generateAbac();
        const abacWritten: string[] = [];
        for (const [path, content] of Object.entries(abac.files)) {
          let kind: 'create' | 'modify' = 'create';
          try { await this.actuator.readFile(this.workspaceId, path); kind = 'modify'; } catch { kind = 'create'; }
          await this.actuator.writeFile(this.workspaceId, path, content);
          this.state?.recordFileChange({ path, kind }, agent);
          getWorkspaceMemory(this.workspaceId).indexFile(path, content);
          abacWritten.push(`${kind === 'create' ? 'Created' : 'Updated'} ${path}`);
        }
        this.scheduleCheckpoint('abac');
        return `Wired ABAC:\n${abacWritten.join('\n')}\n\n${abac.instructions}`;
      }

      case 'generate_metrics': {
        // T2.8 recipe — Prometheus metrics (registry + request middleware + /metrics route) plus the
        // runnable Grafana stack under monitoring/. Pure generator.
        const met = generateMetrics({
          appPort: typeof input?.port === 'number' ? input.port : undefined,
          appName: typeof input?.app_name === 'string' ? input.app_name : undefined,
          includeGrafanaStack: input?.grafana !== false,
        });
        const metWritten: string[] = [];
        for (const [path, content] of Object.entries(met.files)) {
          let kind: 'create' | 'modify' = 'create';
          try { await this.actuator.readFile(this.workspaceId, path); kind = 'modify'; } catch { kind = 'create'; }
          await this.actuator.writeFile(this.workspaceId, path, content);
          this.state?.recordFileChange({ path, kind }, agent);
          getWorkspaceMemory(this.workspaceId).indexFile(path, content);
          metWritten.push(`${kind === 'create' ? 'Created' : 'Updated'} ${path}`);
        }
        this.scheduleCheckpoint('metrics');
        const metDeps = met.dependencies.map((d) => `${d.name}@${d.version}`).join(', ');
        return `Wired Prometheus metrics + Grafana dashboard:\n${metWritten.join('\n')}\nAdd the dependencies: ${metDeps}\n\n${met.instructions}`;
      }

      case 'generate_tracing': {
        // T2.8 recipe — OpenTelemetry distributed tracing (NodeSDK + auto-instrumentation + OTLP). Pure
        // generator in TracingGenerator.ts. BYO collector endpoint; never overwrites an existing .env.example.
        const trc = generateTracing();
        const trcWritten: string[] = [];
        for (const [path, content] of Object.entries(trc.files)) {
          if (path === '.env.example') {
            try { await this.actuator.readFile(this.workspaceId, path); trcWritten.push(`Kept existing ${path} (add: ${trc.envKeys.join(', ')})`); continue; } catch { /* absent → create */ }
          }
          let kind: 'create' | 'modify' = 'create';
          try { await this.actuator.readFile(this.workspaceId, path); kind = 'modify'; } catch { kind = 'create'; }
          await this.actuator.writeFile(this.workspaceId, path, content);
          this.state?.recordFileChange({ path, kind }, agent);
          getWorkspaceMemory(this.workspaceId).indexFile(path, content);
          trcWritten.push(`${kind === 'create' ? 'Created' : 'Updated'} ${path}`);
        }
        this.scheduleCheckpoint('tracing');
        const trcDeps = trc.dependencies.map((d) => `${d.name}@${d.version}`).join(', ');
        return `Wired OpenTelemetry tracing:\n${trcWritten.join('\n')}\nAdd the dependencies: ${trcDeps}\n\n${trc.instructions}`;
      }

      case 'generate_deploy_artifacts': {
        const rec = (input as Record<string, unknown>) || {};
        const includeRaw = Array.isArray(rec.include) ? rec.include.filter((x): x is string => typeof x === 'string') : [];
        const include = new Set(includeRaw.length ? includeRaw : ['docker', 'compose', 'ci']);
        const nodeVersion = optStr(input, 'nodeVersion') || undefined;
        const port = typeof rec.port === 'number' && rec.port > 0 ? rec.port : undefined;
        const installCmd = optStr(input, 'installCmd') || undefined;
        const buildCmd = optStr(input, 'buildCmd') || undefined;
        const startCmd = optStr(input, 'startCmd') || undefined;
        const lintCmd = optStr(input, 'lintCmd') || undefined;
        const testCmd = optStr(input, 'testCmd') || undefined;
        const multiStage = rec.multiStage === false ? false : undefined;
        // Match the generated artifacts to the project's package manager (a pnpm/yarn/bun project
        // otherwise gets a broken `npm ci` workflow/Dockerfile). An explicit installCmd still overrides.
        const packageManager = (include.has('ci') || include.has('docker'))
          ? await this.detectWorkspacePackageManager()
          : undefined;
        const genInput: DeployArtifactInput = {};
        if (include.has('docker')) genInput.docker = { nodeVersion, port, installCmd, buildCmd, startCmd, multiStage, packageManager };
        if (include.has('compose')) genInput.compose = { port, dependencies: getWorkspaceMemory(this.workspaceId).graph().dependencies };
        if (include.has('ci')) genInput.ci = { nodeVersion, installCmd, lintCmd, testCmd, buildCmd, packageManager };
        const artifacts = generateDeployArtifacts(genInput);
        const toWrite: Array<{ path: string; content: string }> = [];
        if (artifacts.dockerfile) toWrite.push({ path: 'Dockerfile', content: artifacts.dockerfile });
        if (artifacts.dockerignore) toWrite.push({ path: '.dockerignore', content: artifacts.dockerignore });
        if (artifacts.dockerCompose) toWrite.push({ path: 'docker-compose.yml', content: artifacts.dockerCompose });
        if (artifacts.ciWorkflow) toWrite.push({ path: '.github/workflows/ci.yml', content: artifacts.ciWorkflow });
        if (toWrite.length === 0) return 'generate_deploy_artifacts: nothing to write — pass include: ["docker","compose","ci"].';
        const written: string[] = [];
        for (const file of toWrite) {
          let kind: 'create' | 'modify' = 'create';
          try {
            await this.actuator.readFile(this.workspaceId, file.path);
            kind = 'modify';
          } catch {
            kind = 'create';
          }
          await this.actuator.writeFile(this.workspaceId, file.path, file.content);
          this.state?.recordFileChange({ path: file.path, kind }, agent);
          getWorkspaceMemory(this.workspaceId).indexFile(file.path, file.content);
          written.push(`${kind === 'create' ? 'Created' : 'Updated'} ${file.path}`);
        }
        this.scheduleCheckpoint('deploy artifacts');
        return `Generated ${written.length} deployment artifact(s):\n${written.join('\n')}`;
      }

      case 'generate_deploy_config': {
        // Roadmap BUILD-NOW #7 — platform deploy config for a git-push PaaS (Railway/Render/Fly). Pure
        // generator in DeployConfigGenerator.ts; emits the one config file the target needs. No env keys.
        const dcTarget = optStr(input, 'target');
        if (!isDeployTarget(dcTarget)) return 'generate_deploy_config: pass target = "railway" | "render" | "fly".';
        const dc = generateDeployConfig(dcTarget);
        const dcWritten: string[] = [];
        for (const [path, content] of Object.entries(dc.files)) {
          let kind: 'create' | 'modify' = 'create';
          try { await this.actuator.readFile(this.workspaceId, path); kind = 'modify'; } catch { kind = 'create'; }
          await this.actuator.writeFile(this.workspaceId, path, content);
          this.state?.recordFileChange({ path, kind }, agent);
          getWorkspaceMemory(this.workspaceId).indexFile(path, content);
          dcWritten.push(`${kind === 'create' ? 'Created' : 'Updated'} ${path}`);
        }
        this.scheduleCheckpoint(`deploy config (${dcTarget})`);
        return `Wired ${dcTarget} deploy config:\n${dcWritten.join('\n')}\n\n${dc.instructions}`;
      }

      case 'generate_iac': {
        // GA-15 — Infrastructure-as-Code: real Kubernetes manifests + a Helm chart + Cloud Run Terraform,
        // generated deterministically from the app's image/port/env. Pure builders in IaCGenerator.ts.
        const rec = (input as Record<string, unknown>) || {};
        const includeRaw = Array.isArray(rec.include) ? rec.include.filter((x): x is string => typeof x === 'string') : [];
        const include = new Set(includeRaw.length ? includeRaw : ['k8s', 'helm', 'terraform', 'ansible']);
        const port = typeof rec.port === 'number' && rec.port > 0 ? rec.port : undefined;
        const replicas = typeof rec.replicas === 'number' && rec.replicas > 0 ? rec.replicas : undefined;
        const env = Array.isArray(rec.env) ? rec.env.filter((x): x is string => typeof x === 'string') : undefined;
        const iacOpts: IaCOptions = {
          appName: optStr(input, 'appName') || undefined,
          image: optStr(input, 'image') || undefined,
          port, replicas, env,
          host: optStr(input, 'host') || undefined,
          healthPath: optStr(input, 'healthPath') || undefined,
        };
        const all: Record<string, string> = {};
        if (include.has('k8s')) all['k8s/manifests.yaml'] = generateK8sManifests(iacOpts);
        if (include.has('helm')) Object.assign(all, generateHelmChart(iacOpts));
        if (include.has('terraform')) Object.assign(all, generateTerraformCloudRun(iacOpts));
        if (include.has('ansible')) Object.assign(all, generateAnsiblePlaybook(iacOpts));
        const iacPaths = Object.keys(all);
        if (iacPaths.length === 0) return 'generate_iac: nothing to write — pass include: ["k8s","helm","terraform","ansible"].';
        const iacWritten: string[] = [];
        for (const p of iacPaths) {
          let kind: 'create' | 'modify' = 'create';
          try { await this.actuator.readFile(this.workspaceId, p); kind = 'modify'; } catch { kind = 'create'; }
          await this.actuator.writeFile(this.workspaceId, p, all[p]);
          this.state?.recordFileChange({ path: p, kind }, agent);
          iacWritten.push(`${kind === 'create' ? 'Created' : 'Updated'} ${p}`);
        }
        this.scheduleCheckpoint('iac artifacts');
        return `Generated ${iacWritten.length} IaC artifact(s) (kubectl apply / helm install / terraform apply):\n${iacWritten.join('\n')}`;
      }

      case 'scan_vulnerabilities': {
        // GA-13 — real CVE/OSV supply-chain scan of the declared dependencies against OSV.dev. Honest:
        // an unreachable API reports "scan unavailable", NEVER a fake clean bill of health. Logic + parsing
        // in VulnScanner.ts (unit-tested with an injected fetch); the live HTTP call runs in the sandbox.
        let pkgJson: string | undefined;
        try { pkgJson = await this.actuator.readFile(this.workspaceId, 'package.json'); } catch { pkgJson = undefined; }
        if (typeof pkgJson !== 'string') return 'scan_vulnerabilities: no package.json in the workspace — nothing to scan.';
        let lockJson: string | undefined;
        try { lockJson = await this.actuator.readFile(this.workspaceId, 'package-lock.json'); } catch { lockJson = undefined; }
        const deps = resolveDependencies(pkgJson, lockJson);
        const result = await scanVulnerabilities(deps);
        if (result.ok && result.findings.length > 0) {
          getWorkspaceMemory(this.workspaceId).recordAudit(`scan_vulnerabilities: ${result.findings.length} vulnerable dep(s) (e.g. ${result.findings[0].package}).`);
        }
        return vulnScanSummary(result);
      }

      case 'check_licenses': {
        // PPIPE-gates — license/copyleft advisory over the app's package-lock.json (SPDX classification
        // via SBOMGenerator). Flags strong-copyleft (GPL/AGPL) deps that could impose source-disclosure
        // obligations. Pure analysis (no network); advisory only, never blocks. Parity with the on-demand
        // scan_vulnerabilities CVE tool; the automatic build-end wiring is a separate slice.
        let lockRaw: string | undefined;
        try { lockRaw = await this.actuator.readFile(this.workspaceId, 'package-lock.json'); } catch { lockRaw = undefined; }
        if (typeof lockRaw !== 'string') return 'check_licenses: no package-lock.json in the workspace — run an install first, then re-check.';
        let lock: unknown;
        try { lock = JSON.parse(lockRaw); } catch { return 'check_licenses: package-lock.json is not valid JSON — cannot classify licenses.'; }
        const analysis = analyzeAppDependencies(lock);
        const summary = licenseAdvisorySummary(analysis);
        if (analysis.hasCopyleftRisk) {
          getWorkspaceMemory(this.workspaceId).recordAudit(`check_licenses: ${analysis.copyleft.strong.length} strong-copyleft dep(s) (e.g. ${analysis.copyleft.strong[0].name}).`);
        }
        return summary || 'check_licenses: no dependency components found in the lockfile.';
      }

      case 'threat_model': {
        // GA-13 — threat model over the app's OWN code (not deps): high-precision STRIDE-style scan for a
        // client-shipped secret, wildcard CORS + credentials, SQL string-interpolation, XSS via
        // dangerouslySetInnerHTML from a non-constant, and eval on a non-literal. Pure; advisory only.
        let files: string[];
        try { files = await this.actuator.listFiles(this.workspaceId); }
        catch { return 'threat_model: failed to list workspace files.'; }
        const CODE = /\.(t|j)sx?$/;
        const SKIP = /(node_modules|dist|build|coverage|\.next|\.git)/;
        const codeFiles = files.filter((f) => CODE.test(f) && !SKIP.test(f)).slice(0, 300);
        const sources: { path: string; content: string }[] = [];
        for (const f of codeFiles) {
          try { sources.push({ path: f, content: await this.actuator.readFile(this.workspaceId, f) }); }
          catch { /* skip unreadable */ }
        }
        const findings = analyzeThreatModel(sources);
        if (findings.some((x) => x.severity === 'high')) {
          getWorkspaceMemory(this.workspaceId).recordAudit(`threat_model: ${findings.filter((x) => x.severity === 'high').length} high-severity issue(s) (e.g. ${findings[0].kind}).`);
        }
        return threatModelSummary(findings) || 'threat_model: no high-signal security issues found in the app\'s own code.';
      }

      case 'run_migrations': {
        // GA-10 — apply the database schema before the app runs. Detects the migration tool (Prisma/Knex/
        // Drizzle/TypeORM/Sequelize/Flyway/Alembic) deterministically, then RUNS each command in the sandbox
        // and reports the REAL exit code + output — never a fake "migrated ✓". Detection is pure + tested;
        // execution rides the actuator. `dryRun: true` reports the plan without running it.
        const dryRun = (input as Record<string, unknown>)?.dryRun === true;
        let pkgJson: string | undefined;
        try { pkgJson = await this.actuator.readFile(this.workspaceId, 'package.json'); } catch { pkgJson = undefined; }
        const files = await this.actuator.listFiles(this.workspaceId).catch(() => [] as string[]);
        const plans = detectMigrationPlan(files.filter((p) => !/^(node_modules|\.git)\//.test(p)), pkgJson);
        // GA-6 — read the persisted migration history back so the agent SEES what schema was already
        // applied (and when / whether it succeeded) before it re-runs. Best-effort; never blocks.
        const histBlock = summarizeMigrationHistory(await loadMigrationHistory(this.workspaceId).catch(() => []));
        const histPrefix = histBlock ? `${histBlock}\n\n` : '';
        if (plans.length === 0 || dryRun) return `${histPrefix}${migrationPlanSummary(plans)}`;
        const out: string[] = [];
        let allOk = true;
        for (const plan of plans) {
          const exitCodes: number[] = [];
          let planOk = true;
          for (const cmd of plan.commands) {
            let r: { exitCode: number; stdout: string; stderr: string; display: string };
            try { r = await this.runShellLikeBash(cmd, agent, { forceSecrets: true }); }
            catch (e) {
              const msg = e instanceof Error ? e.message : String(e);
              r = { exitCode: 1, stdout: '', stderr: msg, display: redactSecrets(msg) };
            }
            const ok = r.exitCode === 0;
            allOk = allOk && ok;
            planOk = planOk && ok;
            exitCodes.push(r.exitCode);
            const tail = r.display.slice(-600);
            out.push(`${ok ? '✓' : '✗'} [${plan.tool}] ${cmd} → exit ${r.exitCode}${ok ? '' : `\n${tail}`}`);
            if (!ok) break; // a failed step blocks the rest of this tool's chain — report honestly, don't push on
          }
          // GA-6 — persist THIS plan's run (tool, commands, outcome, exit codes) so a later build remembers it.
          void recordMigrationRun(this.workspaceId, {
            tool: plan.tool,
            commands: [...plan.commands],
            ok: planOk,
            exitCodes,
            ranAt: new Date().toISOString(),
          });
        }
        if (!allOk) getWorkspaceMemory(this.workspaceId).recordAudit('run_migrations: a migration command failed.');
        return `${histPrefix}${allOk ? '✅ Migrations applied.' : '⚠️ Migration FAILED (schema may be incomplete — fix before relying on the DB).'}\n${out.join('\n')}`;
      }

      case 'generate_db_config': {
        // db-provision (BYO half): wire the app to CONNECT to the user's own database (Supabase/Neon/
        // Firebase/Postgres) — a real client module + .env.example keys + the dependency. The user pastes
        // their credentials (NavBharatAI never stores them); one-click AUTO-CREATE of the DB needs an
        // external broker and is not this tool. Pure generator in DbConfigGenerator.ts.
        const provider = optStr(input, 'provider');
        if (!isDbProvider(provider)) return 'generate_db_config: pass provider = "supabase" | "neon" | "firebase" | "postgres".';
        const cfg = generateDbConfig(provider);
        const dbWritten: string[] = [];
        for (const [path, content] of Object.entries(cfg.files)) {
          // Never clobber an existing .env.example the user may have filled — only create it if absent.
          if (path === '.env.example') {
            try { await this.actuator.readFile(this.workspaceId, path); dbWritten.push(`Kept existing ${path} (add: ${cfg.envKeys.join(', ')})`); continue; } catch { /* absent → create */ }
          }
          let kind: 'create' | 'modify' = 'create';
          try { await this.actuator.readFile(this.workspaceId, path); kind = 'modify'; } catch { kind = 'create'; }
          await this.actuator.writeFile(this.workspaceId, path, content);
          this.state?.recordFileChange({ path, kind }, agent);
          getWorkspaceMemory(this.workspaceId).indexFile(path, content);
          dbWritten.push(`${kind === 'create' ? 'Created' : 'Updated'} ${path}`);
        }
        this.scheduleCheckpoint('db config');
        return `Wired ${provider} database connection:\n${dbWritten.join('\n')}\nAdd the dependency: ${cfg.dependency.name}@${cfg.dependency.version}\n\n${cfg.instructions}`;
      }

      case 'generate_payment': {
        // U-4 recipe — a real Bring-Your-Own-keys payment integration (Razorpay/Stripe): a server route
        // (order/session + signature verification) + a client checkout helper. The user pastes their keys
        // into .env (NavBharatAI never stores them). Pure generator in PaymentGenerator.ts.
        const pProvider = optStr(input, 'provider');
        if (!isPaymentProvider(pProvider)) return 'generate_payment: pass provider = "cashfree" | "razorpay" | "stripe".';
        // No server ⇒ nothing to mount the route in, and nothing is written (see projectHasServer).
        {
          const pkgText = await this.actuator.readFile(this.workspaceId, 'package.json').catch(() => null);
          const paths = await this.actuator.listFiles(this.workspaceId).catch(() => [] as string[]);
          if (!projectHasServer(pkgText, paths)) {
            if (pProvider !== 'razorpay' || !this.onServerlessPayment) return noServerPaymentGuidance(pProvider);
            return this.setUpServerlessPayment(optStr(input, 'table'), agent);
          }
        }
        const pcfg = generatePaymentIntegration(pProvider);
        const payWritten: string[] = [];
        for (const [path, content] of Object.entries(pcfg.files)) {
          if (path === '.env.example') {
            try { await this.actuator.readFile(this.workspaceId, path); payWritten.push(`Kept existing ${path} (add: ${pcfg.envKeys.join(', ')})`); continue; } catch { /* absent → create */ }
          }
          let kind: 'create' | 'modify' = 'create';
          try { await this.actuator.readFile(this.workspaceId, path); kind = 'modify'; } catch { kind = 'create'; }
          await this.actuator.writeFile(this.workspaceId, path, content);
          this.state?.recordFileChange({ path, kind }, agent);
          getWorkspaceMemory(this.workspaceId).indexFile(path, content);
          payWritten.push(`${kind === 'create' ? 'Created' : 'Updated'} ${path}`);
        }
        this.scheduleCheckpoint('payment integration');
        const payDep = pcfg.dependency ? `\nAdd the dependency: ${pcfg.dependency.name}@${pcfg.dependency.version}` : '\nNo dependency needed (uses the platform fetch + node:crypto).';
        return `Wired ${pProvider} payments:\n${payWritten.join('\n')}${payDep}\n\n${pcfg.instructions}`;
      }

      case 'generate_email': {
        // U-4 recipe — a real BYO transactional-email helper (Resend/SendGrid). Pure generator in EmailGenerator.ts.
        const eProvider = optStr(input, 'provider');
        if (!isEmailProvider(eProvider)) return 'generate_email: pass provider = "resend" | "sendgrid".';
        const ecfg = generateEmailIntegration(eProvider);
        const emWritten: string[] = [];
        for (const [path, content] of Object.entries(ecfg.files)) {
          if (path === '.env.example') {
            try { await this.actuator.readFile(this.workspaceId, path); emWritten.push(`Kept existing ${path} (add: ${ecfg.envKeys.join(', ')})`); continue; } catch { /* absent → create */ }
          }
          let kind: 'create' | 'modify' = 'create';
          try { await this.actuator.readFile(this.workspaceId, path); kind = 'modify'; } catch { kind = 'create'; }
          await this.actuator.writeFile(this.workspaceId, path, content);
          this.state?.recordFileChange({ path, kind }, agent);
          getWorkspaceMemory(this.workspaceId).indexFile(path, content);
          emWritten.push(`${kind === 'create' ? 'Created' : 'Updated'} ${path}`);
        }
        this.scheduleCheckpoint('email integration');
        return `Wired ${eProvider} email:\n${emWritten.join('\n')}\nAdd the dependency: ${ecfg.dependency.name}@${ecfg.dependency.version}\n\n${ecfg.instructions}`;
      }

      case 'analyze_service_split': {
        // ROADMAP §2 — turns the coupling score into a priced split decision. READ-ONLY: it never
        // rewrites the app, because auto-splitting a working app is a harmful refactor, not a feature.
        const { files: splitFiles } = await collectWorkspaceFiles(this.actuator, this.workspaceId);
        const split = analyzeServiceSplit(splitFiles);
        const seamLines = split.seams.slice(0, 8).map((s) => `- ${s.cluster} [${s.verdict}] ${s.reason}`);
        return `${split.verdict}\n\nLooked at ${split.filesScanned} files.\n${seamLines.join('\n')}`;
      }

      case 'setup_architecture': {
        const archStyle = optStr(input, 'style');
        if (!isArchitectureStyle(archStyle)) return 'setup_architecture: pass style = "clean" | "ddd" | "mvc" | "hexagonal".';
        const arch = generateArchitectureScaffold(archStyle);
        const archWritten: string[] = [];
        for (const [path, content] of Object.entries(arch.files)) {
          let kind: 'create' | 'modify' = 'create';
          try { await this.actuator.readFile(this.workspaceId, path); kind = 'modify'; } catch { kind = 'create'; }
          await this.actuator.writeFile(this.workspaceId, path, content);
          this.state?.recordFileChange({ path, kind }, agent);
          getWorkspaceMemory(this.workspaceId).indexFile(path, content);
          archWritten.push(`${kind === 'create' ? 'Created' : 'Updated'} ${path}`);
        }
        this.scheduleCheckpoint('architecture scaffold');
        return `${archWritten.join('\n')}\nAdd the dependency: ${arch.dependencies.map((d) => `${d.name}@${d.version}`).join(', ')}\n\n${arch.instructions}`;
      }

      case 'generate_mcp_server': {
        // ROADMAP §2 — the USER's app becomes usable from Claude Desktop / Cursor. Pure generator.
        const mcpTables = normalizeMcpTables((input as Record<string, unknown>)?.tables);
        if (!mcpTables.ok) return `generate_mcp_server: ${mcpTables.message}`;
        const mcpCfg = generateMcpServer({
          tables: mcpTables.tables,
          allowWrites: (input as Record<string, unknown>)?.allowWrites === true,
          appName: optStr(input, 'appName') || undefined,
        });
        const mcpWritten: string[] = [];
        for (const [path, content] of Object.entries(mcpCfg.files)) {
          let kind: 'create' | 'modify' = 'create';
          try { await this.actuator.readFile(this.workspaceId, path); kind = 'modify'; } catch { kind = 'create'; }
          await this.actuator.writeFile(this.workspaceId, path, content);
          this.state?.recordFileChange({ path, kind }, agent);
          getWorkspaceMemory(this.workspaceId).indexFile(path, content);
          mcpWritten.push(`${kind === 'create' ? 'Created' : 'Updated'} ${path}`);
        }
        this.scheduleCheckpoint('MCP server');
        const mcpDeps = mcpCfg.dependencies.map((d) => `${d.name}@${d.version}`).join(', ');
        return `${mcpWritten.join('\n')}\nAdd the dependencies: ${mcpDeps}\n\n${mcpCfg.instructions}`;
      }

      case 'generate_storage': {
        // U-4 recipe — authenticated, byte-bounded BYO uploads with a durable quota. Pure generator.
        const sProvider = optStr(input, 'provider');
        if (!isStorageProvider(sProvider)) return 'generate_storage: pass provider = "supabase" (zero setup) | "s3" | "cloudinary".';
        const scfg = generateStorageIntegration(sProvider);
        const stWritten: string[] = [];
        for (const [path, content] of Object.entries(scfg.files)) {
          if (path === '.env.example') {
            try { await this.actuator.readFile(this.workspaceId, path); stWritten.push(`Kept existing ${path} (add: ${scfg.envKeys.join(', ')})`); continue; } catch { /* absent → create */ }
          }
          let kind: 'create' | 'modify' = 'create';
          try { await this.actuator.readFile(this.workspaceId, path); kind = 'modify'; } catch { kind = 'create'; }
          await this.actuator.writeFile(this.workspaceId, path, content);
          this.state?.recordFileChange({ path, kind }, agent);
          getWorkspaceMemory(this.workspaceId).indexFile(path, content);
          stWritten.push(`${kind === 'create' ? 'Created' : 'Updated'} ${path}`);
        }
        this.scheduleCheckpoint('storage integration');
        const deps = scfg.dependencies.map((d) => `${d.name}@${d.version}`).join(', ');
        return `Wired ${sProvider} file uploads:\n${stWritten.join('\n')}\nAdd the dependencies: ${deps}\n\n${scfg.instructions}`;
      }

      case 'generate_realtime': {
        // U-4 recipe — real BYO realtime pub/sub (Pusher/Ably): server publish() + client subscribe() that
        // returns an unsubscribe cleanup. Pure generator in RealtimeGenerator.ts.
        const rtProvider = optStr(input, 'provider');
        if (!isRealtimeProvider(rtProvider)) return 'generate_realtime: pass provider = "pusher" | "ably".';
        const rcfg = generateRealtimeIntegration(rtProvider);
        const rtWritten: string[] = [];
        for (const [path, content] of Object.entries(rcfg.files)) {
          if (path === '.env.example') {
            try { await this.actuator.readFile(this.workspaceId, path); rtWritten.push(`Kept existing ${path} (add: ${rcfg.envKeys.join(', ')})`); continue; } catch { /* absent → create */ }
          }
          let kind: 'create' | 'modify' = 'create';
          try { await this.actuator.readFile(this.workspaceId, path); kind = 'modify'; } catch { kind = 'create'; }
          await this.actuator.writeFile(this.workspaceId, path, content);
          this.state?.recordFileChange({ path, kind }, agent);
          getWorkspaceMemory(this.workspaceId).indexFile(path, content);
          rtWritten.push(`${kind === 'create' ? 'Created' : 'Updated'} ${path}`);
        }
        this.scheduleCheckpoint('realtime integration');
        const rtDeps = rcfg.dependencies.map((d) => `${d.name}@${d.version}`).join(', ');
        return `Wired ${rtProvider} realtime:\n${rtWritten.join('\n')}\nAdd the dependencies: ${rtDeps}\n\n${rcfg.instructions}`;
      }

      case 'generate_search': {
        // U-4 recipe — real BYO full-text search (Algolia/Meilisearch): server indexer (admin key) + client
        // search (search-only key). Pure generator in SearchGenerator.ts.
        const scProvider = optStr(input, 'provider');
        if (!isSearchProvider(scProvider)) return 'generate_search: pass provider = "algolia" | "meilisearch".';
        const sccfg = generateSearchIntegration(scProvider);
        const scWritten: string[] = [];
        for (const [path, content] of Object.entries(sccfg.files)) {
          if (path === '.env.example') {
            try { await this.actuator.readFile(this.workspaceId, path); scWritten.push(`Kept existing ${path} (add: ${sccfg.envKeys.join(', ')})`); continue; } catch { /* absent → create */ }
          }
          let kind: 'create' | 'modify' = 'create';
          try { await this.actuator.readFile(this.workspaceId, path); kind = 'modify'; } catch { kind = 'create'; }
          await this.actuator.writeFile(this.workspaceId, path, content);
          this.state?.recordFileChange({ path, kind }, agent);
          getWorkspaceMemory(this.workspaceId).indexFile(path, content);
          scWritten.push(`${kind === 'create' ? 'Created' : 'Updated'} ${path}`);
        }
        this.scheduleCheckpoint('search integration');
        const scDeps = sccfg.dependencies.map((d) => `${d.name}@${d.version}`).join(', ');
        return `Wired ${scProvider} search:\n${scWritten.join('\n')}\nAdd the dependencies: ${scDeps}\n\n${sccfg.instructions}`;
      }

      case 'generate_otp': {
        // U-4 recipe — real BYO phone-OTP verification (MSG91 India-first / Twilio Verify): a server route that
        // sends + verifies the OTP server-side + a client sendOtp/verifyOtp helper. Pure generator in
        // OtpGenerator.ts. MSG91 uses global fetch (no dependency); Twilio needs the `twilio` package.
        const oProvider = optStr(input, 'provider');
        if (!isOtpProvider(oProvider)) return 'generate_otp: pass provider = "msg91" | "twilio".';
        const ocfg = generateOtpIntegration(oProvider);
        const otpWritten: string[] = [];
        for (const [path, content] of Object.entries(ocfg.files)) {
          if (path === '.env.example') {
            try { await this.actuator.readFile(this.workspaceId, path); otpWritten.push(`Kept existing ${path} (add: ${ocfg.envKeys.join(', ')})`); continue; } catch { /* absent → create */ }
          }
          let kind: 'create' | 'modify' = 'create';
          try { await this.actuator.readFile(this.workspaceId, path); kind = 'modify'; } catch { kind = 'create'; }
          await this.actuator.writeFile(this.workspaceId, path, content);
          this.state?.recordFileChange({ path, kind }, agent);
          getWorkspaceMemory(this.workspaceId).indexFile(path, content);
          otpWritten.push(`${kind === 'create' ? 'Created' : 'Updated'} ${path}`);
        }
        this.scheduleCheckpoint('otp integration');
        const otpDepLine = ocfg.dependency ? `\nAdd the dependency: ${ocfg.dependency.name}@${ocfg.dependency.version}` : '\n(No npm dependency needed — MSG91 v5 is called with the built-in fetch.)';
        return `Wired ${oProvider} phone-OTP:\n${otpWritten.join('\n')}${otpDepLine}\n\n${ocfg.instructions}`;
      }

      case 'generate_totp': {
        // Breadth recipe — RFC 6238 authenticator-app 2FA (server/lib/totp.ts): dependency-free node:crypto
        // secret + otpauth:// URI + constant-time verify with drift window. Distinct from generate_otp (SMS).
        // Pure generator in TotpGenerator.ts. No env keys.
        const totp = generateTotpIntegration();
        const totpWritten: string[] = [];
        for (const [path, content] of Object.entries(totp.files)) {
          let kind: 'create' | 'modify' = 'create';
          try { await this.actuator.readFile(this.workspaceId, path); kind = 'modify'; } catch { kind = 'create'; }
          await this.actuator.writeFile(this.workspaceId, path, content);
          this.state?.recordFileChange({ path, kind }, agent);
          getWorkspaceMemory(this.workspaceId).indexFile(path, content);
          totpWritten.push(`${kind === 'create' ? 'Created' : 'Updated'} ${path}`);
        }
        this.scheduleCheckpoint('totp 2fa');
        return `Wired authenticator-app 2FA (TOTP):\n${totpWritten.join('\n')}\n(No npm dependency needed — RFC 6238 via node:crypto.)\n\n${totp.instructions}`;
      }

      case 'generate_indian_validators': {
        // U-4 recipe — Indian identity/format validators (server/lib/indianValidators.ts): PAN/GSTIN/Aadhaar/
        // IFSC/PIN/UPI/mobile, with the REAL GSTIN mod-36 + Aadhaar Verhoeff checksums. Dependency-free.
        const ivcfg = generateIndianValidatorsIntegration();
        const ivWritten: string[] = [];
        { const runner = await this.declareVitestForRecipeTests(ivcfg.files, agent); if (runner) ivWritten.push(runner); }
        for (const [path, content] of Object.entries(ivcfg.files)) {
          let kind: 'create' | 'modify' = 'create';
          try { await this.actuator.readFile(this.workspaceId, path); kind = 'modify'; } catch { kind = 'create'; }
          await this.actuator.writeFile(this.workspaceId, path, content);
          this.state?.recordFileChange({ path, kind }, agent);
          getWorkspaceMemory(this.workspaceId).indexFile(path, content);
          ivWritten.push(`${kind === 'create' ? 'Created' : 'Updated'} ${path}`);
        }
        this.scheduleCheckpoint('indian validators');
        return `Wired Indian validators:\n${ivWritten.join('\n')}\n(No npm dependency needed — real GSTIN/Aadhaar checksums.)\n\n${ivcfg.instructions}`;
      }

      case 'generate_analytics': {
        // U-4 recipe — real BYO product analytics (PostHog/Mixpanel): a server capture helper (private key) +
        // a client init/track/identify helper (public key). Pure generator in AnalyticsGenerator.ts.
        const anProvider = optStr(input, 'provider');
        if (!isAnalyticsProvider(anProvider)) return 'generate_analytics: pass provider = "posthog" | "mixpanel".';
        const ancfg = generateAnalyticsIntegration(anProvider);
        const anWritten: string[] = [];
        for (const [path, content] of Object.entries(ancfg.files)) {
          if (path === '.env.example') {
            try { await this.actuator.readFile(this.workspaceId, path); anWritten.push(`Kept existing ${path} (add: ${ancfg.envKeys.join(', ')})`); continue; } catch { /* absent → create */ }
          }
          let kind: 'create' | 'modify' = 'create';
          try { await this.actuator.readFile(this.workspaceId, path); kind = 'modify'; } catch { kind = 'create'; }
          await this.actuator.writeFile(this.workspaceId, path, content);
          this.state?.recordFileChange({ path, kind }, agent);
          getWorkspaceMemory(this.workspaceId).indexFile(path, content);
          anWritten.push(`${kind === 'create' ? 'Created' : 'Updated'} ${path}`);
        }
        this.scheduleCheckpoint('analytics integration');
        const anDeps = ancfg.dependencies.map((d) => `${d.name}@${d.version}`).join(', ');
        return `Wired ${anProvider} analytics:\n${anWritten.join('\n')}\nAdd the dependencies: ${anDeps}\n\n${ancfg.instructions}`;
      }

      case 'generate_map': {
        // U-4 recipe — real BYO interactive maps (Google Maps/Mapbox): a client createMap/addMarker helper
        // using the PUBLIC browser map key. Pure generator in MapGenerator.ts.
        const mpProvider = optStr(input, 'provider');
        if (!isMapProvider(mpProvider)) return 'generate_map: pass provider = "googlemaps" | "mapbox".';
        const mpcfg = generateMapIntegration(mpProvider);
        const mpWritten: string[] = [];
        for (const [path, content] of Object.entries(mpcfg.files)) {
          if (path === '.env.example') {
            try { await this.actuator.readFile(this.workspaceId, path); mpWritten.push(`Kept existing ${path} (add: ${mpcfg.envKeys.join(', ')})`); continue; } catch { /* absent → create */ }
          }
          let kind: 'create' | 'modify' = 'create';
          try { await this.actuator.readFile(this.workspaceId, path); kind = 'modify'; } catch { kind = 'create'; }
          await this.actuator.writeFile(this.workspaceId, path, content);
          this.state?.recordFileChange({ path, kind }, agent);
          getWorkspaceMemory(this.workspaceId).indexFile(path, content);
          mpWritten.push(`${kind === 'create' ? 'Created' : 'Updated'} ${path}`);
        }
        this.scheduleCheckpoint('map integration');
        const mpDeps = mpcfg.dependencies.map((d) => `${d.name}@${d.version}`).join(', ');
        return `Wired ${mpProvider} maps:\n${mpWritten.join('\n')}\nAdd the dependencies: ${mpDeps}\n\n${mpcfg.instructions}`;
      }

      case 'generate_jobs': {
        // U-4 recipe — real BYO background jobs / task queue (BullMQ over Redis / pg-boss over Postgres): a
        // server enqueueJob + processJobs helper. Pure generator in JobsGenerator.ts.
        const jbProvider = optStr(input, 'provider');
        if (!isJobsProvider(jbProvider)) return 'generate_jobs: pass provider = "bullmq" | "pgboss".';
        const jbcfg = generateJobsIntegration(jbProvider);
        const jbWritten: string[] = [];
        for (const [path, content] of Object.entries(jbcfg.files)) {
          if (path === '.env.example') {
            try { await this.actuator.readFile(this.workspaceId, path); jbWritten.push(`Kept existing ${path} (add: ${jbcfg.envKeys.join(', ')})`); continue; } catch { /* absent → create */ }
          }
          let kind: 'create' | 'modify' = 'create';
          try { await this.actuator.readFile(this.workspaceId, path); kind = 'modify'; } catch { kind = 'create'; }
          await this.actuator.writeFile(this.workspaceId, path, content);
          this.state?.recordFileChange({ path, kind }, agent);
          getWorkspaceMemory(this.workspaceId).indexFile(path, content);
          jbWritten.push(`${kind === 'create' ? 'Created' : 'Updated'} ${path}`);
        }
        this.scheduleCheckpoint('jobs integration');
        const jbDeps = jbcfg.dependencies.map((d) => `${d.name}@${d.version}`).join(', ');
        return `Wired ${jbProvider} background jobs:\n${jbWritten.join('\n')}\nAdd the dependencies: ${jbDeps}\n\n${jbcfg.instructions}`;
      }

      case 'generate_scheduler': {
        // U-4 recipe — dependency-free in-process job scheduler (server/lib/scheduler.ts): scheduleEvery +
        // scheduleDailyUtc (drift-free, error-isolated). Distinct from generate_jobs (queue). Pure generator
        // in SchedulerGenerator.ts. No env keys.
        const schcfg = generateSchedulerIntegration();
        const schWritten: string[] = [];
        for (const [path, content] of Object.entries(schcfg.files)) {
          let kind: 'create' | 'modify' = 'create';
          try { await this.actuator.readFile(this.workspaceId, path); kind = 'modify'; } catch { kind = 'create'; }
          await this.actuator.writeFile(this.workspaceId, path, content);
          this.state?.recordFileChange({ path, kind }, agent);
          getWorkspaceMemory(this.workspaceId).indexFile(path, content);
          schWritten.push(`${kind === 'create' ? 'Created' : 'Updated'} ${path}`);
        }
        this.scheduleCheckpoint('scheduler');
        return `Wired job scheduler:\n${schWritten.join('\n')}\n(No npm dependency needed — native timers.)\n\n${schcfg.instructions}`;
      }

      case 'generate_sms': {
        // U-4 recipe — real BYO transactional SMS (Twilio/Vonage): a server sendSms(to, body) helper. Distinct
        // from generate_otp (login/verification). Pure generator in SmsGenerator.ts.
        const smProvider = optStr(input, 'provider');
        if (!isSmsProvider(smProvider)) return 'generate_sms: pass provider = "twilio" | "vonage".';
        const smcfg = generateSmsIntegration(smProvider);
        const smWritten: string[] = [];
        for (const [path, content] of Object.entries(smcfg.files)) {
          if (path === '.env.example') {
            try { await this.actuator.readFile(this.workspaceId, path); smWritten.push(`Kept existing ${path} (add: ${smcfg.envKeys.join(', ')})`); continue; } catch { /* absent → create */ }
          }
          let kind: 'create' | 'modify' = 'create';
          try { await this.actuator.readFile(this.workspaceId, path); kind = 'modify'; } catch { kind = 'create'; }
          await this.actuator.writeFile(this.workspaceId, path, content);
          this.state?.recordFileChange({ path, kind }, agent);
          getWorkspaceMemory(this.workspaceId).indexFile(path, content);
          smWritten.push(`${kind === 'create' ? 'Created' : 'Updated'} ${path}`);
        }
        this.scheduleCheckpoint('sms integration');
        return `Wired ${smProvider} transactional SMS:\n${smWritten.join('\n')}\nAdd the dependency: ${smcfg.dependency.name}@${smcfg.dependency.version}\n\n${smcfg.instructions}`;
      }

      case 'generate_password': {
        // U-4 recipe — secure password hashing (bcryptjs): hashPassword + verifyPassword + needsRehash
        // (server/lib/password.ts). Complements generate_auth (session AFTER verify). Pure generator in
        // PasswordGenerator.ts. No env keys.
        const pwcfg = generatePasswordIntegration();
        const pwWritten: string[] = [];
        for (const [path, content] of Object.entries(pwcfg.files)) {
          let kind: 'create' | 'modify' = 'create';
          try { await this.actuator.readFile(this.workspaceId, path); kind = 'modify'; } catch { kind = 'create'; }
          await this.actuator.writeFile(this.workspaceId, path, content);
          this.state?.recordFileChange({ path, kind }, agent);
          getWorkspaceMemory(this.workspaceId).indexFile(path, content);
          pwWritten.push(`${kind === 'create' ? 'Created' : 'Updated'} ${path}`);
        }
        this.scheduleCheckpoint('password hashing');
        return `Wired password hashing:\n${pwWritten.join('\n')}\nAdd the dependency: ${pwcfg.dependency.name}@${pwcfg.dependency.version}\n\n${pwcfg.instructions}`;
      }

      case 'generate_ratelimit': {
        // U-4 recipe — real API rate limiting (express-rate-limit) with a "memory" (single instance) or
        // "redis" (distributed) store. Pure generator in RateLimitGenerator.ts.
        const rlStore = optStr(input, 'store');
        if (!isRateLimitStore(rlStore)) return 'generate_ratelimit: pass store = "memory" | "redis".';
        const rlcfg = generateRateLimitIntegration(rlStore);
        const rlWritten: string[] = [];
        for (const [path, content] of Object.entries(rlcfg.files)) {
          if (path === '.env.example') {
            try { await this.actuator.readFile(this.workspaceId, path); rlWritten.push(`Kept existing ${path} (add: ${rlcfg.envKeys.join(', ')})`); continue; } catch { /* absent → create */ }
          }
          let kind: 'create' | 'modify' = 'create';
          try { await this.actuator.readFile(this.workspaceId, path); kind = 'modify'; } catch { kind = 'create'; }
          await this.actuator.writeFile(this.workspaceId, path, content);
          this.state?.recordFileChange({ path, kind }, agent);
          getWorkspaceMemory(this.workspaceId).indexFile(path, content);
          rlWritten.push(`${kind === 'create' ? 'Created' : 'Updated'} ${path}`);
        }
        this.scheduleCheckpoint('rate-limit integration');
        const rlDeps = rlcfg.dependencies.map((d) => `${d.name}@${d.version}`).join(', ');
        return `Wired ${rlStore}-store API rate limiting:\n${rlWritten.join('\n')}\nAdd the dependencies: ${rlDeps}\n\n${rlcfg.instructions}`;
      }

      case 'generate_api_versioning': {
        // Breadth recipe — API versioning middleware (server/lib/apiVersion.ts): resolves the requested
        // version from X-API-Version/Accept-Version, validates against the supported list (406 when unknown),
        // defaults + echoes it. Dependency-free. Pure generator in ApiVersionGenerator.ts. No env keys.
        const avcfg = generateApiVersionIntegration();
        const avWritten: string[] = [];
        for (const [path, content] of Object.entries(avcfg.files)) {
          let kind: 'create' | 'modify' = 'create';
          try { await this.actuator.readFile(this.workspaceId, path); kind = 'modify'; } catch { kind = 'create'; }
          await this.actuator.writeFile(this.workspaceId, path, content);
          this.state?.recordFileChange({ path, kind }, agent);
          getWorkspaceMemory(this.workspaceId).indexFile(path, content);
          avWritten.push(`${kind === 'create' ? 'Created' : 'Updated'} ${path}`);
        }
        this.scheduleCheckpoint('api versioning');
        return `Wired API versioning:\n${avWritten.join('\n')}\n(No npm dependency needed — plain Express middleware.)\n\n${avcfg.instructions}`;
      }

      case 'generate_error_tracking': {
        // U-4 recipe — real BYO error/exception tracking (Sentry/Rollbar): a server + client init +
        // captureError helper. Pure generator in ErrorTrackingGenerator.ts.
        const etProvider = optStr(input, 'provider');
        if (!isErrorTrackingProvider(etProvider)) return 'generate_error_tracking: pass provider = "sentry" | "rollbar".';
        const etcfg = generateErrorTrackingIntegration(etProvider);
        const etWritten: string[] = [];
        for (const [path, content] of Object.entries(etcfg.files)) {
          if (path === '.env.example') {
            try { await this.actuator.readFile(this.workspaceId, path); etWritten.push(`Kept existing ${path} (add: ${etcfg.envKeys.join(', ')})`); continue; } catch { /* absent → create */ }
          }
          let kind: 'create' | 'modify' = 'create';
          try { await this.actuator.readFile(this.workspaceId, path); kind = 'modify'; } catch { kind = 'create'; }
          await this.actuator.writeFile(this.workspaceId, path, content);
          this.state?.recordFileChange({ path, kind }, agent);
          getWorkspaceMemory(this.workspaceId).indexFile(path, content);
          etWritten.push(`${kind === 'create' ? 'Created' : 'Updated'} ${path}`);
        }
        this.scheduleCheckpoint('error-tracking integration');
        const etDeps = etcfg.dependencies.map((d) => `${d.name}@${d.version}`).join(', ');
        return `Wired ${etProvider} error tracking:\n${etWritten.join('\n')}\nAdd the dependencies: ${etDeps}\n\n${etcfg.instructions}`;
      }

      case 'generate_feature_flags': {
        // U-4 recipe — real BYO server-side feature flags (LaunchDarkly/Unleash): a per-user
        // isFeatureEnabled(flag, userKey) helper for gradual rollouts / A-B / kill switches. Pure generator
        // in FeatureFlagGenerator.ts.
        const ffProvider = optStr(input, 'provider');
        if (!isFeatureFlagProvider(ffProvider)) return 'generate_feature_flags: pass provider = "launchdarkly" | "unleash".';
        const ffcfg = generateFeatureFlagIntegration(ffProvider);
        const ffWritten: string[] = [];
        for (const [path, content] of Object.entries(ffcfg.files)) {
          if (path === '.env.example') {
            try { await this.actuator.readFile(this.workspaceId, path); ffWritten.push(`Kept existing ${path} (add: ${ffcfg.envKeys.join(', ')})`); continue; } catch { /* absent → create */ }
          }
          let kind: 'create' | 'modify' = 'create';
          try { await this.actuator.readFile(this.workspaceId, path); kind = 'modify'; } catch { kind = 'create'; }
          await this.actuator.writeFile(this.workspaceId, path, content);
          this.state?.recordFileChange({ path, kind }, agent);
          getWorkspaceMemory(this.workspaceId).indexFile(path, content);
          ffWritten.push(`${kind === 'create' ? 'Created' : 'Updated'} ${path}`);
        }
        this.scheduleCheckpoint('feature-flags integration');
        return `Wired ${ffProvider} feature flags:\n${ffWritten.join('\n')}\nAdd the dependency: ${ffcfg.dependency.name}@${ffcfg.dependency.version}\n\n${ffcfg.instructions}`;
      }

      case 'generate_ai': {
        // U-4 recipe — real BYO AI text generation on the USER's own key (OpenAI/Anthropic): a server
        // generateText + chat helper. Never uses NavBharatAI's own AI account. Pure generator in AiGenerator.ts.
        // ABSENT ⇒ the NavBharatAI gateway: the app's assistant works on the owner's existing
        // balance with no key pasted anywhere, which is the only default that does not stop at a
        // wall (ROADMAP §13, 3.1). A provider that is NAMED but unrecognised is still an error.
        const aiGatewayOn = appAiGatewayEnabled();
        const aiProvider = resolveAiProvider(optStr(input, 'provider'), aiGatewayOn);
        if (!aiProvider) {
          // With the gateway OFF the no-key path does not exist, so the message must not offer it —
          // this is the same sentence this tool gave before the gateway was built.
          return aiGatewayOn
            ? 'generate_ai: pass provider = "navbharat" (default, no key needed) | "openai" | "anthropic".'
            : 'generate_ai: pass provider = "openai" | "anthropic".';
        }
        const aicfg = generateAiIntegration(aiProvider);
        const aiWritten: string[] = [];
        for (const [path, content] of Object.entries(aicfg.files)) {
          if (path === '.env.example') {
            try { await this.actuator.readFile(this.workspaceId, path); aiWritten.push(`Kept existing ${path} (add: ${aicfg.envKeys.join(', ')})`); continue; } catch { /* absent → create */ }
          }
          let kind: 'create' | 'modify' = 'create';
          try { await this.actuator.readFile(this.workspaceId, path); kind = 'modify'; } catch { kind = 'create'; }
          await this.actuator.writeFile(this.workspaceId, path, content);
          this.state?.recordFileChange({ path, kind }, agent);
          getWorkspaceMemory(this.workspaceId).indexFile(path, content);
          aiWritten.push(`${kind === 'create' ? 'Created' : 'Updated'} ${path}`);
        }
        this.scheduleCheckpoint('ai integration');
        const aiHeadline = aiProvider === 'navbharat'
          ? 'Wired AI text generation through NavBharatAI (no API key needed)'
          : `Wired ${aiProvider} AI text generation (on the user's own key)`;
        const aiDep = aicfg.dependency ? `\nAdd the dependency: ${aicfg.dependency.name}@${aicfg.dependency.version}` : '';
        return `${aiHeadline}:\n${aiWritten.join('\n')}${aiDep}\n\n${aicfg.instructions}`;
      }

      case 'generate_geocoding': {
        // U-4 recipe — real BYO geocoding address<->coordinates (Google/Mapbox): a server geocode +
        // reverseGeocode helper (REST via fetch, no dependency). Pure generator in GeocodingGenerator.ts.
        const gcProvider = optStr(input, 'provider');
        if (!isGeocodingProvider(gcProvider)) return 'generate_geocoding: pass provider = "google" | "mapbox".';
        const gccfg = generateGeocodingIntegration(gcProvider);
        const gcWritten: string[] = [];
        for (const [path, content] of Object.entries(gccfg.files)) {
          if (path === '.env.example') {
            try { await this.actuator.readFile(this.workspaceId, path); gcWritten.push(`Kept existing ${path} (add: ${gccfg.envKeys.join(', ')})`); continue; } catch { /* absent → create */ }
          }
          let kind: 'create' | 'modify' = 'create';
          try { await this.actuator.readFile(this.workspaceId, path); kind = 'modify'; } catch { kind = 'create'; }
          await this.actuator.writeFile(this.workspaceId, path, content);
          this.state?.recordFileChange({ path, kind }, agent);
          getWorkspaceMemory(this.workspaceId).indexFile(path, content);
          gcWritten.push(`${kind === 'create' ? 'Created' : 'Updated'} ${path}`);
        }
        this.scheduleCheckpoint('geocoding integration');
        const gcDepLine = gccfg.dependency ? `\nAdd the dependency: ${gccfg.dependency.name}@${gccfg.dependency.version}` : '\n(No npm dependency needed — the geocoding REST API is called with the built-in fetch.)';
        return `Wired ${gcProvider} geocoding:\n${gcWritten.join('\n')}${gcDepLine}\n\n${gccfg.instructions}`;
      }

      case 'generate_translation': {
        // U-4 recipe — real BYO text translation (Google Translate/DeepL): a server translate(text, target,
        // source?) helper (REST via fetch, no dependency). Pure generator in TranslationGenerator.ts.
        const trProvider = optStr(input, 'provider');
        if (!isTranslationProvider(trProvider)) return 'generate_translation: pass provider = "google" | "deepl".';
        const trcfg = generateTranslationIntegration(trProvider);
        const trWritten: string[] = [];
        for (const [path, content] of Object.entries(trcfg.files)) {
          if (path === '.env.example') {
            try { await this.actuator.readFile(this.workspaceId, path); trWritten.push(`Kept existing ${path} (add: ${trcfg.envKeys.join(', ')})`); continue; } catch { /* absent → create */ }
          }
          let kind: 'create' | 'modify' = 'create';
          try { await this.actuator.readFile(this.workspaceId, path); kind = 'modify'; } catch { kind = 'create'; }
          await this.actuator.writeFile(this.workspaceId, path, content);
          this.state?.recordFileChange({ path, kind }, agent);
          getWorkspaceMemory(this.workspaceId).indexFile(path, content);
          trWritten.push(`${kind === 'create' ? 'Created' : 'Updated'} ${path}`);
        }
        this.scheduleCheckpoint('translation integration');
        const trDepLine = trcfg.dependency ? `\nAdd the dependency: ${trcfg.dependency.name}@${trcfg.dependency.version}` : '\n(No npm dependency needed — the translation REST API is called with the built-in fetch.)';
        return `Wired ${trProvider} translation:\n${trWritten.join('\n')}${trDepLine}\n\n${trcfg.instructions}`;
      }

      case 'generate_moderation': {
        // U-4 recipe — real BYO content moderation (OpenAI Moderation/Perspective): a server moderate(text)
        // -> { flagged, score } helper (REST via fetch, no dependency). Pure generator in ModerationGenerator.ts.
        const mdProvider = optStr(input, 'provider');
        if (!isModerationProvider(mdProvider)) return 'generate_moderation: pass provider = "openai" | "perspective".';
        const mdcfg = generateModerationIntegration(mdProvider);
        const mdWritten: string[] = [];
        for (const [path, content] of Object.entries(mdcfg.files)) {
          if (path === '.env.example') {
            try { await this.actuator.readFile(this.workspaceId, path); mdWritten.push(`Kept existing ${path} (add: ${mdcfg.envKeys.join(', ')})`); continue; } catch { /* absent → create */ }
          }
          let kind: 'create' | 'modify' = 'create';
          try { await this.actuator.readFile(this.workspaceId, path); kind = 'modify'; } catch { kind = 'create'; }
          await this.actuator.writeFile(this.workspaceId, path, content);
          this.state?.recordFileChange({ path, kind }, agent);
          getWorkspaceMemory(this.workspaceId).indexFile(path, content);
          mdWritten.push(`${kind === 'create' ? 'Created' : 'Updated'} ${path}`);
        }
        this.scheduleCheckpoint('moderation integration');
        const mdDepLine = mdcfg.dependency ? `\nAdd the dependency: ${mdcfg.dependency.name}@${mdcfg.dependency.version}` : '\n(No npm dependency needed — the moderation REST API is called with the built-in fetch.)';
        return `Wired ${mdProvider} content moderation:\n${mdWritten.join('\n')}${mdDepLine}\n\n${mdcfg.instructions}`;
      }

      case 'generate_captcha': {
        // U-4 recipe — CAPTCHA/bot-protection verify (Turnstile/hCaptcha/reCAPTCHA): a server verifyCaptcha(token)
        // that checks the token against the provider siteverify endpoint (fetch, no dependency), fails CLOSED.
        // Pure generator in CaptchaGenerator.ts. Keeps an existing .env.example.
        const cpcfg = generateCaptchaIntegration();
        const cpWritten: string[] = [];
        for (const [path, content] of Object.entries(cpcfg.files)) {
          if (path === '.env.example') {
            try { await this.actuator.readFile(this.workspaceId, path); cpWritten.push(`Kept existing ${path} (add: ${cpcfg.envKeys.join(', ')})`); continue; } catch { /* absent → create */ }
          }
          let kind: 'create' | 'modify' = 'create';
          try { await this.actuator.readFile(this.workspaceId, path); kind = 'modify'; } catch { kind = 'create'; }
          await this.actuator.writeFile(this.workspaceId, path, content);
          this.state?.recordFileChange({ path, kind }, agent);
          getWorkspaceMemory(this.workspaceId).indexFile(path, content);
          cpWritten.push(`${kind === 'create' ? 'Created' : 'Updated'} ${path}`);
        }
        this.scheduleCheckpoint('captcha verification');
        return `Wired CAPTCHA verification:\n${cpWritten.join('\n')}\n(No npm dependency needed — provider siteverify via fetch.)\n\n${cpcfg.instructions}`;
      }

      case 'generate_cache': {
        // U-4 recipe — real BYO key/value caching (Redis over TCP / Upstash over HTTP): a server
        // cacheGet/cacheSet(TTL)/cacheDel helper. Pure generator in CacheGenerator.ts.
        const caProvider = optStr(input, 'provider');
        if (!isCacheProvider(caProvider)) return 'generate_cache: pass provider = "redis" | "upstash".';
        const cacfg = generateCacheIntegration(caProvider);
        const caWritten: string[] = [];
        for (const [path, content] of Object.entries(cacfg.files)) {
          if (path === '.env.example') {
            try { await this.actuator.readFile(this.workspaceId, path); caWritten.push(`Kept existing ${path} (add: ${cacfg.envKeys.join(', ')})`); continue; } catch { /* absent → create */ }
          }
          let kind: 'create' | 'modify' = 'create';
          try { await this.actuator.readFile(this.workspaceId, path); kind = 'modify'; } catch { kind = 'create'; }
          await this.actuator.writeFile(this.workspaceId, path, content);
          this.state?.recordFileChange({ path, kind }, agent);
          getWorkspaceMemory(this.workspaceId).indexFile(path, content);
          caWritten.push(`${kind === 'create' ? 'Created' : 'Updated'} ${path}`);
        }
        this.scheduleCheckpoint('cache integration');
        return `Wired ${caProvider} caching:\n${caWritten.join('\n')}\nAdd the dependency: ${cacfg.dependency.name}@${cacfg.dependency.version}\n\n${cacfg.instructions}`;
      }

      case 'generate_retry': {
        // U-4 recipe — retry with exponential backoff + full jitter (server/lib/retry.ts). Dependency-free;
        // shouldRetry predicate + AbortSignal; rethrows last error. Pure generator in RetryGenerator.ts.
        const rtcfg = generateRetryIntegration();
        const rtWritten: string[] = [];
        for (const [path, content] of Object.entries(rtcfg.files)) {
          let kind: 'create' | 'modify' = 'create';
          try { await this.actuator.readFile(this.workspaceId, path); kind = 'modify'; } catch { kind = 'create'; }
          await this.actuator.writeFile(this.workspaceId, path, content);
          this.state?.recordFileChange({ path, kind }, agent);
          getWorkspaceMemory(this.workspaceId).indexFile(path, content);
          rtWritten.push(`${kind === 'create' ? 'Created' : 'Updated'} ${path}`);
        }
        this.scheduleCheckpoint('retry backoff');
        return `Wired retry with backoff:\n${rtWritten.join('\n')}\n(No npm dependency needed — plain backoff + jitter.)\n\n${rtcfg.instructions}`;
      }

      case 'generate_http_client': {
        // U-4 recipe — resilient HTTP client (server/lib/http.ts): fetchJson with a real timeout + HttpError on
        // non-2xx. Dependency-free (native fetch + AbortController). Pure generator in HttpClientGenerator.ts.
        const httpcfg = generateHttpClientIntegration();
        const httpWritten: string[] = [];
        for (const [path, content] of Object.entries(httpcfg.files)) {
          let kind: 'create' | 'modify' = 'create';
          try { await this.actuator.readFile(this.workspaceId, path); kind = 'modify'; } catch { kind = 'create'; }
          await this.actuator.writeFile(this.workspaceId, path, content);
          this.state?.recordFileChange({ path, kind }, agent);
          getWorkspaceMemory(this.workspaceId).indexFile(path, content);
          httpWritten.push(`${kind === 'create' ? 'Created' : 'Updated'} ${path}`);
        }
        this.scheduleCheckpoint('http client');
        return `Wired resilient HTTP client:\n${httpWritten.join('\n')}\n(No npm dependency — native fetch + AbortController; pairs with generate_retry.)\n\n${httpcfg.instructions}`;
      }

      case 'generate_idempotency': {
        // U-4 recipe — idempotency-key middleware (server/lib/idempotency.ts): createMemoryStore + idempotency
        // Express middleware that replays the cached response per Idempotency-Key (no double-charge on retry).
        // Dependency-free. Pure generator in IdempotencyGenerator.ts. No env keys.
        const idmcfg = generateIdempotencyIntegration();
        const idmWritten: string[] = [];
        for (const [path, content] of Object.entries(idmcfg.files)) {
          let kind: 'create' | 'modify' = 'create';
          try { await this.actuator.readFile(this.workspaceId, path); kind = 'modify'; } catch { kind = 'create'; }
          await this.actuator.writeFile(this.workspaceId, path, content);
          this.state?.recordFileChange({ path, kind }, agent);
          getWorkspaceMemory(this.workspaceId).indexFile(path, content);
          idmWritten.push(`${kind === 'create' ? 'Created' : 'Updated'} ${path}`);
        }
        this.scheduleCheckpoint('idempotency');
        return `Wired idempotency middleware:\n${idmWritten.join('\n')}\n(No npm dependency needed — in-process store; swap for Redis to scale.)\n\n${idmcfg.instructions}`;
      }

      case 'generate_newsletter': {
        // U-4 recipe — real BYO newsletter/mailing-list signup (Mailchimp/Brevo): a server subscribe(email,
        // name?) helper (REST via fetch, no dependency). Distinct from generate_email (transactional send).
        // Pure generator in NewsletterGenerator.ts.
        const nlProvider = optStr(input, 'provider');
        if (!isNewsletterProvider(nlProvider)) return 'generate_newsletter: pass provider = "mailchimp" | "brevo".';
        const nlcfg = generateNewsletterIntegration(nlProvider);
        const nlWritten: string[] = [];
        for (const [path, content] of Object.entries(nlcfg.files)) {
          if (path === '.env.example') {
            try { await this.actuator.readFile(this.workspaceId, path); nlWritten.push(`Kept existing ${path} (add: ${nlcfg.envKeys.join(', ')})`); continue; } catch { /* absent → create */ }
          }
          let kind: 'create' | 'modify' = 'create';
          try { await this.actuator.readFile(this.workspaceId, path); kind = 'modify'; } catch { kind = 'create'; }
          await this.actuator.writeFile(this.workspaceId, path, content);
          this.state?.recordFileChange({ path, kind }, agent);
          getWorkspaceMemory(this.workspaceId).indexFile(path, content);
          nlWritten.push(`${kind === 'create' ? 'Created' : 'Updated'} ${path}`);
        }
        this.scheduleCheckpoint('newsletter integration');
        const nlDepLine = nlcfg.dependency ? `\nAdd the dependency: ${nlcfg.dependency.name}@${nlcfg.dependency.version}` : '\n(No npm dependency needed — the provider REST API is called with the built-in fetch.)';
        return `Wired ${nlProvider} newsletter signup:\n${nlWritten.join('\n')}${nlDepLine}\n\n${nlcfg.instructions}`;
      }

      case 'generate_email_template': {
        // U-4 recipe — responsive HTML email template builder (server/lib/emailTemplate.ts): renderEmail →
        // { html, text }, table-based + inline styles + escaped. Dependency-free. Pure generator in
        // EmailTemplateGenerator.ts. No env keys.
        const etcfg = generateEmailTemplateIntegration();
        const etWritten: string[] = [];
        for (const [path, content] of Object.entries(etcfg.files)) {
          let kind: 'create' | 'modify' = 'create';
          try { await this.actuator.readFile(this.workspaceId, path); kind = 'modify'; } catch { kind = 'create'; }
          await this.actuator.writeFile(this.workspaceId, path, content);
          this.state?.recordFileChange({ path, kind }, agent);
          getWorkspaceMemory(this.workspaceId).indexFile(path, content);
          etWritten.push(`${kind === 'create' ? 'Created' : 'Updated'} ${path}`);
        }
        this.scheduleCheckpoint('email template');
        return `Wired HTML email template:\n${etWritten.join('\n')}\n(No npm dependency needed — table-based, escaped, html + text.)\n\n${etcfg.instructions}`;
      }

      case 'generate_currency': {
        // U-4 recipe — real BYO currency conversion (ExchangeRate-API/Fixer): a server getRate + convert
        // helper (REST via fetch, no dependency). Pure generator in CurrencyGenerator.ts.
        const cuProvider = optStr(input, 'provider');
        if (!isCurrencyProvider(cuProvider)) return 'generate_currency: pass provider = "exchangerate" | "fixer".';
        const cucfg = generateCurrencyIntegration(cuProvider);
        const cuWritten: string[] = [];
        for (const [path, content] of Object.entries(cucfg.files)) {
          if (path === '.env.example') {
            try { await this.actuator.readFile(this.workspaceId, path); cuWritten.push(`Kept existing ${path} (add: ${cucfg.envKeys.join(', ')})`); continue; } catch { /* absent → create */ }
          }
          let kind: 'create' | 'modify' = 'create';
          try { await this.actuator.readFile(this.workspaceId, path); kind = 'modify'; } catch { kind = 'create'; }
          await this.actuator.writeFile(this.workspaceId, path, content);
          this.state?.recordFileChange({ path, kind }, agent);
          getWorkspaceMemory(this.workspaceId).indexFile(path, content);
          cuWritten.push(`${kind === 'create' ? 'Created' : 'Updated'} ${path}`);
        }
        this.scheduleCheckpoint('currency integration');
        return `Wired ${cuProvider} currency conversion:\n${cuWritten.join('\n')}\n(No npm dependency needed — the exchange-rate REST API is called with the built-in fetch.)\n\n${cucfg.instructions}`;
      }

      case 'generate_money_format': {
        // U-4 recipe — Indian money/number formatting (server/lib/money.ts). Dependency-free (Intl en-IN);
        // lakh/crore grouping + amount-in-words. Pure generator in MoneyFormatGenerator.ts. No env keys.
        const mfcfg = generateMoneyFormatIntegration();
        const mfWritten: string[] = [];
        { const runner = await this.declareVitestForRecipeTests(mfcfg.files, agent); if (runner) mfWritten.push(runner); }
        for (const [path, content] of Object.entries(mfcfg.files)) {
          let kind: 'create' | 'modify' = 'create';
          try { await this.actuator.readFile(this.workspaceId, path); kind = 'modify'; } catch { kind = 'create'; }
          await this.actuator.writeFile(this.workspaceId, path, content);
          this.state?.recordFileChange({ path, kind }, agent);
          getWorkspaceMemory(this.workspaceId).indexFile(path, content);
          mfWritten.push(`${kind === 'create' ? 'Created' : 'Updated'} ${path}`);
        }
        this.scheduleCheckpoint('money formatting');
        return `Wired Indian money/number formatting:\n${mfWritten.join('\n')}\n(No npm dependency needed — native Intl en-IN.)\n\n${mfcfg.instructions}`;
      }

      case 'generate_weather': {
        // U-4 recipe — real BYO current-weather lookup (OpenWeatherMap/WeatherAPI): a server getWeather(city)
        // helper (REST via fetch, no dependency). Pure generator in WeatherGenerator.ts.
        const weProvider = optStr(input, 'provider');
        if (!isWeatherProvider(weProvider)) return 'generate_weather: pass provider = "openweathermap" | "weatherapi".';
        const wecfg = generateWeatherIntegration(weProvider);
        const weWritten: string[] = [];
        for (const [path, content] of Object.entries(wecfg.files)) {
          if (path === '.env.example') {
            try { await this.actuator.readFile(this.workspaceId, path); weWritten.push(`Kept existing ${path} (add: ${wecfg.envKeys.join(', ')})`); continue; } catch { /* absent → create */ }
          }
          let kind: 'create' | 'modify' = 'create';
          try { await this.actuator.readFile(this.workspaceId, path); kind = 'modify'; } catch { kind = 'create'; }
          await this.actuator.writeFile(this.workspaceId, path, content);
          this.state?.recordFileChange({ path, kind }, agent);
          getWorkspaceMemory(this.workspaceId).indexFile(path, content);
          weWritten.push(`${kind === 'create' ? 'Created' : 'Updated'} ${path}`);
        }
        this.scheduleCheckpoint('weather integration');
        return `Wired ${weProvider} weather:\n${weWritten.join('\n')}\n(No npm dependency needed — the weather REST API is called with the built-in fetch.)\n\n${wecfg.instructions}`;
      }

      case 'generate_datetime': {
        // U-4 recipe — IST-pinned date/time formatting (server/lib/datetime.ts). Dependency-free (Intl,
        // timeZone Asia/Kolkata) + relativeTime. Pure generator in DateTimeGenerator.ts. No env keys.
        const dtcfg = generateDateTimeIntegration();
        const dtWritten: string[] = [];
        for (const [path, content] of Object.entries(dtcfg.files)) {
          let kind: 'create' | 'modify' = 'create';
          try { await this.actuator.readFile(this.workspaceId, path); kind = 'modify'; } catch { kind = 'create'; }
          await this.actuator.writeFile(this.workspaceId, path, content);
          this.state?.recordFileChange({ path, kind }, agent);
          getWorkspaceMemory(this.workspaceId).indexFile(path, content);
          dtWritten.push(`${kind === 'create' ? 'Created' : 'Updated'} ${path}`);
        }
        this.scheduleCheckpoint('datetime formatting');
        return `Wired IST date/time formatting:\n${dtWritten.join('\n')}\n(No npm dependency needed — native Intl, Asia/Kolkata.)\n\n${dtcfg.instructions}`;
      }

      case 'generate_notify': {
        // U-4 recipe — real BYO team notifications (Slack/Discord incoming webhooks): a server notify(message)
        // helper (webhook POST via fetch, no dependency). Pure generator in NotifyGenerator.ts.
        const noProvider = optStr(input, 'provider');
        if (!isNotifyProvider(noProvider)) return 'generate_notify: pass provider = "slack" | "discord".';
        const nocfg = generateNotifyIntegration(noProvider);
        const noWritten: string[] = [];
        for (const [path, content] of Object.entries(nocfg.files)) {
          if (path === '.env.example') {
            try { await this.actuator.readFile(this.workspaceId, path); noWritten.push(`Kept existing ${path} (add: ${nocfg.envKeys.join(', ')})`); continue; } catch { /* absent → create */ }
          }
          let kind: 'create' | 'modify' = 'create';
          try { await this.actuator.readFile(this.workspaceId, path); kind = 'modify'; } catch { kind = 'create'; }
          await this.actuator.writeFile(this.workspaceId, path, content);
          this.state?.recordFileChange({ path, kind }, agent);
          getWorkspaceMemory(this.workspaceId).indexFile(path, content);
          noWritten.push(`${kind === 'create' ? 'Created' : 'Updated'} ${path}`);
        }
        this.scheduleCheckpoint('notify integration');
        return `Wired ${noProvider} team notifications:\n${noWritten.join('\n')}\n(No npm dependency needed — the incoming webhook is called with the built-in fetch.)\n\n${nocfg.instructions}`;
      }

      case 'generate_notification_center': {
        // Roadmap BUILD-NOW #10 — in-app notification CENTER (dependency-free React: provider + bell + badge).
        // Distinct from generate_notify (OUTBOUND channel). Pure generator in NotificationCenterGenerator.ts.
        const ncfg = generateNotificationCenterIntegration();
        const ncWritten: string[] = [];
        for (const [path, content] of Object.entries(ncfg.files)) {
          let kind: 'create' | 'modify' = 'create';
          try { await this.actuator.readFile(this.workspaceId, path); kind = 'modify'; } catch { kind = 'create'; }
          await this.actuator.writeFile(this.workspaceId, path, content);
          this.state?.recordFileChange({ path, kind }, agent);
          getWorkspaceMemory(this.workspaceId).indexFile(path, content);
          ncWritten.push(`${kind === 'create' ? 'Created' : 'Updated'} ${path}`);
        }
        this.scheduleCheckpoint('notification center');
        return `Wired an in-app notification center:\n${ncWritten.join('\n')}\n(No npm dependency — React Context + localStorage.)\n\n${ncfg.instructions}`;
      }

      case 'generate_env_validation': {
        // U-4 recipe — real fail-fast env validator (server/lib/env.ts). Adds no env keys, no .env.example.
        // Pure generator in EnvValidationGenerator.ts.
        const rawKeys = input.keys;
        const keys = Array.isArray(rawKeys) ? rawKeys.filter((k): k is string => typeof k === 'string') : [];
        const evcfg = generateEnvValidation(keys);
        const evWritten: string[] = [];
        for (const [path, content] of Object.entries(evcfg.files)) {
          let kind: 'create' | 'modify' = 'create';
          try { await this.actuator.readFile(this.workspaceId, path); kind = 'modify'; } catch { kind = 'create'; }
          await this.actuator.writeFile(this.workspaceId, path, content);
          this.state?.recordFileChange({ path, kind }, agent);
          getWorkspaceMemory(this.workspaceId).indexFile(path, content);
          evWritten.push(`${kind === 'create' ? 'Created' : 'Updated'} ${path}`);
        }
        this.scheduleCheckpoint('env validation');
        const evKeyLine = evcfg.validatedKeys.length ? `\nValidated keys: ${evcfg.validatedKeys.join(', ')}` : '';
        return `Wired fail-fast env validation:\n${evWritten.join('\n')}${evKeyLine}\n(No npm dependency needed — plain process.env.)\n\n${evcfg.instructions}`;
      }

      case 'generate_cors': {
        // U-4 recipe — safe allowlist CORS middleware (server/lib/cors.ts). Dependency-free. Pure generator
        // in CorsGenerator.ts. Never overwrites an existing .env.example.
        const cocfg = generateCorsIntegration();
        const coWritten: string[] = [];
        for (const [path, content] of Object.entries(cocfg.files)) {
          if (path === '.env.example') {
            try { await this.actuator.readFile(this.workspaceId, path); coWritten.push(`Kept existing ${path} (add: ${cocfg.envKeys.join(', ')})`); continue; } catch { /* absent → create */ }
          }
          let kind: 'create' | 'modify' = 'create';
          try { await this.actuator.readFile(this.workspaceId, path); kind = 'modify'; } catch { kind = 'create'; }
          await this.actuator.writeFile(this.workspaceId, path, content);
          this.state?.recordFileChange({ path, kind }, agent);
          getWorkspaceMemory(this.workspaceId).indexFile(path, content);
          coWritten.push(`${kind === 'create' ? 'Created' : 'Updated'} ${path}`);
        }
        this.scheduleCheckpoint('cors config');
        return `Wired safe CORS:\n${coWritten.join('\n')}\n(No npm dependency needed — plain response headers.)\n\n${cocfg.instructions}`;
      }

      case 'generate_csrf': {
        // U-4 recipe — CSRF protection (double-submit cookie) at server/lib/csrf.ts. Dependency-free
        // (node:crypto), constant-time compare. Pure generator in CsrfGenerator.ts. No env keys.
        const csrfcfg = generateCsrfIntegration();
        const csrfWritten: string[] = [];
        { const runner = await this.declareVitestForRecipeTests(csrfcfg.files, agent); if (runner) csrfWritten.push(runner); }
        for (const [path, content] of Object.entries(csrfcfg.files)) {
          let kind: 'create' | 'modify' = 'create';
          try { await this.actuator.readFile(this.workspaceId, path); kind = 'modify'; } catch { kind = 'create'; }
          await this.actuator.writeFile(this.workspaceId, path, content);
          this.state?.recordFileChange({ path, kind }, agent);
          getWorkspaceMemory(this.workspaceId).indexFile(path, content);
          csrfWritten.push(`${kind === 'create' ? 'Created' : 'Updated'} ${path}`);
        }
        this.scheduleCheckpoint('csrf protection');
        return `Wired CSRF protection (double-submit cookie):\n${csrfWritten.join('\n')}\n(No npm dependency — node:crypto, constant-time compare; guard cookie-session mutating routes.)\n\n${csrfcfg.instructions}`;
      }

      case 'generate_slug': {
        // U-4 recipe — Unicode-aware URL slug generator (server/lib/slug.ts). Dependency-free; keeps Indic
        // combining marks so Hindi slugs are correct. Pure generator in SlugGenerator.ts. No env keys.
        const slcfg = generateSlugIntegration();
        const slWritten: string[] = [];
        for (const [path, content] of Object.entries(slcfg.files)) {
          let kind: 'create' | 'modify' = 'create';
          try { await this.actuator.readFile(this.workspaceId, path); kind = 'modify'; } catch { kind = 'create'; }
          await this.actuator.writeFile(this.workspaceId, path, content);
          this.state?.recordFileChange({ path, kind }, agent);
          getWorkspaceMemory(this.workspaceId).indexFile(path, content);
          slWritten.push(`${kind === 'create' ? 'Created' : 'Updated'} ${path}`);
        }
        this.scheduleCheckpoint('slug generation');
        return `Wired URL slug generation:\n${slWritten.join('\n')}\n(No npm dependency needed — native Unicode normalize.)\n\n${slcfg.instructions}`;
      }

      case 'generate_validation': {
        // U-4 recipe — real request validation (zod): validateBody + validate() middleware (server/lib/
        // validate.ts). Pure generator in ValidationGenerator.ts. No env keys, no .env.example.
        const vacfg = generateValidationIntegration();
        const vaWritten: string[] = [];
        for (const [path, content] of Object.entries(vacfg.files)) {
          let kind: 'create' | 'modify' = 'create';
          try { await this.actuator.readFile(this.workspaceId, path); kind = 'modify'; } catch { kind = 'create'; }
          await this.actuator.writeFile(this.workspaceId, path, content);
          this.state?.recordFileChange({ path, kind }, agent);
          getWorkspaceMemory(this.workspaceId).indexFile(path, content);
          vaWritten.push(`${kind === 'create' ? 'Created' : 'Updated'} ${path}`);
        }
        this.scheduleCheckpoint('request validation');
        return `Wired request validation:\n${vaWritten.join('\n')}\nAdd the dependency: ${vacfg.dependency.name}@${vacfg.dependency.version}\n\n${vacfg.instructions}`;
      }

      case 'generate_sanitize_html': {
        // U-4 recipe — HTML sanitization / XSS prevention (sanitize-html): sanitizeHtml + sanitizeToText
        // (server/lib/sanitize.ts). Pure generator in SanitizeHtmlGenerator.ts. No env keys, no .env.example.
        const szcfg = generateSanitizeHtmlIntegration();
        const szWritten: string[] = [];
        for (const [path, content] of Object.entries(szcfg.files)) {
          let kind: 'create' | 'modify' = 'create';
          try { await this.actuator.readFile(this.workspaceId, path); kind = 'modify'; } catch { kind = 'create'; }
          await this.actuator.writeFile(this.workspaceId, path, content);
          this.state?.recordFileChange({ path, kind }, agent);
          getWorkspaceMemory(this.workspaceId).indexFile(path, content);
          szWritten.push(`${kind === 'create' ? 'Created' : 'Updated'} ${path}`);
        }
        this.scheduleCheckpoint('html sanitization');
        return `Wired HTML sanitization (XSS prevention):\n${szWritten.join('\n')}\nAdd the dependency: ${szcfg.dependency.name}@${szcfg.dependency.version}\n\n${szcfg.instructions}`;
      }

      case 'generate_markdown': {
        // U-4 recipe — Markdown → SAFE HTML (marked + sanitize-html): renderMarkdown renders AND sanitizes in
        // one call (safe by construction). Pure generator in MarkdownGenerator.ts. No env keys.
        const mkcfg = generateMarkdownIntegration();
        const mkWritten: string[] = [];
        for (const [path, content] of Object.entries(mkcfg.files)) {
          let kind: 'create' | 'modify' = 'create';
          try { await this.actuator.readFile(this.workspaceId, path); kind = 'modify'; } catch { kind = 'create'; }
          await this.actuator.writeFile(this.workspaceId, path, content);
          this.state?.recordFileChange({ path, kind }, agent);
          getWorkspaceMemory(this.workspaceId).indexFile(path, content);
          mkWritten.push(`${kind === 'create' ? 'Created' : 'Updated'} ${path}`);
        }
        this.scheduleCheckpoint('markdown rendering');
        const mkDeps = mkcfg.dependencies.map((d) => `${d.name}@${d.version}`).join(', ');
        return `Wired Markdown rendering:\n${mkWritten.join('\n')}\nAdd the dependencies: ${mkDeps}\n\n${mkcfg.instructions}`;
      }

      case 'generate_qr': {
        // U-4 recipe — real QR generation (qrcode): a server generateQr(text) → PNG data-URL + generateQrSvg
        // (server/lib/qr.ts). Pure generator in QrGenerator.ts. No env keys.
        const qrcfg = generateQrIntegration();
        const qrWritten: string[] = [];
        for (const [path, content] of Object.entries(qrcfg.files)) {
          let kind: 'create' | 'modify' = 'create';
          try { await this.actuator.readFile(this.workspaceId, path); kind = 'modify'; } catch { kind = 'create'; }
          await this.actuator.writeFile(this.workspaceId, path, content);
          this.state?.recordFileChange({ path, kind }, agent);
          getWorkspaceMemory(this.workspaceId).indexFile(path, content);
          qrWritten.push(`${kind === 'create' ? 'Created' : 'Updated'} ${path}`);
        }
        this.scheduleCheckpoint('qr generation');
        return `Wired QR code generation:\n${qrWritten.join('\n')}\nAdd the dependency: ${qrcfg.dependency.name}@${qrcfg.dependency.version}\n\n${qrcfg.instructions}`;
      }

      case 'generate_upi': {
        // U-4 recipe — UPI payment deep-link + VPA validation (src/lib/upi.ts). Dependency-free, keyless,
        // India-first: a `upi://pay?...` intent link that opens GPay/PhonePe/Paytm/BHIM with no gateway.
        // Pure generator in UpiGenerator.ts. No env keys.
        const upicfg = generateUpiIntegration();
        const upiWritten: string[] = [];
        { const runner = await this.declareVitestForRecipeTests(upicfg.files, agent); if (runner) upiWritten.push(runner); }
        for (const [path, content] of Object.entries(upicfg.files)) {
          let kind: 'create' | 'modify' = 'create';
          try { await this.actuator.readFile(this.workspaceId, path); kind = 'modify'; } catch { kind = 'create'; }
          await this.actuator.writeFile(this.workspaceId, path, content);
          this.state?.recordFileChange({ path, kind }, agent);
          getWorkspaceMemory(this.workspaceId).indexFile(path, content);
          upiWritten.push(`${kind === 'create' ? 'Created' : 'Updated'} ${path}`);
        }
        this.scheduleCheckpoint('upi link');
        return `Wired UPI payment deep-link:\n${upiWritten.join('\n')}\n(No npm dependency, no API key — pairs with generate_qr for scan-to-pay.)\n\n${upicfg.instructions}`;
      }

      case 'generate_pdf': {
        // U-4 recipe — real PDF generation (pdfkit): a server createPdf + createInvoicePdf helper
        // (server/lib/pdf.ts). Pure generator in PdfGenerator.ts. No env keys.
        const pdfcfg = generatePdfIntegration();
        const pdfWritten: string[] = [];
        for (const [path, content] of Object.entries(pdfcfg.files)) {
          let kind: 'create' | 'modify' = 'create';
          try { await this.actuator.readFile(this.workspaceId, path); kind = 'modify'; } catch { kind = 'create'; }
          await this.actuator.writeFile(this.workspaceId, path, content);
          this.state?.recordFileChange({ path, kind }, agent);
          getWorkspaceMemory(this.workspaceId).indexFile(path, content);
          pdfWritten.push(`${kind === 'create' ? 'Created' : 'Updated'} ${path}`);
        }
        this.scheduleCheckpoint('pdf generation');
        return `Wired PDF generation:\n${pdfWritten.join('\n')}\nAdd the dependency: ${pdfcfg.dependency.name}@${pdfcfg.dependency.version}\n\n${pdfcfg.instructions}`;
      }

      case 'generate_csv': {
        // U-4 recipe — real CSV import/export (papaparse): a server toCsv + parseCsv helper
        // (server/lib/csv.ts) with RFC-4180-correct quoting. Pure generator in CsvGenerator.ts. No env keys.
        const csvcfg = generateCsvIntegration();
        const csvWritten: string[] = [];
        for (const [path, content] of Object.entries(csvcfg.files)) {
          let kind: 'create' | 'modify' = 'create';
          try { await this.actuator.readFile(this.workspaceId, path); kind = 'modify'; } catch { kind = 'create'; }
          await this.actuator.writeFile(this.workspaceId, path, content);
          this.state?.recordFileChange({ path, kind }, agent);
          getWorkspaceMemory(this.workspaceId).indexFile(path, content);
          csvWritten.push(`${kind === 'create' ? 'Created' : 'Updated'} ${path}`);
        }
        this.scheduleCheckpoint('csv import/export');
        return `Wired CSV import/export:\n${csvWritten.join('\n')}\nAdd the dependency: ${csvcfg.dependency.name}@${csvcfg.dependency.version}\n\n${csvcfg.instructions}`;
      }

      case 'generate_audit': {
        // U-4 recipe — tamper-evident hash-chained audit log (server/lib/audit.ts). Dependency-free
        // (node:crypto), storage-agnostic. Pure generator in AuditLogGenerator.ts. No env keys.
        const auditcfg = generateAuditLogIntegration();
        const auditWritten: string[] = [];
        { const runner = await this.declareVitestForRecipeTests(auditcfg.files, agent); if (runner) auditWritten.push(runner); }
        for (const [path, content] of Object.entries(auditcfg.files)) {
          let kind: 'create' | 'modify' = 'create';
          try { await this.actuator.readFile(this.workspaceId, path); kind = 'modify'; } catch { kind = 'create'; }
          await this.actuator.writeFile(this.workspaceId, path, content);
          this.state?.recordFileChange({ path, kind }, agent);
          getWorkspaceMemory(this.workspaceId).indexFile(path, content);
          auditWritten.push(`${kind === 'create' ? 'Created' : 'Updated'} ${path}`);
        }
        this.scheduleCheckpoint('audit log');
        return `Wired tamper-evident audit log:\n${auditWritten.join('\n')}\n(No npm dependency — node:crypto hash chain; you back it with your own DB store.)\n\n${auditcfg.instructions}`;
      }

      case 'generate_soft_delete': {
        // Breadth recipe — soft delete / trash & restore (server/lib/softDelete.ts): dependency-free,
        // storage-agnostic softDelete/restore/isDeleted + activeOnly/trashedOnly filters + SQL WHERE clauses.
        // Pure generator in SoftDeleteGenerator.ts. No env keys.
        const sdcfg = generateSoftDeleteIntegration();
        const sdWritten: string[] = [];
        for (const [path, content] of Object.entries(sdcfg.files)) {
          let kind: 'create' | 'modify' = 'create';
          try { await this.actuator.readFile(this.workspaceId, path); kind = 'modify'; } catch { kind = 'create'; }
          await this.actuator.writeFile(this.workspaceId, path, content);
          this.state?.recordFileChange({ path, kind }, agent);
          getWorkspaceMemory(this.workspaceId).indexFile(path, content);
          sdWritten.push(`${kind === 'create' ? 'Created' : 'Updated'} ${path}`);
        }
        this.scheduleCheckpoint('soft delete');
        return `Wired soft delete (trash & restore):\n${sdWritten.join('\n')}\n(No npm dependency — plain deletedAt stamping + SQL clause helpers.)\n\n${sdcfg.instructions}`;
      }

      case 'generate_image': {
        // U-4 recipe — real image processing (sharp): resizeImage + makeThumbnail (server/lib/image.ts).
        // Pure generator in ImageGenerator.ts. No env keys.
        const imgcfg = generateImageIntegration();
        const imgWritten: string[] = [];
        for (const [path, content] of Object.entries(imgcfg.files)) {
          let kind: 'create' | 'modify' = 'create';
          try { await this.actuator.readFile(this.workspaceId, path); kind = 'modify'; } catch { kind = 'create'; }
          await this.actuator.writeFile(this.workspaceId, path, content);
          this.state?.recordFileChange({ path, kind }, agent);
          getWorkspaceMemory(this.workspaceId).indexFile(path, content);
          imgWritten.push(`${kind === 'create' ? 'Created' : 'Updated'} ${path}`);
        }
        this.scheduleCheckpoint('image processing');
        return `Wired image processing:\n${imgWritten.join('\n')}\nAdd the dependency: ${imgcfg.dependency.name}@${imgcfg.dependency.version}\n\n${imgcfg.instructions}`;
      }

      case 'generate_image_ai': {
        // AI image generation inside the user's app (admin 2026-10-01; keyless default removed 2026-10-04):
        // through NavBharatAI (window.NavAI.image) with the OWNER's saved image key, or — with server: true —
        // the app's own route reading the same key. The key never reaches the browser. ImageAiGenerator.ts.
        const iaServer = input['server'] === true || input['server'] === 'true';
        let iaReact = false;
        try { iaReact = /"react"\s*:/.test(await this.actuator.readFile(this.workspaceId, 'package.json')); } catch { iaReact = false; }
        const iacfg = generateImageAiIntegration({ server: iaServer, react: iaReact });
        const iaWritten: string[] = [];
        for (const [path, content] of Object.entries(iacfg.files)) {
          if (path === '.env.example') {
            try { await this.actuator.readFile(this.workspaceId, path); iaWritten.push(`Kept existing ${path} (add: ${iacfg.envKeys.join(', ')})`); continue; } catch { /* absent → create */ }
          }
          let kind: 'create' | 'modify' = 'create';
          try { await this.actuator.readFile(this.workspaceId, path); kind = 'modify'; } catch { kind = 'create'; }
          await this.actuator.writeFile(this.workspaceId, path, content);
          this.state?.recordFileChange({ path, kind }, agent);
          getWorkspaceMemory(this.workspaceId).indexFile(path, content);
          iaWritten.push(`${kind === 'create' ? 'Created' : 'Updated'} ${path}`);
        }
        this.scheduleCheckpoint('ai image generation');
        const iaHeadline = iaServer
          ? 'Wired AI image generation through the app\'s server (it needs an image API key — see below)'
          : 'Wired AI image generation through NavBharatAI (it needs an image API key — see below)';
        return `${iaHeadline}:\n${iaWritten.join('\n')}\n\n${iacfg.instructions}`;
      }

      case 'generate_logging': {
        // U-4 recipe — structured logging (pino): a configured logger + a secret-safe request-logger
        // middleware (server/lib/logger.ts). Pure generator in LoggingGenerator.ts. Never overwrites .env.example.
        const lgcfg = generateLoggingIntegration();
        const lgWritten: string[] = [];
        for (const [path, content] of Object.entries(lgcfg.files)) {
          if (path === '.env.example') {
            try { await this.actuator.readFile(this.workspaceId, path); lgWritten.push(`Kept existing ${path} (add: ${lgcfg.envKeys.join(', ')})`); continue; } catch { /* absent → create */ }
          }
          let kind: 'create' | 'modify' = 'create';
          try { await this.actuator.readFile(this.workspaceId, path); kind = 'modify'; } catch { kind = 'create'; }
          await this.actuator.writeFile(this.workspaceId, path, content);
          this.state?.recordFileChange({ path, kind }, agent);
          getWorkspaceMemory(this.workspaceId).indexFile(path, content);
          lgWritten.push(`${kind === 'create' ? 'Created' : 'Updated'} ${path}`);
        }
        this.scheduleCheckpoint('logging');
        return `Wired structured logging:\n${lgWritten.join('\n')}\nAdd the dependency: ${lgcfg.dependency.name}@${lgcfg.dependency.version}\n\n${lgcfg.instructions}`;
      }

      case 'generate_request_id': {
        // Breadth recipe — correlation-id middleware (server/lib/requestId.ts): reuses a safe inbound
        // X-Request-Id or mints a UUID, sets req.id + echoes the response header. Dependency-free (node:crypto).
        // Pairs with generate_logging/generate_tracing. Pure generator in RequestIdGenerator.ts. No env keys.
        const ricfg = generateRequestIdIntegration();
        const riWritten: string[] = [];
        for (const [path, content] of Object.entries(ricfg.files)) {
          let kind: 'create' | 'modify' = 'create';
          try { await this.actuator.readFile(this.workspaceId, path); kind = 'modify'; } catch { kind = 'create'; }
          await this.actuator.writeFile(this.workspaceId, path, content);
          this.state?.recordFileChange({ path, kind }, agent);
          getWorkspaceMemory(this.workspaceId).indexFile(path, content);
          riWritten.push(`${kind === 'create' ? 'Created' : 'Updated'} ${path}`);
        }
        this.scheduleCheckpoint('request id');
        return `Wired correlation IDs:\n${riWritten.join('\n')}\n(No npm dependency needed — node:crypto randomUUID.)\n\n${ricfg.instructions}`;
      }

      case 'generate_file_upload': {
        // U-4 recipe — file-upload validation by MAGIC BYTES (server/lib/upload.ts). Dependency-free; detects
        // the TRUE type from content, not the forgeable client mime/ext. Pure generator in FileUploadGenerator.ts.
        const upcfg = generateFileUploadIntegration();
        const upWritten: string[] = [];
        for (const [path, content] of Object.entries(upcfg.files)) {
          let kind: 'create' | 'modify' = 'create';
          try { await this.actuator.readFile(this.workspaceId, path); kind = 'modify'; } catch { kind = 'create'; }
          await this.actuator.writeFile(this.workspaceId, path, content);
          this.state?.recordFileChange({ path, kind }, agent);
          getWorkspaceMemory(this.workspaceId).indexFile(path, content);
          upWritten.push(`${kind === 'create' ? 'Created' : 'Updated'} ${path}`);
        }
        this.scheduleCheckpoint('file-upload validation');
        return `Wired file-upload validation:\n${upWritten.join('\n')}\n(No npm dependency needed — magic-byte content sniffing.)\n\n${upcfg.instructions}`;
      }

      case 'generate_graceful_shutdown': {
        // U-4 recipe — graceful shutdown (SIGTERM drain, server/lib/shutdown.ts). Dependency-free. Pure
        // generator in GracefulShutdownGenerator.ts. Writes no .env.example.
        const gscfg = generateGracefulShutdownIntegration();
        const gsWritten: string[] = [];
        for (const [path, content] of Object.entries(gscfg.files)) {
          let kind: 'create' | 'modify' = 'create';
          try { await this.actuator.readFile(this.workspaceId, path); kind = 'modify'; } catch { kind = 'create'; }
          await this.actuator.writeFile(this.workspaceId, path, content);
          this.state?.recordFileChange({ path, kind }, agent);
          getWorkspaceMemory(this.workspaceId).indexFile(path, content);
          gsWritten.push(`${kind === 'create' ? 'Created' : 'Updated'} ${path}`);
        }
        this.scheduleCheckpoint('graceful shutdown');
        return `Wired graceful shutdown:\n${gsWritten.join('\n')}\n(No npm dependency needed — Node signals + server.close().)\n\n${gscfg.instructions}`;
      }

      case 'generate_maintenance': {
        // Breadth recipe — maintenance mode (server/lib/maintenance.ts): dependency-free Express middleware
        // that returns 503 + Retry-After when on, allow-lists health checks, supports a bypass token, and a
        // runtime setMaintenance() toggle. Pure generator in MaintenanceModeGenerator.ts. Env: MAINTENANCE_MODE.
        const mmcfg = generateMaintenanceIntegration();
        const mmWritten: string[] = [];
        for (const [path, content] of Object.entries(mmcfg.files)) {
          let kind: 'create' | 'modify' = 'create';
          try { await this.actuator.readFile(this.workspaceId, path); kind = 'modify'; } catch { kind = 'create'; }
          await this.actuator.writeFile(this.workspaceId, path, content);
          this.state?.recordFileChange({ path, kind }, agent);
          getWorkspaceMemory(this.workspaceId).indexFile(path, content);
          mmWritten.push(`${kind === 'create' ? 'Created' : 'Updated'} ${path}`);
        }
        this.scheduleCheckpoint('maintenance mode');
        return `Wired maintenance mode:\n${mmWritten.join('\n')}\n(No npm dependency needed — plain Express middleware. Env: MAINTENANCE_MODE.)\n\n${mmcfg.instructions}`;
      }

      case 'generate_security_headers': {
        // U-4 recipe — safe security headers middleware (server/lib/securityHeaders.ts). Dependency-free,
        // CSP left commented (a wrong CSP breaks the app). Pure generator in SecurityHeadersGenerator.ts.
        const shcfg = generateSecurityHeadersIntegration();
        const shWritten: string[] = [];
        for (const [path, content] of Object.entries(shcfg.files)) {
          let kind: 'create' | 'modify' = 'create';
          try { await this.actuator.readFile(this.workspaceId, path); kind = 'modify'; } catch { kind = 'create'; }
          await this.actuator.writeFile(this.workspaceId, path, content);
          this.state?.recordFileChange({ path, kind }, agent);
          getWorkspaceMemory(this.workspaceId).indexFile(path, content);
          shWritten.push(`${kind === 'create' ? 'Created' : 'Updated'} ${path}`);
        }
        this.scheduleCheckpoint('security headers');
        return `Wired security headers:\n${shWritten.join('\n')}\n(No npm dependency needed — plain response headers.)\n\n${shcfg.instructions}`;
      }

      case 'generate_seo': {
        // U-4 recipe — SEO essentials (server/lib/seo.ts): buildMetaTags (OpenGraph/Twitter, escaped) +
        // buildSitemap + buildRobotsTxt. Dependency-free. Pure generator in SeoGenerator.ts. No env keys.
        const seocfg = generateSeoIntegration();
        const seoWritten: string[] = [];
        for (const [path, content] of Object.entries(seocfg.files)) {
          let kind: 'create' | 'modify' = 'create';
          try { await this.actuator.readFile(this.workspaceId, path); kind = 'modify'; } catch { kind = 'create'; }
          await this.actuator.writeFile(this.workspaceId, path, content);
          this.state?.recordFileChange({ path, kind }, agent);
          getWorkspaceMemory(this.workspaceId).indexFile(path, content);
          seoWritten.push(`${kind === 'create' ? 'Created' : 'Updated'} ${path}`);
        }
        this.scheduleCheckpoint('seo');
        return `Wired SEO essentials:\n${seoWritten.join('\n')}\n(No npm dependency needed — escaped meta/sitemap/robots builders.)\n\n${seocfg.instructions}`;
      }

      case 'generate_webhook': {
        // U-4 recipe — incoming-webhook HMAC signature verification (server/lib/webhook.ts). Dependency-free
        // (node:crypto), constant-time compare over the RAW body. Pure generator in WebhookGenerator.ts.
        const whcfg = generateWebhookIntegration();
        const whWritten: string[] = [];
        for (const [path, content] of Object.entries(whcfg.files)) {
          let kind: 'create' | 'modify' = 'create';
          try { await this.actuator.readFile(this.workspaceId, path); kind = 'modify'; } catch { kind = 'create'; }
          await this.actuator.writeFile(this.workspaceId, path, content);
          this.state?.recordFileChange({ path, kind }, agent);
          getWorkspaceMemory(this.workspaceId).indexFile(path, content);
          whWritten.push(`${kind === 'create' ? 'Created' : 'Updated'} ${path}`);
        }
        this.scheduleCheckpoint('webhook verification');
        return `Wired webhook signature verification:\n${whWritten.join('\n')}\n(No npm dependency needed — node:crypto.)\n\n${whcfg.instructions}`;
      }

      case 'generate_webhook_sender': {
        // U-4 recipe — outgoing signed webhook sender (server/lib/webhookSender.ts): sendWebhook HMAC-signs the
        // body in the same sha256=<hex> format generate_webhook verifies, with a timeout. Dependency-free.
        const wscfg = generateWebhookSenderIntegration();
        const wsWritten: string[] = [];
        for (const [path, content] of Object.entries(wscfg.files)) {
          let kind: 'create' | 'modify' = 'create';
          try { await this.actuator.readFile(this.workspaceId, path); kind = 'modify'; } catch { kind = 'create'; }
          await this.actuator.writeFile(this.workspaceId, path, content);
          this.state?.recordFileChange({ path, kind }, agent);
          getWorkspaceMemory(this.workspaceId).indexFile(path, content);
          wsWritten.push(`${kind === 'create' ? 'Created' : 'Updated'} ${path}`);
        }
        this.scheduleCheckpoint('webhook sender');
        return `Wired outgoing webhook sender:\n${wsWritten.join('\n')}\n(No npm dependency needed — node:crypto + fetch.)\n\n${wscfg.instructions}`;
      }

      case 'generate_mobile_export': {
        // UT-2 — wrap the generated web app as a native mobile project via Capacitor. Pure generator in
        // MobileExportGenerator.ts; emits config + runbook. Never clobbers an existing capacitor.config.ts.
        const meResult = generateMobileExport({
          appName: optStr(input, 'appName'),
          appId: optStr(input, 'appId'),
          webDir: optStr(input, 'webDir'),
        });
        const meWritten: string[] = [];
        for (const [path, content] of Object.entries(meResult.files)) {
          if (path === 'capacitor.config.ts') {
            try { await this.actuator.readFile(this.workspaceId, path); meWritten.push(`Kept existing ${path}`); continue; } catch { /* absent → create */ }
          }
          let kind: 'create' | 'modify' = 'create';
          try { await this.actuator.readFile(this.workspaceId, path); kind = 'modify'; } catch { kind = 'create'; }
          await this.actuator.writeFile(this.workspaceId, path, content);
          this.state?.recordFileChange({ path, kind }, agent);
          getWorkspaceMemory(this.workspaceId).indexFile(path, content);
          meWritten.push(`${kind === 'create' ? 'Created' : 'Updated'} ${path}`);
        }
        this.scheduleCheckpoint('mobile export');
        const meDeps = meResult.dependencies.map((d) => `${d.name}@${d.version}`).join(', ');
        const meScripts = Object.entries(meResult.scripts).map(([k, v]) => `"${k}": "${v}"`).join(', ');
        return `Mobile export (Capacitor):\n${meWritten.join('\n')}\nAdd the dependencies: ${meDeps}\nAdd the scripts: ${meScripts}\n\n${meResult.instructions}`;
      }

      case 'generate_desktop_export': {
        // UT-1 — wrap the generated web app as an Electron desktop project. Pure generator in
        // DesktopExportGenerator.ts; emits main + builder config + runbook. Never clobbers electron-builder.yml.
        const deResult = generateDesktopExport({
          appName: optStr(input, 'appName'),
          appId: optStr(input, 'appId'),
          webDir: optStr(input, 'webDir'),
        });
        const deWritten: string[] = [];
        for (const [path, content] of Object.entries(deResult.files)) {
          if (path === 'electron-builder.yml') {
            try { await this.actuator.readFile(this.workspaceId, path); deWritten.push(`Kept existing ${path}`); continue; } catch { /* absent → create */ }
          }
          let kind: 'create' | 'modify' = 'create';
          try { await this.actuator.readFile(this.workspaceId, path); kind = 'modify'; } catch { kind = 'create'; }
          await this.actuator.writeFile(this.workspaceId, path, content);
          this.state?.recordFileChange({ path, kind }, agent);
          getWorkspaceMemory(this.workspaceId).indexFile(path, content);
          deWritten.push(`${kind === 'create' ? 'Created' : 'Updated'} ${path}`);
        }
        this.scheduleCheckpoint('desktop export');
        const deDeps = deResult.dependencies.map((d) => `${d.name}@${d.version}`).join(', ');
        const deScripts = Object.entries(deResult.scripts).map(([k, v]) => `"${k}": "${v}"`).join(', ');
        return `Desktop export (Electron):\n${deWritten.join('\n')}\nSet package.json "main": "${deResult.mainEntry}"\nAdd the devDependencies: ${deDeps}\nAdd the scripts: ${deScripts}\n\n${deResult.instructions}`;
      }

      case 'generate_extension_export': {
        // UT-3 — wrap the generated web app as a Manifest V3 browser extension. Pure generator in
        // ExtensionExportGenerator.ts. Never clobbers an existing manifest.json.
        const xtResult = generateExtensionExport({
          appName: optStr(input, 'appName'),
          description: optStr(input, 'description'),
          webDir: optStr(input, 'webDir'),
        });
        const xtWritten: string[] = [];
        for (const [path, content] of Object.entries(xtResult.files)) {
          if (path === 'manifest.json') {
            try { await this.actuator.readFile(this.workspaceId, path); xtWritten.push(`Kept existing ${path}`); continue; } catch { /* absent → create */ }
          }
          let kind: 'create' | 'modify' = 'create';
          try { await this.actuator.readFile(this.workspaceId, path); kind = 'modify'; } catch { kind = 'create'; }
          await this.actuator.writeFile(this.workspaceId, path, content);
          this.state?.recordFileChange({ path, kind }, agent);
          getWorkspaceMemory(this.workspaceId).indexFile(path, content);
          xtWritten.push(`${kind === 'create' ? 'Created' : 'Updated'} ${path}`);
        }
        this.scheduleCheckpoint('extension export');
        return `Browser extension export (Manifest V3):\n${xtWritten.join('\n')}\n\n${xtResult.instructions}`;
      }

      case 'repair_ci_workflow': {
        // GA-14 — detect + fix a generated GitHub Actions workflow that will fail deterministically. Pure
        // logic in ciWorkflowAnalysis.ts; reads the project's workflows + package.json + lockfile presence.
        let allFiles: string[] = [];
        try { allFiles = await this.actuator.listFiles(this.workspaceId); } catch { return 'repair_ci_workflow: could not list workspace files.'; }
        const workflows = allFiles.filter((p) => ciPlatform(p) !== null).slice(0, 15);
        if (workflows.length === 0) return 'repair_ci_workflow: no CI files found (.github/workflows/*.yml, .gitlab-ci.yml, or Jenkinsfile).';
        const map: Record<string, string> = {};
        for (const lock of ['package-lock.json', 'npm-shrinkwrap.json', 'yarn.lock', 'pnpm-lock.yaml', 'bun.lockb', 'bun.lock']) {
          if (allFiles.includes(lock)) map[lock] = '';
        }
        for (const p of [...workflows, ...(allFiles.includes('package.json') ? ['package.json'] : [])]) {
          try { map[p] = await this.actuator.readFile(this.workspaceId, p); } catch { /* skip unreadable */ }
        }
        const issues = analyzeCiWorkflow(map);
        const applied: string[] = [];
        for (const wf of workflows) {
          const { content, fixes } = repairCiWorkflow(wf, map);
          if (fixes.length > 0 && content && content !== map[wf]) {
            await this.actuator.writeFile(this.workspaceId, wf, content);
            this.state?.recordFileChange({ path: wf, kind: 'modify' }, agent);
            getWorkspaceMemory(this.workspaceId).indexFile(wf, content);
            applied.push(`Fixed ${wf}: ${fixes.join('; ')}`);
          }
        }
        if (applied.length > 0) this.scheduleCheckpoint('ci workflow repair');
        const manual = issues.filter((i) => !i.autoFixable).map((i) => `  • ${i.file}:${i.line} — ${i.message}`);
        if (applied.length === 0 && manual.length === 0) return 'repair_ci_workflow: no CI-workflow problems detected — the workflows look runnable.';
        return `CI workflow repair:\n${applied.length ? applied.join('\n') : 'No auto-fixable issues.'}${manual.length ? `\n\nNeeds a manual fix (cannot auto-repair):\n${manual.join('\n')}` : ''}`;
      }

      case 'optimize_infra': {
        // GA-15 — static infra optimizer: scan the workspace's Dockerfile / K8s / Terraform for real
        // anti-patterns. Pure logic in InfraOptimizer.ts.
        let ioFiles: string[] = [];
        try { ioFiles = await this.actuator.listFiles(this.workspaceId); } catch { return 'optimize_infra: could not list workspace files.'; }
        const candidates = ioFiles.filter((p) => {
          const b = p.slice(p.lastIndexOf('/') + 1).toLowerCase();
          return (b === 'dockerfile' || b.endsWith('.dockerfile') || b.startsWith('dockerfile.') || /\.(tf|ya?ml)$/i.test(p)) && !/(^|\/)node_modules(\/|$)/.test(p);
        }).slice(0, 40);
        const contents: Array<{ path: string; content: string }> = [];
        for (const p of candidates) {
          try { contents.push({ path: p, content: await withTimeout(this.actuator.readFile(this.workspaceId, p), 5_000, 'readFile') }); } catch { /* skip */ }
        }
        return infraOptimizeSummary(optimizeInfra(contents));
      }

      case 'schema_graph': {
        // GA-5 — the DB schema relationship graph + change-propagation blast radius: what depends on a
        // model/table before you rename/drop it. Pure logic in schemaGraph.ts; reads .prisma/.sql separately.
        let sgFiles: string[] = [];
        try { sgFiles = await this.actuator.listFiles(this.workspaceId); } catch { return 'schema_graph: could not list workspace files.'; }
        const schemaPaths = sgFiles.filter((p) => /\.(prisma|sql)$/i.test(p) && !/(^|[\\/])node_modules([\\/]|$)/.test(p)).slice(0, 30);
        if (schemaPaths.length === 0) return 'schema_graph: no .prisma or .sql schema files found.';
        const sgSources: Array<{ path: string; content: string }> = [];
        for (const p of schemaPaths) {
          try { sgSources.push({ path: p, content: await this.actuator.readFile(this.workspaceId, p) }); } catch { /* skip */ }
        }
        const target = optStr(input, 'model');
        const prismaReport = schemaGraphReport(analyzeSchemaGraph(sgSources), target);
        const sqlReport = schemaGraphReport(analyzeSqlSchema(sgSources), target);
        const parts = [prismaReport, sqlReport].filter(Boolean);
        if (parts.length === 0) return target ? `schema_graph: '${target}' is not a defined model/table.` : 'schema_graph: no models/tables detected in the schema files.';
        return parts.join('\n\n');
      }

      case 'generate_types': {
        // GA-10 — generate TypeScript interfaces from the DB schema (.prisma models / SQL tables) so the
        // frontend + backend share one typed shape. Pure logic in schemaTypeGen.ts.
        // Path is judged BEFORE any schema read so a secret or junk destination is refused even with no schema.
        // `.tsx` is accepted so `src/App.tsx` hits the overwrite door (the spec's `.ts` suffix would reject it first).
        const outPath = optStr(input, 'outPath') || 'src/types/db.ts';
        if (!/^(src|app|lib|types)\/[A-Za-z0-9._/-]+\.tsx?$/.test(outPath)) {
          refuse(`generate_types: refusing "${outPath}" — outPath must be a .ts file under src/, app/, lib/, or types/.`);
        }
        let gtFiles: string[] = [];
        try { gtFiles = await this.actuator.listFiles(this.workspaceId); } catch { return 'generate_types: could not list workspace files.'; }
        const gtPaths = gtFiles.filter((p) => /\.(prisma|sql)$/i.test(p) && !/(^|[\\/])node_modules([\\/]|$)/.test(p)).slice(0, 30);
        if (gtPaths.length === 0) return 'generate_types: no .prisma or .sql schema files found to generate types from.';
        const gtSources: Array<{ path: string; content: string }> = [];
        for (const p of gtPaths) {
          try { gtSources.push({ path: p, content: await this.actuator.readFile(this.workspaceId, p) }); } catch { /* skip */ }
        }
        const gen = generateSchemaTypes(gtSources);
        if (!gen) return 'generate_types: no models/tables were parseable from the schema — nothing to generate.';
        const wrote = await this.guardedWrite(outPath, gen.fileContent, { agent, source: 'generate_types', allowOverwrite: false });
        this.state?.recordFileChange({ path: outPath, kind: wrote.kind }, agent);
        getWorkspaceMemory(this.workspaceId).indexFile(outPath, wrote.content);
        this.scheduleCheckpoint('schema types');
        return `${wrote.kind === 'create' ? 'Created' : 'Updated'} ${outPath} — ${gen.types.length} type(s) from your ${gen.source} schema (${gen.types.map((t) => t.name).slice(0, 12).join(', ')}${gen.types.length > 12 ? '…' : ''}). Import them in the frontend + backend for one shared typed shape.`;
      }

      case 'replace_symbol': {
        const path = optStr(input, 'path');
        const symbol = optStr(input, 'symbol');
        const code = typeof (input as Record<string, unknown>)?.code === 'string' ? (input as Record<string, unknown>).code as string : '';
        if (!path || !symbol || !code.trim()) {
          refuse('replace_symbol: "path", "symbol" and "code" are all required.');
        }
        let current: string;
        try {
          current = await this.actuator.readFile(this.workspaceId, path);
        } catch {
          refuse(`replace_symbol: file not found: ${path}. Use write_file to create it first.`);
        }
        const result = replaceSymbol(current, symbol, code);
        if (!result.ok || typeof result.content !== 'string') {
          refuse(result.error || `replace_symbol: could not replace "${symbol}" in ${path}.`);
        }
        if (result.content === current) {
          return `replace_symbol: no change — the new code for "${symbol}" is identical.`;
        }
        const wrote = await this.guardedWrite(path, result.content, { agent, source: 'replace_symbol', allowOverwrite: true });
        this.state?.recordFileChange({ path, kind: 'modify' }, agent);
        getWorkspaceMemory(this.workspaceId).indexFile(path, wrote.content);
        this.scheduleCheckpoint(`replace ${symbol} in ${path}`);
        const symbolSteeringNotes = await this.writeSteeringNotes({ [path]: wrote.content });
        return `Replaced top-level symbol "${symbol}" in ${path} (AST-safe — surrounding code untouched).` + symbolSteeringNotes;
      }

      case 'check_conventions': {
        const rec = (input as Record<string, unknown>) || {};
        const files = Array.isArray(rec.files) ? rec.files.filter((f): f is string => typeof f === 'string') : [];
        const imports = Array.isArray(rec.imports) ? rec.imports.filter((i): i is string => typeof i === 'string') : [];
        const VALID_KINDS = new Set<IdentifierKind>(['function', 'variable', 'constant', 'component', 'type']);
        const identifiers = (Array.isArray(rec.identifiers) ? rec.identifiers : [])
          .map((x: unknown) => {
            if (typeof x !== 'object' || x === null) return null;
            const o = x as Record<string, unknown>;
            const name = typeof o.name === 'string' ? o.name : '';
            const kind = o.kind as IdentifierKind;
            return name && VALID_KINDS.has(kind) ? { name, kind } : null;
          })
          .filter((x): x is { name: string; kind: IdentifierKind } => x !== null);
        if (files.length === 0 && imports.length === 0 && identifiers.length === 0) {
          refuse('check_conventions: pass at least one of files[], identifiers[], or imports[] to check.');
        }
        const report = analyzeConventions({ files, identifiers, imports });
        if (report.violationCount === 0) {
          return '✓ No naming/convention violations found — files, identifiers and import order are consistent.';
        }
        const lines: string[] = [`Found ${report.violationCount} convention violation(s):`];
        for (const f of report.files) {
          if (!f.ok) lines.push(`• file ${f.path}: expected ${f.expectedCase}${f.suggestion ? ` → ${f.suggestion}` : ''} (${f.reason})`);
        }
        for (const i of report.identifiers) {
          if (!i.ok) lines.push(`• ${i.kind} "${i.name}": expected ${i.expectedCase}${i.suggestion ? ` → ${i.suggestion}` : ''}`);
        }
        if (report.importOrder?.changed) {
          lines.push('• imports are not in the conventional order. Suggested order:');
          for (const l of report.importOrder.ordered) if (l) lines.push(`    ${l}`);
        }
        lines.push('Apply these with edit_file to keep the code consistent.');
        return lines.join('\n');
      }

      case 'generate_release_notes': {
        const rec = (input as Record<string, unknown>) || {};
        const strArr = (v: unknown): string[] => (Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : []);
        const features = strArr(rec.features);
        if (features.length === 0) {
          refuse('generate_release_notes: pass the current "features" array (the app\'s user-visible features).');
        }
        const previousFeatures = strArr(rec.previous_features);
        const note = generateReleaseNote(
          { name: optStr(input, 'name'), features, techStack: strArr(rec.tech_stack) },
          previousFeatures.length > 0 ? { features: previousFeatures } : null,
          { version: optStr(input, 'version'), date: new Date().toISOString().slice(0, 10) },
        );
        const path = optStr(input, 'path') || 'RELEASE_NOTES.md';
        if (!/\.(?:md|txt)$/i.test(path) || isSecretFilePath(path)) {
          refuse(`generate_release_notes: refusing "${path}" — release notes must be a .md or .txt file and not a secret.`);
        }
        const wrote = await this.guardedWrite(path, note.markdown, { agent, source: 'generate_release_notes', allowOverwrite: false });
        this.state?.recordFileChange({ path, kind: wrote.kind }, agent);
        getWorkspaceMemory(this.workspaceId).indexFile(path, wrote.content);
        this.scheduleCheckpoint(`${wrote.kind} ${path}`);
        return `${wrote.kind === 'create' ? 'Created' : 'Updated'} ${path} — ${note.version}: ${note.summary}`;
      }

      case 'update_preview': {
        const port = reqNum(input, 'port');
        if (!Number.isInteger(port) || port < 1 || port > 65535) {
          refuse('port must be an integer 1–65535');
        }
        // 🔴 NOTHING CHANGED, NOTHING TO REFRESH (r6–r10 autopsy, 2026-10-18). The model re-called update_preview
        // on the same port with no file written since the last successful publish, and each call re-ran the
        // secrets write and the bounded port probe for a preview the user already had. The dev server hot-reloads;
        // a call with no change has nothing to publish. AGENTV3_SKIP_UNCHANGED_PREVIEW=off restores the old path.
        if (previewRefreshIsRedundant(this.lastPublishedPreview, port, this.changeCount())) {
          return `The live preview on port ${port} is already published and no file has changed since — nothing to refresh. Do NOT call update_preview again until you change a file.`;
        }
        if (!this.actuator.getPortUrl) {
          throw new Error('Live preview is not available in this sandbox.');
        }
        // The user's own keys MUST be on disk before a dev server starts. This path can start one via the
        // actuator without any run_command having gone through the lazy gate, which is how an imported app
        // booted with none of the keys its owner had saved in Settings (mitrify autopsy 2026-08-04).
        await this.ensureUserSecretsEnvFile(ALWAYS_WRITE_SECRETS);
        // …and the secrets the app mints for ITSELF. The call above returns early when the user has
        // no saved secrets, which is exactly when an app with a session middleware cannot boot.
        await this.ensureSelfIssuedDevSecrets();
        // LOOP-BREAKER (build-diagnostics root cause): once preview has DEFINITIVELY failed —
        // including a managed dev-server start — stop the retry loop cold. Without this the model
        // re-ran update_preview / npm run dev until the step cap (~10 min burned, build reported
        // failed even though the code was finished).
        if (previewGaveUp(this.workspaceId)) {
          refuse('FINAL: the live preview could not be brought up in this sandbox (a managed dev-server start was already attempted). Do NOT call update_preview or restart the dev server again. Finish the build now and tell the user honestly: the files are complete and saved, but the live preview is unavailable in this environment.');
        }
        // Verify the port is actually listening before publishing. Bounded TWO ways so this tool can
        // NEVER hang the whole build (the real freeze we saw: a single sandbox runCommand stalled and
        // update_preview sat in-flight for 15 min until the wall-clock cap). (1) Each port check is
        // wrapped in withTimeout so one stalled `nc` can't block forever; (2) the whole poll has a
        // hard wall-clock budget so it always exits regardless of how the actuator behaves.
        // Tool-agnostic, IPv4-forced check (same fix as the dev-server launcher): the old
        // `nc -z localhost` read a HEALTHY server as DOWN when the sandbox image lacks `nc`, or
        // when `localhost` resolves to IPv6 ::1 while Vite binds IPv4 0.0.0.0. nc → curl → /dev/tcp.
        const pollPort = async (budgetMs: number): Promise<boolean> => {
          const deadline = Date.now() + budgetMs;
          for (let attempt = 0; attempt < 30 && Date.now() < deadline; attempt++) {
            try {
              const chk = await withTimeout(
                this.actuator.runCommand(
                  this.workspaceId,
                  `if nc -z 127.0.0.1 ${port} 2>/dev/null || curl -s -o /dev/null --max-time 2 http://127.0.0.1:${port} 2>/dev/null || (exec 3<>/dev/tcp/127.0.0.1/${port}) 2>/dev/null; then echo PORT_UP; else echo PORT_DOWN; fi`,
                ),
                4_000,
                'preview-port-check',
              );
              if (chk.stdout.includes('PORT_UP')) return true;
            } catch { /* a stalled/failed check just counts as not-ready — keep polling within budget */ }
            if (Date.now() < deadline) await new Promise(r => setTimeout(r, 500));
          }
          return false;
        };
        let portReady = await pollPort(6_000);
        // SELF-HEAL: the preview must not depend on the model having started the dev server
        // correctly (running `npm run dev` as a plain foreground bash returns in ~2s and the
        // process dies — the diagnostics' exact loop). When the port is down and this is a node
        // project, launch the dev server through the actuator's managed long-running path
        // (backgrounded + deps check + port pin + recovery), then re-poll. Bounded.
        let healNote = '';
        if (!portReady) {
          const hasPkg = await this.actuator.readFile(this.workspaceId, 'package.json').then(() => true).catch(() => false);
          if (hasPkg) {
            let healConfirmedUp = false;
            try {
              const heal = await withTimeout(
                this.actuator.runCommand(this.workspaceId, `PORT=${port} npm run dev`),
                240_000,
                'preview-managed-dev-start',
              );
              const healOut = `${heal.stdout || ''}\n${heal.stderr || ''}`;
              const tail = redactSecrets(healOut.trim().slice(-200));
              healNote = ` A managed dev-server start was attempted${tail ? ` (${tail})` : ''}.`;
              // AUTHORITATIVE VERDICT: the managed launcher runs the SAME port check (buildPortWaitCommand)
              // that pollPort re-runs, then prints its result. When it confirms the port UP, TRUST it — a
              // second, independent inline re-poll must NEVER override a launcher-confirmed UP to DOWN. That
              // "two drifting truths, the flaky one wins" bug reported a genuinely-booted app as "the live
              // preview didn't start automatically" (build report 2026-07-06: npm run dev → "dev server is UP
              // on port 5173", yet update_preview's re-poll missed it → no preview published, BUILD_PARTIAL).
              // A health-UP can only ever CONFIRM up; we still fall back to the inline poll when there's no
              // verdict, and getPortUrl below still gates the actual URL — so we never publish a dead preview.
              const verdict = parseDevServerHealthLine(healOut);
              if (verdict?.up) { portReady = true; healConfirmedUp = true; }
            } catch (err) {
              healNote = ` A managed dev-server start was attempted but did not finish in time (${err instanceof Error ? err.message : String(err)}).`;
            }
            if (!healConfirmedUp) portReady = await pollPort(10_000);
          }
        }
        // §12: v5.0-built apps are previewed under the platform's E2B custom domain
        // (mitrify.xyz) instead of the raw *.e2b.app host. Idempotent + scoped to v5.0.
        // Bounded too — getPortUrl talks to the sandbox SDK and must not hang the build.
        let rawUrl: string;
        try {
          rawUrl = await withTimeout(this.actuator.getPortUrl(this.workspaceId, port), 10_000, 'preview-get-url');
        } catch {
          refuse(`WARNING: could not resolve the preview URL for port ${port} (the sandbox did not respond in time) — preview NOT published. Make sure the dev server is up, then call update_preview again.`);
        }
        const url = applyPreviewDomain(rawUrl);
        if (!portReady) {
          // Audit P2: do NOT emit a preview URL the user would click into a blank/502 page — the
          // "preview is EARNED" rule.
          this.previewFails++;
          if (this.previewFails >= 2) {
            markPreviewGaveUp(this.workspaceId);
            refuse(`WARNING: port ${port} is still not responding even after a managed dev-server start.${healNote} Preview NOT published. Do NOT retry update_preview or the dev server — finish the build now and tell the user honestly that the live preview is unavailable; their files are complete and saved.`);
          }
          refuse(`WARNING: port ${port} did not respond.${healNote} Preview NOT published. If dependencies were still installing, you may call update_preview ONE more time; do not retry beyond that.`);
        }
        this.previewFails = 0;
        /**
         * 🔒 THE OLD APP MUST ACTUALLY LEAVE (admin 2026-08-25 — the piano-instead-of-UPI-API preview).
         *
         * This is the one moment we hold PROOF about the new app: its port was just verified UP. Any
         * port this workspace's own records name that differs from it belongs to the PREVIOUS app —
         * whose dev server, left running in the resumed sandbox, wins every honest probe the preview
         * door makes (a live listener is a live listener; the door verified the wrong app perfectly).
         * So: stop that server, retire the recipe that pointed at it, and record the new port as the
         * declared one. Only record-named ports are ever freed — never a swept or guessed list — and
         * database ports never (see previewSupersede.ts). Best-effort: a failure here degrades the
         * preview, it must never touch a build that already succeeded.
         */
        // Hoisted above the supersede block because the REPLY below reads it too — one derivation of
        // the app's ports, used by the veto and by what the agent is told.
        let appPortMap: AppPortMap | null = null;
        try {
          const [recipe, record] = await Promise.all([
            sandboxStore.getRecipe(this.workspaceId),
            sandboxStore.getRecord(this.workspaceId),
          ]);
          /**
           * ASK THE APP ITSELF WHICH PORT IT SERVES ON, before freeing anything.
           *
           * A port answering is not proof it is THIS app — a dev server left by a previous session in
           * a resumed sandbox answers just as convincingly. Without this the supersede below killed the
           * real app's server to bless a leftover (see `sourceDeclaredPort` in previewSupersede.ts for
           * the full report). Bounded and best-effort in every direction: a read that fails or an app
           * that declares nothing leaves `sourceDeclaredPort` null and the behaviour byte-identical to
           * before, because the veto simply has nothing to veto.
           */
          let sourceDeclaredPorts: number[] = [];
          try {
            const portFiles: Record<string, string | undefined> = {};
            for (const path of DECLARED_PORT_FILES) {
              try {
                portFiles[path] = await withTimeout(this.actuator.readFile(this.workspaceId, path), 3_000, 'supersede-declared-port');
              } catch { /* absent is normal — most apps have only one or two of these */ }
            }
            // EVERY port the app declares, not the strongest one. A full-stack app's frontend and API
            // are both its own, and the singular answer protected one while leaving the other killable
            // — report `1a7f4a58` killed a Vite frontend to bless the app's own Express API.
            //
            // 🔒 ONE DERIVATION. `appPortsFrom` is the same function the service graph's answer comes
            // from, so this decision and the graph's report line cannot contradict each other the way
            // they did in that report ("Single service … on port 5173" beside "verified on port 3001").
            appPortMap = appPortsFrom(portFiles);
            sourceDeclaredPorts = appPortMap.all;
          } catch { /* a port hint must never be able to affect a build */ }
          const decision = decideSupersede({ newPort: port, recipe, declaredPort: record?.declaredPort, sourceDeclaredPorts });
          if (decision.staleports.length > 0) {
            await withTimeout(
              this.actuator.runCommand(this.workspaceId, buildPreKillPortCommand(decision.staleports)),
              8_000, 'preview-supersede-kill',
            ).catch(() => { /* the old server surviving is the status quo, not a new failure */ });
          }
          if (decision.retireRecipe || decision.staleports.length > 0) {
            await sandboxStore.supersedeRecipe(this.workspaceId, port);
            // Through the event stream, which BuildDiagnostics already listens to — this dispatcher
            // holds no diagnostics handle of its own, and the user deserves the sentence too: it is
            // the honest explanation of why the preview may have LOOKED like a different app until now.
            if (decision.note) {
              this.events?.emit({ type: 'narration', agent: 'architect', text: `🧹 ${decision.note}`, ts: Date.now() });
            }
          } else {
            // Same app, same port — just keep the declared port fresh for the door.
            await sandboxStore.saveDeclaredPort(this.workspaceId, port);
          }
        } catch { /* superseding is insurance for the NEXT view — never this build's problem */ }
        // Bake the "made by NavBharatAI" badge into the app's index.html the moment the preview is
        // genuinely up (port verified) — so the very preview the user sees, and any later deploy of
        // these same files, carries the signature. Gated by the user's Settings → General toggle;
        // best-effort so it can never break/block a working preview.
        await this.injectAppSignatureIntoIndexHtml();
        this.previewPublished = true;
        this.lastPublishedPreview = { port, changes: this.changeCount() };
        this.events?.emit({ type: 'preview', url, ts: Date.now() });
        // The url is handed to you (not withheld) because your OWN next steps need it — screenshot,
        // curl, a browser check. It must never appear in your reply to the person: they already see
        // the running app in their own Preview panel, and a copied sandbox address is a free, unmetered
        // ticket onto NavBharatAI's bill for anyone it's forwarded to (see redactPreviewUrls, which
        // strips it from your visible text as a backstop — but do not rely on that; do not print it).
        /**
         * 🔒 "A SECOND PROCESS OF THIS APP CAME UP" IS NOT "THE APP MOVED" (autopsy `1a7f4a58`).
         *
         * The agent is not corrected or overridden — it asked for this port and it gets it. But when
         * the port it published is this app's API while the app also has a web page, the reply says so,
         * because that is the one fact the whole failed build turned on: the platform told the agent
         * "your app is running on port 3001", it believed it, and the user's preview served
         * `Cannot GET /` for the rest of the build.
         */
        const secondary = appPortMap && isSecondaryAppPort(appPortMap, port)
          ? ` NOTE: port ${port} is this project's ${appPortMap.frontend === port ? 'web app' : 'API/secondary service'};`
            + ` its web page is served on port ${appPortMap.preview}. A person opening the preview should see the web page,`
            + ` so once that server is up, call update_preview with port=${appPortMap.preview}.`
          : '';
        // A preview of the untouched starter is UP, and that is not the same fact as "your app is up" (failedbr #1275).
        let starterNote = '';
        if (!this._starterExpected) {
          try {
            starterNote = starterPreviewNote(await entryIsStillTheStarter(
              (path) => withTimeout(this.actuator.readFile(this.workspaceId, path), 5_000, 'preview-starter-read'),
            ));
          } catch { starterNote = ''; }
        }
        return `Live preview published (port ${port} verified UP).${secondary}${starterNote} Internal url for your own tool calls only, NEVER to be quoted in your reply to the user: ${url}`;
      }

      case 'task': {
        if (!this.spawnSubAgent) {
          throw new Error('The task tool is not available in this context.');
        }
        const role = reqStr(input, 'role');
        const instruction = reqStr(input, 'instruction');
        if (!isWorkerRole(role)) {
          throw new Error(`task: unknown role "${role}".`);
        }
        if (isPlanningOnlyRole(role)) return PLAN_YOURSELF_NOTE;
        this.events?.emit({ type: 'agent_spawned', agent: role, task: instruction, ts: Date.now() });
        const result = await this.spawnSubAgent(role, instruction + parallelSiblingBrief(readSiblingTasks(input)) + await this.stylesheetBriefFor(role));
        if (!Array.isArray(result.written) || result.written.length > 0) { this._delegateWrote = true; this._delegateWrites += 1; }
        return taskResultWithWrites(role, result);
      }

      case 'second_opinion': {
        const prompt = reqStr(input, 'prompt');
        if (!this.secondOpinion) {
          return 'Second opinion is not available in this context.';
        }
        this.chargePaidTool('second_opinion', 'AGENTV3_MAX_SECOND_OPINION_PER_BUILD', 5);
        const review = await this.secondOpinion(prompt);
        return review;
      }

      case 'consensus': {
        const question = reqStr(input, 'question');
        if (!this.consensus) {
          return 'Consensus is not available in this context.';
        }
        this.chargePaidTool('consensus', 'AGENTV3_MAX_CONSENSUS_PER_BUILD', 3);
        return await this.consensus(question);
      }

      case 'web_search': {
        const query = reqStr(input, 'query');
        if (!this.webSearch) {
          return 'Web search is not available in this context.';
        }
        const MAX_WEB_SEARCH_LIMIT = webSearchMaxLimit();
        const limit = Math.max(1, Math.min(MAX_WEB_SEARCH_LIMIT, Math.floor(Number(input.limit) || 5)));
        return await this.webSearch(query, limit);
      }

      case 'web_fetch': {
        // A3 — read ONE user-supplied URL. All SSRF defence lives in webFetch.ts (shared ssrfGuard,
        // redirect refusal, streamed size cap, timeout); this case only turns the result into the
        // tool's contract. A failure THROWS, like every other tool here, so the agent reads it as a
        // TOOL_ERROR with an honest sentence and can choose what to do next.
        const url = reqStr(input, 'url');
        return formatWebFetchResult(url, await webFetchUrl(url));
      }

      case 'deploy': {
        // PUBLISHING IS THE USER'S DECISION (admin 2026-09-01).
        //
        // A user typed "continue". The build finished and the agent decided by itself — "Build
        // successful! Ab deploy karta hoon." — and their app went onto a public URL. The only thing
        // between a private app and the open internet was a SENTENCE in this tool's description
        // ("use when the user asks to deploy/publish/go live"), and the model did not follow it. A
        // permission enforced by asking the model nicely is not a permission.
        //
        // So it is a gate now, and it DENIES by default: the composition root grants it only for the
        // explicit Publish button or a turn where the user actually asked. The asymmetry is what sets
        // that default — refusing someone who wanted it live costs one sentence and the button is
        // right there, while allowing it wrongly puts unfinished work in public.
        //
        // Refused as a normal tool result, not a throw: the model should RELAY this ("your app is
        // ready, press Publish"), and an error would read to it as the app being unfit to publish.
        if (!this._publishConsent) return PUBLISH_NOT_REQUESTED;

        // A DEPLOY THAT DID NOT DEPLOY MUST NOT REPORT SUCCESS (autopsy build aed2906d, 2026-08-09).
        //
        // Every branch below used to RETURN a sentence. A returned string is a SUCCESSFUL tool result, so
        // the build timeline recorded `✓ deploy (0s)` twice, no URL was ever emitted, and the agent was
        // left guessing — it went off running `ls -la dist/` and `pwd && ls -la` trying to work out what
        // had happened. The user had asked for one thing, a live link, and got neither the link nor an
        // error. THROWING is how every other tool reports a failure here (it becomes a TOOL_ERROR the
        // agent can read and act on), so deploy now uses the same convention as the rest of the catalog.
        // The message text is unchanged — it was already the right explanation, it was just being
        // delivered as if it were good news.
        if (!this.deploy) {
          throw new Error('Deployment is not configured in this context.');
        }
        if (!this.actuator.downloadDistFiles) {
          throw new Error('Deployment requires a real cloud sandbox (set E2B_API_KEY) — not available here.');
        }
        let files: Map<string, Buffer>;
        try {
          files = await this.actuator.downloadDistFiles(this.workspaceId);
        } catch (err) {
          const m = err instanceof Error ? err.message : String(err);
          throw new Error(`Could not read the built site: ${m}. Run "npm run build" first so a dist/ directory exists.`);
        }
        if (files.size === 0) {
          throw new Error('No built files found. Run "npm run build" to produce dist/ before deploying.');
        }
        // …AND IT MUST BE THE USER'S APP, not the starter page (admin 2026-08-25). A publish reported
        // success and handed over a link to "Welcome to Navbharat AI Sandbox — ask AI to build
        // something". Every gate had passed and each was individually right: the build exited 0, an
        // output directory existed, and five files is not zero. Emptiness was the only thing anyone
        // checked, and a placeholder is not empty. See publishablePayload.ts for why this is ONE
        // signal and why it refuses to guess at a second.
        //
        // The SECOND signal needs the workspace's own file list. Best-effort and deliberately so: if
        // the listing fails we pass `undefined`, the check skips, and behaviour is exactly today's. A
        // publish blocked by OUR blindness is the failure mode this guard exists to prevent, so it
        // must never be the thing that stops one.
        let sourcePaths: string[] | undefined;
        try { sourcePaths = await this.actuator.listFiles(this.workspaceId); } catch { sourcePaths = undefined; }
        const publishable = publishableVerdict(entryPagesOf(files), {
          distPaths: [...files.keys()],
          sourcePaths,
        });
        if (!publishable.ok) throw new Error(publishable.reason);
        const url = await this.deploy(this.workspaceId, files);
        this.previewPublished = true;
        this.events?.emit({ type: 'preview', url, ts: Date.now() });
        // P-PIPE.78 — honest bundle size from the dist map we already downloaded (zero extra I/O,
        // pure, never throws). Tells the user how heavy their shipped app is.
        let bundleLine = '';
        try { bundleLine = bundleSummaryLine(summarizeBundle(files)); } catch { /* size is best-effort */ }
        // P-PIPE.116 — post-deploy liveness: one bounded GET to the published URL so the user learns the
        // site actually responds. Best-effort + honest (never claims failure for a still-propagating URL);
        // a transport error / timeout only ADDS a soft note and never affects the deploy success above.
        let liveLine = '';
        try {
          const ctrl = new AbortController();
          const timer = setTimeout(() => ctrl.abort(), 5_000);
          try {
            const res = await fetch(url, { method: 'GET', redirect: 'follow', signal: ctrl.signal });
            liveLine = ` ${livenessLine({ kind: 'http', status: res.status })}`;
          } catch (e) {
            const reason = e instanceof Error && e.name === 'AbortError' ? 'timed out after 5s' : 'connection failed';
            liveLine = ` ${livenessLine({ kind: 'unreachable', reason })}`;
          } finally {
            clearTimeout(timer);
          }
        } catch { /* liveness is best-effort — never affects the deploy result */ }
        // THE PRODUCTION DATABASE (admin's own "asli gap: PRODUCTION DB"). The sandbox's Postgres dies
        // with the build, so a published app points at the user's durable database — which has NO
        // TABLES IN IT. The page loads and then every signup, order and booking fails against a schema
        // that was never created there. Everything up to this point was already built (provisioning,
        // connecting, Studio, the publish gate); this is the step that was missing.
        //
        // Runs the app's OWN migrations, with DATABASE_URL pointed at the live database for these
        // commands only — the sandbox `.env` is untouched, so the preview keeps its throwaway DB. Every
        // command is re-checked against the production allowlist at the moment it would run
        // (productionMigration.ts): `prisma migrate deploy` is allowed, `migrate reset` can never be.
        // Best-effort by design — a migration problem must not turn a successful publish into a
        // failure, so it degrades to an honest line telling the user their app is live but cannot yet
        // save data.
        const migrationLine = await this.migrateProductionDatabase().catch(() => '');
        // THE SERVER HALF THAT DOES NOT COME WITH IT (admin autopsy 2026-09-01).
        //
        // A user's ad-blocker browser was built as TWO processes: `server.ts`, an Express proxy that
        // fetched pages and stripped the ads — the entire product — and a Vite frontend whose
        // dev-server proxy forwarded `/api` to it. Both ran in the sandbox and the platform PROVED it
        // (`curl :3001/health` ok, `curl :3001/api/fetch` returned a real page). Then this tool
        // published the static build, and the summary told the user their browser was ready and would
        // block ads. It could not: a Vite `server.proxy` does not exist after `vite build`, and static
        // hosting cannot run a Node process, so the ad-blocking half was live nowhere. The user saw a
        // site that worked while it was being built and stopped working once it was "finished", and
        // reasonably concluded we had broken it. Nothing broke — the working half was never published.
        //
        // Every existing gate asked "did files come out?" — dist was non-empty and was not the starter
        // page, so `publishableVerdict` passed, correctly. Nobody asked "can what we are publishing
        // actually RUN where we are putting it?"
        //
        // This never blocks the publish: the frontend really is live and taking that away would remove
        // something that works. It removes the false CLAIM instead, by putting the truth in the tool
        // result the agent writes its summary from. Best-effort throughout — a guard that could fail a
        // working publish would be a worse bug than the one it closes.
        let serverNeedLine = '';
        try {
          const [pkg, cfg] = await Promise.all([
            this.actuator.readFile(this.workspaceId, 'package.json').catch(() => undefined),
            (async () => {
              for (const c of ['vite.config.ts', 'vite.config.js', 'webpack.config.js']) {
                try { return await this.actuator.readFile(this.workspaceId, c); } catch { /* next */ }
              }
              return undefined;
            })(),
          ]);
          const verdict = detectServerNeed({ sourcePaths, packageJson: pkg, buildConfig: cfg });
          if (verdict.needsServer) serverNeedLine = ` ${verdict.note}`;
        } catch { /* the guard is advisory — it can never affect a publish */ }
        return `Deployed to a permanent public URL: ${url} (${files.size} files).${bundleLine ? ` ${bundleLine}` : ''}${liveLine}${migrationLine}${serverNeedLine} This stays live after the sandbox stops.`;
      }

      case 'console_errors': {
        if (!this.actuator.getConsoleErrors) {
          return 'Runtime console errors require a real cloud sandbox — not available here.';
        }
        const sinceSec = typeof input.since_seconds === 'number' ? input.since_seconds : 120;
        const since = Date.now() - Math.max(1, sinceSec) * 1000;
        const { errors, captured, lastSessionAt } = await this.actuator.getConsoleErrors(this.workspaceId, since);
        if (errors.length > 0) {
          // Each line carries where it was thrown (Q-2301): without the file the builder edits the wrong one.
          return `Runtime browser errors (${errors.length}):\n` + errors.slice(0, 30).map((e) => `- [${e.kind}] ${locatedErrorText(e)}`).join('\n');
        }
        // 🔴 AN UNREAD CONSOLE IS NOT A CLEAN ONE (autopsy 9cca1fd5, 2026-09-17).
        //
        // This line used to say "the page ran clean" for an EMPTY result, and an empty result is what
        // the actuator returns in two completely different situations: the console was read and held
        // nothing, and the console could not be read at all. The port has carried `captured` — and a
        // doc comment saying "`errors` means 'could NOT check', NOT 'clean'" — for exactly this, and
        // this tool destructured only `errors` and threw the distinction away.
        //
        // It matters because the model acts on what this string says: told "the page ran clean", it
        // writes that into its summary. `claimAudit.ts` exists because of precisely that sentence —
        // a build claimed "no console errors" in the same report that recorded RUNTIME_UNCHECKED.
        //
        // `undefined` keeps the old wording, as the port's own back-compat rule requires: an actuator
        // that has not been updated is not making a claim either way.
        return captured === false
          ? 'The browser console could NOT be read for this window — no browser session left a console log. '
            + 'NOTHING about runtime errors was checked, so this is not evidence either way. Open the app '
            + '(screenshot / browser_action) and ask again if you need a real answer.'
          : consoleCleanVerdict({ lastSessionAt, lastWriteAt: this._lastWriteAt, now: Date.now() });
      }

      // Level 7: structural codemods (AST-safe cross-file refactoring via ts-morph).
      case 'codemod_rename': {
        const oldName = reqStr(input, 'old_name');
        const newName = reqStr(input, 'new_name');
        let files: string[];
        try {
          files = await this.actuator.listFiles(this.workspaceId);
        } catch {
          refuse('codemod_rename: failed to list workspace files.');
        }
        // SCOPED read (default, T3): read code files but KEEP only those referencing the symbol as a
        // whole token, so a repo-wide rename is COMPLETE on 200/1000/5000-file apps — not silently capped
        // at 50 (which left files 51…N with the OLD name → a broken build reported as success). Kill
        // switch AGENTV3_CODEMOD_SCOPED=off restores the exact legacy 50-file behaviour.
        const CODE = /\.(t|j)sx?$/;
        const codeFilesAll = files.filter((f) => CODE.test(f) && !CODEMOD_SKIP.test(f));
        const fileContents: CodemodeFile[] = [];
        let renameSkipped = 0;
        if (envKillSwitch('AGENTV3_CODEMOD_SCOPED')) {
          for (const f of codeFilesAll.slice(0, 50)) {
            try { fileContents.push({ path: f, content: await this.actuator.readFile(this.workspaceId, f) }); } catch { /* skip */ }
          }
        } else {
          for (const f of codeFilesAll.slice(0, 6000)) { // hard I/O bound; the AST cost stays on the shortlist
            try {
              const content = await this.actuator.readFile(this.workspaceId, f);
              if (!containsSymbol(content, oldName)) continue;
              if (fileContents.length >= 2000) { renameSkipped++; continue; } // safety cap → honest report, never a silent drop
              fileContents.push({ path: f, content });
            } catch { /* skip unreadable file */ }
          }
        }
        const result = await renameSymbol(fileContents, oldName, newName);
        if (!result.ok) return `codemod_rename failed: ${result.error}`;
        await this.commitCodemodWrites(result.changes, agent, 'codemod_rename');
        this.scheduleCheckpoint(`codemod rename ${oldName} → ${newName}`);
        const renameBase = result.summary || `Renamed "${oldName}" → "${newName}" in ${result.changes.length} file(s).`;
        const renameNote = codemodTruncationNote('codemod_rename', renameSkipped);
        return renameNote ? `${renameBase}\n${renameNote}` : renameBase;
      }

      case 'codemod_add_prop': {
        const componentName = reqStr(input, 'component_name');
        const propName = reqStr(input, 'prop_name');
        const propType = reqStr(input, 'prop_type');
        const defaultValue = optStr(input, 'default_value');
        let files: string[];
        try {
          files = await this.actuator.listFiles(this.workspaceId);
        } catch {
          refuse('codemod_add_prop: failed to list workspace files.');
        }
        // SCOPED read (default, T3): only files referencing the component as a whole token — so adding a
        // prop reaches every definition + call site across a large repo, not a blind first-50. Kill switch
        // AGENTV3_CODEMOD_SCOPED=off restores the exact legacy 50-file behaviour.
        const CODE = /\.(t|j)sx?$/;
        const codeFilesAll = files.filter((f) => CODE.test(f) && !CODEMOD_SKIP.test(f));
        const fileContents: CodemodeFile[] = [];
        let addPropSkipped = 0;
        if (envKillSwitch('AGENTV3_CODEMOD_SCOPED')) {
          for (const f of codeFilesAll.slice(0, 50)) {
            try { fileContents.push({ path: f, content: await this.actuator.readFile(this.workspaceId, f) }); } catch { /* skip */ }
          }
        } else {
          for (const f of codeFilesAll.slice(0, 6000)) {
            try {
              const content = await this.actuator.readFile(this.workspaceId, f);
              if (!containsSymbol(content, componentName)) continue;
              if (fileContents.length >= 2000) { addPropSkipped++; continue; }
              fileContents.push({ path: f, content });
            } catch { /* skip unreadable file */ }
          }
        }
        const result = await addComponentProp(fileContents, componentName, propName, propType, defaultValue);
        if (!result.ok) return `codemod_add_prop failed: ${result.error}`;
        await this.commitCodemodWrites(result.changes, agent, 'codemod_add_prop');
        this.scheduleCheckpoint(`codemod add prop ${propName} to ${componentName}`);
        const addPropBase = result.summary || `Added prop "${propName}" to ${componentName} in ${result.changes.length} file(s).`;
        const addPropNote = codemodTruncationNote('codemod_add_prop', addPropSkipped);
        return addPropNote ? `${addPropBase}\n${addPropNote}` : addPropBase;
      }

      case 'codemod_move_file': {
        // C7 — move/rename a file and rewrite EVERY importer's specifier in one surgical step, instead
        // of hand-editing each caller. Uses the A1 code graph to read only the affected files (the
        // moved file, its importers, and its own import targets), then applies the pure computeMove plan.
        // Paths are workspace-relative; the actuator sanitizes on write, computeMove refuses any
        // `from` that isn't a real indexed file (so the rm below only ever targets a legit file),
        // and the rm itself is additionally guarded against shell metacharacters + traversal.
        const from = reqStr(input, 'from').trim().replace(/^\.?\//, '');
        const to = reqStr(input, 'to').trim().replace(/^\.?\//, '');
        if (!from || !to) return 'codemod_move_file: both "from" and "to" workspace paths are required.';
        // C2 — BOTH ends. Moving a protected file OUT is as destructive as editing it, and moving one
        // INTO a protected folder plants a file the owner said to leave alone.
        this.assertWritable(from);
        this.assertWritable(to);
        const graph = getWorkspaceMemory(this.workspaceId).graph();
        // Affected set: the moved file + who imports it + what it imports (all from the indexed graph).
        const needed = new Set<string>([from, ...whoImports(graph, from), ...dependenciesOf(graph, from)]);
        // Fallback: if the graph didn't know this file yet, scan the workspace so importers aren't missed.
        if (needed.size <= 1) {
          try {
            const CODE = /\.(t|j)sx?$/;
            for (const f of await this.actuator.listFiles(this.workspaceId)) {
              if (CODE.test(f) && !CODEMOD_SKIP.test(f)) needed.add(f);
            }
          } catch { /* fall through with what we have */ }
        }
        const contents: MoveFile[] = [];
        for (const f of needed) {
          try { contents.push({ path: f, content: await this.actuator.readFile(this.workspaceId, f) }); }
          catch { /* skip unreadable/nonexistent */ }
        }
        const result = computeMove(contents, from, to);
        if (!result.ok) refuse(`codemod_move_file failed: ${result.error}`);
        // TD-3: a failed write must not be followed by `rm`. Swallowing the error used to delete
        // the only copy of the file.
        const failed: string[] = [];
        for (const { path, after } of result.changes) {
          try {
            const wrote = await this.guardedWrite(path, after, { agent, source: 'codemod_move_file', allowOverwrite: true });
            getWorkspaceMemory(this.workspaceId).indexFile(path, wrote.content);
          } catch { failed.push(path); }
        }
        const destContent = result.changes.find((c) => c.path === to)?.after;
        const destOk = !failed.includes(to) && destContent !== undefined &&
          (await this.actuator.readFile(this.workspaceId, to).then((c) => c === destContent, () => false));
        if (!destOk || failed.length > 0) {
          refuse(`codemod_move_file did not complete: ${failed.length ? `could not write ${failed.join(', ')}` : `${to} could not be verified`}. ` +
            `${from} was NOT deleted, so nothing was lost. Fix the cause and retry, or move the file with write_file + bash rm.`);
        }
        this.state?.recordFileChange({ path: to, kind: 'create' }, agent);   // only after success
        // Complete the move: remove the old path. Guard against shell metacharacters; report honestly on failure.
        let removed = false;
        if (/^[A-Za-z0-9._/-]+$/.test(from) && !from.split('/').includes('..')) {
          try { this.assertWritable(from); }
          catch {
            return result.summary + `\nNOTE: could not delete the old file ${from} — remove it manually (its importers already point to ${to}).`;
          }
          const rm = await this.actuator
            .runCommand(this.workspaceId, `rm -f '${from}'`)
            .catch(() => ({ exitCode: -1, stdout: '', stderr: '' }));
          removed = rm.exitCode === 0;
          if (removed) this.state?.recordFileChange({ path: from, kind: 'delete' }, agent);
          // The old path must leave the build's own maps too, or the final save puts it back (Q-246's
          // sibling: every other delete already reconciles; this rm did not).
          if (removed) await this.reconcileDeletions([from]);
        }
        this.scheduleCheckpoint(`codemod move ${from} → ${to}`);
        return result.summary + (removed ? '' : `\nNOTE: could not delete the old file ${from} — remove it manually (its importers already point to ${to}).`);
      }

      default:
        // A CONNECTED SERVICE'S TOOL (MCP). Checked here, at the END, on purpose: a built-in `case`
        // always wins, so a connected server can never take over a platform tool even if the prefix
        // guard were somehow bypassed. Two independent defences, not one.
        if (isExternalToolName(call.name)) return await this.runExternalTool(call);
        throw new Error(`Unknown tool: ${call.name}`);
    }
  }
}

/**
 * Topological sort for write_files_batch: ensures dependency files are written
 * before files that import them. Handles cycles safely (cycle → original order for
 * affected nodes). Pure, no I/O.
 */
function topoSortBatch(
  files: { path: string; content: string }[],
): { path: string; content: string }[] {
  if (files.length <= 1) return files;
  const pathSet = new Set(files.map(f => f.path));
  const fileMap = new Map(files.map(f => [f.path, f]));

  // For each file, find which other batch files it imports (relative imports only).
  const getDeps = (file: { path: string; content: string }): string[] => {
    const deps: string[] = [];
    const importRe = /from\s+['"](\.[^'"]+)['"]/g;
    let m: RegExpExecArray | null;
    while ((m = importRe.exec(file.content)) !== null) {
      const spec = m[1].replace(/^\.\.?\//, ''); // strip leading ./ or ../
      for (const p of pathSet) {
        if (p === file.path) continue;
        const base = p.replace(/\.(ts|tsx|js|jsx)$/, '');
        const tail = base.split('/').slice(-1)[0] ?? '';
        if (tail === spec || base.endsWith('/' + spec) || base === spec) {
          deps.push(p);
        }
      }
    }
    return deps;
  };

  const sorted: { path: string; content: string }[] = [];
  const visiting = new Set<string>();
  const visited = new Set<string>();

  const visit = (path: string): void => {
    if (visited.has(path)) return;
    if (visiting.has(path)) return; // cycle — skip to avoid infinite loop
    visiting.add(path);
    for (const dep of getDeps(fileMap.get(path)!)) {
      if (pathSet.has(dep)) visit(dep);
    }
    visiting.delete(path);
    visited.add(path);
    sorted.push(fileMap.get(path)!);
  };

  for (const file of files) visit(file.path);
  return sorted;
}

/**
 * Level 6 — Test file hint: if a matching test file name can be inferred from
 * the given path, return a short note suggesting the test command. Pure, no I/O.
 */
function testFileHint(filePath: string): string {
  const CODE = /\.(t|j)sx?$/;
  if (!CODE.test(filePath)) return '';
  const base = filePath.replace(/\.(t|j)sx?$/, '');
  const basename = base.split('/').pop() ?? '';
  // Emit a hint so the agent knows to look for a test file and run it.
  return (
    `\nTEST HINT: if a test file exists (e.g. ${basename}.test.tsx), run it to verify: ` +
    `npm test -- --run ${basename}`
  );
}

/** What the bash tool says about a call that carried no command. Exported for its test. PURE. */
export function emptyCommandMessage(input: Record<string, unknown>): string {
  const sent = Object.keys(input ?? {});
  return 'bash was called with an EMPTY command, so nothing ran — this is not a success. '
    + (sent.length ? `You sent argument(s): [${sent.join(', ')}]. ` : '')
    + 'Retry with the shell command in "command", e.g. {"command": "npm run build"} — or skip this call if you meant to do nothing.';
}

function reqStr(input: Record<string, unknown>, key: string): string {
  // MALFORMED-CALL REPAIR (CrewHub autopsy 2026-07-20: 9 wasted turns on `{"file": …}` instead of
  // `{"path": …}`): accept a well-known alias when the canonical key is absent, and when nothing
  // matches, throw an INSTRUCTIVE error that teaches the model the exact retry shape.
  const resolved = resolveStringArg(input, key);
  if (resolved) return resolved.value;
  throw new Error(missingArgMessage(input, key));
}

function reqNum(input: Record<string, unknown>, key: string): number {
  const v = input[key];
  const n = typeof v === 'number' ? v : typeof v === 'string' ? Number(v) : NaN;
  if (!Number.isFinite(n)) throw new Error(`Missing/invalid number argument: ${key}`);
  return n;
}

function optStr(input: Record<string, unknown>, key: string): string | undefined {
  const v = input[key];
  return typeof v === 'string' ? v : undefined;
}

/**
 * Read one todo item the model sent. Q-1083.
 *
 * 🔴 A WHOLE TURN WAS LOST TO A FIELD WE ALREADY KNEW (build 7805e6d7, 2026-10-14):
 * `TOOL_ERROR — Tool call failed: update_todo: item 1 is missing a title` (architect, 0 s). Item ONE,
 * not item zero, which is the tell: the model sent a complete first item and then, for the next one,
 * sent what it was actually changing — an id and a status. For a tool literally called `update_todo`
 * that is a reasonable thing to send, and the schema does say `required: ['id','title','status']`, so
 * the call was malformed. But OUR response threw the entire call away, and with it the turn, when the
 * stored list ALREADY HELD that id's title. Rejecting a call whose missing field we can look up is
 * self-inflicted waste — and this build lost six more turns to `update_todo` besides (Q-987's class,
 * fixed separately by #3743's `todoOnlyTurn`).
 *
 * So: an item with a known id keeps its stored title, a bare string is read as a title, and the honest
 * throw stays for the one case that genuinely cannot be answered — a NEW id with no title anywhere.
 * Every branch here can only rescue a call that used to throw; none changes a call that already worked.
 */
function titleOf(obj: Record<string, unknown>, item: unknown, id: string, known: ReadonlyMap<string, string>): string {
  if (typeof item === 'string' && item.trim()) return item.trim(); // `todos: ["do x", "do y"]`
  if (typeof obj.title === 'string' && obj.title.trim()) return obj.title.trim();
  return known.get(id) ?? ''; // the id we already have a title for — the reported case
}

let catalogByName: Map<string, ReturnType<typeof defaultToolCatalog>[number]> | null = null;
function catalogDef(name: string): ReturnType<typeof defaultToolCatalog>[number] | undefined {
  catalogByName ??= new Map(defaultToolCatalog().map((t) => [t.name, t] as const));
  return catalogByName.get(name);
}

function parseTodos(input: Record<string, unknown>, existing: readonly TodoItem[] = []): TodoItem[] {
  const raw = input.todos;
  if (!Array.isArray(raw)) throw new Error('update_todo: todos must be an array.');
  const valid: TodoStatus[] = ['pending', 'in_progress', 'done', 'blocked'];
  const known = new Map(existing.map((t) => [t.id, t.title] as const));
  return raw.map((item, i) => {
    const obj = (item ?? {}) as Record<string, unknown>;
    const id = typeof obj.id === 'string' ? obj.id : String(i + 1);
    const title = titleOf(obj, item, id, known);
    if (!title) {
      // Still honest, and now actionable: it says what it looked for and could not find.
      throw new Error(`update_todo: item ${i} has no title, and its id (${id}) is not one of the ${known.size} todo(s) already on the list, so there is no stored title to keep. Send the title with it.`);
    }
    const status = valid.includes(obj.status as TodoStatus) ? (obj.status as TodoStatus) : 'pending';
    const owner = typeof obj.owner === 'string' ? (obj.owner as AgentRole) : undefined;
    return owner ? { id, title, status, owner } : { id, title, status };
  });
}

function summarize(content: string): string {
  const oneLine = content.replace(/\s+/g, ' ').trim();
  return oneLine.length > MAX_SUMMARY ? oneLine.slice(0, MAX_SUMMARY) + '…' : oneLine;
}

export function miniDiff(oldStr: string, newStr: string): string {
  return boundedWholeFileDiff(oldStr, newStr);
}

/**
 * E7 — a BOUNDED whole-file diff for the live `diff` event emitted on write_file / write_files_batch,
 * so a CREATE (or a wholesale rewrite) streams its content to the UI Diff tab as it happens — instead
 * of the Diff tab staying empty through an all-creates fresh build. A create (empty old) shows
 * additions only; a rewrite shows removed then added. Each side is capped at `maxLines` with a
 * "… (N more lines)" note so a large file never produces an unbounded event payload. Pure + tested.
 */
export function boundedWholeFileDiff(oldStr: string, newStr: string, maxLines = 160): string {
  const clip = (text: string, prefix: '+' | '-'): string[] => {
    const arr = text.split('\n');
    if (arr.length <= maxLines) return arr.map((l) => `${prefix} ${l}`);
    const shown = arr.slice(0, maxLines).map((l) => `${prefix} ${l}`);
    shown.push(`… (${arr.length - maxLines} more line${arr.length - maxLines === 1 ? '' : 's'})`);
    return shown;
  };
  const parts: string[] = [];
  if (oldStr.length > 0) parts.push(...clip(oldStr, '-'));
  parts.push(...clip(newStr, '+'));
  return parts.join('\n');
}

/**
 * Build a regex that matches `literal` but treats every run of whitespace as
 * flexible (\s+), so an edit whose indentation/spacing is slightly off still
 * matches. Regex metacharacters are escaped first, so the ONLY special behavior
 * is the whitespace flexibility — there are no nested quantifiers, so it cannot
 * backtrack catastrophically. Returns null for whitespace-only input (a
 * meaningless flexible match).
 */
function flexibleWhitespaceRegex(literal: string): RegExp | null {
  if (!literal.trim()) return null;
  const escaped = literal.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const pattern = escaped.replace(/\s+/g, '\\s+');
  try {
    return new RegExp(pattern, 'g');
  } catch {
    return null;
  }
}

/**
 * When an edit_file `old_string` doesn't match, show the region of the file the model most likely MEANT
 * to edit — anchored to the closest actual line — instead of always the first 1500 chars.
 *
 * ROOT CAUSE (deep-test build #5, 2026-07-17): on a large, growing file (App.tsx reached 600+ lines while
 * the SVG-charts feature was added) an edit near the END drifts (the model works from a stale view). The
 * old "not found" error showed only the FILE HEAD (imports + interface) — useless for a target near line
 * 600 — so the agent had to spend an extra read_file, then re-drifted, then failed again, burning steps
 * toward the 120-step cap it ultimately hit. Anchoring the preview to the closest real line lets the model
 * copy the correct current text in ONE retry. Pure + deterministic; bounded so a huge file can't blow the
 * message. Copy-safe: NO line-number prefixes inside the fenced block (the range is stated in the header),
 * so the model can copy the shown lines verbatim into a new old_string.
 */
/**
 * The CSS selectors an edit's `old_string` opens a rule for (`.btn-danger {`) that have no rule in the
 * file. Only selector-shaped lines ending in `{` are read, so a JS/TS edit can never produce one. PURE.
 */
export function missingCssSelectors(existing: string, oldStr: string): string[] {
  const out: string[] = [];
  for (const raw of String(oldStr ?? '').split('\n')) {
    // Linear by construction: an end check, then one class with no nesting (a nested optional group
    // here backtracked for a full minute on an ordinary sentence — caught by the existing suite).
    const line = raw.trim();
    if (!line.endsWith('{') || line.length > 200) continue;
    const sel = line.slice(0, -1).trim();
    if (!/^[.#][\w-][\w\s.#:>+~,()-]*$/.test(sel)) continue;
    if (!/^[.#]/.test(sel)) continue; // class/id rules only — a bare `div {` or `@media … {` is too common to judge
    const re = new RegExp(`(^|[\\s,}])${sel.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/\s+/g, '\\s+')}\\s*[,{]`, 'm');
    if (!re.test(existing) && !out.includes(sel)) out.push(sel);
  }
  return out.slice(0, 5);
}

/** The head-and-tail view of a long file used when an edit's anchor is nowhere in it. PURE. */
function nearestEditRegionHeadTail(existing: string, maxChars: number): string {
  if (existing.length <= maxChars) return `Current file content:\n\`\`\`\n${existing}\n\`\`\`\n`;
  const tailChars = Math.floor(maxChars * 0.4);
  return `Top of the file:\n\`\`\`\n${existing.slice(0, maxChars - tailChars)}\n…\n\`\`\`\n`
    + `End of the file:\n\`\`\`\n…\n${existing.slice(existing.length - tailChars)}\n\`\`\`\n`;
}

export function nearestEditRegion(existing: string, oldStr: string, windowLines = 24, maxChars = 2400, opts: { path?: string } = {}): string {
  const lines = existing.split('\n');
  // Distinctive anchors from the intended edit: longest trimmed lines first — a token-bearing line like
  // `const categoryTotals = expenses.reduce(...)` locates the region far better than a bare `}` / `return (`.
  const anchors = oldStr.split('\n')
    .map((l) => l.trim())
    .filter((l) => l.length >= 8 && /[A-Za-z0-9]/.test(l))
    .sort((a, b) => b.length - a.length)
    .slice(0, 6);
  let hit = -1;
  for (const a of anchors) { const i = lines.findIndex((l) => l.trim() === a); if (i >= 0) { hit = i; break; } }
  if (hit < 0) for (const a of anchors) { const i = lines.findIndex((l) => l.includes(a)); if (i >= 0) { hit = i; break; } }
  if (hit < 0) {
    // 🔴 A RULE THAT WAS NEVER THERE (autopsy 51ef24ad, 2026-10-04). A sub-agent tried to EDIT
    // `.btn-danger { … }` and `.nb-main { … }` in the design-kit stylesheet three times — neither rule
    // existed. Its read had been compacted to head+tail, so it edited from memory, and the miss showed it
    // only the top of the file, which could not tell it "that rule does not exist". Said directly now.
    const absent = missingCssSelectors(existing, oldStr);
    const absentNote = absent.length > 0
      ? `The rule${absent.length === 1 ? '' : 's'} ${absent.map((x) => `\`${x}\``).join(', ')} ${absent.length === 1 ? 'does' : 'do'} not exist in this file — `
        + `there is nothing to edit. ${APPEND_WITH_EMPTY_OLD_STRING} Send the full rule as new_string.\n`
      : '';
    if (absentNote) return absentNote + nearestEditRegionHeadTail(existing, maxChars);
    // No anchor located anywhere — the intended text may be entirely gone/hallucinated. Show the head,
    // honestly labelled as such (not the target), so the model re-reads instead of trusting a wrong region.
    if (existing.length <= maxChars) {
      return `Current file content (top of file — your target text was not located anywhere):\n\`\`\`\n${existing}\n\`\`\`\n`;
    }
    // 🔴 AND THE END OF A LONG FILE (autopsy 1be16985, 2026-10-01). A model ADDING rules to a 529-line
    // stylesheet anchored its edit on the last lines it guessed the file ended with; the miss showed it
    // the first 60 lines, it read the tail, and then ended its turn — and the 3,067 tokens of CSS it had
    // just written were never applied. An edit that adds to the end of a file is anchored on the END,
    // so the end is what the model needs to see. It is also told that an empty old_string appends,
    // which needs no anchor at all.
    const tailChars = Math.floor(maxChars * 0.4);
    const head = existing.slice(0, maxChars - tailChars);
    const tail = existing.slice(existing.length - tailChars);
    return `Current file content (your target text was not located anywhere). Top of the file:\n\`\`\`\n${head}\n…\n\`\`\`\n`
      + `End of the file:\n\`\`\`\n…\n${tail}\n\`\`\`\n`
      + `${APPEND_WITH_EMPTY_OLD_STRING} If adding was what this edit meant, send the same new_string again that way.\n`;
  }
  const from = Math.max(0, hit - windowLines);
  const to = Math.min(lines.length, hit + windowLines + 1);
  let window = lines.slice(from, to).join('\n');
  if (window.length > maxChars) window = window.slice(0, maxChars) + '\n…(truncated — call read_file for more)';
  // 🔴 THE ONE NOT-FOUND BRANCH THAT NEVER SAID HOW TO APPEND (autopsy 9c612cdb, Q-986). An anchor quoted
  // from a compacted memory of the kit's last lines partly matched (nearest line 526 of 538), so the miss
  // landed HERE — and this branch, alone of the four, gave no append route: the retry resent 1,964 tokens
  // of CSS. Said whenever the edit was plausibly an addition: the window reaches the end of the file, or the
  // file is a stylesheet (where nearly every edit to a sheet the model did not write is an addition).
  const maybeAddition = to >= lines.length || (opts.path !== undefined && isProjectStylesheet(opts.path));
  return `Current file content around your closest match (lines ${from + 1}-${to}, nearest at line ${hit + 1}):\n\`\`\`\n${window}\n\`\`\`\n`
    + (maybeAddition ? `${APPEND_WITH_EMPTY_OLD_STRING}\n` : '');
}

/** Result of applying a single edit_file replacement. */
export interface EditResult {
  /** The full file content after the replacement. */
  updated: string;
  /** The exact text that was replaced (verbatim from the file) — used for the diff. */
  matchedOld: string;
  /** Human-readable note ('' on an exact hit; explains a whitespace-flexible match). */
  note: string;
}

/**
 * Apply one edit_file replacement with a whitespace-tolerant fallback.
 *
 *  0. APPEND: an EMPTY `old_string` is the model's signal to ADD content (not to
 *     search) — append `new_string` to the END of the file.
 *  1. EXACT: if `oldStr` occurs exactly once, replace it. More than once →
 *     ambiguous, throw (the model must add surrounding context).
 *  2. FLEXIBLE: if `oldStr` is not found exactly (0 matches), retry treating any
 *     run of whitespace as flexible. This rescues edits where the model's
 *     indentation or spacing is slightly off. The flexible match must STILL be
 *     unique — 0 or >1 flexible matches throw the same honest errors.
 *
 * Pure and deterministic — unit-testable without a sandbox. The `path` is only
 * used to make error messages specific.
 */
/**
 * Where each match of an ambiguous `old_string` sits, with a line of context either side, so the retry can
 * pick the one it meant without a read_file round-trip (autopsy 2f723acb: an ambiguous edit to the
 * stylesheet was followed by a whole re-read of it). At most three matches are shown. PURE.
 */
export function ambiguousEditRegions(existing: string, offsets: Iterable<number>, max = 3): string {
  const lines = existing.split('\n');
  const lineOf = (offset: number): number => existing.slice(0, offset).split('\n').length; // 1-based
  const shown: string[] = [];
  let total = 0;
  for (const off of offsets) {
    total++;
    if (shown.length >= max) continue;
    const ln = lineOf(off);
    const from = Math.max(1, ln - 1);
    const to = Math.min(lines.length, ln + 1);
    const block: string[] = [];
    for (let i = from; i <= to; i++) block.push(`${String(i).padStart(5)}| ${lines[i - 1].slice(0, 160)}`);
    shown.push(`Match at line ${ln}:\n${block.join('\n')}`);
  }
  if (shown.length === 0) return '';
  const more = total > shown.length ? `\n(and ${total - shown.length} more)` : '';
  // Most ambiguous anchors in a stylesheet are an attempt to ADD rules after a common block (autopsy 981ce4cc:
  // `@media (prefers-reduced-motion: reduce) {` twice in src/index.css, two failed edits and a read). The
  // not-found error already says how to append; this one did not.
  return `\n${shown.join('\n')}${more}\nAdd a neighbouring line from the match you mean to old_string so it is unique. `
    + APPEND_WITH_EMPTY_OLD_STRING;
}

/**
 * Keep text spliced into a file in that file's newline convention. A CRLF file stays CRLF-only
 * (no bare `\n`). An LF file is not rewritten as CRLF.
 */
function withFileNewlines(existing: string, inserted: string): string {
  if (!existing.includes('\r\n')) return inserted;
  return inserted.replace(/\r\n/g, '\n').replace(/\n/g, '\r\n');
}

/**
 * Put the provenance sentence into an `old_string not found` error, right after its first sentence; any other
 * error passes through untouched. PURE.
 */
export function withEditMissProvenance(err: unknown, path: string, oldStr: string, current: string, views: FileViews | null | undefined): unknown {
  if (!(err instanceof Error) || !err.message.startsWith('edit_file: old_string not found')) return err;
  const why = explainEditMiss(path, oldStr, current, views);
  if (!why) return err;
  const cut = err.message.indexOf('. ') + 2;
  const out = new Error(err.message.slice(0, cut) + why + err.message.slice(cut));
  out.stack = err.stack;
  return out;
}

/**
 * The arguments a `run_recipe` call carries: its `input` object when one is given, otherwise every key beside `name`
 * (the flat shape a model naturally writes — failedbr #2431). PURE.
 */
export function recipeArguments(input: Record<string, unknown> | null | undefined): Record<string, unknown> {
  const rec = input && typeof input === 'object' ? input : {};
  const inner = rec.input;
  if (inner && typeof inner === 'object' && !Array.isArray(inner) && Object.keys(inner).length > 0) return inner as Record<string, unknown>;
  const rest: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(rec)) if (k !== 'name' && k !== 'input' && v !== undefined) rest[k] = v;
  return rest;
}

export function applyEdit(existing: string, oldStr: string, newStr: string, path = 'file'): EditResult {
  // APPEND MODE (Connectly Edit #1 autopsy 2026-07-21): the model wanted to ADD styles to Navbar.css and
  // called edit_file with an EMPTY old_string. An empty string "matches" at every character position, so
  // the old code reported `not unique (1377 matches)` and the model then flailed read→append for several
  // turns. An empty old_string has one sensible meaning — append the new content to the end of the file.
  // Deterministic + SAFE: an empty old_string previously only ERRORED, so no working behaviour changes.
  if (oldStr === '') {
    const sep = existing.length > 0 && !existing.endsWith('\n') ? '\n' : '';
    const inserted = withFileNewlines(existing, sep + newStr);
    return { updated: existing + inserted, matchedOld: '', note: 'empty old_string → appended new_string to the end of the file' };
  }
  const exact = existing.split(oldStr).length - 1;
  if (exact === 1) {
    // Slice-concatenate (NOT String.replace) so a `$` in newStr is inserted LITERALLY. JS's
    // String.prototype.replace treats `$&`, `$1`, `` $` ``, `$'`, `$$` in the replacement string as
    // SPECIAL patterns — and those are everywhere in real code (template literals `${x}`, jQuery `$`,
    // regex, Tailwind arbitrary values). Using replace here silently corrupted any edit whose
    // new_string contained a `$` (the "editing gadbad kar deta hai" bug). Mirrors the whitespace-
    // flexible path below, which already concatenates safely.
    const idx = existing.indexOf(oldStr);
    const inserted = withFileNewlines(existing, newStr);
    return { updated: existing.slice(0, idx) + inserted + existing.slice(idx + oldStr.length), matchedOld: oldStr, note: '' };
  }
  if (exact > 1) {
    throw new Error(
      `edit_file: old_string is not unique in ${path} (${exact} matches) — include more surrounding context.`
        + ambiguousEditRegions(existing, (function* () {
          let at = existing.indexOf(oldStr);
          while (at >= 0) { yield at; at = existing.indexOf(oldStr, at + Math.max(1, oldStr.length)); }
        })()),
    );
  }
  // exact === 0 → whitespace-flexible fallback.
  const flexible = flexibleWhitespaceRegex(oldStr);
  const matches = flexible ? [...existing.matchAll(flexible)] : [];
  if (matches.length === 0) {
    // Give the model the current text AROUND ITS INTENDED TARGET (not just the file head) so it can craft
    // the correct old_string in ONE retry without a wasteful read_file round-trip — the step-burn that
    // helped push deep-test build #5 into its 120-step cap. See nearestEditRegion.
    throw new Error(
      `edit_file: old_string not found in ${path}. ` +
        `The string you supplied does not appear verbatim (or close enough) in the current file. ` +
        `${nearestEditRegion(existing, oldStr, undefined, undefined, { path })}` +
        `Copy the exact lines you want to change from the content above and retry.`,
    );
  }
  if (matches.length > 1) {
    throw new Error(
      `edit_file: old_string is not unique in ${path} (${matches.length} whitespace-flexible matches) — include more surrounding context.`
        + ambiguousEditRegions(existing, matches.map((m) => m.index ?? 0)),
    );
  }
  const m = matches[0];
  const start = m.index ?? 0;
  const matchedOld = m[0];
  const inserted = withFileNewlines(existing, newStr);
  const updated = existing.slice(0, start) + inserted + existing.slice(start + matchedOld.length);
  return { updated, matchedOld, note: ' (matched ignoring whitespace differences)' };
}


/**
 * A glob as the tool's own callers write it. 🔴 BRACES (autopsy "Universal Remote", 2026-09-27): the
 * reviewer asked for `src/**\/*.{ts,tsx,css}` and was told "(no files match)" in a project full of
 * them — `{` and `}` were escaped as literals, so the most common multi-extension glob there is
 * matched nothing and the reviewer spent three steps finding its own files. `{a,b}` now means either
 * (one level, which is every form a model writes); an unclosed `{` is still a literal.
 */
export function globToRegExp(glob: string): RegExp {
  let re = '';
  let inBrace = false;
  for (let i = 0; i < glob.length; i++) {
    const c = glob[i];
    if (c === '{' && !inBrace && glob.indexOf('}', i) > i) {
      re += '(?:';
      inBrace = true;
    } else if (c === '}' && inBrace) {
      re += ')';
      inBrace = false;
    } else if (c === ',' && inBrace) {
      re += '|';
    } else if (c === '*') {
      if (glob[i + 1] === '*') {
        // `**/` is an optional directory prefix — NOT `.*`, which also matches a suffix inside a
        // filename (`**/test.ts` must not match `src/latest.ts`). A bare `**` stays `.*`.
        if (glob[i + 2] === '/') {
          re += '(?:.*/)?';
          i += 2;
        } else {
          re += '.*';
          i++;
        }
      } else {
        re += '[^/]*';
      }
    } else if (c === '?') {
      re += '[^/]';
    } else if ('.+^${}()|[]\\'.includes(c)) {
      re += '\\' + c;
    } else {
      re += c;
    }
  }
  return new RegExp(`^${re}$`);
}

