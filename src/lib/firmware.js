// Firmware versions from /getfirmwareindex.

export function parseVersion(v) {
  const m = String(v || '').match(/(\d+)\.(\d+)\.(\d+)/)
  return m ? [Number(m[1]), Number(m[2]), Number(m[3])] : null
}

export function compareVersions(a, b) {
  const x = parseVersion(a)
  const y = parseVersion(b)
  if (!x || !y) return 0
  for (let i = 0; i < 3; i++) if (x[i] !== y[i]) return x[i] < y[i] ? -1 : 1
  return 0
}

export const fmt = (e) => `${e.major ?? 0}.${e.minor ?? 0}.${e.build ?? 0}`

/** Versions offered from /getfirmwareindex: latest, and in Advanced downgrades and betas. */
export function firmwareOptions(index, advanced) {
  if (!index) return []
  const out = [{ version: fmt(index), kind: 'latest' }]
  if (advanced && Number(index.allowdowngrade) === 1) {
    for (const e of index.downgradebuilds || []) if (e && (e.major != null || e.build != null)) out.push({ version: fmt(e), kind: 'old' })
  }
  if (advanced && Number(index.allowbeta) === 1) {
    for (const e of index.betabuilds || []) if (e && (e.major != null || e.build != null)) out.push({ version: fmt(e), kind: 'beta' })
  }
  return out
}

// ---------- Firmware catalog on GitHub Pages ----------
// The ambiback-ui deploy publishes firmware/releases.json (versions with release notes) and
// firmware/esp32/<device>/<version>/update.bin from the GitHub releases (v0.5.231 and later).

/** The published catalog. Devices with firmware from 0.5.236 on update from here. */
export const DEFAULT_CATALOG = 'https://ambiback.github.io/ambiback-ui/firmware/'

/** First firmware that downloads its updates from the catalog; older ones ask the old server. */
export const CATALOG_SINCE = '0.5.236'

/** Splits a device's firmwarebaseurl '<root>esp32/<device>' into catalog root and device id. */
export function catalogOf(baseUrl) {
  const m = String(baseUrl || '').trim().match(/^(https?:\/\/.+\/)esp32\/([a-z0-9_-]+)\/?$/i)
  return m ? { root: m[1], device: m[2].toLowerCase() } : null
}

/** Versions of releases.json that exist for one device, newest first. */
export function releasesFor(catalog, device) {
  const list = catalog && Array.isArray(catalog.releases) ? catalog.releases : []
  return list
    .filter((r) => r && parseVersion(r.version) && (!Array.isArray(r.devices) || r.devices.includes(device)))
    .map((r) => ({ version: parseVersion(r.version).join('.'), date: r.date || '', notes: r.notes || '', url: r.url || '' }))
    .sort((a, b) => compareVersions(b.version, a.version))
}

/** Address of an update file in the catalog. */
export const updateFileUrl = (root, device, version) => `${root}esp32/${device}/${version}/update.bin`

const SAFE_URL = /^https:\/\/[^\s<>"]+$/i

/** Inline parts of a release note line: text, links (Markdown and bare https) and bold. */
export function noteInline(text) {
  const out = []
  const re = /\[([^\]]+)\]\((https:\/\/[^\s)]+)\)|(https:\/\/[^\s<>()]+)|\*\*([^*]+)\*\*/g
  let last = 0
  let m
  while ((m = re.exec(text))) {
    if (m.index > last) out.push({ text: text.slice(last, m.index) })
    if (m[1]) out.push({ text: m[1], href: m[2] })
    else if (m[3]) {
      const url = m[3].replace(/[.,;:]+$/, '')
      const pr = url.match(/\/(?:pull|issues)\/(\d+)$/)
      out.push({ text: pr ? `#${pr[1]}` : url, href: url })
      if (url.length < m[3].length) out.push({ text: m[3].slice(url.length) })
    } else out.push({ text: m[4], bold: true })
    last = m.index + m[0].length
  }
  if (last < text.length) out.push({ text: text.slice(last) })
  return out.filter((p) => p.text).map((p) => (p.href && !SAFE_URL.test(p.href) ? { text: p.text } : p))
}

/** Release notes (GitHub Markdown) as blocks: headings, list items and paragraphs. */
export function noteBlocks(markdown) {
  const blocks = []
  for (const raw of String(markdown || '').replace(/\r/g, '').split('\n')) {
    const line = raw.replace(/<!--.*?-->/g, '').trim()
    if (!line) continue
    let m
    if ((m = line.match(/^#{1,6}\s+(.*)$/))) blocks.push({ type: 'h', parts: noteInline(m[1]) })
    else if ((m = line.match(/^[*+-]\s+(.*)$/))) blocks.push({ type: 'li', parts: noteInline(m[1]) })
    else blocks.push({ type: 'p', parts: noteInline(line) })
  }
  return blocks
}
