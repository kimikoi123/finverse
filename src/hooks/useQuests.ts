import { useEffect, useMemo, useState } from 'react';
import type { Account, Goal, QuestProgress, UserPreferences } from '../types';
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

  const save = (next: QuestProgress) => updatePreferences({ quests: next });
  const claim = async () => {
    if (!board.available) return;
    await save(claimQuests(state, board.ready));
    const next = Math.floor((board.xp + board.available) / levelSize) + 1;
    notify(
      '+' +
        board.available +
        ' XP' +
        (next > board.level ? ' · Level up! You reached level ' + next : ' · Rewards claimed'),
    );
  };
  return {
    ...board,
    state,
    today,
    preferences,
    goals,
    accounts,
    claim,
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
