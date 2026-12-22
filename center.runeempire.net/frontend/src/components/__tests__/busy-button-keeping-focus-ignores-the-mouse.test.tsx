/**
 * A button that keeps the keyboard focus while it is off (focusableWhenDisabled) has no `disabled` attribute, so the
 * button's `disabled:pointer-events-none` missed it: under the mouse "Újrapróbálás" took its hover colour while it loaded.
 * jsdom has no cascade, so this checks the class that turns the mouse off.
 */
import { render, screen } from '@testing-library/react'
import { expect, it } from 'vitest'

import { Button } from '@/components/ui/button'

const button = () => screen.getByRole('button', { name: 'Újrapróbálás' })

it('a disabled button that keeps the focus ignores the mouse', () => {
  render(
    <Button disabled focusableWhenDisabled>
      Újrapróbálás
    </Button>,
  )
  expect(button().matches('[data-disabled]:not(:disabled)')).toBe(true)
  expect([...button().classList]).toContain('data-disabled:pointer-events-none')
})

it('control: a plainly disabled button ignores the mouse', () => {
  render(<Button disabled>Újrapróbálás</Button>)
  expect(button().matches(':disabled')).toBe(true)
  expect([...button().classList]).toContain('disabled:pointer-events-none')
})
