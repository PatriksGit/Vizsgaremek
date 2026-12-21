import { fireEvent, render } from '@testing-library/react'
import { beforeAll, expect, it, vi } from 'vitest'

import { ScrollX } from '@/features/management/shared/ScrollX'

// jsdom has no ResizeObserver; the scroll events drive the marks here.
beforeAll(() => {
  vi.stubGlobal(
    'ResizeObserver',
    class {
      observe() {}
      disconnect() {}
    },
  )
})

/** jsdom lays nothing out: the box's sizes and scroll position are set by hand. */
function sized(box: HTMLElement, { scrollWidth, clientWidth }: { scrollWidth: number; clientWidth: number }) {
  Object.defineProperty(box, 'scrollWidth', { configurable: true, value: scrollWidth })
  Object.defineProperty(box, 'clientWidth', { configurable: true, value: clientWidth })
}

it('marks the edges with more content past them as it scrolls', () => {
  const { container } = render(
    <ScrollX>
      <table />
    </ScrollX>,
  )
  const box = container.firstElementChild as HTMLElement
  expect(box.className).toContain('scroll-fade')
  // A table that fits marks nothing.
  expect(box.hasAttribute('data-more-left')).toBe(false)
  expect(box.hasAttribute('data-more-right')).toBe(false)

  sized(box, { scrollWidth: 900, clientWidth: 500 })
  fireEvent.scroll(box)
  expect(box.hasAttribute('data-more-left')).toBe(false)
  expect(box.hasAttribute('data-more-right')).toBe(true)

  box.scrollLeft = 200
  fireEvent.scroll(box)
  expect(box.hasAttribute('data-more-left')).toBe(true)
  expect(box.hasAttribute('data-more-right')).toBe(true)

  box.scrollLeft = 400
  fireEvent.scroll(box)
  expect(box.hasAttribute('data-more-left')).toBe(true)
  expect(box.hasAttribute('data-more-right')).toBe(false)
})
