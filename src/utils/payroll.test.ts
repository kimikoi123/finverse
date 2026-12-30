import { describe, it, expect } from 'vitest';
import type { Advance } from '../types';
import { isAdvanceReduced, reducibleAdvances, splitReduction, totalAdvances } from './payroll';

const TODAY = '2026-12-30';

const advance = (amount: number, date: string, extra: Partial<Advance> = {}): Advance => ({
  id: `${date}/${amount}`,
  employeeId: 'e1',
  amount,
  date,
  settled: false,
  createdAt: `${date}T00:00:00.000Z`,
  ...extra,
});

describe('splitReduction', () => {
  it('takes a gift off this month, dated today', () => {
    expect(splitReduction([advance(3000, '2026-12-10')], 800, TODAY)).toEqual([
      { date: TODAY, amount: 800, before: 3000, after: 2200 },
    ]);
  });

  it('carries the rest to the coming months, nearest first', () => {
    const pending = [advance(1000, '2027-02-15'), advance(500, '2027-01-15'), advance(300, '2026-12-10')];
    expect(splitReduction(pending, 1000, TODAY).map((p) => [p.date, p.amount])).toEqual([
      [TODAY, 300],
      ['2027-01-15', 500],
      ['2027-02-15', 200],
    ]);
  });

  it('reaches older unsettled months last, newest first', () => {
    const pending = [advance(400, '2026-10-05'), advance(400, '2026-11-05'), advance(400, '2027-01-15')];
    expect(splitReduction(pending, 1000, TODAY).map((p) => [p.date, p.amount])).toEqual([
      ['2027-01-15', 400],
      ['2026-11-05', 400],
      ['2026-10-05', 200],
    ]);
  });

  it('counts an earlier reduction', () => {
    const pending = [advance(1000, '2026-12-10'), advance(-800, '2026-12-20')];
    expect(splitReduction(pending, 500, TODAY)).toEqual([{ date: TODAY, amount: 200, before: 200, after: 0 }]);
  });

  it('never takes off more than is pending', () => {
    expect(splitReduction([advance(500, '2026-12-10')], 800, TODAY).map((p) => p.amount)).toEqual([500]);
    expect(splitReduction([], 800, TODAY)).toEqual([]);
  });

  it('keeps centavos exact', () => {
    const pending = [advance(0.1, '2026-12-10'), advance(0.2, '2026-12-11')];
    expect(splitReduction(pending, 0.3, TODAY)).toEqual([{ date: TODAY, amount: 0.3, before: 0.3, after: 0 }]);
  });
});

describe('totals', () => {
  it('nets reductions and never goes below zero', () => {
    expect(totalAdvances([advance(2000, '2026-12-10'), advance(-800, TODAY)])).toBe(1200);
    expect(totalAdvances([advance(-800, TODAY)])).toBe(0);
  });

  it('adds up what can still be taken off, over all months', () => {
    expect(reducibleAdvances([advance(300, '2026-12-10'), advance(500, '2027-01-15')], TODAY)).toBe(800);
    expect(reducibleAdvances([advance(300, '2026-12-10'), advance(-300, TODAY)], TODAY)).toBe(0);
  });
});

describe('isAdvanceReduced', () => {
  const taken = advance(1000, '2026-12-10');
  const gift = advance(-800, TODAY);

  it('protects an advance that a reduction rests on', () => {
    expect(isAdvanceReduced([taken, gift], taken)).toBe(true);
  });

  it('allows it when other advances cover the reduction, or for the reduction itself', () => {
    expect(isAdvanceReduced([taken, gift, advance(900, '2026-12-12')], taken)).toBe(false);
    expect(isAdvanceReduced([taken, gift], gift)).toBe(false);
    expect(isAdvanceReduced([taken], taken)).toBe(false);
  });

  it('ignores other employees, other months and settled records', () => {
    const elsewhere = [
      { ...gift, employeeId: 'e2' },
      { ...gift, date: '2027-01-15' },
      { ...gift, settled: true },
    ];
    for (const other of elsewhere) expect(isAdvanceReduced([taken, other], taken)).toBe(false);
  });
});
