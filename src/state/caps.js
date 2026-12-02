// What a device can do, derived from /getparamatersasjson.

const has = (params, key) => Object.prototype.hasOwnProperty.call(params, key)

export function deriveCaps(params) {
  if (!params) {
    return { known: false, camera: false, ambient: false, scenes: false, solidColor: false, bridge: false, relay: false, hue: false, dreamscreen: false, led: false }
  }
  const type = String(params.devicetype || '').toLowerCase()
  const bridge = type.includes('bridge')
  return {
    known: true,
    camera: has(params, 'camresolution') || has(params, 'cammode'),
    // Ambient runs on every device with LEDs, cameras included, and on the
    // bridge: its scenes go through the normal colour path, which also feeds
    // Hue. A solid colour (/setcolor) only reaches a LED strip in today's
    // firmware (setFullColor is empty without ENABLE_VIDEO and bypasses the
    // Hue buffer), so the bridge gets scenes but no solid colours for now.
    ambient: !bridge || has(params, 'ambientpreset'),
    scenes: has(params, 'ambientpreset'),
    solidColor: !bridge,
    bridge,
    led: has(params, 'vertical') && has(params, 'horizontal'),
    relay: has(params, 'ambibackrelayto'),
    hue: has(params, 'huesupportenabled') || has(params, 'huebridgeip'),
    dreamscreen: has(params, 'dreamscreensupport') || has(params, 'dreamscreengroupid'),
  }
}
