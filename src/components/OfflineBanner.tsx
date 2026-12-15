import { useEffect, useState } from 'react'
import { WifiOff } from 'lucide-react'
import type { Locale } from '../lib/types'

export function OfflineBanner({ locale }: { locale: Locale }) {
  const [offline, setOffline] = useState(() =>
    typeof navigator !== 'undefined' ? !navigator.onLine : false,
  )

  useEffect(() => {
    const goOffline = () => setOffline(true)
    const goOnline = () => setOffline(false)
    window.addEventListener('offline', goOffline)
    window.addEventListener('online', goOnline)
    return () => {
      window.removeEventListener('offline', goOffline)
      window.removeEventListener('online', goOnline)
    }
  }, [])

  if (!offline) return null

  return (
    <div className="offline-banner" role="status" aria-live="polite">
      <WifiOff size={15} />
      <span>
        {locale === 'es'
          ? 'Sin conexión a internet. Reconecta para guardar y sincronizar los cambios.'
          : 'You are offline. Reconnect to save and sync live changes.'}
      </span>
    </div>
  )
}
