import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { AlertCircle, ChevronDown, Download, LoaderCircle, LockKeyhole, Share } from 'lucide-react'
import type { FindingsReport } from '../../engine/findings'
import type { Dataset, FindingMark, ReportChartReference, ReportSettings } from '../../engine/types'
import { useI18n, type Message, type MessageKey } from '../../i18n'
import { canShareFile, saveFile, shareFile } from '../../platform/share'
import { ColumnChartChoices } from './ColumnChartChoices'
import { addedCharts, chartKey, reportCharts, type ReportChart } from './reportCharts'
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
const chartPrefix = 'chart:'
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
  settings,
  onSettings,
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
  /** Grafik seçimleri bu dosya için hatırlanır. */
  settings?: ReportSettings
  onSettings: (settings: ReportSettings) => void
  heading: ReactNode
  onNotify: (message: Message) => void
}) {
  const i18n = useI18n()
  const { t, formatNumber, formatTimestamp } = i18n
  const [today] = useState(() => Date.now())
  const [shareable] = useState(() => canShareFile(pdfType))
  // Yalnızca kullanıcının değiştirdikleri tutulur, sonradan gelen bulgular kendi seçimiyle gelir.
  const [changed, setChanged] = useState<Record<string, boolean>>(settings?.choices ?? {})
  const [added, setAdded] = useState<ReportChartReference[]>(settings?.added ?? [])
  /** Bölüm kapatılınca açılışta geri gelecek seçimler. */
  const [paused, setPaused] = useState<ReportSettings | null>(null)
  const [working, setWorking] = useState(false)
  const [status, setStatus] = useState<MessageKey | null>(null)

  // Paylaşım menüsü dokunuştan kısa süre sonra açılmak zorundadır, bu yüzden araç önceden iner.
  useEffect(() => {
    loadPdf()
      .then(({ loadFonts }) => loadFonts())
      .catch(() => {}) // Düğmeye basınca yeniden denenir ve hata orada yazılır.
  }, [])

  const metrics = useMemo(() => reportMetrics(i18n, dataset), [i18n, dataset])
  const automatic = useMemo(() => reportCharts(i18n, dataset), [i18n, dataset])
  const extra = useMemo(() => {
    // Sütun türü değişince eklenen grafik kendiliğinden de gelebilir, iki kez yazılmaz.
    const keys = new Set(automatic.map(({ key }) => key))
    return addedCharts(i18n, dataset, added).filter(({ key }) => !keys.has(key))
  }, [i18n, dataset, added, automatic])
  // Kâğıttaki sıra, soldaki sütunların sırasıdır.
  const charts = [...automatic, ...extra].sort(
    (a: ReportChart, b: ReportChart) => a.reference.column - b.reference.column,
  )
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

  /** Bulgu ve not seçimleri hatırlanmaz, onlar her açılışta güncel duruma göre gelir. */
  function changeCharts({ added, choices }: ReportSettings) {
    const others = Object.entries(changed).filter(([key]) => !key.startsWith(chartPrefix))
    setAdded(added)
    setChanged({ ...Object.fromEntries(others), ...choices })
    setStatus(null)
    onSettings({ added, choices })
  }

  const chartSettings = (): ReportSettings => ({
    added,
    choices: Object.fromEntries(
      Object.entries(changed).filter(([key]) => key.startsWith(chartPrefix)),
    ),
  })

  function toggleChart(reference: ReportChartReference, selected: boolean) {
    const key = chartKey(reference)
    const { choices } = chartSettings()
    delete choices[key]
    // Sütunun gruplu grafiği tektir, yeni grup eskisinin yerini alır.
    const others = added.filter(
      ({ column, id }) => column !== reference.column || id !== reference.id,
    )
    if (automatic.some((chart) => chart.key === key))
      changeCharts({ added: others, choices: { ...choices, [key]: selected } })
    else changeCharts({ added: selected ? [...others, reference] : others, choices })
  }

  function toggleCharts() {
    if (content.charts.length) {
      setPaused(chartSettings())
      const choices = Object.fromEntries(automatic.map(({ key }) => [key, false]))
      changeCharts({ added: [], choices })
    } else changeCharts(paused ?? { added: [], choices: {} })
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
          <Section
            title={t('report.charts')}
            empty={dataset.columns.some(({ present }) => present) ? null : t('report.noCharts')}
            count={formatNumber(content.charts.length)}
            checked={content.charts.length > 0}
            disabled={!content.charts.length && !automatic.length && !paused?.added.length}
            onToggle={toggleCharts}
          >
            <ColumnChartChoices
              dataset={dataset}
              selected={content.charts}
              onToggle={toggleChart}
            />
          </Section>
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

/** Bütün seçenekleri baştan belli olan bölüm. */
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
  const { formatNumber } = useI18n()
  const chosen = items.filter(({ selected }) => selected).length
  return (
    <Section
      title={title}
      empty={items.length ? null : empty}
      count={`${formatNumber(chosen)}/${formatNumber(items.length)}`}
      checked={chosen === items.length}
      partial={chosen > 0 && chosen < items.length}
      onToggle={() => onSelect(items, chosen < items.length)}
    >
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
    </Section>
  )
}

/** Bölümün anahtarı hepsini birden seçer, içindekiler istenince açılır. */
function Section({
  title,
  empty,
  count,
  checked,
  partial = false,
  disabled,
  onToggle,
  children,
}: {
  title: string
  /** Seçilecek bir şey yoksa yazılan açıklama. */
  empty: string | null
  count: string
  checked: boolean
  partial?: boolean
  disabled?: boolean
  onToggle: () => void
  children: ReactNode
}) {
  const { t } = useI18n()
  const all = useRef<HTMLInputElement>(null)
  useEffect(() => {
    // Yarım seçim HTML ile verilemez.
    if (all.current) all.current.indeterminate = partial
  }, [partial])
  if (empty)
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
          checked={checked}
          disabled={disabled}
          onChange={onToggle}
        />
      </label>
      <details>
        <summary className="report-group-title">
          <strong>{title}</strong>
          <span>{count}</span>
          <ChevronDown size={18} aria-hidden="true" />
        </summary>
        {children}
      </details>
    </fieldset>
  )
}
