/**
 * 🧬 Game-maker plan P6 (E7, step 3): the kit version stamp src/game/nb-kit-version.json is the platform's bookkeeping, so it
 * never makes an untouched project look like the user's app, and never counts as a file the user wrote.
 */
import { describe, expect, it } from 'vitest';
import { isPlatformSeededFile, projectHasUserCode } from '../src/server/AgentV3/platformAuthored';
import { KIT_VERSION_STAMP_PATH, kitVersionReport, kitVersionStampContent } from '../src/server/lib/gameKitVersion';

const stamp = kitVersionStampContent(kitVersionReport({}));

describe('the kit version stamp is platform bookkeeping', () => {
  it('a well-formed stamp is a platform file', () => {
    expect(isPlatformSeededFile(KIT_VERSION_STAMP_PATH, stamp)).toBe(true);
  });
  it('a stamp beside only platform files does not make the project the user\'s app', () => {
    expect(projectHasUserCode({ [KIT_VERSION_STAMP_PATH]: stamp })).toBe(false);
  });
  it('some other file at that path, or broken JSON, is not claimed as ours', () => {
    expect(isPlatformSeededFile(KIT_VERSION_STAMP_PATH, 'hello')).toBe(false);
    expect(isPlatformSeededFile(KIT_VERSION_STAMP_PATH, '{"format":2}')).toBe(false);
    expect(isPlatformSeededFile('src/game/other.json', stamp)).toBe(false);
  });
});
