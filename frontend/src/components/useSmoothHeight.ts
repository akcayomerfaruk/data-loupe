import { useLayoutEffect, useRef } from 'react'

/** `state` değişince yüksekliği yumuşak değiştirir, altındaki içerik zıplamaz. */
export function useSmoothHeight<Element extends HTMLElement>(state: boolean | string) {
  const element = useRef<Element>(null)
  const last = useRef({ state, height: 0 })
  // Liste her çizimde değişebilir, bir sonraki açılış son yükseklikten başlar.
  useLayoutEffect(() => {
    const node = element.current
    if (!node) return
    const before = last.current
    const height = node.offsetHeight
    if (
      before.state !== state &&
      before.height !== height &&
      !matchMedia('(prefers-reduced-motion: reduce)').matches
    ) {
      // Kendi içinde kayan listede `clip`, kaydırma çubuğunun yerini siler ve içerik oynar.
      const overflow = getComputedStyle(node).overflowY === 'visible' ? 'clip' : 'hidden'
      node.animate(
        [
          { height: `${before.height}px`, overflow },
          { height: `${height}px`, overflow },
        ],
        { duration: height > before.height ? 200 : 150, easing: 'cubic-bezier(.22,.8,.26,1)' },
      )
    }
    last.current = { state, height }
  })
  return element
}
