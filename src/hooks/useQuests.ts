import { useEffect, useMemo, useState } from 'react';
import type { Account, Companion, Goal, Outfit, QuestProgress, UserPreferences } from '../types';
import {
  adventureFor,
  chooseOutfit,
  coinsFor,
  equipCosmetic,
  outfits,
  pinBadge,
  shop,
  type Badge,
} from '../utils/adventure';
import { todayISO } from '../utils/dates';
import { claimQuests, emptyProgress, getQuestBoard, levelSize, toggleQuest, type Quest } from '../utils/quests';

export function useQuests(
  preferences: UserPreferences,
  updatePreferences: (prefs: Partial<UserPreferences>) => Promise<UserPreferences>,
  goals: Goal[],
  accounts: Account[],
  notify: (message: string) => void,
) {
  const [today, setToday] = useState(todayISO);
  useEffect(() => {
    const refresh = () => setToday(todayISO());
    const timer = window.setInterval(refresh, 30000);
    document.addEventListener('visibilitychange', refresh);
    return () => {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', refresh);
    };
  }, []);

  const state = preferences.quests ?? emptyProgress;
  const board = useMemo(() => getQuestBoard(state, today, goals, accounts), [state, today, goals, accounts]);

  const companion = preferences.companion ?? 'ren';
  const adventure = useMemo(
    () => adventureFor(state, board.xp, board.level, companion),
    [state, board.xp, board.level, companion],
  );
  const rewardCoins = coinsFor(board.xp + board.available) - coinsFor(board.xp);
  const save = (next: QuestProgress) => updatePreferences({ quests: next });
  const claim = async () => {
    if (!board.available) return;
    const claimed = claimQuests(state, board.ready);
    await save(claimed);
    const xp = board.xp + board.available;
    const level = Math.floor(xp / levelSize) + 1;
    const unlock = outfits.filter((o) => o.level > board.level && o.level <= level).pop();
    const badge = adventureFor(claimed, xp, level, companion).earned.find(
      (b) => !adventure.earned.some((earned) => earned.id === b.id),
    );
    const messages = ['+' + board.available + ' XP', '+' + rewardCoins + ' coins'];
    if (level > board.level) messages.push('Level up! Lv. ' + level);
    if (unlock) messages.push(unlock.name + ' unlocked');
    else if (badge) messages.push(badge.title + ' badge earned');
    notify(messages.join(' · '));
  };
  return {
    ...board,
    state,
    today,
    preferences,
    goals,
    accounts,
    claim,
    adventure,
    rewardCoins,
    selectCompanion: (companion: Companion) => updatePreferences({ companion }),
    wear: (id?: Outfit) => save(chooseOutfit(state, companion, id)),
    pin: (id: Badge['id']) => save(pinBadge(state, id)),
    equip: async (id: string, purchase = false) => {
      const next = equipCosmetic(state, id, purchase);
      if (next === state) return;
      await save(next);
      const item = shop.find((item) => item.id === id);
      if (item)
        notify(
          item.name + ' equipped' + (next.purchases !== state.purchases ? ' · ' + item.price + ' coins spent' : ''),
        );
    },
    toggle: (quest: Quest) => save(toggleQuest(state, quest, today)),
    feature: (featuredGoalId: string) => save({ ...state, featuredGoalId }),
    add: (title: string, frequency: QuestProgress['custom'][number]['frequency']) =>
      save({ ...state, custom: [...state.custom, { id: crypto.randomUUID(), title, frequency }] }),
    remove: (id: string) =>
      save({
        ...state,
        custom: state.custom.filter((task) => task.id !== id),
        checked: Object.fromEntries(
          Object.entries(state.checked).filter(
            ([key]) => key !== 'task/' + id && !key.startsWith('task/' + id + '/'),
          ),
        ),
      }),
  };
}

export type QuestBoardModel = ReturnType<typeof useQuests>;
