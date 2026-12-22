/**
 * Regression test. The bug it guards against:
 * a rank write that the server refuses after the manager has left its page says nothing: the refusal goes
 * into the state of a page that is gone. Three writes: an image, the new rank, the save.
 */
import { act, fireEvent, screen } from '@testing-library/react'
import { Link } from 'react-router'
import { describe, expect, it, vi } from 'vitest'

import { installFakeBackend, type Reply } from '@/test/fakeBackend'
import { RANK, renderRankPages } from '@/test/managementRankPages'
import { settle } from '@/test/settle'
import { toastMock } from '@/test/toastMock'

const type = (label: string, value: string) => fireEvent.change(screen.getByLabelText(label), { target: { value } })

/** Each write: its page, what starts it, its request, and the server's own refusal (a 422 the browser cannot foresee). */
const WRITES = {
  image: {
    page: '/management/gazdasag/rangok/archmage',
    request: 'POST /management/ranks/archmage/gif',
    field: 'gif',
    line: 'A GIF oldalai 64 és 2048 képpont közöttiek lehetnek.',
    start: () =>
      fireEvent.change(screen.getByLabelText('GIF fájl'), {
        target: { files: [new File([new Uint8Array(9)], 'small.gif', { type: 'image/gif' })] },
      }),
  },
  create: {
    page: '/management/gazdasag/uj-rang',
    request: 'POST /management/ranks',
    field: 'group',
    line: 'Ez a csoport nem adható el (súly: 90, a határ 50).',
    start: () => {
      type('Név', 'Vip')
      type('LuckPerms csoport', 'vip')
      type('Leírás', 'Repülés')
      type('1. időtartam ára rúnában', '500')
      type('2. időtartam ára rúnában', '1300')
      fireEvent.click(screen.getByRole('button', { name: 'Létrehozás' }))
    },
  },
  save: {
    page: '/management/gazdasag/rangok/archmage',
    request: 'PUT /management/ranks/archmage',
    field: 'name',
    line: 'Ez a név nem használható.',
    start: () => fireEvent.click(screen.getByRole('button', { name: 'Mentés' })),
  },
}

/** Starts the write, leaves for the list or stays, then the refusal arrives; answers whether its line was said anywhere. */
async function refusalSaid(write: keyof typeof WRITES, leave: boolean) {
  const { page, request, field, line, start } = WRITES[write]
  let refuse: (() => void) | undefined
  installFakeBackend({
    'GET /management/ranks/archmage': () => ({ status: 200, data: { data: RANK } }),
    [request]: () =>
      new Promise<Reply>((resolve) => {
        refuse = () => resolve({ status: 422, data: { message: line, code: 'validation_failed', errors: { [field]: [line] } } })
      }),
  })
  renderRankPages({ at: [page], beside: <Link to="/management/gazdasag">Vissza a listára</Link> })
  await screen.findByLabelText('Név')
  start()
  await vi.waitFor(() => expect(refuse).toBeDefined())
  if (leave) {
    fireEvent.click(screen.getByRole('link', { name: 'Vissza a listára' }))
    await screen.findByRole('heading', { name: 'Rangok listája' })
  }
  await act(async () => refuse!())
  await settle(20)
  expect(toastMock.success).not.toHaveBeenCalled()
  return screen.queryByText(line) !== null || toastMock.error.mock.calls.some(([text]) => String(text).includes(line))
}

describe('a refusal after leaving the page is said', () => {
  it.each(['image', 'create', 'save'] as const)('%s', async (write) => {
    expect(await refusalSaid(write, true)).toBe(true)
  })
})

describe('a refusal on the page is said', () => {
  it.each(['image', 'create', 'save'] as const)('%s', async (write) => {
    expect(await refusalSaid(write, false)).toBe(true)
  })
})
