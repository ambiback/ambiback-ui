import { useCallback, useRef, useState } from 'react'

/**
 * Changes that show at once and stay until the device's answer is in.
 * `write(values)` sends them and resolves when the new state is known.
 * Returns [get(key, current), set(values)].
 */
export function useOptimistic(write) {
  const [over, setOver] = useState({})
  const turn = useRef({})
  const set = (values) => {
    const keys = Object.keys(values)
    const mine = {}
    for (const k of keys) {
      turn.current[k] = (turn.current[k] || 0) + 1
      mine[k] = turn.current[k]
    }
    setOver((o) => ({ ...o, ...values }))
    Promise.resolve(write(values)).finally(() => {
      setOver((o) => {
        const next = { ...o }
        for (const k of keys) if (turn.current[k] === mine[k]) delete next[k]
        return next
      })
    })
  }
  const get = useCallback((k, v) => (k in over ? over[k] : v), [over])
  return [get, set]
}
