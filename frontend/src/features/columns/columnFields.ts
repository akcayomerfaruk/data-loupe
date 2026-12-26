import type { StatisticId } from '../../components/StatisticHint'
import type { ColumnStatistics } from '../../engine/columnStatistics'
import { outlierBounds, shownLowerFence } from '../../engine/profile'
import type { ColumnProfile } from '../../engine/types'
import type { I18n } from '../../i18n'

export interface Field {
  label: string
  value: string
  /** Yanındaki bilgi düğmesinin açıkladığı ölçü. */
  hint?: StatisticId
  /** Ölçünün bu sütunda ne anlama geldiği. */
  meaning?: string
}

/** Aynı soruyu yanıtlayan ölçüler. */
export interface FieldGroup {
  id: 'filled' | 'spread' | 'shape'
  fields: Field[]
}

/** Bu değerden sonra dağılım gözle görülür biçimde bir yana uzanır. */
const visibleSkewness = 0.5

/** Sütunun türüne göre kartın başındaki en çok dört ölçü ve katlanan satırdaki öbür gruplar. */
export function columnFields(
  { t, formatNumber, formatPercent, formatDate }: I18n,
  column: ColumnProfile,
  stats: ColumnStatistics,
): { main: Field[]; more: FieldGroup[] } {
  const rows = column.present + column.missing
  const optional = (value: number | null) => (value === null ? '—' : formatNumber(value))
  const share = (count: number, total: number) =>
    `${formatNumber(count)} · ${formatPercent(count, total)}`
  const statistic = (hint: StatisticId, value: string, meaning?: string): Field => ({
    label: t(`statistics.${hint}.label`),
    value,
    hint,
    meaning,
  })
  const present = { label: t('columns.present'), value: share(column.present, rows) }
  const missing = { label: t('columns.missing'), value: share(column.missing, rows) }
  const unique = { label: t('columns.unique'), value: share(column.unique, column.present) }
  const filled: FieldGroup = { id: 'filled', fields: [present, missing, unique] }
  const count = (label: string, value: number) => ({ label, value: formatNumber(value) })

  switch (stats.type) {
    case 'number': {
      const n = stats.numeric
      const bounds = outlierBounds(n, column.present)
      const lower = bounds && shownLowerFence(n, bounds.lowerFence)
      return {
        main: [
          { label: t('statistics.median.label'), value: formatNumber(n.median) },
          { label: t('statistics.mean.label'), value: formatNumber(n.mean) },
          { label: t('box.minimum'), value: formatNumber(n.min) },
          { label: t('box.maximum'), value: formatNumber(n.max) },
        ],
        more: [
          filled,
          {
            id: 'spread',
            fields: [
              statistic(
                'lowerQuartile',
                formatNumber(n.q1),
                t('columns.meaning.lowerQuartile', { value: n.q1 }),
              ),
              statistic(
                'upperQuartile',
                formatNumber(n.q3),
                t('columns.meaning.upperQuartile', { value: n.q3 }),
              ),
              statistic(
                'interquartileRange',
                formatNumber(n.q3 - n.q1),
                t('columns.meaning.interquartileRange', { lower: n.q1, upper: n.q3 }),
              ),
              statistic(
                'range',
                formatNumber(n.max - n.min),
                t('columns.meaning.range', { lower: n.min, upper: n.max }),
              ),
              statistic(
                'standardDeviation',
                optional(n.standardDeviation),
                n.standardDeviation === null
                  ? undefined
                  : t('columns.meaning.standardDeviation', {
                      mean: n.mean,
                      value: n.standardDeviation,
                    }),
              ),
            ],
          },
          {
            id: 'shape',
            fields: [
              statistic(
                'skewness',
                optional(n.skewness),
                n.skewness === null
                  ? undefined
                  : t(
                      n.skewness > visibleSkewness
                        ? 'columns.meaning.skewedRight'
                        : n.skewness < -visibleSkewness
                          ? 'columns.meaning.skewedLeft'
                          : 'columns.meaning.symmetric',
                    ),
              ),
              ...(bounds
                ? [
                    statistic(
                      'candidateLimits',
                      lower === null
                        ? t('box.upperOnlyShort', { upper: bounds.upperFence })
                        : t('box.limits', { lower, upper: bounds.upperFence }),
                      t('columns.meaning.candidateLimits', { count: column.outlierCount ?? 0 }),
                    ),
                  ]
                : []),
            ],
          },
        ],
      }
    }
    case 'date': {
      const { days } = stats.dates
      return {
        main: [
          { label: t('columns.firstDate'), value: formatDate(days[0].label, 'day') },
          { label: t('columns.lastDate'), value: formatDate(days[days.length - 1].label, 'day') },
          count(t('statistics.recordDays.label'), days.length),
          count(t('columns.missing'), column.missing),
        ],
        more: [filled],
      }
    }
    case 'category': {
      const single = stats.modes.length === 1
      return {
        main: [
          {
            label: t('columns.mostFrequent'),
            value: single
              ? stats.modes[0].label
              : t('columns.tiedCategories', { count: stats.modes.length }),
          },
          count(t(single ? 'columns.recordCount' : 'columns.eachCount'), stats.peak),
          {
            label: t('columns.presentShare'),
            value: formatPercent(stats.peak, column.present),
          },
          count(t('columns.unique'), column.unique),
        ],
        more: [filled],
      }
    }
    case 'text':
      return {
        main: [
          count(t('columns.meanCharacters'), stats.characters),
          count(t('columns.meanWords'), stats.words),
          {
            label: t('columns.longestText'),
            value: t('columns.characters', { count: stats.longest }),
          },
          count(t('columns.unique'), column.unique),
        ],
        more: [filled],
      }
    case 'id':
      return {
        main: [
          count(t('columns.unique'), column.unique),
          count(t('statistics.repeatedIds.label'), stats.repeated.length),
          count(t('statistics.extraRepeats.label'), stats.extra),
          count(t('statistics.involvedRecords.label'), stats.involved),
        ],
        more: [filled],
      }
    default:
      return { main: [present, missing], more: [] }
  }
}
