import { useLayoutEffect, useRef } from 'react'

/** Öğenin sayfadaki yeri. Satır o sırada kayıyor olsa da varacağı yeri verir. */
function restingPlace(element: HTMLElement) {
  let left = 0
  let top = 0
  for (let node: Element | null = element; node instanceof HTMLElement; node = node.offsetParent) {
    left += node.offsetLeft + (node === element ? 0 : node.clientLeft)
    top += node.offsetTop + (node === element ? 0 : node.clientTop)
  }
  return { left, top }
}

/** Seçili öğenin arkasındaki zemin, seçim değişince yeni öğeye kayar. */
export function useSlidingIndicator<List extends HTMLElement>(
  /** Listedeki seçili öğe. */
  selector: string,
  /** Değişince zemin yeniden yerleştirilir. */
  selected: unknown,
) {
  const list = useRef<List>(null)
  const indicator = useRef<HTMLSpanElement>(null)
  useLayoutEffect(() => {
    const outer = list.current
    const pill = indicator.current
    const item = outer?.querySelector<HTMLElement>(selector)
    if (!outer || !pill) return
    // İlk kez veya gizliyken yerleşen zemin köşeden kayarak gelmez.
    const visible = !pill.hidden && pill.style.transform !== ''
    pill.hidden = !item
    if (!item) return

    let placed = ''
    // Yazı tipi yüklenince veya pencere daralınca zemin öğeyle birlikte yer değiştirir, kaymaz.
    const place = (slide: boolean) => {
      const bounds = item.getBoundingClientRect()
      const target = restingPlace(item)
      const frame = restingPlace(outer)
      const left = target.left - frame.left - outer.clientLeft
      const top = target.top - frame.top - outer.clientTop
      const next = [left, top, bounds.width, bounds.height].join()
      if (next === placed) return
      placed = next
      pill.style.transition = slide ? '' : 'none'
      pill.style.width = `${bounds.width}px`
      pill.style.height = `${bounds.height}px`
      pill.style.transform = `translate(${left}px, ${top}px)`
    }

    place(visible)
    const observer = new ResizeObserver(() => place(false))
    observer.observe(outer)
    for (const child of outer.children) if (child !== pill) observer.observe(child)
    // Satırlar o sırada yer değiştiriyorsa ölçü, hareket bitince yenilenir.
    const settle = window.setTimeout(() => place(false), 300)
    return () => {
      window.clearTimeout(settle)
      observer.disconnect()
    }
  }, [selector, selected])

  return [list, indicator] as const
}
