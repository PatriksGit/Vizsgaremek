import { useEffect, useId, useRef, useState, type ChangeEvent } from 'react'
import type { UseFormReturn } from 'react-hook-form'
import { useNavigate } from 'react-router'
import { toast } from 'sonner'

import { Button } from '@/components/ui/button'
import { managementRankPage } from '@/features/app/nav'
import { applyApiError } from '@/features/auth/errors'
import { ApiError, formMessage } from '@/lib/api'
import { useHere } from '@/lib/here'

import { BackToRanks, RankForm } from './RankForm'
import { checkedGif, checkedPrefix } from './rankImages'
import { RankLivePreview } from './RankLivePreview'
import { rankFormValues, rankText, type RankFormValues } from './rankSchema'
import { useCreateRank } from './ranksApi'
import { PageTitle } from './ui'

/** The backend's keys on the form's fields; gif and prefix are not form fields (the pickers show them). */
const fieldFor = {
  group: 'group',
  name: 'name',
  details: 'details',
  price_30: 'price30',
  price_90: 'price90',
  season_ends_on: 'seasonEndsOn',
  color: 'color',
} as const

type Picked = { file: File; url: string }

/**
 * One image picked for the create form: the checked file with a local preview, the refusal's text, and the pick
 * handler. A refusal keeps the earlier pick; a replaced or unmounted preview URL is revoked.
 */
function usePicked(check: (file: File) => File | Promise<File>) {
  const [picked, setPicked] = useState<Picked | null>(null)
  const [error, setError] = useState<string | null>(null)
  // Only the latest pick counts: a slow prefix check must not overwrite a newer pick.
  const latest = useRef(0)

  useEffect(() => {
    const url = picked?.url
    return () => {
      if (url) URL.revokeObjectURL(url)
    }
  }, [picked?.url])

  async function pick(file: File) {
    const mine = ++latest.current
    setError(null)
    try {
      const ready = await check(file)
      if (mine === latest.current) setPicked({ file: ready, url: URL.createObjectURL(ready) })
    } catch (refusal) {
      if (mine === latest.current) setError(refusal instanceof Error ? refusal.message : formMessage(refusal))
    }
  }

  return { picked, error, setError, pick }
}

type PickerProps = {
  title: string
  accept: string
  /** The hidden file input's name (tests pick through it). */
  inputLabel: string
  buttonLabel: string
  previewAlt: string
  picked: Picked | null
  error: string | null
  onPick: (file: File) => void
}

/** A file picker: the title (h3, under the Képek card's), the chosen file's name with a preview, the hidden input behind a visible button. */
function Picker({ title, accept, inputLabel, buttonLabel, previewAlt, picked, error, onPick }: PickerProps) {
  const input = useRef<HTMLInputElement>(null)
  const titleId = useId()
  const errorId = useId()

  function changed(event: ChangeEvent<HTMLInputElement>) {
    const element = event.currentTarget
    const file = element.files?.[0]
    // Emptied after EVERY pick: otherwise picking the same file again fires no change.
    element.value = ''
    if (file) onPick(file)
  }

  return (
    <section aria-labelledby={titleId} className="flex min-w-0 flex-col gap-3">
      <h3 id={titleId} className="text-sm leading-snug font-medium text-foreground">
        {title}
      </h3>
      {picked && (
        <div className="flex min-w-0 flex-col gap-2">
          <img src={picked.url} alt={previewAlt} className="max-h-40 self-start rounded-xl border border-line bg-background p-2" />
          <p className="text-sm wrap-anywhere text-muted-foreground">{picked.file.name}</p>
        </div>
      )}
      <input ref={input} type="file" accept={accept} aria-label={inputLabel} hidden onChange={changed} />
      <div>
        <Button
          type="button"
          variant="outline"
          onClick={() => input.current?.click()}
          aria-describedby={error ? errorId : undefined}
          className="h-11 rounded-full px-5 font-bold md:h-10"
        >
          {buttonLabel}
        </Button>
      </div>
      {error && (
        <p id={errorId} role="alert" className="text-sm text-danger">
          {error}
        </p>
      )}
    </section>
  )
}

/**
 * /management/uj-rang: a new rank, its GIF (required) and prefix (optional) picked before the one multipart POST; the
 * same cards and live preview as the edit page (artboard RankEdit), the preview showing the picked files.
 */
export function ManagementNewRankPage() {
  const create = useCreateRank()
  const navigate = useNavigate()
  // A rank created after the manager moved on does not pull them back (review A2-1).
  const here = useHere()
  const gif = usePicked(checkedGif)
  const prefix = usePicked(checkedPrefix)

  async function save(values: RankFormValues, form: UseFormReturn<RankFormValues>) {
    gif.setError(null)
    prefix.setError(null)
    if (!gif.picked) {
      gif.setError('Válassz egy GIF-et.')
      return
    }
    try {
      const rank = await create.mutateAsync({
        ...rankText(values),
        group: values.group,
        gif: gif.picked.file,
        prefix: prefix.picked?.file ?? null,
      })
      toast.success('Rang létrehozva.')
      if (here.current !== null) navigate(managementRankPage(rank.group), { replace: true })
    } catch (failure) {
      if (!(failure instanceof ApiError)) {
        applyApiError(failure, form.setError, fieldFor)
        return
      }
      const { gif: gifError, prefix: prefixError, ...rest } = failure.fieldErrors
      gif.setError(gifError ?? null)
      prefix.setError(prefixError ?? null)
      // A file error alone is shown under its picker; repeating it in the form's error line would be noise.
      if (Object.keys(rest).length > 0 || (!gifError && !prefixError)) {
        applyApiError(new ApiError(failure.status, failure.message, rest, { code: failure.code }), form.setError, fieldFor)
      }
    }
  }

  return (
    <>
      <PageTitle title="Új rang" />
      <BackToRanks />
      <RankForm
        defaults={rankFormValues()}
        group={{ editable: true }}
        onSubmit={save}
        preview={(values) => (
          // No rank yet: no LuckPerms colour to show (the site gold in that mode), the picked files' local previews.
          <RankLivePreview
            values={values}
            group={values.group}
            luckpermsColor={null}
            gifUrl={gif.picked?.url ?? null}
            prefixUrl={prefix.picked?.url ?? null}
          />
        )}
        footer={(_form, busy) => (
          <Button type="submit" disabled={busy} className="h-11 self-end rounded-full px-6 font-extrabold md:h-10 max-sm:w-full">
            {busy ? 'Létrehozás…' : 'Létrehozás'}
          </Button>
        )}
      >
        <div className="grid gap-6 md:grid-cols-2 md:gap-x-5">
          <Picker
            title="GIF"
            accept="image/gif"
            inputLabel="GIF fájl"
            buttonLabel="GIF kiválasztása"
            previewAlt="A kiválasztott GIF előnézete"
            picked={gif.picked}
            error={gif.error}
            onPick={(file) => void gif.pick(file)}
          />
          <Picker
            title="Prefix kép (nem kötelező)"
            accept="image/png"
            inputLabel="Prefix kép fájl"
            buttonLabel="Prefix kép kiválasztása"
            previewAlt="A kiválasztott prefix kép előnézete"
            picked={prefix.picked}
            error={prefix.error}
            onPick={(file) => void prefix.pick(file)}
          />
        </div>
      </RankForm>
    </>
  )
}
