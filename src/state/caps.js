// What a device can do, derived from /getparamatersasjson.

import { compareVersions, parseVersion } from '../lib/firmware.js'

/** First firmware release that sends the solid Ambient colour (/setcolor) to Hue as well. */
export const HUE_SOLID_COLOR_VERSION = '0.5.233'

/**
 * Whether a bridge can show a solid colour. Firmware before 0.5.233 wrote it
 * only to a LED strip, so the bridge did nothing with it. Every firmware with
 * this UI reports deviceversion; if it is missing or unreadable, the colours
 * are offered rather than hidden on a guess.
 */
export function bridgeSolidColor(version) {
  if (!parseVersion(version)) return true
  return compareVersions(version, HUE_SOLID_COLOR_VERSION) >= 0
}

const has = (params, key) => Object.prototype.hasOwnProperty.call(params, key)

export function deriveCaps(params) {
  if (!params) {
    return { known: false, camera: false, ambient: false, scenes: false, solidColor: false, bridge: false, relay: false, hue: false, dreamscreen: false, led: false, tvPage: true }
  }
  const type = String(params.devicetype || '').toLowerCase()
  const bridge = type.includes('bridge')
  const hue = has(params, 'huesupportenabled') || has(params, 'huebridgeip')
  return {
    known: true,
    camera: has(params, 'camresolution') || has(params, 'cammode'),
    // Ambient runs on every device with LEDs, cameras included, and on the
    // bridge: its scenes go through the normal colour path, which also feeds
    // Hue. Since firmware 0.5.233 a solid colour (/setcolor) takes that path
    // too; older firmware sent it only to a LED strip, so an older bridge
    // gets scenes but no solid colours.
    ambient: !bridge || has(params, 'ambientpreset'),
    scenes: has(params, 'ambientpreset'),
    solidColor: !bridge || bridgeSolidColor(params.deviceversion),
    bridge,
    led: has(params, 'vertical') && has(params, 'horizontal'),
    relay: has(params, 'ambibackrelayto'),
    hue,
    dreamscreen: has(params, 'dreamscreensupport') || has(params, 'dreamscreengroupid'),
    // The bridge has no LEDs of its own and no camera, so it gets no TV page:
    // its picture layout sits on the Hue page and its relay target on the
    // Device page. A bridge without Hue keeps the TV page for its layout.
    tvPage: !bridge || !hue,
  }
}
