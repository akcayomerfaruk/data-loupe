import { useState } from 'react'
import { Segmented } from '../../components/Segmented'
import { languages, setLanguage, useI18n } from '../../i18n'
import { activeTheme, setTheme, themes } from './theme'
import './settings.css'

export function AppearancePanel() {
  const { t, language } = useI18n()
  const [theme, setChosenTheme] = useState(activeTheme)
  return (
    <section className="panel settings-panel" aria-labelledby="appearance-title">
      <h2 id="appearance-title">{t('settings.appearance')}</h2>
      <div className="appearance-options">
        <Segmented
          label={t('settings.theme')}
          showLabel
          name="theme"
          value={theme}
          options={themes.map((value) => ({ value, label: t(`settings.themes.${value}`) }))}
          onChange={(value) => {
            setTheme(value)
            setChosenTheme(value)
          }}
        />
        <Segmented
          label={t('settings.language')}
          showLabel
          name="language"
          value={language}
          options={languages.map((value) => ({
            value,
            label: t(`settings.languages.${value}`),
            lang: value,
          }))}
          onChange={setLanguage}
        />
      </div>
    </section>
  )
}
