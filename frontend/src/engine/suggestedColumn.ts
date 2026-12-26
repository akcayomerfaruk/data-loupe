import type { ColumnKind, Dataset } from './types'

const informative = new Set<ColumnKind>(['date', 'number', 'category'])

/**
 * İlk gösterilecek sütun: dosyadaki sırayla ilk tarih, sayı veya kategori sütunu.
 * Tek değerli ve yarıdan çoğu boş sütunlar, başka seçenek varsa atlanır.
 */
export function suggestedColumn({ columns }: Dataset) {
  const preferences: ((column: Dataset['columns'][number]) => boolean)[] = [
    ({ kind, unique, present, missing }) =>
      informative.has(kind) && unique > 1 && present >= missing,
    ({ kind, unique }) => informative.has(kind) && unique > 1,
    ({ kind }) => kind === 'text',
    ({ present }) => present > 0,
  ]
  for (const matches of preferences) {
    const index = columns.findIndex(matches)
    if (index >= 0) return index
  }
  return 0
}
