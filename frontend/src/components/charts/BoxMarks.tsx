import type { CSSProperties } from 'react'
import { useI18n } from '../../i18n'
import { shortNumber } from './barLabels'

interface Box {
  lowerWhisker: number
  upperWhisker: number
  q1: number
  median: number
  q3: number
}

/** Tek satırlık kutu grafiği: bıyıklar, ortadaki %50, medyan ve aykırı değer adayları. */
export function BoxMarks({
  box,
  outliers,
  position,
}: {
  box: Box
  outliers: number[]
  position: (value: number) => number
}) {
  const span = (from: number, to: number) => ({
    left: `${position(from)}%`,
    width: `${position(to) - position(from)}%`,
  })
  // Üst üste binen adaylar tek nokta olur: binlerce aday sayfayı ağırlaştırmaz.
  const dots = new Set(outliers.map((value) => Math.round(position(value) * 4) / 4))
  return (
    <>
      <i className="mark-whisker" style={span(box.lowerWhisker, box.upperWhisker)} />
      <i className="mark-middle" style={span(box.q1, box.q3)} />
      <i className="mark-median" style={{ left: `${position(box.median)}%` }} />
      {[...dots].map((left) => (
        <i key={left} className="mark-outlier" style={{ left: `${left}%` }} />
      ))}
    </>
  )
}

export function ScaleTicks({
  ticks,
  position,
}: {
  ticks: number[]
  position: (value: number) => number
}) {
  const i18n = useI18n()
  return (
    <div className="scale-ticks" aria-hidden="true">
      {ticks.map((tick) => (
        <span key={tick} style={{ '--at': `${position(tick)}%` } as CSSProperties}>
          {shortNumber(i18n, tick)}
        </span>
      ))}
    </div>
  )
}
