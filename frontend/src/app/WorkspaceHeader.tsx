import './shell.css'
import { File } from 'lucide-react'
import { Link } from 'react-router-dom'
import { useI18n } from '../i18n'
import { paths, type Section } from '../pages/paths'
import { Logo } from '../components/Logo'
import { useSlidingIndicator } from '../components/useSlidingIndicator'
import { FileMenu } from './FileMenu'
import { sectionIcons, sectionKeys } from './sections'

export interface ActiveScreen {
  datasetId: string
  datasetName: string
  section: Section | null
  path: string
}

interface Props {
  /** Açık veri seti. Yoksa sekmeler de yoktur. */
  active?: ActiveScreen
  /** Dosyalar sayfası mı açık? */
  onDatasets?: boolean
  menu: boolean
}

export function WorkspaceHeader({ active, onDatasets = false, menu }: Props) {
  const { t } = useI18n()
  const section = onDatasets ? null : active?.section

  const [navigation, indicator] = useSlidingIndicator<HTMLElement>(
    'a[aria-current="page"]',
    section,
  )

  return (
    <header className="workspace-header">
      <div className="workspace-bar">
        <div className="brand">
          <span className="brand-symbol">
            <Logo size={24} />
          </span>
          <strong>{t('app.name')}</strong>
        </div>
        {menu && active ? (
          <nav className="navigation" aria-label={t('app.navigation')} ref={navigation}>
            <span className="navigation-indicator" ref={indicator} aria-hidden="true" />
            {sectionKeys.map((key) => {
              const Icon = sectionIcons[key]
              const current = key === section
              return (
                <Link
                  key={key}
                  // Açık sekmeye basmak, seçili sütunu veya kontrolü değiştirmez.
                  to={current ? active.path : paths[key](active.datasetId)}
                  aria-current={current ? 'page' : undefined}
                >
                  <span className="navigation-icon">
                    <Icon size={18} aria-hidden="true" />
                  </span>
                  {t(`menu.${key}`)}
                </Link>
              )
            })}
          </nav>
        ) : null}
        {menu ? (
          active ? (
            <FileMenu name={active.datasetName} onDatasets={onDatasets} />
          ) : (
            <Link
              className="active-file"
              to={paths.datasets}
              aria-current={onDatasets ? 'page' : undefined}
            >
              <File size={18} aria-hidden="true" />
              <span>{t('datasets.title')}</span>
            </Link>
          )
        ) : null}
      </div>
    </header>
  )
}
