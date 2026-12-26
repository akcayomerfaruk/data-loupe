import { foldSearch } from './text'
import type { Dataset } from './types'

const indexes = new WeakMap<Dataset, string[]>()

/** Her satırın aranabilir hâli. İlk aramada bir kez hazırlanır, her harfte yeniden yapılmaz. */
function searchIndex(dataset: Dataset) {
  let index = indexes.get(dataset)
  if (!index) {
    index = dataset.rows.map((cells) => foldSearch(cells.join('\n')))
    indexes.set(dataset, index)
  }
  return index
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
  const index = searchIndex(dataset)
  const partial = visible.length < dataset.columns.length
  const found = (row: number) =>
    index[row].includes(needle) &&
    (!partial || visible.some((column) => foldSearch(dataset.rows[row][column]).includes(needle)))
  return matches
    ? matches.filter(found)
    : dataset.rows.flatMap((_, row) => (found(row) ? [row] : []))
}
