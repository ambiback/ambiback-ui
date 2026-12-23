// Hash routes of the new UI and redirects from the current UI's routes.
export const ROUTES = ['light', 'tv', 'camera', 'device', 'wizard', 'hue', 'govee', 'live', 'lamps']

const LEGACY = {
  system: 'device',
  color: 'light',
  setup: 'tv',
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
 * The page a setting lives on for this device. A camera keeps its relay
 * target next to the picture on the camera page. On a bridge (no TV page) the
 * picture layout is on the Hue page and the relay target on the Device page.
 */
export function pageFor(page, section, caps) {
  if (page !== 'tv' || !caps) return page
  if (section === 'target') return caps.cameraPage ? 'camera' : caps.tvPage ? 'tv' : 'device'
  if (caps.tvPage) return page
  return caps.bridge ? 'hue' : page
}

/**
 * Where a route really goes on this device, or the route itself. #/tv on a
 * bridge leads to Hue, on a camera that relays to its picture; #/camera
 * without a camera leads to TV (the legacy camera page was the TV setup).
 * A phone has no setup wizard and no Hue or Govee page; the lamps page is only for a
 * phone with lamps.
 */
export function routeFor(route, caps) {
  if (!caps || !caps.known) return route
  if (route === 'lamps' && !caps.lamps) return 'light'
  if (route === 'govee' && !caps.govee) return caps.hue ? 'hue' : 'light'
  if (caps.phone && (route === 'wizard' || route === 'hue')) return 'light'
  if (route === 'tv' && !caps.tvPage) return caps.cameraPage ? 'camera' : caps.hue ? 'hue' : 'light'
  if (route === 'camera' && !caps.cameraPage) return caps.tvPage ? 'tv' : 'light'
  return route
}
