import { type ChangeEvent, type FormEvent, type ReactNode, useCallback, useEffect, useRef, useState } from 'react'
import type { User } from '@supabase/supabase-js'
import { QRCodeSVG } from 'qrcode.react'
import {
  ArrowLeft,
  Bot,
  Check,
  ChevronRight,
  CircleAlert,
  Copy,
  FileScan,
  Link2,
  LoaderCircle,
  Minus,
  Moon,
  Plus,
  ReceiptText,
  ScanLine,
  ShieldCheck,
  Sparkles,
  Sun,
  Trash2,
  Users,
  UtensilsCrossed,
  WalletCards,
  X,
} from 'lucide-react'
import './App.css'
import { text } from './lib/i18n'
import { formatMoney, fromCents, quantityLabel, toCents } from './lib/money'
import { ensureAnonymousUser, isSupabaseConfigured, requireSupabase, supabase } from './lib/supabase'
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
} from './lib/types'

type Toast = { tone: 'error' | 'success'; message: string } | null
type RecentBill = Pick<Bill, 'id' | 'restaurant_name' | 'currency' | 'total_cents' | 'created_at'>
type Theme = 'light' | 'dark'

const EPS = 1e-6
const THEME_KEY = 'split-la-cuenta-theme'

function getInitialTheme(): Theme {
  if (typeof document !== 'undefined' && document.documentElement.dataset.theme === 'dark') {
    return 'dark'
  }
  try {
    const saved = localStorage.getItem(THEME_KEY)
    if (saved === 'dark' || saved === 'light') return saved
  } catch {
    // Ignore storage errors in private contexts
  }
  if (typeof window !== 'undefined' && window.matchMedia('(prefers-color-scheme: dark)').matches) {
    return 'dark'
  }
  return 'light'
}

function dishEmoji(name: string): string | null {
  const n = name
    .toLowerCase()
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
  if (/(pupusa|revuelta|loroco|frijol con queso|queso con loroco|ayote|chicharron con queso|jalapeno con queso)/.test(n)) return '🫓'
  if (/(yuca|chicharron|pepesca|pescadita|merienda|casamiento|tipico|desayuno)/.test(n)) return '🥘'
  if (/(tamal|tamales|rigua|pastelito|empanada de platano|empanada|nuegado|elote loco)/.test(n)) return '🫔'
  if (/(coctel de concha|conchas|curiles|ceviche|camaron|shrimp|mariscada|marisco|pulpo|pescado|salmon)/.test(n)) return '🍤'
  if (/(taco|burrito|enchilada|flauta)/.test(n)) return '🌮'
  if (/(pizza|margherita|pepperoni|focaccia)/.test(n)) return '🍕'
  if (/(burger|hamburguesa|cheeseburger|slider|pan con pollo|panes con pollo)/.test(n)) return '🍔'
  if (/(sushi|roll|sashimi|nigiri|maki|gyoza)/.test(n)) return '🍣'
  if (/(pasta|spaghetti|fettuccine|ravioli|lasagna|gnocchi|penne|carbonara)/.test(n)) return '🍝'
  if (/(ensalada|salad|caesar|cesar|poke|bowl)/.test(n)) return '🥗'
  if (/(guacamole|aguacate|avocado|nachos|totopos|entrada|hummus|bruschetta)/.test(n)) return '🥑'
  if (/(papas|fries|patatas|platano|platanos)/.test(n)) return '🍟'
  if (/(sopa|ramen|pho|caldo|consome|crema|gallina india|pata)/.test(n)) return '🍲'
  if (/(vino|wine|malbec|cabernet|merlot|prosecco|champagne|sangria|tinto|rosado)/.test(n)) return '🍷'
  if (/(cerveza|beer|pilsener|suprema|golden|cadejo|ipa|lager|michelada|stout|pinta)/.test(n)) return '🍺'
  if (/(margarita|mojito|spritz|negroni|coctel|cocktail|gin|ron|martini|piña colada|pina colada)/.test(n)) return '🍹'
  if (/(cafe|coffee|espresso|latte|cappuccino|capuchino|americano|cortado|atol|shuco|chocolate caliente|matcha|te\b|tea\b)/.test(n)) return '☕'
  if (/(horchata|morro|cebada|tamarindo|chan|kolashanpan|kola shanpan|fresco|limonada|jugo|juice|refresco|soda|agua|coca|cola|licuado|minuta)/.test(n)) return '🥤'
  if (/(quesadilla|semita|postre|flan|pastel|cake|helado|ice cream|churro|tiramisu|brownie|cheesecake|tres leches|gelato|poleada|budin|torreja|arroz en leche)/.test(n)) return '🍰'
  if (/(carne|steak|ribeye|churrasco|asada|filete|pollo|chicken|costilla)/.test(n)) return '🍽️'
  return null
}

function readParam(name: string) {
  return new URLSearchParams(window.location.search).get(name)
}

function setUrlBill(billId: string | null) {
  const url = new URL(window.location.href)
  url.searchParams.delete('join')
  if (billId) {
    url.searchParams.set('bill', billId)
  } else {
    url.searchParams.delete('bill')
  }
  window.history.replaceState({}, '', `${url.pathname}${url.search}`)
}

export default function App() {
  const [locale, setLocale] = useState<Locale>('es')
  const [theme, setTheme] = useState<Theme>(getInitialTheme)
  const [user, setUser] = useState<User | null>(null)
  const [authReady, setAuthReady] = useState(!supabase)
  const [billId, setBillId] = useState<string | null>(() => readParam('bill'))
  const [joinToken, setJoinToken] = useState<string | null>(() => readParam('join'))

  useEffect(() => {
    document.documentElement.dataset.theme = theme
    const meta = document.querySelector('meta[name="theme-color"]')
    if (meta) meta.setAttribute('content', theme === 'dark' ? '#0f1311' : '#f5f0e5')
    try {
      localStorage.setItem(THEME_KEY, theme)
    } catch {
      // Ignore storage errors
    }
  }, [theme])

  const toggleTheme = useCallback(() => {
    setTheme((current) => (current === 'dark' ? 'light' : 'dark'))
  }, [])

  useEffect(() => {
    const client = supabase
    if (!client) return
    void client.auth.getSession().then(({ data }) => {
      setUser(data.session?.user ?? null)
      setAuthReady(true)
    })
    const { data: subscription } = client.auth.onAuthStateChange((_event, session) => {
      setUser(session?.user ?? null)
      setAuthReady(true)
    })
    return () => subscription.subscription.unsubscribe()
  }, [])

  const openBill = useCallback((id: string, activeUser?: User) => {
    if (activeUser) setUser(activeUser)
    setJoinToken(null)
    setBillId(id)
    setUrlBill(id)
  }, [])

  const goHome = useCallback(() => {
    setJoinToken(null)
    setBillId(null)
    setUrlBill(null)
  }, [])

  if (joinToken) {
    return (
      <Join
        token={joinToken}
        locale={locale}
        setLocale={setLocale}
        theme={theme}
        onToggleTheme={toggleTheme}
        onJoined={openBill}
        onBack={goHome}
      />
    )
  }

  if (billId && !authReady) {
    const t = text(locale)
    return (
      <main className="loading-screen">
        <LoaderCircle className="spin" size={28} />
        <p>{t.loading}</p>
      </main>
    )
  }

  if (billId && user) {
    return (
      <Workspace
        billId={billId}
        user={user}
        locale={locale}
        setLocale={setLocale}
        theme={theme}
        onToggleTheme={toggleTheme}
        onBack={goHome}
      />
    )
  }

  return (
    <Landing
      locale={locale}
      setLocale={setLocale}
      theme={theme}
      onToggleTheme={toggleTheme}
      user={user}
      onCreated={openBill}
      onOpenBill={openBill}
    />
  )
}

function Brand({ compact = false }: { compact?: boolean }) {
  return (
    <div className={`brand ${compact ? 'compact' : ''}`}>
      <span className="brand-mark">
        <ReceiptText size={compact ? 18 : 24} />
      </span>
      <span>
        Split <em>la Cuenta</em>
      </span>
    </div>
  )
}

function ThemeToggle({ theme, locale, onToggle }: { theme: Theme; locale: Locale; onToggle: () => void }) {
  const label =
    theme === 'dark'
      ? locale === 'es'
        ? 'Cambiar a modo claro'
        : 'Switch to light mode'
      : locale === 'es'
        ? 'Cambiar a modo oscuro'
        : 'Switch to dark mode'
  return (
    <button type="button" className="theme-toggle" onClick={onToggle} aria-label={label} title={label}>
      {theme === 'dark' ? <Sun size={16} /> : <Moon size={16} />}
    </button>
  )
}

function LanguageToggle({ locale, setLocale }: { locale: Locale; setLocale: (value: Locale) => void }) {
  return (
    <div className="language-toggle">
      <button type="button" className={locale === 'es' ? 'active' : ''} onClick={() => setLocale('es')}>
        ES
      </button>
      <button type="button" className={locale === 'en' ? 'active' : ''} onClick={() => setLocale('en')}>
        EN
      </button>
    </div>
  )
}

function ToastMessage({ toast, onDismiss }: { toast: Exclude<Toast, null>; onDismiss?: () => void }) {
  return (
    <div className={`inline-toast ${toast.tone}`}>
      <span>{toast.tone === 'success' ? <Check size={16} /> : <CircleAlert size={16} />}</span>
      <p>{toast.message}</p>
      {onDismiss && (
        <button type="button" onClick={onDismiss} aria-label="Dismiss">
          <X size={15} />
        </button>
      )}
    </div>
  )
}

function Landing({
  locale,
  setLocale,
  theme,
  onToggleTheme,
  user,
  onCreated,
  onOpenBill,
}: {
  locale: Locale
  setLocale: (value: Locale) => void
  theme: Theme
  onToggleTheme: () => void
  user: User | null
  onCreated: (id: string, activeUser: User) => void
  onOpenBill: (id: string) => void
}) {
  const t = text(locale)
  const moneyLocale = locale === 'es' ? 'es-US' : 'en-US'
  const [restaurant, setRestaurant] = useState('')
  const [name, setName] = useState('')
  const [currency, setCurrency] = useState('USD')
  const [group, setGroup] = useState('')
  const [saving, setSaving] = useState(false)
  const [toast, setToast] = useState<Toast>(null)
  const [recentBills, setRecentBills] = useState<RecentBill[]>([])

  useEffect(() => {
    const client = supabase
    if (!client || !user) return
    let active = true
    void client
      .from('bills')
      .select('id, restaurant_name, currency, total_cents, created_at')
      .order('created_at', { ascending: false })
      .limit(5)
      .then(({ data }) => {
        if (active && data) setRecentBills(data as RecentBill[])
      })
    return () => {
      active = false
    }
  }, [user])

  const visibleBills = user ? recentBills : []

  async function create(event: FormEvent) {
    event.preventDefault()
    if (!name.trim() || !isSupabaseConfigured) return
    setSaving(true)
    setToast(null)
    try {
      const client = requireSupabase()
      const activeUser = await ensureAnonymousUser(name.trim())
      const { error: profileError } = await client
        .from('profiles')
        .update({ display_name: name.trim(), preferred_locale: locale })
        .eq('id', activeUser.id)
      if (profileError) throw profileError

      let groupId: string | null = null
      if (group.trim()) {
        const { data: createdGroup, error: groupError } = await client
          .from('groups')
          .insert({ owner_id: activeUser.id, name: group.trim() })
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

          <div className="hero-ticket" aria-hidden="true">
            <div className="hero-ticket-head">
              <span>{locale === 'es' ? 'MESA 04 · LOS PLANES' : 'TABLE 04 · LOS PLANES'}</span>
              <span className="hero-ticket-stamp">
                <Check size={11} /> {locale === 'es' ? 'Cuadrada' : 'Balanced'}
              </span>
            </div>
            <div className="hero-ticket-lines">
              <div className="hero-ticket-line">
                <div className="hero-ticket-item">
                  <span className="hero-ticket-emoji">🫓</span>
                  <div>
                    <strong>Pupusas revueltas ×4</strong>
                    <span>Bea · Carlos</span>
                  </div>
                </div>
                <span className="hero-ticket-price">$6.00</span>
              </div>
              <div className="hero-ticket-line">
                <div className="hero-ticket-item">
                  <span className="hero-ticket-emoji">🥘</span>
                  <div>
                    <strong>{locale === 'es' ? 'Yuca frita con chicharrón' : 'Fried yuca & chicharrón'}</strong>
                    <span>{locale === 'es' ? 'Compartido · ½ + ½' : 'Shared · ½ + ½'}</span>
                  </div>
                </div>
                <span className="hero-ticket-price">$8.50</span>
              </div>
              <div className="hero-ticket-line">
                <div className="hero-ticket-item">
                  <span className="hero-ticket-emoji">🥤</span>
                  <div>
                    <strong>Horchata de morro</strong>
                    <span>Sofía</span>
                  </div>
                </div>
                <span className="hero-ticket-price">$3.50</span>
              </div>
            </div>
            <div className="hero-ticket-foot">
              <span>{locale === 'es' ? '0¢ de diferencia' : '0¢ difference'}</span>
              <span>{locale === 'es' ? 'Propina + impuestos listos' : 'Tax + tip settled'}</span>
            </div>
          </div>

          {visibleBills.length > 0 && (
            <div className="recent-bills">
              <span className="section-kicker">
                {locale === 'es' ? 'Tus cuentas recientes' : 'Your recent bills'}
              </span>
              <div className="recent-bills-list">
                {visibleBills.map((bill) => (
                  <button
                    key={bill.id}
                    type="button"
                    className="recent-bill-row"
                    onClick={() => onOpenBill(bill.id)}
                  >
                    <div>
                      <strong>{bill.restaurant_name || (locale === 'es' ? 'Cuenta sin nombre' : 'Untitled bill')}</strong>
                      <span>
                        {new Intl.DateTimeFormat(moneyLocale, { dateStyle: 'medium' }).format(
                          new Date(bill.created_at),
                        )}
                      </span>
                    </div>
                    <span className="recent-bill-right">
                      {formatMoney(bill.total_cents, bill.currency, moneyLocale)}
                      <ChevronRight size={15} />
                    </span>
                  </button>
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
          <form className="create-form" onSubmit={create}>
            <label>
              {t.restaurant}
              <input
                value={restaurant}
                onChange={(e) => setRestaurant(e.target.value)}
                placeholder={t.restaurantPlaceholder}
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
                <select value={currency} onChange={(e) => setCurrency(e.target.value)}>
                  <option value="USD">USD — $</option>
                  <option value="EUR">EUR — €</option>
                  <option value="MXN">MXN — $</option>
                </select>
              </label>
              <label>
                {t.optionalGroup}
                <input
                  value={group}
                  onChange={(e) => setGroup(e.target.value)}
                  placeholder={t.groupPlaceholder}
                  maxLength={80}
                />
              </label>
            </div>
            {toast && <ToastMessage toast={toast} />}
            <button className="primary-button" disabled={saving || !isSupabaseConfigured}>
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

function InfoCard({ number, icon, title, body }: { number: string; icon: ReactNode; title: string; body: string }) {
  return (
    <div>
      <span>{number}</span>
      {icon}
      <h3>{title}</h3>
      <p>{body}</p>
    </div>
  )
}

function Join({
  token,
  locale,
  setLocale,
  theme,
  onToggleTheme,
  onJoined,
  onBack,
}: {
  token: string
  locale: Locale
  setLocale: (value: Locale) => void
  theme: Theme
  onToggleTheme: () => void
  onJoined: (id: string, activeUser: User) => void
  onBack: () => void
}) {
  const t = text(locale)
  const [name, setName] = useState('')
  const [joining, setJoining] = useState(false)
  const [error, setError] = useState('')

  async function join(event: FormEvent) {
    event.preventDefault()
    if (!name.trim()) return
    setJoining(true)
    setError('')
    try {
      const client = requireSupabase()
      const activeUser = await ensureAnonymousUser(name.trim())
      const { data, error: joinError } = await client.rpc('join_bill_with_invitation', {
        p_token: token,
        p_display_name: name.trim(),
      })
      if (joinError || !data) throw joinError ?? new Error(t.invalidInvite)
      onJoined(data as string, activeUser)
    } catch (cause) {
      const msg = extractErrorMessage(cause)
      if (/invalid|expired|revoked/i.test(msg)) {
        setError(t.invalidInvite)
      } else {
        setError(readableError(cause, locale))
      }
    } finally {
      setJoining(false)
    }
  }

  return (
    <main className="join-shell">
      <header className="landing-nav">
        <Brand compact />
        <div className="nav-controls">
          <ThemeToggle theme={theme} locale={locale} onToggle={onToggleTheme} />
          <LanguageToggle locale={locale} setLocale={setLocale} />
        </div>
      </header>
      <section className="join-card">
        <span className="join-icon">
          <Users size={30} />
        </span>
        <div className="eyebrow">
          <ShieldCheck size={14} /> {locale === 'es' ? 'Enlace privado' : 'Private invite'}
        </div>
        <h1>{t.joinTitle}</h1>
        <p>{t.joinDescription}</p>
        <form onSubmit={join}>
          <label>
            {t.yourName}
            <input
              autoFocus
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder={t.namePlaceholder}
              maxLength={60}
            />
          </label>
          {error && <ToastMessage toast={{ tone: 'error', message: error }} />}
          <button className="primary-button" disabled={joining || !isSupabaseConfigured}>
            {joining ? <LoaderCircle className="spin" size={18} /> : <Users size={18} />}
            {joining ? t.joining : t.join}
          </button>
        </form>
        <button type="button" className="text-button" onClick={onBack}>
          <ArrowLeft size={16} /> {t.backHome}
        </button>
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

function Workspace({
  billId,
  user,
  locale,
  setLocale,
  theme,
  onToggleTheme,
  onBack,
}: {
  billId: string
  user: User
  locale: Locale
  setLocale: (value: Locale) => void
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
  const [sharing, setSharing] = useState(false)
  const [scanning, setScanning] = useState(false)
  const [reviewing, setReviewing] = useState(false)
  const [extraction, setExtraction] = useState<ReceiptExtraction | null>(null)
  const fileRef = useRef<HTMLInputElement>(null)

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

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void load()
    }, 0)
    return () => window.clearTimeout(timer)
  }, [load])

  useEffect(() => {
    const client = supabase
    if (!client) return
    const channel = client
      .channel(`bill:${billId}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'bills', filter: `id=eq.${billId}` }, () => {
        void load()
      })
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'bill_items', filter: `bill_id=eq.${billId}` },
        () => {
          void load()
        },
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'bill_participants', filter: `bill_id=eq.${billId}` },
        () => {
          void load()
        },
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'activity_events', filter: `bill_id=eq.${billId}` },
        () => {
          void load()
        },
      )
      .subscribe()
    return () => {
      void client.removeChannel(channel)
    }
  }, [billId, load])

  async function claim(item: BillItem, participantId: string, quantity: number) {
    try {
      const client = requireSupabase()
      const old = data?.claims.find((entry) => entry.item_id === item.id && entry.participant_id === participantId)
      if (quantity <= EPS && old) {
        const { error } = await client.from('item_claims').delete().eq('id', old.id)
        if (error) throw error
      } else if (quantity > EPS) {
        const { error } = await client
          .from('item_claims')
          .upsert(
            { item_id: item.id, participant_id: participantId, claimed_quantity: Number(quantity.toFixed(3)) },
            { onConflict: 'item_id,participant_id' },
          )
        if (error) throw error
      }
      await load()
    } catch (error) {
      setToast({ tone: 'error', message: readableError(error, locale) })
    }
  }

  async function issueInvite() {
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
    const file = event.target.files?.[0]
    if (!file) return
    setScanning(true)
    setToast(null)
    try {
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
      if (error) throw error
      if (response?.error) throw new Error(String(response.error))

      setExtraction({ ...(response?.extraction ?? response), receipt_path: path } as ReceiptExtraction)
      setReviewing(true)
    } catch (error) {
      setToast({ tone: 'error', message: readableError(error, locale) })
    } finally {
      setScanning(false)
      if (fileRef.current) fileRef.current.value = ''
    }
  }

  async function applyReceipt(draft: ReceiptExtraction) {
    try {
      const client = requireSupabase()
      const path = (draft as ReceiptExtraction & { receipt_path?: string }).receipt_path
      const cleanItems = (draft.items ?? [])
        .map((item) => ({
          name: item.name.trim(),
          quantity: Number(item.quantity),
          line_total_cents: Math.max(0, Math.round(Number(item.line_total_cents) || 0)),
        }))
        .filter((item) => item.name.length > 0 && Number.isFinite(item.quantity) && item.quantity > 0)

      const { error: billError } = await client
        .from('bills')
        .update({
          restaurant_name: draft.restaurant_name?.trim() || null,
          restaurant_normalized: draft.restaurant_name?.trim().toLowerCase() || null,
          currency: draft.currency || data?.bill.currency || 'USD',
          subtotal_cents: Math.max(0, draft.subtotal_cents ?? 0),
          tax_cents: Math.max(0, draft.tax_cents ?? 0),
          service_charge_cents: Math.max(0, draft.service_charge_cents ?? 0),
          discount_cents: Math.max(0, draft.discount_cents ?? 0),
          tip_cents: Math.max(0, draft.tip_cents ?? 0),
          total_cents: Math.max(0, draft.total_cents ?? 0),
          receipt_path: path ?? data?.bill.receipt_path ?? null,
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
          <h1>{data.bill.restaurant_name || (locale === 'es' ? 'Cuenta sin nombre' : 'Untitled bill')}</h1>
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
              <input ref={fileRef} type="file" accept="image/jpeg,image/png,image/webp" hidden onChange={scan} />
              <button
                type="button"
                className="secondary-button"
                disabled={scanning}
                onClick={() => fileRef.current?.click()}
              >
                {scanning ? <LoaderCircle className="spin" size={17} /> : <FileScan size={17} />}
                {scanning ? (locale === 'es' ? 'Leyendo…' : 'Reading…') : t.scanReceipt}
              </button>
            </section>
          )}

          <Items
            data={data}
            currentParticipant={currentParticipant}
            isHost={isHost}
            locale={locale}
            onClaim={claim}
            onRefresh={load}
            onError={(message) => setToast({ tone: 'error', message })}
          />

          <People data={data} locale={locale} me={currentParticipant} />
        </div>

        <aside className="side-column">
          <Fairness summary={data.summary} locale={locale} />
          {isHost && (
            <Adjustments
              bill={data.bill}
              locale={locale}
              onSaved={load}
              onError={(message) => setToast({ tone: 'error', message })}
            />
          )}
          <Activity activities={data.activities} locale={locale} />
          <Assistant billId={billId} locale={locale} />
        </aside>
      </section>

      {sharing && isHost && (
        <Share
          locale={locale}
          url={inviteUrl}
          onCreate={issueInvite}
          onRevoke={revokeInvite}
          onClose={() => setSharing(false)}
        />
      )}

      {reviewing && extraction && (
        <ReceiptReview
          locale={locale}
          extraction={extraction}
          onApply={applyReceipt}
          onClose={() => setReviewing(false)}
        />
      )}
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

function Items({
  data,
  currentParticipant,
  isHost,
  locale,
  onClaim,
  onRefresh,
  onError,
}: {
  data: BillData
  currentParticipant?: Participant
  isHost: boolean
  locale: Locale
  onClaim: (item: BillItem, participantId: string, quantity: number) => Promise<void>
  onRefresh: () => Promise<void>
  onError: (message: string) => void
}) {
  const t = text(locale)
  const moneyLocale = locale === 'es' ? 'es-US' : 'en-US'
  const [adding, setAdding] = useState(false)
  const [draft, setDraft] = useState({ name: '', quantity: '1', price: '' })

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
      setDraft({ name: '', quantity: '1', price: '' })
      setAdding(false)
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
        {isHost && (
          <button type="button" className="small-button" onClick={() => setAdding(!adding)}>
            <Plus size={16} /> {t.addItem}
          </button>
        )}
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
          const mine = currentParticipant
            ? claims.find((entry) => entry.participant_id === currentParticipant.id)
            : undefined
          const used = claims.reduce((sum, entry) => sum + Number(entry.claimed_quantity), 0)
          const isOver = used > itemQty + EPS
          const isExact = Math.abs(used - itemQty) <= EPS

          const emoji = dishEmoji(item.name)
          const myQty = Number(mine?.claimed_quantity ?? 0)

          return (
            <article className="item-row" key={item.id}>
              <div className="item-main">
                <span className="item-icon" aria-hidden="true">
                  {emoji ?? <UtensilsCrossed size={16} />}
                </span>
                <div>
                  <h3>{item.name}</h3>
                  <p>
                    {quantityLabel(itemQty, locale)} ×{' '}
                    {formatMoney(Math.round(item.line_total_cents / itemQty), data.bill.currency, moneyLocale)}
                  </p>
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
                {currentParticipant && (
                  <div className="claim-controls">
                    <button
                      type="button"
                      disabled={!mine}
                      onClick={() => void onClaim(item, currentParticipant.id, Math.max(0, myQty - 1))}
                      aria-label={locale === 'es' ? 'Quitar uno' : 'Remove one'}
                    >
                      <Minus size={15} />
                    </button>
                    <span>{quantityLabel(myQty, locale)}</span>
                    <button
                      type="button"
                      onClick={() => void onClaim(item, currentParticipant.id, myQty + 1)}
                      aria-label={locale === 'es' ? 'Reclamar uno' : 'Claim one'}
                    >
                      <Plus size={15} />
                    </button>
                    <button
                      type="button"
                      className="half-button"
                      onClick={() => void onClaim(item, currentParticipant.id, myQty + 0.5)}
                      title={locale === 'es' ? 'Sumar media porción (+0.5)' : 'Add half share (+0.5)'}
                      aria-label={locale === 'es' ? 'Sumar media porción' : 'Add half share'}
                    >
                      +½
                    </button>
                  </div>
                )}
                {isHost && (
                  <button
                    type="button"
                    className="item-delete-button"
                    onClick={() => void removeItem(item)}
                    aria-label={locale === 'es' ? `Eliminar ${item.name}` : `Delete ${item.name}`}
                  >
                    <Trash2 size={14} />
                  </button>
                )}
              </div>
            </article>
          )
        })}
      </div>

      {adding && (
        <form className="add-item-form" onSubmit={add}>
          <label>
            {t.item}
            <input
              autoFocus
              required
              value={draft.name}
              onChange={(e) => setDraft({ ...draft, name: e.target.value })}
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
      )}
    </section>
  )
}

function People({ data, locale, me }: { data: BillData; locale: Locale; me?: Participant }) {
  const t = text(locale)
  const moneyLocale = locale === 'es' ? 'es-US' : 'en-US'
  const totals = new Map(data.summary.participants.map((person) => [person.participant_id, person]))
  return (
    <section className="panel people-panel">
      <div className="panel-heading">
        <div>
          <span className="section-kicker">{t.people}</span>
          <h2>{locale === 'es' ? 'Resumen por persona' : 'Per-person summary'}</h2>
        </div>
        <span className="count-pill">
          <Users size={14} />
          {data.participants.length}
        </span>
      </div>
      <div className="people-list">
        {data.participants.map((person) => (
          <div className="person-row" key={person.id}>
            <span className="avatar">{person.display_name.slice(0, 1).toUpperCase()}</span>
            <div className="person-name">
              <strong>
                {person.display_name} {person.id === me?.id && <small>{t.you}</small>}
              </strong>
              <span>
                {person.role === 'host'
                  ? locale === 'es'
                    ? 'Anfitrión/a'
                    : 'Host'
                  : locale === 'es'
                    ? 'Invitado/a'
                    : 'Guest'}
              </span>
            </div>
            <strong className="person-total">
              {formatMoney(totals.get(person.id)?.total_cents ?? 0, data.bill.currency, moneyLocale)}
            </strong>
          </div>
        ))}
      </div>
    </section>
  )
}

function Fairness({ summary, locale }: { summary: BillSummary; locale: Locale }) {
  const t = text(locale)
  const moneyLocale = locale === 'es' ? 'es-US' : 'en-US'
  const c = summary.checks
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
          <span className="section-kicker">{t.fairness}</span>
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
    subtotal: fromCents(bill.subtotal_cents),
    tax: fromCents(bill.tax_cents),
    service: fromCents(bill.service_charge_cents),
    discount: fromCents(bill.discount_cents),
    tip: fromCents(bill.tip_cents),
    total: fromCents(bill.total_cents),
    method: bill.tip_allocation_method,
  }
}

function Adjustments({
  bill,
  locale,
  onSaved,
  onError,
}: {
  bill: Bill
  locale: Locale
  onSaved: () => Promise<void>
  onError: (message: string) => void
}) {
  const t = text(locale)
  const [open, setOpen] = useState(false)
  const [form, setForm] = useState(() => billToAdjustmentForm(bill))

  function toggleOpen() {
    if (!open) setForm(billToAdjustmentForm(bill))
    setOpen(!open)
  }

  function updateField(field: 'subtotal' | 'tax' | 'service' | 'discount' | 'tip' | 'total', value: string) {
    setForm((current) => {
      const next = { ...current, [field]: value }
      if (field !== 'total') {
        const computedTotal = Math.max(
          0,
          toCents(next.subtotal) +
            toCents(next.tax) +
            toCents(next.service) +
            toCents(next.tip) -
            toCents(next.discount),
        )
        next.total = fromCents(computedTotal)
      }
      return next
    })
  }

  async function save(event: FormEvent) {
    event.preventDefault()
    try {
      const { error } = await requireSupabase()
        .from('bills')
        .update({
          subtotal_cents: toCents(form.subtotal),
          tax_cents: toCents(form.tax),
          service_charge_cents: toCents(form.service),
          discount_cents: toCents(form.discount),
          tip_cents: toCents(form.tip),
          total_cents: toCents(form.total),
          tip_allocation_method: form.method,
          status: 'open',
        })
        .eq('id', bill.id)
      if (error) throw error
      await onSaved()
      setOpen(false)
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
          <label>
            {locale === 'es' ? 'Método de propina' : 'Tip method'}
            <select
              value={form.method}
              onChange={(e) => setForm({ ...form, method: e.target.value as 'proportional' | 'equal' })}
            >
              <option value="proportional">{t.tipMethod}</option>
              <option value="equal">{t.equalTip}</option>
            </select>
          </label>
          <button className="small-button">
            <Check size={16} />
            {t.save}
          </button>
        </form>
      )}
    </section>
  )
}

function Activity({ activities, locale }: { activities: ActivityEvent[]; locale: Locale }) {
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

function Assistant({ billId, locale }: { billId: string; locale: Locale }) {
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
      if (error) throw error
      setMessages((all) => [...all, { role: 'assistant', text: data?.answer ?? '—' }])
    } catch {
      setMessages((all) => [
        ...all,
        {
          role: 'assistant',
          text:
            locale === 'es'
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

function Share({
  locale,
  url,
  onCreate,
  onRevoke,
  onClose,
}: {
  locale: Locale
  url: string
  onCreate: () => Promise<void>
  onRevoke: () => Promise<void>
  onClose: () => void
}) {
  const t = text(locale)
  const [copied, setCopied] = useState(false)

  async function copy() {
    await navigator.clipboard.writeText(url)
    setCopied(true)
    window.setTimeout(() => setCopied(false), 1500)
  }

  return (
    <div className="modal-backdrop">
      <section className="modal share-modal">
        <button type="button" className="modal-close" onClick={onClose} aria-label={t.cancel}>
          <X size={19} />
        </button>
        <div className="modal-heading">
          <span className="modal-icon">
            <Link2 size={23} />
          </span>
          <div>
            <span className="section-kicker">{t.sharing}</span>
            <h2>{t.shareLink}</h2>
          </div>
        </div>
        {url ? (
          <>
            <div className="qr-wrap">
              <QRCodeSVG value={url} size={168} level="M" includeMargin />
            </div>
            <p>{t.invitationHelp}</p>
            <div className="invite-url">
              <span>{url}</span>
              <button type="button" onClick={() => void copy()}>
                {copied ? <Check size={16} /> : <Copy size={16} />}
                {copied ? (locale === 'es' ? 'Copiado' : 'Copied') : t.copyLink}
              </button>
            </div>
            <div className="modal-actions">
              <span>
                <ShieldCheck size={15} />
                {t.inviteExpires}
              </span>
              <button type="button" className="text-danger" onClick={() => void onRevoke()}>
                {t.revokeInvite}
              </button>
            </div>
          </>
        ) : (
          <div className="create-invite">
            <p>
              {locale === 'es'
                ? 'Crea un enlace privado para que tus amistades se unan sin registrarse.'
                : 'Create a private link so friends can join without signing up.'}
            </p>
            <button type="button" className="primary-button" onClick={() => void onCreate()}>
              <Link2 size={18} />
              {t.generateInvite}
            </button>
          </div>
        )}
      </section>
    </div>
  )
}

function ReceiptReview({
  locale,
  extraction,
  onApply,
  onClose,
}: {
  locale: Locale
  extraction: ReceiptExtraction
  onApply: (draft: ReceiptExtraction) => Promise<void>
  onClose: () => void
}) {
  const t = text(locale)
  const [draft, setDraft] = useState<ReceiptExtraction>({
    ...extraction,
    items: extraction.items ?? [],
  })
  const [saving, setSaving] = useState(false)

  const money = (field: keyof ReceiptExtraction, value: string) =>
    setDraft({ ...draft, [field]: toCents(value) })

  async function apply() {
    setSaving(true)
    try {
      await onApply(draft)
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="modal-backdrop">
      <section className="modal receipt-modal">
        <button type="button" className="modal-close" onClick={onClose} aria-label={t.cancel}>
          <X size={19} />
        </button>
        <div className="modal-heading">
          <span className="modal-icon ai">
            <Sparkles size={23} />
          </span>
          <div>
            <span className="section-kicker">AI OCR</span>
            <h2>{t.reviewExtract}</h2>
          </div>
        </div>
        <p className="receipt-note">
          {t.receiptNote} {draft.confidence_note}
        </p>
        <div className="receipt-form">
          <label>
            {t.restaurant}
            <input
              value={draft.restaurant_name ?? ''}
              onChange={(e) => setDraft({ ...draft, restaurant_name: e.target.value })}
            />
          </label>
          <div className="form-pair">
            <label>
              {t.currency}
              <select
                value={draft.currency ?? 'USD'}
                onChange={(e) => setDraft({ ...draft, currency: e.target.value })}
              >
                <option>USD</option>
                <option>EUR</option>
                <option>MXN</option>
              </select>
            </label>
            <label>
              {t.total}
              <input
                type="number"
                min="0"
                step="0.01"
                value={fromCents(draft.total_cents ?? 0)}
                onChange={(e) => money('total_cents', e.target.value)}
              />
            </label>
          </div>
          <div className="receipt-money-grid">
            {(
              [
                ['subtotal_cents', t.subtotal],
                ['tax_cents', t.tax],
                ['service_charge_cents', t.service],
                ['discount_cents', t.discount],
                ['tip_cents', t.tip],
              ] as const
            ).map(([field, label]) => (
              <label key={field}>
                {label}
                <input
                  type="number"
                  min="0"
                  step="0.01"
                  value={fromCents(Number(draft[field] ?? 0))}
                  onChange={(e) => money(field, e.target.value)}
                />
              </label>
            ))}
          </div>
          <div className="review-items">
            <div className="review-items-head">
              <strong>{t.items}</strong>
              <button
                type="button"
                onClick={() =>
                  setDraft({
                    ...draft,
                    items: [...(draft.items ?? []), { name: '', quantity: 1, line_total_cents: 0 }],
                  })
                }
              >
                <Plus size={15} />
                {t.addItem}
              </button>
            </div>
            {draft.items?.map((item, index) => (
              <div className="review-item" key={index}>
                <input
                  value={item.name}
                  placeholder={t.item}
                  onChange={(e) =>
                    setDraft({
                      ...draft,
                      items: draft.items?.map((entry, i) =>
                        i === index ? { ...entry, name: e.target.value } : entry,
                      ),
                    })
                  }
                />
                <input
                  type="number"
                  min="0.001"
                  step="0.001"
                  value={item.quantity}
                  onChange={(e) =>
                    setDraft({
                      ...draft,
                      items: draft.items?.map((entry, i) =>
                        i === index ? { ...entry, quantity: Number(e.target.value) } : entry,
                      ),
                    })
                  }
                />
                <input
                  type="number"
                  min="0"
                  step="0.01"
                  value={fromCents(item.line_total_cents)}
                  onChange={(e) =>
                    setDraft({
                      ...draft,
                      items: draft.items?.map((entry, i) =>
                        i === index ? { ...entry, line_total_cents: toCents(e.target.value) } : entry,
                      ),
                    })
                  }
                />
                <button
                  type="button"
                  onClick={() =>
                    setDraft({
                      ...draft,
                      items: draft.items?.filter((_, i) => i !== index),
                    })
                  }
                >
                  <X size={16} />
                </button>
              </div>
            ))}
          </div>
        </div>
        <button type="button" className="primary-button" onClick={() => void apply()} disabled={saving}>
          {saving ? <LoaderCircle className="spin" size={18} /> : <Check size={18} />}
          {t.applyReceipt}
        </button>
      </section>
    </div>
  )
}

function extractErrorMessage(error: unknown): string {
  if (error instanceof Error) return error.message
  if (typeof error === 'object' && error !== null && 'message' in error) {
    return String((error as { message: unknown }).message ?? '')
  }
  return ''
}

function readableError(error: unknown, locale: Locale) {
  const message = extractErrorMessage(error)
  if (/row-level security|permission denied|not allowed/i.test(message)) {
    return locale === 'es'
      ? 'No tienes permiso para realizar esta acción.'
      : 'You do not have permission to do that.'
  }
  if (/ai receipt service is not configured|503/i.test(message)) {
    return locale === 'es'
      ? 'El lector AI aún no está configurado en Supabase (falta OPENAI_API_KEY).'
      : 'Receipt AI is not configured in Supabase yet (missing OPENAI_API_KEY).'
  }
  if (/not configured|no está configurado/i.test(message)) {
    return locale === 'es'
      ? 'Primero configura Supabase en .env.local.'
      : 'Configure Supabase in .env.local first.'
  }
  return locale === 'es'
    ? 'No se pudo completar la acción. Inténtalo de nuevo.'
    : 'We could not complete that action. Please try again.'
}

function relativeTime(date: string, locale: Locale) {
  const minutes = Math.max(0, Math.round((Date.now() - new Date(date).getTime()) / 60000))
  if (minutes < 1) return locale === 'es' ? 'ahora' : 'now'
  if (minutes < 60) return locale === 'es' ? `hace ${minutes} min` : `${minutes}m ago`
  const hours = Math.round(minutes / 60)
  return locale === 'es' ? `hace ${hours} h` : `${hours}h ago`
}
