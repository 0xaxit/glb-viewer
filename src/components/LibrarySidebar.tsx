import { useMemo, useState } from 'react'
import { Box, ChevronRight, Folder, FolderOpen, Heart, Search } from 'lucide-react'
import { cn } from '@/lib/utils'
import { Input } from '@/components/ui/input'
import { buildTree, folderPaths, type ModelEntry, type TreeNode } from '@/models'

export type Filter = 'all' | 'favorites'

function NavItem({
  icon,
  label,
  count,
  active,
  onClick,
}: {
  icon: React.ReactNode
  label: string
  count: number
  active: boolean
  onClick: () => void
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-current={active ? 'true' : undefined}
      className={cn(
        'flex w-full items-center gap-3 rounded-md px-3 py-2.5 text-sm transition-colors',
        'focus-visible:ring-ring/50 outline-none focus-visible:ring-[3px]',
        active
          ? 'bg-elevated text-foreground'
          : 'text-muted-foreground hover:bg-elevated/60 hover:text-foreground',
      )}
    >
      <span className="[&_svg]:size-4.5">{icon}</span>
      <span className="flex-1 text-left font-medium">{label}</span>
      <span className="text-muted-foreground text-xs tabular-nums">{count}</span>
    </button>
  )
}

const ROW =
  'flex w-full items-center gap-2.5 rounded-md py-2 pr-3 text-left text-sm transition-colors focus-visible:ring-ring/50 outline-none focus-visible:ring-[3px]'

/** One indent step, in rem — folders nest by shifting their row's padding. */
const INDENT = 0.75

function TreeRows({
  nodes,
  depth,
  expanded,
  onToggleFolder,
  activeId,
  onSelect,
}: {
  nodes: TreeNode[]
  depth: number
  expanded: Set<string>
  onToggleFolder: (path: string) => void
  activeId: string | null
  onSelect: (id: string) => void
}) {
  return (
    <div className="flex flex-col gap-0.5">
      {nodes.map((node) => {
        const pad = { paddingLeft: `${0.75 + depth * INDENT}rem` }

        if (node.kind === 'folder') {
          const isOpen = expanded.has(node.path)
          return (
            <div key={`folder:${node.path}`} className="flex flex-col gap-0.5">
              <button
                type="button"
                onClick={() => onToggleFolder(node.path)}
                aria-expanded={isOpen}
                title={node.path}
                style={pad}
                className={cn(
                  ROW,
                  'text-muted-foreground hover:bg-elevated/60 hover:text-foreground',
                )}
              >
                <ChevronRight
                  className={cn(
                    'size-3.5 shrink-0 transition-transform duration-150',
                    isOpen && 'rotate-90',
                  )}
                />
                <span className="[&_svg]:size-4 [&_svg]:shrink-0">
                  {isOpen ? <FolderOpen /> : <Folder />}
                </span>
                <span className="flex-1 truncate font-medium">{node.name}</span>
                <span className="text-muted-foreground/70 text-xs tabular-nums">{node.count}</span>
              </button>
              {isOpen ? (
                <TreeRows
                  nodes={node.children}
                  depth={depth + 1}
                  expanded={expanded}
                  onToggleFolder={onToggleFolder}
                  activeId={activeId}
                  onSelect={onSelect}
                />
              ) : null}
            </div>
          )
        }

        const m = node.model
        const active = m.id === activeId
        return (
          <button
            key={m.id}
            type="button"
            onClick={() => onSelect(m.id)}
            title={`${m.id}.glb`}
            style={pad}
            className={cn(
              ROW,
              active
                ? 'bg-elevated text-foreground'
                : 'text-muted-foreground hover:bg-elevated/60 hover:text-foreground',
            )}
          >
            <span
              className={cn(
                'ml-1.5 size-1.5 shrink-0 rounded-full',
                active ? 'bg-brand' : 'bg-muted-foreground/40',
              )}
            />
            <span className="truncate">{m.name}</span>
          </button>
        )
      })}
    </div>
  )
}

export function LibrarySidebar({
  query,
  onQueryChange,
  filter,
  onFilterChange,
  total,
  favoriteCount,
  models,
  activeId,
  onSelect,
}: {
  query: string
  onQueryChange: (value: string) => void
  filter: Filter
  onFilterChange: (filter: Filter) => void
  total: number
  favoriteCount: number
  models: ModelEntry[]
  activeId: string | null
  onSelect: (id: string) => void
}) {
  const tree = useMemo(() => buildTree(models), [models])
  const [collapsed, setCollapsed] = useState<Set<string>>(new Set())

  const searching = query.trim().length > 0
  // Folders start open, and a search forces every match's folder open so hits
  // are never hidden behind a collapsed row.
  const expanded = useMemo(
    () =>
      searching
        ? new Set(folderPaths(tree))
        : new Set(folderPaths(tree).filter((p) => !collapsed.has(p))),
    [tree, collapsed, searching],
  )

  const toggleFolder = (path: string) =>
    setCollapsed((prev) => {
      const next = new Set(prev)
      if (!next.delete(path)) next.add(path)
      return next
    })

  return (
    <div className="flex h-full w-full flex-col gap-6 px-4 pt-3 pb-4">
      <div className="relative">
        <Search className="text-muted-foreground pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2" />
        <Input
          value={query}
          onChange={(e) => onQueryChange(e.target.value)}
          placeholder="Search"
          aria-label="Search models"
          className="bg-surface h-10 rounded-md border-transparent pl-9 text-sm"
        />
      </div>

      <div className="flex flex-col gap-1">
        <NavItem
          icon={<Box />}
          label="All Models"
          count={total}
          active={filter === 'all'}
          onClick={() => onFilterChange('all')}
        />
        <NavItem
          icon={<Heart />}
          label="Favorites"
          count={favoriteCount}
          active={filter === 'favorites'}
          onClick={() => onFilterChange('favorites')}
        />
      </div>

      <div className="flex min-h-0 flex-1 flex-col gap-1">
        <p className="text-muted-foreground px-3 pb-1 text-xs font-medium">Library</p>
        <div className="scroll-slim -mx-1 flex-1 overflow-y-auto px-1">
          {models.length === 0 ? (
            <p className="text-muted-foreground px-3 py-2 text-xs leading-relaxed">
              Nothing here yet. Drop a <span className="text-foreground font-mono">.glb</span> into{' '}
              <span className="text-foreground font-mono">src/assets/glb/</span>.
            </p>
          ) : (
            <TreeRows
              nodes={tree}
              depth={0}
              expanded={expanded}
              onToggleFolder={toggleFolder}
              activeId={activeId}
              onSelect={onSelect}
            />
          )}
        </div>
      </div>
    </div>
  )
}
