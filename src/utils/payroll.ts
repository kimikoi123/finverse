import type { Advance } from '../types';
import { parseISODateLocal } from './dates';

// Reducing an advance (a gift, a bonus, cash handed back) is stored as an
// advance with a negative amount. Every total then works without a new kind of
// record, also on a synced device that still runs an older version.

export interface AdvanceReduction {
  date: string; // decides which month's pay it counts in
  amount: number;
  before: number; // advances pending in that month
  after: number;
}

const roundCents = (n: number) => Math.round(n * 100) / 100;

function monthOf(iso: string): number {
  const d = parseISODateLocal(iso);
  return d.getFullYear() * 12 + d.getMonth();
}

export function totalAdvances(advances: Advance[]): number {
  return Math.max(0, roundCents(advances.reduce((sum, a) => sum + a.amount, 0)));
}

// Takes `amount` off the pending advances: this month's first, so the next pay
// goes up, then the coming months, then older months that were never settled.
export function splitReduction(pending: Advance[], amount: number, today: string): AdvanceReduction[] {
  const current = monthOf(today);
  const months = new Map<number, Advance[]>();
  for (const a of pending) {
    const month = monthOf(a.date);
    months.set(month, [...(months.get(month) ?? []), a]);
  }
  const rank = (month: number) => (month >= current ? month - current : 1e6 + current - month);

  const parts: AdvanceReduction[] = [];
  let left = roundCents(amount);
  for (const [month, list] of [...months].sort(([a], [b]) => rank(a) - rank(b))) {
    const before = totalAdvances(list);
    const part = Math.min(left, before);
    if (part <= 0) continue;
    const lastDate = list.map((a) => a.date).sort().pop()!;
    parts.push({
      date: month === current ? today : lastDate,
      amount: part,
      before,
      after: roundCents(before - part),
    });
    left = roundCents(left - part);
  }
  return parts;
}

// The most that can be taken off.
export function reducibleAdvances(pending: Advance[], today: string): number {
  return roundCents(splitReduction(pending, Infinity, today).reduce((sum, p) => sum + p.amount, 0));
}

// Removing an advance that was already reduced would leave a reduction with
// nothing under it, which would quietly eat into the next advance.
export function isAdvanceReduced(advances: Advance[], advance: Advance): boolean {
  if (advance.amount < 0) return false;
  const month = monthOf(advance.date);
  const others = advances.filter(
    (a) => a.id !== advance.id && a.employeeId === advance.employeeId && !a.settled && monthOf(a.date) === month,
  );
  return roundCents(others.reduce((sum, a) => sum + a.amount, 0)) < 0;
}
