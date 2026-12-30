import { useEffect, useState } from 'react'
import { ShieldCheck } from 'lucide-react'
import { demoInfo } from '../engine/demo'
import { useI18n } from '../i18n'
import { paths } from '../pages/paths'
import { forgetActiveDataset, storage } from '../storage'

/** Beklenmeyen bir hatada boş sayfa yerine çıkış yollarını gösterir. */
export function RootError() {
  const { t } = useI18n()
  // Kayıtların durduğu ancak okunabildiyse söylenir.
  const [records, setRecords] = useState<'checking' | 'safe' | 'unreadable'>('checking')
  useEffect(() => {
    let closed = false
    // Hatayı son açılan dosya veriyorsa ana sayfa yeniden ona gitmesin.
    forgetActiveDataset()
    storage.listWorkspaces().then(
      () => closed || setRecords('safe'),
      () => closed || setRecords('unreadable'),
    )
    return () => {
      closed = true
    }
  }, [])
  return (
    <main className="content">
      <section className="panel page-message">
        <h1 className="page-heading">{t('crash.title')}</h1>
        <p>{t('crash.text')}</p>
        <p className="page-message-note" role="status">
          {records === 'checking' ? null : (
            <>
              {records === 'safe' ? <ShieldCheck size={20} aria-hidden="true" /> : null}
              {t(records === 'safe' ? 'crash.safe' : 'crash.unreadable')}
            </>
          )}
        </p>
        {/* Uygulamanın durumu bozulduğu için bağlantılar sayfayı baştan yükler. */}
        <div className="page-message-actions">
          <a
            className="secondary-button"
            href={records === 'unreadable' ? paths.overview(demoInfo.id) : paths.datasets}
          >
            {t(records === 'unreadable' ? 'crash.sample' : 'crash.files')}
          </a>
          <button
            type="button"
            className="primary-button"
            onClick={() => {
              window.location.reload()
            }}
          >
            {t('common.retry')}
          </button>
        </div>
      </section>
    </main>
  )
}
