import type { DatasetNote } from '../../engine/types'
import type { NoteResult, WorkspaceEdit } from '../../storage'

type Update = (edit: WorkspaceEdit) => Promise<{ result: NoteResult; persisted: boolean }>

interface NoteEvents {
  /** Yalnızca tarayıcıya gerçekten yazılınca çağrılır. */
  onSaved: () => void
  /** Not listeden kalkınca çağrılır. Yazılamasa da geri alınabilmelidir. */
  onDeleted: (note: DatasetNote) => void
}

export function useNotes(update: Update, { onSaved, onDeleted }: NoteEvents) {
  return {
    saveNote: async (note: DatasetNote, original?: DatasetNote) => {
      const { result, persisted } = await update({ type: 'save-note', note, original })
      if (result === true && persisted) onSaved()
      return result
    },
    deleteNote: async (original: DatasetNote) => {
      const { result } = await update({ type: 'delete-note', original })
      if (result === true) onDeleted(original)
      return result
    },
    restoreNote: async (note: DatasetNote) => {
      const { result } = await update({ type: 'save-note', note })
      return result === true
    },
  }
}
