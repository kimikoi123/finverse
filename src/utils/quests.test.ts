import { describe, expect, it } from 'vitest';
import type { Account, Goal, QuestProgress } from '../types';
import { claimQuests, emptyProgress, getQuestBoard, goalProgress, toggleQuest } from './quests';

const goal: Goal = {
  id: 'g1',
  name: 'Travel',
  savedAmount: 0,
  targetAmount: 100,
  currency: 'USD',
  color: '#000',
  createdAt: '',
};
const monday = '2026-12-28';
function board(state = emptyProgress, date = monday, goals: Goal[] = [], accounts: Account[] = []) {
  return getQuestBoard(state, date, goals, accounts);
}

function review(state: QuestProgress, date: string) {
  return toggleQuest(
    state,
    board(state, date).quests.find((q) => q.icon === 'review')!,
    date,
  );
}

describe('checklists', () => {
  it('can undo a check before claiming and only claim it once', () => {
    const state = review(emptyProgress, monday);
    expect(board(state).available).toBe(20);
    expect(board(review(state, monday)).available).toBe(0);
    const claimed = claimQuests(state, board(state).ready);
    expect(board(claimed)).toMatchObject({ available: 0, xp: 20, checkIns: 1 });
    expect(review(claimed, monday)).toEqual(claimed);
    expect(claimQuests(claimed, board(state).ready)).toEqual(claimed);
  });

  it('keeps past unclaimed tasks across a time and year boundary and restarts on Monday', () => {
    let state = review(emptyProgress, monday);
    for (const day of ['2027-01-01', '2027-01-03']) state = review(state, day);
    expect(board(state, '2027-01-03').available).toBe(120);
    const nextWeek = board(state, '2027-01-04');
    expect(nextWeek.available).toBe(120);
    expect(nextWeek.quests.filter((q) => q.done)).toHaveLength(0);
    const claimed = claimQuests(state, nextWeek.ready);
    expect(board(claimed, '2027-01-04')).toMatchObject({ xp: 120, checkIns: 3, available: 0 });
  });

  it('keys personal quests separately by frequency, date and ID', () => {
    let state: QuestProgress = {
      ...emptyProgress,
      custom: [
        { id: 'a', title: 'Lunch', frequency: 'daily' },
        { id: 'b', title: 'Lunch', frequency: 'weekly' },
        { id: 'c', title: 'Lunch', frequency: 'once' },
      ],
    };
    for (const q of board(state).quests.filter((q) => q.customId)) state = toggleQuest(state, q, monday);
    const done = (date: string) =>
      board(state, date)
        .quests.filter((q) => q.done)
        .map((q) => q.customId);
    expect(done(monday)).toEqual(['a', 'b', 'c']);
    expect(done('2027-01-03')).toEqual(['b', 'c']);
    expect(done('2027-01-04')).toEqual(['c']);
  });
});

describe('savings milestones', () => {
  it('requires live data for milestones and cannot be checked manually', () => {
    const current = board();
    expect(current.available).toBe(0);
    expect(
      toggleQuest(
        emptyProgress,
        current.quests.find((q) => q.icon === 'goal')!,
        monday,
      ),
    ).toEqual(emptyProgress);
    expect(board(emptyProgress, monday, [{ ...goal, savedAmount: 24.99 }]).available).toBe(50);
    expect(board(emptyProgress, monday, [{ ...goal, savedAmount: 25 }]).available).toBe(100);
  });

  it('keeps earned XP through withdrawals, deletion and recovery without duplicating rewards', () => {
    const evaluate = (savedAmount: number, state = emptyProgress) =>
      board(state, monday, [{ ...goal, savedAmount }]);
    const first = claimQuests(emptyProgress, evaluate(82).ready);
    expect(evaluate(82, first)).toMatchObject({ xp: 350, available: 0, level: 2 });
    expect(evaluate(10, first).available).toBe(0);
    expect(board(first).xp).toBe(350);
    expect(evaluate(150, first).available).toBe(200);
    const done = claimQuests(first, evaluate(100, first).ready);
    expect(evaluate(100, done)).toMatchObject({ xp: 550, available: 0, level: 3 });
    expect(evaluate(100, done).quests.filter((q) => q.goalId && q.done)).toHaveLength(4);
  });

  it('uses the linked balance only when the account and currencies match', () => {
    const linked = { ...goal, linkedAccountId: 'account', savedAmount: 100 };
    const account = { id: 'account', currency: 'USD', balance: 51 } as Account;
    expect(goalProgress(linked, [account])).toMatchObject({ percent: 51, valid: true });
    expect(goalProgress(linked, [])).toMatchObject({ percent: 0, valid: false });
    expect(goalProgress(linked, [{ ...account, currency: 'EUR' }]).valid).toBe(false);
    expect(goalProgress({ ...goal, targetAmount: 0 }, []).valid).toBe(false);
    expect(goalProgress({ ...goal, savedAmount: -40 }, []).percent).toBe(0);
    expect(goalProgress({ ...goal, targetAmount: 0.28, savedAmount: 0.21 }, []).percent).toBe(75);
  });

  it('features a selected goal and falls back when that goal is removed', () => {
    const another = { ...goal, id: 'second' };
    const state = { ...emptyProgress, featuredGoalId: another.id };
    expect(board(state, monday, [goal, another]).featured).toEqual(another);
    expect(board(state, monday, [goal]).featured).toEqual(goal);
  });
});

describe('monthly challenges', () => {
  it('combines earlier claims and pending checks, supports undo and retains unclaimed months across New Year', () => {
    let state = emptyProgress;
    for (const day of [24, 25, 26, 27, 28, 29, 30]) {
      state = review(state, '2026-12-' + day);
    }
    const month = 'monthly/review/2026-12';
    expect(board(state).ready[month]).toBeUndefined();
    state = claimQuests(state, board(state, '2026-12-30').ready);
    const last = review(state, '2026-12-31');
    expect(board(last, '2026-12-31').ready[month]).toMatchObject({ xp: 120, date: '2026-12-31' });
    expect(board(review(last, '2026-12-31')).ready[month]).toBeUndefined();
    const january = board(last, '2027-01-01');
    expect(january.ready[month]?.xp).toBe(120);
    expect(january.quests.find((q) => q.id === 'monthly/review/2027-01')).toMatchObject({
      done: false,
      progress: { count: 0, target: 8 },
    });
    const claimed = claimQuests(last, january.ready);
    expect(board(claimed, '2027-01-01').available).toBe(0);
    expect(board(claimed, '2026-12-31').ready[month]).toBeUndefined();
  });

  it('awards planning once per month and never mixes daily habit types', () => {
    let state = emptyProgress;
    for (const day of [11, 12, 13, 14, 15, 16]) {
      const date = '2026-12-' + day;
      state = toggleQuest(
        state,
        board(state, date).quests.find((q) => q.icon === 'plan')!,
        date,
      );
    }
    const current = board(state);
    expect(current.ready['monthly/plan/2026-12']).toMatchObject({ xp: 80, date: '2026-12-15' });
    expect(current.available).toBe(6 * 15 + 80);
    expect(current.checkIns).toBe(0);
    expect(board(claimQuests(state, current.ready)).available).toBe(0);
  });

  it('resets both budget reviews and monthly personal tasks on the first while preserving claims', () => {
    let state: QuestProgress = {
      ...emptyProgress,
      custom: [{ id: 'audit', frequency: 'monthly', title: 'Review bills' }],
    };
    for (const q of board(state).quests.filter((q) => q.kind === 'Monthly' && q.manual)) {
      state = toggleQuest(state, q, monday);
    }
    const end = board(state, '2026-12-31');
    expect(Object.keys(end.ready)).toEqual(['monthly/budget/2026-12', 'task/audit/2026-12']);
    const next = board(claimQuests(state, end.ready), '2027-01-01');
    expect(next.xp).toBe(100);
    expect(next.quests.filter((q) => q.done)).toHaveLength(0);
    expect(next.quests.find((q) => q.customId === 'audit')?.id).toBe('task/audit/2027-01');
  });
});
