import { describe, expect, it } from 'vitest'
import { LOUPE, loupePosition } from './loupe.js'

const frame = { w: 400, h: 300 }

describe('loupePosition', () => {
  it('sits above the corner', () => {
    expect(loupePosition({ x: 200, y: 250 }, frame)).toEqual({ x: 144, y: 102 })
  })
  it('stays inside the picture at the edges', () => {
    expect(loupePosition({ x: 0, y: 300 }, frame).x).toBe(0)
    expect(loupePosition({ x: 400, y: 300 }, frame).x).toBe(400 - LOUPE)
  })
  it('goes beside a corner near the top, to the side with room', () => {
    expect(loupePosition({ x: 50, y: 20 }, frame)).toEqual({ x: 86, y: 0 })
    expect(loupePosition({ x: 380, y: 20 }, frame)).toEqual({ x: 232, y: 0 })
  })
  it('stays in the part of the picture that is on screen', () => {
    // Scrolled: the upper 120 px are off screen, so there is no room above
    expect(loupePosition({ x: 100, y: 200 }, { ...frame, top: 120, bottom: 300 })).toEqual({ x: 136, y: 144 })
  })
})
