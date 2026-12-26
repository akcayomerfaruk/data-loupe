import { foldSearch } from '../../engine/text'
import type { Dataset, DatasetNote } from '../../engine/types'
import type { I18n } from '../../i18n'
import { scopeName } from './noteScope'
import { storedTitle } from './storedTitle'

/** Notların ekranda ve raporda görünen hâli, en son değişen başta. */
export function describeNotes(i18n: I18n, dataset: Dataset, notes: DatasetNote[]) {
  return notes
    .map((note) => {
      const scope = scopeName(i18n, dataset, note)
      const body = note.text.trim()
      const [first] = body.split(/\r?\n/, 1)
      const ownTitle = storedTitle(i18n, note)
      const title = ownTitle || first || i18n.t('notes.untitled')
      return {
        note,
        title,
        /** Başlıksız notun ilk satırı başlık yerine geçer. */
        titled: Boolean(ownTitle),
        excerpt: ownTitle ? body : body.slice(first.length).trim(),
        scope,
        search: foldSearch([title, note.text, scope].join('\n')),
      }
    })
    .sort((a, b) => (b.note.updatedAt ?? -Infinity) - (a.note.updatedAt ?? -Infinity) || 0)
}
