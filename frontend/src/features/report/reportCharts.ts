import { rangeLabels, shortNumber } from '../../components/charts/barLabels'
import { dateCharts, type DateChart } from '../../components/charts/dateCharts'
import { groupCategories } from '../../engine/chartData'
import { columnStatistics } from '../../engine/columnStatistics'
import { describeNumericDistribution } from '../../engine/exploration'
import { groupColumns, groupedBoxes } from '../../engine/groupedBoxes'
import { reportColumns } from '../../engine/reportColumns'
import { axisTicks, logarithmicBars, prefersLogarithm, scalePosition } from '../../engine/scales'
import type { Dataset, ReportChartReference } from '../../engine/types'
import type { I18n } from '../../i18n'
import type { FigureColor } from './drawFigure'

interface ChartBase {
  key: string
  /** Sütunun adı olmadan grafiğin adı, seçim penceresinde görünür. */
  name: string
  title: string
  caption: string
  selected: boolean
  reference: ReportChartReference
}
export interface ReportBar {
  label: string
  count: number
  /** Sayının dile göre yazılmış hâli. */
  written: string
  /** Listeye sığmayanların toplamı. */
  rest?: boolean
}
/** Dikey çubuklar (`bars`) veya adları solda duran yatay satırlar (`rows`). */
interface BarDrawing {
  type: 'bars' | 'rows'
  bars: ReportBar[]
  /** Yalnızca eksenin iki ucu yazılacaksa. Yoksa çubukların adları yazılır. */
  edges?: [string, string]
  /** Aralıklar bitişik, ayrı değerler aralıklı çizilir. */
  adjacent: boolean
}
export interface FigurePart {
  label: string
  count: number
  written: string
  /** Yüzde olarak payı. */
  share: string
  color: FigureColor
}
/** Eksendeki yerler 0 ile 1 arasındadır. */
export interface FigureBox {
  label?: string
  box: { lower: number; q1: number; median: number; q3: number; upper: number }
  outliers: number[]
  /** Medyanın yazılmış hâli. */
  median: string
}
type FigureDrawing = {
  /** Ekran okuyucuya söylenen değerler. */
  list: string
} & (
  | { type: 'ring'; parts: FigurePart[]; center: { value: string; caption: string } }
  | { type: 'stacked'; parts: FigurePart[] }
  | {
      type: 'boxes'
      rows: FigureBox[]
      ticks: { at: number; label: string }[]
      /** Tek kutunun beş ölçüsü. */
      labels: { label: string; value: string }[]
      marks: { middle: string; median: string; outlier: string }
    }
  | {
      type: 'line'
      points: { count: number; written: string }[]
      edges: string[]
      totals: { label: string; written: string }[]
    }
  | {
      type: 'curve'
      points: [number, number][]
      guides: { x: number; y: number; share: string; value: string }[]
      edges: [string, string]
    }
  | { type: 'table'; header: string[]; rows: string[][] }
)
export type BarChart = ChartBase & BarDrawing
export type FigureChart = ChartBase & FigureDrawing
export type ReportChart = BarChart | FigureChart

export const isBarChart = (chart: ReportChart): chart is BarChart =>
  chart.type === 'bars' || chart.type === 'rows'

const maximumRows = 8
/** Kart tek sayfaya sığsın diye çizilen en çok grup ve kimlik. */
const maximumGroups = 12
const maximumIds = 10
const shownIdRows = 6

export const chartKey = ({ column, id, group }: ReportChartReference) =>
  ['chart', column, id, ...(group === undefined ? [] : [group])].join(':')

const sentences = (parts: string[]) =>
  parts
    .filter(Boolean)
    .map((part) => (part.endsWith('.') ? part : part + '.'))
    .join(' ')

/** Dosyaya göre kendiliğinden gelen grafikler. */
export function reportCharts(i18n: I18n, dataset: Dataset): BarChart[] {
  const { t } = i18n
  const { date, number, category } = reportColumns(dataset)
  const barsOf = (column: number | null) =>
    column === null
      ? []
      : columnCharts(i18n, dataset, column, { barsOnly: true }).filter(isBarChart)
  const nameOf = (column: number) => dataset.columns[column].name
  return [
    // Grafiğin adı sütunu söylemez, sütun açıklamanın başında yazar.
    ...barsOf(date).map((chart) => ({
      ...chart,
      title: chart.name,
      caption: sentences([nameOf(date!), chart.caption]),
      selected: chart.reference.id !== 'weekdays',
    })),
    ...[number, category].flatMap((column) =>
      barsOf(column).map((chart) => ({
        ...chart,
        title: t('report.distribution', { name: nameOf(column!) }),
      })),
    ),
  ]
}

/** Kullanıcının eklediği grafikler. Sütunun türü değiştiyse artık çizilemeyen atlanır. */
export function addedCharts(i18n: I18n, dataset: Dataset, references: ReportChartReference[]) {
  const keys = new Set(references.map(chartKey))
  const columns = new Set(references.map(({ column }) => column))
  return [...columns].flatMap((column) => {
    if (!dataset.columns[column]) return []
    const group = references.find((item) => item.column === column && item.group !== undefined)
    return columnCharts(i18n, dataset, column, { group: group?.group }).filter(({ key }) =>
      keys.has(key),
    )
  })
}

/**
 * Bir sütunun Sütunlar ekranındaki bütün grafikleri, rapora çizilecek hâlleriyle.
 * @param options.group Gruplu kutuların kategori sütunu. Verilmezse en uygunu seçilir.
 * @param options.barsOnly Kendiliğinden gelen grafikler için: ağır hesaplar yapılmaz.
 */
export function columnCharts(
  i18n: I18n,
  dataset: Dataset,
  column: number,
  { group, barsOnly = false }: { group?: number; barsOnly?: boolean } = {},
): ReportChart[] {
  const { t, formatNumber, formatExact, formatPercent } = i18n
  const { name: columnName, present: total, numeric, unique } = dataset.columns[column]
  const charts: ReportChart[] = []
  const written = (count: number) => ({ count, written: formatNumber(count) })
  const shortEdge = (value: number) =>
    Math.abs(value) >= 1e6 ? shortNumber(i18n, value) : formatNumber(value)

  function add(
    id: string,
    name: string,
    caption: string[],
    drawing: BarDrawing | FigureDrawing,
    { title = t('report.chartTitle', { name: columnName, chart: name }), group: by }: Extra = {},
  ) {
    const reference = { column, id, ...(by === undefined ? {} : { group: by }) }
    charts.push({
      key: chartKey(reference),
      name,
      title,
      caption: sentences(caption),
      selected: true,
      reference,
      ...drawing,
    })
  }

  const distribution = describeNumericDistribution(dataset, column)
  if (numeric && distribution) {
    addDistribution(numeric, distribution)
    return charts
  }
  const statistics = columnStatistics(dataset, column)
  switch (statistics.type) {
    case 'date':
      for (const chart of dateCharts(i18n, statistics.dates, total)) addDates(chart)
      break
    case 'category':
      addCategories(statistics.items)
      break
    case 'id':
      addIds(statistics.extra, statistics.repeated)
      break
    case 'text':
      for (const unit of ['character', 'word'] as const) {
        const bars = rangeLabels(i18n, statistics[`${unit}Bars`], false)
        const labels = bars.map(({ label }) => label)
        const short = labels.length <= 12 && labels.every((label) => label.length < 6)
        const mean = unit === 'word' ? statistics.words : statistics.characters
        add(unit, t(`charts.${unit}Count`), [t(`charts.${unit}Mean`, { count: mean })], {
          type: 'bars',
          bars: bars.map(({ label, count }) => ({ label, ...written(count) })),
          edges: short ? undefined : [labels[0], labels[labels.length - 1]],
          adjacent: !short,
        })
      }
  }
  return charts

  function addDistribution(
    numbers: NonNullable<typeof numeric>,
    { discrete, values, bars, boxPlot }: NonNullable<typeof distribution>,
  ) {
    const { min, max, q1, median, q3 } = numbers
    const preferred = prefersLogarithm(numbers)
    const logarithmicRanges = !discrete && preferred ? logarithmicBars(values) : null
    const ranges = logarithmicRanges ?? bars
    const scaleNote = logarithmicRanges ? t('report.logarithmic') : ''
    add(
      'distribution',
      t(discrete ? 'charts.valueFrequency' : 'charts.histogram'),
      [t('report.median', { median }), scaleNote],
      {
        type: 'bars',
        bars: ranges.map(({ from, count }) => ({ label: formatExact(from), ...written(count) })),
        edges: discrete
          ? undefined
          : [shortEdge(ranges[0].from), shortEdge(ranges[ranges.length - 1].to)],
        adjacent: !discrete,
      },
    )
    if (min === max || barsOnly) return

    const logarithmic = Boolean(logarithmicRanges)
    const scaleOf = (log: boolean) => {
      const position = scalePosition(min, max, log)
      const at = (value: number) => position(value) / 100
      return {
        at,
        ticks: axisTicks(min, max, log).map((value) => ({
          at: at(value),
          label: shortNumber(i18n, value),
        })),
        // Üst üste binen adaylar tek nokta olur: binlerce aday PDF'i ağırlaştırmaz.
        dots: (outliers: number[]) => [
          ...new Set(outliers.map((value) => Math.round(at(value) * 400) / 400)),
        ],
      }
    }
    const marks = {
      middle: t('box.middle'),
      median: t('statistics.median.label'),
      outlier: t('box.candidateShort'),
    }
    const { at, ticks, dots } = scaleOf(logarithmic)
    const lowest = boxPlot?.lowerFence ?? -Infinity
    const labels = [
      { label: t('box.minimum'), value: min },
      { label: t('box.quarter'), value: q1 },
      { label: marks.median, value: median },
      { label: t('box.threeQuarters'), value: q3 },
      { label: t('box.maximum'), value: max },
    ].map(({ label, value }) => ({ label, value: shortNumber(i18n, value) }))
    add(
      'box',
      t('charts.boxPlot'),
      [
        !boxPlot
          ? t('box.unavailable')
          : !boxPlot.outlierCount
            ? t('box.noCandidates')
            : boxPlot.lowerFence === null
              ? t('box.aboveLimit', { count: boxPlot.outlierCount, upper: boxPlot.upperFence })
              : t('box.outsideLimits', {
                  count: boxPlot.outlierCount,
                  upper: boxPlot.upperFence,
                  lower: boxPlot.lowerFence,
                }),
        scaleNote,
      ],
      {
        type: 'boxes',
        rows: [
          {
            box: {
              lower: at(boxPlot?.lowerWhisker ?? min),
              q1: at(q1),
              median: at(median),
              q3: at(q3),
              upper: at(boxPlot?.upperWhisker ?? max),
            },
            outliers: boxPlot
              ? dots(values.filter((value) => value < lowest || value > boxPlot.upperFence))
              : [],
            median: shortNumber(i18n, median),
          },
        ],
        ticks,
        labels,
        marks,
        list: labels.map(({ label, value }) => `${label} ${value}`).join(', '),
      },
    )

    const points: [number, number][] = [[0, 0]]
    for (let i = 0; i < values.length;) {
      const x = Math.round(at(values[i]) * 200) / 200
      do i++
      while (i < values.length && Math.round(at(values[i]) * 200) / 200 === x)
      points.push([x, points[points.length - 1][1]], [x, i / values.length])
    }
    const guides = [25, 50, 75, 90].map((share) => {
      const value = values[Math.ceil((share * values.length) / 100) - 1]
      return {
        x: at(value),
        y: share / 100,
        share: formatPercent(share, 100, 0),
        value: shortNumber(i18n, value),
      }
    })
    add('cumulative', t('charts.cumulative'), [t('charts.cumulativeText'), scaleNote], {
      type: 'curve',
      points,
      guides,
      edges: [shortNumber(i18n, min), shortNumber(i18n, max)],
      list: guides.map(({ share, value }) => `${share} ${value}`).join(', '),
    })

    const choices = groupColumns(dataset, column)
    if (!choices) return
    const by = group !== undefined && choices.options.includes(group) ? group : choices.suggested
    const { groups, outlierCount, small, ungrouped } = groupedBoxes(dataset, column, by)
    const scale = scaleOf(preferred)
    const shown = groups.slice(0, maximumGroups)
    add(
      'groups',
      t('report.groupedBoxes'),
      [
        t('groups.compared', { count: outlierCount }),
        groups.length > shown.length
          ? t('report.moreGroups', { count: groups.length - shown.length })
          : '',
        small.groups ? t('groups.small', { count: small.groups, rows: small.rows }) : '',
        ungrouped ? t('groups.ungrouped', { count: ungrouped }) : '',
        preferred ? t('report.logarithmic') : '',
      ],
      {
        type: 'boxes',
        rows: shown.map(({ label, numeric: own, lowerWhisker, upperWhisker, outliers }) => ({
          label,
          box: {
            lower: scale.at(lowerWhisker),
            q1: scale.at(own.q1),
            median: scale.at(own.median),
            q3: scale.at(own.q3),
            upper: scale.at(upperWhisker),
          },
          outliers: scale.dots(outliers.map(({ value }) => value)),
          median: shortNumber(i18n, own.median),
        })),
        ticks: scale.ticks,
        labels: [],
        marks,
        list: shown
          .map(({ label, numeric: own }) => `${label} ${shortNumber(i18n, own.median)}`)
          .join(', '),
      },
      {
        title: t('report.groupedBy', { name: columnName, group: dataset.columns[by].name }),
        group: by,
      },
    )
  }

  function addDates({ id, title, bars, ticks, summary, note, totals = [] }: DateChart) {
    if ('bars' in ticks) {
      add(id, title, [summary, note], {
        type: 'bars',
        bars: bars.map(({ count }, index) => ({ label: ticks.bars[index], ...written(count) })),
        adjacent: false,
      })
      return
    }
    add(id, title, [summary, note], {
      type: 'line',
      points: bars.map(({ count }) => written(count)),
      edges: ticks.edges,
      totals: totals.map(({ label, count }) => ({ label, written: formatNumber(count) })),
      list: bars.map(({ label, count }) => `${label} ${formatNumber(count)}`).join(', '),
    })
  }

  function addCategories(items: { label: string; count: number }[]) {
    const hidden = items.slice(maximumRows)
    const share = (count: number) => ({
      count,
      written: `${formatNumber(count)} · ${formatPercent(count, total, 1)}`,
    })
    const others = (count: number) => t('charts.others', { count })
    add(
      'categories',
      t('charts.categoryShares'),
      [t('charts.distinctValues', { count: items.length })],
      {
        type: 'rows',
        bars: [
          ...items.slice(0, maximumRows).map(({ label, count }) => ({ label, ...share(count) })),
          ...(hidden.length
            ? [
                {
                  label: others(hidden.length),
                  ...share(hidden.reduce((sum, { count }) => sum + count, 0)),
                  rest: true,
                },
              ]
            : []),
        ],
        adjacent: false,
      },
    )
    const { groups, rest } = groupCategories(items)
    if (groups.length < 2) return
    const parts = groups.map(({ label, count }, index): FigurePart => {
      const isRest = rest.length > 0 && index === groups.length - 1
      return part(
        isRest ? others(rest.length) : label,
        count,
        isRest ? 'category-rest' : partColors[index],
      )
    })
    const summary = t('charts.largestShare', {
      name: items[0].label,
      percent: formatPercent(items[0].count, total, 1),
    })
    const list = listOf(parts)
    const center = { value: formatNumber(total), caption: t('charts.presentRecords') }
    add('donut', t('charts.donut'), [summary], { type: 'ring', parts, center, list })
    add('stacked', t('charts.stacked'), [summary], { type: 'stacked', parts, list })
  }

  function addIds(extra: number, repeated: { label: string; count: number; rows: number[] }[]) {
    const parts = [
      part(t('columns.unique'), unique, 'chart-fill'),
      ...(extra ? [part(t('charts.repeated'), extra, 'outlier')] : []),
    ]
    add(
      'identity',
      t('charts.identity'),
      [t('charts.uniqueShare', { percent: formatPercent(unique, total) })],
      {
        type: 'ring',
        parts,
        center: { value: formatNumber(extra), caption: t('charts.repeats') },
        list: listOf(parts),
      },
    )
    if (!repeated.length) return
    const shown = repeated.slice(0, maximumIds)
    add(
      'repeats',
      t('columns.repeatedIds'),
      [
        t('columns.repeatedSummary', { count: repeated.length }),
        repeated.length > shown.length
          ? t('report.moreIds', { count: repeated.length - shown.length })
          : '',
        t('common.excelNote'),
      ],
      {
        type: 'table',
        header: [t('columns.id'), t('columns.times'), t('columns.rows')],
        rows: shown.map(({ label, count, rows }) => [
          label,
          formatNumber(count),
          rows
            .slice(0, shownIdRows)
            .map((row) => formatNumber(row + 1))
            .join(', ') + (rows.length > shownIdRows ? '…' : ''),
        ]),
        list: shown.map(({ label, count }) => `${label} ${formatNumber(count)}`).join(', '),
      },
    )
  }

  function part(label: string, count: number, color: FigureColor): FigurePart {
    const share = formatPercent(count, total, count * 10 < total ? 1 : 0)
    return { label, color, share, ...written(count) }
  }
}

interface Extra {
  title?: string
  group?: number
}

const partColors: FigureColor[] = [
  'category-1',
  'category-2',
  'category-3',
  'category-4',
  'category-5',
  'category-6',
  'category-7',
  'category-rest',
]

const listOf = (parts: FigurePart[]) =>
  parts.map(({ label, share }) => `${label} ${share}`).join(', ')

/** Çubukların altında yazılacak adların aralığı: komşu adlar birbirinin üstüne binmez. */
export function labelStep({ bars }: Pick<BarDrawing, 'bars'>) {
  const longest = Math.max(...bars.map(({ label }) => label.length))
  return Math.ceil(bars.length / (longest > 4 ? 6 : 12))
}

/** Sayılar sığıyorsa boş olmayan her çubukta, sığmıyorsa yalnızca en yüksekte yazılır. */
export function isNumbered(chart: Pick<BarDrawing, 'bars'>, index: number) {
  return (chart.bars.length <= 14 && chart.bars[index].count > 0) || index === peakIndex(chart)
}

/** İlk en yüksek çubuk. */
export function peakIndex({ bars }: Pick<BarDrawing, 'bars'>) {
  const maximum = Math.max(...bars.map(({ count }) => count))
  return bars.findIndex(({ count }) => count === maximum)
}
