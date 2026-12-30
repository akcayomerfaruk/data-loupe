import { describe, expect, it } from 'vitest'
import { readDemo } from '../engine/demo'
import { columnIndexOf, datasetSlug, parseDatasetPath, paths } from './paths'

const demo = readDemo()

const id = 'a'.repeat(12) + 'b'.repeat(52)

describe('adres üretme', () => {
  it('dosya kimliğini 12 karaktere kısaltır, örnek veriye sabit ad verir', () => {
    expect(datasetSlug(id)).toBe('a'.repeat(12))
    expect(datasetSlug(demo.id)).toBe('demo')
    expect(datasetSlug('demo-siparisler-v1')).toBe('demo-v1')
  })

  it('sütunları 1’den numaralar', () => {
    expect(paths.column(demo.id, 0)).toBe('/datasets/demo/columns/1')
  })

  it('özel karakterli not kimliğini bozmadan taşır', () => {
    const noteId = 'eski/not 1?'
    expect(parseDatasetPath(paths.note(id, noteId))).toEqual({ section: 'note', noteId })
    expect(parseDatasetPath(paths.editNote(id, noteId))).toEqual({ section: 'edit-note', noteId })
  })
})

describe('adres okuma', () => {
  it.each([
    ['', { section: 'index' }],
    ['/', { section: 'index' }],
    ['/overview', { section: 'overview' }],
    ['/overview/', { section: 'overview' }],
    ['/columns', { section: 'columns', column: undefined }],
    ['/columns/4', { section: 'columns', column: '4' }],
    ['/findings/missing', { section: 'findings', check: 'missing' }],
    ['/notes', { section: 'notes' }],
    ['/notes/new', { section: 'new-note' }],
    ['/notes/abc/edit', { section: 'edit-note', noteId: 'abc' }],
    ['/notes/abc/sil', { section: 'unknown' }],
    ['/notes/abc/edit/1', { section: 'unknown' }],
    ['/overview/1', { section: 'unknown' }],
    ['/columns/4/5', { section: 'unknown' }],
    ['/report', { section: 'report' }],
    ['/report/1', { section: 'unknown' }],
    ['/notes/%E0%A4%A', { section: 'unknown' }],
  ])('/datasets/demo%s', (path, expected) => {
    expect(parseDatasetPath('/datasets/demo' + path)).toEqual(expected)
  })

  it.each([
    ['1', 0],
    ['19', 18],
    ['20', null],
    ['0', null],
    ['01', null],
    ['-1', null],
    ['1.5', null],
    ['Şehir', null],
    ['999999999999', null],
  ])('sütun numarası %s', (value, expected) => {
    expect(columnIndexOf(value, 19)).toBe(expected)
  })
})
