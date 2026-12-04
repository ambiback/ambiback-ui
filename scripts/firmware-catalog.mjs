#!/usr/bin/env node
// Builds the firmware catalog that GitHub Pages serves next to the UI, from the GitHub
// releases of ambiback/ambiback-firmware. Devices download their updates from it.
//
//   node scripts/firmware-catalog.mjs --out dist/firmware [--cache .firmware-cache] [--max 12]
//
// Needs the GitHub CLI (gh, with GH_TOKEN in CI) and unzip. Writes:
//   <out>/releases.json                     every version with date, devices and release notes
//   <out>/esp32/<device>/index.json         newest version and older ones, format of the old
//                                           update server (firmware /getfirmwareindex, legacy UI)
//   <out>/esp32/<device>/<version>/update.bin   the app image for /autoupdate
//
// Only releases from v0.5.231 on: the first version built on GitHub. Drafts, pre-releases and
// releases without the firmware zip are left out. --max keeps the site small (about 20 MB per
// version for all devices; GitHub Pages allows 1 GB).
import { execFileSync } from 'node:child_process'
import crypto from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'

const REPO = 'ambiback/ambiback-firmware'
const MIN_VERSION = '0.5.231'

function arg(name, def) {
  const i = process.argv.indexOf(`--${name}`)
  return i > 0 && process.argv[i + 1] ? process.argv[i + 1] : def
}
const OUT = path.resolve(arg('out', 'dist/firmware'))
const CACHE = path.resolve(arg('cache', '.firmware-cache'))
const MAX = Number(arg('max', '12'))

const parse = (v) => {
  const m = String(v).match(/^v?(\d+)\.(\d+)\.(\d+)$/)
  return m ? [Number(m[1]), Number(m[2]), Number(m[3])] : null
}
const cmp = (a, b) => {
  for (let i = 0; i < 3; i++) if (a[i] !== b[i]) return a[i] - b[i]
  return 0
}
const gh = (args) => execFileSync('gh', args, { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 })
const sha256 = (file) => crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex')

/** Unpacks the release zip into the cache once; later runs reuse it. */
function unpacked(tag, asset) {
  const dir = path.join(CACHE, tag)
  if (fs.existsSync(path.join(dir, 'manifest.json'))) return dir
  fs.rmSync(dir, { recursive: true, force: true })
  fs.mkdirSync(dir, { recursive: true })
  gh(['release', 'download', tag, '-R', REPO, '-p', asset, '-D', dir, '--clobber'])
  execFileSync('unzip', ['-q', '-o', path.join(dir, asset), '-d', dir])
  fs.rmSync(path.join(dir, asset))
  if (!fs.existsSync(path.join(dir, 'manifest.json'))) throw new Error(`${tag}: no manifest.json in ${asset}`)
  return dir
}

function main() {
  const min = parse(MIN_VERSION)
  const all = JSON.parse(gh(['api', '--paginate', '--slurp', `repos/${REPO}/releases?per_page=100`])).flat()
  const releases = all
    .filter((r) => !r.draft && !r.prerelease && parse(r.tag_name) && cmp(parse(r.tag_name), min) >= 0)
    .map((r) => ({ r, v: parse(r.tag_name), asset: (r.assets || []).find((a) => /^ambiback-firmware-.*\.zip$/.test(a.name)) }))
    .filter((x) => x.asset)
    .sort((a, b) => cmp(b.v, a.v))
    .slice(0, MAX)

  // Drop cached releases that are no longer published
  if (fs.existsSync(CACHE)) {
    const keep = new Set(releases.map((x) => x.r.tag_name))
    for (const d of fs.readdirSync(CACHE)) if (!keep.has(d)) fs.rmSync(path.join(CACHE, d), { recursive: true, force: true })
  }

  fs.rmSync(OUT, { recursive: true, force: true })
  fs.mkdirSync(OUT, { recursive: true })
  const perDevice = {} // id -> [{ v, date }] newest first
  const list = []
  for (const { r, v, asset } of releases) {
    const version = v.join('.')
    const dir = unpacked(r.tag_name, asset.name)
    const manifest = JSON.parse(fs.readFileSync(path.join(dir, 'manifest.json'), 'utf8'))
    if (manifest.version !== version) throw new Error(`${r.tag_name}: manifest says ${manifest.version}`)
    const date = String(r.published_at || r.created_at || manifest.date || '').slice(0, 10)
    const devices = []
    for (const [id, dev] of Object.entries(manifest.devices || {})) {
      const part = (dev.parts || []).find((p) => p.path === `${id}/firmware.bin`)
      const src = path.join(dir, id, 'firmware.bin')
      if (!part || !fs.existsSync(src)) continue
      if (sha256(src) !== part.sha256) throw new Error(`${r.tag_name}: checksum of ${id}/firmware.bin does not match`)
      const dest = path.join(OUT, 'esp32', id, version)
      fs.mkdirSync(dest, { recursive: true })
      fs.copyFileSync(src, path.join(dest, 'update.bin'))
      devices.push(id)
      ;(perDevice[id] ||= []).push({ v, date })
    }
    list.push({ version, tag: r.tag_name, date, url: r.html_url, devices: devices.sort(), notes: r.body || '' })
    console.log(`${r.tag_name}: ${devices.length} devices`)
  }

  for (const [id, versions] of Object.entries(perDevice)) {
    const [latest, ...older] = versions
    const index = {
      major: latest.v[0], minor: latest.v[1], build: latest.v[2], updatedate: latest.date,
      url: '', info: '', forceupdate: 0,
      allowdowngrade: older.length ? 1 : 0,
      downgradebuilds: older.map((o) => ({ major: o.v[0], minor: o.v[1], build: o.v[2], updatedate: o.date })),
      releasenotes: '../../releases.json',
    }
    fs.writeFileSync(path.join(OUT, 'esp32', id, 'index.json'), JSON.stringify(index, null, 2))
  }
  fs.writeFileSync(path.join(OUT, 'releases.json'), JSON.stringify({ schema: 1, repo: REPO, generated: new Date().toISOString(), releases: list }, null, 2))
  console.log(`firmware catalog: ${list.length} versions, ${Object.keys(perDevice).length} devices -> ${OUT}`)
}

main()
