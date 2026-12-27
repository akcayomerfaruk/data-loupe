import { describe, expect, it } from 'vitest'
import type { DatasetNote, Workspace } from '../engine/types'
import { parseWorkspace } from './records'
import { applyWorkspaceEdit } from './workspace'

const note: DatasetNote = { id: 'n', title: '', text: 'Not', columnIndex: null, updatedAt: 1 }
const workspace: Workspace = {
  id: 'a',
  name: 'a.csv',
  rowCount: 1,
  isDemo: false,
  columnCount: 1,
  notes: [note],
}

describe('bulgu kararları', () => {
  it('işaretlenir, değişir ve kaldırılır', () => {
    const key = 'missing:0'
    const marked = applyWorkspaceEdit(workspace, { type: 'mark-finding', key, mark: 'reviewed' })
    expect(marked).toMatchObject({ marks: { [key]: 'reviewed' } })
    const changed = applyWorkspaceEdit(marked as Workspace, {
      type: 'mark-finding',
      key,
      mark: 'fine',
    })
    expect(changed).toMatchObject({ marks: { [key]: 'fine' }, notes: [note] })
    expect(
      applyWorkspaceEdit(changed as Workspace, { type: 'mark-finding', key, mark: null }),
    ).toMatchObject({ marks: {} })
  })

  it('eski kayıtta boştur, bozuk değerler okunmaz', () => {
    expect(parseWorkspace(workspace)?.marks).toBeUndefined()
    expect(
      parseWorkspace({ ...workspace, marks: { repeat: 'fine', a: 'x', b: 1 } })?.marks,
    ).toEqual({ repeat: 'fine' })
  })
})

describe('kontrole bağlı not', () => {
  it('kontrolün adını saklar, tanınmayan adı atar', () => {
    const read = (check: unknown) =>
      parseWorkspace({ ...workspace, notes: [{ ...note, check }] })?.notes[0]
    expect(read('missing')).toEqual({ ...note, check: 'missing' })
    expect(read('uydurma')).toEqual(note)
    expect(read(undefined)).toEqual(note)
  })

  it('başka sekmede yalnızca bağlantısı değişen not da çakışma sayılır', () => {
    const current = { ...note, check: 'missing' as const }
    expect(
      applyWorkspaceEdit(
        { ...workspace, notes: [current] },
        { type: 'save-note', note: { ...note, text: 'Taslak' }, original: note },
      ),
    ).toEqual({ current })
  })

  it('silinen not aynı içerikle geri alınır', () => {
    const linked = { ...note, check: 'repeat' as const }
    const removed = applyWorkspaceEdit(
      { ...workspace, notes: [linked] },
      { type: 'delete-note', original: linked },
    ) as Workspace
    expect(removed.notes).toEqual([])
    expect(applyWorkspaceEdit(removed, { type: 'save-note', note: linked })).toMatchObject({
      notes: [linked],
    })
  })
})

describe('rapor seçimleri', () => {
  const report = {
    added: [{ column: 2, id: 'groups', group: 4 }],
    choices: { 'chart:1:months': false },
  }

  it('kaydedilir ve geri okunur', () => {
    const changed = applyWorkspaceEdit(workspace, { type: 'set-report', report })
    expect(parseWorkspace(changed)?.report).toEqual(report)
  })

  it('eski kayıtta yoktur, bozuk parçalar atılır', () => {
    expect(parseWorkspace(workspace)?.report).toBeUndefined()
    const broken = {
      added: [{ column: -1, id: 'box' }, { column: 1 }, null, { column: 1, id: 'box', group: 'x' }],
      choices: { a: true, b: 'evet' },
    }
    expect(parseWorkspace({ ...workspace, report: broken })?.report).toEqual({
      added: [{ column: 1, id: 'box' }],
      choices: { a: true },
    })
  })
})
