import { useEffect, useState } from 'react'
import { Check, Copy } from 'lucide-react'
import { useI18n } from '../i18n'

/** Metni panoya veren düğme. Kopyalama işini, cihaza ulaşabilen özellik yapar. */
export function CopyButton({
  label,
  onCopy,
}: {
  label: string
  /** Kopyalandıysa `true` döner. */
  onCopy: () => Promise<boolean>
}) {
  const { t } = useI18n()
  const [state, setState] = useState<'idle' | 'copied' | 'failed'>('idle')
  useEffect(() => {
    if (state !== 'copied') return
    const timer = window.setTimeout(() => setState('idle'), 3000)
    return () => window.clearTimeout(timer)
  }, [state])
  const copied = state === 'copied'
  return (
    <>
      <button
        type="button"
        className="secondary-button"
        onClick={() => void onCopy().then((done) => setState(done ? 'copied' : 'failed'))}
      >
        {copied ? <Check size={17} aria-hidden="true" /> : <Copy size={17} aria-hidden="true" />}
        {copied ? t('common.copied') : label}
      </button>
      <span className="sr-only" role="status">
        {copied ? t('common.copied') : null}
      </span>
      {state === 'failed' ? (
        <p className="copy-failure" role="alert">
          {t('common.copyFailed')}
        </p>
      ) : null}
    </>
  )
}
