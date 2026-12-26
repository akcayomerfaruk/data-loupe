import { describe, expect, it } from 'vitest'
import { parseCsv } from '../engine/csv'
import { hasValidDatasetProfile, isValidDatasetSource, parseWorkspace } from './records'

describe('eski çalışma kayıtları', () => {
  it('ilk sürümün genel ve sütun notlarını listeye çevirir', () => {
    const workspace = parseWorkspace({
      id: 'a',
      name: 'a.csv',
      rowCount: 3,
      roles: ['target', 'excluded'],
      notes: { general: 'Genel gözlem', columns: { 1: 'Sütun gözlemi', x: 'geçersiz', 2: ' ' } },
    })
    expect(workspace).toMatchObject({ rowCount: 3, columnCount: 2, isDemo: false })
    expect(workspace?.notes).toEqual([
      { id: 'legacy-general', title: '', text: 'Genel gözlem', columnIndex: null, updatedAt: null },
      { id: 'legacy-column-1', title: '', text: 'Sütun gözlemi', columnIndex: 1, updatedAt: null },
    ])
  })

  it('tanımadığı alanları korur, bozuk değerleri temizler', () => {
    const workspace = parseWorkspace({
      id: 'a',
      name: 'a.csv',
      rowCount: -5,
      plan: { revision: 'legacy' },
      overrides: { 0: 'category', 1: 'uydurma', x: 'number' },
      notes: [{ text: 'Not', updatedAt: 1e20, columnIndex: -1 }, { title: 'metinsiz' }, null],
    })
    expect(workspace).toMatchObject({
      rowCount: 0,
      plan: { revision: 'legacy' },
      overrides: { 0: 'category' },
      notes: [{ id: 'restored-0', title: '', text: 'Not', columnIndex: null, updatedAt: null }],
    })
  })

  it.each([[null], [[]], [{ id: 'a' }], [{ id: '', name: 'a.csv' }], [{ id: 'a', name: 5 }]])(
    'tanınmayan kaydı atlar: %j',
    (raw) => {
      expect(parseWorkspace(raw)).toBeUndefined()
    },
  )
})

describe('kayıtlı veri seti', () => {
  const dataset = parseCsv('a,b\n1,x\n2,y', 'id', 'a.csv')

  it('geçerli kaydı kabul eder', () => {
    expect(isValidDatasetSource(dataset)).toBe(true)
    expect(hasValidDatasetProfile(dataset)).toBe(true)
  })

  it('bozuk satırları ve eksik özeti ayırt eder', () => {
    expect(isValidDatasetSource({ ...dataset, rows: [['1']] })).toBe(false)
    const [first, ...rest] = dataset.columns
    expect(
      hasValidDatasetProfile({ ...dataset, columns: [{ ...first, numeric: null }, ...rest] }),
    ).toBe(false)
  })
})
