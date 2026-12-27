import { useLayoutEffect, type RefObject } from 'react'

/**
 * Kayan tablonun başlık yüksekliğini stile yazar. Başlık yerinde durduğu için kaydırma çubuğu
 * onun altından başlar, yalnızca satırların boyu kadardır.
 */
export function useHeadHeight(element: RefObject<HTMLElement | null>) {
  useLayoutEffect(() => {
    const frame = element.current
    const head = frame?.querySelector('thead')
    if (!frame || !head) return
    const measure = () => frame.style.setProperty('--head-height', `${head.offsetHeight}px`)
    measure()
    // Yazı tipi yüklenince, dar ekranda ve büyük yazıda başlık uzayabilir.
    const observer = new ResizeObserver(measure)
    for (const cell of head.querySelectorAll('th')) observer.observe(cell, { box: 'border-box' })
    return () => observer.disconnect()
  }, [element])
}
