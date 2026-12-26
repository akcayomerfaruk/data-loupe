import { useMemo, useState, type ReactNode } from 'react'
import { ChevronRight } from 'lucide-react'
import { Link } from 'react-router-dom'
import { MainChart } from '../../components/charts/ColumnCharts'
import { datasetMetrics } from '../../components/datasetMetrics'
import { SelectBox } from '../../components/SelectBox'
import type { Check } from '../../engine/checks'
import { describeNumericDistribution } from '../../engine/exploration'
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
  const i18n = useI18n()
  const { t, formatNumber } = i18n
  const [columnIndex, setColumnIndex] = useState(() => suggestedColumn(dataset))
  const distribution = useMemo(
    () => describeNumericDistribution(dataset, columnIndex),
    [dataset, columnIndex],
  )
  const metrics = datasetMetrics(i18n, dataset)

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
