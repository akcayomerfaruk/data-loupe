import { useEffect, useMemo, useState } from 'react'
import { AlertCircle, Check as CheckMark, CheckCircle2, CircleHelp } from 'lucide-react'
import { StepSelect } from '../../components/StepSelect'
import { isConsistencyColumn } from '../../engine/consistency'
import {
  checks,
  findingKey,
  isOutlierColumn,
  type Check,
  type Finding,
  type FindingsReport,
} from '../../engine/findings'
import { cardsOf, findingProgress, listFindings } from '../../engine/priority'
import type { Dataset } from '../../engine/types'
import { useSlidingIndicator } from '../../components/useSlidingIndicator'
import { useSmoothHeight } from '../../components/useSmoothHeight'
import { useI18n, type I18n } from '../../i18n'
import { ConstantColumn } from './ConstantColumn'
import { EqualColumns } from './EqualColumns'
import type { Marking } from './FindingCard'
import { findingTitle } from './findingText'
import { InconsistentValues } from './InconsistentValues'
import { MissingCharts, MissingValues } from './MissingValues'
import { OutlierValues } from './OutlierValues'
import { RepeatedRows } from './RepeatedRows'
import type { Findings } from './useFindings'
import './findings.css'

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

function countLabel({ t }: I18n, report: FindingsReport, check: Check, ready: boolean) {
  const count = report[check].length
  if (!count) return t(ready ? 'findings.none' : 'findings.insufficient')
  if (check === 'repeat') return t('findings.groupCount', { count })
  return t(check === 'equal' ? 'findings.matchCount' : 'common.columns', { count })
}

export function DatasetFindings({
  dataset,
  findings: { report, failed, retry },
  check,
  onCheck,
  start,
  ...marking
}: Marking & {
  dataset: Dataset
  findings: Findings
  /** Adresteki kontrol. Verilmezse bulgu olan ilk kontrole gidilir. */
  check?: Check
  onCheck: (check: Check, replace?: boolean) => void
  /** İlk gösterilecek bulgu. Genel bakıştaki listeden gelindiyse vardır. */
  start?: string
}) {
  const i18n = useI18n()
  const { t, formatNumber } = i18n
  const suggested = report && (checks.find((key) => report[key].length) ?? 'missing')
  const current = check ?? suggested
  // Bulgusu olan kontrol çalışmıştır. Öbürleri için bütün sütunlar okunabilir, bir kez bakılır.
  const ready = useMemo(
    () => new Set(checks.filter((key) => report?.[key].length || canRun(dataset, key))),
    [dataset, report],
  )
  const [list, indicator] = useSlidingIndicator<HTMLDivElement>(
    '[aria-pressed="true"]',
    report && current,
  )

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
    count: countLabel(i18n, report, key, ready.has(key)),
    ...findingProgress(cardsOf(report, key), marks),
  }))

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
        <div className="sliding-list" ref={list}>
          <span className="list-indicator" ref={indicator} aria-hidden="true" />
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
                  <small aria-hidden="true">
                    {total
                      ? `${handled}/${total}`
                      : t(ready.has(key) ? 'findings.noneShort' : 'findings.insufficient')}
                  </small>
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
        </div>
      </section>
      <StepSelect
        narrowOnly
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
        {report[current].length ? (
          <CheckFindings
            key={start}
            dataset={dataset}
            report={report}
            check={current}
            start={start}
            {...marking}
          />
        ) : (
          <NoFindings dataset={dataset} check={current} ready={ready.has(current)} />
        )}
      </div>
    </div>
  )
}

/** Bir kontrolün bulguları. Aynı anda biri görünür, üstteki seçiciyle geçilir. */
function CheckFindings({
  dataset,
  report,
  check,
  start,
  ...marking
}: Marking & { dataset: Dataset; report: FindingsReport; check: Check; start?: string }) {
  const i18n = useI18n()
  const { t } = i18n
  const cards = cardsOf(report, check)
  const [chosen, setChosen] = useState(start)
  const item = cards.find((entry) => findingKey(entry) === chosen) ?? cards[0]
  const key = findingKey(item)
  const [direction, setDirection] = useState<'next' | 'previous'>()
  const frame = useSmoothHeight<HTMLDivElement>(key)
  const place = (value: string) => cards.findIndex((entry) => findingKey(entry) === value)
  const names = cards.map((entry) => findingTitle(i18n, dataset, entry))
  return (
    <>
      {cards.length > 1 ? (
        <StepSelect
          label={t('findings.inspectedFinding')}
          previousLabel={t('findings.previousFinding')}
          nextLabel={t('findings.nextFinding')}
          searchable={cards.length > 8}
          searchPlaceholder={t('findings.searchFindings')}
          value={key}
          fit={Math.max(...names.map((name) => name.length))}
          onChange={(value) => {
            setDirection(place(value) > place(key) ? 'next' : 'previous')
            setChosen(value)
          }}
          options={cards.map((entry, index) => {
            const mark = marking.marks[findingKey(entry)]
            return {
              value: findingKey(entry),
              label: names[index],
              detail: mark && t(`marks.${mark}`),
            }
          })}
        />
      ) : null}
      {/* Yeni kart, geçilen yönden kayarak gelir. */}
      <div className="finding-frame" ref={frame}>
        <div key={key} data-direction={direction}>
          <FindingView dataset={dataset} report={report} item={item} {...marking} />
        </div>
      </div>
      {check === 'missing' ? <MissingCharts dataset={dataset} /> : null}
    </>
  )
}

function FindingView({
  report,
  item,
  ...props
}: Marking & { dataset: Dataset; report: FindingsReport; item: Finding }) {
  switch (item.type) {
    case 'inconsistent':
      return <InconsistentValues item={item} {...props} />
    case 'missing':
      return <MissingValues item={item} {...props} />
    case 'constant':
      return <ConstantColumn item={item} {...props} />
    case 'equal':
      return <EqualColumns item={item} {...props} />
    case 'outlier':
      return <OutlierValues item={item} {...props} />
    case 'repeat':
      return <RepeatedRows items={report.repeat} {...props} />
  }
}

function NoFindings({ dataset, check, ready }: { dataset: Dataset; check: Check; ready: boolean }) {
  const { t } = useI18n()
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
