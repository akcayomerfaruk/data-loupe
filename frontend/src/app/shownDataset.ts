import { applyKinds } from '../engine/columnTypes'
import type { Dataset, Workspace } from '../engine/types'
import { nameColumns } from '../features/datasets/nameColumns'
import type { I18n } from '../i18n'

type Overrides = Workspace['overrides']

const cache = new WeakMap<Dataset, { kinds: string; i18n: I18n; shown: Dataset }>()

/**
 * Veri setinin elle seçilen türler ve sütun adlarıyla ekranda görünen hâli. Aynı girdide hep aynı
 * nesneyi verir, böylece bulgular ekran değişince yeniden hesaplanmaz.
 */
export function shownDataset(source: Dataset, overrides: Overrides, i18n: I18n) {
  // Not ve bulgu kaydı da bu nesneyi yeniler. İçeriği aynıysa hesap baştan yapılmaz.
  const kinds = JSON.stringify(overrides ?? {})
  const known = cache.get(source)
  if (known && known.kinds === kinds && known.i18n === i18n) return known.shown
  const shown = nameColumns(applyKinds(source, overrides), i18n)
  cache.set(source, { kinds, i18n, shown })
  return shown
}
