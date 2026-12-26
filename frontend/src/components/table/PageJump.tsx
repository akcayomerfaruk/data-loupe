import { useId, useRef, useState } from 'react'
import { ArrowRight, Ellipsis } from 'lucide-react'
import { useI18n } from '../../i18n'
import { FieldWarning, type Warning } from '../FieldWarning'

export function PageJump({ pages, onPage }: { pages: number; onPage: (page: number) => void }) {
  const { t } = useI18n()
  const id = useId()
  const trigger = useRef<HTMLButtonElement>(null)
  const [warning, setWarning] = useState<Warning | null>(null)
  return (
    <>
      <button type="button" ref={trigger} popoverTarget={id} aria-label={t('pagination.jump')}>
        <Ellipsis size={16} aria-hidden="true" />
      </button>
      <form
        id={id}
        popover="auto"
        className="page-jump"
        noValidate
        onBeforeToggle={(event) => {
          // İçindeki uyarı balonunun olayları da buraya gelir.
          if (event.target !== event.currentTarget) return
          if (event.newState !== 'open' || !trigger.current) return
          const rect = trigger.current.getBoundingClientRect()
          const form = event.currentTarget
          form.reset()
          form.style.left =
            Math.max(8, Math.min(rect.left, document.documentElement.clientWidth - 200)) + 'px'
          form.style.bottom = window.innerHeight - rect.top + 6 + 'px'
        }}
        onToggle={(event) => {
          if (event.target !== event.currentTarget) return
          if (event.newState === 'open')
            event.currentTarget.querySelector('input')?.focus({ preventScroll: true })
          else setWarning(null)
        }}
        onSubmit={(event) => {
          event.preventDefault()
          const field = event.currentTarget.querySelector('input')!
          if (!field.validity.valid) {
            const text = field.value ? t('pagination.outOfRange', { pages }) : t('common.required')
            return setWarning({ field, text })
          }
          const target = Number(field.value)
          event.currentTarget.hidePopover()
          onPage(target - 1)
        }}
      >
        <label className="required" htmlFor={id + '-page'}>
          {t('pagination.jumpRange', { pages })}
        </label>
        <input
          id={id + '-page'}
          type="number"
          inputMode="numeric"
          required
          min={1}
          max={pages}
          name="page"
        />
        <button aria-label={t('pagination.go')} type="submit">
          <ArrowRight size={16} />
        </button>
        <FieldWarning warning={warning} setWarning={setWarning} />
      </form>
    </>
  )
}
