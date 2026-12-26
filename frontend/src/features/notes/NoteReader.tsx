import { useEffect, useRef, useState } from 'react'
import { ArrowRight, ChevronLeft, Pencil, Trash2 } from 'lucide-react'
import { Link } from 'react-router-dom'
import type { Check } from '../../engine/checks'
import type { DatasetNote } from '../../engine/types'
import { useI18n } from '../../i18n'
import type { NoteResult } from '../../storage'
import type { describeNotes } from './describeNotes'
import { focusHeading } from './focusHeading'

type Entry = ReturnType<typeof describeNotes>[number]

/** Notun okunan hâli. */
export function NoteReader({
  entry: { note, title, titled, excerpt, scope },
  opened,
  listPath,
  columnPath,
  checkPath,
  onEdit,
  onDelete,
}: {
  entry: Entry
  /** Kullanıcı bu notu seçti mi? Kendiliğinden açılan ilk not klavye odağını almaz. */
  opened: boolean
  listPath: string
  columnPath: (index: number) => string
  checkPath: (check: Check) => string
  onEdit: (note: DatasetNote) => void
  onDelete: (note: DatasetNote) => Promise<NoteResult>
}) {
  const { t, formatTimestamp } = useI18n()
  const panel = useRef<HTMLElement>(null)
  useEffect(() => {
    if (!opened) return
    const element = panel.current!
    if (element.getBoundingClientRect().top < 0) element.scrollIntoView({ behavior: 'instant' })
    element.querySelector('h2')?.focus({ preventScroll: true })
  }, [opened])
  useEffect(() => focusHeading, [])
  const [deleting, setDeleting] = useState(false)
  const [problem, setProblem] = useState<'errors.noteNotDeleted' | 'notes.changedElsewhere' | null>(
    null,
  )
  async function remove() {
    setDeleting(true)
    setProblem(null)
    const result = await onDelete(note)
    if (result === true) return
    // Başka sekmede değişen notun yeni hâli ekrana gelir, silmeye onu gören kullanıcı karar verir.
    setProblem(result ? 'notes.changedElsewhere' : 'errors.noteNotDeleted')
    setDeleting(false)
  }
  const { columnIndex, check } = note
  const target = check ? checkPath(check) : columnIndex === null ? null : columnPath(columnIndex)
  return (
    <article ref={panel} className="panel note-reader" aria-labelledby="note-title-shown">
      <Link className="text-button note-back" to={listPath} replace>
        <ChevronLeft size={18} aria-hidden="true" /> {t('notes.backToList')}
      </Link>
      {/* Başlıksız notun ilk satırı metnin parçasıdır, başlık gibi büyük yazılmaz. */}
      <h2
        id="note-title-shown"
        className={titled ? undefined : 'sr-only'}
        tabIndex={-1}
        translate="no"
      >
        {title}
      </h2>
      <div className="note-meta">
        <span className="note-tag">{scope}</span>
        {note.updatedAt != null && (
          <time dateTime={new Date(note.updatedAt).toISOString()}>
            {formatTimestamp(note.updatedAt)}
          </time>
        )}
      </div>
      <p className="note-body" translate="no">
        {titled ? excerpt : note.text.trim()}
      </p>
      {problem ? (
        <p className="note-warning" role="alert">
          {t(problem)}
        </p>
      ) : null}
      <div className="note-actions">
        <button
          type="button"
          className="plain-button note-delete"
          disabled={deleting}
          onClick={() => void remove()}
        >
          <Trash2 size={17} aria-hidden="true" /> {t('notes.delete')}
        </button>
        {target ? (
          <Link className="secondary-button" to={target}>
            {t(check ? 'notes.openCheck' : 'notes.openColumn')}
            <ArrowRight size={17} aria-hidden="true" />
          </Link>
        ) : null}
        <button type="button" className="primary-button" onClick={() => onEdit(note)}>
          <Pencil size={17} aria-hidden="true" /> {t('notes.editShort')}
        </button>
      </div>
    </article>
  )
}
