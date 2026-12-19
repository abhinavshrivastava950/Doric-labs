import { kit, sides, type Generator, type Kit, type Materials } from './kit.ts'
import type { Floor } from './surfaces.ts'

function perimeter(k: Kit, mat: Materials['trim'], w: number, d: number,
  inset: number, band: number, bottom: number, height: number) {
  const x = w / 2 - inset, z = d / 2 - inset, y = bottom + height / 2
  for (const s of sides) {
    k.box(mat, 2 * x, height, band, 0, y, s * (z - band / 2))
    k.box(mat, band, height, 2 * (z - band), s * (x - band / 2), y, 0)
  }
}

export function floor(kind: Floor): Generator {
  return ({ width: w, depth: d }, m) => {
    const k = kit()
    const thickness = kind === 'kota' ? .025 : kind === 'makrana' || kind === 'italian' ? .02 : .01
    k.panel(m.finish(kind), w, thickness, d, 0, -thickness / 2, 0)
    if (m.classic && (kind === 'makrana' || kind === 'italian')) {
      perimeter(k, m.dark, w, d, .10, .038, -.001, .0014)
      perimeter(k, m.metal, w, d, .155, .012, -.001, .0014)
    }
    return k.finish()
  }
}

export const emulsion: Generator = ({ width, height }, m) => {
  const k = kit()
  k.box(m.wall, width, height, .012, 0, height / 2, 0)
  return k.finish()
}

export const exterior: Generator = ({ width, height }, m) => {
  const k = kit()
  k.panel(m.finish('exterior'), width, height, .018, 0, height / 2, 0)
  return k.finish()
}

export const bathDado: Generator = ({ width }, m) => {
  const k = kit()
  k.panel(m.finish('bathTile'), width, 2.1, .01, 0, 1.05, 0)
  k.box(m.trim, width, .012, .011, 0, 2.094, 0)
  return k.finish()
}

export const kitchenDado: Generator = ({ width, counter, dado }, m) => {
  const k = kit()
  k.panel(m.finish('kitchenTile'), width, dado, .01, 0, counter + dado / 2, 0)
  return k.finish()
}

export const skirting: Generator = ({ width, height }, m) => {
  const k = kit()
  k.box(m.trim, width, height, .016, 0, height / 2, 0)
  return k.finish()
}

export const ceiling: Generator = ({ width: w, depth: d, height, drop }, m) => {
  const k = kit()
  k.box(m.plaster, w, .006, d, 0, height + .003, 0)
  if (drop) {
    const y = height - drop
    perimeter(k, m.plaster, w, d, 0, .23, y, drop)
    perimeter(k, m.plaster, w, d, .23, .09, y, .016)
    perimeter(k, m.plaster, w, d, .307, .013, y + .016, .023)
    perimeter(k, m.light, w, d, .26, .025, y + .016, .006)
    if (m.classic) perimeter(k, m.trim, w, d, .06, .014, y - .001, .001)
    for (const s of sides) for (const t of sides) {
      k.part('drum', m.light, .09, .003, .09, s * (w / 2 - .14), y, t * (d / 2 - .14))
    }
  }
  return k.finish()
}
