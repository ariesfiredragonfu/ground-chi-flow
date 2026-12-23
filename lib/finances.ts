/**
 * Finances log — types, validation, aggregation (device-local; no bank linking).
 */

import { formatDateKey, localDateKey } from './dates';

export type MoneyKind = 'income' | 'expense';

export const DEFAULT_EXPENSE_CATEGORIES = [
  'Food',
  'Health',
  'Bills',
  'Transport',
  'Fun',
  'Other',
] as const;

export type DefaultExpenseCategory = (typeof DEFAULT_EXPENSE_CATEGORIES)[number];

export const DEFAULT_INCOME_CATEGORIES = ['Salary', 'Other'] as const;

export interface FinanceMoneyEntry {
  id: string;
  date: string;
  kind: MoneyKind;
  amount: number;
  category: string;
  note?: string;
  savedAt: string;
}

export interface FinanceBudgets {
  /** Optional cap on total spending in a calendar month. */
  monthlySpending?: number;
  /** Optional per-category spending caps (expenses only). */
  byCategory?: Record<string, number>;
}

export interface MonthTotals {
  income: number;
  spending: number;
  net: number;
}

const AMOUNT_RANGE = { min: 0.01, max: 10_000_000 } as const;

export function validateAmount(value: number): boolean {
  return value >= AMOUNT_RANGE.min && value <= AMOUNT_RANGE.max;
}

export function parseAmount(raw: string): number | undefined {
  const trimmed = raw.trim().replace(/,/g, '');
  if (!trimmed) return undefined;
  const n = Number(trimmed);
  if (!Number.isFinite(n)) return undefined;
  return n;
}

export function clampAmount(value: number): number {
  return Math.min(AMOUNT_RANGE.max, Math.max(AMOUNT_RANGE.min, Math.round(value * 100) / 100));
}

export function sanitizeCategory(raw: string): string {
  const t = raw.trim();
  return t.length > 0 ? t.slice(0, 48) : 'Other';
}

export function dateKeyFromDate(d: Date): string {
  return localDateKey(d);
}

export function monthKeyFromDate(d: Date): string {
  return localDateKey(d).slice(0, 7);
}

export function shiftMonthKey(key: string, deltaMonths: number): string {
  const [yStr, mStr] = key.split('-');
  const y = Number(yStr);
  const m = Number(mStr);
  // Built in local time, because monthKeyFromDate reads the local calendar.
  return monthKeyFromDate(new Date(y, m - 1 + deltaMonths, 15));
}

export function formatDisplayMonth(monthKey: string): string {
  const [yStr, mStr] = monthKey.split('-');
  const d = new Date(Date.UTC(Number(yStr), Number(mStr) - 1, 1));
  return d.toLocaleDateString(undefined, { month: 'long', year: 'numeric', timeZone: 'UTC' });
}

export function formatDisplayDate(key: string): string {
  return formatDateKey(key);
}

export function defaultEntryDateForMonth(monthKey: string): string {
  const today = dateKeyFromDate(new Date());
  if (today.startsWith(monthKey)) return today;
  return `${monthKey}-01`;
}

export function entriesForMonth(entries: FinanceMoneyEntry[], monthKey: string): FinanceMoneyEntry[] {
  return entries
    .filter((e) => e.date.startsWith(monthKey))
    .sort((a, b) => b.date.localeCompare(a.date) || b.savedAt.localeCompare(a.savedAt));
}

export function sumMonthTotals(entries: FinanceMoneyEntry[]): MonthTotals {
  let income = 0;
  let spending = 0;
  for (const e of entries) {
    if (e.kind === 'income') income += e.amount;
    else spending += e.amount;
  }
  return { income, spending, net: income - spending };
}

export function spendingByCategory(entries: FinanceMoneyEntry[]): Record<string, number> {
  const out: Record<string, number> = {};
  for (const e of entries) {
    if (e.kind !== 'expense') continue;
    const cat = e.category;
    out[cat] = (out[cat] ?? 0) + e.amount;
  }
  return Object.fromEntries(
    Object.entries(out).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
  );
}

export function progressRatio(current: number, target: number | undefined): number | null {
  if (target === undefined || target <= 0) return null;
  return Math.min(1, current / target);
}

export function formatMoney(amount: number): string {
  const abs = Math.abs(amount);
  const formatted = abs.toLocaleString(undefined, {
    minimumFractionDigits: abs % 1 === 0 ? 0 : 2,
    maximumFractionDigits: 2,
  });
  return amount < 0 ? `−$${formatted}` : `$${formatted}`;
}

export function runFinancesSelfTest(): string[] {
  const errors: string[] = [];

  if (!validateAmount(50) || validateAmount(0) || validateAmount(20_000_000)) {
    errors.push('validateAmount');
  }
  if (shiftMonthKey('2026-12', 1) !== '2027-01' || shiftMonthKey('2026-01', -1) !== '2025-12') {
    errors.push('shiftMonthKey');
  }

  const sample: FinanceMoneyEntry[] = [
    {
      id: '1',
      date: '2026-03-10',
      kind: 'income',
      amount: 2000,
      category: 'Salary',
      savedAt: '2026-03-10T08:00:00.000Z',
    },
    {
      id: '2',
      date: '2026-03-11',
      kind: 'expense',
      amount: 45.5,
      category: 'Food',
      savedAt: '2026-03-11T12:00:00.000Z',
    },
    {
      id: '3',
      date: '2026-03-15',
      kind: 'expense',
      amount: 100,
      category: 'Bills',
      savedAt: '2026-03-15T09:00:00.000Z',
    },
    {
      id: '4',
      date: '2026-04-01',
      kind: 'expense',
      amount: 10,
      category: 'Fun',
      savedAt: '2026-04-01T10:00:00.000Z',
    },
  ];

  const march = entriesForMonth(sample, '2026-03');
  if (march.length !== 3) errors.push('entriesForMonth length');

  const totals = sumMonthTotals(march);
  if (totals.income !== 2000 || totals.spending !== 145.5 || Math.abs(totals.net - 1854.5) > 0.01) {
    errors.push('sumMonthTotals');
  }

  const byCat = spendingByCategory(march);
  if (byCat.Food !== 45.5 || byCat.Bills !== 100) errors.push('spendingByCategory');

  if (defaultEntryDateForMonth('2026-03') !== '2026-03-01') {
    // depends on "today" — only check prefix when not current month
    const fk = monthKeyFromDate(new Date());
    const def = defaultEntryDateForMonth(fk);
    if (!def.startsWith(fk)) errors.push('defaultEntryDateForMonth');
  }

  // Evening in the Americas is already the next day (sometimes the next month) in UTC.
  if (dateKeyFromDate(new Date(2026, 11, 22, 20, 30)) !== '2026-12-22') errors.push('dateKeyFromDate evening');
  if (monthKeyFromDate(new Date(2026, 11, 31, 20, 30)) !== '2026-12') errors.push('monthKeyFromDate last evening of month');
  if (shiftMonthKey('2026-12', 1) !== '2027-01') errors.push('shiftMonthKey forward');
  if (shiftMonthKey('2026-01', -1) !== '2025-12') errors.push('shiftMonthKey back');
  const december = new Date(2026, 11, 15).toLocaleDateString(undefined, { month: 'long', year: 'numeric' });
  if (formatDisplayMonth('2026-12') !== december) errors.push('formatDisplayMonth');

  return errors;
}