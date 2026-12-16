import { type ChangeEvent, useCallback, useEffect, useRef, useState } from 'react'
import type { User } from '@supabase/supabase-js'
import {
  ArrowLeft,
  Camera,
  CircleAlert,
  FileScan,
  Image as ImageIcon,
  Link2,
  LoaderCircle,
  ScanLine,
} from 'lucide-react'
import { EPS, readableError, resolveFunctionError } from '../lib/dishes'
import { text } from '../lib/i18n'
import { prepareReceiptImage } from '../lib/image'
import { formatMoney } from '../lib/money'
import { type RegionCode, regionForCurrency } from '../lib/regions'
import { computeEvenShares } from '../lib/split'
import { requireSupabase, supabase } from '../lib/supabase'
import type {
  ActivityEvent,
  Bill,
  BillData,
  BillItem,
  BillSummary,
  Claim,
  Locale,
  Participant,
  ReceiptExtraction,
  ReceiptMemoryEntry,
  Theme,
  Toast,
} from '../lib/types'
import { Brand, LanguageToggle, ThemeToggle, ToastMessage } from './Chrome'
import { LiveTableBar, PersonalBudgetCard, WhatIfSimulatorCard } from './EstimatorCards'
import { ItemsPanel } from './ItemsPanel'
import { ReceiptReviewModal, ReceiptViewerModal, ShareModal, WhatsAppSummaryModal } from './Modals'
import { PeoplePanel } from './PeoplePanel'
import { ActivityPanel, AdjustmentsCard, AssistantCard, FairnessCard } from './SideColumn'

export function Workspace({
  billId,
  user,
  locale,
  setLocale,
  region,
  theme,
  onToggleTheme,
  onBack,
}: {
  billId: string
  user: User
  locale: Locale
  setLocale: (value: Locale) => void
  region: RegionCode
  theme: Theme
  onToggleTheme: () => void
  onBack: () => void
}) {
  const t = text(locale)
  const moneyLocale = locale === 'es' ? 'es-US' : 'en-US'
  const [data, setData] = useState<BillData | null>(null)
  const [loading, setLoading] = useState(true)
  const [loadFailed, setLoadFailed] = useState(false)
  const [toast, setToast] = useState<Toast>(null)
  const [inviteUrl, setInviteUrl] = useState('')
  const [issuingInvite, setIssuingInvite] = useState(false)
  const [sharing, setSharing] = useState(false)
  const [showWhatsApp, setShowWhatsApp] = useState(false)
  const [scanning, setScanning] = useState(false)
  const [reviewing, setReviewing] = useState(false)
  const [extraction, setExtraction] = useState<ReceiptExtraction | null>(null)
  const [receiptPreviewUrl, setReceiptPreviewUrl] = useState<string | null>(null)
  const [activeParticipantId, setActiveParticipantId] = useState<string | undefined>(undefined)
  const [memoryOptIn, setMemoryOptIn] = useState(false)
  const [memoryItems, setMemoryItems] = useState<ReceiptMemoryEntry[]>([])
  const [savingTableSettings, setSavingTableSettings] = useState(false)
  const [budgetCents, setBudgetCents] = useState<number | null>(() => {
    try {
      const saved = localStorage.getItem(`split-la-cuenta-budget:${billId}`)
      if (!saved) return null
      const parsed = Number(saved)
      return Number.isFinite(parsed) && parsed > 0 ? Math.round(parsed) : null
    } catch {
      return null
    }
  })
  const fileRef = useRef<HTMLInputElement>(null)
  const cameraRef = useRef<HTMLInputElement>(null)
  const reloadTimerRef = useRef<number | null>(null)
  const itemIdsRef = useRef<Set<string>>(new Set())

  const load = useCallback(async () => {
    try {
      const client = requireSupabase()
      const { data: bill, error: billError } = await client.from('bills').select('*').eq('id', billId).single()
      if (billError) throw billError

      const [itemsResult, peopleResult, activityResult, summaryResult] = await Promise.all([
        client.from('bill_items').select('*').eq('bill_id', billId).order('position'),
        client.from('bill_participants').select('*').eq('bill_id', billId).order('joined_at'),
        client
          .from('activity_events')
          .select('*')
          .eq('bill_id', billId)
          .order('created_at', { ascending: false })
          .limit(30),
        client.rpc('get_bill_summary', { p_bill_id: billId }),
      ])
      if (itemsResult.error || peopleResult.error || activityResult.error || summaryResult.error) {
        throw itemsResult.error ?? peopleResult.error ?? activityResult.error ?? summaryResult.error
      }

      const ids = (itemsResult.data ?? []).map((item) => item.id as string)
      itemIdsRef.current = new Set(ids)
      const claimsResult = ids.length
        ? await client.from('item_claims').select('*').in('item_id', ids)
        : { data: [], error: null }
      if (claimsResult.error) throw claimsResult.error

      setData({
        bill: bill as Bill,
        items: (itemsResult.data ?? []) as BillItem[],
        claims: (claimsResult.data ?? []) as Claim[],
        participants: (peopleResult.data ?? []) as Participant[],
        activities: (activityResult.data ?? []) as ActivityEvent[],
        summary: summaryResult.data as BillSummary,
      })
      setLoadFailed(false)
    } catch (error) {
      setToast({ tone: 'error', message: readableError(error, locale) })
      setLoadFailed(true)
    } finally {
      setLoading(false)
    }
  }, [billId, locale])

  const scheduleReload = useCallback(() => {
    if (reloadTimerRef.current !== null) window.clearTimeout(reloadTimerRef.current)
    reloadTimerRef.current = window.setTimeout(() => {
      reloadTimerRef.current = null
      void load()
    }, 180)
  }, [load])

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void load()
    }, 0)
    return () => window.clearTimeout(timer)
  }, [load])

  // Load receipt memory opt-in and restaurant price history
  const restaurantNormalized = data?.bill.restaurant_normalized ?? null
  useEffect(() => {
    const client = supabase
    if (!client) return
    let active = true
    void client
      .from('profiles')
      .select('receipt_memory_opt_in')
      .eq('id', user.id)
      .maybeSingle()
      .then(({ data: profile }) => {
        if (!active) return
        const enabled = Boolean(profile?.receipt_memory_opt_in)
        setMemoryOptIn(enabled)
        if (!enabled || !restaurantNormalized) {
          setMemoryItems([])
          return
        }
        void client
          .from('receipt_memory')
          .select('id, restaurant_normalized, item_normalized, observed_price_cents, currency, observed_at')
          .eq('owner_id', user.id)
          .eq('restaurant_normalized', restaurantNormalized)
          .order('observed_at', { ascending: false })
          .limit(30)
          .then(({ data: rows }) => {
            if (active && rows) setMemoryItems(rows as ReceiptMemoryEntry[])
          })
      })
    return () => {
      active = false
    }
  }, [user.id, restaurantNormalized])

  // Realtime subscriptions including direct item_claims with debounced reload
  useEffect(() => {
    const client = supabase
    if (!client) return
    const channel = client
      .channel(`bill:${billId}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'bills', filter: `id=eq.${billId}` }, scheduleReload)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'bill_items', filter: `bill_id=eq.${billId}` },
        scheduleReload,
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'bill_participants', filter: `bill_id=eq.${billId}` },
        scheduleReload,
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'item_claims' },
        (payload) => {
          const newItemId = (payload.new as { item_id?: string } | null)?.item_id
          const oldItemId = (payload.old as { item_id?: string } | null)?.item_id
          if ((newItemId && itemIdsRef.current.has(newItemId)) || (oldItemId && itemIdsRef.current.has(oldItemId))) {
            scheduleReload()
          }
        },
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'activity_events', filter: `bill_id=eq.${billId}` },
        scheduleReload,
      )
      .subscribe()

    return () => {
      if (reloadTimerRef.current !== null) window.clearTimeout(reloadTimerRef.current)
      void client.removeChannel(channel)
    }
  }, [billId, scheduleReload])

  // Optimistic claiming
  async function claim(item: BillItem, participantId: string, quantity: number) {
    const prevClaims = data?.claims ?? []
    const existing = prevClaims.find((entry) => entry.item_id === item.id && entry.participant_id === participantId)
    const roundedQty = Number(quantity.toFixed(3))

    setData((current) => {
      if (!current) return current
      let nextClaims: Claim[]
      if (roundedQty <= EPS) {
        nextClaims = current.claims.filter((entry) => !(entry.item_id === item.id && entry.participant_id === participantId))
      } else if (existing) {
        nextClaims = current.claims.map((entry) =>
          entry.id === existing.id ? { ...entry, claimed_quantity: roundedQty } : entry,
        )
      } else {
        nextClaims = [
          ...current.claims,
          { id: `optimistic-${item.id}-${participantId}`, item_id: item.id, participant_id: participantId, claimed_quantity: roundedQty },
        ]
      }
      return { ...current, claims: nextClaims }
    })

    try {
      const client = requireSupabase()
      if (roundedQty <= EPS) {
        const { error } = await client
          .from('item_claims')
          .delete()
          .eq('item_id', item.id)
          .eq('participant_id', participantId)
        if (error) throw error
      } else {
        const { error } = await client
          .from('item_claims')
          .upsert(
            { item_id: item.id, participant_id: participantId, claimed_quantity: roundedQty },
            { onConflict: 'item_id,participant_id' },
          )
        if (error) throw error
      }
      await load()
    } catch (error) {
      setData((current) => (current ? { ...current, claims: prevClaims } : current))
      setToast({ tone: 'error', message: readableError(error, locale) })
    }
  }

  async function splitAmong(item: BillItem, selectedIds: string[]) {
    if (!data) return
    const shares = computeEvenShares(Number(item.quantity), selectedIds)
    if (shares.length === 0) return
    const selectedSet = new Set(shares.map((s) => s.participantId))
    const unselectedExisting = data.claims
      .filter((c) => c.item_id === item.id && !selectedSet.has(c.participant_id))
      .map((c) => c.participant_id)

    try {
      const client = requireSupabase()
      if (unselectedExisting.length > 0) {
        const { error: deleteError } = await client
          .from('item_claims')
          .delete()
          .eq('item_id', item.id)
          .in('participant_id', unselectedExisting)
        if (deleteError) throw deleteError
      }
      const rows = shares.map((share) => ({
        item_id: item.id,
        participant_id: share.participantId,
        claimed_quantity: share.quantity,
      }))
      const { error } = await client
        .from('item_claims')
        .upsert(rows, { onConflict: 'item_id,participant_id' })
      if (error) throw error
      await load()
    } catch (error) {
      setToast({ tone: 'error', message: readableError(error, locale) })
    }
  }

  async function toggleMemoryOptIn(next: boolean) {
    setMemoryOptIn(next)
    try {
      const { error } = await requireSupabase()
        .from('profiles')
        .update({ receipt_memory_opt_in: next })
        .eq('id', user.id)
      if (error) throw error
      if (!next) setMemoryItems([])
    } catch (error) {
      setMemoryOptIn(!next)
      setToast({ tone: 'error', message: readableError(error, locale) })
    }
  }

  async function saveMemoryItem(name: string, unitCents: number) {
    if (!data?.bill.restaurant_normalized) return
    const { data: inserted } = await requireSupabase()
      .from('receipt_memory')
      .insert({
        owner_id: user.id,
        bill_id: billId,
        restaurant_normalized: data.bill.restaurant_normalized,
        item_normalized: name.trim().toLowerCase(),
        observed_price_cents: Math.max(0, unitCents),
        currency: data.bill.currency,
      })
      .select('id, restaurant_normalized, item_normalized, observed_price_cents, currency, observed_at')
      .single()
    if (inserted) {
      setMemoryItems((current) => [inserted as ReceiptMemoryEntry, ...current])
    }
  }

  function saveBudget(nextCents: number | null) {
    setBudgetCents(nextCents)
    try {
      const key = `split-la-cuenta-budget:${billId}`
      if (nextCents && nextCents > 0) {
        localStorage.setItem(key, String(nextCents))
      } else {
        localStorage.removeItem(key)
      }
    } catch {
      // Ignore storage errors in private contexts
    }
  }

  async function updateLiveTableSettings(patch: {
    allow_guest_items?: boolean
    auto_estimate_rates?: boolean
    estimated_tax_rate?: number
    estimated_tip_rate?: number
  }) {
    if (!data || savingTableSettings) return
    setSavingTableSettings(true)
    try {
      const nextAuto = patch.auto_estimate_rates ?? data.bill.auto_estimate_rates
      const nextTaxRate = patch.estimated_tax_rate ?? Number(data.bill.estimated_tax_rate || 0)
      const nextTipRate = patch.estimated_tip_rate ?? Number(data.bill.estimated_tip_rate || 0)
      const itemsSubtotal = data.items.reduce((sum, entry) => sum + entry.line_total_cents, 0)
      const baseSubtotal = nextAuto ? itemsSubtotal : data.bill.subtotal_cents
      const nextTax = nextAuto ? Math.round((baseSubtotal * nextTaxRate) / 100) : data.bill.tax_cents
      const nextTip = nextAuto ? Math.round((baseSubtotal * nextTipRate) / 100) : data.bill.tip_cents
      const nextTotal = Math.max(
        0,
        baseSubtotal + nextTax + data.bill.service_charge_cents + nextTip - data.bill.discount_cents,
      )

      const { error } = await requireSupabase()
        .from('bills')
        .update({
          allow_guest_items: patch.allow_guest_items ?? data.bill.allow_guest_items,
          auto_estimate_rates: nextAuto,
          estimated_tax_rate: nextTaxRate,
          estimated_tip_rate: nextTipRate,
          ...(nextAuto
            ? {
                subtotal_cents: baseSubtotal,
                tax_cents: nextTax,
                tip_cents: nextTip,
                total_cents: nextTotal,
              }
            : {}),
        })
        .eq('id', billId)
      if (error) throw error
      await load()
    } catch (error) {
      setToast({ tone: 'error', message: readableError(error, locale) })
    } finally {
      setSavingTableSettings(false)
    }
  }

  async function addSimulatedItem(name: string, priceCents: number, claimantIds: string[]) {
    try {
      const { error } = await requireSupabase().rpc('add_table_item', {
        p_bill_id: billId,
        p_name: name,
        p_quantity: 1,
        p_line_total_cents: priceCents,
        p_claimant_ids: claimantIds.length > 0 ? claimantIds : null,
      })
      if (error) throw error
      await load()
      setToast({
        tone: 'success',
        message:
          locale === 'es'
            ? `Agregamos "${name}" a la cuenta.`
            : `Added "${name}" to the bill.`,
      })
    } catch (error) {
      setToast({ tone: 'error', message: readableError(error, locale) })
    }
  }

  async function toggleSettled() {
    if (!data) return
    const nextStatus = data.bill.status === 'settled' ? 'open' : 'settled'
    try {
      const { error } = await requireSupabase()
        .from('bills')
        .update({ status: nextStatus })
        .eq('id', billId)
      if (error) throw error
      await load()
      setToast({
        tone: 'success',
        message:
          nextStatus === 'settled'
            ? locale === 'es'
              ? '¡Cuenta marcada como pagada!'
              : 'Bill marked as settled!'
            : locale === 'es'
              ? 'Cuenta reabierta.'
              : 'Bill reopened.',
      })
    } catch (error) {
      setToast({ tone: 'error', message: readableError(error, locale) })
    }
  }

  async function openReceiptPreview() {
    if (!data?.bill.receipt_path) return
    try {
      const { data: signed, error } = await requireSupabase()
        .storage.from('receipts')
        .createSignedUrl(data.bill.receipt_path, 300)
      if (error || !signed?.signedUrl) throw error ?? new Error('Could not load receipt')
      setReceiptPreviewUrl(signed.signedUrl)
    } catch (error) {
      setToast({ tone: 'error', message: readableError(error, locale) })
    }
  }

  async function issueInvite() {
    if (issuingInvite) return
    setIssuingInvite(true)
    try {
      const { data: invite, error } = await requireSupabase().rpc('issue_bill_invitation', {
        p_bill_id: billId,
        p_expires_in_hours: 48,
      })
      if (error || !invite?.[0]?.token) throw error ?? new Error('Could not generate invitation')
      const url = new URL(window.location.href)
      url.search = ''
      url.searchParams.set('join', invite[0].token as string)
      setInviteUrl(url.toString())
      setSharing(true)
    } catch (error) {
      setToast({ tone: 'error', message: readableError(error, locale) })
    } finally {
      setIssuingInvite(false)
    }
  }

  async function revokeInvite() {
    try {
      const { error } = await requireSupabase().rpc('revoke_bill_invitation', { p_bill_id: billId })
      if (error) throw error
      setInviteUrl('')
      setToast({
        tone: 'success',
        message: locale === 'es' ? 'El enlace fue revocado.' : 'The link was revoked.',
      })
    } catch (error) {
      setToast({ tone: 'error', message: readableError(error, locale) })
    }
  }

  async function scan(event: ChangeEvent<HTMLInputElement>) {
    const rawFile = event.target.files?.[0]
    if (!rawFile) return
    setScanning(true)
    setToast(null)
    try {
      const file = await prepareReceiptImage(rawFile, locale)
      const client = requireSupabase()
      const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, '-')
      const path = `${user.id}/${billId}/${crypto.randomUUID()}-${safeName}`
      const { error: uploadError } = await client.storage
        .from('receipts')
        .upload(path, file, { contentType: file.type || 'image/jpeg' })
      if (uploadError) throw uploadError

      const { data: response, error } = await client.functions.invoke('parse-receipt', {
        body: { billId, storagePath: path },
      })
      if (error) throw await resolveFunctionError(error)
      if (response?.error) throw new Error(String(response.error))

      setExtraction({ ...(response?.extraction ?? response), receipt_path: path } as ReceiptExtraction)
      setReviewing(true)
    } catch (error) {
      const customMsg = error instanceof Error && /imagen|image|foto|photo|8 MB/i.test(error.message) ? error.message : null
      setToast({ tone: 'error', message: customMsg ?? readableError(error, locale) })
    } finally {
      setScanning(false)
      if (fileRef.current) fileRef.current.value = ''
      if (cameraRef.current) cameraRef.current.value = ''
    }
  }

  async function applyReceipt(draft: ReceiptExtraction) {
    try {
      const client = requireSupabase()
      const cleanItems = (draft.items ?? [])
        .map((item) => ({
          name: item.name.trim(),
          quantity: Number(item.quantity),
          line_total_cents: Math.max(0, Math.round(Number(item.line_total_cents) || 0)),
        }))
        .filter((item) => item.name.length > 0 && Number.isFinite(item.quantity) && item.quantity > 0)

      const restaurantClean = draft.restaurant_name?.trim() || null
      const { error: billError } = await client
        .from('bills')
        .update({
          restaurant_name: restaurantClean,
          restaurant_normalized: restaurantClean ? restaurantClean.toLowerCase() : null,
          currency: draft.currency || data?.bill.currency || 'USD',
          subtotal_cents: Math.max(0, draft.subtotal_cents ?? 0),
          tax_cents: Math.max(0, draft.tax_cents ?? 0),
          service_charge_cents: Math.max(0, draft.service_charge_cents ?? 0),
          discount_cents: Math.max(0, draft.discount_cents ?? 0),
          tip_cents: Math.max(0, draft.tip_cents ?? 0),
          total_cents: Math.max(0, draft.total_cents ?? 0),
          receipt_path: draft.receipt_path ?? data?.bill.receipt_path ?? null,
          auto_estimate_rates: false,
          status: 'open',
        })
        .eq('id', billId)
      if (billError) throw billError

      const { error: clearError } = await client.from('bill_items').delete().eq('bill_id', billId)
      if (clearError) throw clearError

      if (cleanItems.length > 0) {
        const { error } = await client.from('bill_items').insert(
          cleanItems.map((item, index) => ({
            bill_id: billId,
            name: item.name,
            normalized_name: item.name.toLowerCase(),
            quantity: item.quantity,
            line_total_cents: item.line_total_cents,
            position: index,
          })),
        )
        if (error) throw error

        if (memoryOptIn && restaurantClean) {
          await client.from('receipt_memory').insert(
            cleanItems.map((item) => ({
              owner_id: user.id,
              bill_id: billId,
              restaurant_normalized: restaurantClean.toLowerCase(),
              item_normalized: item.name.toLowerCase(),
              observed_price_cents: Math.round(item.line_total_cents / item.quantity),
              currency: draft.currency || data?.bill.currency || 'USD',
            })),
          )
        }
      }

      setReviewing(false)
      await load()
      setToast({
        tone: 'success',
        message:
          locale === 'es'
            ? 'Recibo aplicado. Revisa los platos antes de compartir.'
            : 'Receipt applied. Review items before sharing.',
      })
    } catch (error) {
      setToast({ tone: 'error', message: readableError(error, locale) })
    }
  }

  if (loading) {
    return (
      <main className="loading-screen">
        <LoaderCircle className="spin" size={28} />
        <p>{t.loading}</p>
      </main>
    )
  }

  if (!data) {
    return (
      <main className="loading-screen">
        <CircleAlert size={28} />
        <p>
          {loadFailed
            ? locale === 'es'
              ? 'No pudimos cargar esta cuenta.'
              : 'We could not load this bill.'
            : t.loading}
        </p>
        <button type="button" className="secondary-button" onClick={onBack}>
          <ArrowLeft size={16} /> {t.backHome}
        </button>
      </main>
    )
  }

  const currentParticipant = data.participants.find((person) => person.user_id === user.id)
  const isHost = data.bill.host_id === user.id
  const canAddItems = isHost || (data.bill.allow_guest_items && data.bill.status !== 'settled')
  const myTotalCents =
    (currentParticipant
      ? data.summary.participants.find((p) => p.participant_id === currentParticipant.id)?.total_cents
      : 0) ?? 0
  const billRegion = regionForCurrency(data.bill.currency, region)

  return (
    <main className="workspace-shell">
      <header className="app-header">
        <button type="button" className="brand-button" onClick={onBack}>
          <Brand compact />
        </button>
        <div className="header-actions">
          <span className="live-pill">
            <i /> {locale === 'es' ? 'En vivo' : 'Live'}
          </span>
          <ThemeToggle theme={theme} locale={locale} onToggle={onToggleTheme} />
          <LanguageToggle locale={locale} setLocale={setLocale} />
          {isHost && (
            <button
              type="button"
              className="icon-button"
              onClick={() => {
                setSharing(true)
                if (!inviteUrl) void issueInvite()
              }}
              aria-label={t.shareLink}
              title={t.shareLink}
            >
              <Link2 size={19} />
            </button>
          )}
        </div>
      </header>

      <div className="workspace-title">
        <div>
          <button type="button" className="back-link" onClick={onBack}>
            <ArrowLeft size={15} /> {locale === 'es' ? 'Mis cuentas' : 'My bills'}
          </button>
          <div className="workspace-title-row">
            <h1>{data.bill.restaurant_name || (locale === 'es' ? 'Cuenta sin nombre' : 'Untitled bill')}</h1>
            {data.bill.status === 'settled' && <span className="status-pill settled">{t.settledBadge}</span>}
          </div>
          <p>
            {new Intl.DateTimeFormat(moneyLocale, { dateStyle: 'long' }).format(new Date(data.bill.created_at))} ·{' '}
            {data.participants.length} {locale === 'es' ? 'personas' : 'people'}
          </p>
        </div>
        <div className="total-chip">
          <span>{t.total}</span>
          <strong>{formatMoney(data.bill.total_cents, data.bill.currency, moneyLocale)}</strong>
        </div>
      </div>

      {toast && (
        <div className="workspace-toast">
          <ToastMessage toast={toast} onDismiss={() => setToast(null)} />
        </div>
      )}

      <section className="workspace-grid">
        <div className="main-column">
          {isHost && (
            <section className="receipt-action-card">
              <div className="receipt-orb">
                <ScanLine size={22} />
              </div>
              <div>
                <strong>{locale === 'es' ? '¿Tienes el recibo?' : 'Have the receipt?'}</strong>
                <p>
                  {locale === 'es'
                    ? 'Súbelo y la AI prepara una primera versión para que la revises.'
                    : 'Upload it and AI prepares a first draft for you to review.'}
                </p>
              </div>
              <input ref={fileRef} type="file" accept="image/jpeg,image/png,image/webp,image/*" hidden onChange={scan} />
              <input
                ref={cameraRef}
                type="file"
                accept="image/*"
                capture="environment"
                hidden
                onChange={scan}
              />
              <div className="receipt-action-buttons">
                {data.bill.receipt_path && (
                  <button type="button" className="small-button" onClick={() => void openReceiptPreview()}>
                    <ImageIcon size={15} /> {t.viewReceipt}
                  </button>
                )}
                <button
                  type="button"
                  className="small-button camera-capture-button"
                  disabled={scanning}
                  onClick={() => cameraRef.current?.click()}
                >
                  <Camera size={15} />
                  {locale === 'es' ? 'Cámara' : 'Camera'}
                </button>
                <button
                  type="button"
                  className="secondary-button"
                  disabled={scanning}
                  onClick={() => fileRef.current?.click()}
                >
                  {scanning ? <LoaderCircle className="spin" size={17} /> : <FileScan size={17} />}
                  {scanning ? (locale === 'es' ? 'Leyendo…' : 'Reading…') : t.scanReceipt}
                </button>
              </div>
            </section>
          )}

          <LiveTableBar
            data={data}
            isHost={isHost}
            locale={locale}
            saving={savingTableSettings}
            onUpdateSettings={updateLiveTableSettings}
            onOpenShare={() => {
              setSharing(true)
              if (!inviteUrl) void issueInvite()
            }}
          />

          <ItemsPanel
            data={data}
            currentUserId={user.id}
            currentParticipant={currentParticipant}
            activeParticipantId={activeParticipantId}
            setActiveParticipantId={setActiveParticipantId}
            isHost={isHost}
            locale={locale}
            region={billRegion}
            memoryOptIn={memoryOptIn}
            memoryItems={memoryItems}
            onToggleMemoryOptIn={toggleMemoryOptIn}
            onSaveMemoryItem={saveMemoryItem}
            onClaim={claim}
            onSplitAmong={splitAmong}
            onRefresh={load}
            onError={(message) => setToast({ tone: 'error', message })}
          />

          <PeoplePanel
            data={data}
            locale={locale}
            me={currentParticipant}
            isHost={isHost}
            onOpenWhatsApp={() => setShowWhatsApp(true)}
            onRefresh={load}
            onError={(message) => setToast({ tone: 'error', message })}
          />
        </div>

        <aside className="side-column">
          <WhatIfSimulatorCard
            data={data}
            currentParticipant={currentParticipant}
            canAddItems={canAddItems}
            locale={locale}
            budgetCents={budgetCents}
            onAddToBill={addSimulatedItem}
          />
          {currentParticipant && (
            <PersonalBudgetCard
              currency={data.bill.currency}
              locale={locale}
              currentTotalCents={myTotalCents}
              budgetCents={budgetCents}
              onSaveBudget={saveBudget}
            />
          )}
          <FairnessCard
            summary={data.summary}
            bill={data.bill}
            isHost={isHost}
            locale={locale}
            onToggleSettled={toggleSettled}
          />
          {isHost && (
            <AdjustmentsCard
              bill={data.bill}
              locale={locale}
              region={billRegion}
              onSaved={load}
              onDeleted={onBack}
              onError={(message) => setToast({ tone: 'error', message })}
            />
          )}
          <ActivityPanel activities={data.activities} locale={locale} />
          <AssistantCard billId={billId} locale={locale} />
        </aside>
      </section>

      {sharing && isHost && (
        <ShareModal
          locale={locale}
          url={inviteUrl}
          loading={issuingInvite}
          onCreate={issueInvite}
          onRevoke={revokeInvite}
          onClose={() => setSharing(false)}
        />
      )}

      {showWhatsApp && (
        <WhatsAppSummaryModal data={data} locale={locale} onClose={() => setShowWhatsApp(false)} />
      )}

      {receiptPreviewUrl && (
        <ReceiptViewerModal
          locale={locale}
          imageUrl={receiptPreviewUrl}
          onClose={() => setReceiptPreviewUrl(null)}
        />
      )}

      {reviewing && extraction && (
        <ReceiptReviewModal
          locale={locale}
          extraction={extraction}
          onApply={applyReceipt}
          onClose={() => setReviewing(false)}
        />
      )}
    </main>
  )
}
