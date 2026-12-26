const missingMarkers = new Set(['null', 'n/a', 'na', 'none', '?', '-'])

/** Boş hücre yerine yazılmış olabilecek işaret mi? (N/A, -, null) */
export function isMissingMarker(value: string) {
  return value.length <= 4 && missingMarkers.has(value.toLowerCase())
}

/** Aramada büyük-küçük harf ve aksan farkını yok sayar. Arayüz dilinden bağımsızdır. */
export function foldSearch(value: string) {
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
