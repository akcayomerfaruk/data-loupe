import { shortNumber } from '../../components/charts/barLabels'
import { summarizeRepeats } from '../../engine/evidence'
import type { Check, Finding, FindingOf, ValueCount } from '../../engine/findings'
import type { Dataset } from '../../engine/types'
import type { I18n } from '../../i18n'

const shownFindings = 6
const shownValues = 3
const maximumValueLength = 60

function shorten(value: string) {
  const letters = Array.from(value.replace(/\s+/g, ' '))
  if (letters.length <= maximumValueLength) return letters.join('')
  return letters.slice(0, maximumValueLength).join('').trimEnd() + '…'
}

const listOf = (values: string[]) =>
  values.slice(0, shownValues).join(', ') + (values.length > shownValues ? '…' : '')

/** Bir kontrolün bulgularını raporda okunacak kısa cümlelere çevirir. */
export function findingSentences(i18n: I18n, dataset: Dataset, check: Check, items: Finding[]) {
  const { t, formatNumber } = i18n
  const name = (index: number) => dataset.columns[index].name
  const of = <Type extends Check>(type: Type) =>
    items.filter((item): item is FindingOf<Type> => item.type === type)
  const nameList = (columns: number[]) =>
    t('findings.nameList', {
      list: columns.slice(0, -1).map(name).join(', '),
      last: name(columns[columns.length - 1]),
    })
  const quote = (value: string) => t('report.quoted', { value: shorten(value) })
  const counted = (index: number, count: number) =>
    t('report.item', { name: name(index), number: formatNumber(count) })
  const rest = (count: number) =>
    count > shownFindings ? [t('report.sentences.more', { count: count - shownFindings })] : []
  const join = (sentences: string[], count = items.length) =>
    [...sentences, ...rest(count)].join(' ')

  switch (check) {
    case 'inconsistent':
      return join(
        of(check)
          .slice(0, shownFindings)
          .flatMap((item) => {
            const column = name(item.columns[0])
            if (item.reason === 'dates')
              return t('report.sentences.dates', {
                name: column,
                count: item.cells.length,
                list: listOf([...new Set(item.cells.map(({ value }) => shorten(value)))]),
              })
            const [group, ...others] = item.groups
            const [main, ...variants] = group.variants
            const total = variants.reduce((sum, { count }) => sum + count, 0)
            const sentence = t('report.sentences.spelling', {
              name: column,
              value: shorten(main.value),
              count: total,
              list: listOf(variants.map(({ value }) => quote(value))),
            })
            if (!others.length) return sentence
            return [
              sentence,
              t('report.sentences.moreSpellings', { name: column, count: others.length }),
            ]
          }),
      )
    case 'missing': {
      const shown = of(check).slice(0, shownFindings)
      const blank = shown.filter(({ count }) => count)
      const markerList = (markers: ValueCount[]) =>
        listOf(markers.map(({ value }) => shorten(value)))
      const sentences = shown
        .filter(({ markerCount }) => markerCount)
        .map(({ columns: [column], markers, markerCount }) =>
          t('report.sentences.markers', {
            name: name(column),
            count: markerCount,
            list: markerList(markers),
          }),
        )
      if (blank.length)
        sentences.unshift(
          t('report.sentences.missing', {
            list: blank.map(({ columns: [column], count }) => counted(column, count)).join(', '),
          }),
        )
      return join(sentences)
    }
    case 'repeat': {
      const { groups, extra, tailStart, inflated } = summarizeRepeats(dataset, of(check))
      const twice = groups.every(({ copies }) => copies.length === 1)
      const sentences = [
        t(twice ? 'findings.repeatedTwice' : 'findings.repeatedOften', { count: groups.length }) +
          '.',
      ]
      if (tailStart !== null && extra > 1) sentences.push(t('report.sentences.repeatTail'))
      if (inflated)
        sentences.push(
          t('report.sentences.repeatInflated', {
            name: name(inflated.column),
            amount: shortNumber(i18n, inflated.amount),
          }),
        )
      return sentences.join(' ')
    }
    case 'constant': {
      const shown = of(check).slice(0, shownFindings)
      const empty = shown.filter(({ value }) => value === null)
      const sentences = shown.flatMap(({ columns: [column], value, count }) =>
        value === null
          ? []
          : t(
              count === dataset.rows.length
                ? 'report.sentences.constant'
                : 'report.sentences.constantFilled',
              { name: name(column), value: shorten(value.trim()) },
            ),
      )
      if (empty.length)
        sentences.unshift(
          t('report.sentences.empty', {
            list: empty.map(({ columns: [column] }) => name(column)).join(', '),
          }),
        )
      return join(sentences)
    }
    case 'outlier':
      return join([
        t('report.sentences.outlier', {
          list: of(check)
            .slice(0, shownFindings)
            .map(({ columns: [column], count }) => counted(column, count))
            .join(', '),
        }),
      ])
    case 'equal':
      return join(
        of(check)
          .slice(0, shownFindings)
          .map(({ columns, count }) =>
            t('report.sentences.equal', { list: nameList(columns), count }),
          ),
      )
  }
}
