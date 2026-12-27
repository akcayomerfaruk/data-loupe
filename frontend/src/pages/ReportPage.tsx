import { useMemo, type ReactNode } from 'react'
import type { Dataset, DatasetNote, FindingMark, ReportSettings } from '../engine/types'
import type { Findings } from '../features/findings/useFindings'
import { describeNotes } from '../features/notes/describeNotes'
import { DatasetReport } from '../features/report/DatasetReport'
import { useI18n, type Message } from '../i18n'

/** Rapor, bulguları ve notları kendi özelliklerinden alır. */
export function ReportPage({
  dataset,
  findings: { report, failed, retry },
  notes,
  marks,
  settings,
  onSettings,
  heading,
  onNotify,
}: {
  dataset: Dataset
  findings: Findings
  notes: DatasetNote[]
  marks: Record<string, FindingMark>
  settings?: ReportSettings
  onSettings: (settings: ReportSettings) => void
  /** Sayfanın başlığı. Düğmeler onun yanında durur. */
  heading: ReactNode
  onNotify: (message: Message) => void
}) {
  const i18n = useI18n()
  const items = useMemo(
    () =>
      describeNotes(i18n, dataset, notes).map(({ note, title, excerpt, scope }) => ({
        key: 'note:' + note.id,
        title,
        scope,
        text: excerpt,
      })),
    [i18n, dataset, notes],
  )
  return (
    <DatasetReport
      onNotify={onNotify}
      dataset={dataset}
      findings={report}
      findingsFailed={failed}
      onRetry={retry}
      marks={marks}
      settings={settings}
      onSettings={onSettings}
      notes={items}
      heading={heading}
    />
  )
}
