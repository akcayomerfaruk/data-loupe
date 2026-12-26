import { useLayoutEffect, useRef } from 'react'
import { X } from 'lucide-react'
import { useI18n, type Message } from '../i18n'
import './Toast.css'

export interface Feedback {
  id: number
  message: Message
  /** Varsa bildirim kendiliğinden kapanmaz ve "Geri al" düğmesi bulunur. */
  undo?: () => void
}

/** Bütün geçici bildirimler: hep aynı yerde ve aynı biçimde. */
export function Toast({
  feedback,
  onDismiss,
}: {
  feedback: Feedback | null
  onDismiss: () => void
}) {
  const { t, text } = useI18n()
  const layer = useRef<HTMLDivElement>(null)

  useLayoutEffect(() => {
    const element = layer.current
    if (!element?.showPopover) return
    // Yeni bildirim, öncekinden sonra açılan pencerenin de üstünde durmalıdır.
    if (element.matches(':popover-open')) element.hidePopover()
    if (feedback) element.showPopover()
  }, [feedback])

  return (
    <>
      <span className="sr-only" role="status">
        {feedback ? text(feedback.message) : null}
      </span>
      <div ref={layer} className="toast-region" popover="manual">
        {feedback ? (
          <div key={feedback.id} className="toast" data-lasting={Boolean(feedback.undo)}>
            <svg width="24" height="24" viewBox="0 0 24 24" fill="none" aria-hidden="true">
              <circle className="toast-ring" cx="12" cy="12" r="9" pathLength="1" />
              <path className="toast-check" d="m8 12 2.6 2.7 5.4-5.4" pathLength="1" />
            </svg>
            <span aria-hidden="true">{text(feedback.message)}</span>
            {feedback.undo ? (
              <>
                <button
                  type="button"
                  className="text-button"
                  onClick={() => {
                    onDismiss()
                    feedback.undo?.()
                  }}
                >
                  {t('common.undo')}
                </button>
                <button
                  type="button"
                  className="icon-button"
                  aria-label={t('common.closeNotice')}
                  onClick={onDismiss}
                >
                  <X size={17} aria-hidden="true" />
                </button>
              </>
            ) : null}
          </div>
        ) : null}
      </div>
    </>
  )
}
