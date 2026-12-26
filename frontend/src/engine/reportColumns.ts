import type { ColumnProfile, Dataset } from './types'

/**
 * Raporda grafiği çizilecek sütunlar: ilk tarih sütunu ve en çok aykırı değer adayı olan sayısal
 * sütun. İkisi de yoksa ilk kategori sütunu.
 */
export function reportColumns({ columns }: Dataset) {
  const indexesOf = (kind: ColumnProfile['kind']) =>
    columns.flatMap((column, index) => (column.kind === kind && column.unique > 1 ? [index] : []))
  // Yarıdan çoğu boş sütun, başka seçenek yoksa kullanılır. Sıralama eşitlerin sırasını korur.
  const fullFirst = (a: number, b: number) =>
    Number(columns[a].present < columns[a].missing) -
    Number(columns[b].present < columns[b].missing)
  const outliers = (index: number) => columns[index].outlierCount ?? 0
  const date = indexesOf('date').sort(fullFirst).at(0) ?? null
  const number =
    indexesOf('number')
      .sort((a, b) => fullFirst(a, b) || outliers(b) - outliers(a))
      .at(0) ?? null
  const category =
    date === null && number === null ? (indexesOf('category').sort(fullFirst).at(0) ?? null) : null
  return { date, number, category }
}
