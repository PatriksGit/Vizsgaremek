/**
 * The rank form's own checks: the first failing line per field, the backend's
 * own wording where it has one (the group made only of dots, a negative price),
 * the colour checked only when the rank has its own, the season only when it is
 * seasonal; and what the checked values send.
 */
import { expect, it } from 'vitest'

import { rankSchema, rankText, type RankFormValues } from '@/features/management/rankSchema'

const valid: RankFormValues = {
  group: 'vip',
  name: 'Vip',
  details: 'x',
  price30: '100',
  price90: '250',
  colorMode: 'luckperms',
  color: '#E9B44C',
  seasonal: false,
  seasonEndsOn: '',
}

/** The messages zod gives this one field when only these values are changed. */
function messagesWith(changes: Partial<RankFormValues>, field: keyof RankFormValues) {
  const result = rankSchema.safeParse({ ...valid, ...changes })
  return result.success ? [] : result.error.issues.filter((issue) => issue.path[0] === field).map((issue) => issue.message)
}

const messages = (field: keyof RankFormValues, value: string) => messagesWith({ [field]: value }, field)

it('a group of only dots gets the backend\'s own line', () => {
  expect(messages('group', '..')).toEqual(['A csoport neve nem állhat csak pontokból.'])
  expect(messages('group', 'Ab C')).toEqual(['A csoport neve csak kisbetűt, számot és _ + . - jelet tartalmazhat, legfeljebb 64 karaktert.'])
  expect(messages('group', ' VIP+.X ')).toEqual([])
})

it('a whole negative price reaches the minimum line, anything else not whole stays the format line', () => {
  expect(messages('price30', '-5')).toEqual(['30 napos ár legalább 1 legyen.'])
  expect(messages('price90', '-5')).toEqual(['90 napos ár legalább 1 legyen.'])
  expect(messages('price30', '1.5')).toEqual(['30 napos ár egész szám legyen.'])
  expect(messages('price30', 'abc')).toEqual(['30 napos ár egész szám legyen.'])
  expect(messages('price30', '')).toEqual(['30 napos ár megadása kötelező.'])
  expect(messages('price30', '1000001')).toEqual(['30 napos ár legfeljebb 1000000 lehet.'])
})

it('an own colour must be a full hex', () => {
  const own = (color: string) => messagesWith({ colorMode: 'own', color }, 'color')
  expect(own('#12345')).toEqual(['A szín #RRGGBB formátumú legyen.'])
  expect(own('112233')).toEqual(['A szín #RRGGBB formátumú legyen.'])
  expect(own('#11223G')).toEqual(['A szín #RRGGBB formátumú legyen.'])
  expect(own('#aabbcc')).toEqual([])
  // Only checked in own mode: a half-typed hex left in LuckPerms mode is never sent.
  expect(messagesWith({ colorMode: 'luckperms', color: '#12' }, 'color')).toEqual([])
  // Shown together with another field's error (the price's abort does not hide it).
  expect(messagesWith({ colorMode: 'own', color: '#12', price30: '' }, 'color')).toEqual(['A szín #RRGGBB formátumú legyen.'])
})

it('LuckPerms mode sends no colour', () => {
  expect(rankText({ ...valid, colorMode: 'luckperms', color: '#112233' }).color).toBeNull()
})

it('own mode sends the hex upper-cased', () => {
  expect(rankText({ ...valid, colorMode: 'own', color: '#aabbcc' }).color).toBe('#AABBCC')
})

it('a seasonal rank needs its last day', () => {
  expect(messagesWith({ seasonal: true, seasonEndsOn: '' }, 'seasonEndsOn')).toEqual(['Add meg a szezon utolsó napját.'])
  expect(messagesWith({ seasonal: true, seasonEndsOn: '2038-01-01' }, 'seasonEndsOn')).toEqual(['A szezon vége legkésőbb 2037.12.31. lehet.'])
  expect(messagesWith({ seasonal: true, seasonEndsOn: '1999-12-31' }, 'seasonEndsOn')).toEqual(['A szezon vége legkorábban 2000.01.01. lehet.'])
  expect(messagesWith({ seasonal: true, seasonEndsOn: '2026-12-26' }, 'seasonEndsOn')).toEqual([])
  expect(rankText({ ...valid, seasonal: true, seasonEndsOn: '2026-12-26' }).seasonEndsOn).toBe('2026-12-26')
})

it('a year-round rank sends no season even with a date left in the field', () => {
  // A date the hidden field still holds is neither checked nor sent.
  expect(messagesWith({ seasonal: false, seasonEndsOn: '2038-01-01' }, 'seasonEndsOn')).toEqual([])
  expect(rankText({ ...valid, seasonal: false, seasonEndsOn: '2026-12-26' }).seasonEndsOn).toBeNull()
})

// The field checks are "first failing line only" superRefines (no zod abort, so the colour and season checks run beside
// them). These pin, for every field, each line and that a field reports exactly one line.

it('the group: required, the format, only dots, one line at a time', () => {
  expect(messages('group', '')).toEqual(['Csoport megadása kötelező.'])
  expect(messages('group', '   ')).toEqual(['Csoport megadása kötelező.'])
  expect(messages('group', 'a'.repeat(65))).toEqual([
    'A csoport neve csak kisbetűt, számot és _ + . - jelet tartalmazhat, legfeljebb 64 karaktert.',
  ])
  expect(messages('group', 'a'.repeat(64))).toEqual([])
  expect(messages('group', '...')).toEqual(['A csoport neve nem állhat csak pontokból.'])
})

it('the name: required, at most 64 characters, one line at a time', () => {
  expect(messages('name', '')).toEqual(['Név megadása kötelező.'])
  expect(messages('name', '   ')).toEqual(['Név megadása kötelező.'])
  expect(messages('name', 'x'.repeat(65))).toEqual(['Név legfeljebb 64 karakter lehet.'])
  expect(messages('name', ` ${'x'.repeat(64)} `)).toEqual([])
})

it('the details: required, at most 15000 characters, one line at a time', () => {
  expect(messages('details', '')).toEqual(['Leírás megadása kötelező.'])
  expect(messages('details', '\n  \n')).toEqual(['Leírás megadása kötelező.'])
  expect(messages('details', 'x'.repeat(15001))).toEqual(['Leírás legfeljebb 15000 karakter lehet.'])
  expect(messages('details', 'x'.repeat(15000))).toEqual([])
})

it('a price reports only its first failing line', () => {
  // Not a whole number AND below 1: only the format line.
  expect(messages('price30', '-1.5')).toEqual(['30 napos ár egész szám legyen.'])
  expect(messages('price90', '')).toEqual(['90 napos ár megadása kötelező.'])
  expect(messages('price90', '0')).toEqual(['90 napos ár legalább 1 legyen.'])
  expect(messages('price90', '2000000')).toEqual(['90 napos ár legfeljebb 1000000 lehet.'])
  expect(messages('price30', ' 12 ')).toEqual([])
})

it('a seasonal last day that is not a date gets the format line only', () => {
  expect(messagesWith({ seasonal: true, seasonEndsOn: '2026-1-1' }, 'seasonEndsOn')).toEqual(['Szezon vége formátuma érvénytelen.'])
  expect(messagesWith({ seasonal: true, seasonEndsOn: 'abc' }, 'seasonEndsOn')).toEqual(['Szezon vége formátuma érvénytelen.'])
})

it('the colour and season checks run beside other fields\' errors', () => {
  const changes: Partial<RankFormValues> = { name: '', group: '', details: '', price30: 'x', colorMode: 'own', color: '#12', seasonal: true, seasonEndsOn: '' }
  expect(messagesWith(changes, 'color')).toEqual(['A szín #RRGGBB formátumú legyen.'])
  expect(messagesWith(changes, 'seasonEndsOn')).toEqual(['Add meg a szezon utolsó napját.'])
  expect(messagesWith(changes, 'name')).toEqual(['Név megadása kötelező.'])
  expect(messagesWith(changes, 'price30')).toEqual(['30 napos ár egész szám legyen.'])
})
