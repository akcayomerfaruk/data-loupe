import type { DatasetNote } from '../../engine/types'
import type { I18n } from '../../i18n'

/** Örnek veri setinin hazır notları. Kullanıcı bir değişiklik kaydedene kadar dile göre yazılır. */
export function sampleNotes({ t }: I18n): DatasetNote[] {
  return [
    {
      id: 'demo-note-overview',
      title: t('sampleNotes.overview.title'),
      text: t('sampleNotes.overview.text'),
      columnIndex: null,
      updatedAt: Date.UTC(2026, 11, 11, 9, 30),
    },
    {
      id: 'demo-note-total',
      title: t('sampleNotes.total.title'),
      text: t('sampleNotes.total.text'),
      columnIndex: 10,
      updatedAt: Date.UTC(2026, 11, 12, 10, 15),
    },
    {
      id: 'demo-note-comment',
      title: t('sampleNotes.comment.title'),
      text: t('sampleNotes.comment.text'),
      columnIndex: 12,
      updatedAt: Date.UTC(2026, 11, 12, 15, 40),
    },
    {
      id: 'demo-note-billing-city',
      title: t('sampleNotes.billingCity.title'),
      text: t('sampleNotes.billingCity.text'),
      columnIndex: 16,
      updatedAt: Date.UTC(2026, 11, 13, 11, 20),
    },
  ]
}
