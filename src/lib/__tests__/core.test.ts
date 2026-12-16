import { describe, expect, it } from 'vitest'
import { CURRENCIES, CURRENCY_CODES } from '../currencies'
import { extractErrorMessage, getDishCategory, readableError } from '../dishes'
import { computeBudgetStatus, estimateWhatIf } from '../estimator'
import { formatMoney, fromCents, quantityLabel, toCents } from '../money'
import { detectRegion, getRegionProfile, regionForCurrency } from '../regions'
import { computeEvenShares } from '../split'
import type { BillData } from '../types'
import { buildWhatsAppSummary } from '../whatsapp'

describe('money utilities', () => {
  it('parses decimal and comma inputs into integer cents and clamps negatives/overflow', () => {
    expect(toCents('12.50')).toBe(1250)
    expect(toCents('12,5')).toBe(1250)
    expect(toCents(0)).toBe(0)
    expect(toCents('-15.00')).toBe(0)
    expect(toCents('not-a-number')).toBe(0)
    expect(toCents('99999999999')).toBe(1_000_000_000)
  })

  it('formats cents into strings and handles unknown currencies safely', () => {
    expect(fromCents(1980)).toBe('19.80')
    expect(formatMoney(1980, 'USD', 'en-US')).toContain('19.80')
    expect(formatMoney(1000, 'GTQ', 'es-US')).toContain('10.00')
    expect(formatMoney(500, 'INVALID', 'en-US')).toBe('INVALID 5.00')
    expect(quantityLabel(0.33333, 'en')).toBe('0.333')
  })
})

describe('computeEvenShares', () => {
  it('divides quantities deterministically with rounding residual on the first participant', () => {
    const shares = computeEvenShares(1, ['a', 'b', 'c'])
    expect(shares).toEqual([
      { participantId: 'a', quantity: 0.334 },
      { participantId: 'b', quantity: 0.333 },
      { participantId: 'c', quantity: 0.333 },
    ])
    const sum = shares.reduce((acc, s) => acc + s.quantity, 0)
    expect(Number(sum.toFixed(3))).toBe(1)
  })

  it('deduplicates participant IDs and handles invalid inputs cleanly', () => {
    expect(computeEvenShares(2, ['a', 'a', 'b'])).toEqual([
      { participantId: 'a', quantity: 1 },
      { participantId: 'b', quantity: 1 },
    ])
    expect(computeEvenShares(1, [])).toEqual([])
    expect(computeEvenShares(0, ['a'])).toEqual([])
  })
})

describe('Salvadoran & regional dish categorization', () => {
  it('maps Salvadoran dishes and drinks to custom vector icon categories', () => {
    expect(getDishCategory('Pupusa de queso con loroco')).toBe('pupusa')
    expect(getDishCategory('Yuca frita con chicharrón')).toBe('platter')
    expect(getDishCategory('Tamal de elote')).toBe('tamal')
    expect(getDishCategory('Cóctel de conchas')).toBe('seafood')
    expect(getDishCategory('Sopa de gallina india')).toBe('soup')
    expect(getDishCategory('Horchata de morro')).toBe('fresco')
    expect(getDishCategory('Atol shuco')).toBe('coffee')
    expect(getDishCategory('Pilsener bien fría')).toBe('beer')
    expect(getDishCategory('Quesadilla salvadoreña')).toBe('dessert')
    expect(getDishCategory('Plato misterioso')).toBe('default')
  })
})

describe('error formatting', () => {
  it('extracts messages from both Error instances and Supabase plain error objects', () => {
    expect(extractErrorMessage(new Error('Boom'))).toBe('Boom')
    expect(extractErrorMessage({ message: 'permission denied for table bills' })).toBe('permission denied for table bills')
    expect(readableError({ message: 'row-level security violation' }, 'es')).toContain('permiso')
    expect(readableError({ message: '429 rate limit exceeded' }, 'en')).toContain('rate limit')
    expect(readableError({ message: 'captcha verification process failed' }, 'es')).toContain('antibots')
    expect(readableError({ message: 'turnstile token invalid' }, 'en')).toContain('bot protection')
  })
})

describe('regional currencies', () => {
  it('includes 12 valid uppercase 3-letter ISO currency codes starting with USD', () => {
    expect(CURRENCIES.length).toBe(12)
    expect(CURRENCY_CODES[0]).toBe('USD')
    expect(CURRENCY_CODES).toContain('GTQ')
    expect(CURRENCY_CODES).toContain('CRC')
    expect(CURRENCY_CODES).toContain('COP')
    for (const code of CURRENCY_CODES) {
      expect(code).toMatch(/^[A-Z]{3}$/)
    }
  })
})

describe('WhatsApp summary formatting', () => {
  const sampleData: BillData = {
    bill: {
      id: 'bill-1',
      host_id: 'user-1',
      group_id: null,
      status: 'open',
      restaurant_name: 'Pupusería Doña Rosa',
      restaurant_normalized: 'pupusería doña rosa',
      currency: 'USD',
      receipt_path: null,
      payment_note: 'Transferencia BAC 1234',
      subtotal_cents: 1800,
      tax_cents: 0,
      service_charge_cents: 0,
      discount_cents: 0,
      tip_cents: 180,
      total_cents: 1980,
      tip_allocation_method: 'proportional',
      allow_guest_items: true,
      auto_estimate_rates: false,
      estimated_tax_rate: 0,
      estimated_tip_rate: 10,
      created_at: '2026-12-11T18:00:00Z',
    },
    items: [],
    claims: [],
    participants: [
      { id: 'p1', bill_id: 'bill-1', user_id: 'user-1', display_name: 'Bea', role: 'host', is_paid: true, paid_at: '2026-12-11T19:00:00Z', joined_at: '2026-12-11T18:00:00Z' },
      { id: 'p2', bill_id: 'bill-1', user_id: null, display_name: 'Carlos', role: 'guest', is_paid: false, paid_at: null, joined_at: '2026-12-11T18:05:00Z' },
    ],
    activities: [],
    summary: {
      bill: {
        id: 'bill-1',
        restaurant_name: 'Pupusería Doña Rosa',
        currency: 'USD',
        subtotal_cents: 1800,
        tax_cents: 0,
        service_charge_cents: 0,
        discount_cents: 0,
        tip_cents: 180,
        total_cents: 1980,
      },
      participants: [
        { participant_id: 'p1', display_name: 'Bea', item_subtotal_cents: 1000, tip_cents: 100, rounding_cents: 0, total_cents: 1100 },
        { participant_id: 'p2', display_name: 'Carlos', item_subtotal_cents: 800, tip_cents: 80, rounding_cents: 0, total_cents: 880 },
      ],
      items: [],
      checks: {
        balanced: true,
        unclaimed_units: 0,
        overclaimed_units: 0,
        items_total_difference_cents: 0,
        components_difference_cents: 0,
        participant_total_cents: 1980,
        rounding_cents: 0,
        difference_cents: 0,
      },
    },
  }

  it('produces clean, emoji-free Spanish and English WhatsApp summaries', () => {
    const es = buildWhatsAppSummary(sampleData, 'es')
    const en = buildWhatsAppSummary(sampleData, 'en')
    const emojiRe = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u

    expect(es).toContain('*Pupusería Doña Rosa*')
    expect(es).toContain('Bea: *$11.00* [Pagado]')
    expect(es).toContain('Carlos: *$8.80*')
    expect(es).toContain('Transferencia BAC 1234')
    expect(es).toContain('Cuenta cuadrada con Split la Cuenta')
    expect(emojiRe.test(es)).toBe(false)

    expect(en).toContain('Bea: *$11.00* [Paid]')
    expect(en).toContain('Reconciled with Split la Cuenta')
    expect(emojiRe.test(en)).toBe(false)
  })
})

describe('country detection and regional profiles', () => {
  it('detects country from IANA timezone across Central America, LATAM, US, and Europe', () => {
    expect(detectRegion('America/El_Salvador', [])).toBe('SV')
    expect(detectRegion('America/Guatemala', [])).toBe('GT')
    expect(detectRegion('America/Costa_Rica', [])).toBe('CR')
    expect(detectRegion('America/Bogota', [])).toBe('CO')
    expect(detectRegion('America/Mexico_City', [])).toBe('MX')
    expect(detectRegion('America/Argentina/Cordoba', [])).toBe('AR')
    expect(detectRegion('Europe/Madrid', [])).toBe('EU')
    expect(detectRegion('America/Los_Angeles', [])).toBe('US')
  })

  it('falls back to browser locale subtags and defaults cleanly to SV', () => {
    expect(detectRegion('UTC', ['es-CR'])).toBe('CR')
    expect(detectRegion('UTC', ['es-GT'])).toBe('GT')
    expect(detectRegion('UTC', ['es-CO'])).toBe('CO')
    expect(detectRegion('UTC', ['fr'])).toBe('SV')
  })

  it('maps currencies and profiles to local currency and examples', () => {
    expect(getRegionProfile('GT').currency).toBe('GTQ')
    expect(getRegionProfile('CR').paymentNotePlaceholderEs).toContain('SINPE')
    expect(getRegionProfile('CO').paymentNotePlaceholderEs).toContain('Nequi')
    expect(regionForCurrency('GTQ', 'SV')).toBe('GT')
    expect(regionForCurrency('USD', 'PA')).toBe('PA')
  })
})

describe('live table estimator and personal budget', () => {
  it('estimates shared dessert or dish cost with live percentage tax and tip rates', () => {
    const result = estimateWhatIf({
      itemPriceCents: 900,
      splitCount: 3,
      currentPersonTotalCents: 1450,
      participantCount: 4,
      bill: {
        subtotal_cents: 3000,
        tax_cents: 0,
        service_charge_cents: 0,
        tip_cents: 300,
        tip_allocation_method: 'proportional',
        auto_estimate_rates: true,
        estimated_tax_rate: 13,
        estimated_tip_rate: 10,
      },
    })
    expect(result.baseShareCents).toBe(300)
    expect(result.extraTaxCents).toBe(39)
    expect(result.extraTipCents).toBe(30)
    expect(result.totalDeltaCents).toBe(369)
    expect(result.projectedPersonTotalCents).toBe(1819)
    expect(result.effectiveTaxPercent).toBe(13)
    expect(result.effectiveTipPercent).toBe(10)
  })

  it('infers effective rates from existing bill totals when auto_estimate_rates is off', () => {
    const result = estimateWhatIf({
      itemPriceCents: 2000,
      splitCount: 2,
      currentPersonTotalCents: 1100,
      participantCount: 2,
      bill: {
        subtotal_cents: 2000,
        tax_cents: 0,
        service_charge_cents: 0,
        tip_cents: 200,
        tip_allocation_method: 'proportional',
        auto_estimate_rates: false,
        estimated_tax_rate: 0,
        estimated_tip_rate: 10,
      },
    })
    expect(result.baseShareCents).toBe(1000)
    expect(result.extraTipCents).toBe(100)
    expect(result.projectedPersonTotalCents).toBe(2200)
  })

  it('classifies personal budget status cleanly for current and projected spend', () => {
    const ok = computeBudgetStatus(1200, 2000, 300)
    expect(ok.remainingCents).toBe(800)
    expect(ok.projectedRemainingCents).toBe(500)
    expect(ok.state).toBe('ok')
    expect(ok.projectedState).toBe('ok')

    const over = computeBudgetStatus(1750, 2000, 400)
    expect(over.state).toBe('tight')
    expect(over.projectedState).toBe('over')
    expect(over.projectedRemainingCents).toBe(-150)
  })
})
