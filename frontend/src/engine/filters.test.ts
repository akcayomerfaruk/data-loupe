import { describe, expect, it } from 'vitest'
import { parseCsv } from './csv'
import { getMatches, newRule, validate, type Rule } from './filters'
import { parseNumberInput } from './profile'

const data = parseCsv('tutar;gün;grup\n1,234;2025-01-01;A\n1234;2025-01-02;A\n5;;B', 'f', 'f.csv')
const rule = (column: number, changes: Partial<Rule>): Rule => ({
  ...newRule(data, column),
  ...changes,
})

describe('yazılan sayı', () => {
  it.each([
    ['1.234', true, 1234],
    ['1,234', true, 1.234],
    ['1,234', false, 1234],
    ['1.234', false, 1.234],
    ['1,234,567.5', false, 1234567.5],
    ['2,5', false, null],
  ])('%s (ondalık virgül: %s) → %s', (text, decimalComma, expected) => {
    expect(parseNumberInput(text, decimalComma)).toBe(expected)
  })

  it('arayüz dilinin yazımına göre eşleşir', () => {
    const filter = { mode: 'all' as const, rules: [rule(0, { value: '1,234' })] }
    expect(getMatches(data, filter, true)).toEqual([0])
    expect(getMatches(data, filter, false)).toEqual([1])
  })
})

describe('koşul hataları', () => {
  it.each([
    [rule(0, {}), 'enterNumber'],
    [rule(0, { operator: 'between' }), 'lowerLimit'],
    [rule(0, { operator: 'between', value: '1' }), 'upperLimit'],
    [rule(0, { operator: 'between', value: '2', end: '1' }), 'limitsReversed'],
    [rule(1, { value: '31.02.2025' }), 'enterDate'],
    [rule(1, { operator: 'between' }), 'startDate'],
    [rule(1, { operator: 'between', value: '2025-01-02' }), 'endDate'],
    [rule(1, { operator: 'between', value: '2025-01-02', end: '2025-01-01' }), 'datesReversed'],
    [rule(2, {}), 'chooseValue'],
    [rule(2, { operator: 'oneOf' }), 'chooseOne'],
    [rule(2, { operator: 'contains' }), 'enterText'],
    [rule(2, { operator: 'present' }), null],
  ])('%#: %j', (item, expected) => {
    expect(validate(data, item)).toBe(expected)
  })
})
