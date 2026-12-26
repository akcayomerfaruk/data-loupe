import { useLayoutEffect, useMemo, useRef, useState } from 'react'
import { SearchField } from '../../components/SearchField'
import { SelectBox } from '../../components/SelectBox'
import type { Check } from '../../engine/checks'
import { foldSearch } from '../../engine/text'
import type { Dataset, DatasetNote } from '../../engine/types'
import { useI18n } from '../../i18n'
import type { NoteResult } from '../../storage'
import { describeNotes } from './describeNotes'
import { useNarrowScreen } from '../../components/useNarrowScreen'
import { NoteReader } from './NoteReader'
import { scopeName, scopeType } from './noteScope'
import './notes.css'

type Entry = ReturnType<typeof describeNotes>[number]

function NoteCard({
  entry,
  active,
  onOpen,
}: {
  entry: Entry
  active: boolean
  onOpen: (note: DatasetNote) => void
}) {
  const { formatTimestamp } = useI18n()
  const { note, title, excerpt, scope } = entry
  return (
    <div className="note-card" data-active={active}>
      <div className="note-meta">
        <span className="note-tag">{scope}</span>
        {note.updatedAt != null && (
          <time dateTime={new Date(note.updatedAt).toISOString()}>
            {formatTimestamp(note.updatedAt)}
          </time>
        )}
      </div>
      <button
        type="button"
        className="note-open"
        aria-label={[title, excerpt, scope].filter(Boolean).join(' ')}
        aria-current={active || undefined}
        onClick={() => onOpen(note)}
      >
        <strong translate="no">{title}</strong>
      </button>
      {excerpt && (
        <p className="note-excerpt" translate="no">
          {excerpt}
        </p>
      )}
    </div>
  )
}

function NoteRows({
  entries,
  notes,
  activeId,
  onOpen,
}: {
  entries: Entry[]
  notes: DatasetNote[]
  activeId: string | null
  onOpen: (note: DatasetNote) => void
}) {
  const list = useRef<HTMLUListElement>(null)
  const previous = useRef(new Map<string, number>())
  const lastEntries = useRef(entries)
  const [exit, setExit] = useState<{ entry: Entry; top: number } | null>(null)
  useLayoutEffect(() => {
    const rows = Array.from(list.current!.querySelectorAll<HTMLElement>('li[data-id]'))
    const positions = new Map(rows.map((row) => [row.dataset.id!, row.offsetTop]))
    // Telefonda not okunurken liste gizlidir, konumlar o sırada ölçülemez.
    const visible = list.current!.offsetParent !== null
    if (visible && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
      if (entries.length < lastEntries.current.length) {
        const saved = new Set(notes.map((note) => note.id))
        const removed = lastEntries.current.find((item) => !saved.has(item.note.id))
        if (removed) setExit({ entry: removed, top: previous.current.get(removed.note.id) ?? 0 })
      }
      for (const row of rows) {
        const id = row.dataset.id!
        const before = previous.current.get(id)
        const delta = (before ?? positions.get(id)!) - positions.get(id)!
        if (before !== undefined && !delta) continue
        row.getAnimations().forEach((animation) => animation.cancel())
        const from =
          before === undefined || Math.abs(delta) > window.innerHeight
            ? { opacity: 0, translate: '0 6px' }
            : { translate: '0 ' + delta + 'px' }
        row.animate([from, { opacity: 1, translate: '0 0' }], {
          duration: 220,
          easing: 'cubic-bezier(.22,.8,.26,1)',
        })
      }
    }
    previous.current = positions
    lastEntries.current = entries
  }, [entries, notes])
  useLayoutEffect(() => {
    if (!exit) return
    const timer = window.setTimeout(() => setExit(null), 180)
    return () => window.clearTimeout(timer)
  }, [exit])
  return (
    <ul className="note-list" ref={list}>
      {exit && (
        <li
          inert
          aria-hidden="true"
          className="note-exit"
          key={'exit-' + exit.entry.note.id}
          style={{ top: exit.top }}
        >
          <NoteCard entry={exit.entry} active={false} onOpen={onOpen} />
        </li>
      )}
      {entries.map((entry) => (
        <li key={entry.note.id} data-id={entry.note.id}>
          <NoteCard entry={entry} active={entry.note.id === activeId} onOpen={onOpen} />
        </li>
      ))}
    </ul>
  )
}

const noteTypes = ['all', 'general', 'column', 'check'] as const

/** Solda not listesi, sağda okunan not. Telefonda ikisinden biri görünür. */
export function DatasetNotes({
  dataset,
  notes,
  initialColumn,
  openId,
  opened,
  listPath,
  columnPath,
  checkPath,
  onOpen,
  onEdit,
  onDelete,
}: {
  dataset: Dataset
  notes: DatasetNote[]
  /** Bir sütunun notlarından gelindiyse liste o sütunla başlar. */
  initialColumn: number | null
  /** Adresteki not. Yoksa geniş ekranda listedeki ilk not okunur. */
  openId: string | null
  /** Kullanıcı notu okumak için mi açtı? */
  opened: boolean
  listPath: string
  columnPath: (index: number) => string
  checkPath: (check: Check) => string
  onOpen: (note: DatasetNote) => void
  onEdit: (note: DatasetNote) => void
  /** `next`: silinenin yerine açılacak not. Dar ekranda ve liste boşalınca yoktur. */
  onDelete: (note: DatasetNote, next: string | null) => Promise<NoteResult>
}) {
  const i18n = useI18n()
  const { t } = i18n
  const [query, setQuery] = useState('')
  const [startColumn] = useState(initialColumn)
  const [type, setType] = useState<string>(startColumn === null ? 'all' : 'start')
  const entries = useMemo(() => describeNotes(i18n, dataset, notes), [i18n, dataset, notes])
  const needle = foldSearch(query)
  const results = useMemo(
    () =>
      entries.filter(
        ({ note, search }) =>
          (type === 'all' ||
            (type === 'start' ? note.columnIndex === startColumn : scopeType(note) === type)) &&
          search.includes(needle),
      ),
    [entries, type, startColumn, needle],
  )
  const types = noteTypes.map((value) => ({
    value: value as string,
    label: t(`notes.types.${value}`),
  }))
  if (startColumn !== null)
    types.push({
      value: 'start',
      label: scopeName(i18n, dataset, { columnIndex: startColumn }),
    })
  const columnEmpty =
    type === 'start' && !needle && !notes.some((note) => note.columnIndex === startColumn)
  // Dar ekranda liste ile not aynı yerde durur, seçilmeden not açılmaz.
  const narrow = useNarrowScreen()
  const reading =
    openId !== null
      ? entries.find(({ note }) => note.id === openId)
      : narrow
        ? undefined
        : results.at(0)

  function remove(note: DatasetNote) {
    const place = results.findIndex((entry) => entry.note.id === note.id)
    const next = narrow ? undefined : (results[place + 1] ?? results[place - 1])
    return onDelete(note, next?.note.id ?? null)
  }

  return (
    <div className="detail-layout notes" data-open={openId !== null}>
      <section className="panel notes-side" aria-labelledby="note-list-title">
        <header>
          <h2 id="note-list-title">{t('notes.list')}</h2>
          <p aria-live="polite">
            {results.length
              ? t('notes.total', { count: results.length })
              : columnEmpty
                ? `${t('notes.noneInColumn')}. ${t('notes.noneInColumnText')}`
                : t(notes.length ? 'notes.noMatch' : 'notes.none')}
          </p>
        </header>
        {notes.length > 0 || startColumn !== null ? (
          <div className="notes-tools">
            <SearchField
              aria-label={t('notes.search')}
              placeholder={t('notes.search')}
              value={query}
              onValueChange={setQuery}
            />
            <SelectBox
              label={t('notes.typeFilter')}
              options={types}
              value={type}
              onChange={setType}
              searchable={false}
            />
          </div>
        ) : null}
        <NoteRows
          entries={results}
          notes={notes}
          activeId={openId ?? reading?.note.id ?? null}
          onOpen={onOpen}
        />
        {!results.length && notes.length ? (
          <button
            type="button"
            className="secondary-button"
            onClick={() => {
              setQuery('')
              setType('all')
            }}
          >
            {t(columnEmpty ? 'notes.showAll' : 'common.clearFilters')}
          </button>
        ) : null}
      </section>
      <div className="notes-main">
        {reading ? (
          <NoteReader
            key={reading.note.id}
            entry={reading}
            opened={opened}
            listPath={listPath}
            columnPath={columnPath}
            checkPath={checkPath}
            onEdit={onEdit}
            onDelete={remove}
          />
        ) : null}
      </div>
    </div>
  )
}
