import type { Check } from './checks'

export type ColumnKind = 'number' | 'category' | 'date' | 'id' | 'text' | 'empty'

export interface ChartBar {
  label: string
  count: number
}

/** Sayısal aralık. Tek değerde `from` ve `to` aynıdır. Yazıya arayüz çevirir. */
export interface RangeBar {
  from: number
  to: number
  count: number
}

export interface NumericSummary {
  min: number
  max: number
  mean: number
  skewness: number | null
  standardDeviation: number | null
  q1: number
  median: number
  q3: number
}

export interface ColumnProfile {
  /** Dosyadaki başlık. Başlık boşsa boş kalır, adı arayüz verir. */
  name: string
  kind: ColumnKind
  inferred: ColumnKind
  numericCandidate: NumericSummary | null
  topCounts: number[]
  rare: { categories: number; rows: number }
  calendar: { first: string; last: string; years: number } | null
  singletonCount: number
  outlierCount: number | null
  present: number
  missing: number
  unique: number
  /** Bütün dolu değerler etiket gibi kısa mı? Serbest metni ayırır. */
  shortValues: boolean
  numeric: NumericSummary | null
  bars: RangeBar[]
}

export interface Dataset {
  profileVersion?: number
  id: string
  name: string
  isDemo: boolean
  delimiter: string
  columns: ColumnProfile[]
  rows: string[][]
  missingCells: number
  duplicateRows: number
}

export interface DatasetNote {
  id: string
  title: string
  text: string
  columnIndex: number | null
  /** Notun bağlı olduğu kontrol. Eski kayıtlarda yoktur. */
  check?: Check
  updatedAt: number | null
}

/** Kullanıcının bir bulgu için verdiği karar: incelendi veya sorun değil. */
export type FindingMark = 'reviewed' | 'fine'

/** Rapora eklenen grafik: sütunun yeri, grafiğin kimliği ve gruplu kutularda grup sütunu. */
export interface ReportChartReference {
  column: number
  id: string
  group?: number
}

/** Raporun hatırlanan grafik seçimleri. */
export interface ReportSettings {
  added: ReportChartReference[]
  /** Kullanıcının değiştirdiği kutular, grafiğin anahtarına göre. */
  choices: Record<string, boolean>
}

export interface Workspace {
  id: string
  name: string
  rowCount: number
  isDemo: boolean
  uploadedAt?: number
  lastOpenedAt?: number
  overrides?: Record<number, ColumnKind>
  columnCount: number
  notes: DatasetNote[]
  /** Bulgu anahtarına göre kararlar. Eski kayıtlarda yoktur. */
  marks?: Record<string, FindingMark>
  /** Eski kayıtlarda yoktur. */
  report?: ReportSettings
}
