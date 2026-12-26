import { useEffect } from 'react'
import { useI18n } from '../i18n'

/** Başlık tarayıcı geçmişine yazılır, bu yüzden dosya ve sütun adı içermez. */
export function useDocumentTitle(...parts: string[]) {
  const { t } = useI18n()
  const title = [...parts, t('app.name')].join(' · ')
  useEffect(() => {
    document.title = title
  }, [title])
}
