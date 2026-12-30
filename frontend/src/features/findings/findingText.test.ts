import { describe, expect, it } from 'vitest'
import { parseCsv } from '../../engine/csv'
import { readDemo } from '../../engine/demo'
import { checks, inspectDataset, type Check, type FindingOf } from '../../engine/findings'
import { createI18n } from '../../i18n'
import { summarizeRepeats } from '../../engine/evidence'
import { advice, repeatAdvice } from './findingAdvice'
import { dateProblem, findingDetail, findingTitle, listText, repeatEffect } from './findingText'

const demo = readDemo()

const [tr, en] = [createI18n('tr'), createI18n('en')]
const details = (check: Check) =>
  inspectDataset(demo, check).map((item) => [
    findingDetail(tr, demo, item),
    findingDetail(en, demo, item),
  ])

describe('bulgu cümleleri', () => {
  it('aynı bulguyu iki dilde yazar', () => {
    expect(details('inconsistent')).toEqual([
      ['Aynı değer 2 farklı biçimde yazılmış', 'The same value has 2 spellings'],
      ['2 kayıt diğer tarihlere uymuyor', '2 records do not fit the other dates'],
    ])
    expect(details('missing')[0]).toEqual(['52 kayıt eksik (%3,47)', '52 records missing (3.47%)'])
    expect(details('repeat')[0]).toEqual(['1 fazladan tekrar', '1 extra repeat'])
    expect(details('constant')).toEqual([
      ['Tamamen boş', 'Completely empty'],
      ['Bütün kayıtlarda aynı değer', 'The same value in every record'],
    ])
    expect(details('equal')[0]).toEqual([
      '1.500 satırın hepsinde aynı',
      'Identical in all 1,500 rows',
    ])
    expect(details('outlier')[0]).toEqual([
      '132 aday, kayıtların %8,8’i',
      '132 candidates, 8.8% of records',
    ])
  })

  it('uymayan tarihin nedenini iki dilde yazar', () => {
    const reasons = (i18n: typeof tr) =>
      [
        dateProblem(i18n, { row: 0, value: '', problem: 'day', day: 31, month: 2 }),
        dateProblem(i18n, { row: 0, value: '', problem: 'month', month: 13 }),
      ].join(' | ')
    expect(reasons(tr)).toBe('Şubat ayında 31 gün yok | 13. ay yok')
    expect(reasons(en)).toBe('February does not have 31 days | There is no month 13')
  })

  it('yalnızca kenar boşluğu farkında değerlerin birlikte sayıldığını söyler', () => {
    const data = parseCsv('a;b\nAnkara;1\nAnkara ;2\nBursa;3\nBursa;4', 'k', 'k.csv')
    const { text } = advice(
      tr,
      data,
      inspectDataset(data, 'inconsistent')[0] as FindingOf<'inconsistent'>,
    )
    expect(text).toContain('burada yok sayılır')
    expect(text).not.toContain('ayrı değerler gibi görünür')
  })

  it('yalnızca eksik işareti bulunan sütunu ayrı anlatır', () => {
    const data = parseCsv('a;b\nN/A;1\nx;2\ny;3\nz;4', 'm', 'm.csv')
    const item = inspectDataset(data, 'missing')[0] as FindingOf<'missing'>
    expect(findingDetail(tr, data, item)).toBe('1 olası eksik işareti (N/A) · %25')
    expect(findingDetail(en, data, item)).toBe('1 possible missing marker (N/A) · 25%')
    expect(advice(tr, data, item).text).toContain(
      "'N/A' işareti eksiklik anlamına geliyorsa oran %25 olur.",
    )
  })

  it('tekrarları dosyadaki yerleri ve şişirdikleri toplamla anlatır', () => {
    const items = inspectDataset(demo, 'repeat') as FindingOf<'repeat'>[]
    const summary = summarizeRepeats(demo, items)
    expect(repeatEffect(tr, demo, summary)).toBe('Toplam Tutar toplamı 28.417 fazla çıkıyor')
    expect(repeatAdvice(tr, demo, summary).text).toBe(
      'Tekrarların hepsi dosyanın sonunda, 1.489–1.500. satırlarda. Dosyaya sonradan ikinci kez ' +
        'eklenmiş olabilirler. Aynı kayıt olduklarını doğrularsan dosyanın aslında yalnızca ' +
        'birini bırakabilirsin.',
    )
    expect(repeatAdvice(en, demo, summary).text).not.toMatch(/[{}]/)
  })

  it('kısa öneriyi önce, gerekçesini ayrı verir', () => {
    const item = inspectDataset(demo, 'missing')[0] as FindingOf<'missing'>
    const { text, more } = advice(tr, demo, item)
    expect(text).toContain('Eksikliğin anlamını araştır.')
    expect(more).toBeTruthy()
    expect(text).not.toContain(more)
  })

  it('kopyalanan liste hesap tablosunda sütunlarını korur', () => {
    expect(listText(['Şehir', '1 kayıt'], ['Satır', 'Değer'], [[1402, 'a\tb\nc']])).toBe(
      'Şehir · 1 kayıt\nSatır\tDeğer\n1402\ta b c',
    )
  })

  it('İngilizce önerilerde doldurulmamış yer tutucu ve Türkçe cümle kalmaz', () => {
    for (const check of checks)
      for (const item of inspectDataset(demo, check)) {
        const text = [
          findingTitle(en, demo, item),
          findingDetail(en, demo, item),
          ...(item.type === 'repeat' ? [] : Object.values(advice(en, demo, item))),
        ].join(' ')
        expect(text).not.toMatch(/[{}]/)
        expect(text).not.toMatch(/ (?:ve|bir|kayıt|sütun|değer)\b/)
      }
  })
})
