import { useSyncExternalStore } from 'react'
import { readLanguage, rememberLanguage } from '../storage'
import { createI18n, languages, type I18n, type Language } from './i18n'

const isLanguage = (value: unknown): value is Language =>
  (languages as readonly unknown[]).includes(value)

/** Cihazın tercih sırasındaki ilk desteklenen dil. Hiçbiri yoksa İngilizce. */
export function matchLanguage(preferred: readonly string[]): Language {
  for (const tag of preferred) {
    const base = tag.toLowerCase().split('-')[0]
    if (isLanguage(base)) return base
  }
  return 'en'
}

function initialLanguage() {
  const saved = readLanguage()
  return isLanguage(saved) ? saved : matchLanguage(navigator.languages)
}

let current: I18n | undefined
const listeners = new Set<() => void>()

function getI18n() {
  return (current ??= createI18n(initialLanguage()))
}

function subscribe(listener: () => void) {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

/** Kullanıcının seçimini uygular ve sonraki açılışlar için saklar. */
export function setLanguage(language: Language) {
  rememberLanguage(language)
  if (getI18n().language === language) return
  current = createI18n(language)
  listeners.forEach((listener) => listener())
}

/** Dil değişince bileşeni yeniden çizer. Dönen nesne aynı dilde hep aynıdır. */
export const useI18n = () => useSyncExternalStore(subscribe, getI18n)
