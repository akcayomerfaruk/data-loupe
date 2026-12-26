import { useId, useMemo, useState } from 'react'
import { foldSearch } from '../../engine/text'
import type { ChartBar } from '../../engine/types'
import { useI18n } from '../../i18n'
import { SearchField } from '../SearchField'
import { useSmoothHeight } from '../useSmoothHeight'
import { BarRows } from './BarRows'
import { ChartFrame, type ChartHeading } from './ChartFrame'

const shortList = 8
const step = 80

/** Kategoriler en sık olandan başlayarak. Önce sekizi görünür, kalanı istenince açılır. */
export function CategoryChart({
  title,
  action,
  bars,
  total,
}: ChartHeading & { bars: ChartBar[]; total: number }) {
  const { t } = useI18n()
  const listId = useId()
  const [query, setQuery] = useState('')
  const [limit, setLimit] = useState(shortList)
  const filtered = useMemo(() => {
    const needle = foldSearch(query)
    return needle ? bars.filter((bar) => foldSearch(bar.label).includes(needle)) : bars
  }, [bars, query])
  const shown = filtered.slice(0, limit)
  const open = limit > shortList
  const list = useSmoothHeight<HTMLDivElement>(open)
  return (
    <ChartFrame
      title={title}
      summary={t('charts.distinctValues', { count: bars.length })}
      action={
        action ??
        (bars.length > shortList ? (
          <SearchField
            type="search"
            aria-label={t('charts.searchValues')}
            placeholder={t('charts.searchValuesPlaceholder')}
            value={query}
            onValueChange={setQuery}
          />
        ) : undefined)
      }
    >
      <div
        ref={list}
        id={listId}
        className="category-list"
        data-open={open}
        tabIndex={open ? 0 : undefined}
        role={open ? 'region' : undefined}
        aria-label={open ? t('charts.frequencies') : undefined}
      >
        <BarRows
          bars={shown}
          total={total}
          longest={bars[0].count}
          label={t('charts.frequencies')}
          translate="no"
        />
        {filtered.length ? null : <p role="status">{t('charts.noResults')}</p>}
        {open && filtered.length > limit ? (
          <button type="button" className="text-button" onClick={() => setLimit(limit + step)}>
            {t('charts.more')}
          </button>
        ) : null}
      </div>
      {filtered.length > shortList ? (
        <button
          type="button"
          className="text-button"
          aria-expanded={open}
          aria-controls={listId}
          onClick={() => setLimit(open ? shortList : step)}
        >
          {open
            ? t('charts.showLess')
            : t('charts.showRest', { count: filtered.length - shortList })}
        </button>
      ) : null}
    </ChartFrame>
  )
}
