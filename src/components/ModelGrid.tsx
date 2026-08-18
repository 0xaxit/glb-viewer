import { Box, Heart } from 'lucide-react'
import { cn } from '@/lib/utils'
import { formatBytes, type ModelEntry } from '@/models'

export function ModelGrid({
  models,
  cardSize,
  favorites,
  onOpen,
  onToggleFavorite,
  emptyMessage,
}: {
  models: ModelEntry[]
  /** Minimum card width in rem — driven by the size slider in the panel header. */
  cardSize: number
  favorites: Set<string>
  onOpen: (id: string) => void
  onToggleFavorite: (id: string) => void
  emptyMessage: React.ReactNode
}) {
  if (models.length === 0) {
    return (
      <div className="text-muted-foreground grid flex-1 place-items-center px-6 py-16 text-center text-sm">
        {emptyMessage}
      </div>
    )
  }

  return (
    <div
      className="grid gap-4"
      style={{ gridTemplateColumns: `repeat(auto-fill, minmax(${cardSize}rem, 1fr))` }}
    >
      {models.map((m) => {
        const thumb = m.thumbUrl
        const isFavorite = favorites.has(m.id)
        return (
          <div key={m.id} className="group flex flex-col gap-2">
            <button
              type="button"
              onClick={() => onOpen(m.id)}
              aria-label={`Open ${m.name}`}
              className={cn(
                'bg-elevated relative aspect-square w-full overflow-hidden rounded-lg',
                'border-card-border border transition-colors duration-200',
                'hover:border-foreground/45 focus-visible:ring-ring outline-none focus-visible:ring-2',
              )}
            >
              {thumb ? (
                <img
                  src={thumb}
                  alt=""
                  loading="lazy"
                  className="size-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
                />
              ) : (
                // No cover art in the bucket yet — run the thumbnail pass (README).
                <span className="grid size-full place-items-center gap-3">
                  <span className="bg-surface ring-border text-foreground/70 grid size-14 place-items-center rounded-lg ring-1">
                    <Box className="size-6" strokeWidth={1.5} />
                  </span>
                </span>
              )}
            </button>

            <div className="flex items-center gap-2 px-1">
              <span className="text-foreground/90 min-w-0 truncate text-[0.8125rem]">{m.name}</span>
              {/* File weight sits with the name — the thing you check before
                  shipping an asset, so it belongs on the card, not one click in. */}
              <span className="bg-elevated text-muted-foreground shrink-0 rounded px-1.5 py-0.5 font-mono text-[0.625rem] tabular-nums">
                {formatBytes(m.bytes)}
              </span>
              <span className="flex-1" />
              <button
                type="button"
                onClick={() => onToggleFavorite(m.id)}
                aria-pressed={isFavorite}
                aria-label={isFavorite ? `Unfavorite ${m.name}` : `Favorite ${m.name}`}
                className={cn(
                  'rounded-md p-1 transition-colors',
                  'focus-visible:ring-ring/50 outline-none focus-visible:ring-[3px]',
                  isFavorite
                    ? 'text-brand'
                    : 'text-muted-foreground/60 hover:text-foreground opacity-0 group-hover:opacity-100 focus-visible:opacity-100',
                )}
              >
                <Heart className={cn('size-3.5', isFavorite && 'fill-current')} />
              </button>
            </div>
          </div>
        )
      })}
    </div>
  )
}
