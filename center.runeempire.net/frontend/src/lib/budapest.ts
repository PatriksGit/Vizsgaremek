import { NO_DATA } from '@/lib/noData'

/**
 * The server's days and numbers, one copy for the whole site.
 *
 * The zone the game and RuneActivity count their days in (the backend's runeactivity.timezone): every day the site
 * writes (the streak, the week, "Lejár:", "Csatlakozott", the rank shop's dates) is a Budapest day, whatever zone the
 * browser is in. A move to another server zone changes this one line.
 */
const SERVER_ZONE = 'Europe/Budapest'

export const DAY_MS = 86_400_000

const dayParts = new Intl.DateTimeFormat('en-CA', { timeZone: SERVER_ZONE, year: 'numeric', month: '2-digit', day: '2-digit' })

const longDay = new Intl.DateTimeFormat('hu-HU', { timeZone: SERVER_ZONE, year: 'numeric', month: 'long', day: 'numeric' })
const dayAndTimeFormat = new Intl.DateTimeFormat('hu-HU', { timeZone: SERVER_ZONE, dateStyle: 'medium', timeStyle: 'short' })
const clock = new Intl.DateTimeFormat('en-GB', { timeZone: SERVER_ZONE, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })

/**
 * An API date written by `format`, or the dash when it cannot be read: Intl throws a RangeError on an invalid date (a
 * year after 9999, which Carbon writes without its sign), which would crash the whole page. Every API date goes through it.
 */
export function dateOrDash(iso: string, format: (date: Date) => string) {
  const date = new Date(iso)
  return Number.isNaN(date.getTime()) ? NO_DATA : format(date)
}

/** "2026.11.20.", an API date's Budapest day (or the dash): fits a pill on one line. */
export function shortDate(iso: string) {
  return dateOrDash(iso, budapestDay)
}

/** The Budapest day of a moment, as the game, the overview and the rank shop count days: "2026.11.20.". */
export function budapestDay(date: Date) {
  return `${dayParts.format(date).replaceAll('-', '.')}.`
}

/** The Budapest day as a sortable key, "2026-11-26": what rows are grouped by. */
function budapestDayKey(date: Date) {
  return dayParts.format(date)
}

/** The Budapest day written out: "2026. október 16." ("Csatlakozott"). */
export function budapestLongDay(date: Date) {
  return longDay.format(date)
}

/** A list's heading over a day's rows: "Ma", "Tegnap", else the day written out; `now` is the server's moment. */
export function budapestDayHeading(date: Date, now: Date) {
  // The keys as UTC midnights: exactly a day apart also where the clocks change.
  const daysAgo = (Date.parse(budapestDayKey(now)) - Date.parse(budapestDayKey(date))) / DAY_MS
  return daysAgo === 0 ? 'Ma' : daysAgo === 1 ? 'Tegnap' : budapestLongDay(date)
}

/**
 * Rows in the order they come, the neighbours of one Budapest day together. `key` is the day ("2026-11-26"); an API date
 * that cannot be read has the key '' and no date.
 */
export function groupByBudapestDay<Row>(rows: Row[], isoOf: (row: Row) => string) {
  const days: { key: string; date: Date | null; rows: Row[] }[] = []
  for (const row of rows) {
    const read = new Date(isoOf(row))
    const date = Number.isNaN(read.getTime()) ? null : read
    const key = date ? budapestDayKey(date) : ''
    const last = days.at(-1)
    if (last?.key === key) last.rows.push(row)
    else days.push({ key, date, rows: [row] })
  }
  return days
}

/** An API date's Budapest day and time, "2026. nov. 14. 4:30" (a punishment's "Kapta"), or the dash. */
export function dayAndTime(iso: string) {
  return dateOrDash(iso, (date) => dayAndTimeFormat.format(date))
}

/** Whether two moments fall on the same Budapest day: `now` is the server's moment (an answer's answeredAt). */
export function isBudapestToday(date: Date, now: Date) {
  return budapestDayKey(date) === budapestDayKey(now)
}

/**
 * A Management list's short time (the 2026-12-03 canvas): "Ma 0:30" on the server's today, else the short day and
 * time, "nov. 26. 10:48", with the year in front only when it is not `now`'s ("2025. nov. 26. 10:48"). Cut from
 * dayAndTime's own parts, so the words and the zone stay the one formatter's. It and shortDayText rely on the
 * hu-HU part order (year, ". ", month, " ", day, ". ", hour, ":", minute): without a month or hour part findIndex is
 * -1 and a fragment prints, with no error (the tests pin today's output).
 */
export function budapestRecent(date: Date, now: Date) {
  const parts = dayAndTimeFormat.formatToParts(date)
  const hour = parts.findIndex((part) => part.type === 'hour')
  if (isBudapestToday(date, now)) return `Ma ${join(parts.slice(hour))}`
  const sameYear = budapestDayKey(date).slice(0, 4) === budapestDayKey(now).slice(0, 4)
  // From the month on (the year and its ". " left out) in the same year.
  return sameYear ? join(parts.slice(parts.findIndex((part) => part.type === 'month'))) : dayAndTimeFormat.format(date)
}

function join(parts: Intl.DateTimeFormatPart[]) {
  return parts.map((part) => part.value).join('')
}

/** dayAndTime's parts from the year (or, with `withYear` false, from the month) to the day's number. */
function shortDayText(date: Date, withYear: boolean) {
  const parts = dayAndTimeFormat.formatToParts(date)
  const from = withYear ? 0 : parts.findIndex((part) => part.type === 'month')
  return join(parts.slice(from, parts.findIndex((part) => part.type === 'day') + 1))
}

/** The Budapest day, short: "2026. aug. 2." (a registration, a rank's season in a list). */
export function budapestShortDay(date: Date) {
  return `${shortDayText(date, true)}.`
}

/** Whether something ends at exactly Budapest midnight, so its last day is the one before (how a season's end is stored). */
export const endsAtMidnight = (end: Date) => budapestClock(end) === '00:00'

/** A moment on the last Budapest day of something that runs until `end`. */
export const lastBudapestDay = (end: Date) => (endsAtMidnight(end) ? new Date(end.getTime() - 1000) : end)

/** The last Budapest day of something that runs until `date`: "dec. 28-ig", with the year in front when it is not `now`'s ("2027. jan. 5-ig"). */
export function budapestUntil(date: Date, now: Date) {
  const day = lastBudapestDay(date)
  const sameYear = budapestDayKey(day).slice(0, 4) === budapestDayKey(now).slice(0, 4)
  return `${shortDayText(day, !sameYear)}-ig`
}

/** The Budapest clock, 24-hour: "18:00" (a season's end). */
export function budapestClock(date: Date) {
  return clock.format(date)
}

/** Today in Budapest, as a local-midnight Date with that year, month and day. */
function serverToday(now: Date) {
  const parts = dayParts.formatToParts(now)
  const part = (type: 'year' | 'month' | 'day') => Number(parts.find((entry) => entry.type === type)?.value)
  return new Date(part('year'), part('month') - 1, part('day'))
}

/** The week's days, Monday first: short for the streak boxes and the chart, whole for screen readers and the tooltip. */
export const DAY_SHORT = ['H', 'K', 'Sze', 'Cs', 'P', 'Szo', 'V']
export const DAY_NAMES = ['Hétfő', 'Kedd', 'Szerda', 'Csütörtök', 'Péntek', 'Szombat', 'Vasárnap']

/** Today's place in the server's week at `moment` (Budapest days, like RuneActivity's), Monday first (0-6). */
export function serverTodayIndex(moment: Date) {
  return (serverToday(moment).getDay() + 6) % 7
}

/** The dates of the server's week at `moment`, Monday first, at local midnight. */
export function serverWeek(moment: Date) {
  const today = serverToday(moment)
  const monday = today.getDate() - serverTodayIndex(moment)
  return Array.from({ length: 7 }, (_, index) => new Date(today.getFullYear(), today.getMonth(), monday + index))
}

/*
 * Calendar months as the API names them ("2026-11", already on the server's clock: the Áttekintés' registrations).
 * Written in UTC from Date.UTC, so no browser zone can move one: new Date('2026-11-01') is UTC midnight and reads as
 * October west of UTC, and new Date(2026, 10) is local midnight and reads as October east of it.
 */
const monthShort = new Intl.DateTimeFormat('hu-HU', { month: 'short', timeZone: 'UTC' })
const monthShortWithYear = new Intl.DateTimeFormat('hu-HU', { year: 'numeric', month: 'short', timeZone: 'UTC' })
const monthLong = new Intl.DateTimeFormat('hu-HU', { year: 'numeric', month: 'long', timeZone: 'UTC' })

function monthStart(month: string) {
  const [year, number] = month.split('-').map(Number)
  return new Date(Date.UTC(year, number - 1, 1))
}

/** A "YYYY-MM" month, short: "nov.", or "2026. jan." with `withYear` (a chart's month ticks). */
export function calendarMonthShort(month: string, withYear = false) {
  return (withYear ? monthShortWithYear : monthShort).format(monthStart(month))
}

/** A "YYYY-MM" month written out: "2026. november" (a tooltip, a screen reader's line). */
export function calendarMonthLong(month: string) {
  return monthLong.format(monthStart(month))
}

/** Every count on the site (runes, players, Discord members): "12 500". */
export const countFormat = new Intl.NumberFormat('hu-HU')

/** Hours with at most one decimal ("2,5"). */
export const hoursFormat = new Intl.NumberFormat('hu-HU', { maximumFractionDigits: 1 })

/** An amount that came or went: "+500", "−12 000", with a true minus. */
export function signedCount(amount: number) {
  return `${amount < 0 ? '−' : '+'}${countFormat.format(Math.abs(amount))}`
}
