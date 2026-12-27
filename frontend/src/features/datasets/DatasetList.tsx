import { useEffect, useEffectEvent, useState } from 'react'
import { Check, ChevronRight, FileText, Plus, Trash2 } from 'lucide-react'
import { Link } from 'react-router-dom'
import type { Workspace } from '../../engine/types'
import { useI18n } from '../../i18n'
import { Dialog } from '../../components/Dialog'
import { AddFileDialog } from './AddFileDialog'
import { useFileDrop } from './useFileDrop'
import { useWorkspaces } from './workspaceContext'
import './datasets.css'

interface Props {
  pathOf: (id: string) => string
  onFiles: (files: File[]) => void
  onDelete: (workspace: Workspace) => Promise<boolean>
}

export function DatasetList({ pathOf, onFiles, onDelete }: Props) {
  const { t, formatNumber } = useI18n()
  const { status, workspaces, activeId, error, refreshing, refresh } = useWorkspaces()
  const [chosen, setChosen] = useState<string | null>(null)
  const [adding, setAdding] = useState(false)
  const dragging = useFileDrop(onFiles, !adding)
  const deletion = workspaces.find(({ id }) => id === chosen)
  const unreadable = status === 'failed' || error?.key === 'errors.listRefreshFailed'

  // Başka sekmede eklenen veya silinen dosyalar da görünsün.
  const refreshOnOpen = useEffectEvent(() => {
    if (status !== 'loading') void refresh()
  })
  useEffect(() => refreshOnOpen(), [])

  return (
    <section className="panel settings-panel" aria-labelledby="dataset-list-title">
      <div className="dataset-heading">
        <div className="list-heading">
          <h2 id="dataset-list-title">{t('datasets.list')}</h2>
          {status === 'loading' ? null : (
            <span className="count-badge">{formatNumber(workspaces.length)}</span>
          )}
        </div>
        <button
          type="button"
          className="primary-button dataset-add"
          data-dragging={dragging}
          onClick={() => setAdding(true)}
        >
          <Plus size={18} aria-hidden="true" />
          {t(dragging ? 'upload.drop' : 'upload.add')}
        </button>
      </div>
      {status === 'loading' ? (
        <p role="status">{t('datasets.loading')}</p>
      ) : (
        <ul className="dataset-list">
          {workspaces.map((workspace) => (
            <DatasetRow
              key={workspace.id}
              workspace={workspace}
              active={workspace.id === activeId}
              path={pathOf(workspace.id)}
              onDelete={() => setChosen(workspace.id)}
            />
          ))}
        </ul>
      )}
      {unreadable ? (
        <button
          type="button"
          className="secondary-button dataset-retry"
          disabled={refreshing}
          onClick={() => void refresh()}
        >
          {t('common.retry')}
        </button>
      ) : null}
      {adding ? <AddFileDialog onFiles={onFiles} onDismiss={() => setAdding(false)} /> : null}
      {deletion ? (
        <DeletionQuestion
          key={deletion.id}
          name={deletion.name}
          notes={deletion.notes.length}
          onDismiss={() => setChosen(null)}
          onConfirm={() => onDelete(deletion)}
        />
      ) : null}
    </section>
  )
}

function DatasetRow({
  workspace,
  active,
  path,
  onDelete,
}: {
  workspace: Workspace
  active: boolean
  path: string
  onDelete: () => void
}) {
  const { t } = useI18n()
  const notes = workspace.notes.length
  const summary = [
    t('common.rows', { count: workspace.rowCount }),
    t('common.columns', { count: workspace.columnCount }),
    ...(workspace.isDemo ? [t('datasets.sample')] : []),
    ...(notes ? [t('notes.total', { count: notes })] : []),
  ].join(' · ')
  return (
    <li className="dataset-row" data-active={active}>
      <Link to={path} aria-current={active ? 'true' : undefined}>
        <span className="dataset-icon" aria-hidden="true">
          <FileText size={20} />
        </span>
        <span className="dataset-name">
          <strong translate="no">{workspace.name}</strong> <small>{summary}</small>
        </span>
        <span className="dataset-state" aria-hidden="true">
          {active ? <Check size={18} /> : <ChevronRight size={18} />}
        </span>
      </Link>
      {workspace.isDemo ? null : (
        <button
          type="button"
          className="icon-button"
          aria-label={t('datasets.deleteNamed', { name: workspace.name })}
          onClick={onDelete}
        >
          <Trash2 size={20} aria-hidden="true" />
        </button>
      )}
    </li>
  )
}

/** Silmeden önce, önde açılan pencerede sorulan soru. */
function DeletionQuestion({
  name,
  notes,
  onConfirm,
  onDismiss,
}: {
  name: string
  /** Dosyayla birlikte silinecek notların sayısı. */
  notes: number
  onConfirm: () => Promise<boolean>
  onDismiss: () => void
}) {
  const { t } = useI18n()
  const [state, setState] = useState<'asking' | 'deleting' | 'failed'>('asking')
  const deleting = state === 'deleting'

  async function confirm() {
    setState('deleting')
    if (!(await onConfirm())) setState('failed')
  }

  return (
    <Dialog
      title={t('datasets.deleteTitle')}
      description={name}
      busy={deleting}
      onDismiss={onDismiss}
    >
      <div className="dialog-body">
        <p>
          {notes ? t('datasets.deleteNotes', { count: notes }) : t('datasets.deleteChoices')}{' '}
          {t('datasets.deleteText')}
        </p>
        {state === 'failed' ? (
          <p className="dialog-error" role="alert">
            {t('errors.datasetNotDeleted')}
          </p>
        ) : null}
        <div className="dialog-actions">
          <button
            type="button"
            className="secondary-button"
            data-initial-focus
            disabled={deleting}
            onClick={onDismiss}
          >
            {t('common.cancel')}
          </button>
          <button
            type="button"
            className="danger-button"
            disabled={deleting}
            onClick={() => void confirm()}
          >
            {t(deleting ? 'common.deleting' : 'datasets.delete')}
          </button>
        </div>
      </div>
    </Dialog>
  )
}
