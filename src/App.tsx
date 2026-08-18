import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  ArrowLeft,
  Box,
  Heart,
  Maximize2,
  Menu,
  Minus,
  Plus,
  RotateCcw,
  RotateCw,
} from 'lucide-react'
import { Viewer } from '@/components/Viewer'
import type { ViewerHandle } from '@/components/Viewer'
import { LibrarySidebar } from '@/components/LibrarySidebar'
import type { Filter } from '@/components/LibrarySidebar'
import { ModelGrid } from '@/components/ModelGrid'
import { formatBytes, models } from '@/models'
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle, SheetTrigger } from '@/components/ui/sheet'
import { Slider } from '@/components/ui/slider'
import { Toggle } from '@/components/ui/toggle'
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip'

const FAVORITES_KEY = 'glb-viewer:favorites'
const MIN_CARD = 8.75
const MAX_CARD = 21.25

function loadFavorites(): Set<string> {
  try {
    const raw = localStorage.getItem(FAVORITES_KEY)
    return new Set(raw ? (JSON.parse(raw) as string[]) : [])
  } catch {
    return new Set()
  }
}

/** Rounded pill that hosts a slider, mirroring the panel header control. */
function SliderPill({
  value,
  onChange,
  leading,
  trailing,
  label,
  className,
}: {
  value: number
  onChange: (value: number) => void
  leading: React.ReactNode
  trailing?: React.ReactNode
  label: string
  className?: string
}) {
  return (
    <div
      className={cn(
        'bg-background/70 flex items-center gap-3 rounded-md border px-3 py-2',
        className,
      )}
    >
      <span className="text-muted-foreground [&_svg]:size-4">{leading}</span>
      <div className="w-28 shrink-0 sm:w-40">
        <Slider
          value={[value]}
          onValueChange={(next) => onChange(Array.isArray(next) ? next[0] : next)}
          aria-label={label}
        />
      </div>
      {trailing ? <span className="text-muted-foreground [&_svg]:size-4">{trailing}</span> : null}
    </div>
  )
}

export default function App() {
  const [query, setQuery] = useState('')
  const [filter, setFilter] = useState<Filter>('all')
  const [openId, setOpenId] = useState<string | null>(null)
  const [favorites, setFavorites] = useState<Set<string>>(loadFavorites)
  const [cardSize, setCardSize] = useState(50)
  const [zoom, setZoom] = useState(0)
  const [autoRotate, setAutoRotate] = useState(false)
  const [navOpen, setNavOpen] = useState(false)

  const viewer = useRef<ViewerHandle>(null)

  useEffect(() => {
    localStorage.setItem(FAVORITES_KEY, JSON.stringify([...favorites]))
  }, [favorites])

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase()
    return models.filter((m) => {
      if (filter === 'favorites' && !favorites.has(m.id)) return false
      if (!q) return true
      return m.name.toLowerCase().includes(q) || m.id.toLowerCase().includes(q)
    })
  }, [query, filter, favorites])

  const open = openId ? (models.find((m) => m.id === openId) ?? null) : null

  const toggleFavorite = useCallback((id: string) => {
    setFavorites((prev) => {
      const next = new Set(prev)
      if (!next.delete(id)) next.add(id)
      return next
    })
  }, [])

  const select = (id: string) => {
    setOpenId(id)
    setNavOpen(false)
  }

  const sidebar = (
    <LibrarySidebar
      query={query}
      onQueryChange={setQuery}
      filter={filter}
      onFilterChange={setFilter}
      total={models.length}
      favoriteCount={favorites.size}
      models={visible}
      activeId={openId}
      onSelect={select}
    />
  )

  return (
    <TooltipProvider delay={200}>
      <div className="flex h-full flex-col">
        {/* ---------- top bar ---------- */}
        <header className="flex h-14 shrink-0 items-center gap-3 px-3 sm:px-4">
          <Sheet open={navOpen} onOpenChange={setNavOpen}>
            <SheetTrigger
              render={
                <Button variant="ghost" size="icon" className="md:hidden" aria-label="Open library" />
              }
            >
              <Menu />
            </SheetTrigger>
            <SheetContent side="left" className="bg-background w-72 p-0">
              <SheetHeader className="sr-only">
                <SheetTitle>Library</SheetTitle>
                <SheetDescription>Browse and open a model</SheetDescription>
              </SheetHeader>
              {sidebar}
            </SheetContent>
          </Sheet>

          <div className="flex items-center gap-2.5">
            <span className="bg-foreground text-background grid size-7 place-items-center rounded-lg">
              <Box className="size-4" strokeWidth={2.25} />
            </span>
            <span className="text-[0.9375rem] font-semibold tracking-tight">Studio</span>
          </div>

          <nav className="hidden items-center gap-1 sm:flex">
            <button
              type="button"
              onClick={() => setOpenId(null)}
              className={cn(
                'rounded-lg px-3 py-1.5 text-sm transition-colors',
                open
                  ? 'text-muted-foreground hover:text-foreground'
                  : 'text-foreground font-medium',
              )}
            >
              Library
            </button>
            <span
              className={cn(
                'rounded-lg px-3 py-1.5 text-sm transition-colors',
                open ? 'text-foreground font-medium' : 'text-muted-foreground/50',
              )}
            >
              Viewer
            </span>
          </nav>

          <div className="ml-auto flex items-center gap-3">
            <span className="text-muted-foreground hidden text-xs sm:block">
              {models.length} {models.length === 1 ? 'model' : 'models'}
            </span>
            <span className="ring-brand/70 bg-elevated size-7 rounded-full ring-2" />
          </div>
        </header>

        <div className="flex min-h-0 flex-1">
          {/* ---------- sidebar ---------- */}
          <aside className="hidden w-[16.5rem] shrink-0 md:block">{sidebar}</aside>

          {/* ---------- panel ---------- */}
          <main className="min-w-0 flex-1 pr-3 pb-3 pl-3 sm:pr-4 sm:pb-4 md:pl-0">
            <div className="bg-surface flex h-full flex-col overflow-hidden rounded-xl border">
              {open ? (
                <>
                  <div className="flex items-center gap-3 px-4 py-3 sm:px-5">
                    <Button
                      variant="ghost"
                      size="icon"
                      className="rounded-md"
                      onClick={() => setOpenId(null)}
                      aria-label="Back to library"
                    >
                      <ArrowLeft />
                    </Button>
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <h1 className="truncate text-[0.9375rem] font-semibold tracking-tight">
                          {open.name}
                        </h1>
                        <span className="bg-elevated text-muted-foreground shrink-0 rounded px-1.5 py-0.5 font-mono text-[0.6875rem] tabular-nums">
                          {formatBytes(open.bytes)}
                        </span>
                      </div>
                      <p className="text-muted-foreground truncate font-mono text-[0.6875rem]">
                        {open.id}.glb
                      </p>
                    </div>

                    <div className="ml-auto flex items-center gap-2">
                      <SliderPill
                        className="hidden sm:flex"
                        label="Zoom"
                        value={zoom}
                        onChange={(next) => {
                          setZoom(next)
                          viewer.current?.setZoom(next)
                        }}
                        leading={<Minus />}
                        trailing={<Plus />}
                      />
                      <Tooltip>
                        <TooltipTrigger
                          render={
                            <Toggle
                              pressed={autoRotate}
                              onPressedChange={setAutoRotate}
                              className="size-9 rounded-md"
                              aria-label="Auto orbit"
                            />
                          }
                        >
                          <RotateCw />
                        </TooltipTrigger>
                        <TooltipContent>Auto orbit</TooltipContent>
                      </Tooltip>
                      <Tooltip>
                        <TooltipTrigger
                          render={
                            <Button
                              variant="ghost"
                              size="icon"
                              className="rounded-md"
                              onClick={() => viewer.current?.reset()}
                              aria-label="Reset view"
                            />
                          }
                        >
                          <RotateCcw />
                        </TooltipTrigger>
                        <TooltipContent>Reset view ( R )</TooltipContent>
                      </Tooltip>
                      <Tooltip>
                        <TooltipTrigger
                          render={
                            <Button
                              variant="ghost"
                              size="icon"
                              className={cn(
                                'rounded-md',
                                favorites.has(open.id) && 'text-brand hover:text-brand',
                              )}
                              onClick={() => toggleFavorite(open.id)}
                              aria-label="Toggle favorite"
                            />
                          }
                        >
                          <Heart className={cn(favorites.has(open.id) && 'fill-current')} />
                        </TooltipTrigger>
                        <TooltipContent>Favorite</TooltipContent>
                      </Tooltip>
                    </div>
                  </div>

                  <div className="relative flex-1 overflow-hidden">
                    <Viewer
                      model={open}
                      handleRef={viewer}
                      onZoomChange={setZoom}
                      azimuth={open.azimuth ?? undefined}
                      autoRotate={autoRotate}
                    />
                    <p className="text-muted-foreground pointer-events-none absolute bottom-4 left-5 text-xs">
                      drag to rotate · scroll to zoom
                    </p>
                  </div>
                </>
              ) : (
                <>
                  <div className="flex items-center gap-4 px-5 py-4 sm:px-6 sm:py-5">
                    <h1 className="text-2xl font-semibold tracking-tight">
                      {filter === 'favorites' ? 'Favorites' : 'All models'}
                    </h1>
                    <SliderPill
                      className="ml-auto"
                      label="Card size"
                      value={cardSize}
                      onChange={setCardSize}
                      leading={<Maximize2 />}
                    />
                  </div>

                  <div className="scroll-slim flex flex-1 flex-col overflow-y-auto px-5 pb-6 sm:px-6">
                    <ModelGrid
                      models={visible}
                      cardSize={MIN_CARD + ((MAX_CARD - MIN_CARD) * cardSize) / 100}
                      favorites={favorites}
                      onOpen={select}
                      onToggleFavorite={toggleFavorite}
                      emptyMessage={
                        models.length === 0 ? (
                          <>
                            No models yet — drop a{' '}
                            <span className="text-foreground font-mono">.glb</span> into{' '}
                            <span className="text-foreground font-mono">src/assets/glb/</span>.
                          </>
                        ) : filter === 'favorites' ? (
                          'No favorites yet.'
                        ) : (
                          <>No models match “{query}”.</>
                        )
                      }
                    />
                  </div>
                </>
              )}
            </div>
          </main>
        </div>
      </div>
    </TooltipProvider>
  )
}
