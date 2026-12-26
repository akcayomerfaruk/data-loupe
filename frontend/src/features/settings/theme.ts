import { readTheme, rememberTheme } from '../../storage'

export const themes = ['auto', 'light', 'dark'] as const
export type Theme = (typeof themes)[number]

const isTheme = (value: unknown): value is Theme => (themes as readonly unknown[]).includes(value)

/** Kullanıcının seçimi. Seçim yoksa cihazın teması kullanılır. */
export function savedTheme(): Theme {
  const saved = readTheme()
  return isTheme(saved) ? saved : 'auto'
}

/** Ekranda geçerli olan seçim. Tarayıcı kaydı engellese de doğrudur. */
export function activeTheme(): Theme {
  const applied = document.documentElement.dataset.theme
  return isTheme(applied) ? applied : 'auto'
}

/** Temayı sayfaya uygular. Renkler `styles/tokens.css` içindeki `color-scheme` ile değişir. */
export function applyTheme(theme: Theme = savedTheme()) {
  const root = document.documentElement
  if (theme === 'auto') delete root.dataset.theme
  else root.dataset.theme = theme
  // Tarayıcı çubuğunun rengi de seçilen temaya uyar.
  document.querySelectorAll<HTMLMetaElement>('meta[data-theme-color]').forEach((meta) => {
    const scheme = meta.dataset.themeColor
    if (theme === 'auto') meta.media = `(prefers-color-scheme: ${scheme})`
    else meta.media = scheme === theme ? 'all' : 'not all'
  })
}

/** Kullanıcının seçimini uygular ve sonraki açılışlar için saklar. */
export function setTheme(theme: Theme) {
  rememberTheme(theme)
  applyTheme(theme)
}
