import { useId, useLayoutEffect, useRef, useState } from 'react'
import { Info } from 'lucide-react'
import './FieldWarning.css'

export interface Warning {
  /** Uyarının ait olduğu alan. */
  field: HTMLElement
  text: string
}

/**
 * Formlardaki tek uyarı biçimi: hatalı alanın altında açılan balon. Formu itmez, dokunuşu
 * altındakine bırakır. Yazınca, başka yere geçince veya alan dolunca kapanır.
 * Pencerenin içinde çizilmelidir, dışındaki yazıları ekran okuyucu söylemez.
 */
export function FieldWarning({
  warning,
  setWarning,
}: {
  warning: Warning | null
  setWarning: (warning: null) => void
}) {
  const id = useId()
  const bubble = useRef<HTMLDivElement>(null)
  // Balon silinerek kapanırken yazısı boşalmasın.
  const [text, setText] = useState('')
  if (warning && warning.text !== text) setText(warning.text)

  useLayoutEffect(() => {
    const tip = bubble.current
    if (!tip || !warning) return
    const { field } = warning
    const typed = field.matches('input, textarea')
    const viewport = window.visualViewport

    function place() {
      if (!tip) return
      const anchor = field.getBoundingClientRect()
      const left = viewport?.offsetLeft ?? 0
      const right = left + (viewport?.width ?? document.documentElement.clientWidth)
      const bottom = (viewport?.offsetTop ?? 0) + (viewport?.height ?? window.innerHeight)
      const below = anchor.bottom + 6
      const fits = below + tip.offsetHeight <= bottom - 8
      tip.style.left = `${Math.max(left + 10, Math.min(anchor.left, right - tip.offsetWidth - 10))}px`
      tip.style.top = `${fits ? below : Math.max(8, anchor.top - tip.offsetHeight - 6)}px`
    }
    // Seçim kutusuna dokununca listesi açılır, balon üstünde kalmaz.
    const own = typed ? ['input'] : ['pointerdown', 'keydown']
    const outside = ['pointerdown', 'focusin']
    const react = (event: Event) => {
      if ((event.target === field ? own : outside).includes(event.type)) setWarning(null)
    }

    field.setAttribute('data-invalid', '')
    field.setAttribute('aria-describedby', id)
    if (typed) field.setAttribute('aria-invalid', 'true')
    field.focus({ preventScroll: true })
    field.scrollIntoView({ block: 'nearest' })
    tip.showPopover?.()
    place()

    // Alanda değil belgede dinlenir: uyarı, yazılan harf forma işlendikten sonra kapanmalıdır.
    const events = ['input', 'keydown', 'pointerdown', 'focusin']
    for (const name of events) document.addEventListener(name, react)
    // Pencere açılış animasyonundayken yeri henüz kesin değildir.
    window.addEventListener('animationend', place, true)
    window.addEventListener('scroll', place, true)
    window.addEventListener('resize', place)
    viewport?.addEventListener('resize', place)
    viewport?.addEventListener('scroll', place)
    return () => {
      if (tip.isConnected) tip.hidePopover?.()
      field.removeAttribute('data-invalid')
      field.removeAttribute('aria-describedby')
      field.removeAttribute('aria-invalid')
      for (const name of events) document.removeEventListener(name, react)
      window.removeEventListener('animationend', place, true)
      window.removeEventListener('scroll', place, true)
      window.removeEventListener('resize', place)
      viewport?.removeEventListener('resize', place)
      viewport?.removeEventListener('scroll', place)
    }
  }, [warning, setWarning, id])

  return (
    <div
      ref={bubble}
      id={id}
      popover="manual"
      role={warning ? 'alert' : undefined}
      className="field-warning"
    >
      <Info size={16} aria-hidden="true" />
      <span>{text}</span>
    </div>
  )
}
