import { useEffect, useState } from 'react'
import { useParams } from 'react-router-dom'
import { useWorkspaces } from '../features/datasets/workspaceContext'
import { useI18n, type Message } from '../i18n'
import { NotFoundPage } from '../pages/NotFoundPage'
import { datasetSlug } from '../pages/paths'
import { DatasetScreens } from './DatasetScreens'
import { ScreenFrame } from './ScreenFrame'
import { useDocumentTitle } from './useDocumentTitle'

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
