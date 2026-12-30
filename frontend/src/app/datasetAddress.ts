import type { Location } from 'react-router-dom'
import { checks } from '../engine/findings'
import type { NoteScope } from '../features/notes/noteScope'
import type { I18n } from '../i18n'
import { columnIndexOf, parseDatasetPath, paths, type Section } from '../pages/paths'

export interface ScreenState {
  /** Not penceresinin arkasındaki ekran. */
  background?: Location
  /** Not listesinin başlayacağı sütun. */
  column?: number | null
  /** İlk gösterilecek bulgunun anahtarı. */
  finding?: string
  /** Yeni notun ilgili olduğu yer. */
  scope?: NoteScope
}

/** Adresin gösterdiği ekran. Not penceresi açıkken arkasındaki ekranı anlatır. */
export function readAddress(location: Location, columnCount: number) {
  // Not penceresinin kendi adresi vardır. Geldiği ekran arkasında olduğu gibi durur.
  const path = parseDatasetPath(location.pathname)
  const state = location.state as ScreenState | null
  const editing = path.section === 'edit-note' || path.section === 'new-note' ? path : null
  const background = editing ? state?.background : undefined
  const screenState = (editing ? background?.state : state) as ScreenState | null | undefined
  const screenPath = background ? parseDatasetPath(background.pathname) : path

  const noteId = path.section === 'note' || path.section === 'edit-note' ? path.noteId : null
  /** Pencerenin arkasında da okunan not. */
  const shownNote = noteId ?? (screenPath.section === 'note' ? screenPath.noteId : null)

  const columnIndex =
    screenPath.section === 'columns' && screenPath.column !== undefined
      ? columnIndexOf(screenPath.column, columnCount)
      : null
  const check =
    screenPath.section === 'findings' ? checks.find((key) => key === screenPath.check) : undefined

  let section: Section | 'report' | null = null
  if (['note', 'edit-note', 'new-note'].includes(screenPath.section)) section = 'notes'
  else if (screenPath.section !== 'unknown' && screenPath.section !== 'index')
    section = screenPath.section as Section | 'report'

  let missing: 'column' | 'check' | 'page' | null = null
  if (screenPath.section === 'columns' && screenPath.column && columnIndex === null)
    missing = 'column'
  else if (screenPath.section === 'findings' && screenPath.check && !check) missing = 'check'
  else if (screenPath.section === 'unknown') missing = 'page'

  return {
    path,
    state,
    editing,
    background,
    screenState,
    noteId,
    shownNote,
    columnIndex,
    check,
    section,
    missing,
  }
}

export type Address = ReturnType<typeof readAddress>

/** Adresteki şey yoksa gösterilen açıklama ve gidilebilecek yer. */
export function describeMissing(
  { t }: I18n,
  what: 'note' | NonNullable<Address['missing']>,
  id: string,
  columnCount: number,
): { title: string; text?: string; to: string; label: string } {
  switch (what) {
    case 'note':
      return {
        title: t('notFound.note'),
        text: t('notFound.noteText'),
        to: paths.notes(id),
        label: t('notFound.noteLink'),
      }
    case 'column':
      return {
        title: t('notFound.column'),
        text: t('notFound.columnText', { count: columnCount }),
        to: paths.columns(id),
        label: t('notFound.columnLink'),
      }
    case 'check':
      return {
        title: t('notFound.check'),
        text: t('notFound.checkText'),
        to: paths.findings(id),
        label: t('notFound.checkLink'),
      }
    case 'page':
      return {
        title: t('notFound.page'),
        to: paths.overview(id),
        label: t('notFound.overviewLink'),
      }
  }
}

/** Sekmenin başlığı. Dosyadan gelen hiçbir ad içermez, çünkü tarayıcı geçmişinde kalır. */
export function screenTitles({ t }: I18n, { section, editing, columnIndex, check }: Address) {
  if (!section) return []
  const titles: string[] = []
  if (editing) titles.push(t(editing.section === 'edit-note' ? 'notes.edit' : 'notes.new'))
  else if (columnIndex !== null) titles.push(t('titles.column', { position: columnIndex + 1 }))
  else if (check) titles.push(t(`checks.${check}.title`))
  return [...titles, t(`sections.${editing ? 'notes' : section}`)]
}
