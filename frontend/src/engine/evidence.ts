import { numericView, type FindingOf } from './findings'
import { groupColumns, groupedBoxes } from './groupedBoxes'
import type { MissingMap } from './missingMap'
import { parseNumericValue } from './profile'
import type { Dataset } from './types'

const shareParts = 4

/**
 * Boşluklar dosyanın geneline yayılmış mı? Dosya dört eşit parçaya ayrılır. Her parçada, eşit
 * dağılsaydı düşecek payın en az yarısı bulunmalıdır. 20'den az boşlukta bir şey söylenmez.
 */
export function gapsAreSpread({ columns }: MissingMap) {
  const boxes = columns[0]?.counts.length ?? 0
  if (boxes < 2 * shareParts) return false
  const parts = Array<number>(shareParts).fill(0)
  for (const { counts } of columns)
    counts.forEach((count, box) => (parts[Math.floor((box * shareParts) / boxes)] += count))
  const total = parts.reduce((sum, count) => sum + count, 0)
  return total >= 20 && Math.min(...parts) >= total / shareParts / 2
}

export interface RepeatSummary {
  /** Satırlar dizideki yerleridir. `copies`, ilk satırdan sonraki aynı satırlardır. */
  groups: { first: number; copies: number[] }[]
  extra: number
  /** Satırı tanımaya yarayan ilk kimlik sütunu. */
  idColumn: number | null
  /** Kopyaların tamamı dosyanın sonunda arka arkayaysa ilk kopyanın yeri. */
  tailStart: number | null
  /** Toplamı kopyalar yüzünden en çok artan sayısal sütun. */
  inflated: { column: number; amount: number } | null
}

export function summarizeRepeats(dataset: Dataset, items: FindingOf<'repeat'>[]): RepeatSummary {
  const groups = items
    .map(({ rows: [first, ...copies] }) => ({ first, copies }))
    .sort((a, b) => a.first - b.first)
  const extra = groups.reduce((sum, { copies }) => sum + copies.length, 0)
  const copies = new Set(groups.flatMap((group) => group.copies))
  const start = dataset.rows.length - extra
  let atEnd = extra > 0
  for (const row of copies) if (row < start) atEnd = false

  const decimalComma = dataset.delimiter !== ','
  let inflated: RepeatSummary['inflated'] = null
  dataset.columns.forEach(({ kind }, column) => {
    if (kind !== 'number') return
    let amount = 0
    for (const row of copies)
      amount += parseNumericValue(dataset.rows[row][column].trim(), decimalComma) ?? 0
    if (amount > (inflated?.amount ?? 0)) inflated = { column, amount }
  })
  const idColumn = dataset.columns.findIndex(({ kind }) => kind === 'id')
  return {
    groups,
    extra,
    idColumn: idColumn < 0 ? null : idColumn,
    tailStart: atEnd ? start : null,
    inflated,
  }
}

export interface OutlierChart {
  /** `inside` sınırların içinde, `outside` dışında kalan kayıt sayısıdır. */
  bars: { from: number; to: number; inside: number; outside: number }[]
  from: number
  to: number
  /** Eksende gösterilen sınırlar. `position`, yatay eksendeki yüzdedir. */
  limits: { side: 'lower' | 'upper'; value: number; position: number }[]
}

const maximumBars = 32

/** Bütün değerlerin dağılımı. Sınırın içindeki ve dışındaki kayıtlar ayrı sayılır. */
export function outlierChart(dataset: Dataset, item: FindingOf<'outlier'>): OutlierChart {
  const { sorted } = numericView(dataset, item.columns[0])!
  const min = sorted[0]
  const max = sorted[sorted.length - 1]
  const { lowerFence, upperFence } = item
  // Sıfıra yakın başlayan değerlerde eksen sıfırdan başlar.
  const from = min > 0 && min < max / 10 ? 0 : min
  const span = max - from
  const whole = Number.isSafeInteger(span + 1) && sorted.every(Number.isInteger)
  const size = whole ? Math.ceil((span + 1) / maximumBars) : span / maximumBars
  const count = whole ? Math.ceil((span + 1) / size) : maximumBars
  const bars = Array.from({ length: count }, (_, index) => {
    const start = from + index * size
    return {
      from: start,
      to: whole ? Math.min(max, start + size - 1) : index === count - 1 ? max : start + size,
      inside: 0,
      outside: 0,
    }
  })
  for (const value of sorted) {
    const bar = bars[Math.max(0, Math.min(count - 1, Math.floor((value - from) / size)))]
    if (value > upperFence || (lowerFence !== null && value < lowerFence)) bar.outside++
    else bar.inside++
  }
  const position = (edge: number) => (100 * (edge - from)) / (whole ? count * size : span)
  const limits: OutlierChart['limits'] = []
  if (lowerFence !== null && min < lowerFence)
    limits.push({
      side: 'lower',
      value: lowerFence,
      position: position(whole ? Math.ceil(lowerFence) : lowerFence),
    })
  if (max > upperFence)
    limits.push({
      side: 'upper',
      value: upperFence,
      position: position(whole ? Math.floor(upperFence) + 1 : upperFence),
    })
  return { bars, from, to: max, limits }
}

export interface RankedOutliers {
  /** Sınırdan en uzak olandan başlar. */
  rows: { row: number; value: number }[]
  side: 'upper' | 'lower' | 'both'
}

export function rankOutliers(dataset: Dataset, item: FindingOf<'outlier'>): RankedOutliers {
  const { columns, lowerFence, upperFence } = item
  const decimalComma = dataset.delimiter !== ','
  const rows = item.rows.map((row) => {
    const value = parseNumericValue(dataset.rows[row][columns[0]].trim(), decimalComma)!
    const above = value > upperFence
    return { row, value, above, distance: above ? value - upperFence : (lowerFence ?? 0) - value }
  })
  const above = rows.filter((entry) => entry.above).length
  rows.sort((a, b) => b.distance - a.distance || a.row - b.row)
  return {
    rows: rows.map(({ row, value }) => ({ row, value })),
    side: above === rows.length ? 'upper' : above ? 'both' : 'lower',
  }
}

/**
 * Her kaydı kendi grubuyla karşılaştırınca aday sayısı azalıyor mu? Azalıyorsa grup sütunu ve yeni
 * sayı döner. Kayıtların %1'inden çoğu bir gruba konamıyorsa sayı yanıltıcı olur, `null` döner.
 */
export function outliersWithinGroups(dataset: Dataset, item: FindingOf<'outlier'>) {
  const [column] = item.columns
  const groups = groupColumns(dataset, column)
  if (!groups) return null
  const { outlierCount, small, ungrouped } = groupedBoxes(dataset, column, groups.suggested)
  if (small.rows + ungrouped > dataset.rows.length / 100 || outlierCount >= item.count) return null
  return { column: groups.suggested, count: outlierCount }
}
