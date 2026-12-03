import { faCopy, faPen } from '@fortawesome/free-solid-svg-icons'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import { useId, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { toast } from 'sonner'

import { AlertDialog, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogTitle } from '@/components/ui/alert-dialog'
import { Button } from '@/components/ui/button'
import { ApiError, formMessage } from '@/lib/api'
import { budapestDayAndTime, budapestRecent, dateOrDash } from '@/lib/budapest'
import { toastError } from '@/lib/toastError'
import { cn } from '@/lib/utils'

import { dangerButtonClass, fieldLabelClass, goldButtonClass, inputClass, secondaryButtonClass, smallButtonClass } from './look'
import { None } from './None'
import { useChangePlayerEmail, useDisablePlayerTwoFactor, type ManagementPlayer } from './playersApi'
import { Card, IconButton } from './ui'

/** The confirmation dialogs' two buttons. */
const confirmButtonClass = 'h-11 rounded-full px-5 font-bold'

/** The row's small action for taking something away (switching 2FA off): red text on a red edge, 40 px. */
const smallDangerButtonClass = cn(dangerButtonClass, 'h-10 px-3 text-[13px] hover:border-danger/50')

/**
 * One row of the Fiók card (the canvas's 56 px row): the label in a 120 px column from md, on its own line above the
 * value on phones (MobilAdatlap); then the value, then an optional action on the right.
 */
function AccountRow({ label, children, action }: { label: string; children: ReactNode; action?: ReactNode }) {
  return (
    <div className="flex min-h-14 flex-wrap items-center gap-x-4 gap-y-1.5 border-t border-border px-5 py-2">
      <span className="text-[13.5px] text-muted-foreground max-md:basis-full md:w-30 md:shrink-0">{label}</span>
      <div className="flex min-w-0 flex-[1_1_9.5rem] flex-wrap items-baseline gap-x-3 gap-y-1">{children}</div>
      {action}
    </div>
  )
}

/** A row's value: semibold in the foreground colour; `quiet` (none, off) in the soft tone. */
function Value({ quiet, className, children }: { quiet?: boolean; className?: string; children: ReactNode }) {
  return <span className={cn('font-semibold wrap-anywhere', quiet ? 'text-soft' : 'text-foreground', className)}>{children}</span>
}

/** The IP beside a date: muted "IP: ", the address in mono; the dash (`None`) when the account has none. */
function Ip({ ip }: { ip: string | null }) {
  return (
    <span className="text-[13px] text-muted-foreground">
      IP: {ip ? <span className="font-mono text-[12.5px] wrap-anywhere">{ip}</span> : <None />}
    </span>
  )
}

/**
 * Fiók (artboards Adatlap, AdatlapAktiv, MobilAdatlap): the UUID with its copy button, the e-mail with Módosítás (an
 * inline field, then the confirmation), 2FA with Kikapcsolás while it is on (the canvas leaves the button out; the
 * owner keeps it), the registration and the last login with their IPs. `now` is the player answer's moment, so
 * "Ma" is the server's day. On a manager's account Módosítás and Kikapcsolás are disabled, with no text.
 */
export function PlayerAccountCard({ player }: { player: ManagementPlayer }) {
  const [editing, setEditing] = useState(false)
  const formId = useId()
  const editButton = useRef<HTMLButtonElement>(null)
  const now = new Date(player.answeredAt)

  /** Mégse or a saved address: the field goes, and the keyboard goes back to Módosítás (not to the page's top). */
  function closeForm() {
    setEditing(false)
    editButton.current?.focus()
  }

  async function copy() {
    try {
      await navigator.clipboard.writeText(player.uuid)
      toast.success('UUID kimásolva.')
    } catch {
      // No clipboard (an old browser, no permission): the UUID is on screen to select.
      toast.error('A másolás nem sikerült.')
    }
  }

  return (
    <Card title="Fiók">
      <AccountRow label="UUID" action={<IconButton icon={faCopy} label="UUID másolása" onClick={() => void copy()} />}>
        <Value className="font-mono text-[12.5px] font-medium max-md:text-[11px]">{player.uuid}</Value>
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
        <Value>{player.email ?? <None />}</Value>
      </AccountRow>
      {editing && <EmailForm id={formId} player={player} onDone={closeForm} />}
      <AccountRow label="2FA" action={player.two_factor_enabled && <TwoFactorOff player={player} />}>
        {player.two_factor_enabled ? <Value className="text-ok">Bekapcsolva</Value> : <Value quiet>Kikapcsolva</Value>}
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

type EmailFormProps = { id: string; player: ManagementPlayer; onDone: () => void }

/** "Új e-mail cím" + Mentés, then "Biztosan átírod?"; a refusal (taken, invalid, the same) shows under the field. */
function EmailForm({ id, player, onDone }: EmailFormProps) {
  const change = useChangePlayerEmail(player.name)
  const [value, setValue] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [confirming, setConfirming] = useState(false)
  const email = value.trim().toLowerCase()
  // isPending updates only after a render: a double click must not send twice (one log row per change).
  const sending = useRef(false)
  const fieldId = `${id}-field`
  const errorId = `${id}-error`

  function ask(event: FormEvent) {
    event.preventDefault()
    if (!email) {
      setError('Add meg az új e-mail címet.')
      return
    }
    setError(null)
    setConfirming(true)
  }

  function save() {
    if (sending.current) return
    sending.current = true
    change.mutate(email, {
      onSettled: () => {
        sending.current = false
      },
      onSuccess: () => {
        setConfirming(false)
        toast.success('E-mail cím átírva.')
        onDone()
      },
      onError: (failure) => {
        setConfirming(false)
        setError((failure instanceof ApiError && failure.fieldErrors.email) || formMessage(failure))
      },
    })
  }

  return (
    <form id={id} onSubmit={ask} noValidate className="flex flex-col gap-2 px-5 pb-3.5">
      <label htmlFor={fieldId} className={fieldLabelClass}>
        Új e-mail cím
      </label>
      <div className="flex flex-col gap-2 sm:flex-row">
        <input
          id={fieldId}
          type="email"
          value={value}
          onChange={(event) => setValue(event.target.value)}
          disabled={player.protected}
          autoFocus
          autoComplete="off"
          placeholder="pl. peldaemail@gmail.com"
          aria-invalid={error !== null}
          aria-describedby={error ? errorId : undefined}
          className={cn(inputClass, 'flex-1')}
        />
        <div className="flex gap-2">
          <Button type="submit" disabled={player.protected} className={cn(goldButtonClass, 'flex-1')}>
            Mentés
          </Button>
          <Button type="button" variant="outline" onClick={onDone} className={cn(secondaryButtonClass, 'flex-1')}>
            Mégse
          </Button>
        </div>
      </div>
      {error && (
        <p id={errorId} role="alert" className="text-sm text-danger">
          {error}
        </p>
      )}

      <AlertDialog open={confirming} onOpenChange={(next) => !next && !change.isPending && setConfirming(false)}>
        <AlertDialogContent className="gap-4 p-6 text-left sm:max-w-115">
          <AlertDialogTitle className="font-heading text-xl font-bold">Biztosan átírod az e-mail címet?</AlertDialogTitle>
          <AlertDialogDescription className="text-soft wrap-anywhere">
            {`${player.name}: ${player.email ?? 'nincs'} → ${email}`}
          </AlertDialogDescription>
          <div className="flex justify-end gap-2.5">
            <AlertDialogCancel variant="outline" disabled={change.isPending} className={confirmButtonClass}>
              Mégse
            </AlertDialogCancel>
            <Button type="button" onClick={save} disabled={change.isPending} className={confirmButtonClass}>
              {change.isPending ? 'Átírás…' : 'Átírás'}
            </Button>
          </div>
        </AlertDialogContent>
      </AlertDialog>
    </form>
  )
}

/** "Kikapcsolás" after "Biztosan?" (for a player who lost the phone); disabled on a manager's account, with no text. */
function TwoFactorOff({ player }: { player: ManagementPlayer }) {
  const disable = useDisablePlayerTwoFactor(player.name)
  const [confirming, setConfirming] = useState(false)
  // isPending updates only after a render: a double click must not send twice (one log row per change).
  const sending = useRef(false)

  function save() {
    if (sending.current) return
    sending.current = true
    disable.mutate(undefined, {
      onSettled: () => {
        sending.current = false
      },
      onSuccess: () => {
        setConfirming(false)
        toast.success('2FA kikapcsolva.')
      },
      onError: (failure) => {
        setConfirming(false)
        toastError(failure)
      },
    })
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

      <AlertDialog open={confirming} onOpenChange={(next) => !next && !disable.isPending && setConfirming(false)}>
        <AlertDialogContent className="gap-4 p-6 text-left sm:max-w-115">
          <AlertDialogTitle className="font-heading text-xl font-bold wrap-anywhere">{`Biztosan kikapcsolod ${player.name} 2FA-ját?`}</AlertDialogTitle>
          <AlertDialogDescription className="text-soft">A játékos a következő belépéskor már csak a jelszavával lép be.</AlertDialogDescription>
          <div className="flex justify-end gap-2.5">
            <AlertDialogCancel variant="outline" disabled={disable.isPending} className={confirmButtonClass}>
              Mégse
            </AlertDialogCancel>
            <Button
              type="button"
              onClick={save}
              disabled={disable.isPending}
              className={cn(confirmButtonClass, 'bg-danger text-background hover:bg-danger/85')}
            >
              {disable.isPending ? 'Kikapcsolás…' : 'Kikapcsolás'}
            </Button>
          </div>
        </AlertDialogContent>
      </AlertDialog>
    </>
  )
}
