import type { Check } from '../../engine/checks'
import type { Dataset, DatasetNote } from '../../engine/types'
import type { I18n } from '../../i18n'

/** Notun ilgili olduğu yer: bir kontrol, bir sütun veya veri setinin tamamı. */
export type NoteScope = Pick<DatasetNote, 'columnIndex' | 'check'>

export const generalScope: NoteScope = { columnIndex: null }

export function scopeName({ t }: I18n, dataset: Dataset, { columnIndex, check }: NoteScope) {
  if (check) return t(`checks.${check}.title`)
  if (columnIndex === null) return t('notes.general')
  return (
    dataset.columns[columnIndex]?.name ?? t('columnNames.unnamed', { position: columnIndex + 1 })
  )
}

export function scopeType({ columnIndex, check }: NoteScope) {
  if (check) return 'check'
  return columnIndex === null ? 'general' : 'column'
}

/** Seçim kutusundaki değer: `general`, `column:3`, `check:missing`. */
export function scopeValue({ columnIndex, check }: NoteScope) {
  if (check) return `check:${check}`
  return columnIndex === null ? 'general' : `column:${columnIndex}`
}

export function parseScope(value: string): NoteScope {
  const [type, name] = value.split(':')
  if (type === 'check') return { columnIndex: null, check: name as Check }
  return type === 'column' ? { columnIndex: Number(name) } : generalScope
}
