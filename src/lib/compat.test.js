import { describe, expect, it } from 'vitest'
import { isEmbedded } from './compat.js'

describe('isEmbedded', () => {
  it('is off without the parameter', () => {
    expect(isEmbedded('')).toBe(false)
    expect(isEmbedded('?device=192.168.1.20')).toBe(false)
  })
  it('is on with ?embed=1, next to other parameters too', () => {
    expect(isEmbedded('?embed=1')).toBe(true)
    expect(isEmbedded('?device=192.168.1.20&embed=1')).toBe(true)
  })
  it('can be switched off again', () => {
    expect(isEmbedded('?embed=0')).toBe(false)
  })
})
