// Hash routes of the new UI and redirects from the current UI's routes.
export const ROUTES = ['light', 'tv', 'device', 'wizard']

const LEGACY = {
  system: 'device',
  color: 'light',
  setup: 'tv',
  camera: 'tv',
  hue: 'device',
  ambient: 'light',
  dreamscreen: 'device',
  firmware: 'device',
}

/** '#/ambient' -> 'light'. Unknown or empty -> 'light'. */
export function routeFromHash(hash) {
  const name = String(hash || '').replace(/^#\/?/, '').split(/[/?]/)[0].toLowerCase()
  if (ROUTES.includes(name)) return name
  return LEGACY[name] || 'light'
}

/** Link to the current UI (one folder up), same device, optional page. */
export function oldUiHref(base, target, hash = '') {
  const host = String(base || '').replace(/^https?:\/\//i, '').split('/')[0]
  const q = host && !(target && target.sameOrigin) ? `?device=${encodeURIComponent(host)}` : ''
  return `../${q}${hash ? `#/${hash}` : ''}`
}
