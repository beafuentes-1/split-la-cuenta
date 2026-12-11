import { type FormEvent, useMemo, useState } from 'react'
import {
  Check,
  Minus,
  Pencil,
  Plus,
  ReceiptText,
  Sparkles,
  Trash2,
  Users,
  X,
} from 'lucide-react'
import { EPS, getDishCategory, readableError } from '../lib/dishes'
import { text } from '../lib/i18n'
import { formatMoney, fromCents, quantityLabel, toCents } from '../lib/money'
import { requireSupabase } from '../lib/supabase'
import type { BillData, BillItem, Locale, Participant, ReceiptMemoryEntry } from '../lib/types'
import { DishIcon } from './Icons'

export function ItemsPanel({
  data,
  currentParticipant,
  activeParticipantId,
  setActiveParticipantId,
  isHost,
  locale,
  memoryOptIn,
  memoryItems,
  onToggleMemoryOptIn,
  onSaveMemoryItem,
  onClaim,
  onSplitEveryone,
  onRefresh,
  onError,
}: {
  data: BillData
  currentParticipant?: Participant
  activeParticipantId?: string
  setActiveParticipantId: (id: string) => void
  isHost: boolean
  locale: Locale
  memoryOptIn: boolean
  memoryItems: ReceiptMemoryEntry[]
  onToggleMemoryOptIn: (next: boolean) => Promise<void>
  onSaveMemoryItem: (name: string, cents: number) => Promise<void>
  onClaim: (item: BillItem, participantId: string, quantity: number) => Promise<void>
  onSplitEveryone: (item: BillItem) => Promise<void>
  onRefresh: () => Promise<void>
  onError: (message: string) => void
}) {
  const t = text(locale)
  const moneyLocale = locale === 'es' ? 'es-US' : 'en-US'
  const [adding, setAdding] = useState(false)
  const [draft, setDraft] = useState({ name: '', quantity: '1', price: '' })
  const [editingId, setEditingId] = useState<string | null>(null)
  const [editDraft, setEditDraft] = useState({ name: '', quantity: '1', price: '' })

  const participantById = useMemo(
    () => new Map(data.participants.map((p) => [p.id, p])),
    [data.participants],
  )

  const actingParticipantId = activeParticipantId ?? currentParticipant?.id
  const actingParticipant = actingParticipantId ? participantById.get(actingParticipantId) : currentParticipant

  const suggestions = useMemo(() => {
    if (!memoryOptIn || !adding || !draft.name.trim()) return []
    const needle = draft.name.trim().toLowerCase()
    const seen = new Set<string>()
    return memoryItems
      .filter((entry) => entry.item_normalized.includes(needle))
      .filter((entry) => {
        if (seen.has(entry.item_normalized)) return false
        seen.add(entry.item_normalized)
        return true
      })
      .slice(0, 4)
  }, [memoryOptIn, adding, draft.name, memoryItems])

  async function syncBillTotals(previousItemsTotal: number, nextItemsTotal: number) {
    if (data.bill.subtotal_cents !== previousItemsTotal) return
    const nextTotal = Math.max(
      0,
      nextItemsTotal +
        data.bill.tax_cents +
        data.bill.service_charge_cents +
        data.bill.tip_cents -
        data.bill.discount_cents,
    )
    const { error } = await requireSupabase()
      .from('bills')
      .update({
        subtotal_cents: nextItemsTotal,
        total_cents: nextTotal,
        status: nextItemsTotal > 0 ? 'open' : data.bill.status,
      })
      .eq('id', data.bill.id)
    if (error) throw error
  }

  async function add(event: FormEvent) {
    event.preventDefault()
    const cleanName = draft.name.trim()
    const qty = Number(draft.quantity)
    const cents = toCents(draft.price)
    if (!cleanName || !Number.isFinite(qty) || qty <= 0) return

    try {
      const previousItemsTotal = data.items.reduce((sum, entry) => sum + entry.line_total_cents, 0)
      const { error } = await requireSupabase().from('bill_items').insert({
        bill_id: data.bill.id,
        name: cleanName,
        normalized_name: cleanName.toLowerCase(),
        quantity: qty,
        line_total_cents: cents,
        position: data.items.length,
      })
      if (error) throw error

      await syncBillTotals(previousItemsTotal, previousItemsTotal + cents)
      if (memoryOptIn) {
        await onSaveMemoryItem(cleanName, Math.round(cents / qty))
      }
      setDraft({ name: '', quantity: '1', price: '' })
      setAdding(false)
      await onRefresh()
    } catch (error) {
      onError(readableError(error, locale))
    }
  }

  function startEdit(item: BillItem) {
    setEditingId(item.id)
    setEditDraft({
      name: item.name,
      quantity: String(item.quantity),
      price: fromCents(item.line_total_cents),
    })
  }

  async function saveEdit(event: FormEvent, item: BillItem) {
    event.preventDefault()
    const cleanName = editDraft.name.trim()
    const qty = Number(editDraft.quantity)
    const cents = toCents(editDraft.price)
    if (!cleanName || !Number.isFinite(qty) || qty <= 0) return

    try {
      const previousItemsTotal = data.items.reduce((sum, entry) => sum + entry.line_total_cents, 0)
      const { error } = await requireSupabase()
        .from('bill_items')
        .update({
          name: cleanName,
          normalized_name: cleanName.toLowerCase(),
          quantity: qty,
          line_total_cents: cents,
        })
        .eq('id', item.id)
      if (error) throw error

      const nextItemsTotal = previousItemsTotal - item.line_total_cents + cents
      await syncBillTotals(previousItemsTotal, nextItemsTotal)
      setEditingId(null)
      await onRefresh()
    } catch (error) {
      onError(readableError(error, locale))
    }
  }

  async function removeItem(item: BillItem) {
    try {
      const previousItemsTotal = data.items.reduce((sum, entry) => sum + entry.line_total_cents, 0)
      const { error } = await requireSupabase().from('bill_items').delete().eq('id', item.id)
      if (error) throw error
      await syncBillTotals(previousItemsTotal, Math.max(0, previousItemsTotal - item.line_total_cents))
      await onRefresh()
    } catch (error) {
      onError(readableError(error, locale))
    }
  }

  return (
    <section className="panel items-panel">
      <div className="panel-heading">
        <div>
          <span className="section-kicker">{t.items}</span>
          <h2>{locale === 'es' ? '¿Quién pidió qué?' : 'Who ordered what?'}</h2>
        </div>
        <div className="panel-heading-actions">
          {isHost && data.participants.length > 1 && actingParticipant && (
            <label className="acting-as-select">
              <span>{locale === 'es' ? 'Como:' : 'As:'}</span>
              <select
                value={actingParticipant.id}
                onChange={(e) => setActiveParticipantId(e.target.value)}
                aria-label={locale === 'es' ? 'Reclamar como participante' : 'Claim as participant'}
              >
                {data.participants.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.display_name}
                    {p.id === currentParticipant?.id ? ` (${t.you})` : p.user_id === null ? ` (${t.offlineGuest})` : ''}
                  </option>
                ))}
              </select>
            </label>
          )}
          {isHost && (
            <button type="button" className="small-button" onClick={() => setAdding(!adding)}>
              <Plus size={16} /> {t.addItem}
            </button>
          )}
        </div>
      </div>

      {data.items.length === 0 && !adding && (
        <div className="empty-state">
          <ReceiptText size={26} />
          <strong>{locale === 'es' ? 'Aún no hay platos' : 'No items yet'}</strong>
          <p>
            {isHost
              ? locale === 'es'
                ? 'Sube un recibo o agrega el primer plato.'
                : 'Upload a receipt or add the first item.'
              : locale === 'es'
                ? 'La persona anfitriona agregará los platos pronto.'
                : 'The host will add items soon.'}
          </p>
        </div>
      )}

      <div className="item-list">
        {data.items.map((item) => {
          const itemQty = Number(item.quantity)
          const claims = data.claims.filter((entry) => entry.item_id === item.id)
          const activeClaim = actingParticipant
            ? claims.find((entry) => entry.participant_id === actingParticipant.id)
            : undefined
          const used = claims.reduce((sum, entry) => sum + Number(entry.claimed_quantity), 0)
          const isOver = used > itemQty + EPS
          const isExact = Math.abs(used - itemQty) <= EPS
          const category = getDishCategory(item.name)
          const myQty = Number(activeClaim?.claimed_quantity ?? 0)
          const isEditing = editingId === item.id

          if (isEditing) {
            return (
              <form className="edit-item-inline" key={item.id} onSubmit={(e) => void saveEdit(e, item)}>
                <input
                  autoFocus
                  required
                  value={editDraft.name}
                  onChange={(e) => setEditDraft({ ...editDraft, name: e.target.value })}
                  aria-label={t.item}
                />
                <input
                  type="number"
                  min="0.001"
                  step="0.001"
                  required
                  value={editDraft.quantity}
                  onChange={(e) => setEditDraft({ ...editDraft, quantity: e.target.value })}
                  aria-label={t.quantity}
                />
                <input
                  type="number"
                  min="0"
                  step="0.01"
                  required
                  value={editDraft.price}
                  onChange={(e) => setEditDraft({ ...editDraft, price: e.target.value })}
                  aria-label={t.price}
                />
                <div className="edit-item-buttons">
                  <button type="submit" className="small-button" aria-label={t.save}>
                    <Check size={15} />
                  </button>
                  <button
                    type="button"
                    className="item-delete-button"
                    onClick={() => setEditingId(null)}
                    aria-label={t.cancel}
                  >
                    <X size={15} />
                  </button>
                </div>
              </form>
            )
          }

          return (
            <article className="item-row" key={item.id}>
              <div className="item-main">
                <span className={`item-icon dish-badge ${category}`} aria-hidden="true">
                  <DishIcon category={category} size={18} />
                </span>
                <div className="item-info">
                  <h3>{item.name}</h3>
                  <p>
                    {quantityLabel(itemQty, locale)} ×{' '}
                    {formatMoney(Math.round(item.line_total_cents / itemQty), data.bill.currency, moneyLocale)}
                  </p>
                  {claims.length > 0 && (
                    <div className="claimant-chips">
                      {claims.map((entry) => {
                        const person = participantById.get(entry.participant_id)
                        if (!person) return null
                        return (
                          <span
                            key={entry.id}
                            className={`claimant-chip ${entry.participant_id === actingParticipant?.id ? 'mine' : ''}`}
                          >
                            {person.display_name} · {quantityLabel(Number(entry.claimed_quantity), locale)}
                          </span>
                        )
                      })}
                    </div>
                  )}
                </div>
              </div>

              <div className="item-right">
                <strong>{formatMoney(item.line_total_cents, data.bill.currency, moneyLocale)}</strong>
                <span className={`allocation-status ${isOver ? 'danger' : isExact ? 'done' : ''}`}>
                  {isOver
                    ? t.overclaimed
                    : isExact
                      ? t.claimed
                      : `${quantityLabel(Math.max(0, itemQty - used), locale)} ${t.unclaimed.toLowerCase()}`}
                </span>
              </div>

              <div className="item-actions">
                {actingParticipant && (
                  <div className="claim-controls">
                    <button
                      type="button"
                      disabled={!activeClaim}
                      onClick={() =>
                        void onClaim(item, actingParticipant.id, Math.max(0, myQty - (myQty < 1 ? myQty : 1)))
                      }
                      aria-label={locale === 'es' ? 'Quitar uno' : 'Remove one'}
                    >
                      <Minus size={15} />
                    </button>
                    <span>{quantityLabel(myQty, locale)}</span>
                    <button
                      type="button"
                      onClick={() => void onClaim(item, actingParticipant.id, myQty + 1)}
                      aria-label={locale === 'es' ? 'Reclamar uno' : 'Claim one'}
                    >
                      <Plus size={15} />
                    </button>
                    <button
                      type="button"
                      className="half-button"
                      onClick={() => void onClaim(item, actingParticipant.id, myQty + 0.5)}
                      title={locale === 'es' ? 'Sumar media porción (+0.5)' : 'Add half share (+0.5)'}
                      aria-label={locale === 'es' ? 'Sumar media porción' : 'Add half share'}
                    >
                      +½
                    </button>
                    {isHost && data.participants.length > 1 && (
                      <button
                        type="button"
                        className="half-button"
                        onClick={() => void onSplitEveryone(item)}
                        title={t.splitEveryone}
                        aria-label={t.splitEveryone}
                      >
                        <Users size={12} />
                      </button>
                    )}
                  </div>
                )}
                {isHost && (
                  <>
                    <button
                      type="button"
                      className="item-edit-button"
                      onClick={() => startEdit(item)}
                      aria-label={`${t.editItem}: ${item.name}`}
                      title={t.editItem}
                    >
                      <Pencil size={13} />
                    </button>
                    <button
                      type="button"
                      className="item-delete-button"
                      onClick={() => void removeItem(item)}
                      aria-label={locale === 'es' ? `Eliminar ${item.name}` : `Delete ${item.name}`}
                    >
                      <Trash2 size={14} />
                    </button>
                  </>
                )}
              </div>
            </article>
          )
        })}
      </div>

      {adding && (
        <div className="add-item-wrap">
          <form className="add-item-form" onSubmit={add}>
            <label>
              {t.item}
              <input
                autoFocus
                required
                value={draft.name}
                onChange={(e) => setDraft({ ...draft, name: e.target.value })}
                placeholder={locale === 'es' ? 'Ej. Pupusa revuelta' : 'e.g. Pupusa revuelta'}
              />
            </label>
            <label>
              {t.quantity}
              <input
                type="number"
                min="0.001"
                step="0.001"
                required
                value={draft.quantity}
                onChange={(e) => setDraft({ ...draft, quantity: e.target.value })}
              />
            </label>
            <label>
              {t.price}
              <input
                type="number"
                min="0"
                step="0.01"
                required
                value={draft.price}
                onChange={(e) => setDraft({ ...draft, price: e.target.value })}
              />
            </label>
            <button className="small-button">
              <Check size={16} />
              {t.save}
            </button>
          </form>

          {suggestions.length > 0 && (
            <div className="memory-suggestions">
              <span>
                <Sparkles size={12} /> {locale === 'es' ? 'Precios recordados:' : 'Remembered prices:'}
              </span>
              {suggestions.map((entry) => (
                <button
                  type="button"
                  key={entry.id}
                  onClick={() => {
                    const qty = Math.max(1, Number(draft.quantity) || 1)
                    setDraft({
                      ...draft,
                      name: entry.item_normalized.replace(/^\w/, (c) => c.toUpperCase()),
                      price: fromCents(entry.observed_price_cents * qty),
                    })
                  }}
                >
                  {entry.item_normalized} · {formatMoney(entry.observed_price_cents, entry.currency, moneyLocale)}
                </button>
              ))}
            </div>
          )}

          {isHost && data.bill.restaurant_normalized && (
            <label className="memory-optin">
              <input
                type="checkbox"
                checked={memoryOptIn}
                onChange={(e) => void onToggleMemoryOptIn(e.target.checked)}
              />
              <span>
                <strong>{t.receiptMemoryToggle}</strong> — {t.receiptMemoryHint}
              </span>
            </label>
          )}
        </div>
      )}
    </section>
  )
}
