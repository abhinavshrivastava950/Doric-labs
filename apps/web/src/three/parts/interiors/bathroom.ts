import { LatheGeometry, Vector2 } from 'three'
import { kit, quarter, sides, type Generator, type Kit, type Materials } from './kit.ts'
import { tap } from './kitchen.ts'

// Revolve an open ceramic bowl, with a rolled lip and a recessed inner surface.
function bowl(k: Kit, m: Materials, w: number, h: number, d: number, top: number, z: number) {
  const points = [[0, 0], [.28, 0], [.39, .25], [.49, .75], [.5, .96], [.48, 1],
    [.44, 1], [.42, .92], [.37, .56], [.25, .3], [.07, .22], [0, .22]]
  const geo = new LatheGeometry(points.map(([x, y]) => new Vector2(x * w, y * h)), 32)
  geo.scale(1, 1, d / w)
  k.mesh(geo, m.white, 0, top - h, z)
  k.part('drum', m.steel, .05, .004, .05, 0, top - h * .78, z)
}

export function wc(kind: 'hung' | 'floor' | 'indian'): Generator {
  return ({ width: w, depth: d }, m) => {
    const k = kit()
    if (kind === 'indian') {
      k.part('soft', m.white, w, .035, d, 0, .0175, 0)
      k.part('ball', m.mirror, w * .46, .02, d * .77, 0, .034, 0)
      k.part('ring', m.white, w * .55, .24, d * .84, 0, .046, 0)
      k.part('drum', m.dark, .115, .012, .115, 0, .044, -d * .22)
      for (const s of sides) for (let i = -6; i <= 6; i++) {
        k.box(m.white, w * .18, .014, .014, s * w * .37, .041, i * .025)
      }
      k.part('drum', m.steel, .032, 1.1, .032, 0, .56, -d / 2 + .04)
      k.part('soft', m.white, .36, .28, .135, 0, 1.19, -d / 2 + .0675)
    } else {
      const hung = kind === 'hung'
      const z = d / 2 - .24
      k.part('soft', m.white, w * .79, .253, d - .21, 0, .273, -.105)
      bowl(k, m, w, .26, .48, .409, z)
      k.part('ring', m.white, w, .28, .48, 0, .427, z)
      if (hung) {
        k.box(m.steel, .22, .145, .014, 0, .985, -d / 2 + .007)
        for (const s of sides) k.part('drum', m.dark, .052, .01, .052, s * .047, 1, -d / 2 + .016, quarter)
      } else {
        k.part('soft', m.white, .25, .27, .39, 0, .135, .044)
        k.part('soft', m.white, w * .95, .412, .176, 0, .593, -d / 2 + .088)
        k.part('drum', m.steel, .048, .008, .048, 0, .8, -d / 2 + .084)
      }
    }
    return k.finish()
  }
}

export const basin: Generator = ({ width: w, depth: d }, m) => {
  const k = kit()
  if (m.economy) k.part('taper', m.white, .19, .73, .215, 0, .365, .028)
  else {
    k.part('soft', m.cabinet, w - .024, .51, d - .02, 0, .433, -.01)
    k.box(m.wood, w, .035, d, 0, .69, 0)
    k.box(m.metal, w - .05, .018, .02, 0, .48, d / 2 - .01)
  }
  bowl(k, m, w * .89, .17, d - .12, .856, .055)
  tap(k, m, 0, .7, -d / 2 + .074, .235)
  for (const frame of [true, false]) {
    const size = frame ? w : w - .045
    k.part(m.classic ? 'drum' : 'soft', frame ? m.metal : m.mirror, size, .02,
      frame ? .75 : .705, 0, 1.49, -d / 2 + (frame ? .01 : .03), quarter)
  }
  return k.finish()
}

export const shower: Generator = ({ width: w, depth: d, slope }, m) => {
  const k = kit()
  // One continuous fall to a linear rear trap. Keep the high edge inside the threshold.
  const length = d - .09
  const tray = k.panel(m.finish('antiSkid'), w, .016, length * Math.sqrt(1 + slope ** 2),
    0, .011 + slope * length / 2, .04)
  tray.rotation.x = -Math.atan(slope)
  k.box(m.steel, w, .018, .085, 0, .009, -d / 2 + .0425)
  for (let i = 0; i < 3; i++) k.box(m.dark, w - .08, .003, .009, 0, .018, -d / 2 + .02 + i * .022)
  k.part('drum', m.steel, .023, 1.13, .023, 0, 1.561, -d / 2 + .052)
  k.part('drum', m.steel, .024, .334, .024, 0, 2.12, -d / 2 + .204, quarter)
  k.part('drum', m.steel, .209, .03, .209, 0, 2.101, -d / 2 + .365)
  k.part('drum', m.steel, .066, .26, .066, 0, 1, -d / 2 + .06, 0, 0, quarter)
  if (!m.economy) {
    k.box(m.glass, .01, 2.02, d, w / 2 - .009, 1.01, 0)
    for (const s of sides) k.box(m.metal, .02, 2.02, .018, w / 2 - .01, 1.01, s * (d / 2 - .009))
  }
  return k.finish()
}

export const geyser: Generator = ({ width, height }, m) => {
  const k = kit()
  k.part('drum', m.white, width, .51, width, 0, height, 0)
  k.part('drum', m.cabinet, width, .063, width, 0, height - .23, 0)
  k.part('drum', m.dark, .058, .02, .058, 0, height - .08, width / 2, quarter)
  for (const s of sides) {
    k.part('drum', s < 0 ? m.accent : m.steel, .023, .162, .023, .071 * s, height - .33, 0)
    k.part('drum', m.steel, .024, width / 2, .024, s * .071, height - .41, -width / 4, quarter)
  }
  return k.finish()
}

export const rail: Generator = ({ width: w, height }, m) => {
  const k = kit()
  k.part('drum', m.steel, .018, w, .018, 0, height, .038, 0, 0, quarter)
  for (const s of sides) k.part('drum', m.steel, .024, .096, .024, s * (w / 2 - .014), height, -.007, quarter)
  k.part('soft', m.cloth, .32, .526, .021, 0, height - .25, .044)
  k.box(m.accent, .32, .022, .002, 0, height - .45, .054)
  return k.finish()
}
