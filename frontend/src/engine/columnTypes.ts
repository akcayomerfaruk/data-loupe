import type { ColumnKind, ColumnProfile, Dataset, Workspace } from './types'

function hasIdentityName(name: string) {
  const normalized = name.replaceAll('İ', 'I').trim()
  const token = /^(id|no|numara(sı)?|kod(u)?|code|identifier)$/i
  if (normalized.split(/[\s_-]+/).some((part) => token.test(part))) return true

  // Only match a final compound token so Paid, NumberOfItems and OrderIdCount stay measurements.
  const parts = normalized.split(/[\s_-]+|(?<=[\p{Ll}\d])(?=\p{Lu})|(?<=\p{Lu})(?=\p{Lu}\p{Ll})/u)
  const last = parts[parts.length - 1]
  return parts.length > 1 && (token.test(last) || /^number$/i.test(last))
}

interface ColumnValues {
  /** Kırpılmış dolu değerlerin kayıt sayıları. */
  values: ReadonlyMap<string, number>
  present: number
  numeric: boolean
  dates: boolean
  short: boolean
}

export function inferKind(
  name: string,
  { values, present, numeric, dates, short }: ColumnValues,
): ColumnKind {
  if (!present) return 'empty'
  if (dates) return 'date'
  const all = (pattern: RegExp) => {
    for (const value of values.keys()) if (!pattern.test(value)) return false
    return true
  }
  const ratio = values.size / present
  if (
    ratio >= 0.9 &&
    short &&
    (hasIdentityName(name) || (present >= 5 && all(/^(?:[a-z]+[-_]?\d+|0\d+)$/i)))
  )
    return 'id'
  if (numeric) return 'number'
  if (short && (ratio <= 0.5 || all(/^(true|false|yes|no|evet|hayır)$/i))) return 'category'
  return 'text'
}

export function availableKinds(column: ColumnProfile): ColumnKind[] {
  if (!column.present) return []
  const kinds: ColumnKind[] = ['category', 'text', 'id']
  if (column.numericCandidate) kinds.unshift('number')
  if (column.inferred === 'date') kinds.unshift('date')
  return kinds
}

export function applyKinds(source: Dataset, overrides: Workspace['overrides']): Dataset {
  if (!overrides || !Object.keys(overrides).length) return source
  const columns = source.columns.map((column, index) => {
    const kind = overrides[index]
    if (!kind || !availableKinds(column).includes(kind)) return column
    return { ...column, kind, numeric: kind === 'number' ? column.numericCandidate : null }
  })
  return { ...source, columns }
}
