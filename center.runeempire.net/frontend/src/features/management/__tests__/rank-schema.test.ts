/**
 * The rank form's own checks: the first failing line per field, the backend's
 * own wording where it has one (the group made only of dots, a negative price),
 * the colour checked only when the rank has its own, the season only when it is
 * seasonal; and what the checked values send.
 */
import { expect, it } from 'vitest'

import type { PriceRow } from '@/features/management/ranks/priceRows'
import { rankFormValues, rankText } from '@/features/management/ranks/rankFormValues'
import type { ManagementRank } from '@/features/management/ranks/ranksApi'
import { rankSchema, type RankFormValues } from '@/features/management/ranks/rankSchema'

const valid: RankFormValues = {
  group: 'vip',
  name: 'Vip',
  details: 'x',
  permanent: false,
  permanentRunes: '',
  prices: [
    { days: '30', runes: '100', percent: '' },
    { days: '90', runes: '250', percent: '' },
  ],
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

const messages = (field: Exclude<keyof RankFormValues, 'prices'>, value: string) => messagesWith({ [field]: value }, field)

/** The messages zod gives the issue path `path` (e.g. 'prices.1.days') for these rows. */
function rowMessages(prices: PriceRow[], path: string) {
  const result = rankSchema.safeParse({ ...valid, prices })
  return result.success ? [] : result.error.issues.filter((issue) => issue.path.join('.') === path).map((issue) => issue.message)
}

const row = (days: string, runes = '100'): PriceRow => ({ days, runes, percent: '' })

/** The lines one row's days (or runes) get, the other values valid. */
const daysMessages = (days: string) => rowMessages([row(days)], 'prices.0.days')
const runesMessages = (runes: string) => rowMessages([row('30', runes)], 'prices.0.runes')

it('a group of only dots gets the backend\'s own line', () => {
  expect(messages('group', '..')).toEqual(['A csoport neve nem állhat csak pontokból.'])
  expect(messages('group', 'Ab C')).toEqual(['A csoport neve csak kisbetűt, számot és _ + . - jelet tartalmazhat, legfeljebb 64 karaktert.'])
  expect(messages('group', ' VIP+.X ')).toEqual([])
})

it('a whole negative price reaches the minimum line, anything else not whole stays the format line', () => {
  expect(runesMessages('-5')).toEqual(['Ár legalább 1 legyen.'])
  expect(runesMessages('1.5')).toEqual(['Ár egész szám legyen.'])
  expect(runesMessages('abc')).toEqual(['Ár egész szám legyen.'])
  expect(runesMessages('')).toEqual(['Ár megadása kötelező.'])
  expect(runesMessages('1000001')).toEqual(['Ár legfeljebb 1000000 lehet.'])
})

it('a row\'s days: required, whole, 1..365, one line at a time', () => {
  expect(daysMessages('')).toEqual(['Nap megadása kötelező.'])
  expect(daysMessages('2.5')).toEqual(['Nap egész szám legyen.'])
  expect(daysMessages('0')).toEqual(['Nap legalább 1 legyen.'])
  expect(daysMessages('-5')).toEqual(['Nap legalább 1 legyen.'])
  expect(daysMessages('366')).toEqual(['Nap legfeljebb 365 lehet.'])
  expect(daysMessages(' 365 ')).toEqual([])
  expect(daysMessages('1')).toEqual([])
})

it('the same days twice: the line only on the later row', () => {
  const rows = [row('30'), row('30', '900')]
  expect(rowMessages(rows, 'prices.1.days')).toEqual(['Ez az időtartam már szerepel.'])
  expect(rowMessages(rows, 'prices.0.days')).toEqual([])
  // Compared as numbers: '030' is the same 30 days.
  expect(rowMessages([row('90'), row('30'), row('030')], 'prices.2.days')).toEqual(['Ez az időtartam már szerepel.'])
  // A row whose days are refused anyway keeps its own line only.
  expect(rowMessages([row('0'), row('0')], 'prices.1.days')).toEqual(['Nap legalább 1 legyen.'])
})

it('one to four rows', () => {
  expect(rowMessages([], 'prices')).toEqual(['Legalább egy időtartam kell.'])
  expect(rowMessages([row('1'), row('2'), row('3'), row('4'), row('5')], 'prices')).toEqual(['Legfeljebb 4 időtartam adható meg.'])
  expect(rowMessages([row('1'), row('2'), row('3'), row('4')], 'prices')).toEqual([])
})

it('a new rank starts with 30 and 90 days and no prices', () => {
  expect(rankFormValues().prices).toEqual([
    { days: '30', runes: '', percent: '' },
    { days: '90', runes: '', percent: '' },
  ])
})

it('a stored rank starts with its own prices as text', () => {
  const rank = {
    group: 'vip',
    name: 'Vip',
    details: 'x',
    gifUrl: null,
    prefixUrl: null,
    prices: [
      { days: 7, runes: 90 },
      { days: 365, runes: 9000 },
    ],
    seasonEndsAt: null,
    color: null,
    weight: null,
    seasonEndsOn: null,
    ownColor: null,
    luckpermsColor: null,
    holders: null,
  } satisfies ManagementRank
  expect(rankFormValues(rank).prices).toEqual([
    { days: '7', runes: '90', percent: '' },
    { days: '365', runes: '9000', percent: '' },
  ])
})

it('the prices are sent as numbers in form order, the percent never', () => {
  const prices = [
    { days: '90', runes: '2600', percent: '13' },
    { days: ' 30 ', runes: ' 1000 ', percent: '' },
  ]
  expect(rankText({ ...valid, prices }).prices).toEqual([
    { days: 90, runes: 2600 },
    { days: 30, runes: 1000 },
  ])
})

it('a permanent rank needs its one price, and its hidden durations are not checked', () => {
  const permanent = (permanentRunes: string) => ({ permanent: true, permanentRunes, prices: [row('', ''), row('0', 'x')] })
  expect(messagesWith(permanent(''), 'permanentRunes')).toEqual(['Ár megadása kötelező.'])
  expect(messagesWith(permanent('0'), 'permanentRunes')).toEqual(['Ár legalább 1 legyen.'])
  expect(rankSchema.safeParse({ ...valid, ...permanent('5000') }).success).toBe(true)
  // A timed rank's hidden price is not checked either.
  expect(messagesWith({ permanentRunes: 'x' }, 'permanentRunes')).toEqual([])
  expect(rankText({ ...valid, ...permanent(' 5000 ') }).prices).toEqual([{ days: null, runes: 5000 }])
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
  expect(messagesWith({ colorMode: 'own', color: '#12', prices: [row('30', '')] }, 'color')).toEqual(['A szín #RRGGBB formátumú legyen.'])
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
  expect(runesMessages('-1.5')).toEqual(['Ár egész szám legyen.'])
  expect(runesMessages('')).toEqual(['Ár megadása kötelező.'])
  expect(runesMessages('0')).toEqual(['Ár legalább 1 legyen.'])
  expect(runesMessages('2000000')).toEqual(['Ár legfeljebb 1000000 lehet.'])
  expect(runesMessages(' 12 ')).toEqual([])
})

it('a seasonal last day that is not a date gets the format line only', () => {
  expect(messagesWith({ seasonal: true, seasonEndsOn: '2026-1-1' }, 'seasonEndsOn')).toEqual(['Szezon vége formátuma érvénytelen.'])
  expect(messagesWith({ seasonal: true, seasonEndsOn: 'abc' }, 'seasonEndsOn')).toEqual(['Szezon vége formátuma érvénytelen.'])
})

it('the colour and season checks run beside other fields\' errors', () => {
  const changes: Partial<RankFormValues> = {
    name: '',
    group: '',
    details: '',
    prices: [row('30', 'x'), row('30')],
    colorMode: 'own',
    color: '#12',
    seasonal: true,
    seasonEndsOn: '',
  }
  expect(messagesWith(changes, 'color')).toEqual(['A szín #RRGGBB formátumú legyen.'])
  expect(messagesWith(changes, 'seasonEndsOn')).toEqual(['Add meg a szezon utolsó napját.'])
  expect(messagesWith(changes, 'name')).toEqual(['Név megadása kötelező.'])
  const issues = rankSchema.safeParse({ ...valid, ...changes })
  const lines = (path: string) =>
    issues.success ? [] : issues.error.issues.filter((issue) => issue.path.join('.') === path).map((issue) => issue.message)
  expect(lines('prices.0.runes')).toEqual(['Ár egész szám legyen.'])
  expect(lines('prices.1.days')).toEqual(['Ez az időtartam már szerepel.'])
})
