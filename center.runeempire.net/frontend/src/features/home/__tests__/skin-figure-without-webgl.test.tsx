/** Without WebGL the viewer's constructor throws: the CSS Steve stands in the hero, not an empty place. */
import { render, waitFor } from '@testing-library/react'
import { expect, it, vi } from 'vitest'

import { SkinFigure } from '@/features/home/SkinFigure'

vi.mock('skinview3d', () => ({
  SkinViewer: class {
    constructor() {
      throw new Error('Error creating WebGL context.')
    }
  },
}))

it('the CSS figure stands in for the 3D one', async () => {
  const { container } = render(<SkinFigure name="Anna" />)

  await waitFor(() => expect(container.querySelector('.perspective-distant')).not.toBeNull())
  expect(container.querySelector('canvas')).toBeNull()
})
