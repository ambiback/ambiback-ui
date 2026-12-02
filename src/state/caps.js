// What a device can do, derived from /getparamatersasjson.

const has = (params, key) => Object.prototype.hasOwnProperty.call(params, key)

export function deriveCaps(params) {
  if (!params) {
    return { known: false, camera: false, ambient: false, scenes: false, bridge: false, relay: false, hue: false, dreamscreen: false, led: false }
  }
  const type = String(params.devicetype || '').toLowerCase()
  const bridge = type.includes('bridge')
  return {
    known: true,
    camera: has(params, 'camresolution') || has(params, 'cammode'),
    // Ambient (solid colour) runs on every LED device, cameras included.
    // Scenes additionally need `ambientpreset`. The bridge has no LEDs of its
    // own, so Ambient stays hidden there as before.
    ambient: !bridge,
    scenes: !bridge && has(params, 'ambientpreset'),
    bridge,
    led: has(params, 'vertical') && has(params, 'horizontal'),
    relay: has(params, 'ambibackrelayto'),
    hue: has(params, 'huesupportenabled') || has(params, 'huebridgeip'),
    dreamscreen: has(params, 'dreamscreensupport') || has(params, 'dreamscreengroupid'),
  }
}
