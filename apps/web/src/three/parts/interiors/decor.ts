import { kit, sides, type Generator } from './kit.ts'

export const fan: Generator = ({ width, height }, m) => {
  const k = kit()
  const body = m.classic ? m.wood : m.economy ? m.plaster : m.dark
  k.part('taper', body, .127, .087, .127, 0, height - .044, 0)
  k.part('drum', body, .022, .302, .022, 0, height - .151, 0)
  k.part('drum', body, .229, .117, .229, 0, height - .343, 0)
  k.part('drum', m.metal, .233, .016, .233, 0, height - .367, 0)
  for (let i = 0; i < 3; i++) {
    const t = i * Math.PI * 2 / 3, r = width / 4 + .036
    k.part('soft', body, width / 2 - .078, .016, .113,
      r * Math.cos(t), height - .34, -r * Math.sin(t), .123, t)
  }
  return k.finish()
}

export const curtains: Generator = ({ width: w, height: h }, m) => {
  const k = kit()
  k.part('drum', m.metal, .028, w, .028, 0, h, 0, 0, 0, Math.PI / 2)
  const n = Math.ceil(w * 4)
  for (const s of sides) {
    for (let i = 0; i < n; i++) {
      const x = s * (w * .49 - (i + .5) * w * .23 / n)
      k.part('drum', i === n - 1 ? m.accent : m.cloth, w * .31 / n, h - .05, .103,
        x, h / 2 - .005, i % 2 ? -.023 : .023)
      k.part('ring', m.metal, .044, .041, .075, x, h - .022, 0, 0, 0, Math.PI / 2)
    }
  }
  return k.finish()
}

export const plant: Generator = ({ width: w, height: h }, m) => {
  const k = kit()
  k.part('taper', m.economy ? m.accent : m.white, w * .592, .32, w * .592, 0, .16, 0)
  k.part('drum', m.dark, w * .536, .008, w * .536, 0, .322, 0)
  k.part('ring', m.metal, w * .598, .149, w * .598, 0, .314, 0)
  for (let i = 0; i < 15; i++) {
    const a = i * 2.4, u = i / 15, y = .34 + (h - .485) * (.26 + .74 * u)
    const r = w * (.259 - .18 * u)
    k.part('drum', m.leaf, .009, y - .32, .009, r * .46 * Math.cos(a), (y + .32) / 2,
      -r * .46 * Math.sin(a), 0, a, -r / (y - .32) * .83)
    k.part('ball', m.leaf, w * .451, .028, w * .159, r * Math.cos(a), y,
      -r * Math.sin(a), 0, a, .32 + u)
  }
  return k.finish()
}

export const rug: Generator = ({ width: w, depth: d }, m) => {
  const k = kit()
  k.box(m.accent, w, .006, d, 0, .003, 0)
  k.box(m.cotton, w - .073, .002, d - .073, 0, .007, 0)
  k.panel(m.print, w - .109, .002, d - .109, 0, .009, 0)
  for (const s of sides) for (let i = 0; i < 38; i++) {
    k.box(m.cotton, .015, .004, .061, w * ((i + .5) / 38 - .5), .002, s * (d / 2 - .0305))
  }
  return k.finish()
}
