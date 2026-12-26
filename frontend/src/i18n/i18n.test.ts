import { afterEach, describe, expect, it, vi } from 'vitest'
import en from './en.json'
import { createI18n, type MessageKey } from './i18n'
import { matchLanguage, setLanguage } from './language'
import tr from './tr.json'

type Entry = string | { one: string; other: string }

/** `common.rows` gibi anahtarları metinleriyle düz listeye çevirir. */
function flatten(tree: object, prefix = ''): [string, Entry][] {
  return Object.entries(tree).flatMap(([key, value]: [string, Entry | object]) => {
    const plural = typeof value === 'object' && 'one' in value && 'other' in value
    return typeof value === 'string' || plural
      ? [[prefix + key, value as Entry] as [string, Entry]]
      : flatten(value, `${prefix}${key}.`)
  })
}
const forms = (entry: Entry) => (typeof entry === 'string' ? [entry] : [entry.one, entry.other])
const placeholders = (text: string) => [...new Set(text.match(/\{\w+\}/g))].sort()

const turkish = new Map(flatten(tr))
const english = new Map(flatten(en))

describe('metin dosyaları', () => {
  it('iki dilde anahtarlar ve sıraları aynı', () => {
    expect([...english.keys()]).toEqual([...turkish.keys()])
  })

  it('hiçbir metin boş değil', () => {
    for (const [key, entry] of [...turkish, ...english])
      for (const text of forms(entry)) expect(text.trim(), key).not.toBe('')
  })

  it('iki dilde aynı bilgiler yazılıyor', () => {
    for (const [key, entry] of english) {
      const expected = placeholders(turkish.get(key) as string)
      const other = typeof entry === 'string' ? entry : entry.other
      expect(placeholders(other), key).toEqual(expected)
      // "The only record" gibi tekil cümleler sayıyı yazmayabilir.
      for (const text of forms(entry))
        expect(expected, key).toEqual(expect.arrayContaining(placeholders(text)))
      if (typeof entry !== 'string') expect(expected, key).toContain('{count}')
    }
  })

  it('İngilizce metinlerde Türkçe harf yok', () => {
    // Uygulamanın adı, dilin kendi adı ve örnek verinin sütun adları çevrilmez.
    const allowed = ['app.name', 'settings.languages.tr', 'sampleNotes.total.text']
    for (const [key, entry] of english)
      if (!allowed.includes(key) && !key.startsWith('sampleNotes.billingCity'))
        for (const text of forms(entry)) expect(text, key).not.toMatch(/[çğıöşüÇĞİÖŞÜ]/)
  })
})

describe('yazım', () => {
  const [turkishText, englishText] = [createI18n('tr'), createI18n('en')]

  it('sayı ve yüzdeyi dile göre yazar', () => {
    expect(turkishText.formatNumber(1234.567)).toBe('1.234,57')
    expect(englishText.formatNumber(1234.567)).toBe('1,234.57')
    expect(turkishText.formatNumber(0.00123456)).toBe('0,00123')
    expect(turkishText.formatPercent(1, 8)).toBe('%12,5')
    expect(englishText.formatPercent(1, 8)).toBe('12.5%')
    expect(englishText.formatPercent(0, 0)).toBe('0%')
    expect(englishText.formatNumber(NaN)).toBe('—')
  })

  it('yüzdeyi yanıltacak biçimde yuvarlamaz', () => {
    expect(turkishText.formatPercent(965, 1000, 1)).toBe('%96,5')
    expect(turkishText.formatPercent(99999, 100000, 1)).toBe('%99,9')
    expect(turkishText.formatPercent(999999, 1000000)).toBe('%99,99')
    expect(turkishText.formatPercent(1, 100000, 1)).toBe('%0,001')
    expect(turkishText.formatPercent(5, 5, 1)).toBe('%100')
  })

  it('payı okunuşuna uyan ekle yazar', () => {
    const shares = [647, 80, 0, 4000, 10000, 600, 1000, 1610, 2300, 905]
    expect(shares.map((share) => turkishText.formatShare(share, 10000))).toEqual([
      '%6,47’si',
      '%0,8’i',
      '%0’ı',
      '%40’ı',
      '%100’ü',
      '%6’sı',
      '%10’u',
      '%16,1’i',
      '%23’ü',
      '%9,05’i',
    ])
    expect(englishText.formatShare(647, 10000)).toBe('6.47%')
  })

  it('tarihi dile göre yazar', () => {
    expect(turkishText.formatDate('2025-12-31', 'day')).toBe('31 Ara 2025')
    expect(englishText.formatDate('2025-12-31', 'day')).toBe('Dec 31, 2025')
    expect(turkishText.formatDateInput('2025-12-31')).toBe('31.12.2025')
    expect(englishText.formatDateInput('2025-12-31')).toBe('2025-12-31')
  })

  it('İngilizcede tekil ve çoğulu ayırır', () => {
    const rows = (count: number) => englishText.t('common.rows', { count })
    expect([rows(0), rows(1), rows(1500)]).toEqual(['0 rows', '1 row', '1,500 rows'])
    expect(turkishText.t('common.rows', { count: 1500 })).toBe('1.500 satır')
  })

  it('kullanıcının yazdığı metindeki süslü parantezi değiştirmez', () => {
    expect(turkishText.t('findings.nameList', { list: '{count} $& $1', last: 'b' })).toBe(
      '{count} $& $1 ve b',
    )
  })

  it('bütün anahtarlar bulunur', () => {
    for (const key of turkish.keys())
      expect(englishText.t(key as MessageKey, { count: 2 })).not.toBe(key)
  })
})

describe('dil seçimi', () => {
  afterEach(() => {
    vi.restoreAllMocks()
    vi.resetModules()
    setLanguage('tr')
  })

  it.each([
    [['tr-TR', 'en-US'], 'tr'],
    [['en-GB'], 'en'],
    [['de-DE', 'tr'], 'tr'],
    [['de-DE', 'fr'], 'en'],
    [[], 'en'],
  ])('cihaz dilleri %j → %s', (preferred, expected) => {
    expect(matchLanguage(preferred)).toBe(expected)
  })

  async function open() {
    vi.resetModules()
    const { renderHook } = await import('@testing-library/react')
    const { useI18n } = await import('./language')
    return renderHook(() => useI18n()).result.current.language
  }

  it('ilk açılışta cihaz dilini, sonra kullanıcının seçimini kullanır', async () => {
    vi.spyOn(navigator, 'languages', 'get').mockReturnValue(['en-US'])
    localStorage.clear()
    expect(await open()).toBe('en')
    setLanguage('tr')
    expect(await open()).toBe('tr')
  })

  it('tanınmayan kaydı yok sayar', async () => {
    vi.spyOn(navigator, 'languages', 'get').mockReturnValue(['en-US'])
    localStorage.setItem('veri-atlasi.language.v1', 'xx')
    expect(await open()).toBe('en')
  })
})
