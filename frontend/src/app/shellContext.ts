import { useOutletContext } from 'react-router-dom'
import type { Workspace } from '../engine/types'

export interface ShellContext {
  /** Dosyayı açılış ekranında açar, bitince Genel bakış'a geçer. */
  importFiles: (files: File[], sheet?: string) => void
  /** Silindiyse `true` döner. */
  deleteDataset: (workspace: Workspace) => Promise<boolean>
}

export const useShell = () => useOutletContext<ShellContext>()
