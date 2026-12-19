import { useState, type ReactNode } from 'react'

import { rankColor } from '@/components/app/rankColor'
import { cn } from '@/lib/utils'

import { useRankLooks } from './rankLooks'
import { Tag } from './ui'

/**
 * A rank as a label ("Manager", "Admin+", "Caster"): its own colour on a 14% tint of it, with a 1 px edge in a stronger
 * (30%) tint of it; without a colour the neutral tag. The players table and the player page's header.
 */
export function RankTag({ rank, className }: { rank: { name: string; color: string | null }; className?: string }) {
  const tint = rank.color
    ? {
        ...rankColor(rank.color),
        backgroundColor: `color-mix(in srgb, ${rank.color} 14%, transparent)`,
        borderColor: `color-mix(in srgb, ${rank.color} 30%, transparent)`,
      }
    : undefined
  return (
    <Tag tone={tint ? undefined : 'neutral'} style={tint} className={className}>
      {rank.name}
    </Tag>
  )
}

/**
 * A group's in-game prefix image (the shop's, through useRankLooks), pixelated, its width following its height. `fallback`
 * without one: the shop sells no rank for the group, the rank has no prefix image, it did not load, or the list is loading.
 */
function PrefixImage({ group, name, className, fallback }: { group: string; name?: string; className: string; fallback: ReactNode }) {
  const look = useRankLooks()(group)
  // The address that failed to load: a corrected address is tried again.
  const [broken, setBroken] = useState<string | null>(null)
  const url = look?.prefixUrl
  if (!url || url === broken) return fallback
  return (
    <img
      src={url}
      alt={name ?? look.name}
      onError={() => setBroken(url)}
      className={cn('w-auto max-w-full shrink-0 object-contain [image-rendering:pixelated]', className)}
    />
  )
}

/** A rank known only by its group: its prefix image, 23 px high, named by the shop's name; else the group as plain bold text. */
export function RankImage({ group }: { group: string }) {
  return <PrefixImage group={group} className="h-5.75" fallback={<span className="font-bold">{group}</span>} />
}

/**
 * A rank in the Management lists and the player header: its prefix image, 18 px high unless the caller sizes it, named by
 * the rank's name; else the coloured text tag in the game's colour.
 */
export function RankMark({
  rank,
  className,
  tagClassName,
}: {
  rank: { group: string; name: string; color: string | null }
  className?: string
  /** For the text tag only (`className` sizes the image). */
  tagClassName?: string
}) {
  return (
    <PrefixImage
      group={rank.group}
      name={rank.name}
      className={cn('h-4.5', className)}
      fallback={<RankTag rank={rank} className={tagClassName} />}
    />
  )
}
