import type { Bill } from './types'

export type WhatIfInput = {
  itemPriceCents: number
  splitCount: number
  currentPersonTotalCents: number
  bill: Pick<
    Bill,
    | 'subtotal_cents'
    | 'tax_cents'
    | 'service_charge_cents'
    | 'tip_cents'
    | 'tip_allocation_method'
    | 'auto_estimate_rates'
    | 'estimated_tax_rate'
    | 'estimated_tip_rate'
  >
  participantCount: number
}

export type WhatIfEstimate = {
  baseShareCents: number
  extraTaxCents: number
  extraTipCents: number
  totalDeltaCents: number
  projectedPersonTotalCents: number
  effectiveTaxPercent: number
  effectiveTipPercent: number
}

/**
 * Pure, deterministic "What if we order X?" calculator for desserts and shared dishes.
 * Does not mutate bill state; uses either the bill's live estimate rates or infers
 * the bill's current tax+service and tip percentages from existing totals.
 */
export function estimateWhatIf(input: WhatIfInput): WhatIfEstimate {
  const price = Math.max(0, Math.round(input.itemPriceCents || 0))
  const splitCount = Math.max(1, Math.floor(input.splitCount || 1))
  const participantCount = Math.max(1, Math.floor(input.participantCount || 1))
  const currentTotal = Math.max(0, Math.round(input.currentPersonTotalCents || 0))

  const baseShareCents = Math.round(price / splitCount)

  let taxRate = 0
  let tipRate = 0
  if (input.bill.auto_estimate_rates) {
    taxRate = Math.max(0, Number(input.bill.estimated_tax_rate) || 0) / 100
    tipRate = Math.max(0, Number(input.bill.estimated_tip_rate) || 0) / 100
  } else if (input.bill.subtotal_cents > 0) {
    taxRate = Math.max(0, (input.bill.tax_cents + input.bill.service_charge_cents) / input.bill.subtotal_cents)
    tipRate = Math.max(0, input.bill.tip_cents / input.bill.subtotal_cents)
  }

  const extraTaxCents = Math.round(baseShareCents * taxRate)
  const extraTipCents =
    input.bill.tip_allocation_method === 'equal'
      ? Math.round((price * tipRate) / participantCount)
      : Math.round(baseShareCents * tipRate)

  const totalDeltaCents = baseShareCents + extraTaxCents + extraTipCents

  return {
    baseShareCents,
    extraTaxCents,
    extraTipCents,
    totalDeltaCents,
    projectedPersonTotalCents: currentTotal + totalDeltaCents,
    effectiveTaxPercent: Math.round(taxRate * 1000) / 10,
    effectiveTipPercent: Math.round(tipRate * 1000) / 10,
  }
}

export type BudgetStatus = {
  budgetCents: number
  remainingCents: number
  projectedRemainingCents: number
  percentUsed: number
  projectedPercentUsed: number
  state: 'ok' | 'tight' | 'over'
  projectedState: 'ok' | 'tight' | 'over'
}

function classifyBudget(spentCents: number, budgetCents: number): 'ok' | 'tight' | 'over' {
  if (spentCents > budgetCents) return 'over'
  if (budgetCents > 0 && spentCents / budgetCents >= 0.85) return 'tight'
  return 'ok'
}

export function computeBudgetStatus(
  currentTotalCents: number,
  budgetCents: number,
  projectedDeltaCents = 0,
): BudgetStatus {
  const safeBudget = Math.max(0, Math.round(budgetCents || 0))
  const safeCurrent = Math.max(0, Math.round(currentTotalCents || 0))
  const safeDelta = Math.max(0, Math.round(projectedDeltaCents || 0))
  const projected = safeCurrent + safeDelta

  return {
    budgetCents: safeBudget,
    remainingCents: safeBudget - safeCurrent,
    projectedRemainingCents: safeBudget - projected,
    percentUsed: safeBudget > 0 ? Math.min(100, Math.round((safeCurrent / safeBudget) * 100)) : 0,
    projectedPercentUsed: safeBudget > 0 ? Math.min(100, Math.round((projected / safeBudget) * 100)) : 0,
    state: classifyBudget(safeCurrent, safeBudget),
    projectedState: classifyBudget(projected, safeBudget),
  }
}
