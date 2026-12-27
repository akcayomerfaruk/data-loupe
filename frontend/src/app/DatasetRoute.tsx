import { useEffect, useRef, useState } from 'react'
import { ChevronLeft, File, Pencil, Plus } from 'lucide-react'
import {
  Link,
  Navigate,
  useLocation,
  useNavigate,
  useParams,
  type Location,
} from 'react-router-dom'
import { checks } from '../engine/findings'
import { suggestedColumn } from '../engine/suggestedColumn'
import type { ColumnKind, Dataset, DatasetNote, Workspace } from '../engine/types'
import { ColumnDetails } from '../features/columns/ColumnDetails'
import { useWorkspaces } from '../features/datasets/workspaceContext'
import { AttentionList } from '../features/findings/AttentionList'
import { DatasetFindings } from '../features/findings/DatasetFindings'
import { useFindings } from '../features/findings/useFindings'
import { DatasetNotes } from '../features/notes/DatasetNotes'
import { generalScope, type NoteScope } from '../features/notes/noteScope'
import { storedTitle } from '../features/notes/storedTitle'
import { useNotes } from '../features/notes/useNotes'
import { DatasetOverview } from '../features/overview/DatasetOverview'
import { useI18n, type Message } from '../i18n'
import { NotePage } from '../pages/NotePage'
import { NotFoundPage } from '../pages/NotFoundPage'
import { columnIndexOf, datasetSlug, parseDatasetPath, paths, type Section } from '../pages/paths'
import { ReportPage } from '../pages/ReportPage'
import { rememberActiveDataset } from '../storage'
import { ScreenFrame } from './ScreenFrame'
import { shownDataset } from './shownDataset'
import { useDocumentTitle } from './useDocumentTitle'
import { useScreenPosition } from './useScreenPosition'

interface ScreenState {
  /** Not penceresinin arkasındaki ekran. */
  background?: Location
  /** Not listesinin başlayacağı sütun. */
  column?: number | null
  /** İlk gösterilecek bulgunun anahtarı. */
  finding?: string
  /** Yeni notun ilgili olduğu yer. */
  scope?: NoteScope
}

/** `/datasets/:datasetId/*`: adresteki veri setini açar. */
export function DatasetRoute() {
  const { datasetId = '' } = useParams()
  const { status, workspaces, opened, openDataset } = useWorkspaces()
  const { t, text } = useI18n()
  const [failure, setFailure] = useState<{ id: string; message: Message } | null>(null)
  const workspace = workspaces.find(({ id }) => datasetSlug(id) === datasetId)
  const source = workspace && opened.find(({ id }) => id === workspace.id)
  const failed = failure && failure.id === workspace?.id ? failure : null
  const waiting = Boolean(workspace) && status !== 'loading' && !source && !failed

  useEffect(() => {
    if (!waiting || !workspace) return
    let cancelled = false
    void openDataset(workspace).then((message) => {
      if (message && !cancelled) setFailure({ id: workspace.id, message })
    })
    return () => {
      cancelled = true
    }
  }, [waiting, workspace, openDataset])

  // Liste okunmadan notlar ve elle seçilen türler eksik görünürdü.
  if (status !== 'loading' && workspace && source)
    return <DatasetScreens key={workspace.id} workspace={workspace} source={source} />
  if (failed)
    return (
      <Problem title={t('notFound.datasetFailed')} retry={() => setFailure(null)}>
        {text(failed.message)}
      </Problem>
    )
  if (workspace || status === 'loading')
    return (
      <ScreenFrame menu={status !== 'loading'}>
        <p role="status">{t('app.opening')}</p>
      </ScreenFrame>
    )
  if (status === 'failed') return <UnreadableList />
  return <Problem title={t('notFound.dataset')}>{t('notFound.datasetText')}</Problem>
}

function UnreadableList() {
  const { t } = useI18n()
  const { refresh } = useWorkspaces()
  return (
    <Problem title={t('notFound.datasetFailed')} retry={() => void refresh()}>
      {t('notFound.recordsUnreadable')}
    </Problem>
  )
}

function Problem({
  title,
  children,
  retry,
}: {
  title: string
  children: string
  retry?: () => void
}) {
  useDocumentTitle(title)
  return (
    <ScreenFrame>
      <NotFoundPage title={title} onRetry={retry}>
        {children}
      </NotFoundPage>
    </ScreenFrame>
  )
}

/** Her çizimde yeni nesne oluşmasın, rapor bulguları yeniden yazmasın. */
const noMarks = {}

function DatasetScreens({ workspace, source }: { workspace: Workspace; source: Dataset }) {
  const i18n = useI18n()
  const { t } = i18n
  const store = useWorkspaces()
  const { status, busy, updateWorkspace, notify, activate, setError } = store
  const marks = workspace.marks ?? noMarks
  const { id } = source
  const location = useLocation()
  const navigate = useNavigate()
  const dataset = shownDataset(source, workspace.overrides, i18n)
  // Menü, genel bakış, sütunlar, bulgular ve rapor aynı hesabı kullanır.
  const findings = useFindings(dataset)
  const { report } = findings

  useEffect(() => activate(id), [activate, id])
  const unsaved = store.isUnsaved(id)
  useEffect(() => {
    // Kayıtlar okunamadığında örnek veri, son açılan dosyanın yerine geçmemeli.
    if (!unsaved && !(source.isDemo && status === 'failed')) rememberActiveDataset(id)
  }, [id, unsaved, source.isDemo, status])

  // Not penceresinin kendi adresi vardır. Geldiği ekran arkasında olduğu gibi durur.
  const path = parseDatasetPath(location.pathname)
  const state = location.state as ScreenState | null
  const editing = path.section === 'edit-note' || path.section === 'new-note' ? path : null
  const background = editing ? state?.background : undefined
  const screenState = (editing ? background?.state : state) as ScreenState | null | undefined
  const screenPath = background ? parseDatasetPath(background.pathname) : path

  const noteId = path.section === 'note' || path.section === 'edit-note' ? path.noteId : null
  const note = workspace.notes.find((item) => item.id === noteId)
  /** Pencerenin arkasında da okunan not. */
  const shownNote = noteId ?? (screenPath.section === 'note' ? screenPath.noteId : null)
  // Silinen not, form kapanana kadar "bulunamadı" sayılmaz.
  const [deleting, setDeleting] = useState<string | null>(null)
  if (deleting !== null && deleting !== noteId) setDeleting(null)
  const missingNote = noteId !== null && !note && deleting !== noteId

  /** Pencere, silme bittikten sonra ama ekran yeniden çizilmeden kapanır. */
  const deleted = useRef<string | null>(null)

  const columnIndex =
    screenPath.section === 'columns' && screenPath.column !== undefined
      ? columnIndexOf(screenPath.column, dataset.columns.length)
      : null
  const check =
    screenPath.section === 'findings' ? checks.find((key) => key === screenPath.check) : undefined

  let section: Section | 'report' | null = null
  if (['note', 'edit-note', 'new-note'].includes(screenPath.section)) section = 'notes'
  else if (screenPath.section !== 'unknown' && screenPath.section !== 'index')
    section = screenPath.section as Section | 'report'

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

  let missing: { title: string; text?: string; to: string; label: string } | null = null
  if (missingNote)
    missing = {
      title: t('notFound.note'),
      text: t('notFound.noteText'),
      to: paths.notes(id),
      label: t('notFound.noteLink'),
    }
  else if (screenPath.section === 'columns' && screenPath.column && columnIndex === null)
    missing = {
      title: t('notFound.column'),
      text: t('notFound.columnText', { count: dataset.columns.length }),
      to: paths.columns(id),
      label: t('notFound.columnLink'),
    }
  else if (screenPath.section === 'findings' && screenPath.check && !check)
    missing = {
      title: t('notFound.check'),
      text: t('notFound.checkText'),
      to: paths.findings(id),
      label: t('notFound.checkLink'),
    }
  else if (screenPath.section === 'unknown')
    missing = {
      title: t('notFound.page'),
      to: paths.overview(id),
      label: t('notFound.overviewLink'),
    }

  const titles: string[] = []
  if (missing) titles.push(missing.title)
  else if (section) {
    if (editing) titles.push(t(editing.section === 'edit-note' ? 'notes.edit' : 'notes.new'))
    else if (columnIndex !== null) titles.push(t('titles.column', { position: columnIndex + 1 }))
    else if (check) titles.push(t(`checks.${check}.title`))
    titles.push(t(`sections.${editing ? 'notes' : section}`))
  }
  useDocumentTitle(...titles)

  useScreenPosition(location.key, missing ? missing.title : (section ?? ''))

  if (path.section === 'index') return <Navigate to={paths.overview(id)} replace />
  if (path.section === 'columns' && path.column === undefined)
    return <Navigate to={paths.column(id, suggestedColumn(dataset))} replace />

  // Sütun listesi seçime hemen tepki vermeli, bu yüzden çizim ertelenmez.
  const inspect = (index: number) => void navigate(paths.column(id, index), { flushSync: true })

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

  function changeKind(index: number, kind: ColumnKind | 'auto') {
    const previous = workspace.overrides?.[index] ?? 'auto'
    const set = (next: ColumnKind | 'auto') =>
      void updateWorkspace(workspace, source, { type: 'set-kind', index, kind: next })
    set(kind)
    const column = dataset.columns[index]
    notify(
      {
        key: 'columns.kindChanged',
        values: {
          name: column.name,
          kind: t(`kinds.${kind === 'auto' ? column.inferred : kind}`),
        },
      },
      () => set(previous),
    )
  }

  const form = editing ? (
    <NotePage
      key={location.pathname}
      dataset={dataset}
      note={note}
      scope={state?.scope ?? generalScope}
      onSave={saveNote}
      onDelete={async (original) => {
        const result = await removeNote(original)
        if (result === true) deleted.current = original.id
        return result
      }}
      onDismiss={closeNote}
    />
  ) : null
  const heading = section ? (
    <h1 key={`title-${section}`} className="page-heading section-enter" tabIndex={-1}>
      {t(`sections.${section}`)}
    </h1>
  ) : null

  return (
    <ScreenFrame
      active={{
        datasetId: id,
        datasetName: dataset.name,
        // Rapor ayrı bir sekme değildir, Genel bakış'ın altındadır.
        section: missing ? null : section === 'report' ? 'overview' : section,
        path:
          section === 'report' ? paths.overview(id) : (background?.pathname ?? location.pathname),
      }}
      unsavedId={store.hasSaveError(id) ? id : undefined}
      focused={!missing && section === 'report'}
    >
      {missing || !section ? (
        <NotFoundPage
          title={missing?.title}
          action={missing ? { to: missing.to, label: missing.label } : undefined}
        >
          {missing?.text}
        </NotFoundPage>
      ) : (
        <>
          <div className="screen">
            {/* Not listesinde "Yeni not" vardır, ikinci bir düğme gerekmez. */}
            {section === 'notes' ? null : (
              <button
                type="button"
                className="primary-button quick-note"
                disabled={busy}
                onClick={newNote}
              >
                <Pencil size={18} aria-hidden="true" />
                <span>{t('app.takeNote')}</span>
              </button>
            )}
            {section === 'report' ? null : (
              <div className="page-title">
                {heading}
                {section === 'notes' ? (
                  <button
                    type="button"
                    className="primary-button"
                    disabled={busy}
                    onClick={newNote}
                  >
                    <Plus size={18} aria-hidden="true" />
                    <span>{t('notes.new')}</span>
                  </button>
                ) : null}
                {section === 'overview' ? (
                  <Link
                    className="primary-button report-link"
                    to={paths.report(id)}
                    aria-label={t('report.create')}
                  >
                    <File size={18} aria-hidden="true" />
                    <span className="wide-label">{t('report.create')}</span>
                    <span className="narrow-label">{t('report.createShort')}</span>
                  </Link>
                ) : null}
              </div>
            )}
            <div className="section-enter" key={section} inert={busy}>
              {section === 'overview' ? (
                <DatasetOverview dataset={dataset} findingPath={(key) => paths.finding(id, key)}>
                  <AttentionList
                    dataset={dataset}
                    findings={findings}
                    marks={marks}
                    pathOf={(key) => paths.finding(id, key)}
                    allPath={paths.findings(id)}
                  />
                </DatasetOverview>
              ) : null}
              {section === 'columns' && columnIndex !== null ? (
                <ColumnDetails
                  dataset={dataset}
                  report={report}
                  marks={marks}
                  selected={columnIndex}
                  onSelect={inspect}
                  noteCount={
                    workspace.notes.filter((item) => item.columnIndex === columnIndex).length
                  }
                  onNote={newNote}
                  onNotes={() => {
                    const next: ScreenState = { column: columnIndex }
                    void navigate(paths.notes(id), { state: next })
                  }}
                  override={workspace.overrides?.[columnIndex]}
                  onKind={(kind) => changeKind(columnIndex, kind)}
                />
              ) : null}
              {section === 'findings' ? (
                <DatasetFindings
                  dataset={dataset}
                  findings={findings}
                  check={check}
                  start={screenState?.finding}
                  onCheck={(key, replace) => {
                    // Kendiliğinden yönlendirme, başka sekmeye geçen veya not yazan kullanıcıyı geri çekmez.
                    if (replace && (editing || window.location.pathname !== location.pathname))
                      return
                    void navigate(paths.finding(id, key), { replace })
                  }}
                  marks={marks}
                  onMark={(key, mark) => {
                    void updateWorkspace(workspace, source, { type: 'mark-finding', key, mark })
                  }}
                />
              ) : null}
              {section === 'report' ? (
                <ReportPage
                  onNotify={notify}
                  dataset={dataset}
                  findings={findings}
                  notes={workspace.notes}
                  marks={marks}
                  settings={workspace.report}
                  onSettings={(report) => {
                    void updateWorkspace(workspace, source, { type: 'set-report', report })
                  }}
                  heading={
                    <>
                      <Link
                        className="icon-button back-button"
                        to={paths.overview(id)}
                        aria-label={t('report.back')}
                      >
                        <ChevronLeft size={22} aria-hidden="true" />
                      </Link>
                      {heading}
                    </>
                  }
                />
              ) : null}
              {section === 'notes' ? (
                <DatasetNotes
                  dataset={dataset}
                  notes={workspace.notes}
                  initialColumn={screenState?.column ?? null}
                  openId={shownNote}
                  opened={path.section === 'note'}
                  listPath={paths.notes(id)}
                  columnPath={(index) => paths.column(id, index)}
                  checkPath={(key) => paths.finding(id, key)}
                  onOpen={(item) => {
                    if (path.section !== 'note' || item.id !== noteId) readNote(item.id)
                  }}
                  onEdit={(item) => editNote(item.id)}
                  onDelete={removeShownNote}
                />
              ) : null}
            </div>
          </div>
          {form}
        </>
      )}
    </ScreenFrame>
  )
}
