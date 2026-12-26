import type { Dataset } from '../../engine/types'
import type { I18n } from '../../i18n'

/** Başlığı boş sütunlara, öbür adlarla karışmayan bir ad verir: "Sütun 3". */
export function nameColumns(dataset: Dataset, { t }: I18n): Dataset {
  if (dataset.columns.every(({ name }) => name)) return dataset
  const used = new Set(dataset.columns.map(({ name }) => name))
  const columns = dataset.columns.map((column, index) => {
    if (column.name) return column
    const base = t('columnNames.unnamed', { position: String(index + 1) })
    let name = base
    for (let suffix = 2; used.has(name); suffix++) name = `${base} (${suffix})`
    used.add(name)
    return { ...column, name }
  })
  return { ...dataset, columns }
}
