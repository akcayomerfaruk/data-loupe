import { useMemo, useState } from 'react'
import { BoxMarks, ScaleTicks } from '../../components/charts/BoxMarks'
import { ChartFrame } from '../../components/charts/ChartFrame'
import { shortNumber } from '../../components/charts/barLabels'
import { SelectBox } from '../../components/SelectBox'
import { groupColumns, groupedBoxes } from '../../engine/groupedBoxes'
import { axisTicks, prefersLogarithm, scalePosition } from '../../engine/scales'
import type { Dataset, NumericSummary } from '../../engine/types'
import { useSmoothHeight } from '../../components/useSmoothHeight'
import { useI18n } from '../../i18n'

const shownGroups = 12

/** Sayısal sütunun, seçilen kategorinin her değeri için ayrı kutu grafiği. */
export function GroupedBoxes({
  dataset,
  index,
  numeric,
  candidates,
}: {
  dataset: Dataset
  index: number
  numeric: NumericSummary
  /** Bütün sütuna bakınca bulunan aykırı değer adayları. Sınır konamadıysa `null`. */
  candidates: number | null
}) {
  const i18n = useI18n()
  const { t, formatNumber } = i18n
  const choices = useMemo(() => groupColumns(dataset, index), [dataset, index])
  const [chosen, setChosen] = useState<number | null>(null)
  const [expanded, setExpanded] = useState(false)
  const rows = useSmoothHeight<HTMLDivElement>(expanded)
  const group = chosen ?? choices?.suggested
  const result = useMemo(
    () => (group === undefined ? null : groupedBoxes(dataset, index, group)),
    [dataset, index, group],
  )
  if (!choices || !result || group === undefined) return null

  const { name } = dataset.columns[index]
  const { groups, outlierCount, small, ungrouped } = result
  const logarithmic = prefersLogarithm(numeric)
  const { min, max } = numeric
  const position = scalePosition(min, max, logarithmic)
  const shown = expanded ? groups : groups.slice(0, shownGroups)
  const compared = t(
    candidates !== null && outlierCount < candidates ? 'groups.remaining' : 'groups.compared',
    { count: outlierCount },
  )
  const left = [
    small.groups ? t('groups.small', { count: small.groups, rows: small.rows }) : '',
    ungrouped ? t('groups.ungrouped', { count: ungrouped }) : '',
  ].filter(Boolean)
  return (
    <div className="grouped-boxes" data-wide="true">
      <ChartFrame
        title={t('groups.title', { name })}
        summary={
          <>
            {candidates !== null ? t('groups.overall', { count: candidates }) + ' ' : ''}
            {compared}
          </>
        }
        action={
          <SelectBox
            label={t('groups.column')}
            value={group}
            onChange={(value) => {
              setChosen(value)
              setExpanded(false)
            }}
            searchPlaceholder={t('common.searchColumns')}
            options={choices.options.map((value) => ({
              value,
              label: dataset.columns[value].name,
            }))}
          />
        }
        note={left.length ? left.join(' ') : undefined}
      >
        <div className="group-rows" ref={rows}>
          <span className="group-heading" aria-hidden="true">
            {t('statistics.median.label')}
          </span>
          <ul>
            {shown.map(({ label, numeric: own, lowerWhisker, upperWhisker, outliers }) => (
              <li key={label}>
                <span translate="no">{label}</span>
                <div
                  className="box-marks"
                  role="img"
                  aria-label={t('groups.row', {
                    lower: formatNumber(own.q1),
                    upper: formatNumber(own.q3),
                    count: outliers.length,
                  })}
                >
                  <BoxMarks
                    box={{ ...own, lowerWhisker, upperWhisker }}
                    outliers={outliers.map(({ value }) => value)}
                    position={position}
                  />
                </div>
                <strong>
                  <span className="sr-only">{t('statistics.median.label')} </span>
                  {shortNumber(i18n, own.median)}
                </strong>
              </li>
            ))}
          </ul>
          <ScaleTicks ticks={axisTicks(min, max, logarithmic)} position={position} />
        </div>
        {groups.length > shownGroups ? (
          <button type="button" className="text-button" onClick={() => setExpanded(!expanded)}>
            {expanded ? t('groups.showLess') : t('groups.showAll', { count: groups.length })}
          </button>
        ) : null}
        <div className="group-legend">
          <span>
            <i className="mark-middle" aria-hidden="true" />
            {t('box.middle')}
          </span>
          <span>
            <i className="mark-median" aria-hidden="true" />
            {t('statistics.median.label')}
          </span>
          <span>
            <i className="mark-outlier" aria-hidden="true" />
            {t('box.candidateShort')}
          </span>
          {logarithmic ? <span>{t('charts.logarithmicScale')}</span> : null}
        </div>
      </ChartFrame>
    </div>
  )
}
