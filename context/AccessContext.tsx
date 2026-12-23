/**
 * AccessContext — free trial and subscription state for the whole app.
 *
 * Off until PAID_PLANS_START is set (constants/Plans.ts): during beta this does no lookups,
 * writes nothing, and everyone has access. The rules themselves live in lib/access.ts.
 *
 * Subscribers are a hand-kept Firestore list: `subscribers/{email in lowercase}`.
 * See docs/TRIAL_AND_SUBSCRIBERS.md.
 */

import React, { createContext, useContext, useEffect, useState, useCallback, useMemo, ReactNode } from 'react';
import { AppState } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { doc, getDoc } from 'firebase/firestore';
import { db, firebaseAvailable } from '../lib/firebase';
import { localDateKey } from '../lib/dates';
import {
  Access,
  SubscriptionStatus,
  earliestDate,
  getAccess,
  paidPlansLive,
  subscriptionFromRecord,
} from '../lib/access';
import { PAID_PLANS_START, TRIAL_DAYS } from '../constants/Plans';
import { useAuth } from './AuthContext';

const AS_FIRST_USED_KEY = 'trial_first_used_at';
const LOOKUP_TIMEOUT_MS = 8000;

interface AccessContextType extends Access {
  isGuest: boolean;
  /** Look the subscription up again ("I just subscribed"). */
  recheck: () => void;
}

const AccessContext = createContext<AccessContextType | undefined>(undefined);

async function lookUpSubscription(email: string): Promise<SubscriptionStatus> {
  if (!db) return 'unknown';
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    const snap = await Promise.race([
      getDoc(doc(db, 'subscribers', email)),
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new Error('timed out')), LOOKUP_TIMEOUT_MS);
      }),
    ]);
    return subscriptionFromRecord(snap.exists() ? snap.data() : null, localDateKey());
  } catch (e) {
    console.warn('[access] subscriber lookup failed:', e instanceof Error ? e.message : e);
    return 'unknown';
  } finally {
    if (timer) clearTimeout(timer);
  }
}

export function AccessProvider({ children }: { children: ReactNode }) {
  const { user, isAdmin } = useAuth();
  const [now, setNow] = useState(() => new Date());
  const [firstUsedAt, setFirstUsedAt] = useState<Date | null>(null);
  const [lookup, setLookup] = useState<{ email: string; status: SubscriptionStatus } | null>(null);
  const [recheckCount, setRecheckCount] = useState(0);

  const live = paidPlansLive(PAID_PLANS_START, now) && firebaseAvailable;
  const isGuest = !user || user.uid === 'guest';
  const email = isGuest ? null : user?.email?.trim().toLowerCase() || null;

  // The app can stay open for days; re-read the clock hourly and when it comes back to the front.
  useEffect(() => {
    if (!PAID_PLANS_START) return;
    const tick = () => setNow(new Date());
    const timer = setInterval(tick, 60 * 60 * 1000);
    const sub = AppState.addEventListener('change', (s) => {
      if (s === 'active') tick();
    });
    return () => {
      clearInterval(timer);
      sub.remove();
    };
  }, []);

  // First use on this device. Starts the clock for guests, and carries over if they then sign up,
  // so making an account after the trial doesn't start a second one.
  const hasUser = !!user;
  useEffect(() => {
    if (!live || !hasUser) return;
    let cancelled = false;
    (async () => {
      let first = new Date();
      try {
        const raw = await AsyncStorage.getItem(AS_FIRST_USED_KEY);
        const saved = raw ? new Date(raw) : null;
        if (saved && !Number.isNaN(saved.getTime())) first = saved;
        else await AsyncStorage.setItem(AS_FIRST_USED_KEY, first.toISOString());
      } catch {
        // Storage blocked: treat this visit as the first.
      }
      if (!cancelled) setFirstUsedAt(first);
    })();
    return () => {
      cancelled = true;
    };
  }, [live, hasUser]);

  useEffect(() => {
    if (!live || !email) return;
    let cancelled = false;
    setLookup({ email, status: 'checking' });
    void lookUpSubscription(email).then((status) => {
      if (!cancelled) setLookup({ email, status });
    });
    return () => {
      cancelled = true;
    };
  }, [live, email, recheckCount]);

  const recheck = useCallback(() => setRecheckCount((n) => n + 1), []);

  const createdAt = !isGuest ? user?.metadata?.creationTime : undefined;
  const value = useMemo<AccessContextType>(() => {
    const subscription: SubscriptionStatus = !email
      ? 'none'
      : lookup?.email === email
        ? lookup.status
        : 'checking';
    const access = getAccess({
      now,
      trialDays: TRIAL_DAYS,
      paidPlansStart: PAID_PLANS_START,
      accountsAvailable: firebaseAvailable,
      isAdmin,
      trialStartedAt: earliestDate(firstUsedAt, createdAt ? new Date(createdAt) : null),
      subscription,
    });
    return { ...access, isGuest, recheck };
  }, [now, isAdmin, firstUsedAt, createdAt, email, lookup, isGuest, recheck]);

  return <AccessContext.Provider value={value}>{children}</AccessContext.Provider>;
}

export function useAccess(): AccessContextType {
  const ctx = useContext(AccessContext);
  if (!ctx) throw new Error('useAccess must be used inside AccessProvider');
  return ctx;
}
