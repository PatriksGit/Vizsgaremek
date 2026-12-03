import { useId, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { toast } from 'sonner'

import { AlertDialog, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogTitle } from '@/components/ui/alert-dialog'
import { Button } from '@/components/ui/button'
import { ApiError, formMessage } from '@/lib/api'
import { budapestDayAndTime, dateOrDash } from '@/lib/budapest'
import { cn } from '@/lib/utils'

import { None } from './None'
import { useChangePlayerEmail, type ManagementPlayer } from './playersApi'
import { Card, CardRow } from './ui'

/** A row of the player page's cards: label, value, action; on a narrow screen the parts wrap (the canvas's .row). */
export const playerRowClass = 'flex-wrap gap-x-4 gap-y-2'

/** A row's small action button (the canvas's .btn), at least 44 px tall on phones like every Button. */
export const rowButtonClass = 'h-10 rounded-lg border-line bg-raised px-3.5 text-sm font-bold text-foreground hover:bg-sunken'

/** The same button for an action that takes something away (switching 2FA off). */
export const dangerButtonClass = 'border-danger/50 bg-transparent text-danger hover:bg-danger/10 hover:text-danger'

/** The confirmation dialogs' two buttons. */
export const confirmButtonClass = 'h-11 rounded-full px-5 font-bold'

/** A row's label (the canvas's 130 px .lab column). */
export function RowLabel({ children }: { children: ReactNode }) {
  return <span className="w-32.5 shrink-0 font-semibold text-muted-foreground">{children}</span>
}

/** A date and an IP on one line ("2026. nov. 25. 19:30 · IP: 5.6.7.8"), each a dash when the account has none. */
function DateAndIp({ at, ip }: { at: string | null; ip: string | null }) {
  return (
    <span className="min-w-0 flex-[1_1_9rem] wrap-anywhere">
      <b className="font-bold text-foreground">{at ? dateOrDash(at, budapestDayAndTime) : <None />}</b>{' '}
      <span className="text-muted-foreground">· IP: {ip ?? <None />}</span>
    </span>
  )
}

/**
 * Fiók (artboard Player): the UUID with Másolás, the e-mail with Módosítás (an inline field, then the confirmation),
 * the registration and the last login with their IPs. Módosítás is disabled on a manager's account, with no text.
 */
export function PlayerAccountCard({ player }: { player: ManagementPlayer }) {
  const [editing, setEditing] = useState(false)
  const formId = useId()
  const editButton = useRef<HTMLButtonElement>(null)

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
      <CardRow className={playerRowClass}>
        <RowLabel>UUID</RowLabel>
        <span className="min-w-0 flex-[1_1_9rem] font-mono text-sm wrap-anywhere text-foreground">{player.uuid}</span>
        <Button type="button" variant="outline" onClick={() => void copy()} className={rowButtonClass}>
          Másolás
        </Button>
      </CardRow>
      <CardRow className={playerRowClass}>
        <RowLabel>E-mail</RowLabel>
        <span className="min-w-0 flex-[1_1_9rem] font-semibold wrap-anywhere text-foreground">{player.email ?? <None />}</span>
        <Button
          ref={editButton}
          type="button"
          variant="outline"
          // Task 18 adds the rune row's own "Módosítás": the name says which one.
          aria-label="Módosítás: e-mail"
          aria-expanded={editing}
          aria-controls={editing ? formId : undefined}
          onClick={() => setEditing((open) => !open)}
          disabled={player.protected}
          className={rowButtonClass}
        >
          Módosítás
        </Button>
      </CardRow>
      {editing && <EmailForm id={formId} player={player} onDone={closeForm} />}
      <CardRow className={playerRowClass}>
        <RowLabel>Regisztrált</RowLabel>
        <DateAndIp at={player.registered_at} ip={player.registered_ip} />
      </CardRow>
      <CardRow className={playerRowClass}>
        <RowLabel>Utolsó belépés</RowLabel>
        <DateAndIp at={player.last_login_at} ip={player.last_ip} />
      </CardRow>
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
      <label htmlFor={fieldId} className="text-sm font-bold text-foreground">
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
          className="h-11 min-w-0 flex-1 rounded-lg border border-line bg-sunken px-4 text-base text-foreground outline-none placeholder:text-muted-foreground focus-visible:border-primary/60 focus-visible:ring-3 focus-visible:ring-primary/20 disabled:opacity-50 md:h-10"
        />
        <div className="flex gap-2">
          <Button type="submit" disabled={player.protected} className="h-11 flex-1 rounded-lg px-4 font-bold md:h-10">
            Mentés
          </Button>
          <Button type="button" variant="outline" onClick={onDone} className={cn(rowButtonClass, 'h-11 flex-1 md:h-10')}>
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
