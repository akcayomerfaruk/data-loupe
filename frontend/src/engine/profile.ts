import { inferKind } from './columnTypes'
import { dateKey, mainDateFormat } from './dates'
import { isShortValue, isMissingMarker } from './text'
import type { ColumnProfile, NumericSummary, RangeBar, Dataset } from './types'

export const currentProfileVersion = 9

export function parseNumericValue(value: string, decimalComma: boolean) {
  const grouped = decimalComma && /^[+-]?[1-9]\d{0,2}(?:\.\d{3})+(?:,\d+)?$/.test(value)
  const normalized = grouped
    ? value.replaceAll('.', '').replace(',', '.')
    : decimalComma
      ? value.replace(',', '.')
      : value
  const decimal = /^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?$/i
  if (!decimal.test(normalized) || /^[+-]?0\d/.test(normalized)) return null
  const number = Number(normalized)
  // Tam tutulamayacak kadar uzun numaralar dosyada yazıldığı gibi, metin olarak kalır.
  if (!Number.isFinite(number) || (Number.isInteger(number) && !Number.isSafeInteger(number)))
    return null
  return number
}

function percentile(sorted: number[], fraction: number) {
  const index = fraction * (sorted.length - 1)
  const lower = Math.floor(index)
  const upper = Math.ceil(index)
  return sorted[lower] * (1 - (index - lower)) + sorted[upper] * (index - lower)
}

/** Türkçe dosyada ayırıcı noktalı virgül veya sekmedir, çünkü virgül sayıların içindedir. */
export const usesDecimalComma = ({ delimiter }: Pick<Dataset, 'delimiter'>) => delimiter !== ','

export function summarize(sorted: number[]): NumericSummary {
  const min = sorted[0]
  const max = sorted[sorted.length - 1]
  const scale = Math.max(Math.abs(min), Math.abs(max)) || 1
  let mean = 0
  let varianceSum = 0
  sorted.forEach((value, index) => {
    const scaled = value / scale
    const delta = scaled - mean
    mean += delta / (index + 1)
    varianceSum += delta * (scaled - mean)
  })
  const count = sorted.length
  const sd = count > 1 ? Math.sqrt(Math.max(0, varianceSum / (count - 1))) : 0
  // Düzeltilmiş Fisher–Pearson katsayısı. Büyük sayılar taşmasın diye varyans gibi ölçeklenir.
  const skew =
    count >= 3 && sd > 0
      ? (sorted.reduce((sum, value) => sum + ((value / scale - mean) / sd) ** 3, 0) * count) /
        ((count - 1) * (count - 2))
      : NaN
  return {
    skewness: Number.isFinite(skew) ? (Math.abs(skew) < 1e-12 ? 0 : skew) : null,
    min,
    max,
    mean: mean * scale,
    standardDeviation: count > 1 ? sd * scale : null,
    q1: percentile(sorted, 0.25),
    median: percentile(sorted, 0.5),
    q3: percentile(sorted, 0.75),
  }
}

export function outlierBounds({ q1, q3 }: NumericSummary, present: number) {
  const iqr = q3 - q1
  if (present < 4 || iqr <= 0) return null
  return { lowerFence: q1 - 1.5 * iqr, upperFence: q3 + 1.5 * iqr }
}

/** Değerler negatif değilse sıfırın altındaki alt sınır bir şey anlatmaz, `null` olur. */
export function shownLowerFence({ min }: NumericSummary, lowerFence: number) {
  return min >= 0 && lowerFence < 0 ? null : lowerFence
}

export function integerBins(min: number, max: number) {
  const span = max - min
  const size = Math.ceil((span + 1) / 12)
  const bars = Array.from({ length: Math.ceil((span + 1) / size) }, (_, index) => {
    const lo = min + index * size
    return { from: lo, to: Math.min(max, lo + size - 1), count: 0 }
  })
  return { size, bars }
}

/** Yazılan sayı biçimi arayüz diline bağlıdır: 1.234,5 veya 1,234.5. */
export function parseNumberInput(text: string, decimalComma: boolean) {
  const grouped = !decimalComma && /^[+-]?[1-9]\d{0,2}(?:,\d{3})+(?:\.\d+)?$/.test(text)
  return parseNumericValue(grouped ? text.replaceAll(',', '') : text, decimalComma)
}

function distribution(
  sorted: number[],
  numeric: Pick<NumericSummary, 'min' | 'max'> & Partial<NumericSummary>,
): RangeBar[] {
  const { min, max } = numeric
  if (max === min) return [{ from: min, to: min, count: sorted.length }]
  const span = max - min
  if (Number.isSafeInteger(span + 1) && sorted.every(Number.isInteger)) {
    const { size, bars } = integerBins(min, max)
    for (const value of sorted) bars[Math.floor((value - min) / size)].count++
    return bars
  }
  const suggestedWidth = (2 * ((numeric.q3 ?? 0) - (numeric.q1 ?? 0))) / Math.cbrt(sorted.length)
  const estimate = suggestedWidth > 0 ? span / suggestedWidth : Math.sqrt(sorted.length)
  const bins = Math.min(12, Math.max(5, Math.ceil(Number.isFinite(estimate) ? estimate : 12)))
  const scale = Math.max(Math.abs(min), Math.abs(max))
  const start = min / scale
  const width = (max / scale - start) / bins
  if (width === 0) return [{ from: min, to: max, count: sorted.length }]
  const counts = Array<number>(bins).fill(0)
  for (const value of sorted) {
    const index = Math.floor((value / scale - start) / width)
    counts[Math.min(bins - 1, Math.max(0, index))]++
  }
  const boundary = (index: number) => {
    const fraction = index / bins
    return min * (1 - fraction) + max * fraction
  }
  return counts.map((count, index) => ({
    from: boundary(index),
    to: boundary(index + 1),
    count,
  }))
}

function dateCoverage(values: Iterable<string>) {
  let first = '',
    last = ''
  const years = new Set<string>()
  for (const value of values) {
    const day = dateKey(value)
    if (!day) continue
    if (!first || day < first) first = day
    if (day > last) last = day
    years.add(day.slice(0, 4))
  }
  return { first, last, years: years.size }
}

type ProfileStep = 'types' | 'statistics'

/** Sürmekte olan adım ve biten sütun sayısı. */
export interface ProfileProgress {
  step: ProfileStep
  rows: number
  columns: number
  done: number
}

/** Bir sütunun değerlerini sayar ve türünü belirler. */
function readColumn(name: string, index: number, rows: string[][], decimalComma: boolean) {
  const frequencies = new Map<string, number>()
  const nonMarkerFrequencies = new Map<string, number>()
  const numbers: number[] = []
  let present = 0
  let markerCount = 0
  for (const row of rows) {
    const value = row[index].trim()
    if (!value) continue
    present++
    frequencies.set(value, (frequencies.get(value) ?? 0) + 1)
    if (isMissingMarker(value)) {
      markerCount++
      continue
    }
    nonMarkerFrequencies.set(value, (nonMarkerFrequencies.get(value) ?? 0) + 1)
    const number = parseNumericValue(value, decimalComma)
    if (number !== null) numbers.push(number)
  }

  const nonMarkerPresent = present - markerCount
  const allNumeric = numbers.length > 0 && numbers.length === nonMarkerPresent
  const mostlyNumeric =
    numbers.length >= 4 && nonMarkerPresent > 0 && numbers.length / nonMarkerPresent >= 0.9
  const shortValues = present > 0 && Array.from(frequencies.keys()).every(isShortValue)
  const kind = inferKind(name, {
    values: allNumeric ? nonMarkerFrequencies : frequencies,
    present: allNumeric ? nonMarkerPresent : present,
    numeric: allNumeric,
    dates: mainDateFormat(nonMarkerFrequencies) !== null,
    short: shortValues,
  })
  return {
    name,
    kind,
    present,
    shortValues,
    frequencies,
    numbers: allNumeric || mostlyNumeric ? numbers : [],
  }
}

function measureColumn(
  { name, kind, present, shortValues, frequencies, numbers }: ReturnType<typeof readColumn>,
  rowCount: number,
): ColumnProfile {
  const sorted = numbers.sort((a, b) => a - b)
  const numericCandidate = sorted.length ? summarize(sorted) : null
  const bars = numericCandidate ? distribution(sorted, numericCandidate) : []
  const counts = [...frequencies.values()].sort((a, b) => b - a)
  const topCounts = counts.slice(0, 8)
  const firstSingle = counts.indexOf(1)
  const singletonCount = firstSingle < 0 ? 0 : counts.length - firstSingle
  const calendar = kind === 'date' ? dateCoverage(frequencies.keys()) : null
  const rare = { categories: 0, rows: 0 }
  for (const count of counts) {
    if (count * 100 < present) {
      rare.categories++
      rare.rows += count
    }
  }
  const bounds = numericCandidate && outlierBounds(numericCandidate, sorted.length)
  const outlierCount = bounds
    ? sorted.reduce(
        (n, value) => (value < bounds.lowerFence || value > bounds.upperFence ? n + 1 : n),
        0,
      )
    : null
  return {
    name,
    kind,
    inferred: kind,
    present,
    missing: rowCount - present,
    unique: frequencies.size,
    shortValues,
    calendar,
    rare,
    numericCandidate,
    numeric: kind === 'number' ? numericCandidate : null,
    bars,
    topCounts,
    singletonCount,
    outlierCount,
  }
}

export function profileData(
  names: string[],
  rows: string[][],
  decimalComma: boolean,
  onProgress?: (progress: ProfileProgress) => void,
) {
  const report = (step: ProfileStep, done: number) =>
    onProgress?.({ step, rows: rows.length, columns: names.length, done })
  report('types', 0)
  const contents = names.map((name, index) => {
    const content = readColumn(name, index, rows, decimalComma)
    report('types', index + 1)
    return content
  })
  report('statistics', 0)
  const columns: ColumnProfile[] = []
  // Ölçülen sütunun değer listesi hemen bırakılır, büyük dosyada bellek dolmaz.
  for (let content = contents.shift(); content; content = contents.shift()) {
    columns.push(measureColumn(content, rows.length))
    report('statistics', columns.length)
  }

  return {
    columns,
    missingCells: columns.reduce((total, column) => total + column.missing, 0),
    duplicateRows: rows.length - new Set(rows.map((row) => JSON.stringify(row))).size,
  }
}
