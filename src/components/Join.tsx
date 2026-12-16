import { type FormEvent, useState } from 'react'
import type { User } from '@supabase/supabase-js'
import { ArrowLeft, LoaderCircle, ShieldCheck, Users } from 'lucide-react'
import { extractErrorMessage, readableError } from '../lib/dishes'
import { text } from '../lib/i18n'
import { ensureAnonymousUser, isSupabaseConfigured, isTurnstileConfigured, requireSupabase } from '../lib/supabase'
import type { Locale, Theme } from '../lib/types'
import { Brand, LanguageToggle, ThemeToggle, ToastMessage } from './Chrome'
import { TurnstileWidget } from './TurnstileWidget'

export function Join({
  token,
  locale,
  setLocale,
  theme,
  user,
  onToggleTheme,
  onJoined,
  onBack,
}: {
  token: string
  locale: Locale
  setLocale: (value: Locale) => void
  theme: Theme
  user: User | null
  onToggleTheme: () => void
  onJoined: (id: string, activeUser: User) => void
  onBack: () => void
}) {
  const t = text(locale)
  const [name, setName] = useState('')
  const [honeypot, setHoneypot] = useState('')
  const [captchaToken, setCaptchaToken] = useState('')
  const [captchaReset, setCaptchaReset] = useState(0)
  const [joining, setJoining] = useState(false)
  const [error, setError] = useState('')

  const needsCaptcha = isTurnstileConfigured && !user

  async function join(event: FormEvent) {
    event.preventDefault()
    if (!name.trim()) return
    if (honeypot.trim()) return
    if (needsCaptcha && !captchaToken) {
      setError(
        locale === 'es'
          ? 'Completa la verificación de seguridad para continuar.'
          : 'Please complete the security check to continue.',
      )
      return
    }
    setJoining(true)
    setError('')
    try {
      const client = requireSupabase()
      const activeUser = await ensureAnonymousUser(name.trim(), captchaToken || undefined)
      const { data, error: joinError } = await client.rpc('join_bill_with_invitation', {
        p_token: token,
        p_display_name: name.trim(),
      })
      if (joinError || !data) throw joinError ?? new Error(t.invalidInvite)
      onJoined(data as string, activeUser)
    } catch (cause) {
      setCaptchaReset((count) => count + 1)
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
          {error && <ToastMessage toast={{ tone: 'error', message: error }} />}
          <button
            className="primary-button"
            disabled={joining || !isSupabaseConfigured || (needsCaptcha && !captchaToken)}
          >
            {joining ? <LoaderCircle className="spin" size={18} /> : <Users size={18} />}
            {joining ? t.joining : t.join}
          </button>
        </form>
        <button type="button" className="text-button" onClick={onBack}>
          <ArrowLeft size={16} /> {t.backHome}
        </button>
      </section>
    </main>
  )
}
