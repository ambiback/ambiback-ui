// Hash routes of the new UI and redirects from the current UI's routes.
export const ROUTES = ['light', 'tv', 'device', 'wizard', 'hue']

const LEGACY = {
  system: 'device',
  color: 'light',
  setup: 'tv',
  camera: 'tv',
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


/**
 * The page a setting lives on for this device. On a bridge (no TV page) the
 * picture layout is on the Hue page and the relay target on the Device page.
 */
export function pageFor(page, section, caps) {
  if (page !== 'tv' || !caps || caps.tvPage) return page
  return section === 'target' ? 'device' : 'hue'
}
