import { useState } from 'react'
import type { Dataset, DatasetNote } from '../engine/types'
import { NoteEditor } from '../features/notes/NoteEditor'
import type { NoteScope } from '../features/notes/noteScope'
import type { NoteResult } from '../storage'

/** Yeni not ve not düzenleme. Taslak, adres açıldığındaki notla karşılaştırılır. */
export function NotePage({
  dataset,
  note,
  scope,
  onSave,
  onDelete,
  onDismiss,
}: {
  dataset: Dataset
  note?: DatasetNote
  /** Yeni notun ilgili olduğu yer. */
  scope: NoteScope
  onSave: (note: DatasetNote, original?: DatasetNote) => Promise<NoteResult>
  onDelete: (original: DatasetNote) => Promise<NoteResult>
  onDismiss: () => void
}) {
  const [original] = useState(note)
  const [draft] = useState<DatasetNote>(
    () =>
      note ?? {
        id: crypto.randomUUID(),
        title: '',
        text: '',
        ...scope,
        updatedAt: null,
      },
  )
  return (
    <NoteEditor
      dataset={dataset}
      note={draft}
      onSave={onSave}
      onDelete={original ? onDelete : undefined}
      onDismiss={onDismiss}
    />
  )
}
