import { useMemo, useState } from 'react'
import { cumulativeCount } from '../../engine/chartData'
import { barPosition, valueAt } from '../../engine/scales'
import type { RangeBar } from '../../engine/types'
import { useI18n } from '../../i18n'
import { shortNumber } from './barLabels'
import { ChartFrame, type ChartHeading } from './ChartFrame'

/** Dağılım. Altındaki kaydırma çubuğu, seçilen değere kadar kaç kayıt olduğunu sorar. */
export function Histogram({
  title,
  action,
  name,
  ranges,
  values,
  median,
  note,
}: ChartHeading & {
  name: string
  ranges: RangeBar[]
  /** Küçükten büyüğe sıralı. */
  values: number[]
  median: number
  note?: string
}) {
  const i18n = useI18n()
  const { t, formatExact, formatNumber, formatPercent } = i18n
  /** Kaydırma çubuğunun yeri. Dokunulmadıysa medyandadır. */
  const [place, setPlace] = useState<number | null>(null)
  const whole = useMemo(() => values.every(Number.isInteger), [values])
  const limit = place === null ? median : valueAt(ranges, place, whole)
  const position = place ?? barPosition(ranges, median, whole)
  const count = cumulativeCount(values, limit)
  const longest = Math.max(...ranges.map((bar) => bar.count), 1)
  const reading = t('charts.thresholdValue', {
    limit: place === null ? formatNumber(median) : formatExact(limit),
    records: t('common.records', { count }),
    percent: formatPercent(count, values.length, 1),
  })
  return (
    <ChartFrame title={title} action={action} summary={reading} note={note}>
      <div className="histogram">
        <div
          className="histogram-bars"
          aria-hidden="true"
          onClick={(event) => {
            const box = event.currentTarget.getBoundingClientRect()
            setPlace(Math.round((100 * (event.clientX - box.left)) / box.width))
          }}
        >
          {ranges.map((bar, index) => {
            const start = (100 * index) / ranges.length
            const filled = Math.max(0, Math.min(100, (position - start) * ranges.length))
            return (
              <span
                key={index}
                style={{
                  height: `${(100 * bar.count) / longest}%`,
                  background: `linear-gradient(to right, var(--chart-fill) ${filled}%, var(--chart-rest) ${filled}%)`,
                }}
              />
            )
          })}
        </div>
        <input
          type="range"
          min={0}
          max={100}
          value={Math.round(position)}
          aria-label={t('charts.rangeThreshold', { name })}
          aria-valuetext={reading}
          onChange={(event) => setPlace(Number(event.target.value))}
        />
        <div className="chart-ends" aria-hidden="true">
          <span>{shortNumber(i18n, ranges[0].from)}</span>
          <span>{shortNumber(i18n, ranges[ranges.length - 1].to)}</span>
        </div>
      </div>
    </ChartFrame>
  )
}
