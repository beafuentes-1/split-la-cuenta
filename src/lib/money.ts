const MAX_CENTS = 1_000_000_000 // 10M main units upper guard

export function formatMoney(cents: number, currency = 'USD', locale = 'es-US') {
  const safeCents = Number.isFinite(Number(cents)) ? Number(cents) : 0
  try {
    return new Intl.NumberFormat(locale, {
      style: 'currency',
      currency,
      minimumFractionDigits: 2,
    }).format(safeCents / 100)
  } catch {
    return `${currency} ${(safeCents / 100).toFixed(2)}`
  }
}

export function toCents(input: string | number): number {
  const value = typeof input === 'number' ? input : Number.parseFloat(input.replace(',', '.'))
  if (!Number.isFinite(value)) return 0
  const rounded = Math.round(value * 100)
  return Math.min(MAX_CENTS, Math.max(0, rounded))
}

export function fromCents(cents: number): string {
  const safe = Number.isFinite(Number(cents)) ? Number(cents) : 0
  return (safe / 100).toFixed(2)
}

export function quantityLabel(quantity: number, locale: 'es' | 'en') {
  const safe = Number.isFinite(Number(quantity)) ? Number(quantity) : 0
  return new Intl.NumberFormat(locale === 'es' ? 'es-US' : 'en-US', { maximumFractionDigits: 3 }).format(safe)
}
