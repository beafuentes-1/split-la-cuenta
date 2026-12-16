import { useCallback, useEffect, useState } from 'react'
import type { User } from '@supabase/supabase-js'
import { LoaderCircle } from 'lucide-react'
import './App.css'
import { Join } from './components/Join'
import { Landing } from './components/Landing'
import { OfflineBanner } from './components/OfflineBanner'
import { Workspace } from './components/Workspace'
import { text } from './lib/i18n'
import { defaultLocaleForRegion, detectRegion, type RegionCode } from './lib/regions'
import { supabase } from './lib/supabase'
import type { Locale, Theme } from './lib/types'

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
  const [detectedRegion] = useState<RegionCode>(() => detectRegion())
  const [region, setRegion] = useState<RegionCode>(detectedRegion)
  const [locale, setLocale] = useState<Locale>(() => defaultLocaleForRegion(detectedRegion))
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
      <>
        <OfflineBanner locale={locale} />
        <Join
          token={joinToken}
          locale={locale}
          setLocale={setLocale}
          theme={theme}
          user={user}
          onToggleTheme={toggleTheme}
          onJoined={openBill}
          onBack={goHome}
        />
      </>
    )
  }

  if (billId && !authReady) {
    const t = text(locale)
    return (
      <>
        <OfflineBanner locale={locale} />
        <main className="loading-screen">
          <LoaderCircle className="spin" size={28} />
          <p>{t.loading}</p>
        </main>
      </>
    )
  }

  if (billId && user) {
    return (
      <>
        <OfflineBanner locale={locale} />
        <Workspace
          billId={billId}
          user={user}
          locale={locale}
          setLocale={setLocale}
          region={region}
          theme={theme}
          onToggleTheme={toggleTheme}
          onBack={goHome}
        />
      </>
    )
  }

  const missingInviteNotice =
    billId && authReady && !user
      ? locale === 'es'
        ? 'Para unirte a una cuenta compartida necesitas el enlace privado de invitación que genera la persona anfitriona.'
        : 'To join a shared bill, ask the host for their private invitation link.'
      : null

  return (
    <>
      <OfflineBanner locale={locale} />
      <Landing
        locale={locale}
        setLocale={setLocale}
        region={region}
        detectedRegion={detectedRegion}
        setRegion={setRegion}
        theme={theme}
        onToggleTheme={toggleTheme}
        user={user}
        notice={missingInviteNotice}
        onCreated={openBill}
        onOpenBill={openBill}
      />
    </>
  )
}
