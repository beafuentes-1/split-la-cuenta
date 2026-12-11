export function formatMoney(cents: number, currency = 'USD', locale = 'es-US') {
  return new Intl.NumberFormat(locale, {
    style: 'currency',
    currency,
    minimumFractionDigits: 2,
  }).format((Number(cents) || 0) / 100)
}

export function toCents(input: string | number): number {
  const value = typeof input === 'number' ? input : Number.parseFloat(input.replace(',', '.'))
  return Number.isFinite(value) ? Math.round(value * 100) : 0
}

export function fromCents(cents: number): string {
  return ((Number(cents) || 0) / 100).toFixed(2)
}

export function quantityLabel(quantity: number, locale: 'es' | 'en') {
  return new Intl.NumberFormat(locale === 'es' ? 'es-US' : 'en-US', { maximumFractionDigits: 3 }).format(quantity)
}
