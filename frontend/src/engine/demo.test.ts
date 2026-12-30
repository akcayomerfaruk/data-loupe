import { expect, it } from 'vitest'
import { demoById, demoInfo, readDemo } from './demo'
import { legacyDemoId } from './legacyDemo'

it('örnek verinin hesaplanmadan bilinen yanları kendisiyle aynıdır', () => {
  const { id, name, rows, columns } = readDemo()
  expect(demoInfo).toEqual({ id, name, rowCount: rows.length, columnCount: columns.length })
})

it('örnek veriler kimlikleriyle bulunur', () => {
  expect(demoById(demoInfo.id)).toBe(readDemo())
  expect(demoById(legacyDemoId)).toMatchObject({ id: legacyDemoId, isDemo: true })
  expect(demoById('başka')).toBeUndefined()
})
