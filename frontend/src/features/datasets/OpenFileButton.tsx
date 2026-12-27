import { useRef, type ReactNode } from 'react'
import { useI18n } from '../../i18n'

// Telefonlar uzantıyı değil türü tanır.
const accepted = [
  '.csv',
  '.xlsx',
  '.xlsm',
  'text/csv',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'application/vnd.ms-excel.sheet.macroEnabled.12',
].join()

/** CSV veya Excel dosyası seçtiren düğme. */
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
        name="file"
        accept={accepted}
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
