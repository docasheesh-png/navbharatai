// WHICH COMMAND AND PORT BRING THIS PREVIEW BACK — the revival recipe's inputs, decided in one place
// (failedbr #2620, 2026-12-08).
//
// 🔴 THE REPORT. A follow-up edit ("make the app accessible") rendered in a real browser, and the build
// still recorded "The preview rendered, but no revival recipe could be stored" with `gaps=no-command,no-port`,
// and told the user "⚠️ Preview is running, but the start command could not be recorded". Nothing was wrong
// with the app or the store. The route read ONE source, the in-process launch log
// (`lastDevServerLaunch`), which only knows a launch THIS process observed in the last hour. On a follow-up
// turn the dev server is usually still up from an earlier turn (it hot-reloads the edit), or was started by
// another instance, so the log is empty and the recipe got neither a command nor a port, although the port
// that just rendered was known and a recipe proven on that same port was already stored.
//
// THE RULE, in order. Every input is evidence; none is a guess:
//   1. A launch observed in this process (not a Python backend) is the recipe, as before.
//   2. A Python backend launch: the front end's own dev command, on the port that rendered (Q-284).
//   3. No launch observed: a STORED recipe already proven on the port that just rendered is still true, so
//      it is kept, not reported as missing.
//   4. No launch and no matching stored recipe: the same command the platform's own preview starter uses
//      (`previewUrl` path in routes/agentv3.ts): the stored non-Python command, else package.json's
//      run script, on the port that just rendered.
//   With no rendered port, nothing is derived: the port is the one fact a recipe cannot be built without.
//
// PURE — the caller reads the launch log, the store and package.json, and passes the facts in.

import { isPythonServerCommand } from '../pythonBackendBoot';
import { resolveDevRunCommand } from '../sandbox/EngineerAI/actuators/DevServerRecovery';
import type { PreviewRecipe } from '../previewRevival';

export interface RevivalLaunchInput {
  /** The launch the actuator observed in this process, or null. */
  lastLaunch: { command: string; port: number } | null;
  /** The port of the preview URL that just rendered in a real browser, or null. */
  renderedPort: number | null;
  /** The recipe already stored for this workspace (read back), or null. */
  stored: PreviewRecipe | null;
  /** The workspace's package.json text, or null. */
  packageJson: string | null;
}

export type RevivalLaunchSource = 'observed' | 'python-frontend' | 'stored' | 'derived' | 'none';

export interface RevivalLaunch {
  command?: string;
  port?: number;
  /** Where the pair came from — written into the admin report so a wrong recipe can be traced. */
  source: RevivalLaunchSource;
  /** True when the stored recipe already says exactly this, so no write is needed. */
  alreadyStored: boolean;
}

export function revivalLaunchFor(input: RevivalLaunchInput): RevivalLaunch {
  const port = Number.isInteger(input.renderedPort) && (input.renderedPort as number) > 0 ? (input.renderedPort as number) : undefined;
  const { lastLaunch, stored } = input;
  if (lastLaunch && !isPythonServerCommand(lastLaunch.command)) {
    return { command: lastLaunch.command, port: lastLaunch.port, source: 'observed', alreadyStored: false };
  }
  if (lastLaunch) {
    return { command: resolveDevRunCommand(input.packageJson), port, source: 'python-frontend', alreadyStored: false };
  }
  if (port === undefined) return { source: 'none', alreadyStored: false };
  if (stored && stored.port === port && !isPythonServerCommand(stored.devCommand)) {
    return { command: stored.devCommand, port, source: 'stored', alreadyStored: true };
  }
  const storedCommand = stored?.devCommand && !isPythonServerCommand(stored.devCommand) ? stored.devCommand : '';
  return { command: storedCommand || resolveDevRunCommand(input.packageJson), port, source: 'derived', alreadyStored: false };
}
