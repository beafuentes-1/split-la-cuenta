import { type ReactNode, useEffect, useState } from 'react'
import { QRCodeSVG } from 'qrcode.react'
import {
  Check,
  Copy,
  ExternalLink,
  Image as ImageIcon,
  Link2,
  LoaderCircle,
  MessageCircle,
  Plus,
  ShieldCheck,
  Sparkles,
  X,
} from 'lucide-react'
import { CURRENCIES } from '../lib/currencies'
import { text } from '../lib/i18n'
import { fromCents, toCents } from '../lib/money'
import type { BillData, Locale, ReceiptExtraction } from '../lib/types'
import { buildWhatsAppSummary } from '../lib/whatsapp'

async function copyTextSafely(value: string): Promise<boolean> {
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(value)
      return true
    }
  } catch {
    // Fall through to legacy textarea copy fallback
  }
  try {
    const area = document.createElement('textarea')
    area.value = value
    area.setAttribute('readonly', '')
    area.style.position = 'fixed'
    area.style.opacity = '0'
    document.body.appendChild(area)
    area.select()
    const ok = document.execCommand('copy')
    document.body.removeChild(area)
    return ok
  } catch {
    return false
  }
}

function ModalShell({
  className,
  onClose,
  children,
}: {
  className: string
  onClose: () => void
  children: ReactNode
}) {
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  return (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose()
      }}
    >
      <section className={`modal ${className}`}>{children}</section>
    </div>
  )
}

export function ShareModal({
  locale,
  url,
  loading = false,
  onCreate,
  onRevoke,
  onClose,
}: {
  locale: Locale
  url: string
  loading?: boolean
  onCreate: () => Promise<void>
  onRevoke: () => Promise<void>
  onClose: () => void
}) {
  const t = text(locale)
  const [copied, setCopied] = useState(false)

  async function copy() {
    if (await copyTextSafely(url)) {
      setCopied(true)
      window.setTimeout(() => setCopied(false), 1500)
    }
  }

  return (
    <ModalShell className="share-modal" onClose={onClose}>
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
      {loading ? (
        <div className="create-invite">
          <p style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
            <LoaderCircle className="spin" size={16} />
            {locale === 'es' ? 'Generando enlace privado…' : 'Generating private link…'}
          </p>
        </div>
      ) : url ? (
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
    </ModalShell>
  )
}

export function WhatsAppSummaryModal({
  data,
  locale,
  onClose,
}: {
  data: BillData
  locale: Locale
  onClose: () => void
}) {
  const t = text(locale)
  const [copied, setCopied] = useState(false)
  const summaryText = buildWhatsAppSummary(data, locale)
  const waHref = `https://wa.me/?text=${encodeURIComponent(summaryText)}`

  async function copy() {
    if (await copyTextSafely(summaryText)) {
      setCopied(true)
      window.setTimeout(() => setCopied(false), 1800)
    }
  }

  return (
    <ModalShell className="share-modal" onClose={onClose}>
      <button type="button" className="modal-close" onClick={onClose} aria-label={t.cancel}>
        <X size={19} />
      </button>
      <div className="modal-heading">
        <span className="modal-icon">
          <MessageCircle size={22} />
        </span>
        <div>
          <span className="section-kicker">{t.sharing}</span>
          <h2>{t.shareSummary}</h2>
        </div>
      </div>
      <pre className="whatsapp-preview">{summaryText}</pre>
      <div className="whatsapp-actions">
        <button type="button" className="secondary-button" onClick={() => void copy()}>
          {copied ? <Check size={16} /> : <Copy size={16} />}
          {copied ? (locale === 'es' ? 'Copiado' : 'Copied') : locale === 'es' ? 'Copiar texto' : 'Copy text'}
        </button>
        <a className="primary-button" href={waHref} target="_blank" rel="noopener noreferrer">
          <MessageCircle size={16} />
          {locale === 'es' ? 'Abrir WhatsApp' : 'Open WhatsApp'}
          <ExternalLink size={15} />
        </a>
      </div>
    </ModalShell>
  )
}

export function ReceiptViewerModal({
  locale,
  imageUrl,
  onClose,
}: {
  locale: Locale
  imageUrl: string
  onClose: () => void
}) {
  const t = text(locale)
  return (
    <ModalShell className="receipt-modal" onClose={onClose}>
      <button type="button" className="modal-close" onClick={onClose} aria-label={t.cancel}>
        <X size={19} />
      </button>
      <div className="modal-heading">
        <span className="modal-icon">
          <ImageIcon size={22} />
        </span>
        <div>
          <span className="section-kicker">{t.bill}</span>
          <h2>{t.viewReceipt}</h2>
        </div>
      </div>
      <div className="receipt-image-wrap">
        <img src={imageUrl} alt={t.viewReceipt} />
      </div>
    </ModalShell>
  )
}

export function ReceiptReviewModal({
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
    <ModalShell className="receipt-modal" onClose={onClose}>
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
              {CURRENCIES.map((item) => (
                <option key={item.code} value={item.code}>
                  {item.code} ({item.symbol})
                </option>
              ))}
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
                      i === index ? { ...entry, quantity: Math.max(0.001, Number(e.target.value) || 0.001) } : entry,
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
    </ModalShell>
  )
}
