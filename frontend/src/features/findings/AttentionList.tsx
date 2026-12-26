import { useMemo } from 'react'
import { ChevronRight, CircleCheck } from 'lucide-react'
import { Link } from 'react-router-dom'
import { findingKey, type Check } from '../../engine/findings'
import { findingProgress, listFindings, rankFindings } from '../../engine/priority'
import type { Dataset, FindingMark } from '../../engine/types'
import { useI18n } from '../../i18n'
import { headline } from './findingText'
import type { Findings } from './useFindings'
import './findings.css'

const shownFindings = 4

/** Genel bakıştaki kısa liste: henüz bakılmamış en önemli bulgular. */
export function AttentionList({
  dataset,
  findings: { report, failed, retry },
  marks,
  pathOf,
  allPath,
}: {
  dataset: Dataset
  findings: Findings
  marks: Record<string, FindingMark>
  pathOf: (check: Check) => string
  allPath: string
}) {
  const i18n = useI18n()
  const { t } = i18n
  const items = useMemo(
    () =>
      report &&
      rankFindings(report)
        .filter((finding) => !marks[findingKey(finding)])
        .slice(0, shownFindings)
        .map((finding) => ({
          key: findingKey(finding),
          check: finding.type,
          ...headline(i18n, dataset, report, finding),
        })),
    [i18n, dataset, report, marks],
  )
  const total = report ? findingProgress(listFindings(report), marks).total : 0
  return (
    <section className="panel attention" aria-labelledby="attention-title">
      <h2 id="attention-title">{t('attention.title')}</h2>
      {failed ? (
        <div className="attention-empty" role="alert">
          <p>{t('findings.failed')}</p>
          <button type="button" className="secondary-button" onClick={retry}>
            {t('common.retry')}
          </button>
        </div>
      ) : !items ? (
        <p className="attention-empty" role="status">
          {t('findings.loading')}
        </p>
      ) : items.length ? (
        <ul>
          {items.map(({ key, check, title, detail }) => (
            <li key={key}>
              <Link className="list-row" to={pathOf(check)} state={{ finding: key }}>
                <i className="attention-dot" aria-hidden="true" />
                <span>
                  <strong translate={check === 'repeat' ? undefined : 'no'}>{title}</strong>{' '}
                  <small>{detail}</small>
                </span>
                <ChevronRight size={18} aria-hidden="true" />
              </Link>
            </li>
          ))}
        </ul>
      ) : (
        <p className="attention-empty">
          <CircleCheck size={22} aria-hidden="true" />
          {t(total ? 'attention.allHandled' : 'attention.none')}
        </p>
      )}
      <Link className="text-button" to={allPath}>
        {total ? t('attention.all', { count: total }) : t('attention.checks')}
        <ChevronRight size={17} aria-hidden="true" />
      </Link>
    </section>
  )
}
