import { type FormEvent, useState } from 'react'
import {
  Check,
  ChevronDown,
  MessageCircle,
  Plus,
  Trash2,
  UserPlus,
  Users,
} from 'lucide-react'
import { readableError } from '../lib/dishes'
import { text } from '../lib/i18n'
import { formatMoney } from '../lib/money'
import { requireSupabase } from '../lib/supabase'
import type { BillData, Locale, Participant } from '../lib/types'

export function PeoplePanel({
  data,
  locale,
  me,
  isHost,
  onOpenWhatsApp,
  onRefresh,
  onError,
}: {
  data: BillData
  locale: Locale
  me?: Participant
  isHost: boolean
  onOpenWhatsApp: () => void
  onRefresh: () => Promise<void>
  onError: (message: string) => void
}) {
  const t = text(locale)
  const moneyLocale = locale === 'es' ? 'es-US' : 'en-US'
  const totals = new Map(data.summary.participants.map((person) => [person.participant_id, person]))
  const [expandedId, setExpandedId] = useState<string | null>(null)
  const [addingGuest, setAddingGuest] = useState(false)
  const [guestName, setGuestName] = useState('')
  const [savingGuest, setSavingGuest] = useState(false)

  async function addOfflineGuest(event: FormEvent) {
    event.preventDefault()
    const clean = guestName.trim()
    if (!clean) return
    setSavingGuest(true)
    try {
      const { error } = await requireSupabase().from('bill_participants').insert({
        bill_id: data.bill.id,
        user_id: null,
        display_name: clean,
        role: 'guest',
      })
      if (error) throw error
      setGuestName('')
      setAddingGuest(false)
      await onRefresh()
    } catch (error) {
      onError(readableError(error, locale))
    } finally {
      setSavingGuest(false)
    }
  }

  async function togglePaid(person: Participant) {
    try {
      const nextPaid = !person.is_paid
      const { error } = await requireSupabase()
        .from('bill_participants')
        .update({
          is_paid: nextPaid,
          paid_at: nextPaid ? new Date().toISOString() : null,
        })
        .eq('id', person.id)
      if (error) throw error
      await onRefresh()
    } catch (error) {
      onError(readableError(error, locale))
    }
  }

  async function removeOfflineGuest(person: Participant) {
    try {
      const { error } = await requireSupabase().from('bill_participants').delete().eq('id', person.id)
      if (error) throw error
      await onRefresh()
    } catch (error) {
      onError(readableError(error, locale))
    }
  }

  return (
    <section className="panel people-panel">
      <div className="panel-heading">
        <div>
          <span className="section-kicker">{t.people}</span>
          <h2>{locale === 'es' ? 'Resumen por persona' : 'Per-person summary'}</h2>
        </div>
        <div className="panel-heading-actions">
          <button type="button" className="small-button" onClick={onOpenWhatsApp}>
            <MessageCircle size={14} /> {t.shareSummary}
          </button>
          {isHost && (
            <button
              type="button"
              className="small-button"
              onClick={() => setAddingGuest((open) => !open)}
              title={t.addOfflineGuest}
            >
              <UserPlus size={14} /> {t.addOfflineGuest}
            </button>
          )}
          <span className="count-pill">
            <Users size={14} />
            {data.participants.length}
          </span>
        </div>
      </div>

      {addingGuest && isHost && (
        <form className="offline-guest-form" onSubmit={addOfflineGuest}>
          <input
            autoFocus
            required
            maxLength={60}
            value={guestName}
            onChange={(e) => setGuestName(e.target.value)}
            placeholder={t.offlineGuestPlaceholder}
          />
          <button type="submit" className="small-button" disabled={savingGuest}>
            <Plus size={14} /> {t.save}
          </button>
        </form>
      )}

      <div className="people-list">
        {data.participants.map((person) => {
          const breakdown = totals.get(person.id)
          const isExpanded = expandedId === person.id
          const isOffline = person.user_id === null

          return (
            <div className="person-block" key={person.id}>
              <div className="person-row">
                <span className="avatar">{person.display_name.slice(0, 1).toUpperCase()}</span>
                <button
                  type="button"
                  className="person-name-button"
                  onClick={() => setExpandedId(isExpanded ? null : person.id)}
                  aria-expanded={isExpanded}
                >
                  <div className="person-name">
                    <strong>
                      {person.display_name}
                      {person.id === me?.id && <small>{t.you}</small>}
                      {isOffline && <small className="offline-tag">{t.offlineGuest}</small>}
                    </strong>
                    <span>
                      {person.role === 'host'
                        ? locale === 'es'
                          ? 'Anfitrión/a'
                          : 'Host'
                        : locale === 'es'
                          ? 'Invitado/a'
                          : 'Guest'}{' '}
                      · {locale === 'es' ? 'Ver desglose' : 'View breakdown'}
                      <ChevronDown size={12} className={`inline-chevron ${isExpanded ? 'rotated' : ''}`} />
                    </span>
                  </div>
                </button>

                <div className="person-right">
                  {isHost ? (
                    <button
                      type="button"
                      className={`paid-pill ${person.is_paid ? 'is-paid' : ''}`}
                      onClick={() => void togglePaid(person)}
                      title={person.is_paid ? t.paid : t.pending}
                    >
                      {person.is_paid && <Check size={11} />}
                      {person.is_paid ? t.paid : t.pending}
                    </button>
                  ) : person.is_paid ? (
                    <span className="paid-pill is-paid">
                      <Check size={11} /> {t.paid}
                    </span>
                  ) : null}

                  <strong className="person-total">
                    {formatMoney(breakdown?.total_cents ?? 0, data.bill.currency, moneyLocale)}
                  </strong>

                  {isHost && isOffline && (
                    <button
                      type="button"
                      className="item-delete-button"
                      onClick={() => void removeOfflineGuest(person)}
                      aria-label={locale === 'es' ? `Quitar a ${person.display_name}` : `Remove ${person.display_name}`}
                    >
                      <Trash2 size={13} />
                    </button>
                  )}
                </div>
              </div>

              {isExpanded && breakdown && (
                <div className="person-breakdown tabular">
                  <div>
                    <span>{t.items}</span>
                    <strong>{formatMoney(breakdown.item_subtotal_cents, data.bill.currency, moneyLocale)}</strong>
                  </div>
                  {(breakdown.tax_cents ?? 0) !== 0 && (
                    <div>
                      <span>{t.tax}</span>
                      <strong>{formatMoney(breakdown.tax_cents ?? 0, data.bill.currency, moneyLocale)}</strong>
                    </div>
                  )}
                  {(breakdown.service_charge_cents ?? 0) !== 0 && (
                    <div>
                      <span>{t.service}</span>
                      <strong>{formatMoney(breakdown.service_charge_cents ?? 0, data.bill.currency, moneyLocale)}</strong>
                    </div>
                  )}
                  {(breakdown.discount_cents ?? 0) !== 0 && (
                    <div>
                      <span>{t.discount}</span>
                      <strong>-{formatMoney(breakdown.discount_cents ?? 0, data.bill.currency, moneyLocale)}</strong>
                    </div>
                  )}
                  {(breakdown.tip_cents ?? 0) !== 0 && (
                    <div>
                      <span>{t.tip}</span>
                      <strong>{formatMoney(breakdown.tip_cents ?? 0, data.bill.currency, moneyLocale)}</strong>
                    </div>
                  )}
                  {breakdown.rounding_cents !== 0 && (
                    <div>
                      <span>{locale === 'es' ? 'Ajuste redondeo' : 'Rounding adjustment'}</span>
                      <strong>{formatMoney(breakdown.rounding_cents, data.bill.currency, moneyLocale)}</strong>
                    </div>
                  )}
                  <div className="person-breakdown-total">
                    <span>{t.total}</span>
                    <strong>{formatMoney(breakdown.total_cents, data.bill.currency, moneyLocale)}</strong>
                  </div>
                </div>
              )}
            </div>
          )
        })}
      </div>
    </section>
  )
}
