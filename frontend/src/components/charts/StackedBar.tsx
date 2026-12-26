import { useLayoutEffect, useRef, useState } from 'react'
import { useI18n } from '../../i18n'
import { ChartFrame, type ChartHeading } from './ChartFrame'
import type { Part } from './RingChart'

/** Tek şeritte paylar. Adı dilimine sığmayanlar şeridin altında yazar. */
export function StackedBar({
  title,
  action,
  summary,
  parts,
}: ChartHeading & { summary: string; parts: Part[] }) {
  const { t, formatPercent } = useI18n()
  const strip = useRef<HTMLUListElement>(null)
  const [cramped, setCramped] = useState<number[]>([])
  const total = parts.reduce((sum, { count }) => sum + count, 0)

  useLayoutEffect(() => {
    const node = strip.current!
    const measure = () => {
      const next = Array.from(node.children).flatMap((item, index) =>
        item.scrollWidth > item.clientWidth ? [index] : [],
      )
      setCramped((current) => (current.join() === next.join() ? current : next))
    }
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(node)
    return () => observer.disconnect()
  }, [parts])

  return (
    <ChartFrame title={title} action={action} summary={summary}>
      <div className="stacked">
        <ul ref={strip} aria-label={title}>
          {parts.map(({ label, count, color }, index) => (
            <li
              key={index}
              data-cramped={cramped.includes(index)}
              style={{ flexGrow: count, background: color }}
            >
              <p>
                <strong translate="no">{label}</strong>{' '}
                <span>{formatPercent(count, total, 1)}</span>
                <span className="sr-only">{t('common.records', { count })}</span>
              </p>
            </li>
          ))}
        </ul>
        <p className="stacked-legend" aria-hidden="true">
          {cramped.map((index) => (
            <span key={index} translate="no">
              <i style={{ background: parts[index].color }} />
              {parts[index].label} <strong>{formatPercent(parts[index].count, total, 1)}</strong>
            </span>
          ))}
        </p>
      </div>
    </ChartFrame>
  )
}
