import { mainDateFormat, readDate, writeDate } from './dates'
import { parseNumericValue } from './profile'
import { foldSearch, isMissingMarker } from './text'
import type { Dataset } from './types'

export interface ValueCount {
  value: string
  count: number
}

/** Sütunun tarih biçimine uymayan hücre. `row`, satırın dizideki yeridir. */
export type DateCell = { row: number; value: string } & (
  | { problem: 'day'; day: number; month: number }
  | { problem: 'month'; month: number }
  | { problem: 'time' | 'unreadable' }
  /** Geçerli tarih, ama yazımı farklı. `expected` sütundaki yaygın yazımıdır. */
  | { problem: 'format'; expected: string }
)

/** Harf büyüklüğü, içteki boşluk, baştaki veya sondaki boşluk, Türkçe karakter. */
export const spellingDifferences = ['case', 'space', 'edges', 'letters'] as const
export type SpellingDifference = (typeof spellingDifferences)[number]

export interface SpellingGroup {
  /** Dosyadaki yazımlar, en sık olandan başlar. */
  variants: ValueCount[]
  differences: SpellingDifference[]
}

/** Tarih ve kısa etiket sütunları. Sayı, kimlik ve serbest metinde yazım farkı aranmaz. */
export function isConsistencyColumn(data: Dataset, index: number) {
  const { kind, present, shortValues } = data.columns[index]
  return Boolean(
    present && (kind === 'date' || kind === 'category' || (kind === 'text' && shortValues)),
  )
}

export function findDateIssues(data: Dataset, column: number): DateCell[] {
  const counts = new Map<string, number>()
  for (const row of data.rows) {
    const value = row[column].trim()
    if (value) counts.set(value, (counts.get(value) ?? 0) + 1)
  }
  const main = mainDateFormat(counts)
  if (!main) return []
  const cells: DateCell[] = []
  data.rows.forEach((source, row) => {
    const value = source[column].trim()
    if (!value || isMissingMarker(value)) return
    const date = readDate(value)
    if (!date || (date.problem === 'day' && date.dayNumber < 1))
      cells.push({ row, value, problem: 'unreadable' })
    else if (date.problem === 'day')
      cells.push({ row, value, problem: 'day', day: date.dayNumber, month: date.monthNumber })
    else if (date.problem === 'month')
      cells.push({ row, value, problem: 'month', month: date.monthNumber })
    else if (date.problem === 'time') cells.push({ row, value, problem: 'time' })
    else if (date.format !== main)
      // Gün her biçimde 10 karakterdir, kalanı saattir.
      cells.push({
        row,
        value,
        problem: 'format',
        expected: writeDate(date.day, main) + value.slice(10),
      })
  })
  return cells
}

const collapse = (value: string) => value.replace(/\s+/g, ' ').trim()
const isAscii = (value: string) => /^[\x20-\x7e]*$/.test(value)
/** `foldSearch` ile aynı sonucu, çok sayıda değerde daha hızlı verir. */
function spellingKey(value: string) {
  if (isAscii(value)) return collapse(value.toLowerCase())
  return collapse(
    value
      .replace(/[Iİı]/g, 'i')
      .toLowerCase()
      .normalize('NFD')
      .replace(/\p{Diacritic}/gu, ''),
  )
}
const withoutAccents = (value: string) =>
  collapse(value)
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .replaceAll('ı', 'i')
const edges = (value: string) => /^\s*/.exec(value)![0] + '|' + /\s*$/.exec(value)![0]

function differencesBetween(a: string, b: string): SpellingDifference[] {
  // I/ı ve İ/i eşleşmesi dile bağlıdır. İki dilden birinde eşitse fark yalnızca harf büyüklüğüdür.
  const sameLetters = ['tr', 'en'].some((locale) => {
    const lower = (value: string) => collapse(value).normalize('NFC').toLocaleLowerCase(locale)
    return lower(a) === lower(b)
  })
  const found = {
    case: withoutAccents(a) !== withoutAccents(b),
    space: foldSearch(a) !== foldSearch(b),
    edges: edges(a) !== edges(b),
    letters: !sameLetters,
  }
  return spellingDifferences.filter((key) => found[key])
}

export function findSpellingIssues(
  data: Dataset,
  column: number,
): { groups: SpellingGroup[]; rows: number[] } {
  const counts = new Map<string, number>()
  for (const row of data.rows) counts.set(row[column], (counts.get(row[column]) ?? 0) + 1)
  const decimalComma = data.delimiter !== ','
  const byKey = new Map<string, string[]>()
  for (const raw of counts.keys()) {
    const value = raw.trim()
    if (!value || isMissingMarker(value) || parseNumericValue(value, decimalComma) !== null)
      continue
    const key = spellingKey(raw)
    const variants = byKey.get(key)
    if (variants) variants.push(raw)
    else byKey.set(key, [raw])
  }
  const groups: SpellingGroup[] = []
  const unusual = new Set<string>()
  for (const spellings of byKey.values()) {
    if (spellings.length < 2) continue
    const variants = spellings
      .map((value) => ({ value, count: counts.get(value)! }))
      .sort((a, b) => b.count - a.count)
    const [main, ...others] = variants
    const differences = new Set(
      others.flatMap(({ value }) => differencesBetween(main.value, value)),
    )
    for (const { value } of others) unusual.add(value)
    groups.push({
      variants,
      differences: spellingDifferences.filter((key) => differences.has(key)),
    })
  }
  const rows: number[] = []
  if (unusual.size)
    data.rows.forEach((row, index) => {
      if (unusual.has(row[column])) rows.push(index)
    })
  return { groups, rows }
}
