const activeKey = 'veri-atlasi.active.v1'
const languageKey = 'veri-atlasi.language.v1'
const themeKey = 'veri-atlasi.theme.v1'
const scrollKey = 'veri-atlasi.scroll.v1'

// Tarayıcı depolamayı kapatmış olabilir. O zaman tercihler yalnızca bu oturumda geçerlidir.
function attempt<Value>(action: () => Value): Value | null {
  try {
    return action()
  } catch {
    return null
  }
}

export const readActiveDataset = () => attempt(() => localStorage.getItem(activeKey))

export function rememberActiveDataset(id: string) {
  attempt(() => localStorage.setItem(activeKey, id))
}

export function forgetActiveDataset() {
  attempt(() => localStorage.removeItem(activeKey))
}

export const readLanguage = () => attempt(() => localStorage.getItem(languageKey))

export function rememberLanguage(language: string) {
  attempt(() => localStorage.setItem(languageKey, language))
}

export const readTheme = () => attempt(() => localStorage.getItem(themeKey))

export function rememberTheme(theme: string) {
  attempt(() => localStorage.setItem(themeKey, theme))
}

/** Ekranların kaydırma konumları. Sekme kapanınca silinir. */
export function readScrollPositions() {
  const stored = attempt(
    () => JSON.parse(sessionStorage.getItem(scrollKey) ?? '{}') as Record<string, number>,
  )
  return stored ?? {}
}

export function rememberScrollPositions(positions: Record<string, number>) {
  attempt(() => sessionStorage.setItem(scrollKey, JSON.stringify(positions)))
}
