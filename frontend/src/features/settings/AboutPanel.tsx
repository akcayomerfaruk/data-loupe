import { useState } from 'react'
import { ChevronRight } from 'lucide-react'
import { Link } from 'react-router-dom'
import { useI18n } from '../../i18n'
import { LicensesDialog } from './LicensesDialog'
import './settings.css'

export function AboutPanel({ policyPath }: { policyPath: string }) {
  const { t } = useI18n()
  const [licensesOpen, setLicensesOpen] = useState(false)
  return (
    <section className="panel settings-panel" aria-labelledby="about-title">
      <h2 id="about-title">{t('settings.about')}</h2>
      <Link className="settings-row" to={policyPath}>
        {t('privacy.title')}
        <ChevronRight size={18} aria-hidden="true" />
      </Link>
      <button
        type="button"
        className="settings-row"
        aria-haspopup="dialog"
        onClick={() => setLicensesOpen(true)}
      >
        {t('settings.licenses')}
        <ChevronRight size={18} aria-hidden="true" />
      </button>
      <p className="settings-row">
        {t('settings.version')} <span>{__APP_VERSION__}</span>
      </p>
      {licensesOpen ? <LicensesDialog onDismiss={() => setLicensesOpen(false)} /> : null}
    </section>
  )
}
