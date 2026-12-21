import { faCheck, faCopy, faMobileScreen } from '@fortawesome/free-solid-svg-icons'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import QRCode from 'qrcode'
import { useEffect, useState } from 'react'

import { LoadError } from '@/components/app/LoadError'
import { Button, buttonVariants } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { useLastError } from '@/hooks/useLastError'
import { formMessage } from '@/lib/api'
import { toastMessage } from '@/lib/toastError'
import { cn } from '@/lib/utils'

import type { TwoFactorSetupRequest } from './api'
import { StepHeading } from './TwoFactorStepper'

/** The QR code of the otpauth:// address, drawn in the browser (the qrcode package, owner 2026-11-22). */
function QrCode({ url }: { url: string }) {
  const [image, setImage] = useState<{ url: string; src: string } | null>(null)

  useEffect(() => {
    let current = true
    // Dark on the light card, as the apps expect; a quiet margin of one module.
    QRCode.toDataURL(url, { margin: 1, width: 416, color: { dark: '#0C0B09', light: '#F2EDE4' } })
      .then((src) => current && setImage({ url, src }))
      .catch(() => current && setImage(null))
    return () => {
      current = false
    }
  }, [url])

  return (
    <span className="block rounded-2xl bg-foreground p-3.5">
      {image?.url === url ? (
        <img src={image.src} alt="QR-kód a hitelesítő alkalmazáshoz" className="size-48 [image-rendering:pixelated] md:size-52" />
      ) : (
        <Skeleton className="size-48 rounded md:size-52" />
      )}
    </span>
  )
}

/** The key in groups of four, easier to type into an app by hand (the app ignores the spaces). */
function groupedKey(secret: string) {
  return secret.match(/.{1,4}/g)?.join(' ') ?? secret
}

/** Step 2: the QR code and the key to type, or why the server gave none and the button that asks again. */
export function QrStep({ setup }: { setup: TwoFactorSetupRequest }) {
  const { data } = setup
  const [copied, setCopied] = useState(false)
  // Kept while it is asked again, so the pressed button stays.
  const error = useLastError(setup)

  const copyKey = async (secret: string) => {
    try {
      await navigator.clipboard.writeText(secret)
      setCopied(true)
    } catch {
      // No clipboard (an old browser, no permission): the key is on screen to type.
      toastMessage('A másolás nem sikerült.')
    }
  }

  return (
    <div className="flex flex-col gap-5">
      <StepHeading
        description={
          <>
            <span className="md:hidden">Ha ezen a telefonon van az app, nyisd meg vele a kulcsot. Másik eszközről olvasd be a QR-kódot.</span>
            <span className="max-md:hidden">Az appban adj hozzá új fiókot, és olvasd be a telefonod kamerájával ezt a kódot.</span>
          </>
        }
      >
        Olvasd be a QR-kódot
      </StepHeading>
      {!data && error ? (
        <LoadError message={formMessage(error)} query={{ refetch: () => setup.mutate(), isFetching: setup.isPending }} />
      ) : (
        <div className="flex items-center gap-6 max-md:flex-col-reverse max-md:items-stretch">
          <figure className="m-0 flex flex-none justify-center">
            {data ? <QrCode url={data.otpauthUrl} /> : <Skeleton className="size-55 rounded-2xl md:size-59" />}
          </figure>
          <div className="flex min-w-0 flex-1 flex-col gap-3">
            {/* On the phone itself the app opens the otpauth:// address directly. */}
            {data ? (
              <a href={data.otpauthUrl} className={cn(buttonVariants({ size: 'pill' }), 'md:hidden')}>
                <FontAwesomeIcon icon={faMobileScreen} aria-hidden="true" />
                Megnyitás az alkalmazásban
              </a>
            ) : (
              <Skeleton className="h-11 rounded-full md:hidden" />
            )}
            <span className="text-[0.8125rem] text-muted-foreground">Nem tudod beolvasni? Írd be ezt a kulcsot:</span>
            <span className="flex min-h-12 items-center gap-2 rounded-xl border border-line bg-sunken py-2 pr-2 pl-4">
              {data ? (
                // The whole key, wrapping if it must: someone typing it by hand needs every letter.
                <span className="min-w-0 flex-1 font-mono text-sm tracking-wider break-words text-foreground">{groupedKey(data.secret)}</span>
              ) : (
                <Skeleton className="h-4 flex-1 rounded" />
              )}
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={!data}
                onClick={() => data && void copyKey(data.secret)}
                className="h-8 flex-none rounded-full px-3 text-xs font-bold"
              >
                <FontAwesomeIcon icon={copied ? faCheck : faCopy} aria-hidden="true" />
                {copied ? 'Másolva' : 'Másolás'}
              </Button>
            </span>
          </div>
        </div>
      )}
    </div>
  )
}
