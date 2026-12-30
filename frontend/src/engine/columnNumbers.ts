import { parseNumericValue, usesDecimalComma } from './profile'
import type { Dataset } from './types'

export interface ColumnNumbers {
  /** Satırların sırasıyla. Sayı olmayan hücrede `NaN`. */
  byRow: Float64Array
  /** Yalnızca sayılar, küçükten büyüğe. Paylaşılır, değiştirilmez. */
  sorted: number[]
}

/** Bütün sütunlar saklansaydı büyük dosyada bellek dolardı. */
const remembered = 3
const cache = new WeakMap<Dataset['rows'], Map<number, ColumnNumbers>>()

/** Sütunun sayıları. Aynı sütunun grafikleri ve bulguları hücreleri yeniden okumaz. */
export function columnNumbers(dataset: Dataset, column: number): ColumnNumbers {
  const { rows } = dataset
  let columns = cache.get(rows)
  if (!columns) cache.set(rows, (columns = new Map()))
  let numbers = columns.get(column)
  if (!numbers) {
    const decimalComma = usesDecimalComma(dataset)
    const byRow = new Float64Array(rows.length)
    for (let row = 0; row < rows.length; row++)
      byRow[row] = parseNumericValue(rows[row][column].trim(), decimalComma) ?? NaN
    const sorted = Array.from(byRow.filter((value) => !Number.isNaN(value)).sort())
    numbers = { byRow, sorted }
  }
  // Son kullanılan sona geçer, en eskisi baştan silinir.
  columns.delete(column)
  columns.set(column, numbers)
  if (columns.size > remembered) columns.delete(columns.keys().next().value!)
  return numbers
}
