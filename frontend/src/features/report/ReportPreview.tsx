import { Logo } from '../../components/Logo'
import { useI18n } from '../../i18n'
import { isBarChart, isNumbered, labelStep, peakIndex, type BarChart } from './reportCharts'
import { ReportFigure } from './ReportFigure'
import { isEmpty, splitFindings, type ReportContent, type ReportFinding } from './reportContent'

/** Raporun ekrandaki hâli. PDF aynı içerikten `reportPdf.ts` ile çizilir. */
export function ReportPreview({ content }: { content: ReportContent }) {
  const { t } = useI18n()
  const { name, subtitle, metrics, findings, charts, notes } = content
  const { urgent, others } = splitFindings(findings)
  return (
    <article className="paper report-paper" aria-label={t('report.previewLabel')}>
      <header className="report-cover">
        <span className="report-brand" aria-hidden="true">
          <Logo size={20} />
          {t('app.name')}
        </span>
        <h3 translate="no">{name}</h3>
        <p>{subtitle}</p>
      </header>
      {metrics.length ? (
        <section>
          <h4>{t('report.summary')}</h4>
          <dl className="report-metrics">
            {metrics.map(({ label, value, caption, attention }) => (
              <div key={label}>
                <dt>
                  {label}
                  {attention ? <i className="attention-dot" aria-hidden="true" /> : null}
                </dt>
                <dd>{value}</dd>
                <dd>{caption}</dd>
              </div>
            ))}
          </dl>
        </section>
      ) : null}
      {urgent.length ? (
        <section>
          <h4>
            {t('report.urgent')}
            <i className="attention-dot" aria-hidden="true" />
          </h4>
          <FindingItems items={urgent} first={1} />
        </section>
      ) : null}
      {others.length ? (
        <section>
          <h4>{t('report.otherFindings')}</h4>
          <FindingItems items={others} first={urgent.length + 1} />
        </section>
      ) : null}
      {charts.length ? (
        <section>
          <h4>{t('report.charts')}</h4>
          {charts.map((chart) => (
            <div className="report-item" key={chart.key}>
              <h5>{chart.title}</h5>
              {chart.caption ? <p>{chart.caption}</p> : null}
              {!isBarChart(chart) ? (
                <ReportFigure chart={chart} />
              ) : chart.type === 'rows' ? (
                <RowChart chart={chart} />
              ) : (
                <BarsChart chart={chart} />
              )}
            </div>
          ))}
        </section>
      ) : null}
      {notes.length ? (
        <section>
          <h4>{t('report.notes')}</h4>
          {notes.map(({ key, title, scope, text }) => (
            <div className="report-item" key={key}>
              <h5 translate="no">{title}</h5>
              <p className="report-scope">{scope}</p>
              {text ? <p translate="no">{text}</p> : null}
            </div>
          ))}
        </section>
      ) : null}
      {isEmpty(content) ? <p className="report-blank">{t('report.empty')}</p> : null}
    </article>
  )
}

/** Sıra numarası bölümler arasında sürer, önemli olan baştadır. */
function FindingItems({ items, first }: { items: ReportFinding[]; first: number }) {
  return items.map(({ key, title, text }, index) => (
    <div className="report-item report-finding" key={key}>
      <span className="report-number" aria-hidden="true">
        {first + index}
      </span>
      <div>
        <h5>{title}</h5>
        <p>{text}</p>
      </div>
    </div>
  ))
}

function BarsChart({ chart }: { chart: BarChart }) {
  const { t } = useI18n()
  const { title, bars, edges, adjacent } = chart
  const peak = peakIndex(chart)
  const step = labelStep(chart)
  const list = bars.map(({ written }) => written).join(', ')
  return (
    <div role="img" aria-label={t('report.chartValues', { title, list })}>
      <div className="report-bars" data-adjacent={adjacent}>
        {bars.map(({ count, written }, index) => (
          <div key={index}>
            {isNumbered(chart, index) ? <strong>{written}</strong> : null}
            <i
              data-peak={index === peak}
              style={{ height: `${(80 * count) / bars[peak].count}%` }}
            />
          </div>
        ))}
      </div>
      <div className="report-ticks" data-edges={Boolean(edges)}>
        {edges
          ? edges.map((edge, index) => <span key={index}>{edge}</span>)
          : bars.map(({ label }, index) => <span key={index}>{index % step ? null : label}</span>)}
      </div>
    </div>
  )
}

function RowChart({ chart }: { chart: BarChart }) {
  const { bars } = chart
  const peak = bars[peakIndex(chart)].count
  return (
    <ul className="report-rows">
      {bars.map(({ label, count, written, rest }) => (
        <li key={label} data-rest={rest}>
          <span translate="no">{label}</span>
          <div className="report-track">
            <i style={{ width: `${(100 * count) / peak}%` }} />
          </div>
          <strong>{written}</strong>
        </li>
      ))}
    </ul>
  )
}
