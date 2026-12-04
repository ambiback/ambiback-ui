import { describe, expect, it } from 'vitest'
import { restoreCalls, runCalls, sideTestPlan, snapshotLight, wizardSteps } from './steps.js'

const values = (o) => (k) => o[k]

describe('wizard steps', () => {
  it('has camera and target steps only where the device has them', () => {
    expect(wizardSteps({ led: true, ownLeds: true, camera: true, relay: true, ambient: true, solidColor: true })).toEqual(['name', 'camera', 'target', 'leds', 'colors', 'done'])
    expect(wizardSteps({ led: true, ownLeds: true, camera: false, relay: false, ambient: true, solidColor: true })).toEqual(['name', 'leds', 'colors', 'done'])
    expect(wizardSteps({ led: false, camera: false, relay: true, ambient: false })).toEqual(['name', 'target', 'done'])
  })

  it('leaves out the LED step on a camera that sends its colours on', () => {
    expect(wizardSteps({ led: true, ownLeds: false, camera: true, relay: true, ambient: true, solidColor: true })).toEqual(['name', 'camera', 'target', 'colors', 'done'])
  })
})

describe('restoring the light', () => {
  it('returns to a non-ambient mode', () => {
    const snap = snapshotLight(values({ ledmode: '3', ambientpreset: '0' }), '')
    expect(restoreCalls(snap)).toEqual([['mode', 3]])
  })

  it('returns to a scene', () => {
    const snap = snapshotLight(values({ ledmode: '2', ambientpreset: '7' }), '')
    expect(restoreCalls(snap)).toEqual([['mode', 2], ['param', 'setambientpreset', 7]])
  })

  it('returns to a known solid colour', () => {
    const snap = snapshotLight(values({ ledmode: '2', ambientpreset: '0' }), 'FF0000')
    expect(restoreCalls(snap)).toEqual([['param', 'setambientpreset', 0], ['color', 'FF0000']])
  })
})

describe('side test', () => {
  it('lights each enabled side alone, then restores the sides', () => {
    const snap = snapshotLight(values({ ledmode: '3', sidetop: '1', sideright: '1', sidebottom: '0', sideleft: '1' }), '')
    const plan = sideTestPlan(snap)
    expect(plan.frames.map((f) => f.side)).toEqual(['top', 'right', 'left'])
    expect(plan.frames[1].calls).toEqual([
      ['param', 'setsidetop', 0], ['param', 'setsideright', 1], ['param', 'setsidebottom', 0], ['param', 'setsideleft', 0],
    ])
    expect(plan.restore).toEqual([
      ['param', 'setsidetop', 1], ['param', 'setsideright', 1], ['param', 'setsidebottom', 0], ['param', 'setsideleft', 1],
    ])
  })

  it('runs calls in order', async () => {
    const log = []
    const client = {
      setMode: async (m) => log.push(`mode ${m}`),
      setParam: async (p, v) => log.push(`${p} ${v}`),
      setColor: async (h) => log.push(`color ${h}`),
    }
    await runCalls(client, [['mode', 2], ['param', 'setambientpreset', 0], ['color', 'FFFFFF']])
    expect(log).toEqual(['mode 2', 'setambientpreset 0', 'color FFFFFF'])
  })
})
