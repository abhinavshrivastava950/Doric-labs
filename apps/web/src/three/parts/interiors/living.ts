import { legs, rosette } from './bedroom.ts'
import { kit, quarter, sides, type Generator } from './kit.ts'

export function seating(diwan: boolean): Generator {
  return ({ width: w, depth: d }, m) => {
    const k = kit(), n = w > 1.65 ? 3 : 2
    legs(k, m, w, .186, d)
    k.part('soft', diwan ? m.wood : m.cloth, w, .212, d - .016, 0, .24, -.008)
    if (diwan) {
      k.part('soft', m.cloth, w - .128, .154, d - .035, 0, .416, .006)
      for (const s of sides) {
        k.box(m.wood, .064, .331, d, s * (w / 2 - .032), .477, 0)
        k.part('drum', m.accent, .227, d - .062, .227, s * (w / 2 - .193), .603, 0, quarter)
        k.part('drum', m.metal, .075, .01, .075, s * (w / 2 - .193), .603, d / 2 - .03, quarter)
      }
      if (m.classic) for (let i = -4; i <= 4; i++) rosette(k, m, i * w / 10, .243, d / 2 - .016, .068)
    } else {
      const span = (w - .302) / n
      k.part('soft', m.cloth, w, .584, .143, 0, .551, -d / 2 + .072)
      for (const s of sides) k.part('soft', m.cloth, .148, .411, d, s * (w / 2 - .074), .443, 0)
      for (let i = 0; i < n; i++) {
        const x = span * (i - (n - 1) / 2)
        k.part('soft', m.cloth, span - .009, .157, d - .156, x, .409, .076)
        k.part('soft', m.cloth, span - .009, .44, .167, x, .676, -d / 2 + .218, -.12)
      }
    }
    for (const s of sides) {
      k.part('soft', s > 0 ? m.accent : m.cotton, .35, .351, .159, s * (w / 2 - .519),
        .666, diwan ? -.202 : -.016, -.22, 0, s * .17)
    }
    return k.finish()
  }
}

export const centreTable: Generator = ({ width: w, depth: d }, m) => {
  const k = kit()
  if (!m.economy && !m.classic) {
    for (const s of sides) k.part('drum', m.wood, .282, .355, .282, s * w * .235, .1775, 0)
    k.part('drum', m.white, w, .046, d, 0, .378, 0)
  } else {
    legs(k, m, w, .372, d)
    k.box(m.wood, w, .04, d, 0, .38, 0)
    k.box(m.wood, w - .082, .028, d - .082, 0, .151, 0)
  }
  k.box(m.accent, .27, .027, .194, -.132, .415, 0, 0, .12)
  k.box(m.cotton, .223, .019, .175, -.147, .439, 0, 0, -.15)
  k.part('taper', m.metal, .234, .06, .234, .167, .43, 0)
  return k.finish()
}

export const tv: Generator = ({ width: w, depth: d }, m) => {
  const k = kit()
  legs(k, m, w, .133, d)
  k.box(m.wood, w, .344, d - .018, 0, .303, -.009)
  for (const s of sides) k.box(m.cabinet, w * .325, .303, .016, s * w / 3, .303, d / 2 - .01)
  k.box(m.dark, w * .304, .135, .013, 0, .342, d / 2 - .01)
  k.part('soft', m.dark, 1.23, .726, .051, 0, 1.138, -d / 2 + .026)
  k.box(m.dark, 1.198, .677, .005, 0, 1.142, -d / 2 + .054)
  return k.finish()
}

export const study: Generator = ({ width: w, depth: d }, m) => {
  const k = kit()
  legs(k, m, w, .724, d)
  k.box(m.wood, w, .036, d, 0, .732, 0)
  for (let i = 0; i < 3; i++) {
    k.box(m.cabinet, .32, .182, d - .145, w / 2 - .23, .246 + i * .19, 0)
    k.box(m.metal, .12, .015, .018, w / 2 - .23, .265 + i * .19, d / 2 - .067)
  }
  k.box(m.steel, .361, .013, .235, -.098, .757, .05)
  k.box(m.dark, .361, .234, .012, -.098, .877, -.09, -.17)
  for (let i = 0; i < 6; i++) k.box(i % 2 ? m.accent : m.cloth, .039, .224 + i * .012, .168,
    w / 2 - .103 - i * .043, .862 + i * .006, -d / 2 + .11)
  return k.finish()
}

export function dining(seats: 4 | 6): Generator {
  return ({ width: w, depth: d }, m) => {
    const k = kit()
    legs(k, m, w, .725, d)
    k.part('soft', m.wood, w, .045, d, 0, .7275, 0)
    k.panel(m.print, .282, .004, d, 0, .752, 0)
    function place(x: number, z: number, dx: number, dz: number) {
      const px = x + dx * .576, pz = z + dz * .576
      legs(k, m, .43, .438, .43, px, pz)
      k.part('soft', m.cloth, .44, .066, .44, px, .448, pz)
      for (const s of sides) k.box(m.wood, .036, .52, .036,
        px + dx * .2 + dz * s * .191, .686, pz + dz * .2 + dx * s * .191)
      k.part('soft', m.wood, dx ? .032 : .42, .234, dz ? .032 : .42,
        px + dx * .2, .835, pz + dz * .2)
      k.part('drum', m.white, .256, .014, .256, x, .759, z)
      k.part('ring', m.metal, .212, .056, .212, x, .766, z)
      k.part('taper', m.steel, .071, .115, .071, x + dz * .176, .808, z + dx * .176)
    }
    for (const s of sides) {
      for (const t of sides) place(t * w * .239, s * (d / 2 - .21), 0, s)
      if (seats === 6) place(s * (w / 2 - .21), 0, s, 0)
    }
    return k.finish()
  }
}
