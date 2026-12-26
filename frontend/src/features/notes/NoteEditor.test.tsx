import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { createMemoryRouter, RouterProvider, useNavigate } from 'react-router-dom'
import { expect, it, vi } from 'vitest'
import { parseCsv } from '../../engine/csv'
import type { DatasetNote } from '../../engine/types'
import { NoteEditor } from './NoteEditor'

const dataset = parseCsv('grup,tutar\nA,1\nB,2', 'test', 'test.csv')
const note: DatasetNote = { id: 'n1', title: '', text: '', columnIndex: null, updatedAt: null }

function open(onSave = vi.fn().mockResolvedValue(true)) {
  function Editor() {
    const navigate = useNavigate()
    return (
      <NoteEditor
        dataset={dataset}
        note={note}
        onSave={onSave}
        onDismiss={() => void navigate(-1)}
      />
    )
  }
  const router = createMemoryRouter(
    [
      { path: '/', element: <p>Önceki ekran</p> },
      { path: '/note', element: <Editor /> },
    ],
    { initialEntries: ['/', '/note'] },
  )
  render(<RouterProvider router={router} />)
  return { onSave, user: userEvent.setup() }
}

it('boş not kaydedilmez, yazılınca uyarı kalkar, kaydedince sormadan çıkılır', async () => {
  const { onSave, user } = open()

  await user.click(screen.getByRole('button', { name: 'Kaydet' }))
  expect(screen.getByRole('alert', { hidden: true })).toHaveTextContent('Bu alanı doldur.')
  expect(onSave).not.toHaveBeenCalled()

  await user.type(screen.getByLabelText('Not'), 'Kontrol et')
  expect(screen.queryByRole('alert', { hidden: true })).not.toBeInTheDocument()
  await user.click(screen.getByRole('button', { name: 'Kaydet' }))
  expect(onSave).toHaveBeenCalledWith(
    expect.objectContaining({ id: 'n1', text: 'Kontrol et', columnIndex: null }),
    undefined,
  )
  expect(await screen.findByText('Önceki ekran')).toBeInTheDocument()
})

it('kaydedilmemiş değişiklik varken ekrandan çıkmadan önce sorar', async () => {
  const { user } = open()

  await user.type(screen.getByLabelText('Not'), 'Taslak')
  await user.click(screen.getByRole('button', { name: 'Vazgeç' }))
  expect(await screen.findByText('Notun kaydedilmedi')).toBeInTheDocument()
  await user.click(screen.getByRole('button', { name: 'Geri dön' }))
  expect(screen.getByLabelText('Not')).toHaveValue('Taslak')

  await user.click(screen.getByRole('button', { name: 'Vazgeç' }))
  await user.click(await screen.findByRole('button', { name: 'Kaydetmeden çık' }))
  expect(await screen.findByText('Önceki ekran')).toBeInTheDocument()
})

it('çıkarken sorulan pencereden de kaydeder', async () => {
  const { onSave, user } = open()
  await user.type(screen.getByLabelText('Not'), 'Taslak')
  await user.click(screen.getByRole('button', { name: 'Vazgeç' }))
  const dialog = await screen.findByRole('dialog', { name: 'Notun kaydedilmedi', hidden: true })
  await user.click(within(dialog).getByRole('button', { name: 'Kaydet', hidden: true }))
  expect(onSave).toHaveBeenCalledWith(expect.objectContaining({ text: 'Taslak' }), undefined)
  expect(await screen.findByText('Önceki ekran')).toBeInTheDocument()
})

it('değişiklik yokken sormadan çıkar', async () => {
  const { user } = open()
  await user.click(screen.getByRole('button', { name: 'Vazgeç' }))
  expect(await screen.findByText('Önceki ekran')).toBeInTheDocument()
})

it('notu bir kontrole bağlar', async () => {
  const { onSave, user } = open()
  await user.type(screen.getByLabelText('Not'), 'Boş yorumlar doğal')
  await user.click(screen.getByRole('button', { name: /^Neyle ilgili/ }))
  await user.click(screen.getByRole('option', { name: /^Eksik değerler/, hidden: true }))
  await user.click(screen.getByRole('button', { name: 'Kaydet' }))
  expect(onSave).toHaveBeenCalledWith(
    expect.objectContaining({ check: 'missing', columnIndex: null }),
    undefined,
  )
})
