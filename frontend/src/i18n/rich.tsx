import { Fragment, type ReactNode } from 'react'
import type { I18n, MessageKey } from './i18n'

/** Metindeki yer tutucuların yerine öğe koyar: `{name}` → `<strong>…</strong>`. */
export function rich({ template }: I18n, key: MessageKey, parts: Record<string, ReactNode>) {
  return template(key)
    .split(/\{(\w+)\}/)
    .map((piece, index) => <Fragment key={index}>{index % 2 ? parts[piece] : piece}</Fragment>)
}
