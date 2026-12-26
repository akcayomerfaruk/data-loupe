import type { Operator, Rule } from '../../../engine/filters'
import type { ColumnKind, Dataset } from '../../../engine/types'
import type { I18n } from '../../../i18n'

const dateOperators = ['equal', 'different', 'greater', 'less', 'min', 'max', 'between'] as const
type DateOperator = (typeof dateOperators)[number]

const isDateOperator = (operator: Operator): operator is DateOperator =>
  (dateOperators as readonly Operator[]).includes(operator)

export function operatorLabel({ t }: I18n, kind: ColumnKind, operator: Operator) {
  if (kind === 'date' && isDateOperator(operator)) return t(`dateOperators.${operator}`)
  return t(`operators.${operator}`)
}

/** "Tutar · Arasında · 2 – 5" */
export function describeRule(i18n: I18n, dataset: Dataset, rule: Rule) {
  const { name, kind } = dataset.columns[rule.column]
  const value = rule.values.length
    ? rule.values.join(', ')
    : [rule.value, rule.end].filter(Boolean).join(' – ')
  return [name, operatorLabel(i18n, kind, rule.operator), value].filter(Boolean).join(' · ')
}
