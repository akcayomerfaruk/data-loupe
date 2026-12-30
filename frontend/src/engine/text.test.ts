import { describe, expect, it } from 'vitest'
import { foldSearch } from './text'

/** Kısa yol olmadan, yalnızca Unicode kurallarıyla sadeleştirme. */
const byUnicode = (value: string) =>
  value
    .toLocaleLowerCase('tr-TR')
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .replaceAll('ı', 'i')
    .trim()

describe('arama için sadeleştirme', () => {
  it('bütün Latin harflerinde ve işaretlerde Unicode kurallarıyla aynı sonucu verir', () => {
    for (let code = 0; code < 0x250; code++) {
      const letter = String.fromCharCode(code)
      for (const text of [letter, `a${letter}B`, ` I${letter}ş `])
        expect(foldSearch(text), `U+${code.toString(16)}`).toBe(byUnicode(text))
    }
  })

  it.each([
    'İSTANBUL Iğdır',
    'i\u0307zmir',
    'Ç\u0327',
    'naïve café',
    'Ünal ^2 `x`',
    '東京 😀 Şili',
    '',
  ])('%s', (text) => {
    expect(foldSearch(text)).toBe(byUnicode(text))
  })
})
