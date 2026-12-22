import { ApiError } from '@/lib/api'
import { mayHaveHappened } from '@/lib/refusal'
import { parseRuneAmount } from '@/lib/runeAmount'
import { characters } from '@/lib/text'

import type { RuneChange } from './playersApi'

/* What a staff rune change may be and what is said when it is not: the rules of RuneChangeDialog, without the popup. */

/** The backend's limits for a rune change, repeated for the browser (the backend checks them again). */
export const MAX_AMOUNT = 1_000_000
export const MAX_REASON = 200

/** The backend's own text for management.not_enough_runes, said by the browser first for a debit over the balance. */
const NOT_ENOUGH_RUNES = 'Nincs ennyi rúnája.'
const AMOUNT_ERROR = '1 és 1 000 000 közötti egész szám kell.'

/** A line under a field (its name as the backend's 422 names it), or about no single field (`form`). */
export type RuneChangeErrors = Partial<Record<'amount' | 'reason' | 'form', string>>

/** The balance after the asked change. */
export function balanceAfter(balance: number, { change, amount }: Omit<RuneChange, 'reason'>) {
  return change === 'debit' ? balance - amount : balance + amount
}

/** A failure without the backend's answer: the change may well have landed (each send is a new change in RunePoints). */
export const UNKNOWN_OUTCOME = 'Nem biztos, hogy a módosítás megtörtént. Nézd meg az egyenleget és a Naplót, mielőtt újra próbálod.'

/**
 * Where a refusal shows: "Nincs ennyi rúnája." (management.not_enough_runes) and a 422 field error under their field,
 * anything else that was refused (a manager's account, 429, Cloudflare's own 4xx) or never sent as `form`. A lost answer
 * (a timeout, a dropped connection, one that could not be read) or a 5xx may come after the RunePoints commit (the fresh
 * details' same-IP read failed, or MySQL dropped mid-commit): the change may well stand, so the popup's line says to look
 * first.
 */
export function refusal(failure: unknown): RuneChangeErrors {
  if (!(failure instanceof ApiError) || mayHaveHappened(failure)) return { form: UNKNOWN_OUTCOME }
  if (failure.code === 'management.not_enough_runes') return { amount: failure.message }
  const { amount, reason } = failure.fieldErrors
  if (amount || reason) return { amount, reason }
  return { form: failure.message }
}

/** Whether the change may stand although it failed (refusal says which failures). */
export const outcomeUnknown = (failure: unknown) => refusal(failure).form === UNKNOWN_OUTCOME

/**
 * The popup's own check at "Tovább", before any request: the change as it would be sent, or what is wrong under which
 * field. A debit larger than the known `balance` is refused here (the backend checks it again); equal is allowed (it
 * ends at 0).
 */
export function checkRuneChange(
  typed: { change: RuneChange['change']; amount: string; reason: string },
  balance: number | null,
): { errors: RuneChangeErrors; checked: RuneChange | null } {
  const amount = parseRuneAmount(typed.amount, MAX_AMOUNT)
  const reason = typed.reason.trim()
  const errors: RuneChangeErrors = {}
  if (amount === null) errors.amount = AMOUNT_ERROR
  else if (typed.change === 'debit' && balance !== null && amount > balance) errors.amount = NOT_ENOUGH_RUNES
  if (!reason) errors.reason = 'Írd be az indokot.'
  else if (characters(reason) > MAX_REASON) errors.reason = 'Az indok legfeljebb 200 karakter lehet.'
  const checked = amount === null || errors.amount || errors.reason ? null : { change: typed.change, amount, reason }
  return { errors, checked }
}
