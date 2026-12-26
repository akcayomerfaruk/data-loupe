import { useState } from 'react'
import { Download } from 'lucide-react'
import { Dialog } from '../../components/Dialog'
import { useI18n } from '../../i18n'
import { checkFiles, explainFailure, maxFileSizeMb, type ImportFailure } from './importFailure'
import { OpenFileButton } from './OpenFileButton'
import { useFileDrop } from './useFileDrop'
import './addFile.css'

/** Dosya buraya bırakılır veya seçilir. Okunmadan anlaşılan sorunlar pencerenin içinde yazar. */
export function AddFileDialog({
  onFiles,
  onDismiss,
}: {
  onFiles: (files: File[]) => void
  onDismiss: () => void
}) {
  const { t, text } = useI18n()
  const [problem, setProblem] = useState<ImportFailure | null>(null)
  function receive(files: File[]) {
    if (!files.length) return
    const found = checkFiles(files)
    setProblem(found)
    if (!found) onFiles(files)
  }
  const dragging = useFileDrop(receive)
  const failure = problem && explainFailure(problem)
  return (
    <Dialog title={t('upload.add')} className="add-file" onDismiss={onDismiss}>
      <div className="dialog-body">
        <div className="drop-zone" data-dragging={dragging}>
          <span className="drop-icon">
            <Download size={28} aria-hidden="true" />
          </span>
          <p className="drop-text">
            <strong>{t(dragging ? 'upload.drop' : 'upload.dropHere')}</strong>
            <span>{t('upload.or')}</span>
          </p>
          <OpenFileButton className="primary-button" onFiles={receive}>
            <span className="wide-label">{t('upload.choose')}</span>
            <span className="narrow-label">{t('upload.chooseShort')}</span>
          </OpenFileButton>
        </div>
        {failure ? (
          <p className="dialog-error" role="alert">
            <strong>{text(failure.title)}</strong> {text(failure.text)}
          </p>
        ) : null}
        <p className="drop-limit">{t('upload.limit', { size: maxFileSizeMb })}</p>
      </div>
    </Dialog>
  )
}
