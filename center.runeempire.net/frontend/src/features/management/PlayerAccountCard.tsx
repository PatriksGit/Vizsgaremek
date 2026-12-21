import { faCopy, faPen } from '@fortawesome/free-solid-svg-icons'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import { useEffect, useId, useRef, useState, type ReactNode } from 'react'
import { toast } from 'sonner'

import { Button } from '@/components/ui/button'
import { budapestDayAndTime, budapestRecent, dateOrDash } from '@/lib/budapest'
import { toastError, toastMessage } from '@/lib/toastError'
import { cn } from '@/lib/utils'

import { Card } from './cards'
import { IconButton } from './controls'
import { ConfirmDialog } from './dialogs'
import { dangerButtonClass, smallButtonClass } from './look'
import { None } from './None'
import { PlayerEmailForm } from './PlayerEmailForm'
import { useDisablePlayerTwoFactor, type ManagementPlayer } from './playersApi'

/** The row's small action for taking something away (switching 2FA off): red text on a red edge, 40 px. */
const smallDangerButtonClass = cn(dangerButtonClass, 'h-10 px-3 text-[13px] hover:border-danger/50')

/**
 * One row of the Fiók card (the canvas's 56 px row): the label in a 120 px column, on its own line above the value where
 * the card is narrow (a phone, MobilAdatlap; two cards side by side at 1024 px); then the value, then an optional action on
 * the right.
 */
function AccountRow({ label, children, action }: { label: string; children: ReactNode; action?: ReactNode }) {
  return (
    <div className="flex min-h-14 flex-wrap items-center gap-x-4 gap-y-1.5 border-t border-border px-5 py-2">
      <span className="text-sm text-muted-foreground @max-[29rem]:basis-full @min-[29rem]:w-30 @min-[29rem]:shrink-0">{label}</span>
      <div className="flex min-w-0 flex-[1_1_9.5rem] flex-wrap items-baseline gap-x-3 gap-y-1">{children}</div>
      {action && <div className="ml-auto">{action}</div>}
    </div>
  )
}

/** A row's value: semibold in the foreground colour; `quiet` (none, off) in the soft tone. */
function Value({ quiet, className, children }: { quiet?: boolean; className?: string; children: ReactNode }) {
  return <span className={cn('font-semibold wrap-anywhere', quiet ? 'text-soft' : 'text-foreground', className)}>{children}</span>
}

/**
 * An e-mail address with a break opportunity after its @ -- why: wrap-anywhere alone broke a long address wherever the
 * line ended ("runamester@exa" / "mple.com", "…@example." / "com"); now it breaks between the name and the domain first.
 */
function EmailText({ email }: { email: string }) {
  const at = email.indexOf('@')
  if (at < 0) return email
  return (
    <>
      {email.slice(0, at + 1)}
      <wbr />
      {email.slice(at + 1)}
    </>
  )
}

/** The IP beside a date: muted "IP: ", the address in mono; the dash (`None`) when the account has none. */
function Ip({ ip }: { ip: string | null }) {
  return (
    <span className="text-[13px] text-muted-foreground">
      IP: {ip ? <span className="font-mono text-[13px] wrap-anywhere">{ip}</span> : <None />}
    </span>
  )
}

/**
 * True from the moment the value changes after the first answer (a staff action landed), so its row can light up like
 * the Rúna tile; the value shown first does not.
 */
function useChanged<T>(value: T) {
  const [last, setLast] = useState({ value, changed: false })
  if (!Object.is(last.value, value)) setLast({ value, changed: true })
  return last.changed
}

/**
 * Fiók (artboards Adatlap, AdatlapAktiv, MobilAdatlap): the UUID with its copy button, the e-mail with Módosítás (an
 * inline field, then the confirmation), 2FA with Kikapcsolás while it is on (the canvas leaves the button out; the
 * owner keeps it), the registration and the last login with their IPs ("Ma" on the server's day: the answer's moment). On a manager's account Módosítás and Kikapcsolás are disabled, with no text.
 */
export function PlayerAccountCard({ player }: { player: ManagementPlayer }) {
  const [editing, setEditing] = useState(false)
  const formId = useId()
  const editButton = useRef<HTMLButtonElement>(null)
  const now = new Date(player.answeredAt)
  const emailChanged = useChanged(player.email)
  const twoFactorChanged = useChanged(player.two_factor_enabled)

  /** Mégse or a saved address: the field goes, and the keyboard goes back to Módosítás (not to the page's top). */
  function closeForm() {
    setEditing(false)
    editButton.current?.focus()
  }

  // Kikapcsolás goes away with its own confirm once 2FA is off: the keyboard goes to the row above, not to the page's top.
  const twoFactor = player.two_factor_enabled
  const hadTwoFactor = useRef(twoFactor)
  useEffect(() => {
    if (hadTwoFactor.current && !twoFactor && document.activeElement === document.body) editButton.current?.focus({ preventScroll: true })
    hadTwoFactor.current = twoFactor
  }, [twoFactor])

  async function copy() {
    try {
      await navigator.clipboard.writeText(player.uuid)
      toast.success('UUID kimásolva.')
    } catch {
      // No clipboard (an old browser, no permission): the UUID is on screen to select.
      toastMessage('A másolás nem sikerült.')
    }
  }

  return (
    <Card title="Fiók" className="@container">
      <AccountRow label="UUID" action={<IconButton icon={faCopy} label="UUID másolása" onClick={() => void copy()} />}>
        <Value className="font-mono text-[13px] font-medium max-md:text-[11px]">{player.uuid}</Value>
      </AccountRow>
      <AccountRow
        label="E-mail"
        action={
          <Button
            ref={editButton}
            type="button"
            variant="outline"
            // The row may get other actions later: the name says which one.
            aria-label="Módosítás: e-mail"
            aria-expanded={editing}
            aria-controls={editing ? formId : undefined}
            onClick={() => setEditing((open) => !open)}
            disabled={player.protected}
            className={smallButtonClass}
          >
            <FontAwesomeIcon icon={faPen} aria-hidden="true" />
            Módosítás
          </Button>
        }
      >
        {/* Keyed by the address: a new one mounts afresh, so its gold flash plays each time. */}
        <Value key={player.email} className={cn(emailChanged && 'balance-changed')}>
          {player.email ? <EmailText email={player.email} /> : <None />}
        </Value>
      </AccountRow>
      {editing && <PlayerEmailForm id={formId} player={player} onDone={closeForm} />}
      <AccountRow label="2FA" action={player.two_factor_enabled && <TwoFactorOff player={player} />}>
        {player.two_factor_enabled ? (
          <Value className="text-ok">Bekapcsolva</Value>
        ) : (
          <Value quiet className={cn(twoFactorChanged && 'balance-changed')}>
            Kikapcsolva
          </Value>
        )}
      </AccountRow>
      <AccountRow label="Regisztrált">
        <Value>{player.registered_at ? dateOrDash(player.registered_at, budapestDayAndTime) : <None />}</Value>
        <Ip ip={player.registered_ip} />
      </AccountRow>
      <AccountRow label="Utolsó belépés">
        {player.last_login_at ? (
          <>
            <Value>{dateOrDash(player.last_login_at, (date) => budapestRecent(date, now))}</Value>
            <Ip ip={player.last_ip} />
          </>
        ) : (
          <Value quiet>Még nem lépett be</Value>
        )}
      </AccountRow>
    </Card>
  )
}

/** "Kikapcsolás" after "Biztosan?" (for a player who lost the phone); disabled on a manager's account, with no text. */
function TwoFactorOff({ player }: { player: ManagementPlayer }) {
  const disable = useDisablePlayerTwoFactor(player.name)
  const [confirming, setConfirming] = useState(false)

  // Awaited like the e-mail's save: a failure is said after Back too.
  async function save() {
    try {
      await disable.mutateAsync()
      toast.success('2FA kikapcsolva.')
    } catch (failure) {
      toastError(failure)
    } finally {
      setConfirming(false)
    }
  }

  return (
    <>
      <Button
        type="button"
        variant="outline"
        onClick={() => setConfirming(true)}
        disabled={player.protected}
        className={smallDangerButtonClass}
      >
        Kikapcsolás
      </Button>

      <ConfirmDialog
        open={confirming}
        onClose={() => setConfirming(false)}
        title={`Biztosan kikapcsolod ${player.name} 2FA-ját?`}
        description="A játékos a következő belépéskor már csak a jelszavával lép be."
        action="Kikapcsolás"
        danger
        pending={disable.isPending}
        onConfirm={save}
      />
    </>
  )
}
