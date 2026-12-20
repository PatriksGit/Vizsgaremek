import { Fragment, type ReactNode } from 'react'

import { cn } from '@/lib/utils'

type MarkdownBlock =
  | { kind: 'heading'; level: number; text: string }
  | { kind: 'list'; items: string[] }
  | { kind: 'paragraph'; text: string }

/** The few Markdown blocks our texts use: headings, lists and paragraphs (lines joined). */
function parseMarkdown(source: string): MarkdownBlock[] {
  const blocks: MarkdownBlock[] = []
  let paragraph: string[] = []
  const endParagraph = () => {
    if (paragraph.length > 0) blocks.push({ kind: 'paragraph', text: paragraph.join(' ') })
    paragraph = []
  }

  for (const raw of source.split(/\r?\n/)) {
    const line = raw.trim()
    const heading = /^(#{1,3})\s+(.+)$/.exec(line)
    const item = /^[-*]\s+(.+)$/.exec(line)

    if (heading) {
      endParagraph()
      blocks.push({ kind: 'heading', level: heading[1].length, text: heading[2] })
    } else if (item) {
      endParagraph()
      const last = blocks.at(-1)
      if (last?.kind === 'list') last.items.push(item[1])
      else blocks.push({ kind: 'list', items: [item[1]] })
    } else if (line === '') {
      endParagraph()
    } else {
      paragraph.push(line)
    }
  }
  endParagraph()
  return blocks
}

/** "e-mail" and its forms never break at a hyphen ("e-" / "mail"). */
function words(text: string): ReactNode[] {
  return text.split(/(e-mail[\p{L}-]*)/iu).map((part, index) =>
    // split() with one group: every second part is a match.
    index % 2 === 1 ? (
      <span key={index} className="whitespace-nowrap">
        {part}
      </span>
    ) : (
      part
    ),
  )
}

/** **bold** spans; everything else, HTML included, stays plain text (React escapes it). */
function inline(text: string): ReactNode[] {
  return text.split(/(\*\*[^*]+\*\*)/).map((part, index) =>
    part.length > 4 && part.startsWith('**') && part.endsWith('**') ? (
      <strong key={index} className="font-bold text-foreground">
        {words(part.slice(2, -2))}
      </strong>
    ) : (
      <Fragment key={index}>{words(part)}</Fragment>
    ),
  )
}

/**
 * A longer text: a rank's "Mit kapsz?" (from the database, edited in
 * Management) and the legal texts. Only headings (#, ##, ###), lists (- or *),
 * paragraphs and **bold**; never renders HTML. Headings start at h3, under
 * the title of the dialog or the section.
 */
export function Markdown({ children, className }: { children: string; className?: string }) {
  return (
    <div className={cn('flex flex-col gap-3 text-sm leading-relaxed text-soft', className)}>
      {parseMarkdown(children).map((block, index) => {
        if (block.kind === 'heading') {
          const Heading = block.level === 3 ? 'h4' : 'h3'
          return (
            <Heading key={index} className="mt-2 font-heading text-lg font-bold wrap-anywhere text-foreground first:mt-0">
              {inline(block.text)}
            </Heading>
          )
        }
        if (block.kind === 'list') {
          return (
            <ul key={index} className="flex list-disc flex-col gap-1.5 pl-5 marker:text-primary">
              {block.items.map((item, itemIndex) => (
                <li key={itemIndex}>{inline(item)}</li>
              ))}
            </ul>
          )
        }
        return <p key={index}>{inline(block.text)}</p>
      })}
    </div>
  )
}
