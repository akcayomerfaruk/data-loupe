import { useEffect, useLayoutEffect } from 'react'
import { NavigationType, useLocation, useNavigationType } from 'react-router-dom'
import { readScrollPositions, rememberScrollPositions } from '../storage'

// Ekranlar ayrı bileşenlerdir. Birinden öbürüne geçildiği ancak burada anlaşılır.
const visit = {
  positions: null as Record<string, number> | null,
  entry: null as string | null,
  screen: null as string | null,
}

/**
 * Ekran değişince sayfanın başına gider ve odağı başlığa taşır.
 * Geri ve ileri gidince o adresin eski kaydırma konumunu geri getirir.
 * @param entry Geçmiş kaydının anahtarı
 * @param screen Aynı ekran içindeki geçişlerde değişmeyen ad
 */
export function useScreenPosition(entry: string, screen: string) {
  const navigation = useNavigationType()
  // Elle yazılan her adresin anahtarı aynıdır ("default"), konumlar karışmasın diye yol da eklenir.
  const { pathname } = useLocation()
  const place = `${entry} ${pathname}`

  useEffect(() => {
    const previous = history.scrollRestoration
    history.scrollRestoration = 'manual'
    function remember() {
      if (visit.entry !== null && visit.positions) visit.positions[visit.entry] = window.scrollY
    }
    function store() {
      rememberScrollPositions(visit.positions ?? {})
    }
    window.addEventListener('scroll', remember, { passive: true })
    window.addEventListener('pagehide', store)
    return () => {
      history.scrollRestoration = previous
      window.removeEventListener('scroll', remember)
      window.removeEventListener('pagehide', store)
    }
  }, [])

  // Ekran kapanınca aynı adrese dönmek de yeni bir geçiştir.
  useLayoutEffect(
    () => () => {
      visit.entry = null
      visit.screen = ''
    },
    [],
  )

  useLayoutEffect(() => {
    if (visit.entry === place) return
    visit.positions ??= readScrollPositions()
    const changed = visit.screen !== screen
    const first = visit.screen === null
    if (navigation === NavigationType.Pop)
      window.scrollTo({ top: visit.positions[place] ?? 0, behavior: 'instant' })
    else if (changed) window.scrollTo({ top: 0, behavior: 'instant' })
    visit.entry = place
    visit.screen = screen
    visit.positions[place] = window.scrollY
    if (changed && !first)
      document.querySelector<HTMLElement>('.page-heading')?.focus({ preventScroll: true })
  }, [place, screen, navigation])
}
