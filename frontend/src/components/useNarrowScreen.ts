import { useSyncExternalStore } from 'react'

// Liste ile ayrıntının alt alta geldiği sınır, `.detail-layout` stiliyle aynıdır.
const query = '(max-width: 860px), (max-height: 480px)'

function subscribe(onChange: () => void) {
  const media = window.matchMedia(query)
  media.addEventListener('change', onChange)
  return () => media.removeEventListener('change', onChange)
}

/** Telefonda yapısı da değişen parçalar için. Yalnızca görünüm değişiyorsa CSS yeterlidir. */
export const useNarrowScreen = () =>
  useSyncExternalStore(subscribe, () => window.matchMedia(query).matches)
