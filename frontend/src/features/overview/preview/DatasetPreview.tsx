import { usePreviewMotion } from './usePreviewMotion'
import { useDeferredValue, useMemo, useState } from 'react'
import { Columns3, RotateCcw, Funnel, X } from 'lucide-react'
import { SearchField } from '../../../components/SearchField'
import { searchRows } from '../../../engine/search'
import type { Dataset } from '../../../engine/types'
import { sortPreview, type PreviewSort } from '../../../engine/sorting'
import { PreviewPagination } from '../../../components/table/PreviewPagination'
import { PreviewTable } from '../../../components/table/PreviewTable'
import { useI18n } from '../../../i18n'
import { getMatches, type Filters } from '../../../engine/filters'
import { describeRule } from './filterText'
import { FilterDialog } from './FilterDialog'
import { ColumnVisibilityDialog } from './ColumnVisibilityDialog'
import './preview.css'

export function DatasetPreview({ dataset }: { dataset: Dataset }) {
  const i18n = useI18n()
  const { t, decimalComma, locale } = i18n
  const { ref: motionRef, capture } = usePreviewMotion()
  const [resetKey, setResetKey] = useState(0)
  const [pageSize, setPageSize] = useState(10)
  const [sort, setSort] = useState<PreviewSort | null>(null)
  const [page, setPage] = useState(0)
  const [selected, setSelected] = useState<Set<number> | null>(null)
  const [filter, setFilter] = useState<Filters | null>(null)
  const [panel, setPanel] = useState<'columns' | 'filter' | null>(null)
  const [search, setSearch] = useState('')
  // Büyük dosyada arama sürerken yazı yazmak takılmasın.
  const query = useDeferredValue(search)
  const filtered = useMemo(
    () => getMatches(dataset, filter, decimalComma),
    [dataset, filter, decimalComma],
  )
  const allColumns = useMemo(() => dataset.columns.map((_, index) => index), [dataset])
  const visible = useMemo(
    () => (selected ? allColumns.filter((index) => selected.has(index)) : allColumns),
    [selected, allColumns],
  )
  const matches = useMemo(
    () => searchRows(dataset, filtered, query, visible),
    [dataset, filtered, query, visible],
  )
  const total = matches?.length ?? dataset.rows.length
  const ordered = useMemo(
    () => sortPreview(dataset, matches, sort, locale),
    [dataset, matches, sort, locale],
  )
  const first = page * pageSize
  const end = Math.min(first + pageSize, total)
  const rowIndexes =
    ordered?.slice(first, end) ?? Array.from({ length: end - first }, (_, index) => first + index)

  function resetPreview() {
    capture(0)
    setPage(0)
    setPageSize(10)
    setSort(null)
    setFilter(null)
    setSearch('')
    setSelected(null)
    setResetKey((key) => key + 1)
  }

  function changeSort(column: number) {
    capture(0)
    setSort(
      sort?.column !== column
        ? { column, direction: 'ascending' }
        : sort.direction === 'ascending'
          ? { column, direction: 'descending' }
          : null,
    )
    setPage(0)
  }

  function changeSelection(next: Set<number>) {
    capture(0)
    if (sort && !next.has(sort.column)) {
      setSort(null)
      setPage(0)
    }
    setSelected(next.size === allColumns.length ? null : next)
    setPanel(null)
  }

  function changeFilter(next: Filters | null) {
    capture(0)
    setFilter(next)
    setPage(0)
    setPanel(null)
  }

  return (
    <section className="panel preview-panel" aria-labelledby="preview-title">
      <header className="panel-header preview-heading">
        <div>
          <h2 id="preview-title">{t('preview.title')}</h2>
          <p role="status">
            {matches
              ? t('preview.matched', { total: dataset.rows.length, count: total })
              : t('preview.summary', {
                  records: t('common.records', { count: dataset.rows.length }),
                  columns: t('common.columns', { count: visible.length }),
                })}
          </p>
        </div>
        <div className="preview-controls">
          {sort || filter || selected || search || page || pageSize !== 10 ? (
            <button
              type="button"
              className="text-button"
              aria-label={t('preview.resetLabel')}
              onClick={resetPreview}
            >
              <RotateCcw size={16} aria-hidden="true" /> {t('preview.reset')}
            </button>
          ) : null}
          <SearchField
            type="search"
            aria-label={t('preview.search')}
            placeholder={t('preview.searchPlaceholder')}
            value={search}
            onValueChange={(value) => {
              setSearch(value)
              setPage(0)
            }}
          />
          <button type="button" className="secondary-button" onClick={() => setPanel('columns')}>
            <Columns3 size={16} aria-hidden="true" />
            {selected
              ? t('preview.columnsSelected', { visible: visible.length, total: allColumns.length })
              : t('preview.columns')}
          </button>
          <button type="button" className="secondary-button" onClick={() => setPanel('filter')}>
            <Funnel size={16} aria-hidden="true" />
            {t(filter ? 'preview.editFilter' : 'preview.addFilter')}
          </button>
        </div>
      </header>
      <div ref={motionRef}>
        {filter ? (
          <div className="preview-filter-summary">
            {filter.rules.length > 1 && <strong>{t(`preview.${filter.mode}`)}</strong>}
            {filter.rules.map((rule, i) => {
              const caption = describeRule(i18n, dataset, rule)
              return (
                <button
                  key={i}
                  type="button"
                  className="filter-pill"
                  aria-label={
                    filter.rules.length === 1
                      ? t('preview.removeFilter')
                      : t('preview.removeCondition', { condition: caption })
                  }
                  onClick={() =>
                    changeFilter(
                      filter.rules.length === 1
                        ? null
                        : { ...filter, rules: filter.rules.filter((_, j) => j !== i) },
                    )
                  }
                >
                  <span>{caption}</span>
                  <X size={15} aria-hidden="true" />
                </button>
              )
            })}
            {filter.rules.length > 1 && (
              <button className="plain-button" onClick={() => changeFilter(null)}>
                {t('common.clearFilters')}
              </button>
            )}
          </div>
        ) : null}
        <PreviewTable
          key={resetKey}
          dataset={dataset}
          visible={visible}
          rows={rowIndexes}
          sort={sort}
          onSort={changeSort}
          empty={
            search
              ? {
                  title: t('preview.nothingFound'),
                  text: t('preview.nothingFoundText'),
                  action: t('common.clearSearch'),
                  onClear: () => setSearch(''),
                }
              : {
                  title: t('preview.noRows'),
                  text: t('preview.noRowsText'),
                  action: t('preview.clearFilter'),
                  onClear: () => changeFilter(null),
                }
          }
        />
      </div>
      <PreviewPagination
        total={total}
        page={page}
        size={pageSize}
        onPage={(next) => {
          capture(next - page)
          setPage(next)
        }}
        onSize={(size) => {
          capture(0)
          setPageSize(size)
          setPage(0)
        }}
      />
      {panel === 'columns' ? (
        <ColumnVisibilityDialog
          dataset={dataset}
          visible={visible}
          onApply={changeSelection}
          onDismiss={() => setPanel(null)}
        />
      ) : null}
      {panel === 'filter' ? (
        <FilterDialog
          dataset={dataset}
          initial={filter}
          onApply={changeFilter}
          onDismiss={() => setPanel(null)}
        />
      ) : null}
    </section>
  )
}
