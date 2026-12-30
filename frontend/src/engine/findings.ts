import { checks, type Check } from './checks'
import {
  findDateIssues,
  findSpellingIssues,
  isConsistencyColumn,
  type DateCell,
  type SpellingGroup,
  type ValueCount,
} from './consistency'
import { columnNumbers } from './columnNumbers'
import { outlierBounds, shownLowerFence } from './profile'
import { isMissingMarker } from './text'
import type { Dataset, NumericSummary } from './types'

export { checks, type Check, type ValueCount }

interface Evidence {
  /** Bulgunun ilgili olduğu sütunların sırası. */
  columns: number[]
  /** Bulguyu gösteren satırların sırası. */
  rows: number[]
}

// Bulgular yalnızca kod ve sayı taşır. Cümleleri arayüz kurar.
export type Finding =
  | (Evidence & { type: 'inconsistent'; reason: 'dates'; cells: DateCell[] })
  /** `rows` yalnızca en sık yazım dışında kalan kayıtları gösterir. */
  | (Evidence & { type: 'inconsistent'; reason: 'spelling'; groups: SpellingGroup[] })
  | (Evidence & {
      type: 'missing'
      /** Boş hücre sayısı. Yalnızca "N/A" gibi işaretler varsa 0 olur. */
      count: number
      markers: ValueCount[]
      markerCount: number
      markerRows: number[]
    })
  | (Evidence & { type: 'repeat'; extra: number })
  | (Evidence & {
      type: 'constant'
      /** Tamamen boş sütunda `null`. */
      value: string | null
      count: number
    })
  | (Evidence & {
      type: 'outlier'
      count: number
      /** Bütün değerler 0 veya üstündeyse alt sınır uygulanmaz ve `null` olur. */
      lowerFence: number | null
      upperFence: number
    })
  | (Evidence & { type: 'equal'; count: number })

export type FindingOf<Type extends Check> = Extract<Finding, { type: Type }>
export type FindingsReport = { [Type in Check]: FindingOf<Type>[] }

/** Bulgunun kaydedilen kararıyla eşleşen adı. Dosyadan ad veya değer taşımaz. */
export function findingKey(finding: Finding) {
  // Tekrarların tamamı tek kartta durur ve birlikte işaretlenir.
  if (finding.type === 'repeat') return 'repeat'
  const kind = finding.type === 'inconsistent' ? `inconsistent-${finding.reason}` : finding.type
  return `${kind}:${finding.columns.join(',')}`
}

export function isOutlierColumn(data: Dataset, index: number): boolean {
  return data.columns[index]?.outlierCount != null && numericView(data, index) !== null
}

/**
 * Sütunun dolu değerlerinin en az %90'ı sayıysa ve en az 4 sayı varsa sayısal bir görünüm döndürür.
 * Türü sayı olan sütunda bu oran aranmaz.
 */
export function numericView(
  data: Dataset,
  index: number,
): { sorted: number[]; summary: NumericSummary } | null {
  const column = data.columns[index]
  // Özeti çıkarılmamış sütunda yeterince sayı yoktur, hücrelerine bakılmaz.
  if (!column?.numericCandidate || column.kind === 'id' || column.kind === 'date') return null
  const { sorted } = columnNumbers(data, index)
  if (!column.numeric && (sorted.length < 4 || sorted.length / column.present < 0.9)) return null
  return { sorted, summary: column.numericCandidate }
}

const inspectors: { [Type in Check]: (data: Dataset) => FindingOf<Type>[] } = {
  inconsistent: findInconsistentValues,
  missing: findMissing,
  repeat: findRepeatedRows,
  constant: findConstantColumns,
  outlier: findOutliers,
  equal: findEqualColumns,
}

export function inspectDataset<Type extends Check>(data: Dataset, check: Type): FindingOf<Type>[] {
  return inspectors[check](data)
}

function findInconsistentValues(data: Dataset): FindingOf<'inconsistent'>[] {
  return data.columns.flatMap((_, column) => inconsistentIn(data, column))
}

function inconsistentIn(data: Dataset, column: number): FindingOf<'inconsistent'>[] {
  if (!isConsistencyColumn(data, column)) return []
  const evidence = { type: 'inconsistent' as const, columns: [column] }
  if (data.columns[column].kind === 'date') {
    const cells = findDateIssues(data, column)
    if (!cells.length) return []
    return [{ ...evidence, reason: 'dates', rows: cells.map(({ row }) => row), cells }]
  }
  const { groups, rows } = findSpellingIssues(data, column)
  return groups.length ? [{ ...evidence, reason: 'spelling', rows, groups }] : []
}

function findMissing(data: Dataset): FindingOf<'missing'>[] {
  return data.columns.flatMap((column, columnIndex): FindingOf<'missing'>[] => {
    if (!column.present) return []
    const blankRows: number[] = []
    const markerRows: number[] = []
    const markerCounts = new Map<string, number>()
    data.rows.forEach((row, rowIndex) => {
      const value = row[columnIndex].trim()
      if (!value) blankRows.push(rowIndex)
      else if (isMissingMarker(value)) {
        markerRows.push(rowIndex)
        markerCounts.set(value, (markerCounts.get(value) ?? 0) + 1)
      }
    })
    if (!blankRows.length && !markerRows.length) return []
    const markers = [...markerCounts.entries()]
      .map(([value, count]) => ({ value, count }))
      .sort((a, b) => b.count - a.count)
    return [
      {
        type: 'missing',
        columns: [columnIndex],
        rows: blankRows.length ? blankRows : markerRows,
        count: blankRows.length,
        markers,
        markerCount: markerRows.length,
        markerRows,
      },
    ]
  })
}

function findRepeatedRows(data: Dataset): FindingOf<'repeat'>[] {
  const groups = new Map<string, number[]>()
  data.rows.forEach((row, rowIndex) => {
    const key = JSON.stringify(row)
    const rows = groups.get(key)
    if (rows) rows.push(rowIndex)
    else groups.set(key, [rowIndex])
  })
  return [...groups.values()]
    .filter((rows) => rows.length > 1)
    .map((rows) => ({
      type: 'repeat',
      columns: [],
      rows,
      extra: rows.length - 1,
    }))
}

function findConstantColumns(data: Dataset): FindingOf<'constant'>[] {
  return data.columns.flatMap((column, columnIndex): FindingOf<'constant'>[] => {
    if (column.present && column.unique !== 1) return []
    return [
      {
        type: 'constant',
        columns: [columnIndex],
        rows: [],
        value: column.present
          ? data.rows.find((row) => row[columnIndex].trim())![columnIndex]
          : null,
        count: column.present,
      },
    ]
  })
}

function findOutliers(data: Dataset): FindingOf<'outlier'>[] {
  return data.columns.flatMap((_, column) => outliersIn(data, column))
}

function outliersIn(data: Dataset, column: number): FindingOf<'outlier'>[] {
  const view = numericView(data, column)
  const bounds = view && outlierBounds(view.summary, view.sorted.length)
  if (!bounds) return []
  const { lowerFence, upperFence } = bounds
  const rows: number[] = []
  columnNumbers(data, column).byRow.forEach((value, row) => {
    if (value < lowerFence || value > upperFence) rows.push(row)
  })
  if (!rows.length) return []
  return [
    {
      type: 'outlier',
      columns: [column],
      rows,
      count: rows.length,
      lowerFence: shownLowerFence(view.summary, lowerFence),
      upperFence,
    },
  ]
}

function findEqualColumns(data: Dataset): FindingOf<'equal'>[] {
  const candidates = new Map<string, number[]>()
  data.columns.forEach((column, columnIndex) => {
    if (!column.present) return
    const key = JSON.stringify(data.rows.map((row) => row[columnIndex]))
    const columns = candidates.get(key)
    if (columns) columns.push(columnIndex)
    else candidates.set(key, [columnIndex])
  })
  return [...candidates.values()]
    .filter((columns) => columns.length > 1)
    .map((columns) => ({ type: 'equal', columns, rows: [], count: data.rows.length }))
}

/** Altı kontrolün tamamı. Çok kaydı ilgilendiren bulgu önce gelir. */
export function inspectAll(dataset: Dataset): FindingsReport {
  const results = checks.map((key) => {
    const items: Finding[] = inspectDataset(dataset, key)
    if (key !== 'constant' && key !== 'equal') items.sort((a, b) => b.rows.length - a.rows.length)
    return [key, items]
  })
  return Object.fromEntries(results) as FindingsReport
}

/** Çok kaydı ilgilendiren önce gelir, eşitler sütunların sırasında kalır. */
const byImpact = (a: Finding, b: Finding) =>
  b.rows.length - a.rows.length || a.columns[0] - b.columns[0]

/**
 * Yalnızca sütunların türü değiştiyse eski bulguları günceller. Öbür dört kontrol türe bakmaz,
 * büyük dosyada onları yeniden çalıştırmak saniyeler sürer.
 * @param before `report` hesaplanırkenki veri seti, `after` ile aynı satırlar.
 */
export function updateFindings(
  report: FindingsReport,
  before: Dataset,
  after: Dataset,
): FindingsReport {
  const changed = after.columns.flatMap(({ kind }, index) =>
    kind === before.columns[index].kind ? [] : [index],
  )
  if (!changed.length) return report
  const renew = <Item extends Finding>(
    items: Item[],
    inspect: (data: Dataset, column: number) => Item[],
  ) =>
    [
      ...items.filter(({ columns }) => !changed.includes(columns[0])),
      ...changed.flatMap((column) => inspect(after, column)),
    ].sort(byImpact)
  return {
    ...report,
    inconsistent: renew(report.inconsistent, inconsistentIn),
    outlier: renew(report.outlier, outliersIn),
  }
}
