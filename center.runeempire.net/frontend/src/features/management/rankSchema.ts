import { z } from 'zod'

import { HEX_COLOR } from '@/features/ranks/shop'
import { characters } from '@/lib/text'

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
 * A whole number of runes typed as text. A whole negative number passes the format and gets the minimum's line, like
 * the backend's integer + min:1 answer.
 */
const price = (label: string) =>
  z
    .string()
    .trim()
    .superRefine(
      firstFailing([
        [(value) => value !== '', `${label} megadása kötelező.`],
        [(value) => /^-?\d+$/.test(value), `${label} egész szám legyen.`],
        [(value) => Number(value) >= 1, `${label} legalább 1 legyen.`],
        [(value) => Number(value) <= PRICE_MAX, `${label} legfeljebb ${PRICE_MAX} lehet.`],
      ]),
    )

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
    price30: price('30 napos ár'),
    price90: price('90 napos ár'),
    /** The rank's own colour (`own`, the hex below) or LuckPerms' meta colour (`luckperms`, nothing sent). */
    colorMode: z.enum(['luckperms', 'own']),
    color: z.string().trim(),
    /** Sold until a last day (`seasonEndsOn`) or all year. */
    seasonal: z.boolean(),
    seasonEndsOn: z.string(),
  })
  // The checks that depend on a choice: the colour only in own mode, the date only for a seasonal rank.
  .superRefine((values, ctx) => {
    if (values.colorMode === 'own' && !HEX_COLOR.test(values.color)) {
      ctx.addIssue({ code: 'custom', path: ['color'], message: 'A szín #RRGGBB formátumú legyen.' })
    }
    const season = values.seasonal ? seasonProblem(values.seasonEndsOn) : null
    if (season) ctx.addIssue({ code: 'custom', path: ['seasonEndsOn'], message: season })
  })

export type RankFormValues = z.infer<typeof rankSchema>

/** The backend's keys on the form's fields (both pages; the edit page never sends the group, gif and prefix have no field). */
export const RANK_FIELDS = {
  group: 'group',
  name: 'name',
  details: 'details',
  price_30: 'price30',
  price_90: 'price90',
  season_ends_on: 'seasonEndsOn',
  color: 'color',
} as const

/**
 * A typed price as a whole number of runes, or 0 while it is not one (half-typed, empty). The one reading of a typed
 * price before the form is sent: the discount hint and the preview card must agree on it.
 */
export function typedRunes(typed: string): number {
  const value = typed.trim()
  return /^\d+$/.test(value) ? Number(value) : 0
}

/** The form's starting values: a stored rank's, or all empty for a new one (LuckPerms' colour, sold all year). */
export function rankFormValues(rank?: ManagementRank): RankFormValues {
  const runes = (days: number) => String(rank?.prices.find((option) => option.days === days)?.runes ?? '')
  return {
    group: rank?.group ?? '',
    name: rank?.name ?? '',
    details: rank?.details ?? '',
    price30: runes(30),
    price90: runes(90),
    colorMode: rank?.ownColor ? 'own' : 'luckperms',
    // The picker starts on the colour the rank shows today.
    color: rank?.ownColor ?? rank?.luckpermsColor ?? PICKER_START,
    seasonal: Boolean(rank?.seasonEndsOn),
    seasonEndsOn: rank?.seasonEndsOn ?? '',
  }
}

/**
 * The checked values as the API takes them: numbers for the prices, the upper-cased hex or null (LuckPerms' own) for
 * the colour, null for no season. Never undefined: the PUT must carry `color`.
 */
export function rankText(values: RankFormValues): RankText {
  return {
    name: values.name,
    details: values.details,
    price30: Number(values.price30),
    price90: Number(values.price90),
    color: values.colorMode === 'own' ? values.color.toUpperCase() : null,
    seasonEndsOn: values.seasonal ? values.seasonEndsOn : null,
  }
}
