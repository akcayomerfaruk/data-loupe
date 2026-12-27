import { strToU8, zipSync } from 'fflate'
import { describe, expect, it } from 'vitest'
import { analyzeUpload } from './analysis'
import { readExcel } from './excel'

interface Sheet {
  name: string
  xml: string
  state?: string
}

function workbook(sheets: Sheet[], { strings = '', styles = '', properties = '' } = {}) {
  const relation = (id: string, type: string, target: string) =>
    `<Relationship Id="${id}" Type="http://x/${type}" Target="${target}"/>`
  return zipSync(
    Object.fromEntries(
      Object.entries({
        '_rels/.rels': relation('r', 'officeDocument', 'xl/workbook.xml'),
        'xl/workbook.xml': `<workbook>${properties}<sheets>${sheets
          .map(
            ({ name, state }, i) =>
              `<sheet name="${name}" sheetId="${i + 1}" ${state ? `state="${state}" ` : ''}r:id="s${i}"/>`,
          )
          .join('')}</sheets></workbook>`,
        'xl/_rels/workbook.xml.rels':
          sheets.map((_, i) => relation(`s${i}`, 'worksheet', `worksheets/s${i}.xml`)).join('') +
          relation('t', 'sharedStrings', '/xl/sharedStrings.xml') +
          relation('y', 'styles', 'styles.xml'),
        'xl/sharedStrings.xml': `<sst>${strings}</sst>`,
        'xl/styles.xml': `<styleSheet>${styles}</styleSheet>`,
        ...Object.fromEntries(
          sheets.map(({ xml }, i) => [
            `xl/worksheets/s${i}.xml`,
            `<worksheet><cols><col min="1"/></cols><sheetData>${xml}</sheetData></worksheet>`,
          ]),
        ),
      }).map(([path, text]) => [path, strToU8(text)]),
    ),
  )
}

const one = (xml: string, options = {}) => readExcel(workbook([{ name: 'Sayfa1', xml }], options))
const text = (value: string) => `<c t="inlineStr"><is><t>${value}</t></is></c>`

/** Verilen biçimdeki sayının tabloda nasıl okunduğu. */
function shown(value: string, format: string, properties = '') {
  const styles =
    `<numFmts><numFmt numFmtId="164" formatCode="${format}"/></numFmts>` +
    '<cellStyleXfs><xf numFmtId="14"/></cellStyleXfs>' +
    '<cellXfs><xf numFmtId="0"/><xf numFmtId="164" fontId="0"><alignment/></xf></cellXfs>'
  const result = one(`<row><c s="1"><v>${value}</v></c></row>`, { styles, properties })
  return 'rows' in result ? result.rows[0][0] : null
}

describe('readExcel', () => {
  it('metin, sayı, mantıksal değer ve formül sonucunu okur', () => {
    const strings =
      '<si><t>ad &amp; soyad</t></si><si><r><t>Şe</t></r><r><t xml:space="preserve">hir </t></r><rPh><t>x</t></rPh></si>'
    expect(
      one(
        '<row r="1"><c r="A1" t="s"><v>0</v></c><c r="B1" t="s"><v>1</v></c><c r="C1" t="str"><f>A1</f><v>c</v></c></row>' +
          '<row r="2"><c r="A2"><f>0.1+0.2</f><v>0.30000000000000004</v></c><c r="B2" t="b"><v>1</v></c><c r="C2" t="e"><v>#N/A</v></c></row>' +
          `<row r="3"><c r="A3"><v>1.5E-7</v></c><c r="B3" s="4"/>${text('a_x000D_&#10;b')}</row>`,
        { strings },
      ),
    ).toEqual({
      rows: [
        ['ad & soyad', 'Şehir ', 'c'],
        ['0.3', 'TRUE', '#N/A'],
        ['0.00000015', '', 'a\r\nb'],
      ],
    })
  })

  it('boş satırları ve kenardaki boş sütunları atar, aradaki boş sütunu korur', () => {
    expect(
      one(
        '<row r="1"/><row r="3"><c r="B3"><v>1</v></c><c r="D3"><v>2</v></c><c r="AB3" s="1"/></row>' +
          '<row r="4"><c r="B4" s="1"/></row><row r="5"><c r="D5"><v>3</v></c></row>',
      ),
    ).toEqual({
      rows: [
        ['1', '', '2'],
        ['', '', '3'],
      ],
    })
  })

  it.each([
    ['45658', 'dd.mm.yyyy', '2025-01-01'],
    ['45658.5', 'yyyy-mm-dd hh:mm', '2025-01-01 12:00'],
    ['45658.999999', 'd/m/yy h:mm:ss', '2025-01-02'],
    ['45658', '[$-41F]d mmmm yyyy;@', '2025-01-01'],
    ['45658', 'mmmm', '2025-01-01'],
    ['59', 'dd.mm.yyyy', '1900-02-28'],
    ['61', 'dd.mm.yyyy', '1900-03-01'],
    ['0.75', 'h:mm AM/PM', '18:00'],
    ['1.5', '[h]:mm', '36:00'],
    ['1234.5', '#,##0.00\\ &quot;adet&quot;', '1234.5'],
    ['1234.5', '[Red]#,##0.00\\ [$TRY]', '1234.5'],
    ['0.25', '0%', '0.25'],
    ['45658', 'General', '45658'],
  ])('%s sayısını "%s" biçimiyle okur', (value, format, result) => {
    expect(shown(value, format)).toBe(result)
  })

  it('1904 tarih sistemini tanır', () => {
    expect(shown('44196', 'yyyy-mm-dd', '<workbookPr date1904="1"/>')).toBe('2025-01-01')
  })

  it('dolu ve görünen birden çok sayfa varsa adlarını döndürür', () => {
    const file = workbook([
      { name: 'Ocak &amp; Şubat', xml: `<row>${text('a')}</row>` },
      { name: 'Boş', xml: '<row><c s="1"/></row>' },
      { name: 'Gizli', xml: `<row>${text('x')}</row>`, state: 'hidden' },
      { name: 'Mart', xml: `<row>${text('b')}</row>` },
    ])
    expect(readExcel(file)).toEqual({ sheets: ['Ocak & Şubat', 'Mart'] })
    expect(readExcel(file, 'Mart')).toEqual({ rows: [['b']] })
  })

  it('ad alanı önekli dosyayı okur', () => {
    const xml = '<x:row r="1"><x:c r="A1"><x:v>7</x:v></x:c></x:row>'
    expect(one(xml)).toEqual({ rows: [['7']] })
  })

  it('zip olmayan (parolalı veya eski) dosyayı nedeniyle geri çevirir', () => {
    const old = new Uint8Array([0xd0, 0xcf, 0x11, 0xe0, 0, 0, 0, 0])
    expect(() => readExcel(old)).toThrow('excel-unreadable')
    expect(() => readExcel(zipSync({ 'a.txt': strToU8('a') }))).toThrow('excel-unreadable')
  })
})

describe('Excel dosyası açılınca', () => {
  const open = (sheets: Sheet[], sheet?: string) =>
    analyzeUpload(new File([workbook(sheets)], 'satis.xlsx'), () => {}, sheet)
  const xml = `<row>${text('tutar')}${text('tutar')}</row><row><c><v>1.5</v></c><c><v>2</v></c></row>`

  it('CSV gibi incelenir', async () => {
    const result = await open([{ name: 'A', xml }])
    if (!('dataset' in result)) throw new Error('Sayfa soruldu.')
    expect(result.dataset.name).toBe('satis.xlsx')
    expect(result.dataset.columns.map(({ name }) => name)).toEqual(['tutar', 'tutar (2)'])
    expect(result.dataset.columns[0].numeric?.mean).toBe(1.5)
  })

  it('her sayfa ayrı veri setidir', async () => {
    const sheets = [
      { name: 'A', xml },
      { name: 'B', xml },
    ]
    expect(await open(sheets)).toEqual({ sheets: ['A', 'B'] })
    const [first, second] = await Promise.all([open(sheets, 'A'), open(sheets, 'B')])
    if (!('dataset' in first) || !('dataset' in second)) throw new Error('Sayfa soruldu.')
    expect(second.dataset.name).toBe('satis - B.xlsx')
    expect(first.dataset.id).toMatch(/^[\da-f]{64}$/)
    expect(first.dataset.id).not.toBe(second.dataset.id)
  })

  it('yalnızca başlık varsa veri yok der', async () => {
    await expect(open([{ name: 'A', xml: `<row>${text('a')}</row>` }])).rejects.toThrow('no-data')
  })
})
