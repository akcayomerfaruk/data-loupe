import { useEffect, useId, useLayoutEffect, useRef, type ReactNode } from 'react'
import { X } from 'lucide-react'
import { useI18n } from '../i18n'

/**
 * Kapanan pencereyi, stilinde kapanış animasyonu varsa animasyon bitene kadar gösterir.
 * Pencere o sırada kapanmış sayılır: ekran hemen kullanılır, kayıt veya geri tuşu beklemez.
 */
function playExit(element: HTMLDialogElement) {
  const layer = document.createElement('div')
  layer.className = 'dialog-exit'
  layer.inert = true
  layer.setAttribute('aria-hidden', 'true')
  layer.append(element)
  document.body.append(layer)
  const animations = layer.getAnimations({ subtree: true })
  void Promise.allSettled(animations.map((animation) => animation.finished)).then(() =>
    layer.remove(),
  )
}

interface Props {
  title: string
  description?: string
  className?: string
  busy?: boolean
  children: ReactNode
  onDismiss: () => void
}

export function Dialog({ title, description, className = '', busy, children, onDismiss }: Props) {
  const { t } = useI18n()
  const dialog = useRef<HTMLDialogElement>(null)
  const returnFocus = useRef<Element | null>(null)
  function dismiss() {
    if (!busy) onDismiss()
  }
  const titleId = useId()
  const descriptionId = useId()

  useEffect(() => {
    const element = dialog.current
    if (!element) return
    returnFocus.current ??= document.activeElement
    const opener = returnFocus.current
    const parent = opener?.closest('dialog')
    element.showModal()
    element.querySelector<HTMLElement>('[data-initial-focus]')?.focus({ preventScroll: true })

    return () => {
      element.close()
      queueMicrotask(() => {
        if (element.open || document.activeElement !== document.body) return
        if (opener instanceof HTMLElement && opener.isConnected)
          opener.focus({ preventScroll: true })
        if (document.activeElement === document.body && parent?.open) {
          parent.querySelector<HTMLElement>('button:not(:disabled)')?.focus({ preventScroll: true })
        }
        // Açan düğme artık yoksa odak kaybolmasın, sayfanın başlığına gitsin.
        if (document.activeElement === document.body)
          document.querySelector<HTMLElement>('.page-heading')?.focus({ preventScroll: true })
      })
    }
  }, [])

  useLayoutEffect(() => {
    const element = dialog.current
    // React öğeyi bu işten hemen sonra kaldırır. Hâlâ sayfadaysa pencere kapanmamıştır.
    return () =>
      queueMicrotask(() => {
        if (element && !element.isConnected) playExit(element)
      })
  }, [])

  return (
    <dialog
      ref={dialog}
      className={`app-dialog ${className}`}
      aria-labelledby={titleId}
      aria-describedby={description ? descriptionId : undefined}
      onCancel={(event) => {
        event.preventDefault()
        dismiss()
      }}
    >
      <div className="dialog-surface">
        <header className="dialog-header">
          <div>
            <h2 id={titleId}>{title}</h2>
            {description ? <p id={descriptionId}>{description}</p> : null}
          </div>
          <button
            type="button"
            className="icon-button"
            aria-label={t('common.closePanel')}
            disabled={busy}
            onClick={dismiss}
          >
            <X size={19} aria-hidden="true" />
          </button>
        </header>
        {children}
      </div>
    </dialog>
  )
}
