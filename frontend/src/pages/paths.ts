import { demoInfo } from '../engine/demo'
import { legacyDemoId } from '../engine/legacyDemo'

// Adreslerde dosya adı, sütun adı, hücre değeri veya not metni bulunmaz.
// Bunlar tarayıcı geçmişinde kalırdı.

export function datasetSlug(id: string) {
  if (id === demoInfo.id) return 'demo'
  if (id === legacyDemoId) return 'demo-v1'
  return id.slice(0, 12)
}

const base = (datasetId: string) => `/datasets/${encodeURIComponent(datasetSlug(datasetId))}`

export const paths = {
  welcome: '/welcome',
  datasets: '/datasets',
  privacy: '/privacy',
  overview: (datasetId: string) => `${base(datasetId)}/overview`,
  columns: (datasetId: string) => `${base(datasetId)}/columns`,
  column: (datasetId: string, index: number) => `${base(datasetId)}/columns/${index + 1}`,
  findings: (datasetId: string) => `${base(datasetId)}/findings`,
  finding: (datasetId: string, check: string) => `${base(datasetId)}/findings/${check}`,
  notes: (datasetId: string) => `${base(datasetId)}/notes`,
  newNote: (datasetId: string) => `${base(datasetId)}/notes/new`,
  note: (datasetId: string, noteId: string) =>
    `${base(datasetId)}/notes/${encodeURIComponent(noteId)}`,
  editNote: (datasetId: string, noteId: string) =>
    `${base(datasetId)}/notes/${encodeURIComponent(noteId)}/edit`,
  report: (datasetId: string) => `${base(datasetId)}/report`,
}

export type Section = 'overview' | 'columns' | 'findings' | 'notes'

type DatasetPath =
  | { section: 'index' | 'overview' | 'notes' | 'new-note' | 'report' | 'unknown' }
  | { section: 'columns'; column?: string }
  | { section: 'findings'; check?: string }
  | { section: 'note' | 'edit-note'; noteId: string }

/** `/datasets/:datasetId/` sonrasındaki bölümü ekrana çevirir. */
export function parseDatasetPath(pathname: string): DatasetPath {
  let parts: string[]
  try {
    parts = pathname.split('/').filter(Boolean).slice(2).map(decodeURIComponent)
  } catch {
    return { section: 'unknown' }
  }
  const [section, item, action, ...extra] = parts
  if (section === 'notes' && item && action === 'edit' && !extra.length)
    return { section: 'edit-note', noteId: item }
  if (action !== undefined) return { section: 'unknown' }
  if (!section) return { section: 'index' }
  if (section === 'columns') return { section, column: item }
  if (section === 'findings') return { section, check: item }
  if (section === 'notes') {
    if (item === undefined) return { section }
    return item === 'new' ? { section: 'new-note' } : { section: 'note', noteId: item }
  }
  if ((section === 'overview' || section === 'report') && item === undefined) return { section }
  return { section: 'unknown' }
}

/** Adresteki 1'den başlayan sütun numarasını dizideki yerine çevirir. */
export function columnIndexOf(value: string, columnCount: number) {
  if (!/^[1-9]\d{0,8}$/.test(value)) return null
  const index = Number(value) - 1
  return index < columnCount ? index : null
}
