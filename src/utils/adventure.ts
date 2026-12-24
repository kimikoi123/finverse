import type { Companion, CosmeticSlot, Outfit, QuestProgress } from '../types';
import { levelSize, totalXP } from './quests';

export const outfits = [
  { id: 'classic', name: 'Original', level: 1 },
  { id: 'frost', name: 'Winter walk', level: 2 },
  { id: 'solar', name: 'Summer festival', level: 5 },
] as const satisfies readonly { id: Outfit; name: string; level: number }[];

export function portraitPath(companion: Companion, outfit: Outfit) {
  return '/art/' + companion + (outfit === 'classic' ? '' : '-' + outfit) + '.webp';
}

export function outfitFor(state: QuestProgress, level: number, companion: Companion) {
  const selected = state.outfits?.[companion];
  const unlocked = outfits.filter((o) => level >= o.level);
  return unlocked.find((o) => o.id === selected) ?? unlocked[unlocked.length - 1] ?? outfits[0];
}

export const shop = [
  { id: 'night', slot: 'scene', name: 'Sunset coast', price: 0 },
  { id: 'summit', slot: 'scene', name: 'Sakura dawn', price: 15 },
  { id: 'aurora', slot: 'scene', name: 'Northern lights', price: 60 },
  { id: 'lanterns', slot: 'scene', name: 'Lantern festival', price: 90 },
  { id: 'clear', slot: 'aura', name: 'No aura', price: 0 },
  { id: 'fireflies', slot: 'aura', name: 'Fireflies', price: 10 },
  { id: 'snow', slot: 'aura', name: 'First snow', price: 30 },
  { id: 'stardust', slot: 'aura', name: 'Stardust', price: 45 },
] as const satisfies readonly { id: string; slot: CosmeticSlot; name: string; price: number }[];

export type ShopItem = (typeof shop)[number];
export const xpPerCoin = 5;
export const coinsFor = (xp: number) => Math.floor(xp / xpPerCoin);

export function owns(state: QuestProgress, item: ShopItem) {
  return !item.price || state.purchases?.[item.id] !== undefined;
}

function spent(state: QuestProgress) {
  return Object.values(state.purchases ?? {}).reduce((sum, paid) => sum + paid, 0);
}

function equipped(state: QuestProgress, slot: CosmeticSlot) {
  return (
    shop.find((item) => item.slot === slot && item.id === state.equipped?.[slot] && owns(state, item)) ??
    shop.find((item) => item.slot === slot && item.price === 0)!
  );
}

// Purchases have no corresponding financial transaction. Deriving the balance
// from immutable claims and prices paid also credits players from earlier versions.
export function equipCosmetic(state: QuestProgress, id: string, confirmPurchase = false): QuestProgress {
  const item = shop.find((candidate) => candidate.id === id);
  if (!item) return state;
  const worn = { ...state.equipped, [item.slot]: id };
  if (owns(state, item)) return { ...state, equipped: worn };
  if (!confirmPurchase) return state;
  const xp = totalXP(state.claims);
  if (coinsFor(xp) - spent(state) < item.price) return state;
  return { ...state, equipped: worn, purchases: { ...state.purchases, [id]: item.price } };
}

export function chooseOutfit(state: QuestProgress, companion: Companion, id: Outfit | undefined): QuestProgress {
  const xp = totalXP(state.claims);
  if (id && !outfits.some((o) => o.id === id && xp >= (o.level - 1) * levelSize)) return state;
  return { ...state, outfits: { ...state.outfits, [companion]: id } };
}

export function getBadges(state: QuestProgress, level: number) {
  const ids = Object.keys(state.claims);
  const times = (prefix: string) => ids.filter((id) => id.startsWith(prefix)).length;
  const at = (pct: number) => ids.filter((id) => id.startsWith('goal/') && id.endsWith('/' + pct)).length;
  const badges = [
    { id: 'start', title: 'First spark', hint: 'Claim your first quest.', value: ids.length, target: 1 },
    { id: 'check', title: 'In rhythm', hint: 'Claim 7 daily money check-ins.', value: times('review/'), target: 7 },
    { id: 'audit', title: 'Sharp eye', hint: 'Claim 3 subscription audits.', value: times('audit/'), target: 3 },
    {
      id: 'saver',
      title: 'Seed of savings',
      hint: 'Claim the first savings goal quest.',
      value: times('first-goal'),
      target: 1,
    },
    { id: 'half', title: 'Halfway hero', hint: 'Claim a 50% savings milestone.', value: at(50), target: 1 },
    { id: 'peak', title: 'Summit keeper', hint: 'Claim a 100% savings milestone.', value: at(100), target: 1 },
    {
      id: 'month',
      title: 'Moon watcher',
      hint: 'Claim 3 monthly challenges.',
      value: times('monthly/'),
      target: 3,
    },
    { id: 'custom', title: 'Trailblazer', hint: 'Claim 5 personal quests.', value: times('task/'), target: 5 },
    {
      id: 'shop',
      title: 'Curator',
      hint: 'Collect 2 items from the shop.',
      value: Object.keys(state.purchases ?? {}).length,
      target: 2,
    },
    { id: 'plan', title: 'Star planner', hint: 'Claim 15 days of planning.', value: times('plan/'), target: 15 },
    { id: 'sun', title: 'Sun chaser', hint: 'Reach level 5.', value: level, target: 5 },
    { id: 'legend', title: 'Legend', hint: 'Reach level 10.', value: level, target: 10 },
  ] as const;
  return badges.map((b) => ({ ...b, earned: b.value >= b.target }));
}
export type Badge = ReturnType<typeof getBadges>[number];

export function pinBadge(state: QuestProgress, id: Badge['id']): QuestProgress {
  const level = Math.floor(totalXP(state.claims) / levelSize) + 1;
  if (!getBadges(state, level).some((b) => b.id === id && b.earned)) return state;
  return { ...state, pinnedBadge: state.pinnedBadge === id ? undefined : id };
}

export function adventureFor(state: QuestProgress, xp: number, level: number, companion: Companion) {
  const badges = getBadges(state, level);
  const earned = badges.filter((b) => b.earned);
  const pinned = earned.find((b) => b.id === state.pinnedBadge);
  const outfit = outfitFor(state, level, companion);
  return {
    coins: coinsFor(xp) - spent(state),
    badges,
    earned,
    pinned,
    outfit,
    companion,
    portrait: portraitPath(companion, outfit.id),
    scene: equipped(state, 'scene'),
    aura: equipped(state, 'aura'),
  };
}
