import { describe, expect, it } from 'vitest'
import { cloudMissing, goveeName, goveeState, readGovee, sameGoveeId, segmentCount, suggestSides } from './govee.js'

const answer = {
  lights: [{ slot: 0, ip: '192.168.1.71', id: '1F:80:C5:32:32:36:72:4E', sku: 'H619A', name: '', enabled: 1, mode: 0, brightness: 80, top: 5, right: 2, bottom: 5, left: 3, direction: 7, state: 'running', answered: 1, fps: 25 }],
  search: 2,
  found: [{ ip: '192.168.1.72', id: '2A:11', sku: 'H60A1', slot: -1 }],
  cloud: { key: 1, state: 2, error: '', devices: [{ id: '1f80c5323236724e', sku: 'H619A', name: 'TV', segments: 15 }, { id: '3C22', sku: 'H6076', name: 'Ecke', segments: 7 }] },
}

describe('Govee lights', () => {
  it('reads the answer, whatever is missing in it', () => {
    expect(readGovee(null)).toEqual({ lights: [], search: 0, found: [], cloud: null })
    const g = readGovee(answer)
    expect(g.lights[0]).toMatchObject({ enabled: true, answered: true, sides: { top: 5, right: 2, bottom: 5, left: 3 } })
    expect(g.found[0].slot).toBe(-1)
    expect(readGovee({ found: [{ ip: '1.2.3.4' }] }).found[0].slot).toBe(-1)
  })

  it('knows two bars only with firmware that has them', () => {
    expect(readGovee(answer).lights[0].bars).toBeNull()
    const l = readGovee({ lights: [{ ...answer.lights[0], mode: 2, barsegments: 5, barsswapped: 1, leftflip: 0, rightflip: 1 }] }).lights[0]
    expect(l).toMatchObject({ mode: 2, bars: { barsegments: 5, barsswapped: 1, leftflip: 0, rightflip: 1 } })
  })

  it('compares ids without separators and case, never empty ones', () => {
    expect(sameGoveeId('1F:80-C5', '1f80c5')).toBe(true)
    expect(sameGoveeId('', '')).toBe(false)
    expect(sameGoveeId(undefined, '1F')).toBe(false)
  })

  it('names a light by the user, the account, the model or the address', () => {
    const g = readGovee(answer)
    expect(goveeName({ ...g.lights[0], name: 'Meine' }, g)).toBe('Meine')
    expect(goveeName(g.lights[0], g)).toBe('TV')
    expect(goveeName(g.found[0], g)).toBe('Govee H60A1')
    expect(goveeName({ ip: '10.0.0.9', id: '', sku: '', name: '' }, g)).toBe('Govee 10.0.0.9')
  })

  it('lists lights of the account that did not answer, only after a search', () => {
    expect(cloudMissing(readGovee(answer)).map((c) => c.sku)).toEqual(['H6076'])
    expect(cloudMissing(readGovee({ ...answer, search: 1 }))).toEqual([])
    expect(cloudMissing(readGovee({ ...answer, cloud: undefined }))).toEqual([])
  })

  it('spreads segments like the firmware and keeps their number', () => {
    expect(suggestSides(15)).toEqual({ top: 6, right: 2, bottom: 5, left: 2 })
    for (let n = 1; n <= 128; n++) expect(segmentCount(suggestSides(n))).toBe(n)
  })

  it('tells a silent light from a running one', () => {
    const l = readGovee(answer).lights[0]
    expect(goveeState(l)).toBe('running')
    expect(goveeState({ ...l, answered: false })).toBe('silent')
    expect(goveeState({ ...l, state: 'off' })).toBe('waiting')
    expect(goveeState({ ...l, state: 'off', enabled: false })).toBe('off')
    expect(goveeState({ ...l, state: 'stopping', enabled: false })).toBe('stopping')
  })
})
