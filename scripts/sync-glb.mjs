#!/usr/bin/env node
/**
 * Sync the local `.glb` folder to the R2 bucket and refresh `glb-manifest.json`.
 *
 * Usage:
 *   node scripts/sync-glb.mjs            # regenerate the manifest only
 *   node scripts/sync-glb.mjs --upload   # also upload every file to R2
 *
 * Uploads go through `wrangler r2 object put`, which needs `wrangler login`
 * first. Keys mirror the local folder layout, so `building-blocks/palm.glb` on
 * disk becomes `building-blocks/palm.glb` in the bucket and the sidebar tree
 * comes out the same either way.
 */

import fs from 'node:fs'
import path from 'node:path'
import { execFileSync } from 'node:child_process'

const BUCKET = process.env.R2_BUCKET ?? 'glb'
const ROOT = path.resolve('src/assets/glb')
const MANIFEST = path.resolve('src/glb-manifest.json')
const TYPES = { '.glb': 'model/gltf-binary', '.jpg': 'image/jpeg' }

function scan(dir, relative = '') {
  const out = []
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const child = path.join(dir, entry.name)
    const rel = relative ? `${relative}/${entry.name}` : entry.name
    if (entry.isDirectory()) out.push(...scan(child, rel))
    else if (entry.name.toLowerCase().endsWith('.glb')) {
      const id = rel.replace(/\.glb$/i, '')
      out.push({ key: rel, id, file: child, bytes: fs.statSync(child).size, type: '.glb' })
      const thumb = child.replace(/\.glb$/i, '.thumb.jpg')
      if (fs.existsSync(thumb)) {
        out.push({ key: `${id}.thumb.jpg`, id, file: thumb, bytes: fs.statSync(thumb).size, type: '.jpg' })
      }
    }
  }
  return out
}

const files = scan(ROOT).sort((a, b) => a.id.localeCompare(b.id))
if (files.length === 0) {
  console.error(`No .glb files under ${ROOT} — nothing to sync.`)
  process.exit(1)
}

// Azimuths are produced by the thumbnail pass (scripts/thumbs.html) and carried
// forward from the existing manifest, so a plain re-sync never loses them.
let previous = {}
try {
  previous = Object.fromEntries(JSON.parse(fs.readFileSync(MANIFEST, 'utf8')).map((m) => [m.id, m]))
} catch {}

const glbs = files.filter((f) => f.type === '.glb')
fs.writeFileSync(
  MANIFEST,
  JSON.stringify(
    glbs.map(({ id, bytes }) => {
      const azimuth = previous[id]?.azimuth
      return azimuth === undefined ? { id, bytes } : { id, bytes, azimuth }
    }),
    null,
    2,
  ) + '\n',
)
console.log(`manifest: ${glbs.length} models (${files.length - glbs.length} thumbs) -> ${path.relative(process.cwd(), MANIFEST)}`)

if (!process.argv.includes('--upload')) process.exit(0)

let failed = 0
for (const { key, file, bytes, type } of files) {
  const mb = (bytes / 1024 / 1024).toFixed(1)
  process.stdout.write(`uploading ${key} (${mb} MB) ... `)
  try {
    execFileSync(
      'npx',
      [
        'wrangler',
        'r2',
        'object',
        'put',
        `${BUCKET}/${key}`,
        `--file=${file}`,
        `--content-type=${TYPES[type]}`,
        '--remote',
      ],
      { stdio: ['ignore', 'pipe', 'pipe'] },
    )
    console.log('ok')
  } catch (error) {
    failed++
    console.log('FAILED')
    console.error(String(error.stderr ?? error.message).trim())
  }
}

console.log(failed === 0 ? `\nall ${files.length} uploaded to r2://${BUCKET}` : `\n${failed} upload(s) failed`)
process.exit(failed === 0 ? 0 : 1)
