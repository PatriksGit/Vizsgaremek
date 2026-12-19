import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { useForm } from 'react-hook-form'
import { afterEach, expect, it } from 'vitest'

import { NumberInput } from '../NumberInput'

afterEach(cleanup)

/** Whether the browser may put this text in: jsdom types nothing itself, so the event is what can be checked. */
const letsIn = (data: string | null, inputType = 'insertText') =>
  screen.getByRole('textbox').dispatchEvent(new InputEvent('beforeinput', { data, inputType, bubbles: true, cancelable: true }))

it.each(['a', '.', ',', '-', '+', 'e', ' ', '12.5', '-5', '1e3', '1 000', '1000 rúna'])('refuses %j', (text) => {
  render(<NumberInput />)
  expect(letsIn(text)).toBe(false)
})

it.each(['7', '1000', ' 1000 '])('lets %j in', (text) => {
  render(<NumberInput />)
  expect(letsIn(text)).toBe(true)
})

it('with spaces lets grouped digits in, as the site writes them, and still no letter', () => {
  render(<NumberInput spaces />)
  for (const text of [' ', '12 000', '12\u00a0000', '12\u202f000']) expect(letsIn(text)).toBe(true)
  for (const text of ['a', '12.5', '-5']) expect(letsIn(text)).toBe(false)
})

it('never stands in the way of a deletion', () => {
  render(<NumberInput />)
  expect(letsIn(null, 'deleteContentBackward')).toBe(true)
})

it('a form that registers it reads it and can give it the focus', async () => {
  function Form() {
    const form = useForm({ defaultValues: { price: '5' } })
    return (
      <>
        <NumberInput {...form.register('price')} />
        <button onClick={() => form.setFocus('price')}>{form.watch('price')}</button>
      </>
    )
  }
  render(<Form />)
  expect((screen.getByRole('textbox') as HTMLInputElement).value).toBe('5')
  fireEvent.change(screen.getByRole('textbox'), { target: { value: '42' } })
  fireEvent.click(screen.getByRole('button', { name: '42' }))
  await waitFor(() => expect(document.activeElement).toBe(screen.getByRole('textbox')))
})
