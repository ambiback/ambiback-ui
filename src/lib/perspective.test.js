import { describe, expect, it } from 'vitest'
import { project, projection, toMatrix3d } from './perspective.js'

describe('projection', () => {
  it('puts each corner of a tilted TV onto the corner of the rectangle', () => {
    const src = [[55, 33], [90, 26], [89, 53], [55, 50]]
    const dst = [[0, 0], [300, 0], [300, 160], [0, 160]]
    const m = projection(src, dst)
    src.forEach((p, i) => {
      const [x, y] = project(m, p[0], p[1])
      expect(x).toBeCloseTo(dst[i][0], 6)
      expect(y).toBeCloseTo(dst[i][1], 6)
    })
  })

  it('is a plain scaling for a rectangle', () => {
    const m = projection([[25, 25], [75, 25], [75, 75], [25, 75]], [[0, 0], [100, 0], [100, 100], [0, 100]])
    expect(project(m, 50, 50)).toEqual([50, 50].map((v) => expect.closeTo(v, 9)))
    expect(m[6]).toBeCloseTo(0, 9)
    expect(m[7]).toBeCloseTo(0, 9)
  })

  it('gives null for corners on one line', () => {
    expect(projection([[0, 0], [1, 1], [2, 2], [3, 3]], [[0, 0], [1, 0], [1, 1], [0, 1]])).toBeNull()
  })

  it('writes a CSS matrix3d in column order', () => {
    expect(toMatrix3d([2, 0, 5, 0, 3, 7, 0, 0, 1])).toBe('matrix3d(2,0,0,0,0,3,0,0,0,0,1,0,5,7,0,1)')
  })
})
