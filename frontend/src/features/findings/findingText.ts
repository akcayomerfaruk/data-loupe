import type { DateCell, SpellingDifference } from '../../engine/consistency'
import { shortNumber } from '../../components/charts/barLabels'
import { summarizeRepeats, type RepeatSummary } from '../../engine/evidence'
import type { Finding, FindingsReport } from '../../engine/findings'
import type { Dataset } from '../../engine/types'
import type { I18n } from '../../i18n'

/** "12 satır iki kez yazılmış" */
export function repeatTitle({ t }: I18n, { groups }: RepeatSummary) {
  const twice = groups.every(({ copies }) => copies.length === 1)
  return t(twice ? 'findings.repeatedTwice' : 'findings.repeatedOften', { count: groups.length })
}

/** Tekrarların toplamı en çok bozduğu sütun. Sayısal sütun etkilenmiyorsa boştur. */
export function repeatEffect(i18n: I18n, dataset: Dataset, { inflated }: RepeatSummary) {
  if (!inflated) return ''
  return i18n.t('findings.inflated', {
    name: dataset.columns[inflated.column].name,
    amount: shortNumber(i18n, inflated.amount),
  })
}

/** Bulgunun kart dışında, tek başına okunan hâli. */
export function headline(i18n: I18n, dataset: Dataset, report: FindingsReport, finding: Finding) {
  if (finding.type !== 'repeat')
    return {
      title: findingTitle(i18n, dataset, finding),
      detail: findingDetail(i18n, dataset, finding),
    }
  const summary = summarizeRepeats(dataset, report.repeat)
  return {
    title: repeatTitle(i18n, summary),
    detail: repeatEffect(i18n, dataset, summary) || i18n.t('findings.repeatedDetail'),
  }
}

export function findingTitle({ t }: I18n, dataset: Dataset, finding: Finding) {
  if (finding.type === 'repeat')
    return t('findings.recordTitle', { row: String(finding.rows[0] + 1) })
  const names = finding.columns.map((index) => dataset.columns[index].name)
  if (names.length < 2) return names[0]
  return t('findings.nameList', {
    list: names.slice(0, -1).join(', '),
    last: names[names.length - 1],
  })
}

export function dateProblem({ t, formatDate }: I18n, cell: DateCell) {
  switch (cell.problem) {
    case 'day': {
      const month = formatDate(new Date(Date.UTC(2024, cell.month - 1)), 'monthName')
      return t('dateProblems.day', { month, day: cell.day })
    }
    case 'month':
      return t('dateProblems.month', { month: cell.month })
    case 'format':
      return t('dateProblems.format', { expected: cell.expected })
    default:
      return t(`dateProblems.${cell.problem}`)
  }
}

export function differenceList({ t }: I18n, differences: SpellingDifference[]) {
  return differences.map((key) => t(`differences.${key}`)).join(', ')
}

/** Kart başlığının altındaki kısa açıklama. */
export function findingDetail(
  { t, formatPercent, formatShare }: I18n,
  dataset: Dataset,
  finding: Finding,
) {
  const total = dataset.rows.length
  switch (finding.type) {
    case 'inconsistent': {
      const count = finding.rows.length
      if (finding.reason === 'dates') return t('details.dates', { count })
      const { groups } = finding
      return groups.length === 1
        ? t('details.spellingOne', { count: groups[0].variants.length })
        : t('details.spelling', { count, groups: groups.length })
    }
    case 'missing': {
      const { count, markers, markerCount } = finding
      const list = markers.map(({ value }) => value).join(', ')
      const percent = formatPercent(count || markerCount, total)
      if (!count) return t('details.markers', { count: markerCount, list, percent })
      if (!markerCount) return t('details.missing', { count, percent })
      return t('details.missingWithMarkers', { count, percent, markers: markerCount, list })
    }
    case 'repeat':
      return t('details.repeat', { count: finding.extra })
    case 'constant': {
      if (finding.value === null) return t('findings.empty')
      return t(finding.count === total ? 'details.constant' : 'details.constantFilled')
    }
    case 'outlier': {
      const { count, columns } = finding
      const { present } = dataset.columns[columns[0]]
      return t(present === total ? 'details.outlier' : 'details.outlierFilled', {
        count,
        share: formatShare(count, present),
      })
    }
    case 'equal':
      return t('details.equal', { count: finding.count })
  }
}

/** Panoya ve paylaşıma giden metin. Hesap tablosuna yapıştırınca sütunlara ayrılır. */
export function listText(heading: string[], header: string[], rows: (string | number)[][]) {
  const cell = (value: string | number) => String(value).replace(/\s+/g, ' ')
  const lines = [header, ...rows].map((row) => row.map(cell).join('\t'))
  return [heading.join(' · '), ...lines].join('\n')
}
