import { outlierBounds, parseNumericValue, summarize } from './profile'
import type { Dataset, NumericSummary } from './types'

/** Çeyrekleri anlamlı olsun diye bir grupta bulunması gereken en az değer. */
const minimumGroupSize = 4

export interface GroupBox {
  label: string
  count: number
  numeric: NumericSummary
  lowerWhisker: number
  upperWhisker: number
  /** Kendi grubunun sınırları dışında kalan kayıtlar. `row`, satırın dizideki yeridir. */
  outliers: { row: number; value: number }[]
}

export interface GroupedBoxes {
  /** Medyanı en yüksek olandan başlar. */
  groups: GroupBox[]
  outlierCount: number
  /** Dörtten az değeri olduğu için çizilmeyen gruplar. */
  small: { groups: number; rows: number }
  /** Sayısı olan ama grubu boş kayıtlar. */
  ungrouped: number
}

/** Sayısal sütunu, kategori sütununun her değeri için ayrı kutu grafiğine çevirir. */
export function groupedBoxes(dataset: Dataset, numberColumn: number, groupColumn: number) {
  const decimalComma = dataset.delimiter !== ','
  const members = new Map<string, { row: number; value: number }[]>()
  const result: GroupedBoxes = {
    groups: [],
    outlierCount: 0,
    small: { groups: 0, rows: 0 },
    ungrouped: 0,
  }
  dataset.rows.forEach((cells, row) => {
    const value = parseNumericValue(cells[numberColumn].trim(), decimalComma)
    if (value === null) return
    const label = cells[groupColumn].trim()
    if (!label) {
      result.ungrouped++
      return
    }
    const group = members.get(label)
    if (group) group.push({ row, value })
    else members.set(label, [{ row, value }])
  })
  for (const [label, items] of members) {
    if (items.length < minimumGroupSize) {
      result.small.groups++
      result.small.rows += items.length
      continue
    }
    const sorted = items.map(({ value }) => value).sort((a, b) => a - b)
    const numeric = summarize(sorted)
    const { lowerFence, upperFence } = outlierBounds(numeric, sorted.length) ?? {
      lowerFence: -Infinity,
      upperFence: Infinity,
    }
    const outliers = items.filter(({ value }) => value < lowerFence || value > upperFence)
    const above = outliers.filter(({ value }) => value > upperFence).length
    result.outlierCount += outliers.length
    result.groups.push({
      label,
      count: sorted.length,
      numeric,
      lowerWhisker: sorted.find((value) => value >= lowerFence)!,
      upperWhisker: sorted[sorted.length - 1 - above],
      outliers,
    })
  }
  result.groups.sort((a, b) => b.numeric.median - a.numeric.median)
  return result
}

const maximumGroups = 50
const sampleSize = 20000

/**
 * Sayısal sütunun hangi kategorilere göre incelenebileceği. `suggested`, değerleri birbirinden en
 * çok ayıran sütundur (sıra sayılarıyla, grup sayısına göre düzeltilmiş açıklanan değişim payı).
 * Çok satırlı dosyada eşit aralıklı bir örneklem kullanılır. Uygun kategori yoksa `null` döner.
 */
export function groupColumns(dataset: Dataset, numberColumn: number) {
  const candidates = dataset.columns.flatMap(({ kind, unique }, index) =>
    kind === 'category' && unique > 1 && unique <= maximumGroups ? [index] : [],
  )
  if (!candidates.length) return null
  const decimalComma = dataset.delimiter !== ','
  const step = Math.ceil(dataset.rows.length / sampleSize)
  const sample: { cells: string[]; value: number; rank: number }[] = []
  for (let row = 0; row < dataset.rows.length; row += step) {
    const cells = dataset.rows[row]
    const value = parseNumericValue(cells[numberColumn].trim(), decimalComma)
    if (value !== null) sample.push({ cells, value, rank: 0 })
  }
  sample.sort((a, b) => a.value - b.value)
  for (let start = 0; start < sample.length;) {
    let end = start
    while (end < sample.length && sample[end].value === sample[start].value) end++
    for (let i = start; i < end; i++) sample[i].rank = (start + end - 1) / 2
    start = end
  }

  const options: number[] = []
  let suggested = -1
  let best = -Infinity
  for (const column of candidates) {
    const groups = new Map<string, { count: number; sum: number }>()
    let count = 0
    let sum = 0
    let squares = 0
    for (const { cells, rank } of sample) {
      const label = cells[column].trim()
      if (!label) continue
      const group = groups.get(label) ?? { count: 0, sum: 0 }
      group.count++
      group.sum += rank
      groups.set(label, group)
      count++
      sum += rank
      squares += rank * rank
    }
    const sizes = [...groups.values()]
    if (sizes.filter((group) => group.count >= minimumGroupSize).length < 2) continue
    options.push(column)
    const mean = (sum * sum) / count
    const between = sizes.reduce((total, group) => total + group.sum ** 2 / group.count, -mean)
    const variation = squares - mean
    const explained = variation > 0 ? between / variation : 0
    const score = 1 - ((1 - explained) * (count - 1)) / (count - sizes.length)
    if (score > best + 1e-12) {
      best = score
      suggested = column
    }
  }
  return options.length ? { options, suggested } : null
}
