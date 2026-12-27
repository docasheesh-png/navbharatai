import { describe, expect, it } from 'vitest';
import { unrelatedToExistingApp } from '../src/server/AgentV3/unrelatedRequest';

describe('usme points at the app that is here', () => {
  it('does not ask "new app or this app?" when the user said usme', () => {
    const v = unrelatedToExistingApp({
      prompt: 'usme ek naya chess game banao',
      paths: ['src/App.tsx', 'src/components/Calculator.tsx'],
      earlierBuildRequests: ['make a calculator'],
    });
    expect(v.ask).toBe(false);
    expect(v.reason).toMatch(/points at the app/);
  });

  it('a relative "usmein" inside a new-game request is not treated as a pointer', () => {
    const v = unrelatedToExistingApp({
      prompt: 'Bhai mujhe ek Aisa game Banakar do jismein 3D ho aur usmein ham kar chala sake bus',
      paths: ['src/App.tsx', 'src/components/Calculator.tsx'],
      earlierBuildRequests: ['make a calculator'],
    });
    expect(v.ask).toBe(true);
  });

  it('still asks when a whole unrelated thing is named with no pointer', () => {
    const v = unrelatedToExistingApp({
      prompt: 'Generate a pdf on genesis 4 with added images',
      paths: ['src/App.tsx', 'src/components/Calculator.tsx'],
      earlierBuildRequests: ['make a calculator'],
    });
    expect(v.ask).toBe(true);
  });
});
