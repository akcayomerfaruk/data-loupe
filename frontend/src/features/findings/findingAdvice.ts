import { numericView, type Finding, type FindingOf, type ValueCount } from '../../engine/findings'
import { outlierBounds } from '../../engine/profile'
import { outliersWithinGroups, rankOutliers, type RepeatSummary } from '../../engine/evidence'
import type { ColumnProfile, Dataset, NumericSummary } from '../../engine/types'
import type { I18n } from '../../i18n'
import { differenceList } from './findingText'

export interface Advice {
  /** Ne yapılabileceği. */
  text: string
  /** Gerekçesi ve öbür seçenekler. */
  more?: string
}

function hasOutliers(
  column: ColumnProfile,
  numeric: NumericSummary,
  view: ReturnType<typeof numericView>,
): boolean {
  if (column.outlierCount) return true
  if (!view) return false
  const bounds = outlierBounds(numeric, view.sorted.length)
  if (!bounds) return false
  return (
    view.sorted[0] < bounds.lowerFence || view.sorted[view.sorted.length - 1] > bounds.upperFence
  )
}

function modeValue(dataset: Dataset, columnIndex: number): ValueCount | null {
  const counts = new Map<string, number>()
  for (const row of dataset.rows) {
    const value = row[columnIndex].trim()
    if (!value) continue
    counts.set(value, (counts.get(value) ?? 0) + 1)
  }
  let best: ValueCount | null = null
  for (const [value, count] of counts) {
    if (!best || count > best.count) best = { value, count }
  }
  return best
}

function variantList({ t, formatNumber }: I18n, variants: ValueCount[], limit = 4) {
  const list = variants
    .slice(0, limit)
    .map(({ value, count }) => t('advice.variant', { value, number: formatNumber(count) }))
    .join(', ')
  const count = variants.length - limit
  return count > 0 ? t('advice.moreVariants', { list, count }) : list
}

function inconsistentAdvice(i18n: I18n, item: FindingOf<'inconsistent'>) {
  const { t } = i18n
  const parts: string[] = []
  if (item.reason === 'dates') {
    const formats = item.cells.filter(({ problem }) => problem === 'format').length
    const invalid = item.cells.length - formats
    if (invalid) parts.push(t('advice.invalidDates', { count: invalid }))
    if (formats) parts.push(t('advice.otherFormats', { count: formats }))
  } else {
    const differences = item.groups.flatMap((group) => group.differences)
    if (differences.every((key) => key === 'case')) parts.push(t('advice.spellingCase'))
    else
      parts.push(
        t('advice.spellingDifference', { list: differenceList(i18n, [...new Set(differences)]) }),
      )
    if (differences.some((key) => key !== 'edges')) parts.push(t('advice.spellingCounted'))
    if (differences.includes('edges')) parts.push(t('advice.spellingEdges'))
    if (differences.includes('letters')) parts.push(t('advice.spellingLetters'))
  }
  parts.push(t('advice.fixSource'))
  return parts.join(' ')
}

function missingAdvice(i18n: I18n, dataset: Dataset, item: FindingOf<'missing'>): Advice {
  const { t, formatPercent } = i18n
  const columnIndex = item.columns[0]
  const column = dataset.columns[columnIndex]
  const totalRows = dataset.rows.length
  const { markers, markerCount } = item
  const count = column.missing || markerCount
  const percent = formatPercent(count, totalRows)
  const missingRatio = totalRows ? count / totalRows : 0

  const parts = [t('advice.investigate')]
  const more: string[] = []
  if (column.missing) more.push(t('advice.missingBasis', { count: column.present }))
  const highMissing = missingRatio >= 0.5
  const view = column.numeric ? null : numericView(dataset, columnIndex)
  const numeric = column.numeric ?? view?.summary ?? null

  if (highMissing) {
    parts.push(t('advice.highMissing', { percent }))
  } else if (numeric) {
    const { median, mean } = numeric
    const skewed = Math.abs(numeric.skewness ?? 0) >= 1 || hasOutliers(column, numeric, view)
    parts.push(t('advice.median', { median }))
    more.push(t(skewed ? 'advice.meanSkewed' : 'advice.meanClose', { mean }))
  } else if (column.kind === 'category') {
    const mode = modeValue(dataset, columnIndex)
    if (mode)
      parts.push(
        t('advice.mode', {
          value: mode.value,
          percent: formatPercent(mode.count, column.present),
        }),
      )
  } else if (column.kind === 'text' || column.kind === 'date' || column.kind === 'id') {
    parts.push(t(`advice.${column.kind}`))
  }

  if (!highMissing && missingRatio < 0.05) more.push(t('advice.lowMissing', { count }))

  if (markers.length) {
    // Sütunda boş hücre yoksa asıl mesele işaretin kendisidir.
    const place = column.missing ? more : parts
    const rate = formatPercent(column.missing + markerCount, totalRows)
    if (markerCount === 1)
      place.push(
        t(column.missing ? 'advice.markerAlso' : 'advice.markerOnly', {
          value: markers[0].value,
          percent: rate,
        }),
      )
    else
      place.push(
        t(column.missing ? 'advice.markersAlso' : 'advice.markersOnly', {
          list: variantList(i18n, markers),
          percent: rate,
        }),
      )
  }

  return { text: parts.join(' '), more: more.join(' ') || undefined }
}

/** Tekrarların tamamı tek kartta anlatılır. */
export function repeatAdvice(i18n: I18n, dataset: Dataset, summary: RepeatSummary): Advice {
  const { t, formatNumber } = i18n
  const { extra, tailStart } = summary
  const total = dataset.rows.length
  const parts: string[] = []
  if (tailStart !== null && extra > 1)
    parts.push(
      t('advice.repeatTail', { from: formatNumber(tailStart + 1), to: formatNumber(total) }),
    )
  parts.push(t('advice.repeat'))
  return { text: parts.join(' ') }
}

function constantAdvice({ t }: I18n, dataset: Dataset, item: FindingOf<'constant'>) {
  const column = dataset.columns[item.columns[0]]
  if (!column.present) return t('advice.emptyColumn')
  return t(column.missing ? 'advice.constantWithGaps' : 'advice.constant')
}

function outlierAdvice(i18n: I18n, dataset: Dataset, item: FindingOf<'outlier'>) {
  const { t, formatNumber } = i18n
  const columnIndex = item.columns[0]
  const view = numericView(dataset, columnIndex)
  const summary = dataset.columns[columnIndex].numeric ?? view?.summary ?? null
  const numericCount = view?.sorted.length ?? 0
  const ratio = numericCount ? item.rows.length / numericCount : 0
  const skewed = ratio > 0.05 && (summary?.skewness ?? 0) >= 1

  const parts: string[] = []
  if (skewed) {
    parts.push(t('advice.skewed'))
  } else if (item.rows.length <= 5) {
    const list = rankOutliers(dataset, item)
      .rows.slice(0, 3)
      .map(({ value }) => formatNumber(value))
      .join(', ')
    parts.push(t('advice.fewCandidates', { list: list + (item.rows.length > 3 ? '…' : '.') }))
  } else {
    parts.push(t('advice.candidates'))
  }

  const within = outliersWithinGroups(dataset, item)
  if (within)
    parts.push(
      t('advice.withinGroups', {
        name: dataset.columns[within.column].name,
        count: within.count,
        total: formatNumber(item.count),
      }),
    )
  else if (skewed) parts.push(t('advice.skewedNext'))
  return parts.join(' ')
}

/** Karttaki öneri. Tekrarlar için `repeatAdvice` kullanılır. */
export function advice(
  i18n: I18n,
  dataset: Dataset,
  item: Exclude<Finding, { type: 'repeat' }>,
): Advice {
  switch (item.type) {
    case 'inconsistent':
      return { text: inconsistentAdvice(i18n, item) }
    case 'missing':
      return missingAdvice(i18n, dataset, item)
    case 'constant':
      return { text: constantAdvice(i18n, dataset, item) }
    case 'outlier':
      return { text: outlierAdvice(i18n, dataset, item) }
    case 'equal':
      return { text: i18n.t(item.columns.length === 2 ? 'advice.equalPair' : 'advice.equalMany') }
  }
}
