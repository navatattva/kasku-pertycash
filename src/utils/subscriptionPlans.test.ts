import test from 'node:test';
import assert from 'node:assert/strict';
import {
  addDaysIso,
  calculateInvoiceAmount,
  checkQuotaAllowance,
  createDefaultTrialSubscription,
  evaluateSubscriptionState,
  getMinimumPlanForFeature,
  getPlanDefinition,
  hasPlanFeature,
  resolveSubscription,
  SAAS_PLANS,
  TRIAL_DURATION_DAYS,
} from './subscriptionPlans.ts';

test('UMKM SaaS pricing tiers are ordered and annual gives ~20% discount', () => {
  assert.deepEqual(
    SAAS_PLANS.map((p) => p.id),
    ['lite', 'starter', 'bisnis', 'pro']
  );
  assert.equal(getPlanDefinition('lite').monthlyPrice, 0);
  assert.equal(getPlanDefinition('starter').monthlyPrice, 29_000);
  assert.equal(getPlanDefinition('bisnis').monthlyPrice, 79_000);
  assert.equal(getPlanDefinition('pro').monthlyPrice, 149_000);

  const starterAnnual = calculateInvoiceAmount('starter', 'annual');
  assert.equal(starterAnnual.amount, 276_000);
  assert.equal(starterAnnual.annualSavings, 72_000);
  assert.equal(starterAnnual.periodDays, 365);

  const bisnisAnnual = calculateInvoiceAmount('bisnis', 'annual');
  assert.equal(bisnisAnnual.amount, 756_000);
  assert.equal(bisnisAnnual.annualSavings, 192_000);

  const proAnnual = calculateInvoiceAmount('pro', 'annual');
  assert.equal(proAnnual.amount, 1_428_000);
  assert.equal(proAnnual.annualSavings, 360_000);
});

test('14-day free trial grants full Pro access, transitions to 3-day grace, then falls back to Lite', () => {
  const startIso = '2026-12-01T00:00:00.000Z';
  const sub = createDefaultTrialSubscription(startIso);
  assert.equal(sub.trialDays, TRIAL_DURATION_DAYS);
  assert.equal(sub.status, 'trialing');

  // Day 1 (active trial)
  const day1 = evaluateSubscriptionState(sub, '2026-12-01T12:00:00.000Z');
  assert.equal(day1.isTrialActive, true);
  assert.equal(day1.effectivePlanId, 'pro');
  assert.equal(day1.daysLeftInTrial, 14);
  assert.equal(hasPlanFeature(sub, 'tax_module', '2026-12-01T12:00:00.000Z'), true);

  // Day 15 (grace period)
  const graceDay = addDaysIso(startIso, 15);
  const inGrace = evaluateSubscriptionState(sub, graceDay);
  assert.equal(inGrace.status, 'grace');
  assert.equal(inGrace.isGraceActive, true);
  assert.equal(inGrace.effectivePlanId, 'pro');
  assert.equal(inGrace.daysLeftInGrace, 2);

  // Day 18 (expired -> graceful Lite fallback)
  const expiredDay = addDaysIso(startIso, 18);
  const expired = evaluateSubscriptionState(sub, expiredDay);
  assert.equal(expired.status, 'expired');
  assert.equal(expired.isExpiredFallback, true);
  assert.equal(expired.effectivePlanId, 'lite');
  assert.equal(hasPlanFeature(sub, 'fraud_guard', expiredDay), false);
  assert.equal(hasPlanFeature(sub, 'multi_item_split', expiredDay), false);
});

test('feature gating maps correctly across Lite, Starter, Bisnis, and Pro', () => {
  const now = '2026-12-07T00:00:00.000Z';
  const lite = resolveSubscription({ planId: 'lite', status: 'active' }, now);
  const starter = resolveSubscription(
    { planId: 'starter', status: 'active', currentPeriodEnd: addDaysIso(now, 30) },
    now
  );
  const bisnis = resolveSubscription(
    { planId: 'bisnis', status: 'active', currentPeriodEnd: addDaysIso(now, 30) },
    now
  );
  const pro = resolveSubscription(
    { planId: 'pro', status: 'active', currentPeriodEnd: addDaysIso(now, 30) },
    now
  );

  assert.equal(hasPlanFeature(lite, 'multi_item_split', now), false);
  assert.equal(hasPlanFeature(starter, 'multi_item_split', now), true);
  assert.equal(hasPlanFeature(starter, 'fraud_guard', now), false);
  assert.equal(hasPlanFeature(bisnis, 'fraud_guard', now), true);
  assert.equal(hasPlanFeature(bisnis, 'accounting_journal_export', now), true);
  assert.equal(hasPlanFeature(bisnis, 'tax_module', now), false);
  assert.equal(hasPlanFeature(pro, 'tax_module', now), true);
  assert.equal(hasPlanFeature(pro, 'whatsapp_module', now), true);

  assert.equal(getMinimumPlanForFeature('recurring_expenses').id, 'starter');
  assert.equal(getMinimumPlanForFeature('fraud_guard').id, 'bisnis');
  assert.equal(getMinimumPlanForFeature('forecast_module').id, 'pro');
});

test('quota checks enforce limits and allow unlimited tiers', () => {
  const now = '2026-12-07T00:00:00.000Z';
  const lite = resolveSubscription({ planId: 'lite', status: 'active' }, now);
  const starter = resolveSubscription(
    { planId: 'starter', status: 'active', currentPeriodEnd: addDaysIso(now, 30) },
    now
  );
  const bisnis = resolveSubscription(
    { planId: 'bisnis', status: 'active', currentPeriodEnd: addDaysIso(now, 30) },
    now
  );

  // Lite: max 2 users, 0 recurring templates
  assert.equal(checkQuotaAllowance(lite, 'users', 1, 1, now).allowed, true);
  const liteFull = checkQuotaAllowance(lite, 'users', 2, 1, now);
  assert.equal(liteFull.allowed, false);
  assert.match(liteFull.message ?? '', /penuh/i);

  const liteRecurring = checkQuotaAllowance(lite, 'recurring_templates', 0, 1, now);
  assert.equal(liteRecurring.allowed, false);
  assert.equal(liteRecurring.limit, 0);

  // Starter: max 5 recurring templates
  assert.equal(checkQuotaAllowance(starter, 'recurring_templates', 4, 1, now).allowed, true);
  assert.equal(checkQuotaAllowance(starter, 'recurring_templates', 5, 1, now).allowed, false);

  // Bisnis: unlimited vendors
  const bisnisVendor = checkQuotaAllowance(bisnis, 'vendors', 999, 1, now);
  assert.equal(bisnisVendor.allowed, true);
  assert.equal(bisnisVendor.limit, null);
});
