import type { Dataset } from '../engine/types'
import { ImportProblem } from '../features/datasets/ImportProblem'
import { ImportProgress } from '../features/datasets/ImportProgress'
import { SheetChoice } from '../features/datasets/SheetChoice'
import { useFileDrop } from '../features/datasets/useFileDrop'
import { Welcome } from '../features/datasets/Welcome'
import type { ImportState } from '../features/datasets/workspaceContext'
import { paths } from './paths'

export function WelcomePage({
  importing,
  sample,
  onFiles,
  onCancel,
}: {
  importing: ImportState | null
  /** Ekranda görünen adlarıyla örnek veri. */
  sample: Dataset
  onFiles: (files: File[], sheet?: string) => void
  onCancel: () => void
}) {
  const running = importing?.status === 'running'
  const dragging = useFileDrop(running ? null : onFiles)
  const samplePath = paths.overview(sample.id)
  if (running)
    return <ImportProgress name={importing.name} stage={importing.stage} onCancel={onCancel} />
  if (importing?.status === 'choosing')
    return (
      <SheetChoice
        name={importing.name}
        sheets={importing.sheets}
        onChoose={(sheet) => onFiles([importing.file], sheet)}
        onCancel={onCancel}
      />
    )
  if (importing)
    return (
      <ImportProblem
        name={importing.name}
        failure={importing.failure}
        samplePath={samplePath}
        onFiles={onFiles}
      />
    )
  return <Welcome dragging={dragging} sample={sample} samplePath={samplePath} onFiles={onFiles} />
}
