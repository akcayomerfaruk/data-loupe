import { SearchField } from './SearchField'
import {
  Fragment,
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
} from 'react'
import { Check, ChevronDown, ChevronUp } from 'lucide-react'
import { foldSearch } from '../engine/text'
import { useI18n } from '../i18n'

type PickerValue = number | string

interface PickerOption<Value extends PickerValue> {
  value: Value
  label: string
  detail?: string
}

interface Props<Value extends PickerValue> {
  label: string
  value: Value
  options: PickerOption<Value>[]
  onChange: (value: Value) => void
  placement?: 'top' | 'bottom'
  searchable?: boolean
  placeholder?: string
  searchPlaceholder?: string
  /** Seçim yapılana kadar yanında zorunlu alan yıldızı durur. */
  required?: boolean
  /** Seçili adın yanında soluk yazılan ek bilgi, örneğin "9 / 19". */
  suffix?: string
  /** Listenin başında, "Önerilen" başlığı altında duran seçenekler. */
  suggested?: Value[]
  /** Önerilenlerden sonraki seçeneklerin başlığı. */
  restLabel?: string
}

const maxShownOptions = 80

export function SelectBox<Value extends PickerValue>({
  label,
  value,
  options,
  onChange,
  searchable = true,
  placement = 'bottom',
  placeholder,
  searchPlaceholder,
  required,
  suffix,
  suggested,
  restLabel,
}: Props<Value>) {
  const { t } = useI18n()
  const Chevron = placement === 'top' ? ChevronUp : ChevronDown
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState('')
  const [highlighted, setHighlighted] = useState(0)
  const root = useRef<HTMLDivElement>(null)
  const trigger = useRef<HTMLButtonElement>(null)
  const input = useRef<HTMLInputElement>(null)
  const list = useRef<HTMLUListElement>(null)
  const popover = useRef<HTMLDivElement>(null)
  const focusSearch = useRef(true)
  const listId = useId()
  const needle = searchable ? foldSearch(query) : ''
  const ordered = useMemo(() => {
    if (!suggested) return options
    const first = suggested.flatMap(
      (value) => options.find((option) => option.value === value) ?? [],
    )
    return [...first, ...options.filter((option) => !first.includes(option))]
  }, [options, suggested])
  const filtered = useMemo(
    () =>
      needle ? ordered.filter((option) => foldSearch(option.label).includes(needle)) : ordered,
    [needle, ordered],
  )
  // Arama yapılırken sonuçlar tek listedir.
  const suggestions = needle ? 0 : (suggested?.length ?? 0)
  const visible = searchable ? filtered.slice(0, maxShownOptions) : filtered
  const active = visible[highlighted] ? `${listId}-${highlighted}` : undefined
  const current = options.find((option) => option.value === value)
  const shownLabel = current?.label ?? placeholder ?? t('select.placeholder')

  useLayoutEffect(() => {
    if (!open) return
    const button = trigger.current
    const menu = popover.current
    if (!button || !menu) return
    const viewport = window.visualViewport
    const parentDialog = button.closest('dialog')
    const margin = 10
    const gap = 6
    const minimumRoom = 140
    // Aramasız liste kısadır: düğme dar olsa da en uzun seçenek tek satıra sığar.
    menu.style.width = 'max-content'
    const minimumWidth = searchable ? 225 : Math.ceil(menu.getBoundingClientRect().width)
    const viewBottom = () => (viewport?.offsetTop ?? 0) + (viewport?.height ?? window.innerHeight)

    function place() {
      if (!button || !menu) return
      const anchor = button.getBoundingClientRect()
      const viewLeft = viewport?.offsetLeft ?? 0
      const viewRight = viewLeft + (viewport?.width ?? document.documentElement.clientWidth)
      const below = viewBottom() - anchor.bottom - gap - margin
      const above = anchor.top - (viewport?.offsetTop ?? 0) - gap - margin
      const upward = placement === 'top' && (above >= minimumRoom || above >= below)
      const width = Math.min(
        Math.max(anchor.width, minimumWidth),
        viewRight - viewLeft - 2 * margin,
      )
      const left = Math.max(
        viewLeft + margin,
        Math.min(anchor.right - width, viewRight - margin - width),
      )
      menu.style.width = `${width}px`
      menu.style.left = `${left}px`
      menu.style.maxHeight = `${Math.max(0, Math.min(278, upward ? above : below))}px`
      menu.dataset.placement = upward ? 'top' : 'bottom'
      menu.style.bottom = upward ? window.innerHeight - anchor.top + gap + 'px' : 'auto'
      menu.style.top = upward ? 'auto' : `${anchor.bottom + gap}px`
    }

    function makeRoom() {
      if (!button || !menu) return
      if (
        placement === 'bottom' &&
        viewBottom() - button.getBoundingClientRect().bottom < minimumRoom + gap + margin
      ) {
        button.scrollIntoView({ block: 'center', inline: 'nearest', behavior: 'instant' })
        if (
          !parentDialog &&
          viewBottom() - button.getBoundingClientRect().bottom < minimumRoom + gap + margin
        ) {
          // The last row can be too close to the end of the document to scroll any further.
          menu.dataset.scrollRoom = ''
          button.scrollIntoView({ block: 'center', inline: 'nearest', behavior: 'instant' })
        }
      }
      place()
    }

    menu.showPopover?.()
    makeRoom()
    function placeOnScroll(event: Event) {
      if (!(event.target instanceof Node && menu?.contains(event.target))) place()
    }
    function closeOutside(event: PointerEvent) {
      if (event.target instanceof Node && !root.current?.contains(event.target)) setOpen(false)
    }
    function placeAfterAncestorAnimation(event: AnimationEvent) {
      if (event.target === parentDialog) makeRoom()
      else if (event.target instanceof Element && button && event.target.contains(button)) place()
    }
    document.addEventListener('pointerdown', closeOutside)
    document.addEventListener('animationend', placeAfterAncestorAnimation)
    window.addEventListener('resize', makeRoom)
    window.addEventListener('scroll', placeOnScroll, true)
    viewport?.addEventListener('resize', makeRoom)
    viewport?.addEventListener('scroll', place)
    const focusTarget = searchable && focusSearch.current ? input.current : list.current
    focusTarget?.focus({ preventScroll: true })
    return () => {
      if (menu.isConnected) menu.hidePopover?.()
      document.removeEventListener('pointerdown', closeOutside)
      document.removeEventListener('animationend', placeAfterAncestorAnimation)
      window.removeEventListener('resize', makeRoom)
      window.removeEventListener('scroll', placeOnScroll, true)
      viewport?.removeEventListener('resize', makeRoom)
      viewport?.removeEventListener('scroll', place)
    }
  }, [open, searchable, placement])

  useEffect(() => {
    const items = list.current
    const option = items?.querySelectorAll('[role=option]')[highlighted]
    if (!open || !items || !option) return
    const optionBounds = option.getBoundingClientRect()
    const listBounds = items.getBoundingClientRect()
    if (optionBounds.top < listBounds.top) items.scrollTop -= listBounds.top - optionBounds.top
    else if (optionBounds.bottom > listBounds.bottom)
      items.scrollTop += optionBounds.bottom - listBounds.bottom
  }, [open, highlighted, query])

  function openPicker(shouldFocusSearch: boolean) {
    focusSearch.current = shouldFocusSearch
    setQuery('')
    const currentIndex = ordered.findIndex((option) => option.value === value)
    setHighlighted(
      currentIndex < 0 || (searchable && currentIndex >= maxShownOptions) ? 0 : currentIndex,
    )
    setOpen(true)
  }

  function select(option: PickerOption<Value>) {
    onChange(option.value)
    setOpen(false)
    trigger.current?.focus({ preventScroll: true })
  }

  function handleKeys(event: KeyboardEvent<HTMLElement>) {
    if (event.key === 'Escape') {
      event.preventDefault()
      event.stopPropagation()
      setOpen(false)
      trigger.current?.focus({ preventScroll: true })
    } else if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault()
      const delta = event.key === 'ArrowDown' ? 1 : -1
      setHighlighted((index) => Math.max(0, Math.min(visible.length - 1, index + delta)))
    } else if (event.key === 'Enter' && visible[highlighted]) {
      event.preventDefault()
      select(visible[highlighted])
    }
  }

  return (
    <div
      className="select-box"
      ref={root}
      onBlur={(event) => {
        if (event.relatedTarget instanceof Node && !root.current?.contains(event.relatedTarget))
          setOpen(false)
      }}
    >
      <button
        ref={trigger}
        type="button"
        className="picker-button"
        aria-label={`${label}: ${shownLabel}${suffix ? ` ${suffix}` : ''}`}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={open ? listId : undefined}
        onClick={(event) =>
          open
            ? setOpen(false)
            : openPicker(event.detail === 0 || matchMedia('(pointer: fine)').matches)
        }
        onKeyDown={(event) => {
          if (event.key === 'ArrowDown' && !open) {
            event.preventDefault()
            openPicker(true)
          }
        }}
      >
        <span className={required ? 'required' : undefined}>{shownLabel}</span>
        {suffix ? <small>{suffix}</small> : null}
        <Chevron size={16} aria-hidden="true" />
      </button>
      {open ? (
        <div className="picker-popover" popover="manual" ref={popover}>
          {searchable ? (
            <SearchField
              ref={input}
              type="text"
              role="combobox"
              name="picker-search"
              aria-label={t('select.searchLabel', { label })}
              aria-expanded="true"
              aria-autocomplete="list"
              aria-controls={listId}
              aria-activedescendant={active}
              placeholder={searchPlaceholder ?? t('select.search')}
              value={query}
              onValueChange={(value) => {
                setQuery(value)
                setHighlighted(0)
              }}
              onKeyDown={handleKeys}
            />
          ) : null}
          <ul
            id={listId}
            role="listbox"
            aria-label={label}
            ref={list}
            className="picker-options"
            tabIndex={-1}
            aria-activedescendant={active}
            onKeyDown={handleKeys}
          >
            {visible.map((option, index) => (
              <Fragment key={option.value}>
                {suggestions && (index === 0 || index === suggestions) ? (
                  <li className="picker-group" aria-hidden="true">
                    {index === 0 ? t('select.suggested') : restLabel}
                  </li>
                ) : null}
                <li
                  id={`${listId}-${index}`}
                  role="option"
                  aria-selected={option.value === value}
                  data-highlighted={highlighted === index}
                  onMouseDown={(event) => event.preventDefault()}
                  // Fare ve klavye aynı vurguyu taşır, iki satır birden vurgulanmaz.
                  onPointerMove={(event) => {
                    if (event.pointerType === 'mouse') setHighlighted(index)
                  }}
                  onClick={() => select(option)}
                >
                  <span>{option.label}</span>
                  {option.value === value ? <Check size={15} aria-hidden="true" /> : null}
                  {option.detail ? <small>{option.detail}</small> : null}
                </li>
              </Fragment>
            ))}
          </ul>
          {visible.length === 0 ? (
            <p className="picker-empty" role="status">
              {t('select.noMatch')}
            </p>
          ) : null}
          {filtered.length > visible.length ? (
            <p className="picker-empty">{t('select.narrow')}</p>
          ) : null}
        </div>
      ) : null}
    </div>
  )
}
