import { describe, expect, it } from 'vitest'
import firmware from '../../../test/fixtures/firmware-params.json'
import { makeT } from '../i18n/index.js'
import { deriveCaps } from '../state/caps.js'
import { buildIndex, search } from './search.js'

const params = Object.fromEntries(firmware.names.map((n) => [n, '0']))
params.devicetype = 'AmbiBack.Controller CAM'
const caps = deriveCaps(params)
const index = buildIndex({ t: makeT('de'), tOther: makeT('en'), caps, params })

describe('settings search', () => {
  it('finds every parameter of the list on a camera device', () => {
    const keys = new Set(index.map((i) => i.key))
    for (const n of firmware.names.filter((k) => k.startsWith('cam'))) expect(keys.has(n), n).toBe(true)
  })

  it('finds German and English words', () => {
    expect(search(index, 'weißabgleich').map((i) => i.key)).toContain('campreset')
    expect(search(index, 'white balance').map((i) => i.key)).toContain('campreset')
    expect(search(index, 'helligkeit')[0].page).toBe('light')
  })

  it('finds by firmware name and needs every word', () => {
    expect(search(index, 'setcamres').map((i) => i.key)).toEqual(['camresolution'])
    expect(search(index, 'kamera xyzzy')).toEqual([])
  })

  it('marks Advanced settings', () => {
    const hit = search(index, 'Kontrast').find((i) => i.key === 'camcontrast')
    expect(hit.level).toBe('advanced')
  })
})
