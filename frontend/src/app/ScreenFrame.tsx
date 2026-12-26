import type { ReactNode } from 'react'
import { Notice } from '../components/Notice'
import { useWorkspaces } from '../features/datasets/workspaceContext'
import { useI18n } from '../i18n'
import { WorkspaceHeader, type ActiveScreen } from './WorkspaceHeader'

/** Her ekranda ortak olan üst çubuk, menü, hata satırı ve ana alan. */
export function ScreenFrame({
  active,
  onDatasets,
  menu = true,
  unsavedId,
  focused,
  children,
}: {
  active?: ActiveScreen
  onDatasets?: boolean
  menu?: boolean
  /** Son değişikliği tarayıcıya yazılamayan veri seti. */
  unsavedId?: string
  /** Telefonda üst çubuk ve menü gizlenir, ekrandan geri düğmesiyle çıkılır. */
  focused?: boolean
  children: ReactNode
}) {
  const { t, text } = useI18n()
  const { error, retrySave, busy } = useWorkspaces()
  return (
    <div className="app" data-menu={menu} data-focused={focused}>
      <a className="skip-link" href="#main">
        {t('app.skipLink')}
      </a>
      <WorkspaceHeader active={active} onDatasets={onDatasets} menu={menu} />
      <main id="main" className="main-content" tabIndex={-1}>
        <div className="content">
          {error ? <Notice>{text(error)}</Notice> : null}
          {unsavedId ? (
            <Notice
              action={{
                label: t('common.retry'),
                busy,
                run: () => void retrySave(unsavedId),
              }}
            >
              {t('errors.saveFailed')}
            </Notice>
          ) : null}
          {children}
        </div>
      </main>
    </div>
  )
}
