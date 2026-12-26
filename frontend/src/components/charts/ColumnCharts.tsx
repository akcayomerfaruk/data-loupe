import { useMemo, useState, type ReactNode } from 'react'
import { groupCategories } from '../../engine/chartData'
import { columnStatistics, type ColumnStatistics } from '../../engine/columnStatistics'
import type { describeNumericDistribution } from '../../engine/exploration'
import { logarithmicBars, prefersLogarithm, trimmedBars } from '../../engine/scales'
import type { ChartBar, Dataset, RangeBar } from '../../engine/types'
import { useI18n, type I18n } from '../../i18n'
import { SelectBox } from '../SelectBox'
import { BarChart } from './BarChart'
import { rangeLabels, shortNumber } from './barLabels'
import { BarRows } from './BarRows'
import { BoxPlot } from './BoxPlot'
import { CategoryChart } from './CategoryChart'
import { ChartFrame } from './ChartFrame'
import './charts.css'
import { CumulativeChart } from './CumulativeChart'
import { dateCharts } from './dateCharts'
import { Histogram } from './Histogram'
import { RingChart, type Part } from './RingChart'
import { StackedBar } from './StackedBar'

type HistogramScale = 'logarithmic' | 'linear' | 'trimmed'
type Distribution = ReturnType<typeof describeNumericDistribution>

interface Chart {
  id: string
  /** Kart bütün genişliği kaplar. */
  wide?: boolean
  render: (action?: ReactNode) => ReactNode
}

interface Source {
  dataset: Dataset
  index: number
  distribution: Distribution
  /** Sütunun hesaplanmış ölçüleri varsa yeniden hesaplanmaz. */
  prepared?: ColumnStatistics
}

// Renkler temaya göre `styles/tokens.css` içinden gelir.
const partColor = (index: number) => `var(--category-${index + 1})`

function lengthChart(
  { t }: I18n,
  unit: 'character' | 'word',
  name: string,
  stats: Extract<ColumnStatistics, { type: 'text' }>,
  bars: ChartBar[],
  total: number,
): Chart {
  const examples = stats[`${unit}Bars`]
  const labels = bars.map(({ label }) => label)
  return {
    id: unit,
    render: (action) => (
      <BarChart
        title={t(`charts.${unit}Count`)}
        action={action}
        name={name}
        bars={bars}
        total={total}
        scale="value"
        summary={t(`charts.${unit}Mean`, {
          count: unit === 'word' ? stats.words : stats.characters,
        })}
        ticks={
          labels.length <= 12 && labels.every((label) => label.length < 6)
            ? { bars: labels }
            : { edges: [labels[0], labels[labels.length - 1]] }
        }
        detail={(index) => (
          <>
            <strong>
              {t(`charts.${unit}Range`, {
                range: labels[index],
                records: t('common.records', { count: bars[index].count }),
              })}
            </strong>
            {examples[index].example ? (
              <span translate="no">{t('charts.quoted', { value: examples[index].example })}</span>
            ) : null}
          </>
        )}
      />
    ),
  }
}

function useCharts(
  { dataset, index, distribution, prepared }: Source,
  scalePicker: boolean,
): Chart[] {
  const i18n = useI18n()
  const [chosen, setChosen] = useState<HistogramScale | null>(null)
  const column = dataset.columns[index]
  const stats = useMemo(
    () => (distribution ? null : (prepared ?? columnStatistics(dataset, index))),
    [distribution, prepared, dataset, index],
  )

  return useMemo(() => {
    const { t, formatNumber, formatPercent } = i18n
    const { name, present: total, numeric } = column

    if (distribution && numeric) {
      const { discrete, values } = distribution
      const logarithmic = discrete ? null : logarithmicBars(values)
      const trimmed = discrete ? null : trimmedBars(values, numeric)
      const scales: HistogramScale[] = [
        ...(logarithmic ? (['logarithmic'] as const) : []),
        'linear',
        ...(trimmed ? (['trimmed'] as const) : []),
      ]
      const usual = logarithmic && prefersLogarithm(numeric) ? 'logarithmic' : 'linear'
      const scale = chosen && scales.includes(chosen) ? chosen : usual
      const isLogarithmic = scale === 'logarithmic'
      const ranges: RangeBar[] =
        (isLogarithmic ? logarithmic : scale === 'trimmed' ? trimmed?.bars : null) ??
        distribution.bars
      const charts: Chart[] = []

      if (discrete) {
        const bars = rangeLabels(i18n, ranges, true)
        const labels = bars.map(({ label }) => label)
        const peak = bars.reduce((most, bar) => (bar.count > most.count ? bar : most))
        const short = labels.every((label) => label.length < 7)
        charts.push({
          id: 'frequency',
          render: (action) => (
            <BarChart
              title={t('charts.valueFrequency')}
              action={action}
              name={name}
              bars={bars}
              total={total}
              scale="value"
              summary={t('charts.peakValue', {
                value: peak.label,
                records: t('common.records', { count: peak.count }),
              })}
              ticks={
                short
                  ? { bars: labels }
                  : {
                      edges: [
                        shortNumber(i18n, ranges[0].from),
                        shortNumber(i18n, ranges[ranges.length - 1].to),
                      ],
                    }
              }
            />
          ),
        })
      } else {
        const picker =
          scalePicker && scales.length > 1 ? (
            <SelectBox<HistogramScale>
              label={t('charts.scale')}
              searchable={false}
              value={scale}
              onChange={setChosen}
              options={scales.map((value) => ({ value, label: t(`charts.scales.${value}`) }))}
            />
          ) : undefined
        charts.push({
          id: 'histogram',
          render: (action) => (
            <Histogram
              // Ölçek değişince seçili yer başka bir değeri gösterirdi.
              key={scale}
              title={t('charts.histogram')}
              action={action ?? picker}
              name={name}
              ranges={ranges}
              values={values}
              median={numeric.median}
              note={
                scale === 'trimmed' && trimmed
                  ? t('charts.hidden', { count: trimmed.hidden })
                  : isLogarithmic
                    ? t('charts.logarithmicScale')
                    : undefined
              }
            />
          ),
        })
      }
      if (numeric.min < numeric.max)
        charts.push(
          {
            id: 'box',
            render: () => (
              <BoxPlot
                title={t('charts.boxPlot')}
                numeric={numeric}
                distribution={distribution}
                logarithmic={isLogarithmic}
              />
            ),
          },
          {
            id: 'cumulative',
            wide: true,
            render: () => (
              <CumulativeChart
                key={String(isLogarithmic)}
                title={t('charts.cumulative')}
                values={values}
                logarithmic={isLogarithmic}
              />
            ),
          },
        )
      return charts
    }

    if (stats?.type === 'category') {
      const { items } = stats
      const charts: Chart[] = [
        {
          id: 'categories',
          render: (action) => (
            <CategoryChart
              title={t('charts.categoryShares')}
              action={action}
              bars={items}
              total={total}
            />
          ),
        },
      ]
      const { groups, rest } = groupCategories(items)
      if (groups.length > 1) {
        const parts: Part[] = groups.map(({ label, count }, i) =>
          rest.length && i === groups.length - 1
            ? {
                label: t('charts.others', { count: rest.length }),
                count,
                color: 'var(--category-rest)',
              }
            : { label, count, color: partColor(i) },
        )
        const summary = t('charts.largestShare', {
          name: items[0].label,
          percent: formatPercent(items[0].count, total, 1),
        })
        charts.push(
          {
            id: 'donut',
            render: () => (
              <RingChart
                title={t('charts.donut')}
                summary={summary}
                parts={parts}
                center={{ value: formatNumber(total), caption: t('charts.presentRecords') }}
              />
            ),
          },
          {
            id: 'stacked',
            wide: true,
            render: () => (
              <StackedBar title={t('charts.stacked')} summary={summary} parts={parts} />
            ),
          },
        )
      }
      return charts
    }

    if (stats?.type === 'date')
      return dateCharts(i18n, stats.dates, total).map(
        ({ id, title, bars, ticks, summary, note, average, marked, totals, line }): Chart => {
          const dated = bars.reduce((sum, { count }) => sum + count, 0)
          if (id === 'weekdays')
            return {
              id,
              render: () => (
                <ChartFrame title={title} summary={summary} note={note}>
                  <BarRows
                    bars={bars}
                    longest={Math.max(...bars.map(({ count }) => count))}
                    marked={marked?.[0]}
                    label={title}
                  />
                </ChartFrame>
              ),
            }
          return {
            id,
            wide: line || bars.length > 16,
            render: (action) => (
              <BarChart
                title={title}
                action={action}
                name={name}
                bars={bars}
                total={dated}
                scale="date"
                ticks={ticks}
                summary={
                  average === undefined
                    ? summary
                    : `${summary}. ${t('charts.average', { number: formatNumber(Math.round(average)) })}`
                }
                note={note}
                average={average}
                marked={marked}
                line={line}
              >
                {totals?.length ? (
                  <dl className="period-totals">
                    {totals.map(({ label, count }) => (
                      <div key={label}>
                        <dt>{label}</dt>
                        <dd>{formatNumber(count)}</dd>
                      </div>
                    ))}
                  </dl>
                ) : null}
              </BarChart>
            ),
          }
        },
      )

    if (stats?.type === 'id') {
      const { extra } = stats
      const parts: Part[] = [
        { label: t('columns.unique'), count: column.unique, color: 'var(--chart-fill)' },
        ...(extra ? [{ label: t('charts.repeated'), count: extra, color: 'var(--outlier)' }] : []),
      ]
      return [
        {
          id: 'identity',
          render: (action) => (
            <RingChart
              title={t('charts.identity')}
              action={action}
              summary={t('charts.uniqueShare', { percent: formatPercent(column.unique, total) })}
              parts={parts}
              center={{
                value: formatNumber(extra),
                caption: t('charts.repeats'),
                tone: extra ? 'attention' : 'good',
              }}
            />
          ),
        },
      ]
    }

    if (stats?.type === 'text')
      return (['character', 'word'] as const).map((unit) =>
        lengthChart(i18n, unit, name, stats, rangeLabels(i18n, stats[`${unit}Bars`], false), total),
      )

    return [
      {
        id: 'empty',
        render: (action) => <ChartFrame title={name} action={action} summary={t('charts.empty')} />,
      },
    ]
  }, [i18n, column, distribution, stats, chosen, scalePicker])
}

/** Sütunun yalnızca ana grafiği. Sağ üstte sütun seçimi gibi bir araç durabilir. */
export function MainChart({ action, ...source }: Source & { action: ReactNode }) {
  const [main] = useCharts(source, false)
  return main.render(action)
}

/** Sütunun türüne uyan bütün grafikler, yan yana kartlarda. */
export function ColumnCharts({
  children,
  ...source
}: Source & {
  /** Grafiklerle aynı ızgarada duran başka kartlar. */
  children?: ReactNode
}) {
  const charts = useCharts(source, true)
  return (
    <div className="chart-grid">
      {charts.map(({ id, wide, render }) => (
        <div key={id} data-chart={id} data-wide={wide}>
          {render()}
        </div>
      ))}
      {children}
    </div>
  )
}
