import { useCallback, useRef, useState } from 'react'
import { storage } from '../../storage'
import { AnalysisError, analyzeFile } from './analysis'
import { checkFiles, type ImportFailure } from './importFailure'
import type { Records } from './useRecords'
import type { ImportStage, ImportState, WorkspaceStore } from './workspaceContext'

/** Süren işi sayar, bu sırada ekrandaki düğmeler kapalı kalır. */
export type Track = <Result>(work: () => Promise<Result>) => Promise<Result>

/** Seçilen dosyayı okur, hesaplar ve tarayıcıya yazar. */
export function useFileImport(
  { markSave, publish, publishUnsaved, setUnsavedDataset, show }: Records,
  track: Track,
  setError: WorkspaceStore['setError'],
) {
  const [importing, setImporting] = useState<ImportState | null>(null)
  const importRun = useRef<AbortController | null>(null)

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
      return track(async () => {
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
            publishUnsaved(dataset, uploadedAt)
          }
          if (signal.aborted) return null
          show(dataset)
          return { dataset, report }
        } catch (reason) {
          return fail(reason instanceof AnalysisError ? reason.failure : { code: 'unreadable' })
        }
      })
    },
    [markSave, publish, publishUnsaved, setError, setUnsavedDataset, show, track],
  )

  return { importing, importFiles, cancelImport, clearImport }
}
