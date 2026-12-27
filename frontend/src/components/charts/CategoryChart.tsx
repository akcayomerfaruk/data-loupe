import { useMemo, useState } from 'react'
import { foldSearch } from '../../engine/text'
import type { ChartBar } from '../../engine/types'
import { useI18n } from '../../i18n'
import { SearchField } from '../SearchField'
import { ShortList } from '../ShortList'
import { BarRows } from './BarRows'
import { ChartFrame, type ChartHeading } from './ChartFrame'

const shortList = 8

/** Kategoriler en sık olandan başlayarak. Önce sekizi görünür, kalanı istenince açılır. */
export function CategoryChart({
  title,
  action,
  bars,
  total,
}: ChartHeading & { bars: ChartBar[]; total: number }) {
  const { t } = useI18n()
  const [query, setQuery] = useState('')
  const filtered = useMemo(() => {
    const needle = foldSearch(query)
    return needle ? bars.filter((bar) => foldSearch(bar.label).includes(needle)) : bars
  }, [bars, query])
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
      <ShortList
        className="category-list"
        count={filtered.length}
        short={shortList}
        label={t('charts.frequencies')}
        rest={(count) => t('charts.restSearch', { count })}
      >
        {(limit) => (
          <>
            <BarRows
              bars={filtered.slice(0, limit)}
              total={total}
              longest={bars[0].count}
              label={t('charts.frequencies')}
              translate="no"
            />
            {filtered.length ? null : <p role="status">{t('charts.noResults')}</p>}
          </>
        )}
      </ShortList>
    </ChartFrame>
  )
}
