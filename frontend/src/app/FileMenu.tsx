import { useId, useRef, useState } from 'react'
import { Check, ChevronDown, File, Plus, Settings2 } from 'lucide-react'
import { Link } from 'react-router-dom'
import { AddFileDialog } from '../features/datasets/AddFileDialog'
import { useWorkspaces } from '../features/datasets/workspaceContext'
import { useI18n } from '../i18n'
import { paths } from '../pages/paths'
import { useShell } from './shellContext'

/** Üst çubuktaki açık dosya. Dokununca öbür dosyalar ve ayarlar açılır. */
export function FileMenu({ name, onDatasets }: { name: string; onDatasets: boolean }) {
  const { t, formatNumber } = useI18n()
  const { workspaces, activeId } = useWorkspaces()
  const id = useId()
  const trigger = useRef<HTMLButtonElement>(null)
  const menu = useRef<HTMLDivElement>(null)
  const { importFiles } = useShell()
  const [adding, setAdding] = useState(false)
  const close = () => menu.current?.hidePopover()
  return (
    <>
      <button
        ref={trigger}
        type="button"
        className="active-file"
        popoverTarget={id}
        title={name}
        data-current={onDatasets}
      >
        <File size={18} aria-hidden="true" />
        <span className="sr-only">{t('app.activeFile')}</span>
        <span translate="no">{name}</span>
        <ChevronDown size={16} aria-hidden="true" />
      </button>
      <div
        ref={menu}
        id={id}
        popover="auto"
        className="file-menu"
        onBeforeToggle={(event) => {
          if (event.newState !== 'open' || !trigger.current) return
          const rect = trigger.current.getBoundingClientRect()
          const { style } = event.currentTarget
          style.top = `${rect.bottom + 6}px`
          // Kısa pencerede yalnızca dosya listesi kayar, alttaki düğmeler görünür kalır.
          style.maxHeight = `calc(100dvh - ${rect.bottom + 14}px)`
          style.right = `${Math.max(8, document.documentElement.clientWidth - rect.right)}px`
        }}
        onToggle={(event) => {
          if (event.newState === 'open')
            event.currentTarget
              .querySelector('[aria-current="true"]')
              ?.scrollIntoView({ block: 'nearest' })
        }}
      >
        <nav aria-label={t('app.files')}>
          <p className="list-heading" aria-hidden="true">
            {t('app.files')}
            <span className="count-badge">{formatNumber(workspaces.length)}</span>
          </p>
          <ul>
            {workspaces.map((workspace) => (
              <li key={workspace.id}>
                <Link
                  className="list-row"
                  to={paths.overview(workspace.id)}
                  aria-current={workspace.id === activeId ? 'true' : undefined}
                  onClick={close}
                >
                  <span translate="no">{workspace.name}</span>
                  {workspace.id === activeId ? <Check size={17} aria-hidden="true" /> : null}
                </Link>
              </li>
            ))}
          </ul>
          {/* Dosyalar sayfasında ikisi de zaten ekrandadır. */}
          {onDatasets ? null : (
            <div className="file-menu-actions">
              <button
                type="button"
                className="list-row"
                onClick={() => {
                  close()
                  setAdding(true)
                }}
              >
                <Plus size={18} aria-hidden="true" />
                <span>{t('upload.add')}</span>
              </button>
              <Link className="list-row" to={paths.datasets} onClick={close}>
                <Settings2 size={18} aria-hidden="true" />
                <span>{t('datasets.title')}</span>
              </Link>
            </div>
          )}
        </nav>
      </div>
      {adding ? <AddFileDialog onFiles={importFiles} onDismiss={() => setAdding(false)} /> : null}
    </>
  )
}
