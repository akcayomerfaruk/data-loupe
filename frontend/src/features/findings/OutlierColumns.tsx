import { useMemo, useState } from 'react'
import { shortNumber } from '../../components/charts/barLabels'
import { Segmented } from '../../components/Segmented'
import { outlierChart, rankOutliers } from '../../engine/evidence'
import { findingKey, type FindingOf } from '../../engine/findings'
import type { Dataset } from '../../engine/types'
import { useI18n } from '../../i18n'
import { advice } from './findingAdvice'
import { EvidenceTable, ExcelNote, FindingCard, type Marking } from './FindingCard'
import { findingDetail, findingTitle, listText } from './findingText'

/** Aykırı değer adayları: üstteki düğmelerle sütunlar arasında geçilir. */
export function OutlierColumns({
  dataset,
  items,
  ...marking
}: Marking & { dataset: Dataset; items: FindingOf<'outlier'>[] }) {
  const i18n = useI18n()
  const { t, formatNumber } = i18n
  const [chosen, setChosen] = useState(() => findingKey(items[0]))
  const item = items.find((entry) => findingKey(entry) === chosen) ?? items[0]
  return (
    <>
      {items.length > 1 ? (
        <Segmented
          label={t('findings.outlierColumns')}
          name="outlier-column"
          value={findingKey(item)}
          onChange={setChosen}
          options={items.map((entry) => ({
            value: findingKey(entry),
            label: findingTitle(i18n, dataset, entry),
            mark: <small>{formatNumber(entry.count)}</small>,
            translate: 'no',
          }))}
        />
      ) : null}
      <OutlierCard key={findingKey(item)} dataset={dataset} item={item} {...marking} />
    </>
  )
}

function OutlierCard({
  dataset,
  item,
  ...marking
}: Marking & { dataset: Dataset; item: FindingOf<'outlier'> }) {
  const i18n = useI18n()
  const { t, formatNumber } = i18n
  const ranked = useMemo(() => rankOutliers(dataset, item), [dataset, item])
  // Gruplara göre hesap büyük dosyada uzun sürer, her çizimde yapılmaz.
  const suggestion = useMemo(() => advice(i18n, dataset, item), [i18n, dataset, item])
  const title = findingTitle(i18n, dataset, item)
  const detail = findingDetail(i18n, dataset, item)
  const heading = t(`findings.ranked.${ranked.side}`)
  const [column] = item.columns
  return (
    <FindingCard
      id={findingKey(item)}
      title={title}
      detail={detail}
      advice={suggestion}
      list={() =>
        listText(
          [title, detail],
          [t('findings.row'), t('findings.value')],
          ranked.rows.map(({ row }) => [row + 1, dataset.rows[row][column].trim()]),
        )
      }
      {...marking}
    >
      <OutlierHistogram dataset={dataset} item={item} />
      <h3>{heading}</h3>
      <EvidenceTable
        label={heading}
        header={[t('findings.row'), t('findings.value')]}
        rows={ranked.rows.map(({ row, value }) => [
          formatNumber(row + 1),
          <strong>{formatNumber(value)}</strong>,
        ])}
      />
      <ExcelNote />
    </FindingCard>
  )
}

function OutlierHistogram({ dataset, item }: { dataset: Dataset; item: FindingOf<'outlier'> }) {
  const i18n = useI18n()
  const { t, formatNumber } = i18n
  const { bars, from, to, limits } = useMemo(() => outlierChart(dataset, item), [dataset, item])
  const highest = Math.max(...bars.map(({ inside, outside }) => inside + outside))
  const inside = bars.reduce((sum, bar) => sum + bar.inside, 0)
  const name = (side: 'lower' | 'upper', value: number) =>
    t(`findings.limits.${side}`, { value: shortNumber(i18n, value) })
  return (
    <figure className="outlier-histogram">
      <figcaption>
        <span>
          <i data-tone="usual" />
          {t('findings.withinLimits')}
        </span>
        <span>
          <i data-tone="outlier" />
          {t('box.candidate')}
        </span>
      </figcaption>
      <div
        className="outlier-plot"
        role="img"
        aria-label={t('findings.histogramLabel', {
          inside: formatNumber(inside),
          count: item.count,
          limits: limits.map(({ side, value }) => name(side, value)).join(', '),
        })}
      >
        {bars.map((bar, index) => (
          <span key={index}>
            {bar.outside ? (
              <i data-tone="outlier" style={{ height: `${(100 * bar.outside) / highest}%` }} />
            ) : null}
            {bar.inside ? (
              <i data-tone="usual" style={{ height: `${(100 * bar.inside) / highest}%` }} />
            ) : null}
          </span>
        ))}
        {limits.map(({ side, value, position }) => (
          <b key={side} data-side={side} data-flip={position > 60} style={{ left: `${position}%` }}>
            <span>{name(side, value)}</span>
          </b>
        ))}
      </div>
      <div className="chart-ends" aria-hidden="true">
        <span>{shortNumber(i18n, from)}</span>
        <span>{shortNumber(i18n, to)}</span>
      </div>
    </figure>
  )
}
