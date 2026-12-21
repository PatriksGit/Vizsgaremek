import type { ManagementRank, RankText } from './ranksApi'
import { PICKER_START, type RankFormValues } from './rankSchema'

/*
 * Between the API and the rank form: a stored rank as the form's values, the form's values as a request, the backend's
 * error keys on the form's fields, and what the manager changed. The form's own checks are in rankSchema.ts.
 */

/**
 * The backend's keys on the form's fields (both pages; the edit page never sends the group, gif and prefix have no
 * field). The rows are sent in form order, so `prices.N.*` is row N. A `prices` line (the count) has no field: the
 * error toast shows it.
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

/**
 * The choices that span several fields, each with what it sends: the half a choice hides is only kept text. Their fields
 * count together -- why: a save fills the untouched fields with what is stored, so a date (a price, a colour) typed here
 * would be dropped without a word if another manager changed the choice meanwhile, and a text left in the hidden half
 * would be written over another manager's new one.
 */
const CHOICES: Array<{ fields: Array<keyof RankFormValues>; sent: (values: RankFormValues) => unknown }> = [
  {
    fields: ['permanent', 'permanentRunes', 'prices'],
    // Without the discount: it only helps the manager to the price.
    sent: (values) => (values.permanent ? values.permanentRunes : values.prices.map(({ days, runes }) => [days, runes])),
  },
  { fields: ['colorMode', 'color'], sent: (values) => (values.colorMode === 'own' ? values.color : null) },
  { fields: ['seasonal', 'seasonEndsOn'], sent: (values) => (values.seasonal ? values.seasonEndsOn : null) },
]

/** The fields whose value differs between two states of the form (by value: the price rows are an array). */
export function changedFields(from: RankFormValues, to: RankFormValues) {
  const fields = Object.keys(to) as Array<keyof RankFormValues>
  return fields.filter((field) => {
    const sent = CHOICES.find((choice) => choice.fields.includes(field))?.sent ?? ((values: RankFormValues) => values[field])
    return JSON.stringify(sent(from)) !== JSON.stringify(sent(to))
  })
}

/**
 * The checked values as the API takes them: a permanent rank's one price with null days, or the durations as numbers in
 * form order (never sorted: a backend error on `prices.N` must name row N; the percent stays behind), the upper-cased
 * hex or null (LuckPerms' own) for the colour, null for no season. Never undefined: the PUT must carry `color`.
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
