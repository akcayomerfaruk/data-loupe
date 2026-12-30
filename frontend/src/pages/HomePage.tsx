import { useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import { demoInfo } from '../engine/demo'
import { latestUpload, useWorkspaces } from '../features/datasets/workspaceContext'
import { readActiveDataset, rememberActiveDataset } from '../storage'
import { useI18n } from '../i18n'
import { paths } from './paths'

/** `/` adresi: son açılan veri setine, hiç açılmamışsa açılış ekranına yönlendirir. */
export function HomePage() {
  const { t } = useI18n()
  const { status, workspaces, openDataset, setError } = useWorkspaces()
  const navigate = useNavigate()

  useEffect(() => {
    if (status === 'loading') return
    let cancelled = false
    async function redirect() {
      const activeId = readActiveDataset()
      const active = workspaces.find(({ id }) => id === activeId) ?? latestUpload(workspaces)
      const failure = active ? await openDataset(active) : null
      if (cancelled) return
      if (failure) {
        rememberActiveDataset(demoInfo.id)
        setError({ key: 'errors.lastDatasetFailed' })
      }
      // Kayıtlar okunamadıysa, daha önce dosya açmış kullanıcı ilk kez geliyormuş gibi karşılanmaz.
      const first = !active && !(status === 'failed' && activeId)
      const target = active && !failure ? active.id : demoInfo.id
      void navigate(first ? paths.welcome : paths.overview(target), { replace: true })
    }
    void redirect()
    return () => {
      cancelled = true
    }
  }, [status, workspaces, openDataset, setError, navigate])

  return <p role="status">{t('app.opening')}</p>
}
