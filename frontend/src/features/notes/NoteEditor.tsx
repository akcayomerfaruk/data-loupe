import { useEffect, useRef, useState, type FormEvent } from 'react'
import { useBlocker } from 'react-router-dom'
import { Trash2 } from 'lucide-react'
import type { NoteResult } from '../../storage'
import { useI18n } from '../../i18n'
import { generalScope, parseScope, scopeName, scopeValue } from './noteScope'
import { storedTitle } from './storedTitle'
import { checks } from '../../engine/checks'
import type { Dataset, DatasetNote } from '../../engine/types'
import { SelectBox } from '../../components/SelectBox'
import { useLeaveWarning } from '../../components/useLeaveWarning'
import { Dialog } from '../../components/Dialog'
import { FieldWarning, type Warning } from '../../components/FieldWarning'

/** Not penceresi. Kaydedilmemiş değişiklik varken kapanmadan önce sorar. */
export function NoteEditor({
  dataset,
  note,
  onSave,
  onDelete,
  onDismiss,
}: {
  dataset: Dataset
  note: DatasetNote
  onSave: (note: DatasetNote, original?: DatasetNote) => Promise<NoteResult>
  onDelete?: (original: DatasetNote) => Promise<NoteResult>
  onDismiss: () => void
}) {
  const i18n = useI18n()
  const { t } = i18n
  const isNew = !onDelete
  const [initialTitle] = useState(() => storedTitle(i18n, note))
  const [title, setTitle] = useState(initialTitle)
  const [text, setText] = useState(note.text)
  const [scope, setScope] = useState(() => scopeValue(note))
  const [saving, setSaving] = useState(false)
  const textField = useRef<HTMLTextAreaElement>(null)
  const [warning, setWarning] = useState<Warning | null>(null)
  const [conflict, setConflict] = useState<{ current: DatasetNote; deleting: boolean } | null>(null)
  const changed =
    text !== note.text || title.trim() !== initialTitle.trim() || scope !== scopeValue(note)
  const options = [
    { value: scopeValue(generalScope), label: t('notes.general') },
    ...dataset.columns.map((column, columnIndex) => ({
      value: scopeValue({ columnIndex }),
      label: column.name,
      detail: t('notes.types.column'),
    })),
    ...checks.map((check) => ({
      value: scopeValue({ columnIndex: null, check }),
      label: t(`checks.${check}.title`),
      detail: t('notes.types.check'),
    })),
  ]
  useLeaveWarning(changed)

  // Vazgeç, kapatma düğmesi ve geri tuşu aynı yoldan geçer: adres değişmeden önce sorulur.
  const finished = useRef(false)
  const blocker = useBlocker(() => changed && !finished.current)
  const mounted = useRef(false)
  useEffect(() => {
    mounted.current = true
    return () => {
      mounted.current = false
    }
  }, [])

  function shortcut(event: React.KeyboardEvent<HTMLFormElement>) {
    if (event.key !== 'Enter' || !(event.ctrlKey || event.metaKey) || event.nativeEvent.isComposing)
      return
    if (event.target instanceof HTMLElement && !event.target.matches('#note-title, #note-text'))
      return
    event.preventDefault()
    if (!event.repeat) event.currentTarget.requestSubmit()
  }

  function warn(text: string) {
    if (textField.current) setWarning({ field: textField.current, text })
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (saving || (onDelete && !changed)) return
    if (!text.trim()) return warn(t('common.required'))
    void commit(false, onDelete ? note : undefined)
  }

  function leave() {
    finished.current = true
    if (blocker.state === 'blocked') blocker.proceed()
    else onDismiss()
  }

  /** Çıkmadan önce sorulan soruda "Kaydet" seçilirse, kayıttan sonra gidilecek yere geçilir. */
  function saveAndLeave() {
    if (!text.trim()) {
      blocker.reset?.()
      return warn(t('common.required'))
    }
    void commit(false, onDelete ? note : undefined)
  }

  async function commit(deleting: boolean, original?: DatasetNote) {
    setSaving(true)
    setWarning(null)
    const result =
      deleting && onDelete && original
        ? await onDelete(original)
        : await onSave(
            {
              id: note.id,
              title: title.trim(),
              text,
              ...parseScope(scope),
              updatedAt: Date.now(),
            },
            original,
          )
    // Kayıt sürerken ekrandan çıkıldıysa ikinci kez geri gidilmez.
    if (!mounted.current) return
    if (result === true) return leave()
    setSaving(false)
    blocker.reset?.()
    if (result) {
      setConflict({ current: result.current, deleting })
      return
    }
    setConflict(null)
    warn(t(deleting ? 'errors.noteNotDeleted' : 'errors.noteNotSaved'))
  }

  return (
    <>
      <Dialog
        title={t(isNew ? 'notes.new' : 'notes.edit')}
        description={dataset.name}
        className="note-dialog"
        busy={saving}
        onDismiss={onDismiss}
      >
        <form className="dialog-body note-form" noValidate onSubmit={submit} onKeyDown={shortcut}>
          <label htmlFor="note-title">{t('notes.titleField')}</label>
          <input
            id="note-title"
            name="title"
            autoComplete="off"
            value={title}
            maxLength={120}
            onChange={(event) => setTitle(event.target.value)}
            disabled={saving}
          />
          <span className="note-label">{t('notes.scopeField')}</span>
          <SelectBox
            label={t('notes.scopeField')}
            value={scope}
            options={options}
            onChange={setScope}
          />
          <label className="required" htmlFor="note-text">
            {t('notes.textField')}
          </label>
          <textarea
            ref={textField}
            required
            id="note-text"
            // Yeni notta yazmaya hemen başlanır. Var olan not okunabilsin diye klavye açılmaz.
            data-initial-focus={isNew || undefined}
            name="note"
            rows={7}
            autoComplete="off"
            value={text}
            onChange={(event) => setText(event.target.value)}
            disabled={saving}
          />
          {/* Çıkarken sorulan pencere açıksa uyarı onun kapanmasını bekler. */}
          <FieldWarning
            warning={blocker.state === 'blocked' ? null : warning}
            setWarning={setWarning}
          />
          <div className="dialog-actions">
            {isNew ? null : (
              <button
                type="button"
                className="plain-button note-delete"
                disabled={saving}
                onClick={() => void commit(true, note)}
              >
                <Trash2 size={17} aria-hidden="true" /> {t('notes.delete')}
              </button>
            )}
            <button
              type="button"
              className="secondary-button"
              disabled={saving}
              onClick={onDismiss}
            >
              {t('common.cancel')}
            </button>
            <button
              type="submit"
              aria-keyshortcuts="Control+Enter Meta+Enter"
              className="primary-button"
              disabled={saving || (!isNew && !changed)}
            >
              {t(saving ? 'notes.saving' : 'notes.save')}
            </button>
          </div>
        </form>
      </Dialog>
      {conflict ? (
        <Dialog
          title={t('notes.conflictTitle')}
          description={t(conflict.deleting ? 'notes.conflictDelete' : 'notes.conflictSave')}
          className="conflict-dialog"
          busy={saving}
          onDismiss={() => setConflict(null)}
        >
          <div className="dialog-body">
            <div className="note-versions">
              <NoteVersion
                label={t('notes.savedVersion')}
                title={storedTitle(i18n, conflict.current) || t('notes.untitled')}
                scope={scopeName(i18n, dataset, conflict.current)}
                text={conflict.current.text}
              />
              {conflict.deleting ? null : (
                <NoteVersion
                  label={t('notes.ownVersion')}
                  title={title.trim() || t('notes.untitled')}
                  scope={scopeName(i18n, dataset, parseScope(scope))}
                  text={text}
                />
              )}
            </div>
            <div className="dialog-actions">
              <button
                type="button"
                className="plain-button"
                disabled={saving}
                onClick={() => setConflict(null)}
              >
                {t('notes.backToEditing')}
              </button>
              <button type="button" className="secondary-button" disabled={saving} onClick={leave}>
                {t('notes.keepSaved')}
              </button>
              <button
                type="button"
                className={conflict.deleting ? 'danger-button' : 'primary-button'}
                disabled={saving}
                onClick={() => void commit(conflict.deleting, conflict.current)}
              >
                {t(
                  conflict.deleting
                    ? saving
                      ? 'common.deleting'
                      : 'notes.deleteCurrent'
                    : saving
                      ? 'notes.saving'
                      : 'notes.saveOwn',
                )}
              </button>
            </div>
          </div>
        </Dialog>
      ) : null}
      {blocker.state === 'blocked' ? (
        <Dialog title={t('notes.leaveTitle')} busy={saving} onDismiss={() => blocker.reset()}>
          <div className="dialog-body">
            <p>{t('notes.leaveText')}</p>
            <div className="dialog-actions">
              <button
                type="button"
                className="plain-button"
                disabled={saving}
                onClick={() => blocker.proceed()}
              >
                {t('notes.leave')}
              </button>
              <button
                type="button"
                className="secondary-button"
                disabled={saving}
                onClick={() => blocker.reset()}
              >
                {t('notes.stay')}
              </button>
              <button
                type="button"
                className="primary-button"
                data-initial-focus
                disabled={saving}
                onClick={saveAndLeave}
              >
                {t(saving ? 'notes.saving' : 'notes.save')}
              </button>
            </div>
          </div>
        </Dialog>
      ) : null}
    </>
  )
}

/** Çakışan iki metinden biri. */
function NoteVersion({
  label,
  title,
  scope,
  text,
}: {
  label: string
  title: string
  scope: string
  text: string
}) {
  return (
    <section aria-label={label}>
      <h3>{label}</h3>
      <div className="soft-scroll" tabIndex={0} role="group" aria-label={title}>
        <strong translate="no">{title}</strong>
        <small>{scope}</small>
        <p translate="no">{text}</p>
      </div>
    </section>
  )
}
