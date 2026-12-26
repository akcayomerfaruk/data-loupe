import { useRef, type ReactNode } from 'react'
import { useI18n } from '../../i18n'

/** CSV seçtiren düğme. */
export function OpenFileButton({
  className,
  children,
  onFiles,
}: {
  className: string
  children: ReactNode
  onFiles: (files: File[]) => void
}) {
  const { t } = useI18n()
  const input = useRef<HTMLInputElement>(null)
  return (
    <>
      <input
        ref={input}
        type="file"
        name="csv"
        accept=".csv,text/csv"
        aria-label={t('upload.input')}
        hidden
        onChange={(event) => {
          const files = Array.from(event.currentTarget.files ?? [])
          // Aynı dosya düzeltilip yeniden seçilebilsin.
          event.currentTarget.value = ''
          onFiles(files)
        }}
      />
      <button type="button" className={className} onClick={() => input.current?.click()}>
        {children}
      </button>
    </>
  )
}
