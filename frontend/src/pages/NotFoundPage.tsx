import { Link } from 'react-router-dom'
import { useI18n } from '../i18n'
import { paths } from './paths'

interface Props {
  title?: string
  children?: string
  /** En işe yarar çıkış. Verilmezse ana sayfaya dönülür. */
  action?: { to: string; label: string }
  onRetry?: () => void
}

export function NotFoundPage({ title, children, action, onRetry }: Props) {
  const { t } = useI18n()
  return (
    <section className="panel page-message">
      <h1 className="page-heading" tabIndex={-1}>
        {title ?? t('notFound.page')}
      </h1>
      <p>{children ?? t('notFound.pageText')}</p>
      <div className="page-message-actions">
        <Link className="secondary-button" to={paths.datasets}>
          {t('notFound.files')}
        </Link>
        {onRetry ? (
          <button type="button" className="secondary-button" onClick={onRetry}>
            {t('common.retry')}
          </button>
        ) : null}
        <Link className="primary-button" to={action?.to ?? '/'}>
          {action?.label ?? t('notFound.home')}
        </Link>
      </div>
    </section>
  )
}
