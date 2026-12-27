import { useMemo } from 'react'
import { ChartFrame } from '../../components/charts/ChartFrame'
import { ShortList } from '../../components/ShortList'
import { gapsAreSpread } from '../../engine/evidence'
import { findingKey, type FindingOf } from '../../engine/findings'
import { missingMap } from '../../engine/missingMap'
import type { Dataset } from '../../engine/types'
import { useI18n } from '../../i18n'
import { advice } from './findingAdvice'
import { ExcelNote, FindingCard, RowList, type Marking } from './FindingCard'
import { findingDetail, findingTitle, listText } from './findingText'

const shownColumns = 8

/** Sütunların ne kadarı boş ve boşluklar dosyanın neresinde? Boş hücre yoksa çizilmez. */
export function MissingCharts({ dataset }: { dataset: Dataset }) {
  const { t, formatNumber, formatPercent } = useI18n()
  const map = useMemo(() => missingMap(dataset), [dataset])
  const { size, columns, peak } = map
  if (!peak) return null
  const total = dataset.rows.length
  const full = dataset.columns.filter(({ missing }) => !missing).length
  const place = t('findings.mapPeak', {
    name: dataset.columns[peak.column].name,
    from: formatNumber(peak.from),
    to: formatNumber(peak.to),
    rows: formatNumber(peak.rows),
    count: peak.count,
  })
  return (
    <div className="chart-grid">
      <ChartFrame
        title={t('findings.fullness')}
        summary={t('findings.fullnessText')}
        note={full ? t('findings.othersFull', { count: full }) : undefined}
      >
        <ShortList count={columns.length} short={shownColumns} label={t('findings.fullness')}>
          {(limit) => (
            <ul className="value-bars">
              {columns.slice(0, limit).map(({ column, missing }) => (
                <li key={column}>
                  <div>
                    <strong translate="no">{dataset.columns[column].name}</strong>
                    <span>
                      {t('findings.missingShare', {
                        count: missing,
                        percent: formatPercent(missing, total, 1),
                      })}
                    </span>
                  </div>
                  <div className="value-track" aria-hidden="true">
                    <i
                      data-tone="usual"
                      style={{ width: `${(100 * (total - missing)) / total}%` }}
                    />
                    <i data-tone="outlier" style={{ width: `${(100 * missing) / total}%` }} />
                  </div>
                </li>
              ))}
            </ul>
          )}
        </ShortList>
      </ChartFrame>
      <ChartFrame
        title={t('findings.mapTitle')}
        summary={gapsAreSpread(map) ? t('findings.mapSpread') : place}
        note={t('findings.mapText', { count: size })}
      >
        <ShortList
          count={columns.length}
          short={shownColumns}
          label={t('findings.mapTitle')}
          after={
            <div className="chart-ends" aria-hidden="true">
              <span>{t('findings.rowNumber', { row: formatNumber(1) })}</span>
              <span>{t('findings.rowNumber', { row: formatNumber(total) })}</span>
            </div>
          }
        >
          {(limit) => (
            <ul className="missing-map" aria-hidden="true">
              {columns.slice(0, limit).map(({ column, counts }) => (
                <li key={column}>
                  <strong translate="no">{dataset.columns[column].name}</strong>
                  <div>
                    {counts.map((count, box) => (
                      <i key={box} style={{ height: `${(100 * count) / peak.count}%` }} />
                    ))}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </ShortList>
      </ChartFrame>
    </div>
  )
}

export function MissingValues({
  dataset,
  item,
  ...marking
}: Marking & { dataset: Dataset; item: FindingOf<'missing'> }) {
  const i18n = useI18n()
  const { t, formatNumber } = i18n
  const title = findingTitle(i18n, dataset, item)
  const detail = findingDetail(i18n, dataset, item)
  const numbers = (rows: number[]) => rows.map((row) => formatNumber(row + 1))
  const [column] = item.columns
  const total = dataset.rows.length
  const absent = item.count || item.markerCount
  const list = () => {
    const rows = item.count ? [...item.rows, ...item.markerRows].sort((a, b) => a - b) : item.rows
    return listText(
      [title, detail],
      [t('findings.row'), t('findings.value')],
      rows.map((row) => [row + 1, dataset.rows[row][column].trim() || t('common.blank')]),
    )
  }
  return (
    <FindingCard
      id={findingKey(item)}
      title={title}
      detail={detail}
      advice={advice(i18n, dataset, item)}
      list={list}
      {...marking}
    >
      <div className="value-track" aria-hidden="true">
        <i data-tone="usual" style={{ width: `${(100 * (total - absent)) / total}%` }} />
        <i data-tone="outlier" style={{ width: `${(100 * absent) / total}%` }} />
      </div>
      {item.count ? (
        <RowList title={t('findings.blankRows')} items={numbers(item.rows)} short={10} />
      ) : null}
      {item.markerCount ? (
        <RowList title={t('findings.markerRows')} items={numbers(item.markerRows)} short={10} />
      ) : null}
      <ExcelNote />
    </FindingCard>
  )
}
