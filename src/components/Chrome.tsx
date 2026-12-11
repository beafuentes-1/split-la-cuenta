import type { ReactNode } from 'react'
import { Check, CircleAlert, Moon, Sun, X } from 'lucide-react'
import type { Locale, Theme, Toast } from '../lib/types'
import { BrandLogoMark } from './Icons'

export function Brand({ compact = false }: { compact?: boolean }) {
  return (
    <div className={`brand ${compact ? 'compact' : ''}`}>
      <span className="brand-mark">
        <BrandLogoMark size={compact ? 19 : 23} />
      </span>
      <span>
        Split <em>la Cuenta</em>
      </span>
    </div>
  )
}

export function ThemeToggle({
  theme,
  locale,
  onToggle,
}: {
  theme: Theme
  locale: Locale
  onToggle: () => void
}) {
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

export function LanguageToggle({
  locale,
  setLocale,
}: {
  locale: Locale
  setLocale: (value: Locale) => void
}) {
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

export function ToastMessage({
  toast,
  onDismiss,
}: {
  toast: Exclude<Toast, null>
  onDismiss?: () => void
}) {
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

export function InfoCard({
  number,
  icon,
  title,
  body,
}: {
  number: string
  icon: ReactNode
  title: string
  body: string
}) {
  return (
    <div>
      <span>{number}</span>
      {icon}
      <h3>{title}</h3>
      <p>{body}</p>
    </div>
  )
}
