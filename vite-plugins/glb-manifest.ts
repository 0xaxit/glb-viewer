import fs from 'node:fs'
import path from 'node:path'
import type { Plugin } from 'vite'

export type ManifestEntry = { id: string; bytes: number }

/** Recursively list every `.glb` under `dir` as `{ id, bytes }`, sorted by id. */
export function scanGlbs(dir: string): ManifestEntry[] {
  const out: ManifestEntry[] = []

  const walk = (absolute: string, relative: string) => {
    let entries: fs.Dirent[]
    try {
      entries = fs.readdirSync(absolute, { withFileTypes: true })
    } catch {
      return // folder absent — a clone that never pulled the assets
    }
    for (const entry of entries) {
      const child = path.join(absolute, entry.name)
      const rel = relative ? `${relative}/${entry.name}` : entry.name
      if (entry.isDirectory()) walk(child, rel)
      else if (entry.name.toLowerCase().endsWith('.glb')) {
        out.push({ id: rel.replace(/\.glb$/i, ''), bytes: fs.statSync(child).size })
      }
    }
  }

  walk(dir, '')
  return out.sort((a, b) => a.id.localeCompare(b.id))
}

/**
 * Keeps `glb-manifest.json` in step with the local `.glb` folder during dev, so
 * dropping a file in still makes it appear without a manual script run.
 *
 * The manifest is a committed file rather than a virtual module because the GLBs
 * themselves live in R2 and are gitignored locally: a fresh clone has nothing on
 * disk to scan, and the library still has to know what exists and how big it is.
 * For that reason the manifest is only rewritten when local files are actually
 * present — otherwise a CI build would helpfully erase the whole library.
 */
export function glbManifest({ dir, manifest }: { dir: string; manifest: string }): Plugin {
  const root = path.resolve(dir)
  const target = path.resolve(manifest)

  const sync = () => {
    const entries = scanGlbs(root)
    if (entries.length === 0) return // nothing local: leave the committed manifest alone
    let current = ''
    try {
      current = fs.readFileSync(target, 'utf8')
    } catch {
      // first run — no manifest yet
    }
    // Azimuths come from the thumbnail pass, not from disk — carry them forward.
    let azimuths: Record<string, number> = {}
    try {
      azimuths = Object.fromEntries(
        (JSON.parse(current) as { id: string; azimuth?: number }[])
          .filter((m) => m.azimuth !== undefined)
          .map((m) => [m.id, m.azimuth!]),
      )
    } catch {
      // unreadable manifest — regenerate without azimuths
    }
    const next =
      JSON.stringify(
        entries.map((e) => (azimuths[e.id] === undefined ? e : { ...e, azimuth: azimuths[e.id] })),
        null,
        2,
      ) + '\n'
    if (next !== current) fs.writeFileSync(target, next)
  }

  return {
    name: 'glb-manifest',
    buildStart() {
      sync()
    },
    configureServer(server) {
      const onChange = (file: string) => {
        if (!file.toLowerCase().endsWith('.glb')) return
        if (!path.resolve(file).startsWith(root)) return
        sync()
      }
      server.watcher.on('add', onChange)
      server.watcher.on('unlink', onChange)
      server.watcher.on('change', onChange)
    },
  }
}
