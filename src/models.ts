/**
 * Model registry.
 *
 * The `.glb` files live in a Cloudflare R2 bucket, and `glb-manifest.json` — a
 * committed file — is the record of what exists and how big each one is. The
 * manifest is what makes a fresh clone work: the local `.glb` folder is
 * gitignored, so there is nothing on disk to enumerate.
 *
 * `VITE_GLB_BASE_URL` decides where a model is fetched from. Set it (see
 * `.env.example`) and models stream from R2; leave it unset and the local folder
 * is used instead, so the viewer still works offline with whatever you have.
 *
 * Sub-folders are preserved at any depth: `building-blocks/palm.glb` becomes a
 * "Building Blocks" folder in the sidebar holding "Palm". The id keeps the folder
 * path so same-named files in different folders don't collide.
 */

import manifest from './glb-manifest.json'

/** Local copies, when present — the offline fallback and the dev default. */
const localFiles = import.meta.glob('./assets/glb/**/*.glb', {
  query: '?url',
  import: 'default',
  eager: true,
}) as Record<string, string>

/** Locally generated cover art, mirroring the `.thumb.jpg` objects in R2. */
const localThumbs = import.meta.glob('./assets/glb/**/*.thumb.jpg', {
  query: '?url',
  import: 'default',
  eager: true,
}) as Record<string, string>

const baseUrl = (import.meta.env.VITE_GLB_BASE_URL as string | undefined)?.replace(/\/+$/, '')

export type ModelEntry = {
  /** Folder-qualified, extension-less path, e.g. `building-blocks/palm`. Unique. */
  id: string
  /** Display label derived from the file name only. */
  name: string
  /** Parent folder path relative to the bucket root, `''` for top level. */
  dir: string
  url: string
  /** Cover art rendered at upload time; null when it has not been generated. */
  thumbUrl: string | null
  /** Opening camera azimuth scored during that render, in radians. */
  azimuth: number | null
  /** File size in bytes, from the manifest. */
  bytes: number
}

function toLabel(id: string) {
  return id
    .replace(/[-_]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/\b\w/g, (c) => c.toUpperCase())
}

/** Where a model file is fetched from — R2 when configured, else the local copy. */
function resolveUrl(id: string, ext: string, local: Record<string, string>): string | null {
  if (baseUrl) {
    // Each path segment is encoded separately so the `/` structure survives.
    return `${baseUrl}/${id.split('/').map(encodeURIComponent).join('/')}${ext}`
  }
  return local[`./assets/glb/${id}${ext}`] ?? null
}

const missing: string[] = []

export const models: ModelEntry[] = (
  manifest as { id: string; bytes: number; azimuth?: number }[]
)
  .flatMap(({ id, bytes, azimuth }) => {
    const url = resolveUrl(id, '.glb', localFiles)
    if (!url) {
      missing.push(id)
      return []
    }
    const segments = id.split('/')
    const file = segments.pop()!
    return [
      {
        id,
        name: toLabel(file),
        dir: segments.join('/'),
        url,
        thumbUrl: resolveUrl(id, '.thumb.jpg', localThumbs),
        azimuth: azimuth ?? null,
        bytes,
      },
    ]
  })
  .sort((a, b) => a.id.localeCompare(b.id))

if (missing.length > 0) {
  console.warn(
    `[models] ${missing.length} model(s) in the manifest have no local file and no ` +
      `VITE_GLB_BASE_URL to fetch from, so they are hidden: ${missing.join(', ')}`,
  )
}

/** Compact file size for a UI chip — "82 KB", "3.6 MB". */
export function formatBytes(bytes: number) {
  if (!bytes) return '—'
  if (bytes < 1024) return `${bytes} B`
  const kb = bytes / 1024
  if (kb < 1024) return `${Math.round(kb)} KB`
  const mb = kb / 1024
  return `${mb < 10 ? mb.toFixed(1) : Math.round(mb)} MB`
}

export type TreeFolder = {
  kind: 'folder'
  /** Full path relative to the bucket root, used as the collapse key. */
  path: string
  name: string
  children: TreeNode[]
  /** Number of models in this folder and all of its descendants. */
  count: number
}

export type TreeModel = { kind: 'model'; model: ModelEntry }

export type TreeNode = TreeFolder | TreeModel

/**
 * Group a flat list of models into a folder tree, mirroring their layout in the
 * bucket. Folders sort before models, both alphabetically.
 */
export function buildTree(entries: ModelEntry[]): TreeNode[] {
  const root: TreeFolder = { kind: 'folder', path: '', name: '', children: [], count: 0 }
  const folders = new Map<string, TreeFolder>([['', root]])

  const folderAt = (path: string): TreeFolder => {
    const existing = folders.get(path)
    if (existing) return existing
    const segments = path.split('/')
    const name = segments.pop()!
    const parent = folderAt(segments.join('/'))
    const folder: TreeFolder = { kind: 'folder', path, name: toLabel(name), children: [], count: 0 }
    folders.set(path, folder)
    parent.children.push(folder)
    return folder
  }

  for (const model of entries) {
    folderAt(model.dir).children.push({ kind: 'model', model })
    // Bump the count on every ancestor, so a collapsed folder still reports
    // everything nested under it.
    let path = model.dir
    for (;;) {
      folders.get(path)!.count += 1
      if (!path) break
      path = path.slice(0, Math.max(0, path.lastIndexOf('/')))
    }
  }

  const sort = (nodes: TreeNode[]): TreeNode[] =>
    nodes
      .map((node) => (node.kind === 'folder' ? { ...node, children: sort(node.children) } : node))
      .sort((a, b) => {
        if (a.kind !== b.kind) return a.kind === 'folder' ? -1 : 1
        const an = a.kind === 'folder' ? a.name : a.model.name
        const bn = b.kind === 'folder' ? b.name : b.model.name
        return an.localeCompare(bn)
      })

  return sort(root.children)
}

/** Every folder path in the tree — handy for expand-all while searching. */
export function folderPaths(nodes: TreeNode[]): string[] {
  return nodes.flatMap((node) =>
    node.kind === 'folder' ? [node.path, ...folderPaths(node.children)] : [],
  )
}
