import { useEffect, useState } from 'react'
import { Outlet, useLocation, useNavigate } from 'react-router-dom'
import { Toast } from '../components/Toast'
import { demoInfo } from '../engine/demo'
import type { Workspace } from '../engine/types'
import { latestUpload, useWorkspaces } from '../features/datasets/workspaceContext'
import { WorkspaceProvider } from '../features/datasets/WorkspaceProvider'
import { rememberFindings } from '../features/findings/useFindings'
import { useI18n } from '../i18n'
import { paths } from '../pages/paths'
import { rememberActiveDataset } from '../storage'
import type { ShellContext } from './shellContext'

export function AppShell() {
  return (
    <WorkspaceProvider>
      <Shell />
    </WorkspaceProvider>
  )
}

function Shell() {
  const { language } = useI18n()
  const store = useWorkspaces()
  const { workspaces, clearImport, dismissFeedback } = store
  const navigate = useNavigate()
  const { pathname } = useLocation()
  // Ekran okuyucunun sesi ve dile bağlı stiller için.
  useEffect(() => {
    document.documentElement.lang = language
  }, [language])

  // Geri tuşuyla veya başka bir adresle çıkmak da vazgeçmektir.
  useEffect(() => {
    if (pathname !== paths.welcome) clearImport()
  }, [pathname, clearImport])

  // "Geri al" yalnızca işin yapıldığı bölümde durur. Başka bölümde neyin geri alınacağı anlaşılmaz.
  const hasUndo = Boolean(store.feedback?.undo)
  const place = pathname.split('/').slice(0, 4).join('/')
  const [undoPlace, setUndoPlace] = useState<string | null>(null)
  if (!hasUndo && undoPlace !== null) setUndoPlace(null)
  if (hasUndo && undoPlace === null) setUndoPlace(place)
  useEffect(() => {
    if (undoPlace !== null && undoPlace !== place) dismissFeedback()
  }, [undoPlace, place, dismissFeedback])

  async function importFiles(files: File[], sheet?: string) {
    if (!files.length) return
    const result = store.importFiles(files, sheet)
    if (pathname !== paths.welcome) await navigate(paths.welcome, { state: { returns: true } })
    const imported = await result
    if (!imported) return
    rememberFindings(imported.dataset, imported.report)
    // Açılış ekranı geçmişte kalmaz, geri tuşu dosyanın seçildiği ekrana döner.
    await navigate(paths.overview(imported.dataset.id), { replace: true })
  }

  async function deleteDataset({ id }: Workspace) {
    try {
      await store.removeDataset(id)
    } catch {
      return false
    }
    if (id === store.activeId) {
      const next = latestUpload(workspaces, id)?.id ?? demoInfo.id
      store.activate(next)
      if (!store.isUnsaved(next)) rememberActiveDataset(next)
    }
    store.forget(id)
    store.notify({ key: 'datasets.deleted' })
    return true
  }

  const context: ShellContext = {
    importFiles: (files, sheet) => void importFiles(files, sheet),
    deleteDataset,
  }

  return (
    <>
      <Outlet context={context} />
      <Toast feedback={store.feedback} onDismiss={dismissFeedback} />
    </>
  )
}
