import { useMemo, useState, type ReactNode } from 'react'
import { ChevronRight } from 'lucide-react'
import { Link } from 'react-router-dom'
import { MainChart } from '../../components/charts/ColumnCharts'
import { SelectBox } from '../../components/SelectBox'
import type { Check } from '../../engine/checks'
import { describeNumericDistribution } from '../../engine/exploration'
import { reportColumns } from '../../engine/reportColumns'
import { suggestedColumn } from '../../engine/suggestedColumn'
import type { Dataset } from '../../engine/types'
import { useI18n } from '../../i18n'
import './overview.css'
import { DatasetPreview } from './preview/DatasetPreview'

export function DatasetOverview({
  dataset,
  findingPath,
  children,
}: {
  dataset: Dataset
  findingPath: (check: Check) => string
  /** Grafiğin yanındaki kart. */
  children: ReactNode
}) {
  const { t, formatNumber, formatShare } = useI18n()
  const [columnIndex, setColumnIndex] = useState(() => suggestedColumn(dataset))
  const distribution = useMemo(
    () => describeNumericDistribution(dataset, columnIndex),
    [dataset, columnIndex],
  )
  const suggested = useMemo(() => {
    const { date, number } = reportColumns(dataset)
    const category = dataset.columns.findIndex(
      ({ kind, unique }) => kind === 'category' && unique > 1,
    )
    const columns = [suggestedColumn(dataset), date, number, category]
    return [...new Set(columns.filter((index) => index !== null && index >= 0))] as number[]
  }, [dataset])
  const rowCount = dataset.rows.length
  const metrics: { label: string; value: number; caption: string; check?: Check }[] = [
    { label: t('overview.rows'), value: rowCount, caption: t('overview.rowsCaption') },
    {
      label: t('overview.columns'),
      value: dataset.columns.length,
      caption: t('overview.columnsCaption'),
    },
    {
      label: t('overview.missingCells'),
      value: dataset.missingCells,
      caption: t('overview.missingCaption', {
        percent: formatShare(dataset.missingCells, rowCount * dataset.columns.length),
      }),
      check: 'missing',
    },
    {
      label: t('overview.duplicateRows'),
      value: dataset.duplicateRows,
      caption: t('overview.duplicateCaption', {
        percent: formatShare(dataset.duplicateRows, rowCount),
      }),
      check: 'repeat',
    },
  ]

  return (
    <>
      <dl className="metrics" aria-label={t('overview.metrics')}>
        {metrics.map(({ label, value, caption, check }) => (
          <div className="metric" key={label} data-attention={Boolean(check && value)}>
            <dt>
              {label}
              {check && value ? <i className="attention-dot" aria-hidden="true" /> : null}
            </dt>
            <dd>{formatNumber(value)}</dd>
            <dd className="metric-caption">
              {check && value ? (
                <Link to={findingPath(check)}>
                  <span className="sr-only">{label}, </span>
                  {caption}
                  <ChevronRight size={16} aria-hidden="true" />
                </Link>
              ) : (
                caption
              )}
            </dd>
          </div>
        ))}
      </dl>

      <div className="overview-grid">
        <MainChart
          key={columnIndex}
          dataset={dataset}
          index={columnIndex}
          distribution={distribution}
          action={
            <SelectBox
              label={t('overview.distributionColumn')}
              value={columnIndex}
              options={dataset.columns.map((item, index) => ({
                value: index,
                label: item.name,
                detail: t(`kinds.${item.kind}`),
              }))}
              suggested={suggested}
              restLabel={t('select.allColumns')}
              searchPlaceholder={t('common.searchColumns')}
              onChange={setColumnIndex}
            />
          }
        />
        {children}
      </div>

      <DatasetPreview dataset={dataset} />
    </>
  )
}
