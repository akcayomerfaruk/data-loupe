import { useEffect, useRef } from 'react'
import { TriangleAlert } from 'lucide-react'
import { Link } from 'react-router-dom'
import { useI18n } from '../../i18n'
import { explainFailure, type ImportFailure } from './importFailure'
import { FileName } from './ImportProgress'
import { OpenFileButton } from './OpenFileButton'
import './welcome.css'

export function ImportProblem({
  name,
  failure,
  samplePath,
  onFiles,
}: {
  name?: string
  failure: ImportFailure
  samplePath: string
  onFiles: (files: File[]) => void
}) {
  const { t, text } = useI18n()
  const { title, text: detail, tips } = explainFailure(failure)
  return (
    <div className="import-screen">
      <h1 className="page-heading" tabIndex={-1}>
        {t('importFailure.title')}
      </h1>
      <section className="panel import-card">
        {name ? <FileName>{name}</FileName> : null}
        <div className="import-problem" role="alert">
          <TriangleAlert size={22} aria-hidden="true" />
          <p>
            <strong>{text(title)}</strong> {text(detail)}
          </p>
        </div>
        <FailedRow failure={failure} />
        <h2>{t('importFailure.help')}</h2>
        <ul>
          {tips.map((tip) => (
            <li key={tip.key}>{text(tip)}</li>
          ))}
        </ul>
        <div className="import-actions">
          <Link className="secondary-button" to={samplePath} replace>
            {t('upload.sample')}
          </Link>
          <OpenFileButton className="primary-button" onFiles={onFiles}>
            {t('upload.another')}
          </OpenFileButton>
        </div>
      </section>
    </div>
  )
}

/** Hatalı satırın kendisi. Sorunlu yer işaretlidir, dosyada aramak gerekmez. */
function FailedRow({ failure }: { failure: ImportFailure }) {
  const { t, formatNumber } = useI18n()
  const table = useRef<HTMLDivElement>(null)
  useEffect(() => {
    // Fazla alan satırın sonundadır, dar ekranda da ilk o görünür.
    if (table.current) table.current.scrollLeft = table.current.scrollWidth
  }, [failure])
  if (failure.code === 'extra-fields') {
    const { cells, expected, found } = failure
    const first = found - cells.length + 1
    return (
      <div
        ref={table}
        className="failed-row soft-scroll"
        tabIndex={0}
        role="region"
        aria-label={t('importFailure.rowLabel')}
      >
        <table>
          <thead>
            <tr>
              {cells.map((_, index) => (
                <th scope="col" key={index} data-extra={first + index > expected}>
                  {first + index > expected
                    ? t('importFailure.extraField')
                    : t('importFailure.field', { number: formatNumber(first + index) })}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            <tr>
              {cells.map((cell, index) => (
                <td key={index} data-extra={first + index > expected} translate="no">
                  {cell.trim() || t('common.blank')}
                </td>
              ))}
            </tr>
          </tbody>
        </table>
      </div>
    )
  }
  if (failure.code === 'malformed') {
    const { line, mark } = failure
    return (
      <p
        className="failed-row failed-line soft-scroll"
        tabIndex={0}
        role="group"
        aria-label={t('importFailure.rowLabel')}
        translate="no"
      >
        {line.slice(0, mark)}
        <mark>{line.slice(mark, mark + 1)}</mark>
        {line.slice(mark + 1)}
      </p>
    )
  }
  return null
}
