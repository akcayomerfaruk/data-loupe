import { useCallback, useEffect, useRef, useState } from 'react'
import type { Dataset, Workspace } from '../../engine/types'
import { createWorkspace } from '../../storage'

// Ekran değişirken eski veri seti bir an daha gerekir, bu yüzden son ikisi bellekte kalır.
const openedLimit = 2

/** Kayıtların ve açık veri setlerinin bellekteki hâli. Tarayıcıya yazmaz. */
export function useRecords() {
  // Kaydı olanlar. Örnek veri, kullanıcı onu değiştirene kadar burada bulunmaz.
  const [items, setItems] = useState<Workspace[]>([])
  const [opened, setOpened] = useState<Dataset[]>([])
  /** Dosyası tarayıcıya yazılamayanlar. */
  const [unsaved, setUnsaved] = useState<ReadonlyMap<string, Dataset>>(new Map())
  const [failedSaves, setFailedSaves] = useState<ReadonlySet<string>>(new Set())
  const latest = useRef({ opened, unsaved, items })
  useEffect(() => {
    latest.current.items = items
  }, [items])
  /** Eşzamansız işlemler bittiğinde en güncel değerleri buradan okur. */
  const read = useCallback(() => latest.current, [])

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

  /** Tarayıcıdan okunan liste. Yalnızca bellekte duranlar listede kalır. */
  const replaceSaved = useCallback((saved: Workspace[]) => {
    const savedIds = new Set(saved.map(({ id }) => id))
    setItems((current) => [
      ...saved,
      ...current.filter(({ id }) => !savedIds.has(id) && latest.current.unsaved.has(id)),
    ])
  }, [])

  /** Dosyası yazılamayan veri setini, varsa eski kaydının notlarıyla listeye koyar. */
  const publishUnsaved = useCallback(
    (dataset: Dataset, uploadedAt: number) => {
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
    },
    [setUnsavedDataset],
  )

  const drop = useCallback(
    (id: string) => {
      setUnsavedDataset(id)
      markSave(id, false)
      latest.current.opened = latest.current.opened.filter((item) => item.id !== id)
      setOpened(latest.current.opened)
      setItems((current) => current.filter((item) => item.id !== id))
    },
    [markSave, setUnsavedDataset],
  )

  return {
    items,
    opened,
    unsaved,
    failedSaves,
    read,
    show,
    setUnsavedDataset,
    markSave,
    publish,
    replaceSaved,
    publishUnsaved,
    drop,
  }
}

export type Records = ReturnType<typeof useRecords>
