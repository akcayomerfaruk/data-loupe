import { useRef, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import type { Dataset, DatasetNote, Workspace } from '../engine/types'
import { useWorkspaces } from '../features/datasets/workspaceContext'
import { storedTitle } from '../features/notes/storedTitle'
import { useNotes } from '../features/notes/useNotes'
import { useI18n } from '../i18n'
import { paths } from '../pages/paths'
import type { Address, ScreenState } from './datasetAddress'

/** Not açma, yazma ve silme ile bunların adresleri arasında gezinme. */
export function useNoteNavigation(workspace: Workspace, source: Dataset, address: Address) {
  const i18n = useI18n()
  const { t } = i18n
  const { updateWorkspace, notify, setError } = useWorkspaces()
  const location = useLocation()
  const navigate = useNavigate()
  const { id } = source
  const { path, background, noteId, check, columnIndex, screenState } = address

  const note = workspace.notes.find((item) => item.id === noteId)
  // Silinen not, form kapanana kadar "bulunamadı" sayılmaz.
  const [deleting, setDeleting] = useState<string | null>(null)
  if (deleting !== null && deleting !== noteId) setDeleting(null)
  const missingNote = noteId !== null && !note && deleting !== noteId

  /** Pencere, silme bittikten sonra ama ekran yeniden çizilmeden kapanır. */
  const deleted = useRef<string | null>(null)

  const { saveNote, deleteNote, restoreNote } = useNotes(
    (edit) => updateWorkspace(workspace, source, edit),
    {
      onSaved: () => notify({ key: 'notes.saved' }),
      onDeleted: (deleted) => {
        const title = storedTitle(i18n, deleted) || t('notes.untitled')
        const undo = async () => {
          if (!(await restoreNote(deleted))) setError({ key: 'errors.noteNotRestored' })
        }
        notify({ key: 'notes.deletedNamed', values: { title } }, () => void undo())
      },
    },
  )

  function newNote() {
    const scope = check
      ? { columnIndex: null, check }
      : { columnIndex: columnIndex ?? screenState?.column ?? null }
    const next: ScreenState = { background: location, scope }
    void navigate(paths.newNote(id), { state: next })
  }

  function readNote(target: string) {
    void navigate(paths.note(id, target), { replace: path.section !== 'notes' })
  }

  function editNote(target: string) {
    // Okunan not zaten kendi adresindeyse pencere onun yerini alır, geri tuşu listeye döner.
    if (path.section === 'note') return void navigate(paths.editNote(id, target), { replace: true })
    const next: ScreenState = { background: location }
    void navigate(paths.editNote(id, target), { state: next })
  }

  function closeNote() {
    // Pencere uygulama içinden açıldıysa geri dönmek, geçmişte ikinci bir kayıt bırakmaz.
    if (background) return void navigate(-1)
    const saved = noteId !== null && deleted.current !== noteId
    void navigate(saved ? paths.note(id, noteId) : paths.notes(id), { replace: true })
  }

  async function removeNote(original: DatasetNote) {
    setDeleting(original.id)
    const result = await deleteNote(original)
    if (result !== true) setDeleting(null)
    return result
  }

  /** Okunan not silinince yerine `next` açılır, yoksa listeye dönülür. */
  async function removeShownNote(original: DatasetNote, next: string | null) {
    const result = await removeNote(original)
    // Silme sürerken başka ekrana geçen kullanıcı geri çekilmez.
    if (result === true && window.location.pathname === location.pathname)
      void navigate(next === null ? paths.notes(id) : paths.note(id, next), { replace: true })
    return result
  }

  /** Penceredeki notu siler. Listeye dönülmesi için not silinmiş sayılır. */
  async function removeEditedNote(original: DatasetNote) {
    const result = await removeNote(original)
    if (result === true) deleted.current = original.id
    return result
  }

  return {
    note,
    missingNote,
    saveNote,
    newNote,
    readNote,
    editNote,
    closeNote,
    removeEditedNote,
    removeShownNote,
  }
}
