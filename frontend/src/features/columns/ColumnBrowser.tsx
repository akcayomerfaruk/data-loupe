import { useCallback, useLayoutEffect, useRef, useState } from 'react'
import { SearchX } from 'lucide-react'
import { useI18n } from '../../i18n'
import type { Dataset } from '../../engine/types'
import { easeOut, reducesMotion } from '../../components/motion'
import { useColumnFilter } from '../../components/useColumnFilter'
import { Tooltip } from '../../components/Tooltip'
import { SearchField } from '../../components/SearchField'
import { CountBadge } from '../../components/CountBadge'
import { StepSelect } from '../../components/StepSelect'

interface Props {
  dataset: Dataset
  /** Bulgusu olan sütunlar. */
  flagged: ReadonlySet<number>
  selected: number
  onSelect: (index: number) => void
}

export function ColumnBrowser({ dataset, flagged, selected, onSelect }: Props) {
  const { t, formatNumber } = useI18n()
  const { query, setQuery, matches } = useColumnFilter(dataset)
  const count = dataset.columns.length
  const list = useRef<HTMLDivElement>(null)
  const indicator = useRef<HTMLSpanElement>(null)
  const previous = useRef(selected)
  const [anchor, setAnchor] = useState<HTMLElement | null>(null)
  const hideTip = useCallback(() => setAnchor(null), [])
  function showName(button: HTMLButtonElement) {
    const name = button.querySelector('strong')!
    if (name.scrollWidth > name.clientWidth) setAnchor(name)
  }

  useLayoutEffect(() => {
    const node = list.current!
    // eslint-disable-next-line react-hooks/set-state-in-effect -- Liste değişince ipucu çizimden önce kapanmalı.
    setAnchor(null)
    node.scrollTop = 0
  }, [query])

  useLayoutEffect(() => {
    const node = list.current!
    const pill = indicator.current!
    const active = node.querySelector<HTMLElement>('button[aria-pressed=true]')
    const changed = previous.current !== selected
    previous.current = selected
    function position(animate: boolean) {
      const from = pill.offsetTop
      const visible = !pill.hidden
      pill.hidden = !active
      if (!active || !node.clientHeight) return
      const top = active.offsetTop
      pill.style.top = top + 'px'
      pill.style.height = active.offsetHeight + 'px'
      if (!animate || !visible || reducesMotion()) return
      const delta = from - top
      pill.getAnimations().forEach((animation) => animation.cancel())
      pill.animate(
        Math.abs(delta) < node.clientHeight
          ? [{ transform: 'translateY(' + delta + 'px)' }, { transform: 'translateY(0)' }]
          : [{ opacity: 0 }, { opacity: 1 }],
        { duration: 230, easing: easeOut() },
      )
    }
    position(changed)
    const observer = new ResizeObserver(() => {
      position(false)
      if (
        active &&
        node.clientHeight &&
        (active.offsetTop < node.scrollTop ||
          active.offsetTop + active.offsetHeight > node.scrollTop + node.clientHeight)
      ) {
        node.scrollTop = active.offsetTop - (node.clientHeight - active.offsetHeight) / 2
      }
    })
    observer.observe(node)
    return () => observer.disconnect()
  }, [selected, dataset, query])

  return (
    <>
      {anchor && <Tooltip anchor={anchor} onClose={hideTip} />}
      <section className="panel column-browser" aria-labelledby="column-browser-title">
        <header className="list-heading">
          <h2 id="column-browser-title">{t('sections.columns')}</h2>
          <CountBadge
            shown={matches.length}
            total={count}
            label={
              (matches.length < count ? formatNumber(matches.length) + ' / ' : '') +
              t('common.columns', { count })
            }
          />
        </header>
        <div className="column-tools">
          <SearchField
            aria-label={t('common.searchColumnNames')}
            placeholder={t('common.searchColumns')}
            value={query}
            onValueChange={setQuery}
          />
        </div>
        <div className="column-scroll" ref={list}>
          <span ref={indicator} className="column-indicator" aria-hidden="true" />
          <ul className="column-list">
            {matches.map(({ item, index }) => {
              return (
                <li key={index}>
                  <button
                    type="button"
                    className="list-row"
                    aria-pressed={selected === index}
                    // Adın parçası değil, açıklamasıdır: ekran okuyucu addan sonra söyler.
                    aria-describedby={flagged.has(index) ? 'column-flagged' : undefined}
                    onClick={() => {
                      hideTip()
                      onSelect(index)
                    }}
                    onMouseEnter={(event) => showName(event.currentTarget)}
                    onMouseLeave={hideTip}
                    onFocus={(event) => {
                      if (event.currentTarget.matches(':focus-visible'))
                        showName(event.currentTarget)
                    }}
                    onBlur={hideTip}
                  >
                    <strong translate="no">{item.name}</strong>
                    {flagged.has(index) ? <i className="attention-dot" aria-hidden="true" /> : null}
                    <small>{t(`kinds.${item.kind}`)}</small>
                  </button>
                </li>
              )
            })}
          </ul>
          {!matches.length && (
            <div className="column-no-results">
              <SearchX size={21} aria-hidden="true" /> {t('common.noMatchingColumns')}
              <button className="plain-button" onClick={() => setQuery('')}>
                {t('common.clearSearch')}
              </button>
            </div>
          )}
        </div>
        {flagged.size ? (
          <p className="column-legend" aria-hidden="true">
            <i className="attention-dot" /> <span id="column-flagged">{t('columns.flagged')}</span>
          </p>
        ) : null}
      </section>
      <StepSelect
        narrowOnly
        label={t('columns.inspected')}
        previousLabel={t('columns.previous')}
        nextLabel={t('columns.next')}
        value={selected}
        onChange={onSelect}
        searchPlaceholder={t('common.searchColumns')}
        options={dataset.columns.map((item, index) => ({
          value: index,
          label: item.name,
          detail: t(`kinds.${item.kind}`),
        }))}
      />
    </>
  )
}
