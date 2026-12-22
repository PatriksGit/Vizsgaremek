import { fireEvent, screen, type within } from '@testing-library/react'

import type { Reply } from './fakeBackend'

/*
 * The login card's forms as a person fills them in, and the backend's answers to a code asked for. `form`: a test of the
 * whole app gives the open panel, since the other two wait beside it with the same labels.
 */
type Form = ReturnType<typeof within>

const inSeconds = (seconds: number) => new Date(Date.now() + seconds * 1000).toISOString()

/** The Date header every answer carries: the pages count a code's time against it. */
const dated = () => ({ date: new Date().toUTCString() })

/** POST /auth/register, the code is mailed (PendingRegistrationResource); it works for 15 minutes. */
export const registrationSent = (email = 'steve@example.com'): Reply => ({
  status: 202,
  headers: dated(),
  data: { data: { email, expires_at: inSeconds(900) } },
})

/** POST /auth/password/forgot, the code is mailed; a new one may be asked for after `resendInSeconds`. */
export const resetCodeSent = (email = 'steve@example.com', resendInSeconds = 600): Reply => ({
  status: 202,
  headers: dated(),
  data: { data: { email, expires_at: inSeconds(900), resend_at: inSeconds(resendInSeconds) } },
})

const type = (form: Form, label: string, value: string) => fireEvent.change(form.getByLabelText(label), { target: { value } })

/** Fills the registration in, every box a person can reach ticked; "Kód küldése" is left to the test. */
export function fillRegistration({ name = 'Steve_01', email = 'steve@example.com' } = {}, form: Form = screen) {
  type(form, 'Játékosnév', name)
  type(form, 'E-mail-cím', email)
  type(form, 'Jelszó', 'jelszo-2026')
  type(form, 'Jelszó újra', 'jelszo-2026')
  for (const box of form.getAllByRole('checkbox')) if (box.getAttribute('aria-checked') !== 'true') fireEvent.click(box)
}

/** The forgotten password's first step: the address sent, the code step open. */
export async function askResetCode(form: Form = screen) {
  type(form, 'E-mail-cím', 'steve@example.com')
  fireEvent.click(form.getByRole('button', { name: 'Kód küldése' }))
  return form.findByLabelText('Kód az e-mailből')
}

/** The first two steps: the mailed code checks out, the new password step is open. */
export async function reachNewPassword(form: Form = screen) {
  fireEvent.change(await askResetCode(form), { target: { value: '123456' } })
  return form.findByLabelText('Új jelszó')
}

/** Types the new password twice; "Jelszó mentése" is left to the test. */
export function fillNewPassword(form: Form = screen) {
  type(form, 'Új jelszó', 'uj-jelszo-2026')
  type(form, 'Új jelszó újra', 'uj-jelszo-2026')
}
