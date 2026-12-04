// Setup wizard: which steps a device gets, and how to put the light back.

/** Steps for a device. Every step can be skipped. */
export function wizardSteps(caps) {
  const steps = ['name']
  if (caps.camera) {
    // A camera asks for its target first: with one it takes the LED layout
    // from the target, so the LED step follows only when it drives LEDs.
    steps.push('camera')
    if (caps.relay) steps.push('target')
    if (caps.ownLeds) steps.push('leds')
  } else {
    if (caps.ownLeds) steps.push('leds')
    if (caps.relay) steps.push('target')
  }
  if (caps.solidColor) steps.push('colors')
  steps.push('done')
  return steps
}

/** What the light shows now, to restore after tests. */
export function snapshotLight(value, lastColor) {
  return {
    ledmode: Number(value('ledmode')),
    ambientpreset: Number(value('ambientpreset')),
    lastColor: lastColor || '',
    sides: ['top', 'right', 'bottom', 'left'].map((s) => [s, String(value(`side${s}`)) === '0' ? 0 : 1]),
  }
}

/**
 * Requests that bring the light back to a snapshot.
 * Ambient solid colours are only restorable when this browser knows the colour.
 */
export function restoreCalls(snap) {
  if (!snap) return []
  if (snap.ledmode !== 2) return [['mode', snap.ledmode]]
  if (snap.ambientpreset > 0) return [['mode', 2], ['param', 'setambientpreset', snap.ambientpreset]]
  if (snap.lastColor) return [['param', 'setambientpreset', 0], ['color', snap.lastColor]]
  return [['mode', 2]]
}

/** Requests for the side test: one side after the other, then the saved sides. */
export function sideTestPlan(snap) {
  const enabled = snap.sides.filter(([, on]) => on).map(([s]) => s)
  const frames = enabled.map((only) => ({
    side: only,
    calls: snap.sides.map(([s]) => ['param', `setside${s}`, s === only ? 1 : 0]),
  }))
  const restore = snap.sides.map(([s, on]) => ['param', `setside${s}`, on])
  return { frames, restore }
}

/** Runs [kind, ...args] calls with a device client. */
export async function runCalls(client, calls) {
  for (const c of calls) {
    if (c[0] === 'mode') await client.setMode(c[1])
    else if (c[0] === 'param') await client.setParam(c[1], c[2])
    else if (c[0] === 'color') await client.setColor(c[1])
  }
}
