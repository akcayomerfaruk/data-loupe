import { useMemo } from 'react'
import { findingKey, type FindingOf } from '../../engine/findings'
import { ShortList } from '../../components/ShortList'
import type { Dataset } from '../../engine/types'
import { useI18n, type I18n } from '../../i18n'
import { markDifference } from './difference'
import { advice } from './findingAdvice'
import { EvidenceTable, ExcelNote, FindingCard, type Marking } from './FindingCard'
import { dateProblem, findingDetail, findingTitle, listText } from './findingText'

/** Baştaki veya sondaki boşluk ancak tırnak içinde görünür. */
const visible = (value: string) => (value === value.trim() ? value : `'${value}'`)

type Inconsistent = FindingOf<'inconsistent'>
type SpellingGroups = Extract<Inconsistent, { reason: 'spelling' }>['groups']

function spellingRows(dataset: Dataset, item: Inconsistent) {
  const rows = new Map<string, number[]>()
  for (const row of item.rows) {
    const value = dataset.rows[row][item.columns[0]]
    const known = rows.get(value)
    if (known) known.push(row)
    else rows.set(value, [row])
  }
  return rows
}

function copiedList(i18n: I18n, dataset: Dataset, item: Inconsistent) {
  const { t } = i18n
  const heading = [findingTitle(i18n, dataset, item), findingDetail(i18n, dataset, item)]
  if (item.reason === 'dates')
    return listText(
      heading,
      [t('findings.row'), t('findings.value'), t('findings.reason')],
      item.cells.map((cell) => [cell.row + 1, cell.value, dateProblem(i18n, cell)]),
    )
  const usual = new Map(
    item.groups.flatMap(({ variants: [main, ...others] }) =>
      others.map(({ value }) => [value, main.value]),
    ),
  )
  return listText(
    heading,
    [t('findings.row'), t('findings.value'), t('findings.usual')],
    item.rows.map((row) => {
      const value = dataset.rows[row][item.columns[0]]
      return [row + 1, visible(value), visible(usual.get(value) ?? '')]
    }),
  )
}

/** Uymayan tarihleri nedenleriyle, farklı yazımları kayıt sayılarıyla gösterir. */
export function InconsistentValues({
  dataset,
  item,
  ...marking
}: Marking & { dataset: Dataset; item: Inconsistent }) {
  const i18n = useI18n()
  const { t, formatNumber } = i18n
  const title = findingTitle(i18n, dataset, item)
  const rows = useMemo(() => spellingRows(dataset, item), [dataset, item])
  return (
    <FindingCard
      id={findingKey(item)}
      title={title}
      detail={findingDetail(i18n, dataset, item)}
      advice={advice(i18n, dataset, item)}
      list={() => copiedList(i18n, dataset, item)}
      {...marking}
    >
      {item.reason === 'dates' ? (
        <EvidenceTable
          label={title}
          header={[t('findings.row'), t('findings.value'), t('findings.reason')]}
          items={item.cells}
          cells={(cell) => [
            formatNumber(cell.row + 1),
            <mark translate="no">{cell.value}</mark>,
            dateProblem(i18n, cell),
          ]}
        />
      ) : (
        <Spellings label={title} groups={item.groups} rows={rows} />
      )}
      <ExcelNote />
    </FindingCard>
  )
}

const shownGroups = 5
const shownRows = 3

/** Yazımlar kayıt sayılarıyla. Yaygın yazımdan ayrılan harfler işaretlidir. */
function Spellings({
  label,
  groups,
  rows,
}: {
  label: string
  groups: SpellingGroups
  rows: Map<string, number[]>
}) {
  const { t, formatNumber } = useI18n()
  const place = (value: string, count: number) => {
    const found = rows.get(value)
    const records = t('common.records', { count })
    if (!found) return records
    const numbers = found.slice(0, shownRows).map((row) => formatNumber(row + 1))
    return t(found.length === 1 ? 'findings.atRow' : 'findings.atRows', {
      records,
      rows: numbers.join(', ') + (found.length > shownRows ? '…' : ''),
    })
  }
  return (
    <ShortList
      className="spellings"
      count={groups.length}
      short={shownGroups}
      label={label}
      rest={(count) => t('common.restCopied', { count })}
    >
      {(limit) =>
        groups.slice(0, limit).map(({ variants }) => (
          <ul className="value-bars" key={variants[0].value}>
            {variants.map(({ value, count }, index) => (
              <li key={value}>
                <div>
                  <strong translate="no">
                    {index
                      ? markDifference(visible(value), visible(variants[0].value)).map(
                          ({ text, different }, part) =>
                            different ? <mark key={part}>{text}</mark> : text,
                        )
                      : visible(value)}
                  </strong>
                  <span>{place(value, count)}</span>
                </div>
                <div className="value-track" aria-hidden="true">
                  <i
                    data-tone={index ? 'outlier' : 'usual'}
                    style={{ width: `${(100 * count) / variants[0].count}%` }}
                  />
                </div>
              </li>
            ))}
          </ul>
        ))
      }
    </ShortList>
  )
}
