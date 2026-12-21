/**
 * A button that keeps the keyboard focus while its request runs (focusableWhenDisabled) is only aria-disabled, and the
 * button's look knew only `disabled:`: "Mentés" of the password form stayed bright gold while it saved.
 * jsdom has no cascade, so this checks the class that fades it.
 */
import { render, screen } from '@testing-library/react'
import { expect, it } from 'vitest'

import { Button } from '@/components/ui/button'

/** The classes that hold for the button's state as the browser sees it. */
function fadesIn(state: 'disabled' | 'aria-disabled') {
  const button = screen.getByRole('button', { name: 'Mentés' })
  const inState = state === 'disabled' ? button.matches(':disabled') : button.matches('[aria-disabled="true"]:not(:disabled)')
  return inState && button.classList.contains(`${state}:opacity-50`)
}

it('a disabled button that keeps the focus is faded', () => {
  render(
    <Button disabled focusableWhenDisabled>
      Mentés
    </Button>,
  )
  expect(fadesIn('aria-disabled')).toBe(true)
})

it('control: a plainly disabled button is faded', () => {
  render(<Button disabled>Mentés</Button>)
  expect(fadesIn('disabled')).toBe(true)
})
