import { useMemo } from 'react'
import { summarizeRepeats } from '../../engine/evidence'
import { findingKey, type FindingOf } from '../../engine/findings'
import type { Dataset } from '../../engine/types'
import { useI18n } from '../../i18n'
import { repeatAdvice } from './findingAdvice'
import { EvidenceTable, ExcelNote, FindingCard, type Marking } from './FindingCard'
import { listText, repeatEffect, repeatTitle } from './findingText'

const shownCopies = 5

/** Tekrarların tamamı tek kartta: ilk satır ve ondan sonraki kopyaları. */
export function RepeatedRows({
  dataset,
  items,
  ...marking
}: Marking & { dataset: Dataset; items: FindingOf<'repeat'>[] }) {
  const i18n = useI18n()
  const { t, formatNumber } = i18n
  const summary = useMemo(() => summarizeRepeats(dataset, items), [dataset, items])
  const { groups, idColumn, extra } = summary
  const title = repeatTitle(i18n, summary)
  const detail = t('findings.repeatedDetail')
  const inflated = repeatEffect(i18n, dataset, summary)
  const header = [t('findings.firstRow'), t('findings.copies')]
  if (idColumn !== null) header.unshift(dataset.columns[idColumn].name)
  const id = (row: number) => (idColumn === null ? [] : [dataset.rows[row][idColumn].trim() || '—'])
  return (
    <FindingCard
      id={findingKey(items[0])}
      title={title}
      detail={detail}
      effect={[
        inflated && inflated + '.',
        t('advice.repeatRemaining', { count: dataset.rows.length - extra }),
      ]
        .filter(Boolean)
        .join(' ')}
      advice={repeatAdvice(i18n, dataset, summary)}
      list={() =>
        listText(
          [title, detail],
          header,
          groups.flatMap(({ first, copies }) =>
            copies.map((row) => [...id(first), first + 1, row + 1]),
          ),
        )
      }
      {...marking}
    >
      <EvidenceTable
        label={title}
        header={header}
        items={groups}
        cells={({ first, copies }) => [
          ...id(first),
          formatNumber(first + 1),
          copies
            .slice(0, shownCopies)
            .map((row) => formatNumber(row + 1))
            .join(', ') + (copies.length > shownCopies ? '…' : ''),
        ]}
      />
      <ExcelNote />
    </FindingCard>
  )
}
