import { describe, expect, it } from 'vitest'
import { parseCsv } from './csv'
import { readDemo } from './demo'
import { findingKey, inspectAll } from './findings'
import { cardsOf, checksByColumn, findingProgress, listFindings, rankFindings } from './priority'

const demo = readDemo()

const parse = (...lines: string[]) => parseCsv(lines.join('\n'), 't', 't.csv')
const report = inspectAll(demo)

describe('bulguların önem sırası', () => {
  it('önce her türün en büyük bulgusu gelir', () => {
    const ranked = rankFindings(report)
    expect(ranked.slice(0, 7).map(({ type }) => type)).toEqual([
      'repeat',
      'inconsistent',
      'constant',
      'missing',
      'outlier',
      'constant',
      'equal',
    ])
    expect(ranked[2]).toMatchObject({ type: 'constant', value: null })
    expect(ranked).toHaveLength(listFindings(report).length)
    expect(new Set(ranked.map(findingKey)).size).toBe(ranked.length)
  })

  it('tamamen boş sütun, eksik değerlerden önce gelir', () => {
    const data = inspectAll(parse('a,b,c', '1,,x', '2,,', '3,,y'))
    expect(rankFindings(data).map(findingKey)).toEqual(['constant:1', 'missing:2'])
  })

  it('tekrarların tamamı tek bulgudur', () => {
    const data = inspectAll(parse('a,b', '1,x', '1,x', '2,y', '2,y'))
    expect(data.repeat).toHaveLength(2)
    expect(cardsOf(data, 'repeat')).toHaveLength(1)
    expect(listFindings(data)).toHaveLength(1)
  })
})

it('karar verilen bulguları sayar', () => {
  const findings = listFindings(report)
  const marks = {
    [findingKey(findings[0])]: 'fine',
    [findingKey(findings[1])]: 'reviewed',
  } as const
  expect(findingProgress(findings, marks)).toEqual({ total: findings.length, handled: 2 })
})

it('sütunları bulgularıyla eşler, sorun değil denenleri atlar', () => {
  const data = inspectAll(parse('a,b,c', '1,,x', '2,,', '3,,y'))
  expect([...checksByColumn(data, {})]).toEqual([
    [2, ['missing']],
    [1, ['constant']],
  ])
  expect([...checksByColumn(data, { 'missing:2': 'fine' })]).toEqual([[1, ['constant']]])
})
