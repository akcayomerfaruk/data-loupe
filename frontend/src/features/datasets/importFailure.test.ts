import { describe, expect, it } from 'vitest'
import { createI18n } from '../../i18n'
import { checkFiles, explainFailure, type ImportFailure } from './importFailure'

const { text } = createI18n('tr')
function explain(failure: ImportFailure) {
  const { title, text: detail, tips } = explainFailure(failure)
  return [title, detail, ...tips].map(text)
}

describe('dosya hatası', () => {
  it('fazla alanı, Excel satırını ve ayırıcıya uygun öneriyi yazar', () => {
    const failure = { code: 'extra-fields' as const, expected: 8, found: 9, cells: ['a', 'b'] }
    expect(explain({ ...failure, row: 214, sheetRow: 215, delimiter: ',' })).toEqual([
      '214. veri satırında fazladan alan var.',
      'Başlıkta 8 sütun, bu satırda 9 alan bulundu.',
      'Excel’de 215. satıra bak, ilk satır başlıktır.',
      'İçinde virgül geçen metni çift tırnak içine al.',
    ])
    // Boş satır varsa "ilk satır başlıktır" demek numarayı açıklamaz.
    expect(explain({ ...failure, row: 2, sheetRow: 6, delimiter: ';' }).slice(2)).toEqual([
      'Excel’de 6. satıra bak, başlık ve boş satırlar da sayılır.',
      'İçinde noktalı virgül geçen metni çift tırnak içine al.',
    ])
  })

  it('başlıktaki tırnak hatasını veri satırı gibi numaralamaz', () => {
    expect(explain({ code: 'malformed', row: 0, sheetRow: 1, line: 'a,"b', mark: 2 })[0]).toBe(
      'Başlık satırında tırnak işaretleri hatalı.',
    )
  })

  it('dosyayı okumadan sayısını, adını ve boyutunu denetler', () => {
    const csv = new File(['a'], 'A.CSV')
    expect(checkFiles([csv])).toBeNull()
    expect(checkFiles([csv, csv])).toEqual({ code: 'several' })
    expect(checkFiles([new File(['a'], 'a.XLSX')])).toBeNull()
    expect(checkFiles([new File(['a'], 'a.xls')])).toEqual({ code: 'not-supported' })
    const bytes = 15 * 1024 * 1024 + 1
    const large = new File([new Uint8Array(bytes)], 'a.csv')
    expect(checkFiles([large])).toEqual({ code: 'too-large', bytes })
    expect(explain({ code: 'too-large', bytes })[1]).toBe('Bu dosya 15,1 MB.')
  })
})
