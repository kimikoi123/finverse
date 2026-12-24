import type { Account, Goal, QuestProgress, QuestReward } from '../types';
import { parseISODateLocal, toISO } from './dates';

export const emptyProgress: QuestProgress = { checked: {}, claims: {}, custom: [] };
export const levelSize = 250;

export interface Quest {
  id: string;
  title: string;
  hint: string;
  kind: 'Daily' | 'Weekly' | 'Milestone';
  icon: 'review' | 'plan' | 'audit' | 'calendar' | 'goal' | 'custom';
  xp: number;
  done: boolean;
  manual?: boolean;
  customId?: string;
  goalId?: string;
}

export function goalProgress(goal: Goal, accounts: Account[]) {
  const linked = accounts.find((a) => a.id === goal.linkedAccountId);
  const saved = linked?.balance ?? goal.savedAmount;
  const valid = goal.targetAmount > 0 && (!goal.linkedAccountId || linked?.currency === goal.currency);
  const percent = valid ? Math.min(100, Math.max(0, Math.floor((saved / goal.targetAmount) * 100 + 1e-9))) : 0;
  return { saved, valid, percent, linked };
}

function startOfWeek(date: string) {
  const monday = parseISODateLocal(date);
  monday.setDate(monday.getDate() - ((monday.getDay() + 6) % 7));
  return toISO(monday);
}

export function getQuestBoard(progress: QuestProgress, today: string, goals: Goal[], accounts: Account[]) {
  const { checked, claims, custom } = progress;
  const week = startOfWeek(today);
  const checks = { ...checked, ...claims };
  const checkIns = Object.keys(checks).filter((key) => key.startsWith('review/'));
  const checkInsByWeek = new Map<string, number>();
  for (const id of checkIns) {
    const start = startOfWeek(id.slice('review/'.length));
    checkInsByWeek.set(start, (checkInsByWeek.get(start) ?? 0) + 1);
  }
  const thisWeek = checkInsByWeek.get(week) ?? 0;

  const quests: Quest[] = [
    {
      id: 'review/' + today,
      kind: 'Daily',
      icon: 'review',
      manual: true,
      title: 'Daily money check-in',
      hint: 'Review today’s transactions, even on a no-spend day.',
      xp: 20,
      done: false,
    },
    {
      id: 'plan/' + today,
      kind: 'Daily',
      icon: 'plan',
      manual: true,
      title: 'Plan tomorrow',
      hint: 'Decide what you want to spend tomorrow.',
      xp: 15,
      done: false,
    },
    {
      id: 'audit/' + week,
      kind: 'Weekly',
      icon: 'audit',
      manual: true,
      title: 'Subscription audit',
      hint: 'Check recurring charges for anything you no longer use.',
      xp: 50,
      done: false,
    },
    {
      id: 'regular/' + week,
      kind: 'Weekly',
      icon: 'calendar',
      title: 'Steady progress',
      hint: thisWeek + ' of 3 money check-ins since Monday',
      xp: 60,
      done: thisWeek >= 3,
    },
    {
      id: 'first-goal',
      kind: 'Milestone',
      icon: 'goal',
      title: 'Set a savings goal',
      hint: 'Choose a name and a target amount.',
      xp: 50,
      done: goals.length > 0,
    },
  ];

  for (const task of custom) {
    const { id, title, frequency } = task;
    const daily = frequency === 'daily';
    const once = frequency === 'once';
    quests.push({
      id: 'task/' + id + (once ? '' : '/' + (daily ? today : week)),
      title,
      customId: id,
      kind: once ? 'Milestone' : daily ? 'Daily' : 'Weekly',
      icon: 'custom',
      manual: true,
      hint: once ? 'Personal milestone' : daily ? 'Resets daily' : 'Resets on Monday',
      xp: daily ? 20 : 50,
      done: false,
    });
  }

  for (const goal of goals) {
    const { valid, percent } = goalProgress(goal, accounts);
    for (const [index, threshold] of [25, 50, 75, 100].entries()) {
      quests.push({
        id: 'goal/' + goal.id + '/' + threshold,
        goalId: goal.id,
        icon: 'goal',
        kind: 'Milestone',
        title: goal.name + ' · ' + threshold + '%',
        hint: valid ? 'Reach ' + threshold + '% of your savings target.' : 'Check the linked account and currency.',
        xp: [50, 100, 150, 200][index]!,
        done: valid && percent >= threshold,
      });
    }
  }

  // Keep unclaimed checklists available even after midnight. Automatic rewards
  // follow live financial records until claimed. No amount or balance is copied.
  const ready: Record<string, QuestReward> = { ...checked };
  for (const quest of quests) {
    if (checks[quest.id]) quest.done = true;
    if (quest.done && !claims[quest.id] && !ready[quest.id]) {
      ready[quest.id] = { title: quest.title, xp: quest.xp, date: today };
    }
  }

  // A weekly check-in reward can still be collected on a later visit.
  for (const [start, count] of checkInsByWeek) {
    const id = 'regular/' + start;
    if (count >= 3 && !claims[id] && !ready[id]) {
      ready[id] = { title: 'Steady progress', xp: 60, date: start };
    }
  }

  const sum = (items: Record<string, QuestReward>) => Object.values(items).reduce((n, reward) => n + reward.xp, 0);
  const xp = sum(claims);
  const level = Math.floor(xp / levelSize) + 1;
  return {
    quests,
    ready,
    xp,
    level,
    available: sum(ready),
    checkIns: checkIns.length,
    rank: level >= 10 ? 'Legend' : level >= 5 ? 'Pathfinder' : level >= 2 ? 'Explorer' : 'Rookie',
    featured: goals.find((g) => g.id === progress.featuredGoalId) ?? goals[0],
  };
}

export function toggleQuest(state: QuestProgress, quest: Quest, today: string): QuestProgress {
  if (!quest.manual || state.claims[quest.id]) return state;
  const checked = { ...state.checked };
  if (checked[quest.id]) delete checked[quest.id];
  else checked[quest.id] = { title: quest.title, xp: quest.xp, date: today };
  return { ...state, checked };
}

export function claimQuests(state: QuestProgress, ready: Record<string, QuestReward>): QuestProgress {
  return { ...state, checked: {}, claims: { ...ready, ...state.claims } };
}
