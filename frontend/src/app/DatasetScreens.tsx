import { useEffect } from 'react'
import { ChevronLeft, File, Pencil, Plus } from 'lucide-react'
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom'
import { suggestedColumn } from '../engine/suggestedColumn'
import type { ColumnKind, Dataset, Workspace } from '../engine/types'
import { ColumnDetails } from '../features/columns/ColumnDetails'
import { useWorkspaces } from '../features/datasets/workspaceContext'
import { AttentionList } from '../features/findings/AttentionList'
import { DatasetFindings } from '../features/findings/DatasetFindings'
import { useFindings } from '../features/findings/useFindings'
import { DatasetNotes } from '../features/notes/DatasetNotes'
import { generalScope } from '../features/notes/noteScope'
import { DatasetOverview } from '../features/overview/DatasetOverview'
import { useI18n } from '../i18n'
import { NotePage } from '../pages/NotePage'
import { NotFoundPage } from '../pages/NotFoundPage'
import { paths } from '../pages/paths'
import { ReportPage } from '../pages/ReportPage'
import { rememberActiveDataset } from '../storage'
import { describeMissing, readAddress, screenTitles, type ScreenState } from './datasetAddress'
import { ScreenFrame } from './ScreenFrame'
import { shownDataset } from './shownDataset'
import { useDocumentTitle } from './useDocumentTitle'
import { useNoteNavigation } from './useNoteNavigation'
import { useScreenPosition } from './useScreenPosition'

/** Her çizimde yeni nesne oluşmasın, rapor bulguları yeniden yazmasın. */
const noMarks = {}

/** Açık veri setinin ekranları: genel bakış, sütunlar, bulgular, notlar ve rapor. */
export function DatasetScreens({ workspace, source }: { workspace: Workspace; source: Dataset }) {
  const i18n = useI18n()
  const { t } = i18n
  const store = useWorkspaces()
  const { status, busy, updateWorkspace, notify, activate } = store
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

  const address = readAddress(location, dataset.columns.length)
  const { path, state, editing, background, screenState, columnIndex, check, section } = address
  const notes = useNoteNavigation(workspace, source, address)
  const { newNote } = notes
  const problem = notes.missingNote ? 'note' : address.missing
  const missing = problem && describeMissing(i18n, problem, id, dataset.columns.length)
  useDocumentTitle(...(missing ? [missing.title] : screenTitles(i18n, address)))

  useScreenPosition(location.key, missing ? missing.title : (section ?? ''))

  if (path.section === 'index') return <Navigate to={paths.overview(id)} replace />
  if (path.section === 'columns' && path.column === undefined)
    return <Navigate to={paths.column(id, suggestedColumn(dataset))} replace />

  // Sütun listesi seçime hemen tepki vermeli, bu yüzden çizim ertelenmez.
  const inspect = (index: number) => void navigate(paths.column(id, index), { flushSync: true })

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
      note={notes.note}
      scope={state?.scope ?? generalScope}
      onSave={notes.saveNote}
      onDelete={notes.removeEditedNote}
      onDismiss={notes.closeNote}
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
                  notes={workspace.notes}
                  onNote={newNote}
                  onNotes={() => {
                    const next: ScreenState = { column: columnIndex }
                    void navigate(paths.notes(id), { state: next })
                  }}
                  overrides={workspace.overrides}
                  onKind={changeKind}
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
                  openId={address.shownNote}
                  opened={path.section === 'note'}
                  listPath={paths.notes(id)}
                  columnPath={(index) => paths.column(id, index)}
                  checkPath={(key) => paths.finding(id, key)}
                  onOpen={(item) => {
                    if (path.section !== 'note' || item.id !== address.noteId)
                      notes.readNote(item.id)
                  }}
                  onEdit={(item) => notes.editNote(item.id)}
                  onDelete={notes.removeShownNote}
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
