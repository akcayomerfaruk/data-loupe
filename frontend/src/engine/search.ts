import { foldSearch } from './text'
import type { Dataset } from './types'

/** Her satırın aranabilir hâli. Hazırlık sürerken satırlardan kısadır. */
const indexes = new WeakMap<Dataset['rows'], string[]>()

/**
 * Aramayı hazırlar, `pause` doğru dönünce ara verir ve kaldığı yerden sürdürülebilir. Bitince `true`
 * döner. Satırları worker'a kopyalamak ekranı bu hesaptan daha uzun dondurduğu için burada yapılır.
 */
export function prepareSearch({ rows }: Dataset, pause = () => false) {
  let index = indexes.get(rows)
  if (!index) indexes.set(rows, (index = []))
  while (index.length < rows.length) {
    // Saate her satırda bakmak hazırlığı yavaşlatır.
    const end = Math.min(index.length + 500, rows.length)
    while (index.length < end) index.push(foldSearch(rows[index.length].join('\n')))
    if (pause()) break
  }
  return index.length === rows.length
}

/** Görünen sütunlarında metin geçen satırlar. Arama boşsa `matches` olduğu gibi döner. */
export function searchRows(
  dataset: Dataset,
  matches: number[] | null,
  query: string,
  visible: number[],
) {
  const needle = foldSearch(query)
  if (!needle) return matches
  prepareSearch(dataset)
  const index = indexes.get(dataset.rows)!
  const partial = visible.length < dataset.columns.length
  const found = (row: number) =>
    index[row].includes(needle) &&
    (!partial || visible.some((column) => foldSearch(dataset.rows[row][column]).includes(needle)))
  if (matches) return matches.filter(found)
  const rows: number[] = []
  for (let row = 0; row < index.length; row++) if (found(row)) rows.push(row)
  return rows
}
