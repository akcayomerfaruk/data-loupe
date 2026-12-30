import type {
  ColumnKind,
  DatasetNote,
  FindingMark,
  ReportSettings,
  Workspace,
} from '../engine/types'

export type WorkspaceEdit =
  | { type: 'set-kind'; index: number; kind: ColumnKind | 'auto' }
  | { type: 'mark-finding'; key: string; mark: FindingMark | null }
  | { type: 'set-report'; report: ReportSettings }
  | { type: 'save-note'; note: DatasetNote; original?: DatasetNote }
  | { type: 'delete-note'; original: DatasetNote }

export interface NoteConflict {
  current: DatasetNote
}
export type NoteResult = boolean | NoteConflict

export function applyWorkspaceEdit(
  workspace: Workspace,
  edit: WorkspaceEdit,
): Workspace | NoteConflict | undefined {
  // Karşılaştırma ve yazma aynı IndexedDB işlemindedir. Tarihi olmayan eski notlar da karşılaştırılır.
  if ((edit.type === 'save-note' || edit.type === 'delete-note') && edit.original) {
    const original = edit.original
    const current = workspace.notes.find((note) => note.id === original.id)
    if (!current) return undefined
    if (
      current.updatedAt !== original.updatedAt ||
      current.title !== original.title ||
      current.text !== original.text ||
      current.columnIndex !== original.columnIndex ||
      current.check !== original.check
    )
      return { current }
  }
  switch (edit.type) {
    case 'set-kind': {
      const overrides = { ...workspace.overrides }
      if (edit.kind === 'auto') delete overrides[edit.index]
      else overrides[edit.index] = edit.kind
      return { ...workspace, overrides }
    }
    case 'mark-finding': {
      const marks = { ...workspace.marks }
      if (edit.mark) marks[edit.key] = edit.mark
      else delete marks[edit.key]
      return { ...workspace, marks }
    }
    case 'set-report':
      return { ...workspace, report: edit.report }
    case 'save-note': {
      const { note } = edit
      const exists = workspace.notes.some(({ id }) => id === note.id)
      if (!edit.original)
        return exists ? workspace : { ...workspace, notes: [...workspace.notes, note] }
      if (!exists) return undefined
      return {
        ...workspace,
        notes: workspace.notes.map((current) => (current.id === note.id ? note : current)),
      }
    }
    case 'delete-note':
      return { ...workspace, notes: workspace.notes.filter(({ id }) => id !== edit.original.id) }
  }
}
