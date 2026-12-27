import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import type { Feedback } from '../../components/Toast'
import { demo, demoById } from '../../engine/demo'
import type { Dataset, DatasetNote, Workspace } from '../../engine/types'
import { useI18n, type Message } from '../../i18n'
import {
  applyWorkspaceEdit,
  createWorkspace,
  readActiveDataset,
  storage,
  WorkspaceStateError,
  type WorkspaceEdit,
} from '../../storage'
import { AnalysisError, analyzeFile, loadAnalyzedDataset } from './analysis'
import { checkFiles, type ImportFailure } from './importFailure'
import { sampleNotes } from './sampleNotes'
import {
  WorkspaceContext,
  type ImportStage,
  type ImportState,
  type WorkspaceStore,
} from './workspaceContext'

// Ekran değişirken eski veri seti bir an daha gerekir, bu yüzden son ikisi bellekte kalır.
const openedLimit = 2
const demoWorkspace = createWorkspace(demo)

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
  // Kaydı olanlar. Örnek veri, kullanıcı onu değiştirene kadar burada bulunmaz.
  const [items, setItems] = useState<Workspace[]>([])
  const [opened, setOpened] = useState<Dataset[]>([])
  const [unsaved, setUnsaved] = useState<ReadonlyMap<string, Dataset>>(new Map())
  const [failedSaves, setFailedSaves] = useState<ReadonlySet<string>>(new Set())
  const [activeId, activate] = useState(readActiveDataset)
  const [importing, setImporting] = useState<ImportState | null>(null)
  const importRun = useRef<AbortController | null>(null)
  const [pending, setPending] = useState(0)
  const [refreshing, setRefreshing] = useState(false)
  const [error, setError] = useState<Message | null>(null)
  const [feedback, setFeedback] = useState<Feedback | null>(null)
  const saveSequence = useRef(0)
  /** Tarayıcıya yazılamayan değişiklikler, yapıldıkları sırayla. */
  const failedEdits = useRef(new Map<string, WorkspaceEdit[]>())
  // Eşzamansız işlemler bittiğinde en güncel değerleri buradan okur.
  const latest = useRef({ opened, unsaved, items })
  useEffect(() => {
    latest.current.items = items
  }, [items])

  const show = useCallback((dataset: Dataset) => {
    const next = [dataset, ...latest.current.opened.filter(({ id }) => id !== dataset.id)]
    latest.current.opened = next.slice(0, openedLimit)
    setOpened(latest.current.opened)
  }, [])

  const setUnsavedDataset = useCallback((id: string, dataset?: Dataset) => {
    const next = new Map(latest.current.unsaved)
    if (dataset) next.set(id, dataset)
    else next.delete(id)
    latest.current.unsaved = next
    setUnsaved(next)
  }, [])

  const markSave = useCallback((id: string, failed: boolean) => {
    setFailedSaves((current) => {
      if (current.has(id) === failed) return current
      const next = new Set(current)
      if (failed) next.add(id)
      else next.delete(id)
      return next
    })
  }, [])

  const publish = useCallback((next: Workspace) => {
    setItems((current) =>
      current.some(({ id }) => id === next.id)
        ? current.map((item) => (item.id === next.id ? next : item))
        : [...current, next],
    )
  }, [])

  const loadList = useCallback(async () => {
    const saved = await storage.listWorkspaces()
    const savedIds = new Set(saved.map(({ id }) => id))
    setItems((current) => [
      ...saved,
      ...current.filter(({ id }) => !savedIds.has(id) && latest.current.unsaved.has(id)),
    ])
    setStatus('ready')
  }, [])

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
    async (workspace: Workspace): Promise<Message | null> => {
      const { id } = workspace
      setPending((count) => count + 1)
      try {
        const dataset =
          latest.current.opened.find((item) => item.id === id) ??
          latest.current.unsaved.get(id) ??
          (workspace.isDemo ? demoById(id) : await loadAnalyzedDataset(id))
        if (!dataset) return { key: 'errors.datasetUnavailable' }
        show(dataset)
        return null
      } catch (reason) {
        return describe(reason)
      } finally {
        setPending((count) => count - 1)
      }
    },
    [show],
  )

  const cancelImport = useCallback(() => importRun.current?.abort(), [])
  const clearImport = useCallback(() => {
    importRun.current?.abort()
    setImporting(null)
  }, [])

  const importFiles = useCallback(
    async (files: File[], sheet?: string) => {
      if (!files.length) return null
      importRun.current?.abort()
      const run = new AbortController()
      importRun.current = run
      const { signal } = run
      const [file] = files
      const name = files.length === 1 ? file.name : undefined
      const fail = (failure: ImportFailure) => {
        if (!signal.aborted) setImporting({ status: 'failed', name, failure })
        return null
      }
      const progress = (stage: ImportStage) => {
        if (!signal.aborted) setImporting({ status: 'running', name: file.name, stage })
      }
      setError(null)
      const problem = checkFiles(files)
      if (problem) return fail(problem)

      progress({ step: 'read' })
      setPending((count) => count + 1)
      try {
        const result = await analyzeFile(file, { signal, onProgress: progress }, sheet)
        if ('sheets' in result) {
          setImporting({ status: 'choosing', name: file.name, file, sheets: result.sheets })
          return null
        }
        const { dataset, report } = result
        if (!report) return fail({ code: 'not-started' })
        progress({
          step: 'save',
          rows: dataset.rows.length,
          columns: dataset.columns.length,
        })
        const uploadedAt = Date.now()
        try {
          publish(await storage.importDataset(dataset, uploadedAt, signal))
          setUnsavedDataset(dataset.id)
          markSave(dataset.id, false)
        } catch {
          if (signal.aborted) return null
          setUnsavedDataset(dataset.id, dataset)
          setItems((current) => {
            const stored = current.find(({ id }) => id === dataset.id)
            return [
              ...current.filter(({ id }) => id !== dataset.id),
              {
                ...(stored ?? createWorkspace(dataset)),
                name: dataset.name,
                rowCount: dataset.rows.length,
                columnCount: dataset.columns.length,
                uploadedAt,
              },
            ]
          })
        }
        if (signal.aborted) return null
        show(dataset)
        return { dataset, report }
      } catch (reason) {
        return fail(reason instanceof AnalysisError ? reason.failure : { code: 'unreadable' })
      } finally {
        setPending((count) => count - 1)
      }
    },
    [markSave, publish, setUnsavedDataset, show],
  )

  /** Önceden yazılamayanlar atlanırsa sonraki kayıt onları siler, bu yüzden önce onlar yazılır. */
  const writeFailedEdits = useCallback(async (seed: Workspace, dataset?: Dataset) => {
    for (const edit of failedEdits.current.get(seed.id) ?? [])
      await storage.editWorkspace(seed, edit, dataset).catch((reason) => {
        // Not bu arada başka bir sekmede silinmiştir.
        if (!(reason instanceof WorkspaceStateError)) throw reason
      })
    failedEdits.current.delete(seed.id)
  }, [])

  const updateWorkspace = useCallback(
    async (shown: Workspace, source: Dataset, edit: WorkspaceEdit) => {
      const { id } = shown
      // "Geri al" gibi sonradan çalışan işler, ekranın eski hâlini vermiş olabilir.
      const workspace = latest.current.items.find((item) => item.id === id) ?? shown
      const sequence = ++saveSequence.current
      const pendingDataset = latest.current.unsaved.get(id)
      try {
        await writeFailedEdits(workspace, pendingDataset)
        const saved = await storage.editWorkspace(workspace, edit, pendingDataset)
        if (!saved.conflict && pendingDataset) setUnsavedDataset(id)
        publish(saved.workspace)
        if (saveSequence.current === sequence) markSave(id, false)
        return { result: saved.conflict ?? true, persisted: !saved.conflict }
      } catch (reason) {
        if (saveSequence.current === sequence) markSave(id, true)
        if (reason instanceof WorkspaceStateError) return { result: false, persisted: false }
        const fallback = applyWorkspaceEdit(workspace, edit)
        if (!fallback || 'current' in fallback)
          return { result: fallback ?? false, persisted: false }
        if (!workspace.isDemo) setUnsavedDataset(id, pendingDataset ?? source)
        failedEdits.current.set(id, [...(failedEdits.current.get(id) ?? []), edit])
        publish(fallback)
        return { result: true, persisted: false }
      }
    },
    [markSave, publish, setUnsavedDataset, writeFailedEdits],
  )

  const retrySave = useCallback(
    async (id: string) => {
      const workspace = latest.current.items.find((item) => item.id === id)
      if (!workspace) return
      setPending((count) => count + 1)
      try {
        const dataset = latest.current.unsaved.get(id)
        if (dataset) await storage.importDataset(dataset, workspace.uploadedAt ?? Date.now())
        await writeFailedEdits(workspace)
        const saved = (await storage.listWorkspaces()).find((item) => item.id === id)
        if (saved) publish(saved)
        setUnsavedDataset(id)
        markSave(id, false)
      } catch {
        markSave(id, true)
      } finally {
        setPending((count) => count - 1)
      }
    },
    [markSave, publish, setUnsavedDataset, writeFailedEdits],
  )

  const removeDataset = useCallback(async (id: string) => {
    const onlyInMemory = latest.current.unsaved.has(id)
    setPending((count) => count + 1)
    try {
      await storage.removeWorkspace(id).catch((reason) => {
        if (!onlyInMemory) throw reason
      })
    } finally {
      setPending((count) => count - 1)
    }
  }, [])

  const forget = useCallback(
    (id: string) => {
      setUnsavedDataset(id)
      markSave(id, false)
      failedEdits.current.delete(id)
      latest.current.opened = latest.current.opened.filter((item) => item.id !== id)
      setOpened(latest.current.opened)
      setItems((current) => current.filter((item) => item.id !== id))
    },
    [markSave, setUnsavedDataset],
  )

  const workspaces = useMemo(() => {
    const sample = mergeDemoWorkspace(
      sampleNotes(i18n),
      items.find(({ id }) => id === demo.id),
    )
    return orderWorkspaces([sample, ...items.filter(({ id }) => id !== demo.id)], i18n.locale)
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
    importing,
    importFiles,
    cancelImport,
    clearImport,
    updateWorkspace,
    removeDataset,
    forget,
  }
  return <WorkspaceContext value={store}>{children}</WorkspaceContext>
}
