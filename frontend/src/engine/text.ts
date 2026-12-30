const missingMarkers = new Set(['null', 'n/a', 'na', 'none', '?', '-'])

/** Boş hücre yerine yazılmış olabilecek işaret mi? (N/A, -, null) */
export function isMissingMarker(value: string) {
  return value.length <= 4 && missingMarkers.has(value.toLowerCase())
}

/** Türkçe harflerin aranırken yerine geçenler. */
const plainLetters: Record<string, string> = {
  ç: 'c',
  Ç: 'c',
  ğ: 'g',
  Ğ: 'g',
  ı: 'i',
  İ: 'i',
  ö: 'o',
  Ö: 'o',
  ş: 's',
  Ş: 's',
  ü: 'u',
  Ü: 'u',
}
/** Unicode'a göre `^` ve `` ` `` de aksandır, onları içeren metin uzun yoldan geçer. */
const plainText = /^[^^`\u0080-\uffff]*$/

/** Aramada büyük-küçük harf ve aksan farkını yok sayar. Arayüz dilinden bağımsızdır. */
export function foldSearch(value: string) {
  // Unicode dönüşümü yavaştır. Büyük dosyada her satır buradan geçer, çoğunda gerekmez.
  if (plainText.test(value)) return value.toLowerCase().trim()
  const plain = value.replace(/[çğıöşüÇĞİÖŞÜ]/g, (letter) => plainLetters[letter])
  if (plainText.test(plain)) return plain.toLowerCase().trim()
  return value
    .toLocaleLowerCase('tr-TR')
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .replaceAll('ı', 'i')
    .trim()
}

/** Etiket gibi kısa değer: en çok 64 karakter ve beş kelime. */
export function isShortValue(value: string) {
  // Dokuz karaktere altı kelime sığmaz.
  if (value.length <= 9) return true
  return value.length <= 64 && value.split(/\s+/, 6).length <= 5
}
