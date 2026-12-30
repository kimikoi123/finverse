import { useState, useEffect, useCallback } from 'react';
import type { Employee, Advance } from '../types';
import {
  loadEmployees,
  addEmployee as dbAddEmployee,
  updateEmployee as dbUpdateEmployee,
  deleteEmployee as dbDeleteEmployee,
  restoreEmployee as dbRestoreEmployee,
  loadAdvances,
  addAdvance as dbAddAdvance,
  deleteAdvance as dbDeleteAdvance,
  settleAdvances as dbSettleAdvances,
} from '../db/storage';
import { splitReduction, totalAdvances, type AdvanceReduction } from '../utils/payroll';
import { todayISO } from '../utils/dates';
import { useRefreshOnRemote } from './useRefreshOnRemote';

function isoDateFor(year: number, month: number, day: number): string {
  const normalized = new Date(year, month, 1);
  const lastDay = new Date(normalized.getFullYear(), normalized.getMonth() + 1, 0).getDate();
  const clamped = Math.min(Math.max(1, day), lastDay);
  const y = normalized.getFullYear();
  const m = String(normalized.getMonth() + 1).padStart(2, '0');
  const d = String(clamped).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function isInMonth(dateStr: string, year: number, month: number): boolean {
  const d = new Date(dateStr);
  return d.getFullYear() === year && d.getMonth() === month;
}

export function usePayroll() {
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [advances, setAdvances] = useState<Advance[]>([]);
  const [loading, setLoading] = useState(true);

  const refresh = useCallback(async () => {
    const [e, a] = await Promise.all([loadEmployees(), loadAdvances()]);
    setEmployees(e);
    setAdvances(a);
    setLoading(false);
  }, []);

  useEffect(() => { void refresh(); }, [refresh]);
  useRefreshOnRemote(refresh);

  const addEmployee = useCallback(async (data: Omit<Employee, 'id' | 'createdAt'>) => {
    const employee: Employee = { ...data, id: crypto.randomUUID(), createdAt: new Date().toISOString() };
    await dbAddEmployee(employee);
    setEmployees((prev) => [...prev, employee]);
    return employee;
  }, []);

  const editEmployee = useCallback(async (id: string, updates: Partial<Employee>) => {
    await dbUpdateEmployee(id, updates);
    setEmployees((prev) => prev.map((e) => (e.id === id ? { ...e, ...updates } : e)));
  }, []);

  const removeEmployee = useCallback(async (id: string) => {
    await dbDeleteEmployee(id);
    setEmployees((prev) => prev.filter((e) => e.id !== id));
  }, []);

  // Undo of a delete.
  const restoreEmployee = useCallback(async (id: string) => {
    await dbRestoreEmployee(id);
    await refresh();
  }, [refresh]);

  const pendingAdvancesFor = useCallback(
    (employeeId: string) => advances.filter((a) => a.employeeId === employeeId && !a.settled),
    [advances],
  );

  const totalPendingAdvances = useCallback(
    (employeeId: string) => totalAdvances(pendingAdvancesFor(employeeId)),
    [pendingAdvancesFor],
  );

  const currentMonthPendingAdvances = useCallback(
    (employeeId: string) => {
      const now = new Date();
      return totalAdvances(
        advances.filter(
          (a) =>
            a.employeeId === employeeId &&
            !a.settled &&
            isInMonth(a.date, now.getFullYear(), now.getMonth()),
        ),
      );
    },
    [advances],
  );

  const addAdvance = useCallback(
    async (employeeId: string, amount: number, notes?: string): Promise<Advance[]> => {
      const employee = employees.find((e) => e.id === employeeId);
      const now = new Date();
      const todayIso = isoDateFor(now.getFullYear(), now.getMonth(), now.getDate());

      let currentPortion = amount;
      let carryPortion = 0;
      let carryDateIso: string | null = null;

      if (employee) {
        const currentMonthRemaining = Math.max(0, employee.salary - currentMonthPendingAdvances(employeeId));
        currentPortion = Math.min(amount, currentMonthRemaining);
        carryPortion = amount - currentPortion;
        if (carryPortion > 0) {
          carryDateIso = isoDateFor(now.getFullYear(), now.getMonth() + 1, employee.payDay);
        }
      }

      const created: Advance[] = [];
      const createdAt = new Date().toISOString();
      const trimmedNotes = notes?.trim() || undefined;
      if (currentPortion > 0) {
        created.push({
          id: crypto.randomUUID(),
          employeeId,
          amount: currentPortion,
          date: todayIso,
          settled: false,
          ...(trimmedNotes ? { notes: trimmedNotes } : {}),
          createdAt,
        });
      }
      if (carryPortion > 0 && carryDateIso) {
        created.push({
          id: crypto.randomUUID(),
          employeeId,
          amount: carryPortion,
          date: carryDateIso,
          settled: false,
          ...(trimmedNotes ? { notes: trimmedNotes } : {}),
          createdAt,
        });
      }

      for (const a of created) {
        await dbAddAdvance(a);
      }
      setAdvances((prev) => [...prev, ...created]);
      return created;
    },
    [currentMonthPendingAdvances, employees],
  );

  // Takes a gift or bonus off what the employee owes, as its own record.
  const reduceAdvances = useCallback(
    async (employeeId: string, amount: number, notes?: string): Promise<AdvanceReduction[]> => {
      const parts = splitReduction(pendingAdvancesFor(employeeId), amount, todayISO());
      const createdAt = new Date().toISOString();
      const trimmedNotes = notes?.trim();
      const created: Advance[] = parts.map((part) => ({
        id: crypto.randomUUID(),
        employeeId,
        amount: -part.amount,
        date: part.date,
        settled: false,
        ...(trimmedNotes ? { notes: trimmedNotes } : {}),
        createdAt,
      }));
      for (const a of created) {
        await dbAddAdvance(a);
      }
      setAdvances((prev) => [...prev, ...created]);
      return parts;
    },
    [pendingAdvancesFor],
  );

  const removeAdvance = useCallback(async (id: string) => {
    await dbDeleteAdvance(id);
    setAdvances((prev) => prev.filter((a) => a.id !== id));
  }, []);

  // Returns how many records were settled.
  const settlePayday = useCallback(async (employeeId: string): Promise<number> => {
    const now = new Date();
    const pending = advances.filter(
      (a) =>
        a.employeeId === employeeId &&
        !a.settled &&
        isInMonth(a.date, now.getFullYear(), now.getMonth()),
    );
    const ids = pending.map((a) => a.id);
    if (ids.length === 0) return 0;
    const nowIso = now.toISOString();
    await dbSettleAdvances(ids);
    setAdvances((prev) =>
      prev.map((a) => (ids.includes(a.id) ? { ...a, settled: true, settledAt: nowIso } : a)),
    );
    return ids.length;
  }, [advances]);

  const advancesForEmployee = useCallback(
    (employeeId: string) => advances.filter((a) => a.employeeId === employeeId),
    [advances],
  );

  return {
    employees,
    advances,
    loading,
    addEmployee,
    editEmployee,
    removeEmployee,
    restoreEmployee,
    addAdvance,
    reduceAdvances,
    removeAdvance,
    settlePayday,
    pendingAdvancesFor,
    totalPendingAdvances,
    currentMonthPendingAdvances,
    advancesForEmployee,
  };
}
