import { useLayoutEffect, useRef } from 'react'

export interface MarkLabel {
  name: string
  value: string
  /** İşaretin yatay yeri, yüzde. */
  at: number
}

const gap = 10

/** İşaretlerin üstündeki adlar. Birbirine değecek kadar yakın olanlar yana kaydırılır. */
export function MarkLabels({ labels }: { labels: MarkLabel[] }) {
  const list = useRef<HTMLDListElement>(null)
  useLayoutEffect(() => {
    const node = list.current!
    function place() {
      const items = Array.from(node.children) as HTMLElement[]
      const room = node.clientWidth
      const widths = items.map((item) => item.offsetWidth)
      const needed = widths.reduce((sum, width) => sum + width + gap, -gap)
      // Yan yana hiç sığmıyorsa (büyük yazı, dar ekran) adlar alt alta satırlara dizilir.
      node.dataset.stacked = String(needed > room)
      if (needed > room) return
      const lefts = items.map((_, i) => (room * labels[i].at) / 100 - widths[i] / 2)
      for (let i = 0; i < lefts.length; i++)
        lefts[i] = Math.max(lefts[i], i ? lefts[i - 1] + widths[i - 1] + gap : 0)
      for (let i = lefts.length - 1; i >= 0; i--)
        lefts[i] = Math.min(
          lefts[i],
          i < lefts.length - 1 ? lefts[i + 1] - gap - widths[i] : room - widths[i],
        )
      items.forEach((item, i) => (item.style.left = `${lefts[i]}px`))
    }
    place()
    const observer = new ResizeObserver(place)
    observer.observe(node)
    return () => observer.disconnect()
  }, [labels])
  return (
    <dl ref={list} className="mark-labels">
      {labels.map(({ name, value }) => (
        <div key={name}>
          <dt>{name}</dt>
          <dd>{value}</dd>
        </div>
      ))}
    </dl>
  )
}
