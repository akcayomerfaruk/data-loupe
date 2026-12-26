import { createContext, useContext } from 'react'
import type { Feedback } from '../../components/Toast'
import type { AnalysisProgress, FindingsReport } from '../../engine/analysis'
import type { Dataset, Workspace } from '../../engine/types'
import type { NoteResult, WorkspaceEdit } from '../../storage'
import type { Message } from '../../i18n'
import type { ImportFailure } from './importFailure'

/** Hesap adımlarına, sonucun tarayıcıya yazıldığı son adım eklenir. */
export type ImportStage = AnalysisProgress | (Omit<AnalysisProgress, 'step'> & { step: 'save' })

export type ImportState =
  | { status: 'running'; name: string; stage: ImportStage }
  /** Birden çok dosya seçildiyse `name` yoktur. */
  | { status: 'failed'; name?: string; failure: ImportFailure }

export interface ImportedDataset {
  dataset: Dataset
  report: FindingsReport
}

export interface WorkspaceStore {
  /** Kayıtlı veri setleri listesinin durumu. */
  status: 'loading' | 'ready' | 'failed'
  workspaces: Workspace[]
  /** Bellekte açık veri setleri, en son açılan başta. */
  opened: Dataset[]
  /** Bu sekmede en son bakılan veri seti. Menü ve üst çubuk bunu gösterir. */
  activeId: string | null
  activate: (id: string) => void
  busy: boolean
  refreshing: boolean
  error: Message | null
  setError: (message: Message | null) => void
  feedback: Feedback | null
  /** `undo` verilirse bildirim, geri alınana veya kapatılana kadar durur. */
  notify: (message: Message, undo?: () => void) => void
  dismissFeedback: () => void
  /** Veri setinin tarayıcıya yazılamamış bir değişikliği var mı? */
  isUnsaved: (id: string) => boolean
  hasSaveError: (id: string) => boolean
  /** Yazılamayan dosyayı ve değişiklikleri yeniden yazar. */
  retrySave: (id: string) => Promise<void>
  refresh: () => Promise<void>
  /** Başarılıysa `null`, değilse kullanıcıya gösterilecek açıklama döner. */
  openDataset: (workspace: Workspace) => Promise<Message | null>
  /** Açılmakta olan veya açılamayan dosya. */
  importing: ImportState | null
  /** Vazgeçilirse veya dosya açılamazsa `null` döner, nedeni `importing` içindedir. */
  importFiles: (files: File[]) => Promise<ImportedDataset | null>
  /** Süren işi durdurur, kaydı da geri alır. */
  cancelImport: () => void
  /** Açılış ekranından çıkınca, biten veya duran işin izini siler. */
  clearImport: () => void
  updateWorkspace: (
    workspace: Workspace,
    source: Dataset,
    edit: WorkspaceEdit,
  ) => Promise<{ result: NoteResult; persisted: boolean }>
  /** Kaydı siler. Listeden düşürmek için `forget` çağrılır, böylece önce ekran değişebilir. */
  removeDataset: (id: string) => Promise<void>
  forget: (id: string) => void
}

export const WorkspaceContext = createContext<WorkspaceStore | null>(null)

export function useWorkspaces() {
  const store = useContext(WorkspaceContext)
  if (!store) throw new Error('useWorkspaces must be used inside WorkspaceProvider.')
  return store
}
