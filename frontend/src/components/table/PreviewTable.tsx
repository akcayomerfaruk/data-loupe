import { useHeadHeight } from '../useHeadHeight'
import { Tooltip } from '../Tooltip'
import { useCallback, useLayoutEffect, useRef, useState } from 'react'
import { ArrowDown, ArrowUp, ArrowUpDown, FunnelX } from 'lucide-react'
import { useI18n } from '../../i18n'
import type { Dataset } from '../../engine/types'
import type { PreviewSort } from '../../engine/sorting'
import { columnIcons } from '../columnIcons'

interface Props {
  dataset: Dataset
  visible: number[]
  rows: number[]
  sort: PreviewSort | null
  onSort: (column: number) => void
  /** Tablo boş kalınca yazılanlar ve çıkış yolu. */
  empty?: { title: string; text: string; action: string; onClear: () => void }
}

export function PreviewTable({ dataset, visible, rows, sort, onSort, empty }: Props) {
  const { t, formatNumber } = useI18n()
  const viewport = useRef<HTMLDivElement>(null)
  useHeadHeight(viewport)
  const [anchor, setAnchor] = useState<HTMLElement | null>(null)
  const timer = useRef<number | undefined>(undefined)
  const close = useCallback(() => {
    window.clearTimeout(timer.current)
    setAnchor(null)
  }, [])
  const firstRow = rows[0]
  useLayoutEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- Satırlar değişince ipucu çizimden önce kapanmalı.
    close()
    if (viewport.current) viewport.current.scrollTop = 0
    return () => window.clearTimeout(timer.current)
  }, [firstRow, sort, rows.length, close])

  return (
    <div className="preview-frame">
      <div
        ref={viewport}
        className="table-scroll"
        role="region"
        aria-label={t('preview.table')}
        tabIndex={0}
        onScroll={close}
      >
        {anchor && <Tooltip anchor={anchor} onClose={close} />}
        <table>
          <thead>
            <tr>
              <th scope="col">#</th>
              {visible.map((index) => {
                const item = dataset.columns[index]
                const Icon = columnIcons[item.kind]
                const direction = sort?.column === index ? sort.direction : undefined
                const Arrow =
                  direction === 'ascending' ? ArrowUp : direction ? ArrowDown : ArrowUpDown
                const action =
                  direction === 'descending'
                    ? t('preview.sortOriginal')
                    : direction
                      ? t('preview.sortDescending')
                      : t('preview.sortAscending')
                return (
                  <th
                    key={index}
                    scope="col"
                    aria-sort={direction}
                    className={item.kind === 'number' ? 'numeric' : undefined}
                  >
                    <button
                      type="button"
                      className="sort-column"
                      aria-label={
                        item.name +
                        ' ' +
                        t(`kinds.${item.kind}`) +
                        (item.kind === 'empty' ? '' : ', ' + action)
                      }
                      disabled={item.kind === 'empty'}
                      onClick={() => onSort(index)}
                    >
                      <span>
                        {item.name}
                        {item.kind !== 'empty' && <Arrow size={13} aria-hidden="true" />}
                      </span>{' '}
                      <small>
                        <Icon size={12} aria-hidden="true" />
                        {t(`kinds.${item.kind}`)}
                      </small>
                    </button>
                  </th>
                )
              })}
            </tr>
          </thead>
          <tbody key={firstRow}>
            {rows.map((index) => (
              <tr key={index}>
                <th scope="row">{formatNumber(index + 1)}</th>
                {visible.map((column) => {
                  const value = dataset.rows[index][column]
                  return (
                    <td
                      key={column}
                      onPointerEnter={(event) => {
                        const cell = event.currentTarget
                        if (event.pointerType === 'mouse' && cell.scrollWidth > cell.clientWidth) {
                          timer.current = window.setTimeout(() => setAnchor(cell), 200)
                        }
                      }}
                      onPointerLeave={(event) => {
                        if (event.pointerType === 'mouse') close()
                      }}
                      onClick={(event) => {
                        const cell = event.currentTarget
                        if (cell.scrollWidth > cell.clientWidth) setAnchor(cell)
                      }}
                      className={dataset.columns[column].kind === 'number' ? 'numeric' : undefined}
                    >
                      {value.trim() ? (
                        value
                      ) : (
                        <span className="missing-value">{t('common.blank')}</span>
                      )}
                    </td>
                  )
                })}
              </tr>
            ))}
          </tbody>
        </table>
        {!rows.length && empty && (
          <div className="preview-empty">
            <FunnelX size={22} aria-hidden="true" />
            <strong>{empty.title}</strong>
            <span>{empty.text}</span>
            <button type="button" className="secondary-button" onClick={empty.onClear}>
              {empty.action}
            </button>
          </div>
        )}
      </div>
    </div>
  )
}
