import { useMemo, useState } from 'react'
import { cumulativeCount } from '../../engine/chartData'
import { scalePosition } from '../../engine/scales'
import { useI18n } from '../../i18n'
import { shortNumber } from './barLabels'
import { ChartFrame, type ChartHeading } from './ChartFrame'

/** Çizgide işaretlenen paylar, yüzde. */
const guides = [25, 50, 75, 90]

export function CumulativeChart({
  title,
  action,
  values,
  logarithmic,
}: ChartHeading & {
  /** Küçükten büyüğe sıralı. */
  values: number[]
  logarithmic: boolean
}) {
  const i18n = useI18n()
  const { t, formatPercent, formatExact } = i18n
  /** Kullanıcının seçtiği eşiğin eksendeki yeri. */
  const [percent, setPercent] = useState<number | null>(null)
  const min = values[0]
  const max = values[values.length - 1]
  const position = useMemo(() => scalePosition(min, max, logarithmic), [min, max, logarithmic])
  const path = useMemo(() => {
    const place = (value: number) => Math.round(8 * position(value))
    let result = 'M0 100'
    for (let i = 0; i < values.length;) {
      const x = place(values[i])
      do i++
      while (i < values.length && place(values[i]) === x)
      result += `H${x}V${100 - (i * 100) / values.length}`
    }
    return result + 'H800'
  }, [values, position])
  const marks = guides.map((share) => ({
    share,
    value: values[Math.ceil((share * values.length) / 100) - 1],
  }))

  function threshold(place: number) {
    if (place >= 100) return max
    if (place <= 0) return min
    const x = place / 100
    const value = logarithmic
      ? Math.exp(Math.log(min) * (1 - x) + Math.log(max) * x)
      : min * (1 - x) + max * x
    // Yazılan eşik ile sayılan eşik aynı olsun diye yuvarlama saymadan önce yapılır.
    return Math.min(max, Math.max(min, Number(value.toPrecision(4))))
  }
  const place = percent ?? position(marks[1].value)
  const limit = percent === null ? marks[1].value : threshold(percent)
  const count = cumulativeCount(values, limit)
  const reading = t('charts.thresholdValue', {
    limit: formatExact(limit),
    records: t('common.records', { count }),
    percent: formatPercent(count, values.length, 1),
  })
  return (
    <ChartFrame
      title={title}
      action={action}
      summary={percent === null ? t('charts.cumulativeText') : reading}
      note={logarithmic ? t('charts.logarithmicScale') : undefined}
    >
      <div className="ecdf">
        <div className="ecdf-axis" aria-hidden="true">
          {guides.map((share) => (
            <span key={share} style={{ bottom: `${share}%` }}>
              {formatPercent(share, 100, 0)}
            </span>
          ))}
        </div>
        <div
          className="ecdf-plot"
          onPointerMove={(event) => {
            const box = event.currentTarget.getBoundingClientRect()
            if (event.pointerType === 'mouse')
              setPercent(Math.round((100 * (event.clientX - box.left)) / box.width))
          }}
          onPointerLeave={(event) => {
            if (event.pointerType === 'mouse') setPercent(null)
          }}
        >
          <svg viewBox="0 0 800 100" preserveAspectRatio="none" aria-hidden="true">
            <path d={path + 'V100Z'} fill="var(--chart-area)" />
            <path
              d={path}
              fill="none"
              stroke="var(--chart-fill)"
              vectorEffect="non-scaling-stroke"
              strokeWidth="2"
            />
          </svg>
          {marks.map(({ share, value }) => (
            <span
              key={share}
              className="ecdf-mark"
              data-flip={position(value) > 80}
              style={{ left: `${position(value)}%`, bottom: `${share}%` }}
              aria-hidden="true"
            >
              <b>{shortNumber(i18n, value)}</b>
            </span>
          ))}
          {percent === null ? null : (
            <i
              className="bar-dot"
              style={{ left: `${place}%`, bottom: `${(100 * count) / values.length}%` }}
            />
          )}
          <input
            type="range"
            aria-label={t('charts.threshold')}
            aria-valuetext={reading}
            value={Math.round(place)}
            onChange={(event) => setPercent(+event.target.value)}
          />
        </div>
        <div className="chart-ends" aria-hidden="true">
          <span>{shortNumber(i18n, min)}</span>
          <span>{shortNumber(i18n, max)}</span>
        </div>
      </div>
    </ChartFrame>
  )
}
