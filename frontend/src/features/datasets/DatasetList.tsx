import { useEffect, useEffectEvent, useState } from 'react'
import { Plus, Trash2 } from 'lucide-react'
import { Link } from 'react-router-dom'
import type { Workspace } from '../../engine/types'
import { useI18n } from '../../i18n'
import { Dialog } from '../../components/Dialog'
import { OpenFileButton } from './OpenFileButton'
import { useFileDrop } from './useFileDrop'
import { useWorkspaces } from './workspaceContext'
import './datasets.css'

interface Props {
  pathOf: (id: string) => string
  onFiles: (files: File[]) => void
  onDelete: (workspace: Workspace) => Promise<boolean>
}

export function DatasetList({ pathOf, onFiles, onDelete }: Props) {
  const { t } = useI18n()
  const { status, workspaces, activeId, error, refreshing, refresh } = useWorkspaces()
  const [chosen, setChosen] = useState<string | null>(null)
  const dragging = useFileDrop(onFiles)
  const deletion = workspaces.find(({ id }) => id === chosen)
  const unreadable = status === 'failed' || error?.key === 'errors.listRefreshFailed'

  // Başka sekmede eklenen veya silinen dosyalar da görünsün.
  const refreshOnOpen = useEffectEvent(() => {
    if (status !== 'loading') void refresh()
  })
  useEffect(() => refreshOnOpen(), [])

  return (
    <section className="panel settings-panel" aria-labelledby="dataset-list-title">
      <h2 id="dataset-list-title">{t('datasets.list')}</h2>
      <p className="settings-caption">{t('datasets.caption')}</p>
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
      <div className="dataset-open" data-dragging={dragging}>
        <OpenFileButton className="primary-button" onFiles={onFiles}>
          <Plus size={18} aria-hidden="true" />
          {t(dragging ? 'upload.drop' : 'upload.open')}
        </OpenFileButton>
        <span>{t('upload.dragHere')}</span>
      </div>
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
  const summary = [
    t('common.rows', { count: workspace.rowCount }),
    t('common.columns', { count: workspace.columnCount }),
    ...(workspace.isDemo ? [t('datasets.sample')] : []),
  ]
  return (
    <li className="dataset-row" data-active={active}>
      <Link to={path} aria-current={active ? 'true' : undefined}>
        <span>
          <strong translate="no">{workspace.name}</strong> <small>{summary.join(' · ')}</small>
        </span>
        {active ? (
          <span className="dataset-open-badge">{t('datasets.open')}</span>
        ) : (
          <span className="dataset-go" aria-hidden="true">
            {t('datasets.go')}
          </span>
        )}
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
