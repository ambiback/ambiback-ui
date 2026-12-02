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
