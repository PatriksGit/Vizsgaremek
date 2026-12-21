import { useEffect, useState } from 'react'
import { Link, useLocation } from 'react-router'

import { BackLink } from '@/components/app/BackLink'
import { focusRing } from '@/components/app/interactive'
import { Markdown } from '@/components/app/Markdown'
import { SiteFooter } from '@/components/SiteFooter'
import { site } from '@/config/site'
import { PAGES } from '@/features/app/nav'
import { cn } from '@/lib/utils'

import { DraftNotice } from './DraftNotice'
import { legalTextPath, type LegalTextId, legalTexts } from './texts'

const texts = Object.entries(legalTexts) as [LegalTextId, (typeof legalTexts)[LegalTextId]][]

/**
 * The terms, the privacy notice and the imprint under each other, for guests and players alike; #<id> opens at one.
 * Wide screens keep the contents beside the text, with the gold bar of the site's menu at the one being read.
 */
export function LegalPage() {
  const { hash, key } = useLocation()
  const current = useTextInView()

  // The router does not follow a fragment by itself. `key`: the same link pressed again goes there again.
  useEffect(() => {
    const section = document.getElementById(hash.slice(1))
    section?.scrollIntoView()
    section?.focus({ preventScroll: true })
  }, [hash, key])

  return (
    <div className="flex min-h-dvh flex-col bg-background">
      <title>{`Jogi tudnivalók | ${site.name}`}</title>

      <header className="relative isolate border-b border-border">
        <picture>
          <source media="(width < 48rem)" srcSet="/backgrounds/hero-spawn-mobile.webp" />
          <img src="/backgrounds/hero-spawn.webp" alt="" className="absolute inset-0 -z-10 size-full object-cover object-[50%_60%]" />
        </picture>
        {/* Dark on the left, under the words; the lit square stays visible beside them. */}
        <div aria-hidden="true" className="absolute inset-0 -z-10 bg-linear-to-r from-background via-background/85 to-background/35" />
        <div className="mx-auto flex max-w-228 flex-col gap-12 px-4 pt-6 pb-8 sm:px-6 md:gap-16 md:pt-8 md:pb-10">
          <BackLink to={PAGES.home} className="text-soft">
            Vissza a RuneCenterbe
          </BackLink>
          <div className="flex flex-col gap-3">
            <h1 className="font-heading text-4xl font-bold wrap-anywhere text-foreground md:text-5xl">Jogi tudnivalók</h1>
            <p className="max-w-110 text-base/7 text-soft">Mik a szabályok, mit tárolunk rólad, és ki üzemelteti az oldalt.</p>
          </div>
        </div>
      </header>

      <div className="mx-auto grid w-full max-w-228 flex-1 gap-10 px-4 pt-6 pb-16 sm:px-6 lg:grid-cols-[15rem_minmax(0,1fr)] lg:gap-16 lg:pt-12">
        <nav aria-label="Ezen az oldalon" className="lg:sticky lg:top-12 lg:self-start">
          <ul className="flex flex-col border-border max-lg:divide-y max-lg:divide-border max-lg:border-b lg:border-l">
            {texts.map(([id, { title }]) => (
              <li key={id}>
                <Link
                  to={legalTextPath(id)}
                  aria-current={current === id ? 'location' : undefined}
                  className={cn(
                    'flex min-h-11 items-center rounded-sm text-sm font-semibold text-soft transition-colors hover:text-foreground',
                    'lg:-ml-px lg:rounded-l-none lg:border-l-3 lg:border-transparent lg:pl-4 lg:aria-[current]:border-primary lg:aria-[current]:text-foreground',
                    focusRing,
                  )}
                >
                  {title}
                </Link>
              </li>
            ))}
          </ul>
        </nav>

        {/* wrap-anywhere: an address in the text ("ugyfelszolgalat@naih.hu") breaks before it pushes a phone's page sideways. */}
        <main className="flex max-w-140 min-w-0 flex-col gap-14 wrap-anywhere">
          {texts.map(([id, { title, text }]) => (
            // The last one is tall enough to reach the top of the window, or its link would stop halfway.
            <section key={id} id={id} tabIndex={-1} aria-labelledby={`${id}-cim`} className="scroll-mt-12 outline-none last:min-h-[60dvh]">
              <h2 id={`${id}-cim`} className="mb-6 font-heading text-[1.75rem] leading-tight font-bold wrap-anywhere text-foreground md:text-[2rem]">
                {title}
              </h2>
              <div className="flex flex-col gap-6">
                <DraftNotice id={id} />
                <Markdown className="text-base/7">{text}</Markdown>
              </div>
            </section>
          ))}
        </main>
      </div>
      <SiteFooter />
    </div>
  )
}

/** The text being read: the last one whose top has passed a line at 30% of the window's height. */
function useTextInView() {
  const [current, setCurrent] = useState<LegalTextId>('aszf')

  useEffect(() => {
    const update = () => {
      const line = window.innerHeight * 0.3
      const passed = texts.filter(([id]) => document.getElementById(id)!.getBoundingClientRect().top <= line)
      setCurrent(passed.at(-1)?.[0] ?? 'aszf')
    }
    update()
    window.addEventListener('scroll', update, { passive: true })
    window.addEventListener('resize', update)
    return () => {
      window.removeEventListener('scroll', update)
      window.removeEventListener('resize', update)
    }
  }, [])

  return current
}
