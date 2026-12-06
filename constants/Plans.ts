/**
 * Free trial + subscription copy shown in-app (login + Dashboard).
 *
 * PROPOSAL pending Chris's confirmation: trial length and enforcement are not final.
 * Nothing is gated in code yet; this only tells visitors what free vs paid means.
 * Change TRIAL_DAYS / prices here and the copy updates everywhere.
 */

export const TRIAL_DAYS = 14;

export const PLAN_PRICES = {
  monthly: '$9.99/mo',
  annual: '$79.99/yr',
};

/** Pitch page with the Stripe subscribe buttons. */
export const SUBSCRIBE_URL = 'https://howell-forge.com/?page=groundchiflow';

export const TRIAL_COPY = {
  title: `Free ${TRIAL_DAYS}-day trial`,
  body: `Full access to every routine, log and tool for ${TRIAL_DAYS} days. After that, keep going for ${PLAN_PRICES.monthly} or ${PLAN_PRICES.annual}.`,
  cta: 'See plans',
  sameEmail: 'Subscribing? Create your account with the same email you use at checkout so your subscription links to it.',
};
