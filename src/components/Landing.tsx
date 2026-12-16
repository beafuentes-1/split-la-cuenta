import { type FormEvent, useEffect, useState } from 'react'
import type { User } from '@supabase/supabase-js'
import {
  BarChart3,
  Check,
  ChevronRight,
  CircleAlert,
  FileScan,
  Link2,
  LoaderCircle,
  Mail,
  ShieldCheck,
  Sparkles,
  Trash2,
  Users,
  WalletCards,
} from 'lucide-react'
import { CURRENCIES } from '../lib/currencies'
import { readableError } from '../lib/dishes'
import { text } from '../lib/i18n'
import { formatMoney } from '../lib/money'
import {
  getRegionProfile,
  REGION_PROFILES,
  type RegionCode,
  regionForCurrency,
} from '../lib/regions'
import { ensureAnonymousUser, isSupabaseConfigured, isTurnstileConfigured, requireSupabase, supabase } from '../lib/supabase'
import type { Group, GroupAnalyticsRow, Locale, RecentBill, Theme, Toast } from '../lib/types'
import { Brand, InfoCard, LanguageToggle, ThemeToggle, ToastMessage } from './Chrome'
import { DishIcon } from './Icons'
import { TurnstileWidget } from './TurnstileWidget'

export function Landing({
  locale,
  setLocale,
  region,
  detectedRegion,
  setRegion,
  theme,
  onToggleTheme,
  user,
  notice,
  onCreated,
  onOpenBill,
}: {
  locale: Locale
  setLocale: (value: Locale) => void
  region: RegionCode
  detectedRegion: RegionCode
  setRegion: (value: RegionCode) => void
  theme: Theme
  onToggleTheme: () => void
  user: User | null
  notice?: string | null
  onCreated: (id: string, activeUser: User) => void
  onOpenBill: (id: string) => void
}) {
  const t = text(locale)
  const moneyLocale = locale === 'es' ? 'es-US' : 'en-US'
  const profile = getRegionProfile(region)
  const [restaurant, setRestaurant] = useState('')
  const [name, setName] = useState('')
  const [currency, setCurrency] = useState(() => profile.currency)
  const [startMode, setStartMode] = useState<'receipt' | 'live'>('receipt')
  const [selectedGroupId, setSelectedGroupId] = useState<string>('none')
  const [newGroupName, setNewGroupName] = useState('')
  const [saving, setSaving] = useState(false)
  const [toast, setToast] = useState<Toast>(null)
  const [recentBills, setRecentBills] = useState<RecentBill[]>([])
  const [groups, setGroups] = useState<Group[]>([])
  const [analytics, setAnalytics] = useState<GroupAnalyticsRow[]>([])
  const [showAnalytics, setShowAnalytics] = useState(false)
  const [showBackup, setShowBackup] = useState(false)
  const [backupEmail, setBackupEmail] = useState('')
  const [backupSaving, setBackupSaving] = useState(false)
  const [backupToast, setBackupToast] = useState<Toast>(null)
  const [honeypot, setHoneypot] = useState('')
  const [captchaToken, setCaptchaToken] = useState('')
  const [captchaReset, setCaptchaReset] = useState(0)

  const needsCaptcha = isTurnstileConfigured && !user

  useEffect(() => {
    const client = supabase
    if (!client || !user) return
    let active = true
    void Promise.all([
      client
        .from('bills')
        .select('id, restaurant_name, currency, total_cents, created_at, status, host_id, group_id, receipt_path')
        .order('created_at', { ascending: false })
        .limit(8),
      client.from('groups').select('id, owner_id, name, created_at').order('created_at', { ascending: false }),
      client.from('group_spending_analytics').select('*').order('month', { ascending: false }).limit(24),
    ]).then(([billsRes, groupsRes, analyticsRes]) => {
      if (!active) return
      if (billsRes.data) setRecentBills(billsRes.data as RecentBill[])
      if (groupsRes.data) setGroups(groupsRes.data as Group[])
      if (analyticsRes.data) setAnalytics(analyticsRes.data as GroupAnalyticsRow[])
    })
    return () => {
      active = false
    }
  }, [user])

  const visibleBills = user ? recentBills : []
  const visibleGroups = user ? groups : []
  const visibleAnalytics = user ? analytics : []
  const groupNames = new Map(visibleGroups.map((g) => [g.id, g.name]))
  const groupCurrency = new Map<string, string>()
  for (const bill of visibleBills) {
    if (bill.group_id && !groupCurrency.has(bill.group_id)) {
      groupCurrency.set(bill.group_id, bill.currency)
    }
  }

  function handleRegionChange(nextRegion: RegionCode) {
    setRegion(nextRegion)
    setCurrency(getRegionProfile(nextRegion).currency)
  }

  function handleCurrencyChange(nextCurrency: string) {
    setCurrency(nextCurrency)
    setRegion(regionForCurrency(nextCurrency, detectedRegion))
  }

  async function deleteRecentBill(bill: RecentBill) {
    if (!window.confirm(t.confirmDeleteBill)) return
    try {
      const client = requireSupabase()
      if (bill.receipt_path) {
        await client.storage.from('receipts').remove([bill.receipt_path])
      }
      const { error } = await client.from('bills').delete().eq('id', bill.id)
      if (error) throw error
      setRecentBills((current) => current.filter((entry) => entry.id !== bill.id))
    } catch (error) {
      setToast({ tone: 'error', message: readableError(error, locale) })
    }
  }

  async function saveHistoryWithEmail(event: FormEvent) {
    event.preventDefault()
    const clean = backupEmail.trim()
    if (!clean) return
    setBackupSaving(true)
    setBackupToast(null)
    try {
      const { error } = await requireSupabase().auth.updateUser({ email: clean })
      if (error) throw error
      setBackupEmail('')
      setBackupToast({
        tone: 'success',
        message:
          locale === 'es'
            ? 'Te enviamos un enlace de confirmación a tu correo para guardar tu historial.'
            : 'We sent a confirmation link to your email to keep your history across devices.',
      })
    } catch (error) {
      setBackupToast({ tone: 'error', message: readableError(error, locale) })
    } finally {
      setBackupSaving(false)
    }
  }

  async function create(event: FormEvent) {
    event.preventDefault()
    if (!name.trim() || !isSupabaseConfigured) return
    if (honeypot.trim()) return
    if (needsCaptcha && !captchaToken) {
      setToast({
        tone: 'error',
        message:
          locale === 'es'
            ? 'Completa la verificación de seguridad para continuar.'
            : 'Please complete the security check to continue.',
      })
      return
    }
    setSaving(true)
    setToast(null)
    try {
      const client = requireSupabase()
      const activeUser = await ensureAnonymousUser(name.trim(), captchaToken || undefined)
      const { error: profileError } = await client
        .from('profiles')
        .update({ display_name: name.trim(), preferred_locale: locale })
        .eq('id', activeUser.id)
      if (profileError) throw profileError

      let groupId: string | null = null
      if (selectedGroupId && selectedGroupId !== 'none' && selectedGroupId !== 'new') {
        groupId = selectedGroupId
      } else if (newGroupName.trim()) {
        const { data: createdGroup, error: groupError } = await client
          .from('groups')
          .insert({ owner_id: activeUser.id, name: newGroupName.trim() })
          .select('id')
          .single()
        if (groupError) throw groupError
        groupId = createdGroup.id as string

        const { error: memberError } = await client
          .from('group_members')
          .insert({ group_id: groupId, user_id: activeUser.id, role: 'owner' })
        if (memberError) throw memberError
      }

      const { data: createdBill, error: billError } = await client
        .from('bills')
        .insert({
          host_id: activeUser.id,
          group_id: groupId,
          restaurant_name: restaurant.trim() || null,
          restaurant_normalized: restaurant.trim().toLowerCase() || null,
          currency,
          status: 'draft',
          allow_guest_items: true,
          auto_estimate_rates: startMode === 'live',
          estimated_tax_rate: 0,
          estimated_tip_rate: 10,
        })
        .select('id')
        .single()
      if (billError) throw billError

      const { error: participantError } = await client.from('bill_participants').insert({
        bill_id: createdBill.id,
        user_id: activeUser.id,
        display_name: name.trim(),
        role: 'host',
      })
      if (participantError) throw participantError

      onCreated(createdBill.id as string, activeUser)
    } catch (error) {
      setCaptchaReset((count) => count + 1)
      setToast({ tone: 'error', message: readableError(error, locale) })
    } finally {
      setSaving(false)
    }
  }

  return (
    <main className="landing-shell">
      <header className="landing-nav">
        <Brand />
        <div className="nav-controls">
          <ThemeToggle theme={theme} locale={locale} onToggle={onToggleTheme} />
          <LanguageToggle locale={locale} setLocale={setLocale} />
        </div>
      </header>

      <section className="hero-grid">
        <div className="hero-copy">
          <div className="eyebrow">
            <Sparkles size={15} />{' '}
            {locale === 'es' ? 'La sobremesa, sin calculadora' : 'Long dinners, zero awkward math'}
          </div>
          <h1>
            {locale === 'es' ? (
              <>
                Cuentas claras,
                <br />
                <span>amistades largas.</span>
              </>
            ) : (
              <>
                Clear bills,
                <br />
                <span>lasting friendships.</span>
              </>
            )}
          </h1>
          <p>
            {locale === 'es'
              ? 'Sube el recibo, comparte un enlace y cada persona reclama lo suyo. Con cálculos que todos pueden revisar.'
              : 'Upload the receipt, share one link, and everyone claims their items. With calculations everyone can review.'}
          </p>
          <div className="trust-row">
            <span>
              <ShieldCheck size={17} /> {locale === 'es' ? 'Cálculos verificables' : 'Verifiable math'}
            </span>
            <span>
              <Users size={17} /> {locale === 'es' ? 'Sin registro' : 'No sign-up'}
            </span>
            <span>
              <Sparkles size={17} /> {locale === 'es' ? 'En vivo para toda la mesa' : 'Live for the whole table'}
            </span>
          </div>

          <div className="hero-ticket">
            <div className="hero-ticket-head">
              <div className="hero-ticket-location">
                <span>{locale === 'es' ? 'MESA 04 ·' : 'TABLE 04 ·'}</span>
                <select
                  className="region-inline-select"
                  value={region}
                  onChange={(e) => handleRegionChange(e.target.value as RegionCode)}
                  aria-label={locale === 'es' ? 'País de ejemplos y moneda' : 'Country for examples and currency'}
                >
                  {Object.values(REGION_PROFILES).map((item) => (
                    <option key={item.code} value={item.code}>
                      {locale === 'es' ? item.labelEs : item.labelEn}
                    </option>
                  ))}
                </select>
              </div>
              <span className="hero-ticket-stamp">
                <Check size={11} /> {locale === 'es' ? 'Cuadrada' : 'Balanced'}
              </span>
            </div>
            <div className="hero-ticket-lines">
              {profile.ticketItems.map((item) => (
                <div className="hero-ticket-line" key={item.nameEs}>
                  <div className="hero-ticket-item">
                    <span className={`hero-ticket-icon dish-badge ${item.category}`}>
                      <DishIcon category={item.category} size={16} />
                    </span>
                    <div>
                      <strong>{locale === 'es' ? item.nameEs : item.nameEn}</strong>
                      <span>{locale === 'es' ? item.metaEs : item.metaEn}</span>
                    </div>
                  </div>
                  <span className="hero-ticket-price">
                    {formatMoney(item.priceCents, profile.currency, moneyLocale)}
                  </span>
                </div>
              ))}
            </div>
            <div className="hero-ticket-foot">
              <span>{locale === 'es' ? '0¢ de diferencia' : '0¢ difference'}</span>
              <span>{locale === 'es' ? 'Propina + impuestos listos' : 'Tax + tip settled'}</span>
            </div>
          </div>

          {visibleBills.length > 0 && (
            <div className="recent-bills">
              <div className="recent-bills-head">
                <span className="section-kicker">
                  {locale === 'es' ? 'Tus cuentas recientes' : 'Your recent bills'}
                </span>
                <div className="recent-bills-actions">
                  {visibleGroups.length > 0 && (
                    <button
                      type="button"
                      className="analytics-toggle"
                      onClick={() => setShowAnalytics((open) => !open)}
                    >
                      <BarChart3 size={13} /> {t.groupAnalytics}
                    </button>
                  )}
                  {user?.is_anonymous && (
                    <button
                      type="button"
                      className="analytics-toggle"
                      onClick={() => setShowBackup((open) => !open)}
                    >
                      <Mail size={13} /> {locale === 'es' ? 'Guardar historial' : 'Save history'}
                    </button>
                  )}
                </div>
              </div>

              {showBackup && user?.is_anonymous && (
                <form className="save-history-card" onSubmit={saveHistoryWithEmail}>
                  <p>
                    {locale === 'es'
                      ? 'Opcional: vincula tu correo para no perder tus cuentas ni grupos si cambias de dispositivo.'
                      : 'Optional: link your email so your bills and groups stay saved across devices.'}
                  </p>
                  <div className="save-history-row">
                    <input
                      type="email"
                      required
                      value={backupEmail}
                      onChange={(e) => setBackupEmail(e.target.value)}
                      placeholder={locale === 'es' ? 'tu@correo.com' : 'you@email.com'}
                    />
                    <button type="submit" className="small-button" disabled={backupSaving}>
                      {backupSaving ? <LoaderCircle className="spin" size={14} /> : <Check size={14} />}
                      {locale === 'es' ? 'Vincular' : 'Link'}
                    </button>
                  </div>
                  {backupToast && <ToastMessage toast={backupToast} onDismiss={() => setBackupToast(null)} />}
                </form>
              )}

              {showAnalytics && (
                <div className="analytics-card">
                  {visibleAnalytics.length === 0 ? (
                    <p className="muted">
                      {locale === 'es'
                        ? 'Aún no hay cuentas abiertas o pagadas en tus grupos.'
                        : 'No open or settled bills in your groups yet.'}
                    </p>
                  ) : (
                    <div className="analytics-grid">
                      {visibleAnalytics.map((row) => (
                        <div className="analytics-row" key={`${row.group_id}-${row.month}`}>
                          <div>
                            <strong>{groupNames.get(row.group_id) ?? (locale === 'es' ? 'Grupo' : 'Group')}</strong>
                            <span>
                              {new Intl.DateTimeFormat(moneyLocale, { month: 'short', year: 'numeric' }).format(
                                new Date(row.month),
                              )}{' '}
                              · {row.bill_count} {row.bill_count === 1 ? (locale === 'es' ? 'cuenta' : 'bill') : (locale === 'es' ? 'cuentas' : 'bills')}
                            </span>
                          </div>
                          <div className="analytics-metrics tabular">
                            <strong>
                              {formatMoney(row.total_spend_cents, groupCurrency.get(row.group_id) ?? 'USD', moneyLocale)}
                            </strong>
                            <span>
                              {locale === 'es' ? 'Prom.' : 'Avg.'}{' '}
                              {formatMoney(row.average_bill_cents, groupCurrency.get(row.group_id) ?? 'USD', moneyLocale)}
                              {row.average_tip_percent != null ? ` · ${row.average_tip_percent}% tip` : ''}
                            </span>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              <div className="recent-bills-list">
                {visibleBills.map((bill) => (
                  <div className="recent-bill-wrap" key={bill.id}>
                    <button
                      type="button"
                      className="recent-bill-row"
                      onClick={() => onOpenBill(bill.id)}
                    >
                      <div>
                        <strong>
                          {bill.restaurant_name || (locale === 'es' ? 'Cuenta sin nombre' : 'Untitled bill')}
                          {bill.status === 'settled' && (
                            <span className="status-pill settled">{t.settledBadge}</span>
                          )}
                        </strong>
                        <span>
                          {new Intl.DateTimeFormat(moneyLocale, { dateStyle: 'medium' }).format(
                            new Date(bill.created_at),
                          )}
                          {bill.group_id && groupNames.get(bill.group_id)
                            ? ` · ${groupNames.get(bill.group_id)}`
                            : ''}
                        </span>
                      </div>
                      <span className="recent-bill-right">
                        {formatMoney(bill.total_cents, bill.currency, moneyLocale)}
                        <ChevronRight size={15} />
                      </span>
                    </button>
                    {user && bill.host_id === user.id && (
                      <button
                        type="button"
                        className="recent-bill-delete"
                        onClick={() => void deleteRecentBill(bill)}
                        aria-label={t.deleteBill}
                        title={t.deleteBill}
                      >
                        <Trash2 size={14} />
                      </button>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        <div className="start-card">
          <div className="start-card-heading">
            <span className="step">01</span>
            <div>
              <h2>{t.createBill}</h2>
              <p>{locale === 'es' ? 'Tú tienes el control' : 'You are in control'}</p>
            </div>
          </div>
          {!isSupabaseConfigured && (
            <div className="setup-notice">
              <CircleAlert size={18} />
              <div>
                <strong>{t.setupTitle}</strong>
                <p>{t.setupDescription}</p>
              </div>
            </div>
          )}
          {notice && <ToastMessage toast={{ tone: 'error', message: notice }} />}
          <div className="mode-toggle" role="tablist" aria-label={locale === 'es' ? 'Tipo de mesa' : 'Table mode'}>
            <button
              type="button"
              role="tab"
              aria-selected={startMode === 'receipt'}
              className={startMode === 'receipt' ? 'active' : ''}
              onClick={() => setStartMode('receipt')}
            >
              {locale === 'es' ? 'Dividir recibo' : 'Split receipt'}
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={startMode === 'live'}
              className={startMode === 'live' ? 'active' : ''}
              onClick={() => setStartMode('live')}
            >
              {locale === 'es' ? 'Mesa en curso' : 'Live table'}
            </button>
          </div>
          {startMode === 'live' && (
            <p className="mode-toggle-hint">
              {locale === 'es'
                ? 'Ideal mientras ordenan: todos pueden agregar sus platos, estimar propina en vivo y probar postres antes de pedir.'
                : 'Great while ordering: everyone adds their dishes, estimates tip live, and previews desserts before ordering.'}
            </p>
          )}
          <form className="create-form" onSubmit={create}>
            <label>
              {t.restaurant}
              <input
                value={restaurant}
                onChange={(e) => setRestaurant(e.target.value)}
                placeholder={locale === 'es' ? profile.restaurantPlaceholderEs : profile.restaurantPlaceholderEn}
                maxLength={100}
              />
            </label>
            <label>
              {t.yourName}
              <input
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder={t.namePlaceholder}
                maxLength={60}
              />
            </label>
            <div className="form-pair">
              <label>
                {t.currency}
                <select value={currency} onChange={(e) => handleCurrencyChange(e.target.value)}>
                  {CURRENCIES.map((item) => (
                    <option key={item.code} value={item.code}>
                      {item.code} ({item.symbol}) — {locale === 'es' ? item.nameEs : item.nameEn}
                    </option>
                  ))}
                </select>
              </label>
              {visibleGroups.length > 0 ? (
                <label>
                  {t.optionalGroup}
                  <select value={selectedGroupId} onChange={(e) => setSelectedGroupId(e.target.value)}>
                    <option value="none">{t.noGroup}</option>
                    {visibleGroups.map((g) => (
                      <option key={g.id} value={g.id}>
                        {g.name}
                      </option>
                    ))}
                    <option value="new">+ {t.newGroup}</option>
                  </select>
                </label>
              ) : (
                <label>
                  {t.optionalGroup}
                  <input
                    value={newGroupName}
                    onChange={(e) => setNewGroupName(e.target.value)}
                    placeholder={locale === 'es' ? profile.groupPlaceholderEs : profile.groupPlaceholderEn}
                    maxLength={80}
                  />
                </label>
              )}
            </div>
            {visibleGroups.length > 0 && selectedGroupId === 'new' && (
              <label>
                {t.newGroup}
                <input
                  value={newGroupName}
                  onChange={(e) => setNewGroupName(e.target.value)}
                  placeholder={locale === 'es' ? profile.groupPlaceholderEs : profile.groupPlaceholderEn}
                  maxLength={80}
                />
              </label>
            )}
            <div className="hp-field" aria-hidden="true">
              <label>
                Website
                <input
                  tabIndex={-1}
                  autoComplete="off"
                  value={honeypot}
                  onChange={(e) => setHoneypot(e.target.value)}
                />
              </label>
            </div>
            {needsCaptcha && (
              <TurnstileWidget
                theme={theme}
                locale={locale}
                resetSignal={captchaReset}
                onToken={setCaptchaToken}
              />
            )}
            {toast && <ToastMessage toast={toast} />}
            <button className="primary-button" disabled={saving || !isSupabaseConfigured || (needsCaptcha && !captchaToken)}>
              {saving ? <LoaderCircle className="spin" size={18} /> : <WalletCards size={18} />}
              {t.start}
              <ChevronRight size={18} />
            </button>
          </form>
        </div>
      </section>

      <section className="how-it-works">
        <InfoCard
          number="1"
          icon={<FileScan size={22} />}
          title={locale === 'es' ? 'Lee el recibo' : 'Read the receipt'}
          body={
            locale === 'es'
              ? 'AI extrae platos y totales para que los revises.'
              : 'AI extracts items and totals for you to review.'
          }
        />
        <InfoCard
          number="2"
          icon={<Link2 size={22} />}
          title={locale === 'es' ? 'Comparte' : 'Share'}
          body={
            locale === 'es'
              ? 'Envía un enlace o código QR privado.'
              : 'Send a private link or QR code.'
          }
        />
        <InfoCard
          number="3"
          icon={<ShieldCheck size={22} />}
          title={locale === 'es' ? 'Cuadra' : 'Reconcile'}
          body={
            locale === 'es'
              ? 'Todos ven una cuenta justa, en tiempo real.'
              : 'Everyone sees a fair bill in real time.'
          }
        />
      </section>

      <footer className="landing-footer">
        <span>
          {locale === 'es'
            ? 'Split la Cuenta · Hecho para sobremesas sin dramas.'
            : 'Split la Cuenta · Made for relaxed dinners, minus the math.'}
        </span>
        <span>{locale === 'es' ? 'Cuentas claras, amistades largas.' : 'Clear bills, lasting friendships.'}</span>
      </footer>
    </main>
  )
}
