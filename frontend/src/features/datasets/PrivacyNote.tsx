import { Lock } from 'lucide-react'
import { useI18n } from '../../i18n'

export function PrivacyNote() {
  const { t } = useI18n()
  return (
    <p className="privacy-note">
      <Lock size={20} aria-hidden="true" />
      {t('upload.privacy')}
    </p>
  )
}
