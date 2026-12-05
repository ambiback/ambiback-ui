import { describe, expect, it } from 'vitest'
import de from '../i18n/de.js'
import en from '../i18n/en.js'
import { makeT } from '../i18n/index.js'
import { ADD, isIPv4, known, LAMP_KINDS, lampsBusy, MANUAL_KINDS, readLamps, SEARCH } from './lamps.js'

const answer = (search, add, message = '') => ({ receivers: [], search: { state: search, found: [] }, add: { state: add, message } })

describe('lamps of a phone', () => {
  it('asks every second only while a search or an add runs', () => {
    expect(lampsBusy(null)).toBe(false)
    expect(lampsBusy(answer(SEARCH.IDLE, ADD.IDLE))).toBe(false)
    expect(lampsBusy(answer(SEARCH.RUNNING, ADD.IDLE))).toBe(true)
    expect(lampsBusy(answer(SEARCH.DONE, ADD.IDLE))).toBe(false)
    expect(lampsBusy(answer(SEARCH.DONE, ADD.WORKING))).toBe(true)
    expect(lampsBusy(answer(SEARCH.DONE, ADD.BUTTON, 'button_hue'))).toBe(true)
    expect(lampsBusy(answer(SEARCH.DONE, ADD.ADDED))).toBe(false)
    expect(lampsBusy(answer(SEARCH.DONE, ADD.FAILED, 'not_found'))).toBe(false)
    // States may come as strings.
    expect(lampsBusy({ search: { state: '1' } })).toBe(true)
  })

  it('reads an answer whatever is missing', () => {
    expect(readLamps(null)).toEqual({ receivers: [], search: { state: 0, found: [] }, add: { state: 0, message: '' } })
    const full = { receivers: [{ id: 'wled:a', kind: 'wled' }, null], search: { state: 2, found: [{ key: 'lifx|b' }] }, add: { state: 3, message: 'no_area' } }
    expect(readLamps(full)).toEqual({ receivers: [{ id: 'wled:a', kind: 'wled' }], search: { state: 2, found: [{ key: 'lifx|b' }] }, add: { state: 3, message: 'no_area' } })
  })

  it('accepts only IPv4 addresses for a lamp added by hand', () => {
    for (const ok of ['10.0.2.2', ' 192.168.1.50 ', '255.255.255.255', '0.0.0.0']) expect(isIPv4(ok), ok).toBe(true)
    for (const bad of ['', '10.0.2', '10.0.2.256', 'wled.local', '10.0.2.2:80', 'http://10.0.2.2', '1.2.3.4.5']) expect(isIPv4(bad), bad).toBe(false)
  })

  it('has a text in both languages for every kind, state and message of the phone', () => {
    const keys = [
      ...LAMP_KINDS.map((k) => `lamps.kind.${k}`),
      ...['off', 'idle', 'sending', 'connecting', 'streaming', 'failed'].map((s) => `lamps.state.${s}`),
      ...['button_hue', 'button_nanoleaf', 'not_found', 'refused', 'no_button', 'no_area', 'failed'].map((m) => `lamps.msg.${m}`),
    ]
    for (const k of keys) {
      expect(de[k], k).toBeTruthy()
      expect(en[k], k).toBeTruthy()
    }
    expect(MANUAL_KINDS).toEqual(['ambiback', 'wled', 'govee', 'nanoleaf'])
  })

  it('shows an unknown kind or message as the phone sent it', () => {
    const t = makeT('de')
    expect(known(t, 'lamps.kind.wled', 'wled')).toBe('WLED')
    expect(known(t, 'lamps.kind.newthing', 'newthing')).toBe('newthing')
  })
})
