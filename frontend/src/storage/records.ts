import { checks } from '../engine/checks'
import type {
  ColumnKind,
  Dataset,
  DatasetNote,
  FindingMark,
  ReportSettings,
  Workspace,
} from '../engine/types'

const validKinds = new Set<ColumnKind>(['number', 'category', 'date', 'id', 'text', 'empty'])

/** İlk sürümdeki tek genel not. Başlığı yoktu, adını arayüz verir. */
export const legacyGeneralNoteId = 'legacy-general'

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value)
}

function validTimestamp(value: unknown): number | null {
  return typeof value === 'number' &&
    Number.isFinite(value) &&
    Number.isFinite(new Date(value).getTime())
    ? value
    : null
}

/** Eski sürümlerin kayıtlarını bugünkü biçime çevirir. Tanınmayan kayıt atlanır. */
export function parseWorkspace(raw: unknown): Workspace | undefined {
  if (
    !isRecord(raw) ||
    typeof raw.id !== 'string' ||
    !raw.id ||
    typeof raw.name !== 'string' ||
    !raw.name
  ) {
    return undefined
  }
  const legacyRoles = Array.isArray(raw.roles) ? raw.roles.length : 0
  const rowCount =
    typeof raw.rowCount === 'number' && Number.isFinite(raw.rowCount) && raw.rowCount >= 0
      ? Math.trunc(raw.rowCount)
      : 0
  const columnCount =
    typeof raw.columnCount === 'number' && Number.isFinite(raw.columnCount) && raw.columnCount >= 0
      ? Math.trunc(raw.columnCount)
      : legacyRoles
  const uploadedAt =
    typeof raw.uploadedAt === 'number' && Number.isFinite(raw.uploadedAt)
      ? raw.uploadedAt
      : undefined
  const lastOpenedAt =
    typeof raw.lastOpenedAt === 'number' && Number.isFinite(raw.lastOpenedAt)
      ? raw.lastOpenedAt
      : undefined

  let overrides: Record<number, ColumnKind> | undefined
  if (isRecord(raw.overrides)) {
    const cleanOverrides: Record<number, ColumnKind> = {}
    for (const [key, kind] of Object.entries(raw.overrides)) {
      if (/^\d+$/.test(key) && typeof kind === 'string' && validKinds.has(kind as ColumnKind)) {
        cleanOverrides[Number(key)] = kind as ColumnKind
      }
    }
    overrides = cleanOverrides
  }

  let marks: Record<string, FindingMark> | undefined
  if (isRecord(raw.marks)) {
    marks = {}
    for (const [key, mark] of Object.entries(raw.marks))
      if (mark === 'reviewed' || mark === 'fine') marks[key] = mark
  }

  const isColumn = (value: unknown): value is number =>
    typeof value === 'number' && Number.isInteger(value) && value >= 0
  let report: ReportSettings | undefined
  if (isRecord(raw.report)) {
    const { added, choices } = raw.report
    report = {
      added: (Array.isArray(added) ? added : []).flatMap((item: unknown) =>
        isRecord(item) && isColumn(item.column) && typeof item.id === 'string'
          ? [
              {
                column: item.column,
                id: item.id,
                ...(isColumn(item.group) && { group: item.group }),
              },
            ]
          : [],
      ),
      choices: Object.fromEntries(
        Object.entries(isRecord(choices) ? choices : {}).filter(
          (entry): entry is [string, boolean] => typeof entry[1] === 'boolean',
        ),
      ),
    }
  }

  const notes: DatasetNote[] = []
  if (Array.isArray(raw.notes)) {
    raw.notes.forEach((item, index) => {
      if (!isRecord(item) || typeof item.text !== 'string') return
      const check = checks.find((key) => key === item.check)
      notes.push({
        id: typeof item.id === 'string' && item.id ? item.id : `restored-${index}`,
        title: typeof item.title === 'string' ? item.title : '',
        text: item.text,
        columnIndex:
          typeof item.columnIndex === 'number' &&
          Number.isInteger(item.columnIndex) &&
          item.columnIndex >= 0
            ? item.columnIndex
            : null,
        ...(check && { check }),
        updatedAt: validTimestamp(item.updatedAt),
      })
    })
  } else if (isRecord(raw.notes)) {
    if (typeof raw.notes.general === 'string' && raw.notes.general.trim()) {
      notes.push({
        id: legacyGeneralNoteId,
        title: '',
        text: raw.notes.general,
        columnIndex: null,
        updatedAt: null,
      })
    }
    if (isRecord(raw.notes.columns)) {
      for (const [column, text] of Object.entries(raw.notes.columns)) {
        if (/^\d+$/.test(column) && typeof text === 'string' && text.trim()) {
          notes.push({
            id: `legacy-column-${column}`,
            title: '',
            text,
            columnIndex: Number(column),
            updatedAt: null,
          })
        }
      }
    }
  }

  return {
    ...(raw as unknown as Workspace),
    id: raw.id,
    name: raw.name,
    rowCount,
    columnCount,
    isDemo: Boolean(raw.isDemo),
    uploadedAt,
    lastOpenedAt,
    overrides,
    notes,
    marks,
    report,
  }
}

export function isValidDatasetSource(raw: unknown): raw is Dataset {
  if (
    !isRecord(raw) ||
    typeof raw.id !== 'string' ||
    !raw.id ||
    typeof raw.name !== 'string' ||
    !raw.name
  ) {
    return false
  }
  if (typeof raw.delimiter !== 'string' || !Array.isArray(raw.columns) || !raw.columns.length)
    return false
  if (!raw.columns.every((col) => isRecord(col) && typeof col.name === 'string')) return false
  const width = raw.columns.length
  return (
    Array.isArray(raw.rows) &&
    raw.rows.length > 0 &&
    raw.rows.every(
      (row) =>
        Array.isArray(row) && row.length >= width && row.every((cell) => typeof cell === 'string'),
    )
  )
}

export function hasValidDatasetProfile(dataset: Dataset): boolean {
  if (typeof dataset.missingCells !== 'number' || !Number.isFinite(dataset.missingCells))
    return false
  if (typeof dataset.duplicateRows !== 'number' || !Number.isFinite(dataset.duplicateRows))
    return false
  return dataset.columns.every((col) => {
    if (!validKinds.has(col.kind) || !validKinds.has(col.inferred)) return false
    if (
      typeof col.present !== 'number' ||
      typeof col.missing !== 'number' ||
      typeof col.unique !== 'number'
    )
      return false
    if (!Array.isArray(col.bars) || !Array.isArray(col.topCounts)) return false
    if (
      !isRecord(col.rare) ||
      typeof col.rare.categories !== 'number' ||
      typeof col.rare.rows !== 'number'
    )
      return false
    if (
      col.kind === 'number' &&
      (!isRecord(col.numeric) ||
        typeof col.numeric.mean !== 'number' ||
        typeof col.numeric.median !== 'number')
    ) {
      return false
    }
    if (
      col.kind === 'date' &&
      (!isRecord(col.calendar) ||
        typeof col.calendar.first !== 'string' ||
        typeof col.calendar.last !== 'string')
    ) {
      return false
    }
    return true
  })
}

export function createWorkspace(dataset: Dataset): Workspace {
  return {
    id: dataset.id,
    name: dataset.name,
    rowCount: dataset.rows.length,
    isDemo: dataset.isDemo,
    columnCount: dataset.columns.length,
    notes: [],
  }
}
