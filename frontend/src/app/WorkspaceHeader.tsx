import './shell.css'
import { ChartNoAxesColumn, File } from 'lucide-react'
import { Link } from 'react-router-dom'
import { useI18n } from '../i18n'
import { paths, type Section } from '../pages/paths'
import { useSlidingIndicator } from '../components/useSlidingIndicator'
import { FileMenu } from './FileMenu'
import { sectionIcons, sectionKeys } from './sections'

export interface ActiveScreen {
  datasetId: string
  datasetName: string
  section: Section | null
  path: string
  /** Henüz bakılmamış bulgular. Hesap sürerken yoktur. */
  openFindings?: number
}

interface Props {
  /** Açık veri seti. Yoksa sekmeler de yoktur. */
  active?: ActiveScreen
  /** Dosyalar sayfası mı açık? */
  onDatasets?: boolean
  menu: boolean
}

export function WorkspaceHeader({ active, onDatasets = false, menu }: Props) {
  const { t, formatNumber } = useI18n()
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
            <ChartNoAxesColumn size={22} strokeWidth={2.35} aria-hidden="true" />
          </span>
          <strong>{t('app.name')}</strong>
        </div>
        {menu && active ? (
          <nav className="navigation" aria-label={t('app.navigation')} ref={navigation}>
            <span className="navigation-indicator" ref={indicator} aria-hidden="true" />
            {sectionKeys.map((key) => {
              const Icon = sectionIcons[key]
              const current = key === section
              const count = key === 'findings' ? active.openFindings : undefined
              return (
                <Link
                  key={key}
                  // Açık sekmeye basmak, seçili sütunu veya kontrolü değiştirmez.
                  to={current ? active.path : paths[key](active.datasetId)}
                  aria-current={current ? 'page' : undefined}
                  aria-describedby={count ? 'open-findings' : undefined}
                >
                  <span className="navigation-icon">
                    <Icon size={18} aria-hidden="true" />
                  </span>
                  {t(`menu.${key}`)}
                  {count ? (
                    <span className="navigation-badge" aria-hidden="true">
                      {formatNumber(count)}
                    </span>
                  ) : null}
                </Link>
              )
            })}
            {/* Sekmenin adı değil, açıklamasıdır: ekran okuyucu addan sonra söyler. */}
            <span id="open-findings" hidden>
              {t('findings.openCount', { count: active.openFindings ?? 0 })}
            </span>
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
