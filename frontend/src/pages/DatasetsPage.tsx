import { DatasetList } from '../features/datasets/DatasetList'
import type { Workspace } from '../engine/types'
import { AboutPanel } from '../features/settings/AboutPanel'
import { AppearancePanel } from '../features/settings/AppearancePanel'
import { useI18n } from '../i18n'
import { paths } from './paths'

export function DatasetsPage({
  onFiles,
  onDelete,
}: {
  onFiles: (files: File[]) => void
  onDelete: (workspace: Workspace) => Promise<boolean>
}) {
  const { t } = useI18n()
  return (
    <>
      <div className="page-title">
        <h1 className="page-heading section-enter" tabIndex={-1}>
          {t('datasets.title')}
        </h1>
      </div>
      <div className="settings-page section-enter">
        <DatasetList pathOf={paths.overview} onFiles={onFiles} onDelete={onDelete} />
        <div>
          <AppearancePanel />
          <AboutPanel policyPath={paths.privacy} />
        </div>
      </div>
    </>
  )
}
