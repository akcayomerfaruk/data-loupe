import { useEffect, useState } from 'react'
import { AlertCircle, ArrowRight, Check as CheckMark, CheckCircle2, CircleHelp } from 'lucide-react'
import { StepSelect } from '../../components/StepSelect'
import { isConsistencyColumn } from '../../engine/consistency'
import {
  checks,
  findingKey,
  isOutlierColumn,
  type Check,
  type FindingsReport,
} from '../../engine/findings'
import { cardsOf, findingProgress, listFindings } from '../../engine/priority'
import type { Dataset } from '../../engine/types'
import { useI18n, type I18n } from '../../i18n'
import { ConstantColumn } from './ConstantColumn'
import { EqualColumns } from './EqualColumns'
import type { Marking } from './FindingCard'
import { InconsistentValues } from './InconsistentValues'
import { MissingCharts, MissingValues } from './MissingValues'
import { OutlierColumns } from './OutlierColumns'
import { RepeatedRows } from './RepeatedRows'
import type { Findings } from './useFindings'
import './findings.css'

const cardStep = 10

/** Dosyada bu kontrolün bakabileceği bir şey var mı? */
function canRun(data: Dataset, check: Check) {
  switch (check) {
    case 'outlier':
      return data.columns.some((_, index) => isOutlierColumn(data, index))
    case 'inconsistent':
      return data.columns.some((_, index) => isConsistencyColumn(data, index))
    case 'missing':
      return data.columns.some((column) => column.present)
    case 'equal':
      return data.columns.filter((column) => column.present).length > 1
    case 'repeat':
      return data.rows.length > 1
    case 'constant':
      return true
  }
}

function countLabel({ t }: I18n, dataset: Dataset, report: FindingsReport, check: Check) {
  const count = report[check].length
  if (!count) return t(canRun(dataset, check) ? 'findings.none' : 'findings.insufficient')
  if (check === 'repeat') return t('findings.groupCount', { count })
  return t(check === 'equal' ? 'findings.matchCount' : 'common.columns', { count })
}

export function DatasetFindings({
  dataset,
  findings: { report, failed, retry },
  check,
  onCheck,
  ...marking
}: Marking & {
  dataset: Dataset
  findings: Findings
  /** Adresteki kontrol. Verilmezse bulgu olan ilk kontrole gidilir. */
  check?: Check
  onCheck: (check: Check, replace?: boolean) => void
}) {
  const i18n = useI18n()
  const { t, formatNumber } = i18n
  const suggested = report && (checks.find((key) => report[key].length) ?? 'missing')
  const current = check ?? suggested

  useEffect(() => {
    if (!check && suggested) onCheck(suggested, true)
  })

  if (failed)
    return (
      <section className="panel finding-empty" role="alert">
        <AlertCircle size={30} aria-hidden="true" />
        <h2>{t('findings.failed')}</h2>
        <p>{t('findings.failedText')}</p>
        <button type="button" className="primary-button" onClick={retry}>
          {t('common.retry')}
        </button>
      </section>
    )
  if (!report || !current)
    return (
      <section className="panel finding-empty">
        <p role="status">{t('findings.loading')}</p>
      </section>
    )

  const { marks } = marking
  const all = findingProgress(listFindings(report), marks)
  const entries = checks.map((key) => ({
    key,
    title: t(`checks.${key}.title`),
    count: countLabel(i18n, dataset, report, key),
    ...findingProgress(cardsOf(report, key), marks),
  }))
  const place = checks.indexOf(current)
  const next = [...entries.slice(place + 1), ...entries.slice(0, place)].find(
    ({ handled, total }) => handled < total,
  )

  return (
    <div className="detail-layout findings">
      <section className="panel check-nav" aria-labelledby="check-nav-title">
        <h2 id="check-nav-title">{t('findings.checks')}</h2>
        <p>
          {all.total
            ? t('findings.progress', { count: all.total, handled: formatNumber(all.handled) })
            : t('findings.nothingFound')}
        </p>
        {all.total ? (
          <div className="check-progress" aria-hidden="true">
            <i style={{ width: `${(100 * all.handled) / all.total}%` }} />
          </div>
        ) : null}
        <ul>
          {entries.map(({ key, title, count, handled, total }) => (
            <li key={key}>
              <button
                type="button"
                className="list-row"
                aria-describedby={`check-count-${key}`}
                aria-pressed={current === key}
                onClick={() => onCheck(key)}
              >
                <span
                  className="check-state"
                  data-state={!total ? 'none' : handled === total ? 'done' : 'open'}
                  aria-hidden="true"
                >
                  {total && handled === total ? <CheckMark size={13} strokeWidth={3} /> : null}
                </span>
                <strong>{title}</strong>
                <small aria-hidden="true">{total ? `${handled}/${total}` : count}</small>
              </button>
              {/* Adın parçası değil, açıklamasıdır: ekran okuyucu addan sonra söyler. */}
              <span id={`check-count-${key}`} hidden>
                {total
                  ? t('findings.checkProgress', { found: count, handled: formatNumber(handled) })
                  : count}
              </span>
            </li>
          ))}
        </ul>
      </section>
      <StepSelect
        label={t('findings.inspectedCheck')}
        previousLabel={t('findings.previousCheck')}
        nextLabel={t('findings.nextCheck')}
        searchable={false}
        value={current}
        onChange={(key) => onCheck(key)}
        options={entries.map(({ key, title, count }) => ({
          value: key,
          label: title,
          detail: count,
        }))}
      />
      <div className="section-enter finding-cards" key={current}>
        <CheckCards dataset={dataset} report={report} check={current} {...marking} />
        {next ? (
          <button type="button" className="panel next-check" onClick={() => onCheck(next.key)}>
            <span>
              {t('findings.nextUp')} <strong>{next.title}</strong>
            </span>
            <ArrowRight size={18} aria-hidden="true" />
          </button>
        ) : null}
      </div>
    </div>
  )
}

function CheckCards({
  dataset,
  report,
  check,
  ...marking
}: Marking & { dataset: Dataset; report: FindingsReport; check: Check }) {
  const { t } = useI18n()
  const [limit, setLimit] = useState(cardStep)
  const props = { dataset, ...marking }
  if (!report[check].length) return <NoFindings dataset={dataset} check={check} />
  if (check === 'repeat') return <RepeatedRows items={report.repeat} {...props} />
  if (check === 'outlier') return <OutlierColumns items={report.outlier} {...props} />
  return (
    <>
      {check === 'missing' ? <MissingCharts dataset={dataset} /> : null}
      {report[check].slice(0, limit).map((item) => {
        const key = findingKey(item)
        switch (item.type) {
          case 'inconsistent':
            return <InconsistentValues key={key} item={item} {...props} />
          case 'missing':
            return <MissingValues key={key} item={item} {...props} />
          case 'constant':
            return <ConstantColumn key={key} item={item} {...props} />
          case 'equal':
            return <EqualColumns key={key} item={item} {...props} />
        }
      })}
      {report[check].length > limit ? (
        <button
          type="button"
          className="secondary-button"
          onClick={() => setLimit(limit + cardStep)}
        >
          {t('findings.more')}
        </button>
      ) : null}
    </>
  )
}

function NoFindings({ dataset, check }: { dataset: Dataset; check: Check }) {
  const { t } = useI18n()
  const ready = canRun(dataset, check)
  const Icon = ready ? CheckCircle2 : CircleHelp
  return (
    <section className="panel finding-empty">
      <Icon size={30} aria-hidden="true" />
      <h2>{t(ready ? 'findings.noFindings' : 'findings.notEnough')}</h2>
      <p>{!ready && check === 'outlier' ? t('findings.outlierNeeds') : t(`checks.${check}.tip`)}</p>
      {ready ? (
        <p>
          <strong>
            {t('findings.looked', {
              rows: t('common.rows', { count: dataset.rows.length }),
              columns: t('common.columns', { count: dataset.columns.length }),
            })}
          </strong>
        </p>
      ) : null}
    </section>
  )
}
