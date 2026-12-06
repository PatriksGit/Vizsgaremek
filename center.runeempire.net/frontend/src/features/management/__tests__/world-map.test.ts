import { expect, it } from 'vitest'

import { WORLD_SHAPES, WORLD_VIEWBOX } from '@/features/management/worldMap'

it('has the countries the overview needs', () => {
  for (const code of ['HU', 'RO', 'FR', 'NO', 'US', 'BR']) {
    expect(WORLD_SHAPES[code], code).toBeDefined()
  }
})

it('leaves out Antarctica and unassigned codes', () => {
  expect(WORLD_SHAPES).not.toHaveProperty('AQ')
  expect(WORLD_SHAPES).not.toHaveProperty('-99')
})

it('keys every shape by an upper-case alpha-2 code and draws a path', () => {
  for (const [code, d] of Object.entries(WORLD_SHAPES)) {
    expect(code).toMatch(/^[A-Z]{2}$/)
    expect(d.startsWith('M')).toBe(true)
  }
  expect(WORLD_VIEWBOX).toBe('0 0 1000 500')
})
