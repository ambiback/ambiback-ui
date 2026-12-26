// Search over all settings. Built from the parameter list, plus a few
// controls that are not single parameters (mode, colours, corners, ...).
// `fw`: only the firmware has it, not a phone (setup wizard, firmware, restart, WPS).
import { PARAMS } from '../params/schema.js'
import { pageFor } from '../routes.js'

const SECTION_LABEL = {
  brightness: 'brightness.title',
  ambient: 'ambient.title',
  colors: 'colors.title',
  motion: 'colors.title',
  leds: 'leds.title',
  camera: 'cam.picture',
  target: 'target.heading',
  general: 'section.general',
  hue: 'hue.title',
  govee: 'govee.title',
  phone: 'section.phone',
  phonearea: 'param.caminnerpreset',
}

const EXTRAS = [
  { key: 'ledmode', label: 'mode.title', page: 'light', section: 'mode.title', level: 'easy' },
  { key: 'ambientcolor', label: 'ambient.colors', page: 'light', section: 'ambient.title', level: 'easy', need: 'solidColor' },
  { key: 'ambientscenes', label: 'ambient.scenes', page: 'light', section: 'ambient.title', level: 'easy', need: 'scenes' },
  { key: 'camerapoint', label: 'cam.title', page: 'camera', section: 'cam.title', level: 'easy', need: 'camera' },
  { key: 'camdetect', label: 'detect.start', page: 'camera', section: 'cam.title', level: 'easy', need: 'camera' },
  { key: 'wizard', label: 'wiz.invite.title', page: 'device', section: 'device.title', level: 'easy', fw: true },
  { key: 'advanced', label: 'settings.advanced', page: 'device', section: 'settings.title', level: 'easy' },
  { key: 'lang', label: 'settings.language', page: 'device', section: 'settings.title', level: 'easy' },
  { key: 'firmware', label: 'fw.title', page: 'device', section: 'device.title', level: 'easy', fw: true },
  { key: 'wifiswitch', label: 'wifi.title', page: 'device', section: 'device.title', level: 'easy', need: 'wifiSwitch' },
  { key: 'reboot', label: 'reboot.button', page: 'device', section: 'device.actions', level: 'easy', fw: true },
  { key: 'claimkey', label: 'key.label', page: 'device', section: 'device.actions', level: 'easy' },
  { key: 'hue', label: 'hue.title', page: 'hue', section: 'hue.title', level: 'easy', need: 'hue' },
  { key: 'govee', label: 'govee.lights', page: 'govee', section: 'govee.title', level: 'easy', need: 'govee' },
  { key: 'goveekey', label: 'govee.key', page: 'govee', section: 'govee.account', level: 'easy', need: 'govee' },
  { key: 'lamps', label: 'lamps.title', page: 'lamps', section: 'lamps.title', level: 'easy', need: 'lamps' },
  { key: 'wps', label: 'wps.button', page: 'device', section: 'section.debug', level: 'advanced', fw: true },
  { key: 'paramsetter', label: 'section.paramsetter', page: 'device', section: 'device.advanced', level: 'advanced' },
  { key: 'raw', label: 'section.raw', page: 'device', section: 'device.advanced', level: 'advanced' },
  { key: 'poll', label: 'settings.poll', page: 'device', section: 'settings.title', level: 'advanced' },
]

const norm = (s) => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/­/g, '')

/**
 * Items the user can find on this device. `tOther` is the other language's
 * translator, so English terms also find German labels and the reverse.
 */
export function buildIndex({ t, tOther, caps, params }) {
  const has = (k) => params && Object.prototype.hasOwnProperty.call(params, k)
  const items = []
  for (const p of PARAMS) {
    if (p.when && !p.when(caps)) continue
    if (!p.writeOnly && p.source !== 'status' && !has(p.key)) continue
    const sectionKey = SECTION_LABEL[p.section] || `section.${p.section}`
    items.push({
      key: p.key,
      // A phone may show a setting on another page (the picture area on Light)
      page: caps.phone && p.phonePage ? p.phonePage : pageFor(p.page, p.section, caps),
      level: p.level,
      label: t(`param.${p.key}`),
      section: t(sectionKey),
      words: norm([t(`param.${p.key}`), tOther ? tOther(`param.${p.key}`) : '', t(sectionKey), p.key, p.write].join(' ')),
    })
  }
  for (const x of EXTRAS) {
    if ((x.need && !caps[x.need]) || (x.fw && caps.phone)) continue
    items.push({
      key: x.key,
      page: x.page,
      level: x.level,
      label: t(x.label),
      section: t(x.section),
      words: norm([t(x.label), tOther ? tOther(x.label) : '', t(x.section), x.key].join(' ')),
    })
  }
  return items
}

/** Items matching every word of the query; label matches first. */
export function search(items, query, limit = 30) {
  const words = norm(query).split(/\s+/).filter(Boolean)
  if (!words.length) return []
  return items
    .filter((it) => words.every((w) => it.words.includes(w)))
    .map((it) => ({ it, score: (norm(it.label).startsWith(words[0]) ? 0 : norm(it.label).includes(words[0]) ? 1 : 2) + (it.level === 'advanced' ? 0.5 : 0) }))
    .sort((a, b) => a.score - b.score || a.it.label.localeCompare(b.it.label))
    .slice(0, limit)
    .map((x) => x.it)
}

/** Opens the page, the folded groups around a setting, and highlights it. */
export function revealSetting(key, { tries = 20, delay = 60 } = {}) {
  let n = 0
  const attempt = () => {
    const el = document.querySelector(`[data-param="${key}"]`)
    if (!el) {
      if (++n < tries) setTimeout(attempt, delay)
      return
    }
    for (let p = el.parentElement; p; p = p.parentElement) {
      if (p.tagName === 'DETAILS') p.open = true
    }
    el.scrollIntoView({ block: 'center', behavior: 'smooth' })
    el.classList.remove('flash')
    void el.offsetWidth
    el.classList.add('flash')
    const focusable = el.querySelector('input, select, button, [tabindex]')
    if (focusable) focusable.focus({ preventScroll: true })
  }
  attempt()
}
