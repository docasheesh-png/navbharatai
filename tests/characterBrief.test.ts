// PR 5 — AI CHARACTER BRIEF (NB-12):
// - Mocked AI call (zero paid calls) reads user intention in English/Hindi/Hinglish
// - Validates look fields & resolves move names/aliases against the 200+ library
// - Invalid JSON / timeout / kill switch (=off) safely leave defaults untouched
// - Never overwrites a user-edited src/game/player.ts
import { describe, it, expect } from 'vitest';
import {
  readCharacterBrief,
  parseCharacterBrief,
  characterBriefEnabled,
  applyCharacterBriefToPlayerFile,
  characterMovesFileSource,
  characterBriefHandoff,
  isUntouchedStarterPlayerFile,
} from '../src/server/AgentV3/characterBrief';
import { GAME_PLAYER_FILE } from '../src/server/lib/GamePlayerBodyGenerator';

describe('NB-12 PR 5 — AI character brief reader', () => {
  it('reads GTA-style Hindi/Hinglish intention, validates look & resolves move aliases', async () => {
    const mockAi = async () => JSON.stringify({
      style: 'realistic',
      look: {
        gender: 'male',
        age: 'adult',
        build: 'medium',
        height: 1.82,
        skin: '#c68642',
        hair: '#1b1410',
        hairStyle: 'short',
        facialHair: 'stubble',
        outfit: 'jacket',
        shirt: '#1e293b',
        trousers: '#1f2937',
        shoes: '#f8fafc',
        headwear: 'none',
      },
      moves: ['walk', 'daudna', 'koodna', 'mantle', 'lean-cover', 'darwaza todna', 'phone baat', 'get-in-car', 'backflip-off-roof'],
      npcs: { crowdStyle: 'busy Indian city street', roles: ['police', 'pedestrian', 'shopkeeper'] },
    });

    const res = await readCharacterBrief('GTA jaisa open world game banao Mumbai street me', mockAi);
    expect(res.outcome).toBe('answered');
    expect(res.brief).not.toBeNull();
    expect(res.brief!.style).toBe('realistic');
    expect(res.brief!.look.outfit).toBe('jacket');
    expect(res.brief!.look.skin).toBe(0xc68642);
    expect(res.brief!.look.height).toBe(1.82);
    // Hindi/Hinglish aliases resolved to canonical library move names
    expect(res.brief!.moves).toEqual(expect.arrayContaining(['walk', 'run', 'jump', 'mantle', 'lean-cover', 'kick-door', 'phone-call', 'get-in-car']));
    // Unknown move routed to customMoves for compose_action
    expect(res.brief!.customMoves).toEqual(['backflip-off-roof']);

    const movesTs = characterMovesFileSource(res.brief!);
    expect(movesTs).toContain('ENABLED_MOVES');
    expect(movesTs).toContain('kick-door');
    expect(characterBriefHandoff(res.brief!)).toContain('jacket');
  });

  it('ignores invalid JSON, handles failure/timeout, and honours AGENTV3_CHARACTER_BRIEF=off kill switch', async () => {
    expect(characterBriefEnabled({})).toBe(true);
    expect(characterBriefEnabled({ AGENTV3_CHARACTER_BRIEF: 'off' })).toBe(false);
    expect(parseCharacterBrief('not json at all')).toBeNull();
    expect(parseCharacterBrief('{}')).toBeNull();

    const off = await readCharacterBrief('GTA game', async () => { throw new Error('should not be called'); }, { env: { AGENTV3_CHARACTER_BRIEF: 'off' } });
    expect(off).toEqual({ brief: null, outcome: 'off' });

    const inv = await readCharacterBrief('GTA game', async () => 'sorry I cannot');
    expect(inv).toEqual({ brief: null, outcome: 'invalid' });

    const fail = await readCharacterBrief('GTA game', async () => { throw new Error('network'); });
    expect(fail).toEqual({ brief: null, outcome: 'failed' });
  });

  it('applies look to untouched starter player.ts and NEVER overwrites a user-edited player.ts', () => {
    const brief = parseCharacterBrief(JSON.stringify({
      style: 'realistic',
      look: { gender: 'female', outfit: 'kurta', hairStyle: 'long', shirt: '#be185d' },
      moves: ['walk', 'namaste', 'dance-bhangra'],
    }))!;

    expect(isUntouchedStarterPlayerFile(GAME_PLAYER_FILE)).toBe(true);
    const applied = applyCharacterBriefToPlayerFile(GAME_PLAYER_FILE, brief);
    expect(applied.updated).toBe(true);
    expect(applied.source).toContain('"kurta"');
    expect(applied.source).toContain('"female"');

    const userEdited = "// my custom hero\nexport const PLAYER = { look: { shirt: 0x123456 }, model: 'my-hero.glb' };";
    expect(isUntouchedStarterPlayerFile(userEdited)).toBe(false);
    const untouched = applyCharacterBriefToPlayerFile(userEdited, brief);
    expect(untouched.updated).toBe(false);
    expect(untouched.source).toBe(userEdited);
  });
});
