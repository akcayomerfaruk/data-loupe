import { useLayoutEffect, useMemo, useRef, useState } from 'react'
import { useSlidingIndicator } from '../../components/useSlidingIndicator'
import { CountBadge } from '../../components/CountBadge'
import { SearchField } from '../../components/SearchField'
import { SelectBox } from '../../components/SelectBox'
import type { Check } from '../../engine/checks'
import { easeOut, reducesMotion } from '../../components/motion'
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
  const [rows, indicator] = useSlidingIndicator<HTMLDivElement>(
    '[data-active="true"]',
    [activeId, ...entries.map(({ note }) => note.id)].join(),
  )
  const list = useRef<HTMLUListElement>(null)
  const previous = useRef(new Map<string, number>())
  const lastEntries = useRef(entries)
  const opened = useRef(false)
  const [exit, setExit] = useState<{ entry: Entry; top: number } | null>(null)
  useLayoutEffect(() => {
    const rows = Array.from(list.current!.querySelectorAll<HTMLElement>('li[data-id]'))
    const positions = new Map(rows.map((row) => [row.dataset.id!, row.offsetTop]))
    // Telefonda not okunurken liste gizlidir, konumlar o sırada ölçülemez.
    const visible = list.current!.offsetParent !== null
    // Ekran açılırken bütün sayfa birlikte gelir, satırlar ayrıca kaymaz.
    if (opened.current && visible && !reducesMotion()) {
      if (entries.length < lastEntries.current.length) {
        const saved = new Set(notes.map((note) => note.id))
        const removed = lastEntries.current.find((item) => !saved.has(item.note.id))
        if (removed) setExit({ entry: removed, top: previous.current.get(removed.note.id) ?? 0 })
      }
      const easing = easeOut()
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
          easing,
        })
      }
    }
    opened.current = true
    previous.current = positions
    lastEntries.current = entries
  }, [entries, notes])
  useLayoutEffect(() => {
    if (!exit) return
    const timer = window.setTimeout(() => setExit(null), 180)
    return () => window.clearTimeout(timer)
  }, [exit])
  return (
    <div className="sliding-list" ref={rows}>
      <span className="list-indicator" ref={indicator} aria-hidden="true" />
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
    </div>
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
  /** Bir sütunun notlarından gelindiyse arama kutusunda o sütunun adı yazar. */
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
  const [startColumn] = useState(initialColumn)
  const startName =
    startColumn === null ? '' : scopeName(i18n, dataset, { columnIndex: startColumn })
  const [query, setQuery] = useState(startName)
  const [type, setType] = useState<(typeof noteTypes)[number]>('all')
  const entries = useMemo(() => describeNotes(i18n, dataset, notes), [i18n, dataset, notes])
  const needle = foldSearch(query)
  const results = useMemo(() => {
    const found = entries.filter(
      ({ note, search }) => (type === 'all' || scopeType(note) === type) && search.includes(needle),
    )
    if (startColumn === null || query !== startName) return found
    // Adı metninde geçen notlar da bulunur, sütunun kendi notları onlardan önce gelir.
    const own = ({ note }: Entry) => note.columnIndex === startColumn
    return [...found.filter(own), ...found.filter((entry) => !own(entry))]
  }, [entries, type, needle, query, startColumn, startName])
  const types = noteTypes.map((value) => ({ value, label: t(`notes.types.${value}`) }))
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
          <div className="list-heading">
            <h2 id="note-list-title">{t('notes.list')}</h2>
            {notes.length ? (
              <CountBadge
                shown={results.length}
                total={notes.length}
                label={t('notes.total', { count: results.length })}
              />
            ) : null}
          </div>
          {results.length ? null : <p>{t(notes.length ? 'notes.noMatch' : 'notes.none')}</p>}
        </header>
        {notes.length > 0 ? (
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
            {t('common.clearFilters')}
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
