import { useMemo } from 'react'
import { Link } from 'react-router-dom'
import { describeNumericDistribution } from '../../engine/exploration'
import { reportColumns } from '../../engine/reportColumns'
import { logarithmicBars, prefersLogarithm } from '../../engine/scales'
import type { Dataset } from '../../engine/types'
import { useI18n } from '../../i18n'
import { maxFileSizeMb } from './importFailure'
import { OpenFileButton } from './OpenFileButton'
import { PrivacyNote } from './PrivacyNote'
import './welcome.css'

export function Welcome({
  dragging,
  sample,
  samplePath,
  onFiles,
}: {
  dragging: boolean
  sample: Dataset
  samplePath: string
  onFiles: (files: File[]) => void
}) {
  const { t } = useI18n()
  return (
    <div className="welcome" data-dragging={dragging}>
      <div className="welcome-text">
        <h1 className="page-heading" tabIndex={-1}>
          {t('welcome.title')}
        </h1>
        <p>{t('welcome.text')}</p>
        <div className="welcome-actions">
          <OpenFileButton className="primary-button" onFiles={onFiles}>
            {t('upload.open')}
          </OpenFileButton>
          <Link className="secondary-button" to={samplePath} replace>
            {t('upload.sample')}
          </Link>
        </div>
        <p className="welcome-limit">
          <span className="welcome-drop">
            {t(dragging ? 'upload.drop' : 'upload.drag')}
            {' · '}
          </span>
          {t('upload.limit', { size: maxFileSizeMb })}
        </p>
        <PrivacyNote />
      </div>
      <SampleResult dataset={sample} />
    </div>
  )
}

/** Dosya açılınca ne görüleceği. Sayılar örnek veriden hesaplanır. */
function SampleResult({ dataset }: { dataset: Dataset }) {
  const { t, formatNumber } = useI18n()
  const chart = useMemo(() => {
    const { number } = reportColumns(dataset)
    if (number === null) return null
    const { name, numeric } = dataset.columns[number]
    const distribution = describeNumericDistribution(dataset, number)
    if (!numeric || !distribution) return null
    // Uygulamadaki dağılım grafiğiyle aynı ölçek.
    const logarithmic = prefersLogarithm(numeric) ? logarithmicBars(distribution.values) : null
    return { name, bars: logarithmic ?? distribution.bars }
  }, [dataset])
  const highest = Math.max(...(chart?.bars.map(({ count }) => count) ?? []), 1)
  return (
    <figure className="panel welcome-card" aria-labelledby="welcome-sample">
      <figcaption id="welcome-sample">{t('welcome.sample')}</figcaption>
      <dl>
        <div>
          <dt>{t('overview.rows')}</dt>
          <dd>{formatNumber(dataset.rows.length)}</dd>
        </div>
        <div>
          <dt>{t('overview.columns')}</dt>
          <dd>{formatNumber(dataset.columns.length)}</dd>
        </div>
      </dl>
      {chart ? (
        <div aria-hidden="true">
          <p translate="no">{chart.name}</p>
          <div className="welcome-chart">
            {chart.bars.map(({ count }, index) => (
              <span key={index} style={{ height: `${(100 * count) / highest}%` }} />
            ))}
          </div>
        </div>
      ) : null}
      <ul>
        <li>
          <i className="attention-dot" aria-hidden="true" />
          {t('welcome.missing', { count: dataset.missingCells })}
        </li>
        <li>
          <i className="attention-dot" aria-hidden="true" />
          {t('welcome.repeated', { count: dataset.duplicateRows })}
        </li>
      </ul>
    </figure>
  )
}
