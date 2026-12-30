import { dateTimeKey } from './dates'
import { parseNumericValue, usesDecimalComma } from './profile'
import type { Dataset } from './types'

export interface PreviewSort {
  column: number
  direction: 'ascending' | 'descending'
}

/** `key` karşılaştırılan değerdir, boşta ve okunamayanda `null`. */
interface Entry {
  key: string | number | null
  row: number
  /** Aynı yazılmış öbür satırlar. */
  others?: number[]
}

/**
 * Satırları sütunun değerine göre dizer. Boş ve okunamayan değerler iki yönde de sonda kalır,
 * eşitler dosyadaki sırasını korur.
 */
export function sortPreview(
  dataset: Dataset,
  matches: number[] | null,
  sort: PreviewSort | null,
  locale = 'tr',
) {
  if (!sort) return matches
  const { column, direction } = sort
  const { kind, unique } = dataset.columns[column]
  const decimalComma = usesDecimalComma(dataset)
  const readKey = (text: string) => {
    if (kind === 'number') return parseNumericValue(text, decimalComma)
    return kind === 'date' ? dateTimeKey(text) : text || null
  }

  // Aynı değer çok geçiyorsa bir kez okunup karşılaştırılır. Az geçiyorsa bu, işi uzatır.
  const known = unique * 4 < dataset.rows.length ? new Map<string, Entry>() : null
  const entries: Entry[] = []
  const add = (row: number) => {
    const text = dataset.rows[row][column].trim()
    const same = known?.get(text)
    if (same) {
      if (same.others) same.others.push(row)
      else same.others = [row]
      return
    }
    const entry = { key: readKey(text), row }
    known?.set(text, entry)
    entries.push(entry)
  }
  if (matches) matches.forEach(add)
  else for (let row = 0; row < dataset.rows.length; row++) add(row)

  const sign = direction === 'ascending' ? 1 : -1
  const { compare: compareText } = new Intl.Collator(locale, { numeric: true })
  const compare = ({ key: a }: Entry, { key: b }: Entry) => {
    if (a === null || b === null) return Number(a === null) - Number(b === null)
    // Tarih anahtarı yazıldığı gibi karşılaştırılınca zaman sırasını verir.
    if (typeof a === 'number' || kind === 'date') return a < b ? -sign : a > b ? sign : 0
    return sign * compareText(a, String(b))
  }
  entries.sort(compare)
  if (!known) return entries.map(({ row }) => row)

  const sorted: number[] = []
  for (let start = 0, end = 0; start < entries.length; start = end) {
    while (end < entries.length && compare(entries[start], entries[end]) === 0) end++
    const rows = entries.slice(start, end).flatMap(({ row, others = [] }) => [row, ...others])
    // Farklı yazılmış eşitler ("1" ile "1.0") dosyadaki sıraya girer.
    if (end > start + 1) rows.sort((a, b) => a - b)
    for (const row of rows) sorted.push(row)
  }
  return sorted
}
