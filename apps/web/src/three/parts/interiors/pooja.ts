import { rosette } from './bedroom.ts'
import { kit, sides, type Generator } from './kit.ts'

export function pooja(wall: boolean): Generator {
  return ({ width: w, height: h, depth: d }, m) => {
    const k = kit(), y = wall ? .6 : 0, top = y + h
    const base = wall ? .247 : .672
    const wood = m.classic || m.economy ? m.wood : m.plaster
    k.box(wood, w, base, d - .03, 0, y + base / 2, -.015)
    k.box(wood, w, .074, d, 0, top - .037, 0)
    k.box(m.classic ? m.accent : m.cloth, w, h - base - .074, .025, 0, (top + y + base - .074) / 2, -d / 2 + .013)
    k.box(m.metal, w, .021, d, 0, y + base - .011, 0)
    const span = h - base - .074
    for (const s of sides) {
      const x = s * (w / 2 - .047)
      k.box(m.cabinet, w / 2 - .02, base - .068, .014, s * w / 4, y + base / 2, d / 2 - .023)
      k.part('drum', wood, .073, span, .073, x, y + base + span / 2, d / 2 - .05)
      if (m.classic) {
        for (const end of sides) k.part('ball', m.wood, .092, .093, .092, x,
          y + base + span / 2 + end * (span / 2 - .098), d / 2 - .05)
        rosette(k, m, s * w / 4, y + base / 2, d / 2 - .016, .078)
      } else if (!m.economy) {
        for (let i = 0; i < 7; i++) k.box(m.metal, .076, .076, .018,
          s * (w / 2 - .101), y + base + span * ((i + .5) / 7), -d / 2 + .048, 0, 0, Math.PI / 4)
      }
      // Paired brass diyas.
      k.part('drum', m.metal, .03, .168, .03, s * w * .258, y + base + .084, 0)
      k.part('taper', m.metal, .116, .048, .116, s * w * .258, y + base + .184, 0)
      k.part('ball', m.light, .021, .049, .021, s * w * .258, y + base + .231, 0)
    }
    k.box(m.light, w - .105, .014, .021, 0, top - .081, -d / 2 + .069)
    for (let i = -2; i <= 2; i++) {
      const x = i * w / 7
      k.part('drum', m.metal, .006, .092, .006, x, top - .114, 0)
      k.part('taper', m.metal, .062, .063, .062, x, top - .173, 0, Math.PI)
      k.part('ball', m.metal, .025, .025, .025, x, top - .209, 0)
    }
    k.box(m.white, w * .318, .114, d * .623, 0, y + base + .057, -.022)
    return k.finish()
  }
}
