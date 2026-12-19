import { z } from 'zod'

import { HEX_COLOR } from '@/features/ranks/shop'
import { characters } from '@/lib/text'

import { DAYS_MAX, MAX_PRICE_ROWS, typedDays } from './priceRows'
import type { ManagementRank, RankText } from './ranksApi'

/*
 * The rank form's checks (edit and create pages), mirroring the backend's ManagementRank requests so most mistakes
 * show before a request; the texts are the backend's own lines where it has one. The backend stays the authority.
 * Every value is a string or a choice (the colour and the season), and the form's input and output are one type.
 */

const GROUP_PATTERN = /^[a-z0-9_+.-]{1,64}$/
const GROUP_FORMAT = 'A csoport neve csak kisbetűt, számot és _ + . - jelet tartalmazhat, legfeljebb 64 karaktert.'
const GROUP_ONLY_DOTS = 'A csoport neve nem állhat csak pontokból.'
const PRICE_MAX = 1_000_000
const SEASON_FIRST = '2000-01-01'
const SEASON_LAST = '2037-12-31'

/**
 * Where the colour picker starts when the rank has no colour at all: an `<input type="color">` needs a literal hex.
 * The one hex of the feature: the site gold's value (index.css --primary).
 */
export const PICKER_START = '#E9B44C'

/** One check of a field: passes, or its line. */
type Rule = readonly [passes: (value: string) => boolean, line: string]

/**
 * A field's checks in order; only the first failing one's line is shown. Its issue does not abort (unlike zod's
 * `abort: true`), so the object's own checks below (the colour, the season) still run beside another field's error
 * and every mistake shows at once.
 */
function firstFailing(rules: Rule[]) {
  return (value: string, ctx: z.RefinementCtx<string>) => {
    const failed = rules.find(([passes]) => !passes(value))
    if (failed) ctx.addIssue({ code: 'custom', message: failed[1] })
  }
}

/**
 * What is wrong with a whole number 1..max typed as text (a row's days, a price), or null. A whole negative number
 * passes the format and gets the minimum's line, like the backend's integer + min:1 answer.
 */
function wholeNumberProblem(value: string, label: string, max: number): string | null {
  if (value === '') return `${label} megadása kötelező.`
  if (!/^-?\d+$/.test(value)) return `${label} egész szám legyen.`
  if (Number(value) < 1) return `${label} legalább 1 legyen.`
  if (Number(value) > max) return `${label} legfeljebb ${max} lehet.`
  return null
}

/**
 * One duration the rank sells for, checked below (a permanent rank's are hidden and not checked). `percent` is only the
 * form's helper (RankPriceRows): never checked or sent.
 */
const priceRow = z.object({ days: z.string().trim(), runes: z.string().trim(), percent: z.string() })

/**
 * The date field's YYYY-MM-DD, compared as text (the format sorts like the dates): the first failing line, or null.
 * Only a seasonal rank's date is checked: a year-round rank's field is hidden and its date never sent.
 */
export function seasonProblem(value: string): string | null {
  if (value === '') return 'Add meg a szezon utolsó napját.'
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return 'Szezon vége formátuma érvénytelen.'
  if (value < SEASON_FIRST) return 'A szezon vége legkorábban 2000.01.01. lehet.'
  if (value > SEASON_LAST) return 'A szezon vége legkésőbb 2037.12.31. lehet.'
  return null
}

export const rankSchema = z
  .object({
    group: z
      .string()
      .trim()
      .toLowerCase()
      .superRefine(
        firstFailing([
          [(value) => value !== '', 'Csoport megadása kötelező.'],
          [(value) => GROUP_PATTERN.test(value), GROUP_FORMAT],
          [(value) => !/^\.+$/.test(value), GROUP_ONLY_DOTS],
        ]),
      ),
    name: z
      .string()
      .trim()
      .superRefine(
        firstFailing([
          [(value) => value !== '', 'Név megadása kötelező.'],
          [(value) => characters(value) <= 64, 'Név legfeljebb 64 karakter lehet.'],
        ]),
      ),
    details: z
      .string()
      .trim()
      .superRefine(
        firstFailing([
          [(value) => value !== '', 'Leírás megadása kötelező.'],
          [(value) => characters(value) <= 15000, 'Leírás legfeljebb 15000 karakter lehet.'],
        ]),
      ),
    /** Sold for good at one price (`permanentRunes`), or for the durations (`prices`); the other one is never sent. */
    permanent: z.boolean(),
    permanentRunes: z.string().trim(),
    /** The durations in form order (the backend's `prices.N.*` errors land on row N); 1..4, each days value once. */
    prices: z
      .array(priceRow)
      .min(1, 'Legalább egy időtartam kell.')
      .max(MAX_PRICE_ROWS, `Legfeljebb ${MAX_PRICE_ROWS} időtartam adható meg.`),
    /** The rank's own colour (`own`, the hex below) or LuckPerms' meta colour (`luckperms`, nothing sent). */
    colorMode: z.enum(['luckperms', 'own']),
    color: z.string().trim(),
    /** Sold until a last day (`seasonEndsOn`) or all year. */
    seasonal: z.boolean(),
    seasonEndsOn: z.string(),
  })
  // The checks that depend on a choice (the one price or the durations, the colour only in own mode, the date only for a
  // seasonal rank) or on more than one row (the same days twice: the line on the LATER row only, so the first one reads as the kept one).
  .superRefine((values, ctx) => {
    const refuse = (path: Array<string | number>, message: string | null) => {
      if (message) ctx.addIssue({ code: 'custom', path, message })
    }
    const seen = new Set<number>()
    if (values.permanent) refuse(['permanentRunes'], wholeNumberProblem(values.permanentRunes, 'Ár', PRICE_MAX))
    const timed = values.permanent ? [] : values.prices
    timed.forEach((row, index) => {
      refuse(['prices', index, 'days'], wholeNumberProblem(row.days, 'Nap', DAYS_MAX))
      refuse(['prices', index, 'runes'], wholeNumberProblem(row.runes, 'Ár', PRICE_MAX))
      const days = typedDays(row.days)
      if (days === 0) return // refused by its own line already
      if (seen.has(days)) refuse(['prices', index, 'days'], 'Ez az időtartam már szerepel.')
      seen.add(days)
    })
    if (values.colorMode === 'own' && !HEX_COLOR.test(values.color)) refuse(['color'], 'A szín #RRGGBB formátumú legyen.')
    if (values.seasonal) refuse(['seasonEndsOn'], seasonProblem(values.seasonEndsOn))
  })

export type RankFormValues = z.infer<typeof rankSchema>

/**
 * The backend's keys on the form's fields (both pages; the edit page never sends the group, gif and prefix have no
 * field). The rows are sent in form order, so `prices.N.*` is row N. A `prices` line (the count) has no field: the
 * form's error line shows it.
 */
const RANK_FIELDS = {
  group: 'group',
  name: 'name',
  details: 'details',
  'prices.0.days': 'prices.0.days',
  'prices.0.runes': 'prices.0.runes',
  'prices.1.days': 'prices.1.days',
  'prices.1.runes': 'prices.1.runes',
  'prices.2.days': 'prices.2.days',
  'prices.2.runes': 'prices.2.runes',
  'prices.3.days': 'prices.3.days',
  'prices.3.runes': 'prices.3.runes',
  season_ends_on: 'seasonEndsOn',
  color: 'color',
} as const

/** RANK_FIELDS for what was sent: a permanent rank's one price has its own field. */
export function rankErrorFields({ permanent }: RankFormValues) {
  return permanent
    ? { ...RANK_FIELDS, 'prices.0.days': 'permanentRunes' as const, 'prices.0.runes': 'permanentRunes' as const }
    : RANK_FIELDS
}

/** A new rank's durations: 30 and 90 days, the prices still to type. */
const NEW_RANK_DAYS = [30, 90]

/**
 * The form's starting values: a stored rank's (its durations as text), or all empty for a new one (30 and 90 days,
 * LuckPerms' colour, sold all year). A permanent rank's hidden durations start as a new one's.
 */
export function rankFormValues(rank?: ManagementRank): RankFormValues {
  const forGood = rank?.prices.find((option) => option.days === null)
  const prices = rank && !forGood
    ? rank.prices.map((option) => ({ days: String(option.days), runes: String(option.runes), percent: '' }))
    : NEW_RANK_DAYS.map((days) => ({ days: String(days), runes: '', percent: '' }))
  return {
    group: rank?.group ?? '',
    name: rank?.name ?? '',
    details: rank?.details ?? '',
    permanent: forGood !== undefined,
    permanentRunes: forGood ? String(forGood.runes) : '',
    prices,
    colorMode: rank?.ownColor ? 'own' : 'luckperms',
    // The picker starts on the colour the rank shows today.
    color: rank?.ownColor ?? rank?.luckpermsColor ?? PICKER_START,
    seasonal: Boolean(rank?.seasonEndsOn),
    seasonEndsOn: rank?.seasonEndsOn ?? '',
  }
}

/** How the rank sells: one decision in three fields. */
const PRICE_FIELDS: Array<keyof RankFormValues> = ['permanent', 'permanentRunes', 'prices']

/** What is sent of them: the half the "Örök rang" choice hides is only kept text. */
const sells = (values: RankFormValues) => [values.permanent, values.permanent ? values.permanentRunes : values.prices]

/**
 * The fields whose value differs between two states of the form (by value: the price rows are an array). The price
 * fields count together, by what they send -- why: a save fills the untouched fields with what is stored, so durations
 * typed here would be dropped without a word if another manager made the rank permanent meanwhile, and a text left in
 * the hidden half would write this form's old price back over another manager's new one.
 */
export function changedFields(from: RankFormValues, to: RankFormValues) {
  const differ = (a: unknown, b: unknown) => JSON.stringify(a) !== JSON.stringify(b)
  const pricesDiffer = differ(sells(from), sells(to))
  const fields = Object.keys(to) as Array<keyof RankFormValues>
  return fields.filter((field) => (PRICE_FIELDS.includes(field) ? pricesDiffer : differ(from[field], to[field])))
}

/**
 * The checked values as the API takes them: a permanent rank's one price with null days, or the durations as numbers in form order (never sorted: a backend error on
 * `prices.N` must name row N; the percent stays behind), the upper-cased hex or null (LuckPerms' own) for the colour,
 * null for no season. Never undefined: the PUT must carry `color`.
 */
export function rankText(values: RankFormValues): RankText {
  return {
    name: values.name,
    details: values.details,
    prices: values.permanent
      ? [{ days: null, runes: Number(values.permanentRunes) }]
      : values.prices.map((row) => ({ days: Number(row.days), runes: Number(row.runes) })),
    color: values.colorMode === 'own' ? values.color.toUpperCase() : null,
    seasonEndsOn: values.seasonal ? values.seasonEndsOn : null,
  }
}
