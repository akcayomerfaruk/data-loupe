import { shortNumber } from '../../components/charts/barLabels'
import { dateCharts } from '../../components/charts/dateCharts'
import { columnStatistics } from '../../engine/columnStatistics'
import { describeNumericDistribution } from '../../engine/exploration'
import { reportColumns } from '../../engine/reportColumns'
import { logarithmicBars, prefersLogarithm } from '../../engine/scales'
import type { Dataset } from '../../engine/types'
import type { I18n } from '../../i18n'

/** Dikey çubuklar (`bars`) veya adları solda duran yatay satırlar (`rows`). */
export interface ReportChart {
  key: string
  title: string
  caption: string
  type: 'bars' | 'rows'
  /** `written`, sayının dile göre yazılmış hâlidir. `rest`, listeye sığmayanların toplamıdır. */
  bars: { label: string; count: number; written: string; rest?: boolean }[]
  /** Yalnızca eksenin iki ucu yazılacaksa. Yoksa çubukların adları yazılır. */
  edges?: [string, string]
  /** Aralıklar bitişik, ayrı değerler aralıklı çizilir. */
  adjacent: boolean
  selected: boolean
}

const maximumRows = 8

export function reportCharts(i18n: I18n, dataset: Dataset): ReportChart[] {
  const { t, formatNumber, formatExact, formatPercent } = i18n
  const { date, number, category } = reportColumns(dataset)
  const charts: ReportChart[] = []
  const written = (count: number) => ({ count, written: formatNumber(count) })
  const sentences = (parts: string[]) =>
    parts
      .filter(Boolean)
      .map((part) => (part.endsWith('.') ? part : part + '.'))
      .join(' ')

  if (date !== null) {
    const { name, present } = dataset.columns[date]
    const statistics = columnStatistics(dataset, date)
    if (statistics.type === 'date')
      for (const { id, title, bars, ticks, summary, note } of dateCharts(
        i18n,
        statistics.dates,
        present,
      )) {
        if (!('bars' in ticks)) continue
        charts.push({
          key: 'chart:' + id,
          title,
          caption: sentences([name, summary, note]),
          type: 'bars',
          bars: bars.map(({ count }, index) => ({ label: ticks.bars[index], ...written(count) })),
          adjacent: false,
          selected: id !== 'weekdays',
        })
      }
  }

  const distribution = number === null ? null : describeNumericDistribution(dataset, number)
  if (number !== null && distribution) {
    const { name, numeric } = dataset.columns[number]
    const { discrete, values } = distribution
    const logarithmic =
      !discrete && numeric && prefersLogarithm(numeric) ? logarithmicBars(values) : null
    const ranges = logarithmic ?? distribution.bars
    charts.push({
      key: 'chart:distribution',
      title: t('report.distribution', { name }),
      caption: sentences([
        numeric ? t('report.median', { median: numeric.median }) : '',
        logarithmic ? t('report.logarithmic') : '',
      ]),
      type: 'bars',
      bars: ranges.map(({ from, count }) => ({ label: formatExact(from), ...written(count) })),
      edges: discrete
        ? undefined
        : [shortEdge(ranges[0].from), shortEdge(ranges[ranges.length - 1].to)],
      adjacent: !discrete,
      selected: true,
    })
  }

  if (category !== null) {
    const { name, present } = dataset.columns[category]
    const statistics = columnStatistics(dataset, category)
    if (statistics.type === 'category') {
      const { items } = statistics
      const hidden = items.slice(maximumRows)
      const share = (count: number) => ({
        count,
        written: `${formatNumber(count)} · ${formatPercent(count, present, 1)}`,
      })
      charts.push({
        key: 'chart:categories',
        title: t('report.distribution', { name }),
        caption: sentences([t('charts.distinctValues', { count: items.length })]),
        type: 'rows',
        bars: [
          ...items.slice(0, maximumRows).map(({ label, count }) => ({ label, ...share(count) })),
          ...(hidden.length
            ? [
                {
                  label: t('charts.others', { count: hidden.length }),
                  ...share(hidden.reduce((sum, { count }) => sum + count, 0)),
                  rest: true,
                },
              ]
            : []),
        ],
        adjacent: false,
        selected: true,
      })
    }
  }
  return charts

  function shortEdge(value: number) {
    return Math.abs(value) >= 1e6 ? shortNumber(i18n, value) : formatNumber(value)
  }
}

/** Çubukların altında yazılacak adların aralığı: komşu adlar birbirinin üstüne binmez. */
export function labelStep({ bars }: ReportChart) {
  const longest = Math.max(...bars.map(({ label }) => label.length))
  return Math.ceil(bars.length / (longest > 4 ? 6 : 12))
}

/** Sayılar sığıyorsa boş olmayan her çubukta, sığmıyorsa yalnızca en yüksekte yazılır. */
export function isNumbered(chart: ReportChart, index: number) {
  return (chart.bars.length <= 14 && chart.bars[index].count > 0) || index === peakIndex(chart)
}

/** İlk en yüksek çubuk. */
export function peakIndex({ bars }: ReportChart) {
  const maximum = Math.max(...bars.map(({ count }) => count))
  return bars.findIndex(({ count }) => count === maximum)
}
