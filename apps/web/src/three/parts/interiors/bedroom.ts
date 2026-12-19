import { kit, quarter, sides, type Generator, type Kit, type Materials } from './kit.ts'

export function legs(k: Kit, m: Materials, w: number, h: number, d: number, x = 0, z = 0) {
  for (const a of sides) for (const b of sides) {
    const px = x + a * (w / 2 - .046), pz = z + b * (d / 2 - .046)
    k.part(m.classic ? 'taper' : 'box', m.wood, .056, h, .056, px, h / 2, pz)
    if (m.classic) k.part('ball', m.wood, .083, .074, .083, px, h * .73, pz)
  }
}

// Relief rosettes on classic joinery.
export function rosette(k: Kit, m: Materials, x: number, y: number, z: number, r: number) {
  for (let i = 0; i < 8; i++) {
    const t = i * Math.PI / 4
    k.part('ball', m.wood, r, .4 * r, .019, x + Math.cos(t) * r / 2, y + Math.sin(t) * r / 2, z, 0, 0, t)
  }
  k.part('ball', m.metal, r * .46, r * .46, .024, x, y, z + .004)
}

export const bed: Generator = ({ width: w, depth: d }, m) => {
  const k = kit(), back = -d / 2
  if (m.economy || m.classic) legs(k, m, w, .262, d)
  else k.box(m.dark, w - .22, .238, d - .22, 0, .119, 0)
  k.box(m.wood, w, .139, d, 0, .301, 0)
  k.part('soft', m.cotton, w - .032, .178, d - .098, 0, .453, .035)
  k.part('soft', m.cloth, w - .01, .084, d - .682, 0, .549, .336)
  k.part('soft', m.cotton, w - .016, .04, .178, 0, .579, back + .77)
  k.panel(m.print, w - .012, .018, .421, 0, .599, d / 2 - .39)
  for (const s of sides) {
    k.box(m.accent, w - .009, .01, .026, 0, .611, d / 2 - .39 + s * .184)
    k.part('soft', m.cotton, w * .414, .153, .402, s * w * .226, .629, back + .372, .195)
    k.part('soft', m.accent, .357, .286, .134, s * w * .17, .694, back + .591, -.27)
  }
  const h = m.economy ? .84 : 1.08
  k.box(m.wood, w, h, .063, 0, h / 2, back + .0315)
  if (m.classic) {
    for (let i = -3; i <= 3; i++) rosette(k, m, i * w / 8, .947, back + .065, .076)
    k.box(m.metal, w, .013, .008, 0, .838, back + .065)
  } else if (!m.economy) {
    for (let i = 0; i < 8; i++) {
      k.part('soft', m.cloth, w / 8 - .005, .531, .077, w * ((i + .5) / 8 - .5), .812, back + .089)
    }
  }
  return k.finish()
}

export const sideTable: Generator = ({ width: w, depth: d }, m) => {
  const k = kit()
  legs(k, m, w, .189, d)
  k.box(m.wood, w, .314, d - .025, 0, .341, -.0125)
  k.box(m.cabinet, w - .026, .181, .016, 0, .373, d / 2 - .017)
  k.part('ball', m.metal, .034, .034, .025, 0, .386, d / 2 - .0125)
  k.part('drum', m.metal, .141, .021, .141, 0, .508, 0)
  k.part('drum', m.metal, .024, .226, .024, 0, .621, 0)
  k.part('taper', m.cotton, .216, .15, .216, 0, .771, 0, Math.PI)
  return k.finish()
}

export const wardrobe: Generator = ({ width: w, height: h }, m) => {
  const k = kit()
  const n = Math.max(2, Math.round(w / .5))
  k.box(m.dark, w - .05, .1, .54, 0, .05, 0)
  k.box(m.economy ? m.steel : m.wood, w, h - .089, .551, 0, (h + .089) / 2, -.0245)
  for (let i = 0; i < n; i++) {
    const x = w * ((i + .5) / n - .5)
    k.box(m.cabinet, w / n - .006, h - .114, .024, x, (h + .09) / 2, .263)
    if (m.classic) {
      for (const s of sides) {
        k.box(m.wood, w / n - .07, h * .4, .012, x, h * (.52 + s * .225), .279)
        rosette(k, m, x, h * (.52 + s * .225), .284, .092)
      }
    }
    if (m.economy) for (let j = 0; j < 4; j++) k.box(m.dark, .173, .009, .004, x, h - .16 - j * .024, .277)
    k.box(m.metal, .017, m.economy ? .148 : .401, .026, x + (i % 2 ? -1 : 1) * (w / n / 2 - .051), 1, .287)
  }
  return k.finish()
}

export const dressing: Generator = ({ width: w, depth: d }, m) => {
  const k = kit()
  legs(k, m, w, .592, d)
  k.box(m.wood, w, .182, d - .031, 0, .668, -.0155)
  k.box(m.cabinet, w - .04, .125, .016, 0, .669, d / 2 - .024)
  k.part('ball', m.metal, .03, .03, .022, 0, .669, d / 2 - .011)
  for (const frame of [true, false]) {
    const edge = frame ? 0 : .068
    k.part(m.classic ? 'drum' : 'soft', frame ? m.wood : m.mirror, w - edge, .034, 1.06 - edge,
      0, 1.288, -d / 2 + (frame ? .017 : .05), quarter)
  }
  return k.finish()
}
