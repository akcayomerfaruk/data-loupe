import { useState } from 'react'
import { useI18n } from '../../i18n'
import { ChartFrame, type ChartHeading } from './ChartFrame'

export interface Part {
  label: string
  count: number
  color: string
}

/** Adların birbirine değmeden yazıldığı en küçük aralık, halka yüksekliğinin yüzdesi olarak. */
const labelGap = 12.5

/** Dilimin ortasının yüksekliğine göre yerleşen adlar. Sıkışanlar aşağı ve yukarı kayar. */
function placeLabels(parts: Part[], total: number) {
  let before = 0
  const labels = parts.map((part, index) => {
    const angle = 2 * Math.PI * ((before + part.count / 2) / total)
    before += part.count
    return { index, angle, right: Math.sin(angle) >= 0, y: 50 - 42 * Math.cos(angle) }
  })
  for (const right of [true, false]) {
    const side = labels.filter((label) => label.right === right).sort((a, b) => a.y - b.y)
    side.forEach((label, i) => {
      label.y = Math.max(label.y, i ? side[i - 1].y + labelGap : 6)
    })
    for (let i = side.length - 1; i >= 0; i--)
      side[i].y = Math.min(side[i].y, i < side.length - 1 ? side[i + 1].y - labelGap : 94)
  }
  return labels.sort((a, b) => a.index - b.index)
}

/** Halka grafik. Adlar ve paylar dilimlerin yanında, dar kartta halkanın altında yazar. */
export function RingChart({
  title,
  action,
  summary,
  parts,
  center,
}: ChartHeading & {
  summary: string
  parts: Part[]
  center: { value: string; caption: string; tone?: 'attention' | 'good' }
}) {
  const { t, formatPercent } = useI18n()
  const [active, setActive] = useState<number | null>(null)
  const total = parts.reduce((sum, { count }) => sum + count, 0)
  const labels = placeLabels(parts, total)
  return (
    <ChartFrame title={title} action={action} summary={summary}>
      <div className="ring" onPointerLeave={() => setActive(null)}>
        <svg viewBox="0 0 200 200" aria-hidden="true">
          {parts.map(({ count, color }, index) => {
            const before = parts.slice(0, index).reduce((sum, part) => sum + part.count, 0)
            const share = (100 * count) / total
            // Komşu dilimler ince bir boşlukla ayrılır, çok küçük dilim kaybolmaz.
            const gap = parts.length > 1 ? Math.min(0.5, share / 3) : 0
            return (
              <circle
                key={index}
                cx="100"
                cy="100"
                r="62"
                pathLength="100"
                fill="none"
                transform="rotate(-90 100 100)"
                stroke={color}
                strokeWidth={index === active ? 27 : 23}
                strokeDasharray={`${share - gap} 100`}
                strokeDashoffset={(-100 * before) / total}
                opacity={active !== null && active !== index ? 0.55 : 1}
                onPointerEnter={() => setActive(index)}
              />
            )
          })}
          {labels.map(({ index, angle, right, y }) => {
            const x = 100 + 76 * Math.sin(angle)
            const start = 100 - 76 * Math.cos(angle)
            const edge = right ? 186 : 14
            return (
              <polyline
                key={index}
                className="ring-leader"
                points={`${x},${start} ${edge},${2 * y} ${right ? 198 : 2},${2 * y}`}
              />
            )
          })}
        </svg>
        <p className="ring-center" data-tone={center.tone}>
          <strong>{center.value}</strong>
          <span>{center.caption}</span>
        </p>
        <ul className="ring-labels" aria-label={title}>
          {labels.map(({ index, right, y }) => {
            const { label, count, color } = parts[index]
            return (
              <li
                key={index}
                data-side={right ? 'right' : 'left'}
                style={{ '--place': `${y}%` } as React.CSSProperties}
                onPointerEnter={() => setActive(index)}
              >
                <i style={{ background: color }} aria-hidden="true" />
                <span translate="no">{label}</span>
                <strong>{formatPercent(count, total, count * 10 < total ? 1 : 0)}</strong>
                <span className="sr-only">{t('common.records', { count })}</span>
              </li>
            )
          })}
        </ul>
      </div>
    </ChartFrame>
  )
}
