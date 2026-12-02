// Local values that win over polled device values while the user is changing them.
//
// An override for a key is kept until a poll that *started after* the last
// write for that key finished. Older poll answers can still carry the old
// device value and must not jump the control back.

/** @typedef {{ value: any, changedAt: number, inflight: number, doneAt: number }} Override */

export function setLocal(map, key, value, now) {
  const prev = map[key]
  return { ...map, [key]: { value, changedAt: now, inflight: prev ? prev.inflight : 0, doneAt: prev ? prev.doneAt : 0 } }
}

export function writeStarted(map, key) {
  const o = map[key]
  if (!o) return map
  return { ...map, [key]: { ...o, inflight: o.inflight + 1 } }
}

export function writeFinished(map, key, now, ok) {
  const o = map[key]
  if (!o) return map
  const inflight = Math.max(0, o.inflight - 1)
  if (!ok && inflight === 0) {
    const next = { ...map }
    delete next[key]
    return next
  }
  return { ...map, [key]: { ...o, inflight, doneAt: now } }
}

/** Drop overrides that a poll started at `pollStartedAt` has confirmed or replaced. */
export function afterPoll(map, pollStartedAt) {
  let changed = false
  const next = {}
  for (const [key, o] of Object.entries(map)) {
    const settled = o.inflight === 0 && o.doneAt > 0 && o.doneAt <= pollStartedAt && o.changedAt <= pollStartedAt
    if (settled) changed = true
    else next[key] = o
  }
  return changed ? next : map
}

export function valueOf(map, params, key) {
  if (map[key]) return map[key].value
  return params ? params[key] : undefined
}
