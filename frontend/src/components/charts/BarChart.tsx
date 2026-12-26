import { useEffect, useRef, useState, type KeyboardEvent, type ReactNode } from 'react'
import type { ChartBar } from '../../engine/types'
import { useI18n } from '../../i18n'
import { ChartFrame, type ChartHeading } from './ChartFrame'

interface Props extends ChartHeading {
  name: string
  bars: ChartBar[]
  /** Yüzdelerin paydası. */
  total: number
  /** Çubukların neyi gösterdiği: tek değer, sayı aralığı veya tarih. */
  scale: 'value' | 'range' | 'date'
  /** Her çubuğun altındaki kısa ad ya da yalnızca eksenin başı, ortası ve sonu. */
  ticks: { bars: string[] } | { edges: string[] }
  /** Çubuk seçilmemişken başlığın altında yazılan cümle. */
  summary: string
  note?: string
  /** Kesikli çizgiyle gösterilen ortalama. */
  average?: number
  /** Koyu çizilen ve sayısı yazılan çubuklar. Verilmezse en yüksek çubuk. */
  marked?: number[]
  /** Çubuk yerine çizgi ve solda kayıt sayısı ekseni. Dokunma alanları aynı kalır. */
  line?: boolean
  /** Grafiğin altında, seçili veya en yüksek çubuğun ayrıntısı. */
  detail?: (index: number) => ReactNode
  children?: ReactNode
}

function countAxis(maximum: number) {
  const approximate = Math.max(1, maximum / 4)
  const magnitude = 10 ** Math.floor(Math.log10(approximate))
  const multiple = [1, 2, 2.5, 4, 5, 6, 8, 10].find((size) => size >= approximate / magnitude) ?? 10
  const step = Math.ceil(multiple * magnitude)
  const ceiling = Math.ceil(maximum / step)
  return Array.from({ length: ceiling + 1 }, (_, index) => (ceiling - index) * step)
}

/**
 * Çubuk veya çizgi grafiği. Değer, başlığın altındaki satırda okunur: dokununca seçili kalır,
 * yeniden veya başka yere dokununca kapanır. Klavyede oklar çubuklar arasında gezer.
 */
export function BarChart({
  title,
  action,
  name,
  bars,
  total,
  scale,
  ticks,
  summary,
  note,
  average,
  marked,
  line,
  detail,
  children,
}: Props) {
  const { t, formatNumber, formatPercent } = useI18n()
  const [hover, setHover] = useState<number | null>(null)
  const [focus, setFocus] = useState<number | null>(null)
  const [picked, setPicked] = useState<number | null>(null)
  const plot = useRef<HTMLUListElement>(null)
  const active = hover ?? focus ?? picked

  const maximum = bars.reduce((most, bar) => Math.max(most, bar.count), 1)
  const peak = bars.findIndex(({ count }) => count === maximum)
  const marks = active === null ? (marked ?? [peak]) : [active]
  const lines = line ? countAxis(maximum) : []
  const ceiling = line ? lines[0] : maximum
  const height = (count: number) => `${(100 * count) / ceiling}%`
  const center = (index: number) => `${(100 * (index + 0.5)) / bars.length}%`

  useEffect(() => {
    if (picked === null) return
    function close(event: PointerEvent) {
      if (event.target instanceof Node && !plot.current?.contains(event.target)) setPicked(null)
    }
    document.addEventListener('pointerdown', close)
    return () => document.removeEventListener('pointerdown', close)
  }, [picked])

  function moveFocus(event: KeyboardEvent, index: number) {
    if (event.key === 'Escape') {
      setPicked(null)
      setFocus(null)
      return
    }
    const last = bars.length - 1
    const next = {
      ArrowLeft: Math.max(0, index - 1),
      ArrowRight: Math.min(last, index + 1),
      Home: 0,
      End: last,
    }[event.key]
    if (next === undefined) return
    event.preventDefault()
    setHover(null)
    plot.current?.querySelectorAll('button')[next]?.focus({ preventScroll: true })
    setFocus(next)
  }

  const reading = (index: number) =>
    `${bars[index].label}: ${t('common.records', { count: bars[index].count })} · ${formatPercent(bars[index].count, total, 1)}`
  const perBar = 'bars' in ticks
  const labels = perBar ? ticks.bars : ticks.edges

  return (
    <ChartFrame
      title={title}
      action={action}
      summary={active === null ? summary : reading(active)}
      note={note}
    >
      <div className="bar-chart" data-line={Boolean(line)}>
        {line ? (
          <div className="bar-axis" aria-hidden="true">
            {lines.map((tick) => (
              <span key={tick}>{formatNumber(tick)}</span>
            ))}
          </div>
        ) : null}
        <div className="bar-plot">
          {line ? (
            <>
              <div className="bar-lines" aria-hidden="true">
                {lines.map((tick) => (
                  <i key={tick} />
                ))}
              </div>
              <svg
                className="bar-line"
                viewBox={`0 0 ${bars.length} ${ceiling}`}
                preserveAspectRatio="none"
                aria-hidden="true"
              >
                <polygon
                  points={`0.5,${ceiling} ${bars.map(({ count }, i) => `${i + 0.5},${ceiling - count}`).join(' ')} ${bars.length - 0.5},${ceiling}`}
                />
                <polyline
                  points={bars.map(({ count }, i) => `${i + 0.5},${ceiling - count}`).join(' ')}
                />
              </svg>
              {active !== null ? (
                <i
                  className="bar-dot"
                  style={{ left: center(active), bottom: height(bars[active].count) }}
                />
              ) : null}
            </>
          ) : null}
          <ul
            ref={plot}
            className="bar-cells"
            aria-label={t('charts.label', { name })}
            style={{ gridTemplateColumns: `repeat(${bars.length}, minmax(0, 1fr))` }}
            onPointerLeave={() => setHover(null)}
          >
            {bars.map(({ label, count }, index) => (
              <li key={index}>
                <button
                  type="button"
                  className="bar-cell"
                  tabIndex={index === (focus ?? picked ?? peak) ? 0 : -1}
                  aria-label={t(`charts.${scale}Bar`, {
                    label,
                    records: t('common.records', { count }),
                    percent: formatPercent(count, total, 1),
                  })}
                  aria-pressed={picked === index}
                  data-active={line ? active === index : marks.includes(index)}
                  onMouseDown={(event) => event.preventDefault()}
                  onPointerEnter={(event) => {
                    if (event.pointerType !== 'touch' && !event.buttons) setHover(index)
                  }}
                  onFocus={(event) => {
                    if (event.currentTarget.matches(':focus-visible')) setFocus(index)
                  }}
                  onBlur={() => setFocus(null)}
                  onKeyDown={(event) => moveFocus(event, index)}
                  onClick={() => setPicked(picked === index ? null : index)}
                >
                  {line ? null : <span aria-hidden="true" style={{ height: height(count) }} />}
                </button>
              </li>
            ))}
          </ul>
          {average === undefined ? null : (
            <i className="bar-average" style={{ bottom: height(average) }} aria-hidden="true" />
          )}
          {line
            ? null
            : marks.map((index) => (
                <span
                  key={index}
                  className="bar-value"
                  style={{ left: center(index), bottom: height(bars[index].count) }}
                  aria-hidden="true"
                >
                  {formatNumber(bars[index].count)}
                </span>
              ))}
        </div>
        <div
          className="bar-ticks"
          data-edges={!perBar}
          aria-hidden="true"
          style={
            perBar ? { gridTemplateColumns: `repeat(${labels.length}, minmax(0, 1fr))` } : undefined
          }
        >
          {labels.map((label, index) => (
            <span
              key={index}
              data-marked={perBar && marks.includes(index)}
              data-hidden={perBar && index % Math.ceil(labels.length / 12) > 0}
              data-narrow-hidden={perBar && index % Math.ceil(labels.length / 7) > 0}
            >
              {label}
            </span>
          ))}
        </div>
      </div>
      {detail ? <div className="chart-detail">{detail(active ?? peak)}</div> : null}
      {children}
    </ChartFrame>
  )
}
