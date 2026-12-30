import { useCallback, useRef } from 'react'
import type { Dataset, Workspace } from '../../engine/types'
import { applyWorkspaceEdit, storage, WorkspaceStateError, type WorkspaceEdit } from '../../storage'
import type { Track } from './useFileImport'
import type { Records } from './useRecords'

/** Değişiklikleri tarayıcıya yazar. Yazılamayanlar bellekte durur ve sonra yeniden denenir. */
export function useSaving({ markSave, publish, read, setUnsavedDataset }: Records, track: Track) {
  const saveSequence = useRef(0)
  /** Tarayıcıya yazılamayan değişiklikler, yapıldıkları sırayla. */
  const failedEdits = useRef(new Map<string, WorkspaceEdit[]>())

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
      const workspace = read().items.find((item) => item.id === id) ?? shown
      const sequence = ++saveSequence.current
      const pendingDataset = read().unsaved.get(id)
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
    [markSave, publish, read, setUnsavedDataset, writeFailedEdits],
  )

  const retrySave = useCallback(
    async (id: string) => {
      const workspace = read().items.find((item) => item.id === id)
      if (!workspace) return
      await track(async () => {
        try {
          const dataset = read().unsaved.get(id)
          if (dataset) await storage.importDataset(dataset, workspace.uploadedAt ?? Date.now())
          await writeFailedEdits(workspace)
          const saved = (await storage.listWorkspaces()).find((item) => item.id === id)
          if (saved) publish(saved)
          setUnsavedDataset(id)
          markSave(id, false)
        } catch {
          markSave(id, true)
        }
      })
    },
    [markSave, publish, read, setUnsavedDataset, track, writeFailedEdits],
  )

  const forgetEdits = useCallback((id: string) => void failedEdits.current.delete(id), [])

  return { updateWorkspace, retrySave, forgetEdits }
}
