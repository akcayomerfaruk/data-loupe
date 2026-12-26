import type { Dataset, Workspace } from '../engine/types'
import { createWorkspace, isValidDatasetSource, parseWorkspace } from './records'
import { applyWorkspaceEdit, type NoteConflict, type WorkspaceEdit } from './workspace'
import { WorkspaceStateError, type WorkspaceStorage } from './workspaceStorage'

let database: Promise<IDBDatabase> | undefined

function openDatabase() {
  if (database) return database
  const opening = new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open('veri-atlasi', 1)
    request.onupgradeneeded = () => {
      request.result.createObjectStore('datasets', { keyPath: 'id' })
      request.result.createObjectStore('workspaces', { keyPath: 'id' })
    }
    request.onsuccess = () => {
      const connection = request.result
      const clearConnection = () => {
        if (database === opening) database = undefined
      }
      connection.onclose = clearConnection
      connection.onversionchange = () => {
        connection.close()
        clearConnection()
      }
      resolve(connection)
    }
    request.onerror = () => reject(request.error)
  })
  database = opening
  void opening.catch(() => {
    if (database === opening) database = undefined
  })
  return opening
}

async function listWorkspaces(): Promise<Workspace[]> {
  const connection = await openDatabase()
  return new Promise((resolve, reject) => {
    const request = connection.transaction('workspaces').objectStore('workspaces').getAll()
    request.onsuccess = () => {
      const entries = Array.isArray(request.result) ? request.result : []
      resolve(
        entries.flatMap((entry) => {
          const workspace = parseWorkspace(entry)
          return workspace ? [workspace] : []
        }),
      )
    }
    request.onerror = () => reject(request.error)
  })
}

async function readDataset(id: string): Promise<Dataset | undefined> {
  const connection = await openDatabase()
  return new Promise((resolve, reject) => {
    const request = connection.transaction('datasets').objectStore('datasets').get(id)
    request.onsuccess = () =>
      resolve(isValidDatasetSource(request.result) ? request.result : undefined)
    request.onerror = () => reject(request.error)
  })
}

function recordTransaction(
  connection: IDBDatabase,
  stores: string[],
  write: (transaction: IDBTransaction) => void,
  signal?: AbortSignal,
) {
  return new Promise<void>((resolve, reject) => {
    signal?.throwIfAborted()
    const transaction = connection.transaction(stores, 'readwrite')
    const cancel = () => transaction.abort()
    const settle = () => signal?.removeEventListener('abort', cancel)
    transaction.oncomplete = () => {
      settle()
      resolve()
    }
    transaction.onabort = () => {
      settle()
      reject(transaction.error ?? new WorkspaceStateError())
    }
    signal?.addEventListener('abort', cancel)
    write(transaction)
  })
}

async function saveDatasetProfile(profile: Dataset) {
  const connection = await openDatabase()
  await recordTransaction(connection, ['datasets'], (transaction) => {
    const store = transaction.objectStore('datasets')
    const request = store.get(profile.id)
    request.onsuccess = () => {
      const current = request.result as Dataset | undefined
      if (!current || (current.profileVersion ?? 0) >= (profile.profileVersion ?? 0)) return
      const { profileVersion, columns, missingCells, duplicateRows } = profile
      store.put({ ...current, profileVersion, columns, missingCells, duplicateRows })
    }
  })
}

async function commitWorkspace(
  seed: Workspace,
  change: (current: Workspace) => Workspace | undefined,
  dataset?: Dataset,
  signal?: AbortSignal,
) {
  const connection = await openDatabase()
  const stores = dataset ? ['workspaces', 'datasets'] : ['workspaces']
  let committed: Workspace | undefined
  let stateRejected = false
  const write = (transaction: IDBTransaction) => {
    const store = transaction.objectStore('workspaces')
    const request = store.get(seed.id)
    request.onsuccess = () => {
      const stored = parseWorkspace(request.result)
      if (!stored && !dataset && !seed.isDemo) {
        stateRejected = true
        transaction.abort()
        return
      }
      const current = stored ?? seed
      committed = change(current)
      if (stored && committed === current) return
      if (!committed) {
        stateRejected = true
        transaction.abort()
        return
      }
      store.put(committed)
      if (dataset) transaction.objectStore('datasets').put(dataset)
    }
  }
  await recordTransaction(connection, stores, write, signal).catch((error) => {
    if (stateRejected) throw new WorkspaceStateError()
    throw error
  })
  if (!committed) throw new WorkspaceStateError()
  return committed
}

function importDataset(dataset: Dataset, uploadedAt: number, signal?: AbortSignal) {
  return commitWorkspace(
    createWorkspace(dataset),
    (stored) => ({
      ...stored,
      name: dataset.name,
      rowCount: dataset.rows.length,
      columnCount: dataset.columns.length,
      uploadedAt,
    }),
    dataset,
    signal,
  )
}

async function editWorkspace(seed: Workspace, edit: WorkspaceEdit, pendingDataset?: Dataset) {
  let conflict: NoteConflict | undefined
  const workspace = await commitWorkspace(
    seed,
    (stored) => {
      const edited = applyWorkspaceEdit(stored, edit)
      if (edited && 'current' in edited) {
        conflict = edited
        return stored
      }
      if (!edited || !pendingDataset) return edited
      return {
        ...edited,
        name: pendingDataset.name,
        rowCount: pendingDataset.rows.length,
        uploadedAt: seed.uploadedAt,
      }
    },
    pendingDataset,
  )
  return { workspace, conflict }
}

async function removeWorkspace(id: string) {
  const connection = await openDatabase()
  await recordTransaction(connection, ['workspaces', 'datasets'], (transaction) => {
    transaction.objectStore('workspaces').delete(id)
    transaction.objectStore('datasets').delete(id)
  })
}

/** Tarayıcı veritabanı. Adı ve sürümü değişirse eski kayıtlar görünmez. */
export const indexedDbStorage: WorkspaceStorage = {
  listWorkspaces,
  readDataset,
  saveDatasetProfile,
  importDataset,
  editWorkspace,
  removeWorkspace,
}
