import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { AlertCircle, ChevronDown, Download, LoaderCircle, LockKeyhole, Share } from 'lucide-react'
import type { FindingsReport } from '../../engine/findings'
import type { Dataset, FindingMark } from '../../engine/types'
import { useI18n, type Message, type MessageKey } from '../../i18n'
import { canShareFile, saveFile, shareFile } from '../../platform/share'
import { reportCharts } from './reportCharts'
import {
  isEmpty,
  reportFileName,
  reportFindings,
  reportMetrics,
  type ReportContent,
  type ReportNote,
} from './reportContent'
import { ReportPreview } from './ReportPreview'
import './report.css'

const pdfType = 'application/pdf'
const loadPdf = () => import('./reportPdf')

interface Choice {
  key: string
  title: string
  selected: boolean
  mark?: string
}

export function DatasetReport({
  dataset,
  findings,
  findingsFailed,
  onRetry,
  marks,
  notes,
  heading,
  onNotify,
}: {
  dataset: Dataset
  /** Hesap sürerken veya yapılamadığında yoktur. */
  findings?: FindingsReport
  findingsFailed: boolean
  onRetry: () => void
  marks: Record<string, FindingMark>
  notes: Omit<ReportNote, 'selected'>[]
  heading: ReactNode
  onNotify: (message: Message) => void
}) {
  const i18n = useI18n()
  const { t, formatTimestamp } = i18n
  const [today] = useState(() => Date.now())
  const [shareable] = useState(() => canShareFile(pdfType))
  // Yalnızca kullanıcının değiştirdikleri tutulur, sonradan gelen bulgular kendi seçimiyle gelir.
  const [changed, setChanged] = useState<Record<string, boolean>>({})
  const [working, setWorking] = useState(false)
  const [status, setStatus] = useState<MessageKey | null>(null)

  // Paylaşım menüsü dokunuştan kısa süre sonra açılmak zorundadır, bu yüzden araç önceden iner.
  useEffect(() => {
    loadPdf()
      .then(({ loadFonts }) => loadFonts())
      .catch(() => {}) // Düğmeye basınca yeniden denenir ve hata orada yazılır.
  }, [])

  const metrics = useMemo(() => reportMetrics(i18n, dataset), [i18n, dataset])
  const charts = useMemo(() => reportCharts(i18n, dataset), [i18n, dataset])
  const checks = useMemo(
    () => (findings ? reportFindings(i18n, dataset, findings, marks) : []),
    [i18n, dataset, findings, marks],
  )
  const noteItems = useMemo(() => notes.map((note) => ({ ...note, selected: true })), [notes])

  const isSelected = ({ key, selected }: Pick<Choice, 'key' | 'selected'>) =>
    changed[key] ?? selected
  const summary: Choice = { key: 'summary', title: t('report.summary'), selected: true }
  const content: ReportContent = {
    name: dataset.name,
    subtitle: t('report.subtitle', { date: formatTimestamp(today, 'long') }),
    metrics: isSelected(summary) ? metrics : [],
    findings: checks.filter(isSelected),
    charts: charts.filter(isSelected),
    notes: noteItems.filter(isSelected),
  }
  const waiting = !findings && !findingsFailed
  const blank = isEmpty(content)

  function select(choices: Choice[], selected: boolean) {
    setChanged({ ...changed, ...Object.fromEntries(choices.map(({ key }) => [key, selected])) })
    setStatus(null)
  }

  async function finish(action: 'save' | 'share') {
    if (working) return
    if (waiting) return setStatus('report.waiting')
    if (blank) return setStatus('report.emptyAction')
    setWorking(true)
    setStatus('report.preparing')
    try {
      const { createReportPdf } = await loadPdf()
      const blob = await createReportPdf(content, i18n)
      const file = new File([blob], reportFileName(i18n, dataset.name), { type: pdfType })
      if (action === 'save') {
        saveFile(file)
        setStatus(null)
        onNotify({ key: 'report.saved' })
      } else setStatus((await shareFile(file)) ? null : 'report.shareFailed')
    } catch {
      setStatus('report.failed')
    } finally {
      setWorking(false)
    }
  }

  const group = (title: string, items: Choice[], empty: string) => (
    <ChoiceGroup
      title={title}
      items={items.map((item) => ({ ...item, selected: isSelected(item) }))}
      empty={empty}
      onSelect={select}
    />
  )
  const inactive = blank || working

  return (
    <>
      <div className="page-title report-title">
        {heading}
        <div className="report-buttons" data-disabled={inactive}>
          {shareable ? (
            <button
              type="button"
              className="secondary-button"
              aria-disabled={inactive}
              onClick={() => void finish('share')}
            >
              <Share size={18} aria-hidden="true" />
              {t('report.share')}
            </button>
          ) : null}
          <button
            type="button"
            className="primary-button"
            aria-disabled={inactive}
            onClick={() => void finish('save')}
          >
            {working ? (
              <LoaderCircle className="report-working" size={18} aria-hidden="true" />
            ) : (
              <Download size={18} aria-hidden="true" />
            )}
            {t('report.save')}
          </button>
        </div>
      </div>
      {/* Hazırlanırken düğmenin simgesi döner. Yazı görünseydi sayfa aşağı kayardı. */}
      <p className={working ? 'sr-only' : 'report-status'} role="status">
        {status ? t(status) : null}
      </p>
      <div className="detail-layout report-layout">
        <section className="panel report-choices" aria-labelledby="report-contents">
          <h2 id="report-contents">{t('report.contents')}</h2>
          <p>{t('report.contentsText')}</p>
          <label className="report-option report-summary">
            <input
              type="checkbox"
              checked={isSelected(summary)}
              onChange={() => select([summary], !isSelected(summary))}
            />
            <strong>{summary.title}</strong>
          </label>
          {findingsFailed ? (
            <div className="report-problem" role="alert">
              <AlertCircle size={18} aria-hidden="true" />
              <span>{t('findings.failed')}</span>
              <button type="button" className="secondary-button" onClick={onRetry}>
                {t('common.retry')}
              </button>
            </div>
          ) : (
            group(
              t('report.findings'),
              checks,
              t(waiting ? 'findings.loading' : 'report.noFindings'),
            )
          )}
          {group(t('report.charts'), charts, t('report.noCharts'))}
          {group(t('report.notes'), noteItems, t('report.noNotes'))}
          <p className="report-privacy">
            <LockKeyhole size={18} aria-hidden="true" />
            <span>{t('report.privacy')}</span>
          </p>
        </section>
        <section className="report-preview" aria-labelledby="report-preview">
          <h2 id="report-preview" className="sr-only">
            {t('report.preview')}
          </h2>
          <ReportPreview content={content} />
        </section>
      </div>
    </>
  )
}

/** Bölümün anahtarı hepsini birden seçer, içindekiler istenince açılır. */
function ChoiceGroup({
  title,
  items,
  empty,
  onSelect,
}: {
  title: string
  items: Choice[]
  /** Seçilecek bir şey yoksa yazılan açıklama. */
  empty: string
  onSelect: (items: Choice[], selected: boolean) => void
}) {
  const { t, formatNumber } = useI18n()
  const all = useRef<HTMLInputElement>(null)
  const chosen = items.filter(({ selected }) => selected).length
  const partial = chosen > 0 && chosen < items.length
  useEffect(() => {
    // Yarım seçim HTML ile verilemez.
    if (all.current) all.current.indeterminate = partial
  }, [partial])
  if (!items.length)
    return (
      <div className="report-group report-group-title">
        <strong>{title}</strong>
        <span>{empty}</span>
      </div>
    )
  return (
    <fieldset className="report-group">
      <legend className="sr-only">{title}</legend>
      <label>
        <input
          ref={all}
          type="checkbox"
          aria-label={t('report.selectAll', { name: title })}
          checked={chosen === items.length}
          onChange={() => onSelect(items, chosen < items.length)}
        />
      </label>
      <details>
        <summary className="report-group-title">
          <strong>{title}</strong>
          <span>{`${formatNumber(chosen)}/${formatNumber(items.length)}`}</span>
          <ChevronDown size={18} aria-hidden="true" />
        </summary>
        {items.map((item) => (
          <label className="report-option" key={item.key}>
            <input
              type="checkbox"
              checked={item.selected}
              onChange={() => onSelect([item], !item.selected)}
            />
            <span>{item.title}</span>
            {item.mark ? <small>{item.mark}</small> : null}
          </label>
        ))}
      </details>
    </fieldset>
  )
}
