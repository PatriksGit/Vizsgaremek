import { expect, test } from 'vitest'

import { previewPrices, priceForPercent, rowPercent, shortestRow, typedDays, type PriceRow } from '@/features/management/ranks/priceRows'

function row(days: string, runes = '', percent = ''): PriceRow {
  return { days, runes, percent }
}

test('a percent fills the price from the shortest per-day price, never under 1 rune', () => {
  expect(priceForPercent({ days: 30, runes: 1000 }, 90, 13)).toBe(2610)
  expect(priceForPercent({ days: 30, runes: 10 }, 30 * 2, 99)).toBe(1)
})

test('typed days are a whole 1..365, else 0', () => {
  expect(typedDays('30')).toBe(30)
  expect(typedDays(' 365 ')).toBe(365)
  expect(typedDays('366')).toBe(0)
  expect(typedDays('0')).toBe(0)
  expect(typedDays('1.5')).toBe(0)
  expect(typedDays('')).toBe(0)
})

test('the shortest row follows the typed days and skips half-typed rows', () => {
  expect(shortestRow([row('90'), row('x'), row('30'), row('30')])).toBe(2)
  expect(shortestRow([row(''), row('0')])).toBeNull()
})

test("a row reads back the shop's own percent", () => {
  expect(rowPercent([row('30', '1000'), row('90', '2610')], 1)).toBe(13)
  expect(rowPercent([row('30', '7'), row('90', '18')], 1)).toBe(14)
  expect(rowPercent([row('30', '1000'), row('90', '2610')], 0)).toBe(0)
  expect(rowPercent([row('30', '1000'), row('90', '')], 1)).toBe(0)
})

test('the preview list drops half-typed and repeated days and sorts', () => {
  expect(previewPrices([row('90', '2600'), row('30', '1000'), row('30', '5'), row('', '9')])).toEqual([
    { days: 30, runes: 1000 },
    { days: 90, runes: 2600 },
  ])
})
