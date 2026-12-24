import { describe, expect, it } from 'vitest';
import type { Companion, QuestProgress } from '../types';
import { adventureFor, chooseOutfit, equipCosmetic, pinBadge } from './adventure';
import { formatSavingsGap } from './currencies';
import { claimQuests, emptyProgress, getQuestBoard } from './quests';

const date = '2026-12-01';
const reward = (xp: number) => ({ date, title: 'Quest', xp });
const withXP = (xp: number): QuestProgress => ({ ...emptyProgress, claims: { existing: reward(xp) } });

function adventure(state: QuestProgress, companion: Companion = 'ren') {
  const { xp, level } = getQuestBoard(state, date, [], []);
  return adventureFor(state, xp, level, companion);
}

describe('map shortfalls', () => {
  it('shows the smallest amount that will actually reach the milestone', () => {
    expect(formatSavingsGap(0.0025, 'USD')).toBe('$0.01');
    expect(formatSavingsGap(1.25, 'JPY')).toBe('¥2');
    expect(formatSavingsGap(0.1 + 0.2, 'USD')).toBe('$0.30');
    expect(formatSavingsGap(100.01 - 100, 'USD')).toBe('$0.01');
  });
});

describe('companion evolution', () => {
  it('unlocks both outfits exactly at the level thresholds and applies earlier XP', () => {
    expect(adventure(emptyProgress).portrait).toBe('/art/ren.webp');
    expect(adventure(withXP(249)).outfit.id).toBe('classic');
    expect(adventure(withXP(250), 'mei').portrait).toBe('/art/mei-frost.webp');
    expect(adventure(withXP(999), 'sora').outfit.id).toBe('frost');
    expect(adventure(withXP(1000), 'yuki').portrait).toBe('/art/yuki-solar.webp');
  });

  it('rejects locked outfits and remembers manual choices per companion until auto-evolve resumes', () => {
    const state = withXP(250);
    expect(chooseOutfit(state, 'ren', 'solar')).toBe(state);
    const chosen = chooseOutfit(state, 'ren', 'classic');
    const leveled = claimQuests(chosen, { extra: reward(750) });
    expect(adventure(leveled).outfit.id).toBe('classic');
    expect(adventure(leveled, 'mei').outfit.id).toBe('solar');
    expect(adventure(chooseOutfit(leveled, 'ren', undefined)).outfit.id).toBe('solar');
  });
});

describe('cosmetic purchases', () => {
  it('requires confirmed purchases with enough claimed XP and ignores unknown items', () => {
    const state = { ...withXP(45), checked: { pending: reward(5) } };
    expect(adventure(state).coins).toBe(9);
    expect(equipCosmetic(state, 'fireflies', true)).toBe(state);
    const claimed = claimQuests(state, state.checked);
    expect(adventure(claimed).coins).toBe(10);
    expect(equipCosmetic(claimed, 'unknown', true)).toBe(claimed);
    expect(equipCosmetic(claimed, 'fireflies')).toBe(claimed);
    const paid = equipCosmetic(claimed, 'fireflies', true);
    expect(adventure(paid)).toMatchObject({ coins: 0, aura: { id: 'fireflies' } });
    expect(equipCosmetic(paid, 'summit', true)).toBe(paid);
  });

  it('charges once, keeps independent slots and preserves claims, level and balances through re-equipping', () => {
    const state = withXP(350);
    const scene = equipCosmetic(state, 'aurora', true);
    const both = equipCosmetic(scene, 'fireflies', true);
    expect(equipCosmetic(both, 'aurora', true)).toEqual(both);
    const clear = equipCosmetic(both, 'clear');
    expect(adventure(clear).aura.id).toBe('clear');
    const reverted = equipCosmetic(clear, 'fireflies');
    expect(reverted).toEqual(both);
    expect(reverted.claims).toBe(state.claims);
    expect(adventure(reverted)).toMatchObject({
      coins: 0,
      scene: { id: 'aurora' },
      aura: { id: 'fireflies' },
      outfit: { id: 'frost' },
    });
    expect(adventure(reverted).earned.map((b) => b.id)).toContain('shop');
  });

  it('uses the original price paid and falls back from an unowned selection', () => {
    const state = { ...withXP(350), purchases: { aurora: 55 }, equipped: { scene: 'lanterns' } };
    expect(adventure(state)).toMatchObject({ coins: 15, scene: { id: 'night' } });
    expect(adventure(equipCosmetic(state, 'aurora')).coins).toBe(15);
  });
});

describe('achievement collection', () => {
  it('only unlocks badges for claimed milestones and pins one earned badge at a time', () => {
    expect(pinBadge(emptyProgress, 'peak')).toBe(emptyProgress);
    const state = claimQuests(emptyProgress, { 'goal/travel/50': reward(100), 'goal/travel/100': reward(200) });
    expect(adventure(state).earned.map((b) => b.id)).toEqual(['start', 'half', 'peak']);
    const pinned = pinBadge(state, 'peak');
    expect(adventure(pinned).pinned?.id).toBe('peak');
    const changed = pinBadge(pinned, 'half');
    expect(adventure(changed).pinned?.id).toBe('half');
    expect(adventure(pinBadge(changed, 'half')).pinned).toBeUndefined();
  });

  it('keeps custom and monthly achievements distinct', () => {
    const state = claimQuests(emptyProgress, {
      'monthly/budget/2026-12': reward(50),
      'monthly/plan/2026-12': reward(80),
      'task/personal/2026-12': reward(50),
    });
    expect(adventure(state).earned.map((b) => b.id)).toEqual(['start']);
    const next = claimQuests(state, { 'monthly/review/2026-12': reward(120) });
    expect(adventure(next).earned.map((b) => b.id)).toContain('month');
    expect(adventure(next).badges.find((b) => b.id === 'custom')?.value).toBe(1);
  });
});
