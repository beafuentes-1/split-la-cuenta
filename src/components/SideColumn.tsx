import { type FormEvent, useState } from 'react'
import {
  Bot,
  Check,
  CheckCircle2,
  ChevronRight,
  CircleAlert,
  LoaderCircle,
  ShieldCheck,
  Sparkles,
  Trash2,
} from 'lucide-react'
import { readableError, relativeTime, resolveFunctionError } from '../lib/dishes'
import { text } from '../lib/i18n'
import { formatMoney, fromCents, quantityLabel, toCents } from '../lib/money'
import { getRegionProfile, type RegionCode } from '../lib/regions'
import { requireSupabase } from '../lib/supabase'
import type { ActivityEvent, Bill, BillSummary, Locale } from '../lib/types'

const TIP_PRESETS = [0, 10, 15, 20] as const

export function FairnessCard({
  summary,
  bill,
  isHost,
  locale,
  onToggleSettled,
}: {
  summary: BillSummary
  bill: Bill
  isHost: boolean
  locale: Locale
  onToggleSettled: () => Promise<void>
}) {
  const t = text(locale)
  const moneyLocale = locale === 'es' ? 'es-US' : 'en-US'
  const c = summary.checks
  const isSettled = bill.status === 'settled'
  const notes = [
    summary.items.length === 0
      ? locale === 'es'
        ? 'Agrega al menos un plato o sube un recibo para comenzar.'
        : 'Add at least one item or upload a receipt to begin.'
      : '',
    Number(c.unclaimed_units) > 0
      ? locale === 'es'
        ? `Faltan ${quantityLabel(Number(c.unclaimed_units), locale)} unidades por asignar.`
        : `${quantityLabel(Number(c.unclaimed_units), locale)} units are unclaimed.`
      : '',
    Number(c.overclaimed_units) > 0
      ? locale === 'es'
        ? `Hay ${quantityLabel(Number(c.overclaimed_units), locale)} unidades reclamadas de más.`
        : `${quantityLabel(Number(c.overclaimed_units), locale)} units are overclaimed.`
      : '',
    c.items_total_difference_cents !== 0
      ? locale === 'es'
        ? 'El subtotal no coincide con los platos.'
        : 'The subtotal does not match the items.'
      : '',
    c.components_difference_cents !== 0
      ? locale === 'es'
        ? 'Los ajustes no coinciden con el total.'
        : 'Adjustments do not match the total.'
      : '',
    c.difference_cents !== 0
      ? locale === 'es'
        ? `Hay una diferencia de ${formatMoney(c.difference_cents, summary.bill.currency, moneyLocale)}.`
        : `There is a ${formatMoney(c.difference_cents, summary.bill.currency, moneyLocale)} difference.`
      : '',
  ].filter(Boolean)

  return (
    <section className={`fairness-card ${c.balanced ? 'balanced' : ''}`}>
      <div className="fairness-top">
        <span className="fairness-icon">
          {c.balanced ? <ShieldCheck size={21} /> : <CircleAlert size={21} />}
        </span>
        <div>
          <span className="section-kicker">
            {t.fairness} {isSettled ? `· ${t.settledBadge.toUpperCase()}` : ''}
          </span>
          <h2>{c.balanced ? t.balanced : t.notBalanced}</h2>
        </div>
      </div>
      <p>
        {c.balanced
          ? locale === 'es'
            ? 'Platos, impuestos, servicio, descuento y propina están distribuidos correctamente.'
            : 'Items, tax, service, discount, and tip are allocated correctly.'
          : notes[0]}
      </p>
      {notes.length > 1 && (
        <ul>
          {notes.slice(1).map((note) => (
            <li key={note}>{note}</li>
          ))}
        </ul>
      )}
      {isHost && (c.balanced || isSettled) && (
        <button type="button" className="settle-button" onClick={() => void onToggleSettled()}>
          <CheckCircle2 size={15} />
          {isSettled ? t.reopenBill : t.markSettled}
        </button>
      )}
      <div className="fairness-footer">
        <span>{locale === 'es' ? 'Cálculo determinista' : 'Deterministic calculation'}</span>
        <span>
          {c.rounding_cents ? (
            `${locale === 'es' ? 'Redondeo' : 'Rounding'}: ${formatMoney(c.rounding_cents, summary.bill.currency, moneyLocale)}`
          ) : (
            <Check size={15} />
          )}
        </span>
      </div>
    </section>
  )
}

function billToAdjustmentForm(bill: Bill) {
  return {
    restaurant: bill.restaurant_name ?? '',
    subtotal: fromCents(bill.subtotal_cents),
    tax: fromCents(bill.tax_cents),
    service: fromCents(bill.service_charge_cents),
    discount: fromCents(bill.discount_cents),
    tip: fromCents(bill.tip_cents),
    total: fromCents(bill.total_cents),
    method: bill.tip_allocation_method,
    paymentNote: bill.payment_note ?? '',
  }
}

export function AdjustmentsCard({
  bill,
  locale,
  region,
  onSaved,
  onDeleted,
  onError,
}: {
  bill: Bill
  locale: Locale
  region: RegionCode
  onSaved: () => Promise<void>
  onDeleted: () => void
  onError: (message: string) => void
}) {
  const t = text(locale)
  const regionProfile = getRegionProfile(region)
  const [open, setOpen] = useState(false)
  const [form, setForm] = useState(() => billToAdjustmentForm(bill))

  function toggleOpen() {
    if (!open) setForm(billToAdjustmentForm(bill))
    setOpen(!open)
  }

  function computeTotal(next: typeof form) {
    return Math.max(
      0,
      toCents(next.subtotal) +
        toCents(next.tax) +
        toCents(next.service) +
        toCents(next.tip) -
        toCents(next.discount),
    )
  }

  function updateField(field: 'subtotal' | 'tax' | 'service' | 'discount' | 'tip' | 'total', value: string) {
    setForm((current) => {
      const next = { ...current, [field]: value }
      if (field !== 'total') {
        next.total = fromCents(computeTotal(next))
      }
      return next
    })
  }

  function applyTipPreset(percent: number) {
    setForm((current) => {
      const subCents = toCents(current.subtotal)
      const tipCents = Math.round((subCents * percent) / 100)
      const next = { ...current, tip: fromCents(tipCents) }
      next.total = fromCents(computeTotal(next))
      return next
    })
  }

  async function save(event: FormEvent) {
    event.preventDefault()
    try {
      const cleanRestaurant = form.restaurant.trim()
      const { error } = await requireSupabase()
        .from('bills')
        .update({
          restaurant_name: cleanRestaurant || null,
          restaurant_normalized: cleanRestaurant ? cleanRestaurant.toLowerCase() : null,
          payment_note: form.paymentNote.trim() || null,
          subtotal_cents: toCents(form.subtotal),
          tax_cents: toCents(form.tax),
          service_charge_cents: toCents(form.service),
          discount_cents: toCents(form.discount),
          tip_cents: toCents(form.tip),
          total_cents: toCents(form.total),
          tip_allocation_method: form.method,
          auto_estimate_rates: false,
          status: bill.status === 'draft' ? 'open' : bill.status,
        })
        .eq('id', bill.id)
      if (error) throw error
      await onSaved()
      setOpen(false)
    } catch (error) {
      onError(readableError(error, locale))
    }
  }

  async function deleteBill() {
    if (!window.confirm(t.confirmDeleteBill)) return
    try {
      const client = requireSupabase()
      if (bill.receipt_path) {
        await client.storage.from('receipts').remove([bill.receipt_path])
      }
      const { error } = await client.from('bills').delete().eq('id', bill.id)
      if (error) throw error
      onDeleted()
    } catch (error) {
      onError(readableError(error, locale))
    }
  }

  return (
    <section className="adjustment-card">
      <button type="button" className="adjustment-trigger" onClick={toggleOpen}>
        <div>
          <span className="section-kicker">{locale === 'es' ? 'Anfitrión' : 'Host'}</span>
          <strong>{t.editBill}</strong>
        </div>
        <ChevronRight size={18} className={open ? 'rotated' : ''} />
      </button>
      {open && (
        <form className="adjustment-form" onSubmit={save}>
          <label className="span-2">
            {t.restaurant}
            <input
              maxLength={100}
              value={form.restaurant}
              placeholder={
                locale === 'es'
                  ? regionProfile.restaurantPlaceholderEs
                  : regionProfile.restaurantPlaceholderEn
              }
              onChange={(e) => setForm({ ...form, restaurant: e.target.value })}
            />
          </label>

          <div className="tip-presets span-2">
            <span>{locale === 'es' ? 'Propina rápida:' : 'Quick tip:'}</span>
            <div className="tip-preset-buttons">
              {TIP_PRESETS.map((pct) => (
                <button type="button" key={pct} onClick={() => applyTipPreset(pct)}>
                  {pct}%
                </button>
              ))}
            </div>
          </div>

          {(
            [
              ['subtotal', t.subtotal],
              ['tax', t.tax],
              ['service', t.service],
              ['discount', t.discount],
              ['tip', t.tip],
              ['total', t.total],
            ] as const
          ).map(([field, label]) => (
            <label key={field}>
              {label}
              <input
                type="number"
                min="0"
                step="0.01"
                value={form[field]}
                onChange={(e) => updateField(field, e.target.value)}
              />
            </label>
          ))}

          <label className="span-2">
            {locale === 'es' ? 'Método de propina' : 'Tip method'}
            <select
              value={form.method}
              onChange={(e) => setForm({ ...form, method: e.target.value as 'proportional' | 'equal' })}
            >
              <option value="proportional">{t.tipMethod}</option>
              <option value="equal">{t.equalTip}</option>
            </select>
          </label>

          <label className="span-2">
            {t.paymentNote}
            <input
              maxLength={160}
              value={form.paymentNote}
              placeholder={
                locale === 'es'
                  ? regionProfile.paymentNotePlaceholderEs
                  : regionProfile.paymentNotePlaceholderEn
              }
              onChange={(e) => setForm({ ...form, paymentNote: e.target.value })}
            />
          </label>

          <button className="small-button span-2">
            <Check size={16} />
            {t.save}
          </button>

          <button type="button" className="danger-outline-button span-2" onClick={() => void deleteBill()}>
            <Trash2 size={14} /> {t.deleteBill}
          </button>
        </form>
      )}
    </section>
  )
}

export function ActivityPanel({ activities, locale }: { activities: ActivityEvent[]; locale: Locale }) {
  const t = text(locale)
  return (
    <section className="panel activity-panel">
      <div className="panel-heading">
        <div>
          <span className="section-kicker">{t.activity}</span>
          <h2>{locale === 'es' ? 'En tiempo real' : 'Live updates'}</h2>
        </div>
        <span className="activity-dot" />
      </div>
      <div className="activity-list">
        {activities.length === 0 ? (
          <p className="muted">
            {locale === 'es' ? 'Los cambios aparecerán aquí.' : 'Changes will appear here.'}
          </p>
        ) : (
          activities.map((entry) => (
            <div className="activity-row" key={entry.id}>
              <span className={`activity-icon ${entry.kind}`}>
                <Sparkles size={13} />
              </span>
              <div>
                <p>{locale === 'es' ? entry.message_es : entry.message_en}</p>
                <time>{relativeTime(entry.created_at, locale)}</time>
              </div>
            </div>
          ))
        )}
      </div>
    </section>
  )
}

export function AssistantCard({ billId, locale }: { billId: string; locale: Locale }) {
  const t = text(locale)
  const [question, setQuestion] = useState('')
  const [messages, setMessages] = useState<Array<{ role: 'user' | 'assistant'; text: string }>>([])
  const [sending, setSending] = useState(false)

  async function ask(event: FormEvent) {
    event.preventDefault()
    const clean = question.trim()
    if (!clean || sending) return
    setMessages((all) => [...all, { role: 'user', text: clean }])
    setQuestion('')
    setSending(true)
    try {
      const { data, error } = await requireSupabase().functions.invoke('dining-assistant', {
        body: { billId, question: clean, locale },
      })
      if (error) throw await resolveFunctionError(error)
      setMessages((all) => [...all, { role: 'assistant', text: data?.answer ?? '—' }])
    } catch (cause) {
      const fallback = readableError(cause, locale)
      setMessages((all) => [
        ...all,
        {
          role: 'assistant',
          text:
            /OPENAI_API_KEY|límite|rate limit/i.test(fallback)
              ? fallback
              : locale === 'es'
                ? 'El asistente no está disponible ahora. Tus cálculos siguen visibles arriba.'
                : 'The assistant is unavailable. Your calculations are still visible above.',
        },
      ])
    } finally {
      setSending(false)
    }
  }

  const prompts =
    locale === 'es'
      ? ['¿Cuánto debo pagar?', '¿La cuenta ya está cuadrada?']
      : ['How much do I owe?', 'Is the bill balanced?']

  return (
    <section className="assistant-card">
      <div className="assistant-heading">
        <span>
          <Bot size={19} />
        </span>
        <div>
          <span className="section-kicker">AI</span>
          <h2>{t.assistant}</h2>
        </div>
      </div>
      {messages.length === 0 && (
        <>
          <p>
            {locale === 'es'
              ? 'Pregúntame sobre los cálculos de esta cuenta.'
              : 'Ask me about this bill’s calculations.'}
          </p>
          <div className="prompt-chips">
            {prompts.map((prompt) => (
              <button type="button" key={prompt} onClick={() => setQuestion(prompt)}>
                {prompt}
              </button>
            ))}
          </div>
        </>
      )}
      {messages.map((message, index) => (
        <div key={`${message.role}-${index}`} className={`chat-bubble ${message.role}`}>
          {message.text}
        </div>
      ))}
      {sending && (
        <div className="chat-bubble assistant">
          <LoaderCircle className="spin" size={15} />
        </div>
      )}
      <form onSubmit={ask}>
        <input
          value={question}
          onChange={(e) => setQuestion(e.target.value)}
          placeholder={t.assistantPlaceholder}
          maxLength={500}
        />
        <button className="send-button" disabled={sending} aria-label={t.send}>
          <ChevronRight size={18} />
        </button>
      </form>
      <small>{t.assistantDisclaimer}</small>
    </section>
  )
}
