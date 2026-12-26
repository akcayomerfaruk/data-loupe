import { AlertCircle } from 'lucide-react'
import type { ReactNode } from 'react'

/** Ekranın üstünde duran hata bildirimi: ne oldu, ne yapılabilir. Geçici bildirim Toast'tur. */
export function Notice({
  children,
  action,
}: {
  children: ReactNode
  action?: { label: string; busy?: boolean; run: () => void }
}) {
  return (
    <div className="error-message">
      <AlertCircle size={19} aria-hidden="true" />
      <p role="alert">{children}</p>
      {action ? (
        <button
          type="button"
          className="secondary-button"
          disabled={action.busy}
          onClick={action.run}
        >
          {action.label}
        </button>
      ) : null}
    </div>
  )
}
