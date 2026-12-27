import { findingKey, type FindingsReport } from '../../engine/findings'
import { rankFindings } from '../../engine/priority'
import type { Dataset, FindingMark } from '../../engine/types'
import { datasetMetrics } from '../../components/datasetMetrics'
import type { I18n } from '../../i18n'
import { findingSentences } from './findingSentences'
import type { ReportChart } from './reportCharts'

/** Seçim listesindeki satır ve rapordaki karşılığı. `selected`, baştaki seçimdir. */
interface ReportItem {
  key: string
  title: string
  selected: boolean
}
export interface ReportFinding extends ReportItem {
  /** Kullanıcının verdiği karar. Yalnızca seçim listesinde görünür. */
  mark: string
  text: string
}
export interface ReportNote extends ReportItem {
  /** Notun ilgili olduğu yer. */
  scope: string
  text: string
}

export interface ReportMetric {
  label: string
  value: string
  caption: string
  /** Bakılması gereken bir sayıysa yanında nokta durur. */
  attention: boolean
}

export interface ReportContent {
  name: string
  subtitle: string
  /** Seçilmediyse boştur. */
  metrics: ReportMetric[]
  findings: ReportFinding[]
  charts: ReportChart[]
  notes: ReportNote[]
}

export const isEmpty = ({ metrics, findings, charts, notes }: ReportContent) =>
  !metrics.length && !findings.length && !charts.length && !notes.length

/**
 * Bulgu olan kontroller. "Sorun değil" denen bulgular metne girmez. Kontrolün bütün bulguları
 * böyleyse baştan seçili gelmez, kullanıcı seçerse hepsi yazılır. Önemli olanlar baştadır.
 */
export function reportFindings(
  i18n: I18n,
  dataset: Dataset,
  report: FindingsReport,
  marks: Record<string, FindingMark>,
): ReportFinding[] {
  const { t } = i18n
  const found = [...new Set(rankFindings(report).map(({ type }) => type))]
  return found.map((check): ReportFinding => {
    const items = report[check]
    const markOf = (item: (typeof items)[number]) => marks[findingKey(item)]
    const relevant = items.filter((item) => markOf(item) !== 'fine')
    const excluded = items.length - relevant.length
    const allFine = !relevant.length
    let mark = ''
    if (allFine) mark = t('marks.fine')
    else if (excluded) mark = t('report.excluded', { count: excluded })
    else if (items.every((item) => markOf(item) === 'reviewed')) mark = t('marks.reviewed')
    return {
      key: 'finding:' + check,
      title: t(`checks.${check}.title`),
      mark,
      selected: !allFine,
      text: findingSentences(i18n, dataset, check, allFine ? items : relevant),
    }
  })
}

/** "Önce bakılmalı" kutusuna giren bulgu sayısı. Ekran ve PDF aynı ayrımı kullanır. */
const urgentFindings = 3

export function splitFindings(findings: ReportFinding[]) {
  // Birkaç bulguyu ikiye ayırmak okumayı kolaylaştırmaz.
  if (findings.length <= urgentFindings) return { urgent: findings, others: [] }
  return { urgent: findings.slice(0, urgentFindings), others: findings.slice(urgentFindings) }
}

export function reportMetrics(i18n: I18n, dataset: Dataset): ReportMetric[] {
  const { formatNumber } = i18n
  return datasetMetrics(i18n, dataset).map(({ label, value, caption, check }) => ({
    label,
    value: formatNumber(value),
    caption,
    attention: Boolean(check && value),
  }))
}

/** `satislar.csv` → `satislar_rapor.pdf` */
export function reportFileName({ t }: I18n, name: string) {
  const base = Array.from(name.replace(/\.(csv|tsv|txt|xlsx|xlsm)$/i, ''), (letter) =>
    letter < ' ' || '\\/:*?"<>|'.includes(letter) ? '_' : letter,
  )
  return t('report.fileName', { name: base.slice(0, 100).join('').trim() || t('app.name') })
}
