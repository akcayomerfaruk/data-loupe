import type { DatasetNote } from '../../engine/types'
import type { I18n } from '../../i18n'
import { legacyGeneralNoteId } from '../../storage'

/** İlk sürümden kalan başlıksız genel nota bir ad verir. */
export function storedTitle({ t }: I18n, note: DatasetNote) {
  return note.title || (note.id === legacyGeneralNoteId ? t('notes.legacyGeneral') : '')
}
