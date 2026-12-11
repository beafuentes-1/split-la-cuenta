import { formatMoney } from './money'
import type { BillData, Locale } from './types'

export function buildWhatsAppSummary(data: BillData, locale: Locale): string {
  const moneyLocale = locale === 'es' ? 'es-US' : 'en-US'
  const title = data.bill.restaurant_name || (locale === 'es' ? 'Cuenta compartida' : 'Shared bill')
  const dateStr = new Intl.DateTimeFormat(moneyLocale, { dateStyle: 'medium' }).format(
    new Date(data.bill.created_at),
  )
  const totals = new Map(data.summary.participants.map((entry) => [entry.participant_id, entry]))

  const lines: string[] = [
    `*${title}* (${dateStr})`,
    `${locale === 'es' ? 'Total de la cuenta' : 'Bill total'}: *${formatMoney(data.bill.total_cents, data.bill.currency, moneyLocale)}*`,
    '',
    locale === 'es' ? '*Resumen por persona:*' : '*Per-person breakdown:*',
  ]

  for (const person of data.participants) {
    const summary = totals.get(person.id)
    const amount = formatMoney(summary?.total_cents ?? 0, data.bill.currency, moneyLocale)
    const paidMark = person.is_paid ? (locale === 'es' ? ' [Pagado]' : ' [Paid]') : ''
    lines.push(`- ${person.display_name}: *${amount}*${paidMark}`)
  }

  if (data.bill.payment_note?.trim()) {
    lines.push('')
    lines.push(`${locale === 'es' ? 'Datos de pago' : 'Payment details'}: ${data.bill.payment_note.trim()}`)
  }

  lines.push('')
  lines.push(
    data.summary.checks.balanced
      ? locale === 'es'
        ? 'Cuenta cuadrada con Split la Cuenta'
        : 'Reconciled with Split la Cuenta'
      : locale === 'es'
        ? 'Cuenta en revisión en Split la Cuenta'
        : 'Bill still being reconciled on Split la Cuenta',
  )

  return lines.join('\n')
}
