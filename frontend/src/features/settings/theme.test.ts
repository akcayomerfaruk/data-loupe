import { beforeEach, describe, expect, it } from 'vitest'
import { applyTheme, savedTheme, setTheme } from './theme'

const root = document.documentElement
const medias = () =>
  [...document.querySelectorAll<HTMLMetaElement>('meta[data-theme-color]')].map(
    ({ media }) => media,
  )

describe('tema', () => {
  beforeEach(() => {
    localStorage.clear()
    delete root.dataset.theme
    document.head.innerHTML =
      '<meta name="theme-color" data-theme-color="light"><meta name="theme-color" data-theme-color="dark">'
  })

  it('seçim yoksa cihazın temasını izler', () => {
    applyTheme()
    expect(savedTheme()).toBe('auto')
    expect(root.dataset.theme).toBeUndefined()
    expect(medias()).toEqual(['(prefers-color-scheme: light)', '(prefers-color-scheme: dark)'])
  })

  it('seçimi uygular, hatırlar ve otomatiğe geri dönebilir', () => {
    setTheme('dark')
    expect(root.dataset.theme).toBe('dark')
    expect(savedTheme()).toBe('dark')
    expect(medias()).toEqual(['not all', 'all'])
    setTheme('auto')
    expect(root.dataset.theme).toBeUndefined()
    expect(savedTheme()).toBe('auto')
  })

  it('bozuk kayıtta otomatik temaya döner', () => {
    localStorage.setItem('veri-atlasi.theme.v1', 'mor')
    expect(savedTheme()).toBe('auto')
  })
})
