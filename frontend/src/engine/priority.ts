import { findingKey, type Check, type Finding, type FindingsReport } from './findings'
import type { FindingMark } from './types'

/**
 * Önce bakılması gerekenler başta durur: sonucu doğrudan bozanlar (tekrar, farklı yazım, boşluk),
 * sonra araştırılacaklar, en sonda bilgi verenler. Genel bakış, bulgular ve rapor bu sırayı kullanır.
 */
const urgency = ['repeat', 'inconsistent', 'empty', 'missing', 'outlier', 'constant', 'equal']

const urgencyOf = (finding: Finding) =>
  urgency.indexOf(finding.type === 'constant' && finding.value === null ? 'empty' : finding.type)

/** Ekrandaki kartlar. Tekrarların tamamı tek kart olduğu için bir bulgu sayılır. */
export function listFindings(report: FindingsReport): Finding[] {
  const { repeat, ...others } = report
  return [...repeat.slice(0, 1), ...Object.values(others).flat()]
}

/**
 * Bulguları önem sırasına koyar. Tek bir kontrol listeyi doldurmasın diye önce her türün en büyük
 * bulgusu gelir, kalanlar aynı sırayla arkasından.
 */
export function rankFindings(report: FindingsReport): Finding[] {
  const turns = new Map<number, number>()
  return listFindings(report)
    .map((finding) => {
      const group = urgencyOf(finding)
      const turn = turns.get(group) ?? 0
      turns.set(group, turn + 1)
      return { finding, group, turn }
    })
    .sort((a, b) => a.turn - b.turn || a.group - b.group)
    .map(({ finding }) => finding)
}

export interface FindingProgress {
  total: number
  /** Kullanıcının karar verdikleri. */
  handled: number
}

export function findingProgress(
  findings: Finding[],
  marks: Record<string, FindingMark>,
): FindingProgress {
  return {
    total: findings.length,
    handled: findings.filter((finding) => marks[findingKey(finding)]).length,
  }
}

/** Kullanıcının henüz karar vermediği bulguların sayısı. */
export function openFindings(report: FindingsReport, marks: Record<string, FindingMark> = {}) {
  const { total, handled } = findingProgress(listFindings(report), marks)
  return total - handled
}

/** Bir kontrolün ekrandaki kartları. */
export function cardsOf(report: FindingsReport, check: Check): Finding[] {
  return check === 'repeat' ? report.repeat.slice(0, 1) : report[check]
}

/** Hangi sütunda hangi kontrollerin bulgusu var? "Sorun değil" denenler katılmaz. */
export function checksByColumn(report: FindingsReport, marks: Record<string, FindingMark>) {
  const result = new Map<number, Check[]>()
  for (const finding of listFindings(report)) {
    if (marks[findingKey(finding)] === 'fine') continue
    for (const column of finding.columns) {
      const found = result.get(column) ?? []
      if (!found.includes(finding.type)) result.set(column, [...found, finding.type])
    }
  }
  return result
}
