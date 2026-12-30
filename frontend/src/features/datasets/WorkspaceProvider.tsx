import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react'
import type { Feedback } from '../../components/Toast'
import { demoById, demoInfo } from '../../engine/demo'
import type { DatasetNote, Workspace } from '../../engine/types'
import { useI18n, type Message } from '../../i18n'
import { readActiveDataset, storage } from '../../storage'
import { AnalysisError, loadAnalyzedDataset } from './analysis'
import { sampleNotes } from './sampleNotes'
import { useFileImport, type Track } from './useFileImport'
import { useRecords } from './useRecords'
import { useSaving } from './useSaving'
import { WorkspaceContext, type WorkspaceStore } from './workspaceContext'

const demoWorkspace: Workspace = { ...demoInfo, isDemo: true, notes: [] }

function mergeDemoWorkspace(notes: DatasetNote[], saved?: Workspace): Workspace {
  return {
    ...demoWorkspace,
    notes,
    ...saved,
    id: demoWorkspace.id,
    name: demoWorkspace.name,
    isDemo: true,
    rowCount: demoWorkspace.rowCount,
    columnCount: demoWorkspace.columnCount,
  }
}

/** Dosya gezginlerindeki gibi: "rapor 2", "rapor 10"dan önce gelir. */
const orderWorkspaces = (workspaces: Workspace[], locale: string) =>
  workspaces.sort((a, b) => a.name.localeCompare(b.name, locale, { numeric: true }))

function describe(reason: unknown): Message {
  if (!(reason instanceof AnalysisError)) return { key: 'errors.datasetFailed' }
  const started = reason.failure.code !== 'not-started'
  return { key: started ? 'errors.unreadable' : 'errors.analysisNotStarted' }
}

export function WorkspaceProvider({ children }: { children: ReactNode }) {
  const i18n = useI18n()
  const [status, setStatus] = useState<WorkspaceStore['status']>('loading')
  const [activeId, activate] = useState(readActiveDataset)
  const [pending, setPending] = useState(0)
  const [refreshing, setRefreshing] = useState(false)
  const [error, setError] = useState<Message | null>(null)
  const [feedback, setFeedback] = useState<Feedback | null>(null)
  const track = useCallback<Track>(async (work) => {
    setPending((count) => count + 1)
    try {
      return await work()
    } finally {
      setPending((count) => count - 1)
    }
  }, [])
  const records = useRecords()
  const { items, opened, unsaved, failedSaves, read, show, replaceSaved, drop } = records
  const files = useFileImport(records, track, setError)
  const { updateWorkspace, retrySave, forgetEdits } = useSaving(records, track)

  const loadList = useCallback(
    () =>
      storage.listWorkspaces().then((saved) => {
        replaceSaved(saved)
        setStatus('ready')
      }),
    [replaceSaved],
  )

  useEffect(() => {
    loadList().catch(() => {
      setStatus('failed')
      setError({ key: 'errors.listFailed' })
    })
  }, [loadList])

  useEffect(() => {
    if (!feedback || feedback.undo) return
    const timer = window.setTimeout(() => setFeedback(null), 3000)
    return () => window.clearTimeout(timer)
  }, [feedback])

  const notify = useCallback((message: Message, undo?: () => void) => {
    setFeedback({ id: Date.now(), message, undo })
  }, [])
  const dismissFeedback = useCallback(() => setFeedback(null), [])

  const refresh = useCallback(async () => {
    setError(null)
    setRefreshing(true)
    try {
      await loadList()
    } catch {
      setError({ key: 'errors.listRefreshFailed' })
    } finally {
      setRefreshing(false)
    }
  }, [loadList])

  const openDataset = useCallback(
    (workspace: Workspace): Promise<Message | null> =>
      track(async () => {
        const { id } = workspace
        try {
          const dataset =
            read().opened.find((item) => item.id === id) ??
            read().unsaved.get(id) ??
            (workspace.isDemo ? demoById(id) : await loadAnalyzedDataset(id))
          if (!dataset) return { key: 'errors.datasetUnavailable' }
          show(dataset)
          return null
        } catch (reason) {
          return describe(reason)
        }
      }),
    [read, show, track],
  )

  const removeDataset = useCallback(
    async (id: string) => {
      const onlyInMemory = read().unsaved.has(id)
      await track(() =>
        storage.removeWorkspace(id).catch((reason) => {
          if (!onlyInMemory) throw reason
        }),
      )
    },
    [read, track],
  )

  const forget = useCallback(
    (id: string) => {
      forgetEdits(id)
      drop(id)
    },
    [drop, forgetEdits],
  )

  const workspaces = useMemo(() => {
    const sample = mergeDemoWorkspace(
      sampleNotes(i18n),
      items.find(({ id }) => id === demoInfo.id),
    )
    return orderWorkspaces([sample, ...items.filter(({ id }) => id !== demoInfo.id)], i18n.locale)
  }, [items, i18n])
  const store: WorkspaceStore = {
    status,
    workspaces,
    opened,
    activeId,
    activate,
    busy: pending > 0,
    refreshing,
    error,
    setError,
    feedback,
    notify,
    dismissFeedback,
    isUnsaved: (id) => unsaved.has(id),
    hasSaveError: (id) => unsaved.has(id) || failedSaves.has(id),
    retrySave,
    refresh,
    openDataset,
    ...files,
    updateWorkspace,
    removeDataset,
    forget,
  }
  return <WorkspaceContext value={store}>{children}</WorkspaceContext>
}
