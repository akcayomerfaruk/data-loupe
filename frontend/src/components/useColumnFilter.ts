import { useState } from 'react'
import { foldSearch } from '../engine/text'
import type { Dataset } from '../engine/types'
import { useI18n } from '../i18n'

export function useColumnFilter(dataset: Dataset, initial?: { query: string; kind: string }) {
  const { t } = useI18n()
  const [query, setQuery] = useState(initial?.query ?? '')
  const [requested, setKind] = useState(initial?.kind ?? 'all')
  const kinds = new Map(dataset.columns.map((item) => [item.kind, t(`kinds.${item.kind}`)]))
  const options = [
    { value: 'all', label: t('kinds.all') },
    ...Array.from(kinds, ([value, label]) => ({ value, label })),
  ]
  const kind = options.some((option) => option.value === requested) ? requested : 'all'
  const needle = foldSearch(query)
  const matches = dataset.columns
    .map((item, index) => ({ item, index }))
    .filter(
      ({ item }) =>
        (kind === 'all' || item.kind === kind) && foldSearch(item.name).includes(needle),
    )
  return { query, setQuery, kind, setKind, options, matches }
}
