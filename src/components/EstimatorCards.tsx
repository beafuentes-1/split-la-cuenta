import { type FormEvent, useMemo, useState } from 'react'
import {
  Calculator,
  Check,
  ChevronRight,
  Link2,
  LoaderCircle,
  Lock,
  Minus,
  Plus,
  SlidersHorizontal,
  Sparkles,
  Users,
  Wallet,
  X,
} from 'lucide-react'
import { computeBudgetStatus, estimateWhatIf } from '../lib/estimator'
import { formatMoney, fromCents, toCents } from '../lib/money'
import type { BillData, Locale, Participant } from '../lib/types'

const TIP_RATE_PRESETS = [0, 10, 15, 20] as const
const TAX_RATE_PRESETS = [0, 10, 13, 15] as const

export function LiveTableBar({
  data,
  isHost,
  locale,
  saving,
  onUpdateSettings,
  onOpenShare,
}: {
  data: BillData
  isHost: boolean
  locale: Locale
  saving: boolean
  onUpdateSettings: (patch: {
    allow_guest_items?: boolean
    auto_estimate_rates?: boolean
    estimated_tax_rate?: number
    estimated_tip_rate?: number
  }) => Promise<void>
  onOpenShare: () => void
}) {
  const [expanded, setExpanded] = useState(
    () => isHost && data.bill.auto_estimate_rates && data.items.length === 0,
  )

  if (data.bill.status === 'settled') return null

  const { allow_guest_items, auto_estimate_rates, estimated_tax_rate, estimated_tip_rate } = data.bill

  const summaryBits: string[] = []
  if (auto_estimate_rates) {
    summaryBits.push(
      locale === 'es'
        ? `Propina ${Number(estimated_tip_rate)}%`
        : `Tip ${Number(estimated_tip_rate)}%`,
    )
    if (Number(estimated_tax_rate) > 0) {
      summaryBits.push(
        locale === 'es'
          ? `Imp. ${Number(estimated_tax_rate)}%`
          : `Tax ${Number(estimated_tax_rate)}%`,
      )
    }
  }
  if (allow_guest_items) {
    summaryBits.push(locale === 'es' ? 'Todos pueden agregar platos' : 'Guests can add items')
  }

  return (
    <section className="live-table-card">
      <div className="live-table-head">
        <div className="live-table-title">
          <span className="live-table-icon">
            <SlidersHorizontal size={16} />
          </span>
          <div>
            <strong>
              {auto_estimate_rates
                ? locale === 'es'
                  ? 'Mesa en curso (estimado en vivo)'
                  : 'Live table (auto-estimate on)'
                : locale === 'es'
                  ? 'Estimado de mesa'
                  : 'Table estimate'}
            </strong>
            <span>
              {summaryBits.length > 0
                ? summaryBits.join(' · ')
                : locale === 'es'
                  ? 'Activa porcentajes estimados mientras ordenan.'
                  : 'Turn on live percentage estimates while ordering.'}
            </span>
          </div>
        </div>

        <div className="live-table-actions">
          {isHost && data.participants.length === 1 && (
            <button type="button" className="small-button" onClick={onOpenShare}>
              <Link2 size={14} />
              {locale === 'es' ? 'Invitar' : 'Invite'}
            </button>
          )}
          {isHost && (
            <button
              type="button"
              className="analytics-toggle"
              onClick={() => setExpanded((open) => !open)}
              aria-expanded={expanded}
            >
              {expanded ? (locale === 'es' ? 'Ocultar' : 'Hide') : locale === 'es' ? 'Configurar' : 'Configure'}
              <ChevronRight size={13} className={`inline-chevron ${expanded ? 'rotated' : ''}`} />
            </button>
          )}
        </div>
      </div>

      {isHost && expanded && (
        <div className="live-table-controls">
          <label className="live-switch">
            <input
              type="checkbox"
              disabled={saving}
              checked={allow_guest_items}
              onChange={(e) => void onUpdateSettings({ allow_guest_items: e.target.checked })}
            />
            <span>
              <strong>
                {locale === 'es'
                  ? 'Permitir que invitados agreguen platos'
                  : 'Allow guests to add items'}
              </strong>
              <small>
                {locale === 'es'
                  ? 'Cada persona puede sumar lo que va pidiendo y quitar sus propios platos.'
                  : 'Everyone can add what they order and remove their own items.'}
              </small>
            </span>
          </label>

          <label className="live-switch">
            <input
              type="checkbox"
              disabled={saving}
              checked={auto_estimate_rates}
              onChange={(e) => void onUpdateSettings({ auto_estimate_rates: e.target.checked })}
            />
            <span>
              <strong>
                {locale === 'es'
                  ? 'Calcular propina e impuesto automáticamente (%)'
                  : 'Auto-calculate estimated tip & tax (%)'}
              </strong>
              <small>
                {locale === 'es'
                  ? 'Se recalcula cada vez que agregan un plato. Al subir el recibo final se reemplaza por los montos reales.'
                  : 'Recalculates whenever items change. Uploading the final receipt switches back to printed amounts.'}
              </small>
            </span>
          </label>

          {auto_estimate_rates && (
            <div className="live-rate-rows">
              <div className="live-rate-row">
                <span>{locale === 'es' ? 'Propina est.:' : 'Est. tip:'}</span>
                <div className="tip-preset-buttons">
                  {TIP_RATE_PRESETS.map((rate) => (
                    <button
                      type="button"
                      key={rate}
                      disabled={saving}
                      className={Number(estimated_tip_rate) === rate ? 'active' : ''}
                      onClick={() => void onUpdateSettings({ auto_estimate_rates: true, estimated_tip_rate: rate })}
                    >
                      {rate}%
                    </button>
                  ))}
                </div>
              </div>
              <div className="live-rate-row">
                <span>{locale === 'es' ? 'Impuesto est.:' : 'Est. tax:'}</span>
                <div className="tip-preset-buttons">
                  {TAX_RATE_PRESETS.map((rate) => (
                    <button
                      type="button"
                      key={rate}
                      disabled={saving}
                      className={Number(estimated_tax_rate) === rate ? 'active' : ''}
                      onClick={() => void onUpdateSettings({ auto_estimate_rates: true, estimated_tax_rate: rate })}
                    >
                      {rate}%
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}
        </div>
      )}
    </section>
  )
}

export function WhatIfSimulatorCard({
  data,
  currentParticipant,
  canAddItems,
  locale,
  budgetCents,
  onAddToBill,
}: {
  data: BillData
  currentParticipant?: Participant
  canAddItems: boolean
  locale: Locale
  budgetCents: number | null
  onAddToBill: (name: string, priceCents: number, claimantIds: string[]) => Promise<void>
}) {
  const moneyLocale = locale === 'es' ? 'es-US' : 'en-US'
  const [open, setOpen] = useState(false)
  const [dishName, setDishName] = useState('')
  const [price, setPrice] = useState('')
  const [selectedIds, setSelectedIds] = useState<string[] | null>(null)
  const [soloSplitCount, setSoloSplitCount] = useState(2)
  const [adding, setAdding] = useState(false)

  const participantIds = useMemo(() => data.participants.map((p) => p.id), [data.participants])
  const effectiveSelectedIds = useMemo(() => {
    if (selectedIds === null) return participantIds
    const valid = selectedIds.filter((id) => participantIds.includes(id))
    return valid.length > 0 ? valid : participantIds
  }, [selectedIds, participantIds])

  const mySummary = currentParticipant
    ? data.summary.participants.find((entry) => entry.participant_id === currentParticipant.id)
    : undefined
  const currentMyTotalCents = mySummary?.total_cents ?? 0

  const priceCents = toCents(price)
  const hasMultiplePeople = data.participants.length > 1
  const splitCount = hasMultiplePeople ? effectiveSelectedIds.length : soloSplitCount

  const estimate = useMemo(
    () =>
      estimateWhatIf({
        itemPriceCents: priceCents,
        splitCount,
        currentPersonTotalCents: currentMyTotalCents,
        participantCount: hasMultiplePeople ? data.participants.length : soloSplitCount,
        bill: data.bill,
      }),
    [priceCents, splitCount, currentMyTotalCents, hasMultiplePeople, data.participants.length, soloSplitCount, data.bill],
  )

  const includesMe =
    !hasMultiplePeople || !currentParticipant || effectiveSelectedIds.includes(currentParticipant.id)
  const myDeltaCents = includesMe ? estimate.totalDeltaCents : 0
  const budgetProjection =
    budgetCents && budgetCents > 0
      ? computeBudgetStatus(currentMyTotalCents, budgetCents, myDeltaCents)
      : null

  const quickIdeas =
    locale === 'es'
      ? ['Postre para compartir', 'Entrada al centro', 'Ronda de bebidas']
      : ['Shared dessert', 'Table starter', 'Round of drinks']

  function togglePerson(id: string) {
    setSelectedIds((current) => {
      const base = current ?? participantIds
      if (base.includes(id)) {
        const next = base.filter((entry) => entry !== id)
        return next.length > 0 ? next : base
      }
      return [...base, id]
    })
  }

  async function commitToBill() {
    if (priceCents <= 0 || !canAddItems || adding) return
    setAdding(true)
    try {
      const label =
        dishName.trim() || (locale === 'es' ? 'Plato compartido' : 'Shared item')
      const claimants = hasMultiplePeople
        ? effectiveSelectedIds
        : currentParticipant
          ? [currentParticipant.id]
          : []
      await onAddToBill(label, priceCents, claimants)
      setDishName('')
      setPrice('')
      setSelectedIds(null)
    } finally {
      setAdding(false)
    }
  }

  return (
    <section className="simulator-card">
      <button
        type="button"
        className="adjustment-trigger"
        onClick={() => setOpen((value) => !value)}
        aria-expanded={open}
      >
        <div className="simulator-trigger-copy">
          <span className="simulator-orb">
            <Calculator size={16} />
          </span>
          <div>
            <span className="section-kicker">
              {locale === 'es' ? 'Simulador' : 'Estimator'}
            </span>
            <strong>
              {locale === 'es' ? '¿Y si pedimos…?' : 'What if we order…?'}
            </strong>
          </div>
        </div>
        <ChevronRight size={18} className={open ? 'rotated' : ''} />
      </button>

      {open && (
        <div className="simulator-body">
          <p className="simulator-hint">
            {locale === 'es'
              ? 'Prueba un postre o plato compartido antes de ordenarlo. No cambia la cuenta hasta que tú decidas.'
              : 'Test a dessert or shared dish before ordering. Nothing changes on the bill unless you add it.'}
          </p>

          <div className="prompt-chips">
            {quickIdeas.map((idea) => (
              <button type="button" key={idea} onClick={() => setDishName(idea)}>
                {idea}
              </button>
            ))}
          </div>

          <div className="simulator-inputs">
            <label>
              {locale === 'es' ? 'Plato o postre' : 'Dish or dessert'}
              <input
                value={dishName}
                maxLength={120}
                onChange={(e) => setDishName(e.target.value)}
                placeholder={locale === 'es' ? 'Ej. Tres leches' : 'e.g. Cheesecake'}
              />
            </label>
            <label>
              {locale === 'es' ? 'Precio' : 'Price'}
              <input
                type="number"
                inputMode="decimal"
                min="0"
                step="0.01"
                value={price}
                onChange={(e) => setPrice(e.target.value)}
                placeholder="0.00"
              />
            </label>
          </div>

          <div className="simulator-split-box">
            <div className="split-picker-head">
              <span>
                <Users size={12} />{' '}
                {locale === 'es' ? '¿Entre quiénes?' : 'Split among'}
              </span>
              {hasMultiplePeople ? (
                <div className="split-picker-quick">
                  <button type="button" onClick={() => setSelectedIds(participantIds)}>
                    {locale === 'es' ? 'Todos' : 'Everyone'}
                  </button>
                  {currentParticipant && (
                    <button type="button" onClick={() => setSelectedIds([currentParticipant.id])}>
                      {locale === 'es' ? 'Solo yo' : 'Only me'}
                    </button>
                  )}
                </div>
              ) : (
                <div className="solo-stepper">
                  <button
                    type="button"
                    disabled={soloSplitCount <= 1}
                    onClick={() => setSoloSplitCount((n) => Math.max(1, n - 1))}
                    aria-label={locale === 'es' ? 'Menos personas' : 'Fewer people'}
                  >
                    <Minus size={13} />
                  </button>
                  <span>
                    {soloSplitCount}{' '}
                    {soloSplitCount === 1
                      ? locale === 'es'
                        ? 'persona'
                        : 'person'
                      : locale === 'es'
                        ? 'personas'
                        : 'people'}
                  </span>
                  <button
                    type="button"
                    disabled={soloSplitCount >= 20}
                    onClick={() => setSoloSplitCount((n) => Math.min(20, n + 1))}
                    aria-label={locale === 'es' ? 'Más personas' : 'More people'}
                  >
                    <Plus size={13} />
                  </button>
                </div>
              )}
            </div>

            {hasMultiplePeople && (
              <div className="split-picker-chips">
                {data.participants.map((person) => {
                  const selected = effectiveSelectedIds.includes(person.id)
                  return (
                    <button
                      type="button"
                      key={person.id}
                      className={`split-person-chip ${selected ? 'selected' : ''}`}
                      onClick={() => togglePerson(person.id)}
                      aria-pressed={selected}
                    >
                      {selected && <Check size={12} />}
                      {person.display_name}
                    </button>
                  )
                })}
              </div>
            )}
          </div>

          {priceCents > 0 && (
            <div className="simulator-result tabular">
              <div className="simulator-result-row">
                <span>
                  {locale === 'es'
                    ? `Por persona (entre ${splitCount})`
                    : `Per person (${splitCount}-way)`}
                </span>
                <strong>{formatMoney(estimate.baseShareCents, data.bill.currency, moneyLocale)}</strong>
              </div>

              {(estimate.extraTaxCents > 0 || estimate.extraTipCents > 0) && (
                <div className="simulator-result-row">
                  <span>
                    {locale === 'es' ? 'Con propina / imp. est.' : 'With est. tip / tax'}
                    {' ('}
                    {[
                      estimate.effectiveTaxPercent > 0 ? `${estimate.effectiveTaxPercent}%` : '',
                      estimate.effectiveTipPercent > 0 ? `${estimate.effectiveTipPercent}%` : '',
                    ]
                      .filter(Boolean)
                      .join(' + ')}
                    {')'}
                  </span>
                  <strong>+{formatMoney(estimate.totalDeltaCents, data.bill.currency, moneyLocale)}</strong>
                </div>
              )}

              {currentParticipant && includesMe && (
                <div className="simulator-result-total">
                  <span>{locale === 'es' ? 'Tu nuevo total estimado' : 'Your new est. total'}</span>
                  <strong>
                    {formatMoney(currentMyTotalCents, data.bill.currency, moneyLocale)} →{' '}
                    {formatMoney(estimate.projectedPersonTotalCents, data.bill.currency, moneyLocale)}
                  </strong>
                </div>
              )}

              {budgetProjection && includesMe && (
                <div className={`budget-fit-note ${budgetProjection.projectedState}`}>
                  <Sparkles size={13} />
                  <span>
                    {budgetProjection.projectedRemainingCents >= 0
                      ? locale === 'es'
                        ? `Cabe en tu presupuesto (te quedarían ${formatMoney(budgetProjection.projectedRemainingCents, data.bill.currency, moneyLocale)}).`
                        : `Fits your budget (${formatMoney(budgetProjection.projectedRemainingCents, data.bill.currency, moneyLocale)} left).`
                      : locale === 'es'
                        ? `Te pasarías de tu presupuesto por ${formatMoney(Math.abs(budgetProjection.projectedRemainingCents), data.bill.currency, moneyLocale)}.`
                        : `Over your budget by ${formatMoney(Math.abs(budgetProjection.projectedRemainingCents), data.bill.currency, moneyLocale)}.`}
                  </span>
                </div>
              )}

              {canAddItems && (
                <button
                  type="button"
                  className="small-button simulator-commit-button"
                  disabled={adding}
                  onClick={() => void commitToBill()}
                >
                  {adding ? <LoaderCircle className="spin" size={14} /> : <Plus size={14} />}
                  {locale === 'es' ? 'Sí lo pedimos — agregar a la cuenta' : 'Order it — add to bill'}
                </button>
              )}
            </div>
          )}
        </div>
      )}
    </section>
  )
}

export function PersonalBudgetCard({
  currency,
  locale,
  currentTotalCents,
  budgetCents,
  onSaveBudget,
}: {
  currency: string
  locale: Locale
  currentTotalCents: number
  budgetCents: number | null
  onSaveBudget: (nextCents: number | null) => void
}) {
  const moneyLocale = locale === 'es' ? 'es-US' : 'en-US'
  const [editing, setEditing] = useState(false)
  const [draft, setDraft] = useState(() => (budgetCents ? fromCents(budgetCents) : ''))

  const status = budgetCents && budgetCents > 0 ? computeBudgetStatus(currentTotalCents, budgetCents) : null

  function submit(event: FormEvent) {
    event.preventDefault()
    const cents = toCents(draft)
    onSaveBudget(cents > 0 ? cents : null)
    setEditing(false)
  }

  return (
    <section className="budget-card">
      <div className="budget-head">
        <div className="budget-title">
          <Wallet size={15} />
          <strong>{locale === 'es' ? 'Mi presupuesto' : 'My budget'}</strong>
          <span className="private-pill">
            <Lock size={10} /> {locale === 'es' ? 'Solo tú' : 'Private'}
          </span>
        </div>
        {status && !editing && (
          <div className="budget-head-actions">
            <button
              type="button"
              className="text-button compact-text-button"
              onClick={() => {
                setDraft(fromCents(status.budgetCents))
                setEditing(true)
              }}
            >
              {locale === 'es' ? 'Editar' : 'Edit'}
            </button>
            <button
              type="button"
              className="item-delete-button"
              onClick={() => {
                onSaveBudget(null)
                setDraft('')
                setEditing(false)
              }}
              aria-label={locale === 'es' ? 'Quitar presupuesto' : 'Clear budget'}
            >
              <X size={13} />
            </button>
          </div>
        )}
      </div>

      {!status && !editing ? (
        <div className="budget-empty">
          <p>
            {locale === 'es'
              ? 'Define un tope personal para ver cuánto te queda mientras ordenan.'
              : 'Set a private spending cap to see how much room you have left.'}
          </p>
          <button
            type="button"
            className="small-button"
            onClick={() => {
              setDraft('')
              setEditing(true)
            }}
          >
            <Plus size={14} /> {locale === 'es' ? 'Fijar tope' : 'Set cap'}
          </button>
        </div>
      ) : editing ? (
        <form className="budget-form" onSubmit={submit}>
          <input
            autoFocus
            type="number"
            inputMode="decimal"
            min="0"
            step="0.01"
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            placeholder={locale === 'es' ? 'Ej. 20.00' : 'e.g. 25.00'}
            aria-label={locale === 'es' ? 'Monto de presupuesto' : 'Budget amount'}
          />
          <button type="submit" className="small-button">
            <Check size={14} /> {locale === 'es' ? 'Guardar' : 'Save'}
          </button>
          <button
            type="button"
            className="item-delete-button"
            onClick={() => setEditing(false)}
            aria-label={locale === 'es' ? 'Cancelar' : 'Cancel'}
          >
            <X size={14} />
          </button>
        </form>
      ) : status ? (
        <div className="budget-progress-wrap tabular">
          <div className="budget-numbers">
            <span>
              {locale === 'es' ? 'Llevas' : 'Spent'}{' '}
              <strong>{formatMoney(currentTotalCents, currency, moneyLocale)}</strong>{' '}
              {locale === 'es' ? 'de' : 'of'}{' '}
              {formatMoney(status.budgetCents, currency, moneyLocale)}
            </span>
            <strong className={`budget-remaining ${status.state}`}>
              {status.remainingCents >= 0
                ? locale === 'es'
                  ? `Quedan ${formatMoney(status.remainingCents, currency, moneyLocale)}`
                  : `${formatMoney(status.remainingCents, currency, moneyLocale)} left`
                : locale === 'es'
                  ? `Te pasaste ${formatMoney(Math.abs(status.remainingCents), currency, moneyLocale)}`
                  : `Over by ${formatMoney(Math.abs(status.remainingCents), currency, moneyLocale)}`}
            </strong>
          </div>
          <div className="budget-bar">
            <div className={`budget-bar-fill ${status.state}`} style={{ width: `${status.percentUsed}%` }} />
          </div>
        </div>
      ) : null}
    </section>
  )
}
