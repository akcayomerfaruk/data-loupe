import type { Dataset } from './types'

export interface MissingMap {
  /** Bir kutudaki satır sayısı. Son kutu daha kısa olabilir. */
  size: number
  /** En çok eksiği olan sütundan başlar. `counts`, her kutudaki boş hücre sayısıdır. */
  columns: { column: number; missing: number; counts: number[] }[]
  /** En çok eksik bulunan kutu. Satırlar 1'den numaralanır, `to` dâhildir. */
  peak: { column: number; from: number; to: number; count: number; rows: number } | null
}

/** Boş hücrelerin dosyanın neresinde olduğunu sayar. Tamamen boş sütunlar katılmaz. */
export function missingMap(dataset: Dataset, maximumBoxes = 30): MissingMap {
  const { rows } = dataset
  const size = Math.max(1, Math.ceil(rows.length / maximumBoxes))
  const columns = dataset.columns
    .flatMap(({ present, missing }, column) =>
      present && missing
        ? [{ column, missing, counts: Array<number>(Math.ceil(rows.length / size)).fill(0) }]
        : [],
    )
    .sort((a, b) => b.missing - a.missing)
  rows.forEach((row, index) => {
    const box = Math.floor(index / size)
    for (const { column, counts } of columns) if (!row[column].trim()) counts[box]++
  })
  let peak: MissingMap['peak'] = null
  for (const { column, counts } of columns)
    counts.forEach((count, box) => {
      if (count <= (peak?.count ?? 0)) return
      const from = box * size + 1
      const to = Math.min(rows.length, from + size - 1)
      peak = { column, from, to, count, rows: to - from + 1 }
    })
  return { size, columns, peak }
}
