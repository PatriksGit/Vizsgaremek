/**
 * Regression test (review 2026-12-19, CodeRabbit). The bug it guards against:
 * the discount is only the manager's help and is never sent, but typing one that gives the same price counted as a
 * changed price, so the save wrote the old prices over another manager's new ones.
 */
import { expect, it } from 'vitest'

import { changedFields, rankFormValues } from '@/features/management/rankFormValues'

const row = (runes: string, percent: string) => ({ days: '90', runes, percent })
const form = (prices: ReturnType<typeof row>[]) => ({ ...rankFormValues(), prices })

it('a typed discount that changes no price is no change', () => {
  expect(changedFields(form([row('5200', '')]), form([row('5200', '42')]))).toEqual([])
})

it('control: a changed price is a change', () => {
  expect(changedFields(form([row('5200', '')]), form([row('5100', '43')]))).toContain('prices')
})
