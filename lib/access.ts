/**
 * Who can use the app right now? Pure rules, no React or Firebase, so they are easy to test.
 *
 * Nothing is enforced until a paid launch date is set (see PAID_PLANS_START in constants/Plans.ts).
 * This is a client-side check: it is a polite paywall, not security. Anything truly private to
 * subscribers needs a server or Firestore rules.
 */

export type SubscriptionStatus =
  /** On the subscriber list and current. */
  | 'active'
  /** Looked up; not a subscriber. */
  | 'none'
  /** Lookup still running. */
  | 'checking'
  /** Lookup failed (offline, rules, outage). We let people in rather than lock out a paying customer. */
  | 'unknown';

export type AccessStatus = 'beta' | 'full' | 'trial' | 'checking' | 'expired';

export interface AccessInput {
  now: Date;
  trialDays: number;
  /** Paid plans begin on this date. null = still in beta, nothing is enforced. */
  paidPlansStart: Date | null;
  /** Accounts can be created and checked. When false, nobody could subscribe, so never lock. */
  accountsAvailable: boolean;
  isAdmin: boolean;
  /** Earliest known start: account creation or first use on this device. null = not known yet. */
  trialStartedAt: Date | null;
  subscription: SubscriptionStatus;
}

export interface Access {
  status: AccessStatus;
  /** Whole days left, counting today. Only set while status is 'trial'. */
  daysLeft: number | null;
}

const DAY_MS = 24 * 60 * 60 * 1000;

/** Parse "YYYY-MM-DD" as local midnight. Anything malformed is null, which keeps the app in beta. */
export function parseStartDate(raw: string | undefined | null): Date | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec((raw ?? '').trim());
  if (!m) return null;
  const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const date = new Date(y, mo - 1, d);
  return date.getFullYear() === y && date.getMonth() === mo - 1 && date.getDate() === d ? date : null;
}

export function paidPlansLive(start: Date | null, now: Date): boolean {
  return !!start && now.getTime() >= start.getTime();
}

/** The earlier of the dates we know about, ignoring missing or invalid ones. */
export function earliestDate(...dates: Array<Date | null | undefined>): Date | null {
  const times = dates.filter((d): d is Date => !!d && !Number.isNaN(d.getTime())).map((d) => d.getTime());
  return times.length ? new Date(Math.min(...times)) : null;
}

/** A row from the subscriber list. `activeUntil` (YYYY-MM-DD, inclusive) is optional, for cancellations. */
export function subscriptionFromRecord(record: unknown, todayKey: string): SubscriptionStatus {
  if (!record || typeof record !== 'object') return 'none';
  const { active, activeUntil } = record as { active?: unknown; activeUntil?: unknown };
  if (active !== true) return 'none';
  if (typeof activeUntil === 'string' && activeUntil && activeUntil < todayKey) return 'none';
  return 'active';
}

export function getAccess(input: AccessInput): Access {
  const { now, trialDays, paidPlansStart, accountsAvailable, isAdmin, trialStartedAt, subscription } = input;

  if (!paidPlansStart || !paidPlansLive(paidPlansStart, now) || !accountsAvailable) {
    return { status: 'beta', daysLeft: null };
  }
  if (isAdmin || subscription === 'active') return { status: 'full', daysLeft: null };
  if (!trialStartedAt) return { status: 'checking', daysLeft: null };

  // Beta testers get their full trial from launch day; they are not locked out for joining early.
  const start = Math.max(trialStartedAt.getTime(), paidPlansStart.getTime());
  const msLeft = start + trialDays * DAY_MS - now.getTime();
  if (msLeft > 0) return { status: 'trial', daysLeft: Math.min(trialDays, Math.ceil(msLeft / DAY_MS)) };

  if (subscription === 'checking') return { status: 'checking', daysLeft: null };
  if (subscription === 'unknown') return { status: 'full', daysLeft: null };
  return { status: 'expired', daysLeft: null };
}

export function runAccessSelfTest(): string[] {
  const errors: string[] = [];
  const eq = (name: string, got: unknown, want: unknown) => {
    if (JSON.stringify(got) !== JSON.stringify(want)) {
      errors.push(`${name}: got ${JSON.stringify(got)}, want ${JSON.stringify(want)}`);
    }
  };
  const launch = new Date(2027, 0, 10);
  const base: AccessInput = {
    now: new Date(2027, 1, 1, 9),
    trialDays: 14,
    paidPlansStart: launch,
    accountsAvailable: true,
    isAdmin: false,
    trialStartedAt: new Date(2027, 0, 30, 9),
    subscription: 'none',
  };
  const run = (patch: Partial<AccessInput>) => getAccess({ ...base, ...patch });
  const longAgo = new Date(2026, 5, 1);

  eq('no launch date is beta', run({ paidPlansStart: null, trialStartedAt: longAgo }).status, 'beta');
  eq('before launch is beta', run({ now: new Date(2027, 0, 9, 23, 59), trialStartedAt: longAgo }).status, 'beta');
  eq('no accounts never locks', run({ accountsAvailable: false, trialStartedAt: longAgo }).status, 'beta');
  eq('mid trial', run({}), { status: 'trial', daysLeft: 12 });
  eq('first moment', run({ trialStartedAt: base.now }), { status: 'trial', daysLeft: 14 });
  eq('clock skew never exceeds trial', run({ trialStartedAt: new Date(2027, 1, 3) }), { status: 'trial', daysLeft: 14 });
  eq('last hour', run({ trialStartedAt: new Date(2027, 0, 18, 10) }), { status: 'trial', daysLeft: 1 });
  eq('exactly over', run({ trialStartedAt: new Date(2027, 0, 18, 9) }).status, 'expired');
  eq('beta tester gets trial from launch', run({ now: new Date(2027, 0, 10, 12), trialStartedAt: longAgo }), { status: 'trial', daysLeft: 14 });
  eq('beta tester expires later', run({ trialStartedAt: longAgo }).status, 'expired');
  eq('subscriber', run({ trialStartedAt: longAgo, subscription: 'active' }).status, 'full');
  eq('admin', run({ trialStartedAt: longAgo, isAdmin: true }).status, 'full');
  eq('lookup failed lets people in', run({ trialStartedAt: longAgo, subscription: 'unknown' }).status, 'full');
  eq('lookup running waits', run({ trialStartedAt: longAgo, subscription: 'checking' }).status, 'checking');
  eq('lookup running does not interrupt trial', run({ subscription: 'checking' }).status, 'trial');

  eq('parse good', parseStartDate('2027-01-10')?.getTime(), launch.getTime());
  for (const bad of [undefined, '', 'true', '2027-1-10', '2027-02-30', '2027-13-01']) {
    eq(`parse bad ${bad}`, parseStartDate(bad), null);
  }
  eq('record active', subscriptionFromRecord({ active: true }, '2027-02-01'), 'active');
  eq('record last paid day', subscriptionFromRecord({ active: true, activeUntil: '2027-02-01' }, '2027-02-01'), 'active');
  eq('record lapsed', subscriptionFromRecord({ active: true, activeUntil: '2027-01-31' }, '2027-02-01'), 'none');
  eq('record off', subscriptionFromRecord({ active: false }, '2027-02-01'), 'none');
  eq('record missing', subscriptionFromRecord(undefined, '2027-02-01'), 'none');
  eq('earliest', earliestDate(null, launch, longAgo, new Date('nope'))?.getTime(), longAgo.getTime());
  return errors;
}
