import type { ReactNode } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { demo } from '../engine/demo'
import { openFindings } from '../engine/priority'
import { useWorkspaces } from '../features/datasets/workspaceContext'
import { knownFindings } from '../features/findings/useFindings'
import { useI18n } from '../i18n'
import { DatasetsPage } from '../pages/DatasetsPage'
import { HomePage } from '../pages/HomePage'
import { NotFoundPage } from '../pages/NotFoundPage'
import { PrivacyPage } from '../pages/PrivacyPage'
import { paths } from '../pages/paths'
import { WelcomePage } from '../pages/WelcomePage'
import { readActiveDataset } from '../storage'
import { ScreenFrame } from './ScreenFrame'
import { useShell } from './shellContext'
import { shownDataset } from './shownDataset'
import { useDocumentTitle } from './useDocumentTitle'
import { useScreenPosition } from './useScreenPosition'

export function HomeScreen() {
  useDocumentTitle()
  // Hangi dosyanın açılacağı bir an sonra belli olur, üst çubuk o sırada değişip durmasın.
  return (
    <ScreenFrame menu={false}>
      <HomePage />
    </ScreenFrame>
  )
}

/** `/welcome`: açılış. Yükleme ve dosya hatası da aynı adreste görünür. */
export function WelcomeScreen() {
  const i18n = useI18n()
  const { t } = i18n
  const { importing, cancelImport, clearImport } = useWorkspaces()
  const { importFiles } = useShell()
  const { key, state } = useLocation()
  const navigate = useNavigate()
  const phase = importing?.status ?? 'idle'
  const titles = {
    idle: [],
    running: [t('progress.title')],
    failed: [t('importFailure.title')],
  }
  useDocumentTitle(...titles[phase])
  useScreenPosition(`${key}-${phase}`, `welcome-${phase}`)

  function cancel() {
    if (!(state as { returns?: boolean } | null)?.returns) {
      clearImport()
      return
    }
    cancelImport()
    void navigate(-1)
  }

  return (
    <ScreenFrame menu={false}>
      <WelcomePage
        importing={importing}
        sample={shownDataset(demo, undefined, i18n)}
        onFiles={importFiles}
        onCancel={cancel}
      />
    </ScreenFrame>
  )
}

/** `/datasets`: dosyalar ve ayarlar. */
export function DatasetsScreen() {
  const { t } = useI18n()
  const { importFiles, deleteDataset } = useShell()
  const { key } = useLocation()
  useDocumentTitle(t('datasets.title'))
  useScreenPosition(key, 'datasets')
  return (
    <SettingsFrame>
      <DatasetsPage onFiles={importFiles} onDelete={deleteDataset} />
    </SettingsFrame>
  )
}

/** `/privacy`: gizlilik politikası. Adresi dışarıdan da açılır. */
export function PrivacyScreen() {
  const { t } = useI18n()
  const { key } = useLocation()
  useDocumentTitle(t('privacy.title'))
  useScreenPosition(key, 'privacy')
  return (
    <SettingsFrame>
      <PrivacyPage />
    </SettingsFrame>
  )
}

/** Dosyalar ve gizlilik sayfaları. Açık veri seti varsa menüde onun sekmeleri de bulunur. */
function SettingsFrame({ children }: { children: ReactNode }) {
  const i18n = useI18n()
  const { workspaces, activeId, opened } = useWorkspaces()
  const { pathname } = useLocation()
  const active = workspaces.find(({ id }) => id === activeId)
  const source = opened.find(({ id }) => id === activeId)
  const report = source && knownFindings(shownDataset(source, active?.overrides, i18n))
  return (
    <ScreenFrame
      onDatasets
      active={
        active && {
          datasetId: active.id,
          datasetName: active.name,
          section: null,
          path: pathname,
          openFindings: report && openFindings(report, active.marks),
        }
      }
    >
      {children}
    </ScreenFrame>
  )
}

export function UnknownAddressScreen() {
  const { t } = useI18n()
  const { workspaces, activeId } = useWorkspaces()
  useDocumentTitle(t('notFound.page'))
  const last = activeId ?? readActiveDataset()
  const workspace = workspaces.find(({ id }) => id === last)
  return (
    <ScreenFrame>
      <NotFoundPage
        action={
          workspace && {
            to: paths.overview(workspace.id),
            label: t('notFound.continue', { name: workspace.name }),
          }
        }
      />
    </ScreenFrame>
  )
}
