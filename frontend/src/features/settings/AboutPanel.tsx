import { ArrowUpRight, ChevronRight } from 'lucide-react'
import { Link } from 'react-router-dom'
import { useI18n } from '../../i18n'
import './settings.css'

export function AboutPanel({ policyPath }: { policyPath: string }) {
  const { t } = useI18n()
  return (
    <section className="panel settings-panel" aria-labelledby="about-title">
      <h2 id="about-title">{t('settings.about')}</h2>
      <Link className="settings-row" to={policyPath}>
        {t('privacy.title')}
        <ChevronRight size={18} aria-hidden="true" />
      </Link>
      <a className="settings-row" href="/licenses.txt" target="_blank" rel="noreferrer">
        {t('settings.licenses')}
        <span className="sr-only">{t('settings.newTab')}</span>
        <ArrowUpRight size={18} aria-hidden="true" />
      </a>
      <p className="settings-row">
        {t('settings.version')} <span>{__APP_VERSION__}</span>
      </p>
    </section>
  )
}
