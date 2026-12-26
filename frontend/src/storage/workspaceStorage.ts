import type { Dataset, Workspace } from '../engine/types'
import type { NoteConflict, WorkspaceEdit } from './workspace'

/** Veri setleri ve notlar için depolama arayüzü. Ekranlar nereye yazıldığını bilmez. */
export interface WorkspaceStorage {
  listWorkspaces(): Promise<Workspace[]>
  /** Kayıt yoksa veya bozuksa `undefined` döner. */
  readDataset(id: string): Promise<Dataset | undefined>
  /** Yalnızca hesaplanan özeti yeniler. Daha yeni bir özetin üzerine yazmaz. */
  saveDatasetProfile(profile: Dataset): Promise<void>
  /**
   * Dosyayı kaydeder. Aynı dosyanın notları ve sütun türleri korunur.
   * @param signal Kayıt bitmeden vazgeçilirse hiçbir şey yazılmaz.
   */
  importDataset(dataset: Dataset, uploadedAt: number, signal?: AbortSignal): Promise<Workspace>
  /** @param pendingDataset Daha önce yazılamamış veri seti, değişiklikle birlikte kaydedilir. */
  editWorkspace(
    seed: Workspace,
    edit: WorkspaceEdit,
    pendingDataset?: Dataset,
  ): Promise<{ workspace: Workspace; conflict?: NoteConflict }>
  removeWorkspace(id: string): Promise<void>
}

/** Kayıt başka bir sekmede silindiği veya değiştiği için güncellenemedi. */
export class WorkspaceStateError extends Error {
  constructor() {
    super('workspace-state')
    this.name = 'WorkspaceStateError'
  }
}
