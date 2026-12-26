import { Check, File } from 'lucide-react'
import { analysisSteps } from '../../engine/analysis'
import { useI18n } from '../../i18n'
import { PrivacyNote } from './PrivacyNote'
import type { ImportStage } from './workspaceContext'
import './welcome.css'

export function FileName({ children }: { children: string }) {
  return (
    <p className="import-file">
      <span className="import-file-icon">
        <File size={22} aria-hidden="true" />
      </span>
      <span translate="no">{children}</span>
    </p>
  )
}

/** Dört gerçek adım. Süre tahmini yapılmaz, yalnızca biten iş sayılır. */
export function ImportProgress({
  name,
  stage: { step, rows, columns, done: measured },
  onCancel,
}: {
  name: string
  stage: ImportStage
  onCancel: () => void
}) {
  const { t, formatNumber } = useI18n()
  const total = analysisSteps.length
  const done = step === 'save' ? total : analysisSteps.indexOf(step)

  const detail = (index: number) => {
    if (index > done) return t('progress.waiting')
    if (index === 0 && rows !== undefined && columns !== undefined)
      return t('progress.size', {
        rows: t('common.rows', { count: rows }),
        columns: t('common.columns', { count: columns }),
      })
    if (index < done) return null
    return measured !== undefined && columns !== undefined
      ? t('progress.measured', { done: formatNumber(measured), count: columns })
      : t('progress.current')
  }

  return (
    <div className="import-screen">
      <h1 className="page-heading" tabIndex={-1}>
        {t('progress.title')}
      </h1>
      <section className="panel import-card">
        <FileName>{name}</FileName>
        <div
          className="sr-only"
          role="progressbar"
          aria-label={t('progress.label')}
          aria-valuemin={0}
          aria-valuemax={total}
          aria-valuenow={done}
          aria-valuetext={t(step === 'save' ? 'progress.saving' : `progress.running.${step}`)}
        />
        <ol className="import-steps">
          {analysisSteps.map((key, index) => {
            const state = index < done ? 'done' : index === done ? 'current' : 'waiting'
            return (
              <li key={key} data-state={state}>
                <span className="import-mark" aria-hidden="true">
                  {state === 'done' ? <Check size={15} strokeWidth={3} /> : null}
                </span>
                <span>
                  <strong>{t(`progress.${state === 'done' ? 'done' : 'running'}.${key}`)}</strong>{' '}
                  <small>{detail(index)}</small>
                </span>
              </li>
            )
          })}
        </ol>
        <div className="import-actions">
          <button type="button" className="secondary-button" onClick={onCancel}>
            {t('common.cancel')}
          </button>
        </div>
      </section>
      <PrivacyNote />
    </div>
  )
}
