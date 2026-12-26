import { describe, expect, it } from 'vitest'
import { CsvError, parseCsv } from './csv'

const parse = (text: string) => parseCsv(text, 'test', 'test.csv')

describe('parseCsv', () => {
  it.each([
    [',', 'a,b\n1,2'],
    [';', 'a;b\n1;2'],
    ['\t', 'a\tb\n1\t2'],
  ])('ayırıcıyı bulur: %j', (delimiter, text) => {
    const data = parse(text)
    expect(data.delimiter).toBe(delimiter)
    expect(data.rows).toEqual([['1', '2']])
  })

  it('tek sütunlu dosyayı ayırıcı olmadan okur', () => {
    const data = parse('tutar\n1,5\n2,5')
    expect(data.delimiter).toBe('')
    expect(data.rows).toEqual([['1,5'], ['2,5']])
    expect(data.columns[0].numeric?.mean).toBe(2)
  })

  it('tırnak içindeki ayırıcıyı ve satır sonunu korur', () => {
    expect(parse('a,b\n"x, y","1\n2"').rows).toEqual([['x, y', '1\n2']])
  })

  it('yinelenen başlıkları benzersiz adlandırır, boş başlığa ad uydurmaz', () => {
    const names = parse('ad,ad,,ad (2)\n1,2,3,4').columns.map(({ name }) => name)
    expect(names).toEqual(['ad', 'ad (2)', '', 'ad (2) (2)'])
  })

  it('kısa satırları boş hücreyle tamamlar ve boş satırları atlar', () => {
    expect(parse('a,b,c\n1,2\n\n4,5,6').rows).toEqual([
      ['1', '2', ''],
      ['4', '5', '6'],
    ])
  })

  it.each([
    [
      'fazla alan',
      'a,b\n1,2\n1,2,3',
      {
        code: 'extra-fields',
        row: 2,
        sheetRow: 3,
        expected: 2,
        found: 3,
        delimiter: ',',
        cells: ['1', '2', '3'],
      },
    ],
    [
      'boş satırlardan sonra fazla alan',
      '\na;b\n\n1;"x\ny"\n\n1;2;3;4',
      {
        code: 'extra-fields',
        row: 2,
        sheetRow: 6,
        expected: 2,
        found: 4,
        delimiter: ';',
        cells: ['1', '2', '3', '4'],
      },
    ],
    ['yalnızca başlık', 'a,b', { code: 'no-data' }],
    ['boş başlık', ' , \n1,2', { code: 'no-data' }],
    [
      'kapanmayan tırnak',
      'a,b\n1,2\n\n"1,2',
      { code: 'malformed', row: 2, sheetRow: 4, line: '"1,2', mark: 0 },
    ],
    [
      'başlıkta kapanmayan tırnak',
      '"a,b\n1,2',
      { code: 'malformed', row: 0, sheetRow: 1, line: '"a,b', mark: 0 },
    ],
  ])('hatayı kod ve satır numaralarıyla bildirir: %s', (_, text, expected) => {
    let error: unknown
    try {
      parse(text)
    } catch (reason) {
      error = reason
    }
    expect(error).toBeInstanceOf(CsvError)
    expect((error as CsvError).failure).toEqual(expected)
  })

  it('uzun satırda tırnağın çevresini gösterir', () => {
    const text = `a,b\n${'x'.repeat(500)},"y`
    let failure
    try {
      parse(text)
    } catch (reason) {
      failure = (reason as CsvError).failure
    }
    if (failure?.code !== 'malformed') throw new Error('Tırnak hatası bekleniyordu.')
    expect(failure.line.length).toBeLessThanOrEqual(160)
    expect(failure.line[failure.mark]).toBe('"')
  })

  it('biten sütunları bildirir', () => {
    const seen: unknown[] = []
    parseCsv('a,b\n1,2', 'test', 'test.csv', { onProgress: (progress) => seen.push(progress) })
    const base = { rows: 1, columns: 2 }
    expect(seen).toEqual([
      { ...base, step: 'types', done: 0 },
      { ...base, step: 'types', done: 1 },
      { ...base, step: 'types', done: 2 },
      { ...base, step: 'statistics', done: 0 },
      { ...base, step: 'statistics', done: 1 },
      { ...base, step: 'statistics', done: 2 },
    ])
  })
})
