import { describe, expect, it } from 'vitest'
import { readScan, WIFI_WAIT_MS, wifiInputError, wifiProgress } from './wifi.js'

describe('wifi', () => {
  it('lists each name once, strongest first', () => {
    const r = readScan({ networks: { 0: { SSID: 'a', RSSI: '-80', ENC: '3' }, 1: { SSID: 'b', RSSI: '-60', ENC: '0' }, 2: { SSID: 'a', RSSI: '-50', ENC: '3' }, 3: { SSID: '', RSSI: '-40' } } })
    expect(r).toEqual([{ ssid: 'a', rssi: -50, open: false }, { ssid: 'b', rssi: -60, open: true }])
    expect(readScan({ finished: '0' })).toEqual([])
    expect(readScan(null)).toEqual([])
  })
  it('checks name and password like the firmware', () => {
    expect(wifiInputError('', '')).toBe('ssid')
    expect(wifiInputError('ä'.repeat(17), '')).toBe('ssid')
    expect(wifiInputError('Netz', '1234567')).toBe('password')
    expect(wifiInputError('Netz', 'x'.repeat(64))).toBe('password')
    expect(wifiInputError('Netz', 'a'.repeat(64))).toBeNull()
    expect(wifiInputError('Netz', '12345678')).toBeNull()
    expect(wifiInputError('Netz', '')).toBeNull()
  })
  it('ignores answers from before the restart', () => {
    expect(wifiProgress({ state: 'failed', uptime: 900 }, 2000)).toBe('wait')
    expect(wifiProgress({ state: 'trying', uptime: 5 }, 9000)).toBe('wait')
    expect(wifiProgress({ state: 'ok', uptime: 20 }, 25000)).toBe('ok')
    expect(wifiProgress({ state: 'failed', uptime: 70 }, 80000)).toBe('failed')
    expect(wifiProgress(null, WIFI_WAIT_MS + 1)).toBe('lost')
  })
})
