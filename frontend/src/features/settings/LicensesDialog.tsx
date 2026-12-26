import { ChevronDown } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Dialog } from '../../components/Dialog'
import { useI18n } from '../../i18n'
import type { licenses } from './licenses'

/** Metinler uzun olduğu için yalnızca pencere açılınca yüklenir. */
export function LicensesDialog({ onDismiss }: { onDismiss: () => void }) {
  const { t } = useI18n()
  const [items, setItems] = useState<typeof licenses | 'loading' | 'failed'>('loading')

  useEffect(() => {
    let closed = false
    import('./licenses').then(
      (module) => closed || setItems(module.licenses),
      () => closed || setItems('failed'),
    )
    return () => {
      closed = true
    }
  }, [])

  return (
    <Dialog
      title={t('settings.licenses')}
      description={t('settings.licensesText')}
      className="licenses-dialog"
      onDismiss={onDismiss}
    >
      <div className="dialog-body">
        {items === 'loading' ? <p role="status">{t('settings.licensesLoading')}</p> : null}
        {items === 'failed' ? (
          <p className="dialog-error" role="alert">
            {t('settings.licensesFailed')}
          </p>
        ) : null}
        {typeof items === 'string'
          ? null
          : items.map(({ name, purpose, text }) => (
              <details key={name}>
                <summary>
                  <span>
                    <strong translate="no">{name}</strong>{' '}
                    <small>{t(`settings.purposes.${purpose}`)}</small>
                  </span>
                  <ChevronDown size={18} aria-hidden="true" />
                </summary>
                <pre translate="no" lang="en">
                  {text}
                </pre>
              </details>
            ))}
      </div>
    </Dialog>
  )
}
