/**
 * The "Biztosan?" confirm while its request is on its way: it cannot be closed, because a rune change that looked
 * cancelled would still be made, and it holds the keyboard focus, because its disabled button would drop it.
 */
import { act, fireEvent, render, screen } from '@testing-library/react'
import { useState } from 'react'
import { expect, it, vi } from 'vitest'

import { ConfirmDialog } from '@/features/management/shared/dialogs'

const onClose = vi.fn()
let answer = () => {}
const send = vi.fn(() => new Promise<void>((resolve) => (answer = resolve)))

function Confirm() {
  const [pending, setPending] = useState(false)
  const onConfirm = async () => {
    setPending(true)
    await send()
    setPending(false)
  }
  return <ConfirmDialog open onClose={onClose} title="Biztosan?" action="Jóváírás" pending={pending} onConfirm={onConfirm} />
}

const escape = () => fireEvent.keyDown(document.activeElement!, { key: 'Escape' })

it('stays open and keeps the focus until the answer, then Escape closes it and it can send again', async () => {
  render(<Confirm />)
  fireEvent.click(screen.getByRole('button', { name: 'Jóváírás' }))
  await screen.findByRole('button', { name: 'Jóváírás…' })

  expect(document.activeElement).toBe(screen.getByRole('alertdialog'))
  escape()
  expect(onClose).not.toHaveBeenCalled()

  await act(async () => answer())
  fireEvent.click(screen.getByRole('button', { name: 'Jóváírás' }))
  expect(send).toHaveBeenCalledTimes(2)
  await act(async () => answer())
  escape()
  expect(onClose).toHaveBeenCalledTimes(1)
})
