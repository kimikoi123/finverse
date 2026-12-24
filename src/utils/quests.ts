import type { Account, Goal, QuestProgress, QuestReward } from '../types';
import { parseISODateLocal, toISO } from './dates';

export const emptyProgress: QuestProgress = { checked: {}, claims: {}, custom: [] };
export const levelSize = 250;

export interface Quest {
  id: string;
  title: string;
  hint: string;
  kind: 'Daily' | 'Weekly' | 'Monthly' | 'Milestone';
  icon: 'review' | 'plan' | 'audit' | 'calendar' | 'goal' | 'custom' | 'budget';
  progress?: { count: number; target: number };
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

const monthlyChallenges = [
  { source: 'review', title: 'Money journal', target: 8, xp: 120, unit: 'money check-ins' },
  { source: 'plan', title: 'One step ahead', target: 5, xp: 80, unit: 'days planned' },
] as const;

export const milestones = [
  { percent: 25, xp: 50 },
  { percent: 50, xp: 100 },
  { percent: 75, xp: 150 },
  { percent: 100, xp: 200 },
];

export function totalXP(items: Record<string, QuestReward>) {
  return Object.values(items).reduce((sum, reward) => sum + reward.xp, 0);
}

export function milestoneId(goalId: string, threshold: number) {
  return 'goal/' + goalId + '/' + threshold;
}

export function getQuestBoard(progress: QuestProgress, today: string, goals: Goal[], accounts: Account[]) {
  const { checked, claims, custom } = progress;
  const week = startOfWeek(today);
  const month = today.slice(0, 7);
  const checks = { ...checked, ...claims };
  const ids = Object.keys(checks);
  const checkIns = ids.filter((key) => key.startsWith('review/'));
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
      hint: Math.min(thisWeek, 3) + ' of 3 money check-ins since Monday',
      progress: { count: thisWeek, target: 3 },
      xp: 60,
      done: thisWeek >= 3,
    },
    {
      id: 'monthly/budget/' + month,
      title: 'Monthly budget review',
      hint: 'Compare your category spending with your limits and adjust next month’s plan.',
      icon: 'budget',
      kind: 'Monthly',
      xp: 50,
      manual: true,
      done: false,
    },
  ];

  // Rebuild monthly awards from the dated checklists, including unclaimed
  // months. Clearing a check before claiming also removes its contribution.
  const ready: Record<string, QuestReward> = { ...checked };
  for (const challenge of monthlyChallenges) {
    const { source, title, target, xp, unit } = challenge;
    const daysByMonth = new Map<string, string[]>();
    for (const key of ids) {
      if (!key.startsWith(source + '/')) continue;
      const day = key.slice(source.length + 1);
      const period = day.slice(0, 7);
      const days = daysByMonth.get(period) ?? [];
      days.push(day);
      daysByMonth.set(period, days);
    }
    const prefix = 'monthly/' + source + '/';
    const count = daysByMonth.get(month)?.length ?? 0;
    quests.push({
      id: prefix + month,
      title,
      kind: 'Monthly',
      icon: 'calendar',
      xp,
      hint: Math.min(count, target) + ' of ' + target + ' ' + unit + ' this month',
      progress: { count, target },
      done: count >= target,
    });
    for (const [period, days] of daysByMonth) {
      const id = prefix + period;
      if (days.length >= target && !claims[id]) ready[id] = { title, xp, date: days.sort()[target - 1]! };
    }
  }

  quests.push({
    id: 'first-goal',
    kind: 'Milestone',
    icon: 'goal',
    title: 'Set a savings goal',
    hint: 'Choose a name and a target amount.',
    xp: 50,
    done: goals.length > 0,
  });

  for (const task of custom) {
    const { id, title, frequency } = task;
    const daily = frequency === 'daily';
    const monthly = frequency === 'monthly';
    const once = frequency === 'once';
    quests.push({
      id: 'task/' + id + (once ? '' : '/' + (daily ? today : monthly ? month : week)),
      title,
      customId: id,
      kind: once ? 'Milestone' : daily ? 'Daily' : monthly ? 'Monthly' : 'Weekly',
      icon: 'custom',
      manual: true,
      hint: once
        ? 'Personal milestone'
        : daily
          ? 'Resets daily'
          : monthly
            ? 'Resets on the first of the month'
            : 'Resets on Monday',
      xp: daily ? 20 : 50,
      done: false,
    });
  }

  for (const goal of goals) {
    const { valid, percent } = goalProgress(goal, accounts);
    for (const { percent: threshold, xp } of milestones) {
      quests.push({
        id: milestoneId(goal.id, threshold),
        goalId: goal.id,
        icon: 'goal',
        kind: 'Milestone',
        title: goal.name + ' · ' + threshold + '%',
        hint: valid ? 'Reach ' + threshold + '% of your savings target.' : 'Check the linked account and currency.',
        xp,
        done: valid && percent >= threshold,
      });
    }
  }

  // Keep unclaimed checklists available even after midnight. Automatic rewards
  // follow live financial records until claimed. No amount or balance is copied.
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

  const xp = totalXP(claims);
  const level = Math.floor(xp / levelSize) + 1;
  return {
    quests,
    ready,
    xp,
    level,
    available: totalXP(ready),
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
