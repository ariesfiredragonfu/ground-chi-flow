/**
 * Pricing copy for login + Dashboard.
 *
 * During beta everything is free. One switch turns on both the paid wording and the trial check:
 * the paid launch date, EXPO_PUBLIC_PAID_PLANS_START=YYYY-MM-DD at build time. Unset or malformed
 * means beta. Chris decides when to set it; steps are in docs/TRIAL_AND_SUBSCRIBERS.md.
 */

import { paidPlansLive, parseStartDate } from '../lib/access';

export const PAID_PLANS_START: Date | null = parseStartDate(process.env.EXPO_PUBLIC_PAID_PLANS_START);

export const USE_BETA_PRICING = !paidPlansLive(PAID_PLANS_START, new Date());

/** Length of the free trial once paid plans start. */
export const TRIAL_DAYS = 14;

export const PLAN_PRICES = {
  monthly: '$9.99/mo',
  annual: '$79.99/yr',
};

/** Pitch page with Stripe subscribe buttons (for after launch). */
export const SUBSCRIBE_URL = 'https://howell-forge.com/?page=groundchiflow';

/** Shown under the banner while USE_BETA_PRICING — honest about device-local logs. */
export const PAID_AT_LAUNCH_BULLETS = [
  'Keep full access to routines, logs, and tools after beta ends',
  'Subscribe on howell-forge.com when paid plans go live (we’ll spell out steps at launch)',
  'Optional sign-in today saves to your account when cloud features ship — not promised during beta',
] as const;

export const BETA_PRICING_COPY = {
  title: 'Free during Beta — $9.99/mo at launch.',
  body: `All features are free while we’re in beta. Launch pricing: ${PLAN_PRICES.monthly} or ${PLAN_PRICES.annual}. Logs you enter now stay on this device unless you sign in.`,
  cta: 'Launch pricing details',
  launchPricesLine: `At launch: ${PLAN_PRICES.monthly} · ${PLAN_PRICES.annual}`,
  paidAddsTitle: 'How subscribing will work at launch',
};

export const TRIAL_COPY_WHEN_PAID = {
  title: `Free ${TRIAL_DAYS}-day trial`,
  body: `Full access to every routine, log and tool for ${TRIAL_DAYS} days. After that, keep going for ${PLAN_PRICES.monthly} or ${PLAN_PRICES.annual}.`,
  cta: 'See plans',
  sameEmail:
    'Subscribing? Create your account with the same email you use at checkout so your subscription links to it.',
};

/** Shown instead of a tab once the trial is over (components/TrialEnded.tsx). */
export const TRIAL_ENDED_COPY = {
  title: 'Your free trial has ended',
  body: `Keep your routines, logs and tools for ${PLAN_PRICES.monthly} or ${PLAN_PRICES.annual}.`,
  guestNextStep: 'Subscribe on our website, then create an account here with the same email you used at checkout.',
  memberNextStep: (email: string) =>
    `Subscribe on our website using ${email || 'the email you sign in with'}. New subscriptions are added by hand, so allow up to a day.`,
  subscribeCta: 'See subscription options',
  guestCta: 'Sign in or create an account',
  recheckCta: "I've subscribed, check again",
  switchAccountCta: 'Use a different account',
  dataNote: 'Your logs are not deleted.',
  resourcesCta: 'Resources and safety information stay free',
};

type TrialCopyActive = Pick<typeof TRIAL_COPY_WHEN_PAID, 'title' | 'body' | 'cta'> & {
  sameEmail?: string;
};

export const TRIAL_COPY: TrialCopyActive = USE_BETA_PRICING
  ? {
      title: BETA_PRICING_COPY.title,
      body: BETA_PRICING_COPY.body,
      cta: BETA_PRICING_COPY.cta,
    }
  : TRIAL_COPY_WHEN_PAID;