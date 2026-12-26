import { indexedDbStorage } from './indexedDb'
import type { WorkspaceStorage } from './workspaceStorage'

export const storage: WorkspaceStorage = indexedDbStorage

export * from './preferences'
export { createWorkspace, hasValidDatasetProfile, legacyGeneralNoteId } from './records'
export { applyWorkspaceEdit } from './workspace'
export type { NoteConflict, NoteResult, WorkspaceEdit } from './workspace'
export { WorkspaceStateError } from './workspaceStorage'
