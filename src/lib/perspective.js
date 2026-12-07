// The projective transform that maps four points onto four others, as a CSS
// matrix3d(). Used to straighten the TV in the camera picture: the corners of
// the TV go onto the corners of a rectangle.

function adj(m) {
  return [
    m[4] * m[8] - m[5] * m[7], m[2] * m[7] - m[1] * m[8], m[1] * m[5] - m[2] * m[4],
    m[5] * m[6] - m[3] * m[8], m[0] * m[8] - m[2] * m[6], m[2] * m[3] - m[0] * m[5],
    m[3] * m[7] - m[4] * m[6], m[1] * m[6] - m[0] * m[7], m[0] * m[4] - m[1] * m[3],
  ]
}

function mul(a, b) {
  const c = new Array(9)
  for (let i = 0; i < 3; i++) {
    for (let j = 0; j < 3; j++) {
      let s = 0
      for (let k = 0; k < 3; k++) s += a[3 * i + k] * b[3 * k + j]
      c[3 * i + j] = s
    }
  }
  return c
}

const mulv = (m, v) => [
  m[0] * v[0] + m[1] * v[1] + m[2] * v[2],
  m[3] * v[0] + m[4] * v[1] + m[5] * v[2],
  m[6] * v[0] + m[7] * v[1] + m[8] * v[2],
]

// The matrix that maps (1,0,0), (0,1,0), (0,0,1), (1,1,1) onto the four points.
function basis(p) {
  const m = [p[0][0], p[1][0], p[2][0], p[0][1], p[1][1], p[2][1], 1, 1, 1]
  const v = mulv(adj(m), [p[3][0], p[3][1], 1])
  return mul(m, [v[0], 0, 0, 0, v[1], 0, 0, 0, v[2]])
}

/**
 * 3x3 matrix (row by row) that maps the points src[i] onto dst[i]; four
 * [x, y] each. Null if three of the points lie on one line.
 */
export function projection(src, dst) {
  const m = mul(basis(dst), adj(basis(src)))
  if (!m.every(Number.isFinite) || Math.abs(m[8]) < 1e-12) return null
  return m.map((x) => x / m[8])
}

/** Where the 3x3 matrix m puts the point [x, y]. */
export function project(m, x, y) {
  const v = mulv(m, [x, y, 1])
  return [v[0] / v[2], v[1] / v[2]]
}

/** The 3x3 matrix as a CSS transform (transform-origin 0 0). */
export function toMatrix3d(m) {
  const v = [m[0], m[3], 0, m[6], m[1], m[4], 0, m[7], 0, 0, 1, 0, m[2], m[5], 0, m[8]]
  return `matrix3d(${v.map((x) => +x.toFixed(9)).join(',')})`
}
