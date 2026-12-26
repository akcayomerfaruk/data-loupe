import { useId, type ReactNode } from 'react'
import './charts.css'

export interface ChartHeading {
  title: string
  /** Sağ üstte duran araç: sütun, grup veya ölçek seçimi. */
  action?: ReactNode
}

/** Bütün grafiklerin ortak kartı: başlık, tek satır özet, grafik ve varsa not. */
export function ChartFrame({
  title,
  action,
  summary,
  note,
  children,
}: ChartHeading & { summary?: ReactNode; note?: ReactNode; children?: ReactNode }) {
  const titleId = useId()
  return (
    <figure className="panel chart-card" aria-labelledby={titleId}>
      <header className="chart-header">
        <div>
          <h2 id={titleId}>{title}</h2>
          {summary ? <p className="chart-summary">{summary}</p> : null}
        </div>
        {action}
      </header>
      {children ? <div className="chart-body">{children}</div> : null}
      {note ? <p className="chart-note">{note}</p> : null}
    </figure>
  )
}
