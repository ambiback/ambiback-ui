// The single list of device parameters the new UI knows about.
// Each entry:
//   key      name in /getparamatersasjson
//   write    name for /setparam (or /setpreset when via = 'preset')
//   type     'range' | 'select' | 'bool'
//   min/max/step, options (for select)
//   page     'light' | 'tv' | 'device'
//   section  group on the page
//   level    'easy' | 'advanced'
//   when     optional (caps) => bool, device condition
//   def      firmware default (used by reset)
// Ranges follow the firmware's /setparam checks (ambiwebserver_api.cpp) and
// the legacy UI sliders. Labels live in the language files under `param.<key>`.
//
// This list covers the Light and TV pages. The Device page follows later.

export const PRESET_CUSTOM = 999

// Camera presets (legacy UI order). Easy shows the adaptive TV modes only.
export const CAM_WB_PRESETS = [1, 2, 3, 4, 5, 6]
export const CAM_EXPOSURE_PRESETS_EASY = [7, 1, 2, 8]
export const CAM_EXPOSURE_PRESETS = [7, 1, 2, 8, 6, 3, 4, 5]
export const CAM_INNER_PRESETS = [1, 2, 3, 4, 5]
export const CAM_AUTO_OFF_DELAYS = [5, 10, 15, 20, 30, 60, 120]

export const COLOR_PRESETS = [1, 2, 3, 4]
export const BRIGHTNESS_PRESETS = [1, 2, 3, 4, 5, 6]
export const MOTION_PRESETS = [1, 2, 3, 4, 5]

export const PARAMS = [
  // Brightness
  { key: 'brightness', write: 'setbrightness', preset: 'brightnesspreset', type: 'range', min: 5, max: 255, step: 5, page: 'light', section: 'brightness', level: 'easy', def: 255 },
  { key: 'brightnesspreset', write: 'setbrightnesspreset', via: 'preset', type: 'select', options: [...BRIGHTNESS_PRESETS, PRESET_CUSTOM], page: 'light', section: 'brightness', level: 'advanced', def: 3 },
  { key: 'colorvaluegain', write: 'setcolorvaluegain', preset: 'brightnesspreset', type: 'range', min: 100, max: 500, step: 5, page: 'light', section: 'brightness', level: 'advanced', def: 100 },
  { key: 'minimumluminosity', write: 'setminimumluminosity', type: 'range', min: 0, max: 255, step: 5, page: 'light', section: 'brightness', level: 'advanced', def: 0 },

  // Ambient
  { key: 'ambientpreset', write: 'setambientpreset', type: 'select', options: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15], page: 'light', section: 'ambient', level: 'easy', when: (c) => c.scenes, def: 0 },
  { key: 'ambientspeed', write: 'setambientspeed', type: 'range', min: 1, max: 10, step: 1, page: 'light', section: 'ambient', level: 'easy', when: (c) => c.scenes, def: 5 },
  { key: 'ambientintensity', write: 'setambientintensity', type: 'range', min: 1, max: 100, step: 1, page: 'light', section: 'ambient', level: 'easy', when: (c) => c.scenes, def: 80 },
  { key: 'ambienthealthintensity', write: 'setambienthealthintensity', type: 'range', min: 1, max: 100, step: 1, page: 'light', section: 'ambient', level: 'easy', when: (c) => c.scenes, def: 80 },

  // Colours
  { key: 'colorpreset', write: 'setcolorpreset', via: 'preset', type: 'select', options: [...COLOR_PRESETS, PRESET_CUSTOM], page: 'light', section: 'colors', level: 'easy', def: 1 },
  { key: 'colorboost', write: 'setcolorboost', preset: 'colorpreset', type: 'range', min: 0, max: 100, step: 5, page: 'light', section: 'colors', level: 'advanced', def: 0 },
  { key: 'colorboostbalance', write: 'setcolorboostbalance', type: 'range', min: 0, max: 100, step: 5, page: 'light', section: 'colors', level: 'advanced', def: 50 },
  { key: 'colorboostmin', write: 'setcolorboostmin', preset: 'colorpreset', type: 'range', min: 0, max: 100, step: 5, page: 'light', section: 'colors', level: 'advanced', def: 0 },
  { key: 'colorboostthreshold', write: 'setcolorboostthreshold', preset: 'colorpreset', type: 'range', min: 0, max: 255, step: 1, page: 'light', section: 'colors', level: 'advanced', def: 0 },
  { key: 'colorboostred', write: 'setcolorboostred', type: 'range', min: 5, max: 100, step: 5, page: 'light', section: 'colors', level: 'advanced', def: 100 },
  { key: 'colorboostgreen', write: 'setcolorboostgreen', type: 'range', min: 5, max: 100, step: 5, page: 'light', section: 'colors', level: 'advanced', def: 100 },
  { key: 'colorboostblue', write: 'setcolorboostblue', type: 'range', min: 5, max: 100, step: 5, page: 'light', section: 'colors', level: 'advanced', def: 100 },

  // Motion
  { key: 'motionpreset', write: 'setmotionpreset', via: 'preset', type: 'select', options: [...MOTION_PRESETS, PRESET_CUSTOM], page: 'light', section: 'motion', level: 'easy', def: 2 },
  { key: 'framesmoothing', write: 'setframesmoothing', preset: 'motionpreset', type: 'range', min: 0, max: 8, step: 1, page: 'light', section: 'motion', level: 'advanced', def: 0 },
  { key: 'framelength', write: 'setframelength', preset: 'motionpreset', type: 'range', min: 10, max: 100, step: 5, page: 'light', section: 'motion', level: 'advanced', def: 10 },
  // The firmware also requires framedelay >= framelength.
  { key: 'framedelay', write: 'setframedelay', preset: 'motionpreset', type: 'range', min: 10, max: 500, step: 5, page: 'light', section: 'motion', level: 'advanced', def: 40 },

  // Device
  { key: 'devicename', write: 'setdevicename', type: 'text', page: 'device', section: 'general', level: 'easy', def: 'AmbiBack' },

  // TV: LED layout
  { key: 'horizontal', write: 'sethorizontal', type: 'range', min: 8, max: 120, step: 1, page: 'tv', section: 'leds', level: 'easy', when: (c) => c.led, def: 32 },
  { key: 'vertical', write: 'setvertical', type: 'range', min: 8, max: 60, step: 1, page: 'tv', section: 'leds', level: 'easy', when: (c) => c.led, def: 18 },
  { key: 'direction', write: 'setdirection', type: 'select', options: [1, 2, 3, 4, 5, 6, 7, 8], page: 'tv', section: 'leds', level: 'easy', when: (c) => c.led, def: 1 },
  { key: 'sidetop', write: 'setsidetop', type: 'bool', page: 'tv', section: 'leds', level: 'easy', when: (c) => c.led, def: 1 },
  { key: 'sideright', write: 'setsideright', type: 'bool', page: 'tv', section: 'leds', level: 'easy', when: (c) => c.led, def: 1 },
  { key: 'sidebottom', write: 'setsidebottom', type: 'bool', page: 'tv', section: 'leds', level: 'easy', when: (c) => c.led, def: 1 },
  { key: 'sideleft', write: 'setsideleft', type: 'bool', page: 'tv', section: 'leds', level: 'easy', when: (c) => c.led, def: 1 },
  { key: 'sidetopbrightness', write: 'settopbrightness', type: 'range', min: 0, max: 100, step: 1, page: 'tv', section: 'leds', level: 'advanced', when: (c) => c.led, def: 100 },
  { key: 'siderightbrightness', write: 'setrightbrightness', type: 'range', min: 0, max: 100, step: 1, page: 'tv', section: 'leds', level: 'advanced', when: (c) => c.led, def: 100 },
  { key: 'sidebottombrightness', write: 'setbottombrightness', type: 'range', min: 0, max: 100, step: 1, page: 'tv', section: 'leds', level: 'advanced', when: (c) => c.led, def: 100 },
  { key: 'sideleftbrightness', write: 'setleftbrightness', type: 'range', min: 0, max: 100, step: 1, page: 'tv', section: 'leds', level: 'advanced', when: (c) => c.led, def: 100 },
  // LED colour correction (the strip's white point)
  { key: 'colorred', write: 'setcolorred', type: 'range', min: 1, max: 255, step: 1, page: 'tv', section: 'leds', level: 'advanced', when: (c) => c.led, def: 255 },
  { key: 'colorgreen', write: 'setcolorgreen', type: 'range', min: 1, max: 255, step: 1, page: 'tv', section: 'leds', level: 'advanced', when: (c) => c.led, def: 255 },
  { key: 'colorblue', write: 'setcolorblue', type: 'range', min: 1, max: 255, step: 1, page: 'tv', section: 'leds', level: 'advanced', when: (c) => c.led, def: 255 },

  // TV: camera picture
  { key: 'camhmirror', write: 'setcamhmirror', type: 'bool', page: 'tv', section: 'camera', level: 'easy', when: (c) => c.camera, def: 0 },
  { key: 'camvflip', write: 'setcamvflip', type: 'bool', page: 'tv', section: 'camera', level: 'easy', when: (c) => c.camera, def: 0 },
  { key: 'campreset', write: 'setcampreset', via: 'preset', type: 'select', options: [...CAM_WB_PRESETS, PRESET_CUSTOM], page: 'tv', section: 'camera', level: 'easy', when: (c) => c.camera, def: 3 },
  { key: 'camexposurepreset', write: 'setcamexposurepreset', via: 'preset', type: 'select', options: [...CAM_EXPOSURE_PRESETS, PRESET_CUSTOM], page: 'tv', section: 'camera', level: 'easy', when: (c) => c.camera, def: 2 },
  { key: 'caminnerpreset', write: 'setcaminnerpreset', via: 'preset', type: 'select', options: [...CAM_INNER_PRESETS, PRESET_CUSTOM], page: 'tv', section: 'camera', level: 'easy', when: (c) => c.camera, def: 3 },
  { key: 'camautoonoff', write: 'setcamautoonoff', type: 'bool', page: 'tv', section: 'camera', level: 'easy', when: (c) => c.camera, def: 0 },
  { key: 'camautoonoffdelay', write: 'setcamautoonoffdelay', type: 'select', options: CAM_AUTO_OFF_DELAYS, unit: 's', page: 'tv', section: 'camera', level: 'advanced', when: (c) => c.camera, def: 15 },

  // TV: where the colours go. Value: MAC of the target, '' = this device drives the LEDs.
  { key: 'ambibackrelayto', write: 'setrelaytarget', type: 'text', page: 'tv', section: 'target', level: 'easy', when: (c) => c.relay, protected: true, def: '' },
]

// Members of a preset group are overwritten by the firmware when the preset is
// not "custom" (999), also after a restart. Changing one switches the preset
// to custom first and keeps the group's other current values.
export const PRESET_GROUPS = {
  brightnesspreset: ['brightness', 'colorvaluegain'],
  colorpreset: ['colorboost', 'colorboostmin', 'colorboostthreshold'],
  motionpreset: ['framesmoothing', 'framelength', 'framedelay'],
}

const BY_KEY = new Map(PARAMS.map((p) => [p.key, p]))

export function paramDef(key) {
  return BY_KEY.get(key)
}

/** Clamp and snap a value to the parameter's range and step. */
export function clampParam(def, value) {
  let n = Number(value)
  if (!Number.isFinite(n)) n = def.def ?? def.min ?? 0
  if (def.type !== 'range') return n
  n = Math.min(def.max, Math.max(def.min, n))
  const step = def.step || 1
  return Math.round((n - def.min) / step) * step + def.min
}

/** Parameters visible for a page, level and device. */
export function visibleParams({ page, section, advanced, caps, params }) {
  return PARAMS.filter((p) =>
    (!page || p.page === page) &&
    (!section || p.section === section) &&
    (advanced || p.level === 'easy') &&
    (!p.when || p.when(caps)) &&
    (!params || Object.prototype.hasOwnProperty.call(params, p.key)))
}

// LED modes (/setcolormode), see LED_MODE_* in the firmware's globalincludes.h.
export const MODE = { OFF: 0, VIDEO: 1, AMBIENT: 2, CAMERA: 3, RELAY: 4, DEMO: 5 }

/**
 * Modes the device offers.
 * Video: only devices without a camera receive a network picture.
 * Relay: Advanced only, when the device has relay parameters.
 */
export function availableModes(caps, advanced) {
  const list = [MODE.OFF]
  if (caps.camera) list.push(MODE.CAMERA)
  if (caps.ambient) list.push(MODE.AMBIENT)
  if (!caps.camera) list.push(MODE.VIDEO)
  list.push(MODE.DEMO)
  if (advanced && caps.relay) list.push(MODE.RELAY)
  return list
}

// Ambient scenes (setambientpreset). Colours are only a preview, not live LED data.
export const SCENES = [
  { value: 0, preview: null },
  { value: 1, preview: ['#330000', '#cc2200', '#ff6600', '#ffaa00'] },
  { value: 2, preview: ['#b30000', '#006622', '#b30000', '#006622'] },
  { value: 3, preview: ['#cc5500', '#662288', '#cc5500', '#8822aa'] },
  { value: 4, preview: ['#004466', '#0088aa', '#00aacc', '#006688'] },
  { value: 5, preview: ['#662233', '#cc5544', '#ff8866', '#ffaa88'] },
  { value: 6, preview: ['#004422', '#008866', '#2266aa', '#4488cc'] },
  { value: 7, preview: ['#442200', '#cc7722', '#ffaa44', '#cc8822'] },
  { value: 8, preview: ['#ff0000', '#ff8800', '#ffff00', '#00ff00', '#0088ff', '#8800ff'] },
  { value: 9, preview: ['#0a0a18', '#1a2540', '#4080cc', '#0a0a18'] },
  { value: 10, preview: ['#6ee7ff', '#7c3aed', '#22c55e', '#f59e0b'] },
  { value: 11, preview: ['#ff0066', '#00e5ff', '#7c00ff', '#facc15'] },
]

// Health scenes. `pulses`: shows the one-time notice before the first start.
export const HEALTH_SCENES = [
  { value: 12, pulses: true, preview: ['#000011', '#0000ff'] },
  { value: 13, pulses: true, preview: ['#110000', '#880000', '#ff0000', '#880000'] },
  { value: 14, pulses: true, preview: ['#110000', '#ff0000'] },
  { value: 15, pulses: false, preview: ['#550000', '#aa0000', '#ff0000', '#aa0000'] },
]

export const isHealthScene = (preset) => preset >= 12 && preset <= 15

// Colour swatches for the solid ambient colour.
export const SWATCHES = [
  { id: 'warm', hex: 'FFB46B' },
  { id: 'white', hex: 'FFFFFF' },
  { id: 'red', hex: 'FF0000' },
  { id: 'orange', hex: 'FF6A00' },
  { id: 'yellow', hex: 'FFD000' },
  { id: 'green', hex: '00E040' },
  { id: 'cyan', hex: '00D8FF' },
  { id: 'blue', hex: '0040FF' },
  { id: 'purple', hex: '8A00FF' },
  { id: 'pink', hex: 'FF2A8A' },
]

// LED start corner and direction (setdirection 1-8, see the legacy LED setup).
// corner: 'tl' | 'tr' | 'br' | 'bl'; cw: clockwise.
const DIRS = { 1: ['br', false], 2: ['tr', false], 3: ['tl', false], 4: ['bl', false], 5: ['tr', true], 6: ['tl', true], 7: ['bl', true], 8: ['br', true] }

export function decodeDirection(value) {
  const d = DIRS[Number(value)] || DIRS[1]
  return { corner: d[0], cw: d[1] }
}

export function encodeDirection(corner, cw) {
  const hit = Object.entries(DIRS).find(([, d]) => d[0] === corner && d[1] === cw)
  return hit ? Number(hit[0]) : 1
}

// Camera corner points: /setcamerapoint point 1-4 = TL, TR, BL, BR;
// /getparamatersasjson camerapoint keys 0-3 in the same order. Values in % of the picture.
export const CORNERS = ['tl', 'tr', 'bl', 'br']

export function readCorners(params) {
  const cp = params && params.camerapoint
  if (!cp || typeof cp !== 'object') return null
  const out = {}
  for (let i = 0; i < 4; i++) {
    const p = cp[i] ?? cp[String(i)]
    if (!p) return null
    out[CORNERS[i]] = { x: Number(p.x), y: Number(p.y) }
  }
  return out
}
