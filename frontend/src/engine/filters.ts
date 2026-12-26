import { dateKey } from './dates'
import { foldSearch } from './text'
import { parseNumberInput, parseNumericValue } from './profile'
import type { ColumnKind, Dataset } from './types'

export type Operator =
  | 'equal'
  | 'different'
  | 'greater'
  | 'less'
  | 'min'
  | 'max'
  | 'between'
  | 'contains'
  | 'excludes'
  | 'starts'
  | 'ends'
  | 'oneOf'
  | 'noneOf'
  | 'missing'
  | 'present'
export interface Rule {
  column: number
  operator: Operator
  value: string
  end: string
  values: string[]
}
export interface Filters {
  mode: 'all' | 'any'
  rules: Rule[]
}

export function newRule(dataset: Dataset, column = 0): Rule {
  return {
    column,
    operator: dataset.columns[column].kind === 'empty' ? 'missing' : 'equal',
    value: '',
    end: '',
    values: [],
  }
}

export function operators(kind: ColumnKind): Operator[] {
  if (kind === 'empty') return ['missing', 'present']
  const result: Operator[] = ['equal', 'different']
  if (kind === 'date' || kind === 'number') result.push('greater', 'less', 'min', 'max', 'between')
  else if (kind === 'category') result.push('oneOf', 'noneOf')
  else {
    result.push('contains', 'excludes', 'starts', 'ends')
  }
  return [...result, 'missing', 'present']
}

export function ruleValue(rule: Rule) {
  if (rule.values.length) return rule.values.join(', ')
  return [rule.value, rule.end].filter(Boolean).join(' – ')
}

function comparable(kind: ColumnKind, text: string, parseNumber: (text: string) => number | null) {
  return kind === 'date' ? dateKey(text) : kind === 'number' ? parseNumber(text) : text
}

export type RuleError =
  | 'chooseOne'
  | 'chooseValue'
  | 'enterText'
  | 'enterDate'
  | 'enterNumber'
  | 'startDate'
  | 'endDate'
  | 'lowerLimit'
  | 'upperLimit'
  | 'datesReversed'
  | 'limitsReversed'

/** @param decimalComma Kullanıcının yazdığı sayılarda ondalık ayırıcı virgül mü? */
export function validate(dataset: Dataset, rule: Rule, decimalComma = true): RuleError | null {
  const { column, operator, value, end, values } = rule
  const kind = dataset.columns[column].kind
  const read = (text: string) =>
    comparable(kind, text.trim(), (item) => parseNumberInput(item, decimalComma))
  if (operator === 'missing' || operator === 'present') return null
  if (operator === 'oneOf' || operator === 'noneOf') return values.length ? null : 'chooseOne'
  const range = operator === 'between'
  const first = read(value)
  if (!value.trim() || first == null) {
    if (kind === 'date') return range ? 'startDate' : 'enterDate'
    if (kind === 'number') return range ? 'lowerLimit' : 'enterNumber'
    return operator === 'equal' || operator === 'different' ? 'chooseValue' : 'enterText'
  }
  if (range) {
    const last = read(end)
    if (!end.trim() || last == null) return kind === 'date' ? 'endDate' : 'upperLimit'
    if (first > last) return kind === 'date' ? 'datesReversed' : 'limitsReversed'
  }
  return null
}

function predicate(dataset: Dataset, rule: Rule, decimalComma: boolean) {
  const { column, operator, values } = rule
  const kind = dataset.columns[column].kind
  const typed = (text: string) => parseNumberInput(text, decimalComma)
  const stored = (text: string) => parseNumericValue(text, dataset.delimiter !== ',')
  const first = comparable(kind, rule.value.trim(), typed)
  const last = comparable(kind, rule.end.trim(), typed)
  const needle = foldSearch(rule.value.trim())
  const selected = new Set(values)
  return (row: string[]) => {
    const text = row[column].trim()
    if (operator === 'missing') return !text
    if (!text) return false
    if (operator === 'present') return true
    if (operator === 'oneOf') return selected.has(text)
    if (operator === 'noneOf') return !selected.has(text)
    const cell = comparable(kind, text, stored)
    if (cell == null || first == null) return false
    switch (operator) {
      case 'equal':
        return cell === first
      case 'different':
        return cell !== first
      case 'greater':
        return cell > first
      case 'less':
        return cell < first
      case 'min':
        return cell >= first
      case 'max':
        return cell <= first
      case 'between':
        return last != null && cell >= first && cell <= last
      case 'contains':
        return foldSearch(text).includes(needle)
      case 'excludes':
        return !foldSearch(text).includes(needle)
      case 'starts':
        return foldSearch(text).startsWith(needle)
      case 'ends':
        return foldSearch(text).endsWith(needle)
    }
  }
}

export function getMatches(dataset: Dataset, filter: Filters | null, decimalComma = true) {
  if (!filter?.rules.length) return null
  const tests = filter.rules.map((rule) => predicate(dataset, rule, decimalComma))
  const matches: number[] = []
  dataset.rows.forEach((row, index) => {
    if (filter.mode === 'all' ? tests.every((test) => test(row)) : tests.some((test) => test(row)))
      matches.push(index)
  })
  return matches
}
