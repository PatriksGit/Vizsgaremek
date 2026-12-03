import { faChevronRight } from '@fortawesome/free-solid-svg-icons'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import { useRef, useState } from 'react'
import { Link } from 'react-router'
import { toast } from 'sonner'

import { focusRing } from '@/components/app/interactive'
import { NoData } from '@/components/app/NoData'
import { PlayerHead } from '@/components/app/PlayerHead'
import { AlertDialog, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogTitle } from '@/components/ui/alert-dialog'
import { Button } from '@/components/ui/button'
import { managementPlayerPage } from '@/features/app/nav'
import { budapestDayAndTime, dateOrDash } from '@/lib/budapest'
import { toastError } from '@/lib/toastError'
import { cn } from '@/lib/utils'

import { None } from './None'
import { confirmButtonClass, dangerButtonClass, playerRowClass, rowButtonClass, RowLabel } from './PlayerAccountCard'
import { useDisablePlayerTwoFactor, type ManagementPlayer, type PlayerPunishment } from './playersApi'
import { Card, CardRow, Tag } from './ui'

/** The player page's right column (artboard Player): Biztonság, Zárolás (only when locked), Büntetések, same-IP accounts. */
export function PlayerSideCards({ player }: { player: ManagementPlayer }) {
  return (
    <div className="flex min-w-0 flex-col gap-4">
      <SecurityCard player={player} />
      {player.locked && <LockCard lock={player.lock} />}
      <PunishmentsCard punishments={player.punishments} />
      <SameIpCard names={player.same_ip_accounts.map((account) => account.name)} />
    </div>
  )
}

/** Biztonság: the 2FA state and, only while it is on, Kikapcsolás (for a player who lost the phone). */
function SecurityCard({ player }: { player: ManagementPlayer }) {
  const on = player.two_factor_enabled
  return (
    <Card title="Biztonság">
      <CardRow className={playerRowClass}>
        <div className="min-w-0 flex-[1_1_9.5rem]">
          <span className="font-bold text-foreground">2FA</span>
          <span className={cn('block text-sm', on ? 'text-ok' : 'text-muted-foreground')}>{on ? 'Bekapcsolva' : 'Kikapcsolva'}</span>
        </div>
        {on && <TwoFactorOff player={player} />}
      </CardRow>
    </Card>
  )
}

/** "Kikapcsolás" after "Biztosan?"; disabled on a manager's account, with no text. */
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
        className={cn(rowButtonClass, dangerButtonClass)}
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

/** Zárolás: RuneAuth's lock (set in game by staff): why, by whom, when. */
function LockCard({ lock }: { lock: ManagementPlayer['lock'] }) {
  return (
    <Card title="Zárolás">
      <CardRow className={playerRowClass}>
        <RowLabel>Indok</RowLabel>
        <span className="min-w-0 flex-[1_1_9rem] wrap-anywhere text-foreground">{lock?.reason ?? <None />}</span>
      </CardRow>
      <CardRow className={playerRowClass}>
        <RowLabel>Zárolta</RowLabel>
        <span className="min-w-0 flex-[1_1_9rem] wrap-anywhere text-foreground">{lock?.locked_by ?? <None />}</span>
      </CardRow>
      <CardRow className={playerRowClass}>
        <RowLabel>Időpont</RowLabel>
        <span className="min-w-0 flex-[1_1_9rem] text-foreground">{lock ? dateOrDash(lock.locked_at, budapestDayAndTime) : <None />}</span>
      </CardRow>
    </Card>
  )
}

const KIND_LABEL = { ban: 'Kitiltás', mute: 'Némítás' } as const

/** Büntetések: every LiteBans ban and mute, an in-force one marked "Aktív"; null (LiteBans unreadable) is the dash. */
function PunishmentsCard({ punishments }: { punishments: PlayerPunishment[] | null }) {
  return (
    <Card title="Büntetések">
      {punishments === null && (
        <CardRow className="text-muted-foreground">
          <NoData />
        </CardRow>
      )}
      {punishments?.length === 0 && <CardRow className="text-muted-foreground">Nincs aktív vagy korábbi büntetése.</CardRow>}
      {punishments && punishments.length > 0 && (
        <ul>
          {punishments.map((punishment) => (
            <li
              key={`${punishment.kind}-${punishment.issued_at}`}
              className="flex flex-col gap-1 border-t border-border px-5 py-3.25"
            >
              <span className="flex flex-wrap items-center gap-2">
                <b className="font-bold text-foreground">{KIND_LABEL[punishment.kind]}</b>
                {punishment.active && <Tag className="bg-danger/12 text-danger">Aktív</Tag>}
              </span>
              <span className="wrap-anywhere text-soft">{punishment.reason}</span>
              <span className="text-sm text-muted-foreground">
                {punishment.issued_by} · {dateOrDash(punishment.issued_at, budapestDayAndTime)} –{' '}
                {punishment.until ? dateOrDash(punishment.until, budapestDayAndTime) : 'Végleges'}
              </span>
            </li>
          ))}
        </ul>
      )}
    </Card>
  )
}

/** Fiókok azonos IP-ről: links to the other accounts' pages (a page per player, keyed by the name, starts afresh). */
function SameIpCard({ names }: { names: string[] }) {
  return (
    <Card title="Fiókok azonos IP-ről">
      {names.length === 0 ? (
        <CardRow className="text-muted-foreground">Nincs másik fiók ezekről az IP-címekről.</CardRow>
      ) : (
        <ul>
          {names.map((name) => (
            <li key={name} className="last:*:rounded-b-xl">
              <Link
                to={managementPlayerPage(name)}
                className={cn(
                  'flex min-h-11 items-center gap-3 border-t border-border px-5 py-3.25 font-bold text-foreground transition-colors hover:bg-raised hover:text-primary',
                  focusRing,
                )}
              >
                <PlayerHead name={name} className="size-8 shrink-0 rounded-sm" />
                <span className="min-w-0 flex-1 wrap-anywhere">{name}</span>
                <FontAwesomeIcon icon={faChevronRight} aria-hidden="true" className="size-3 text-muted-foreground" />
              </Link>
            </li>
          ))}
        </ul>
      )}
    </Card>
  )
}
