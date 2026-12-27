import { ChevronRight, Table2 } from 'lucide-react'
import { useI18n } from '../../i18n'
import { FileName } from './ImportProgress'
import './welcome.css'

/** Excel dosyasındaki dolu sayfalar. Her sayfa ayrı bir dosya gibi açılır. */
export function SheetChoice({
  name,
  sheets,
  onChoose,
  onCancel,
}: {
  name: string
  sheets: string[]
  onChoose: (sheet: string) => void
  onCancel: () => void
}) {
  const { t } = useI18n()
  return (
    <div className="import-screen">
      <h1 className="page-heading" tabIndex={-1}>
        {t('sheets.title')}
      </h1>
      <section className="panel import-card">
        <FileName>{name}</FileName>
        <p className="sheet-hint">{t('sheets.text', { count: sheets.length })}</p>
        <ul className="sheet-list">
          {sheets.map((sheet) => (
            <li key={sheet}>
              <button type="button" onClick={() => onChoose(sheet)}>
                <Table2 size={18} aria-hidden="true" />
                <span translate="no">{sheet}</span>
                <ChevronRight size={18} aria-hidden="true" />
              </button>
            </li>
          ))}
        </ul>
        <div className="import-actions">
          <button type="button" className="secondary-button" onClick={onCancel}>
            {t('common.cancel')}
          </button>
        </div>
      </section>
    </div>
  )
}
