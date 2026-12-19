import { kitchenDado } from './finishes.ts'
import { kit, quarter, sides, type Generator, type Kit, type Materials, type Params } from './kit.ts'

function shutters(k: Kit, m: Materials, centre: number, span: number, y: number,
  height: number, z: number, upper: boolean) {
  const count = Math.ceil(span / .6), w = span / count
  for (let i = 0; i < count; i++) {
    const x = centre - span / 2 + w * (i + .5)
    const handleY = y + (upper ? -1 : 1) * (height / 2 - .065)
    const finish = upper && !m.classic ? m.plaster : m.cabinet
    k.box(finish, w - .006, height - .012, .021, x, y, z)
    if (m.classic) k.box(m.wood, w - .078, height - .09, .01, x, y, z + .015)
    if (m.economy || m.classic) {
      k.box(m.metal, .134, .014, .024, x, handleY, z + .027)
    } else {
      k.box(m.dark, w - .006, .018, .003, x, handleY, z + .011)
    }
  }
}

export function tap(k: Kit, m: Materials, x: number, y: number, z: number, h: number) {
  k.part('drum', m.steel, .032, h, .032, x, y + h / 2, z)
  k.part('drum', m.steel, .028, .165, .028, x, y + h, z + .07, quarter)
  k.part('drum', m.steel, .032, .05, .032, x, y + h - .02, z + .14)
  k.box(m.steel, .018, .014, .085, x, y + .07, z - .025)
}

// Local back at z=0. The return starts after the 600 mm worktop, but its
// shallower overheads and dado continue around the corner to the back run.
function run(p: Params, m: Materials, width: number, appliances: boolean, left = 0, right = 0, side = 0) {
  const { counter: h, top, gap, upperDepth } = p
  const k = kit()
  const active = width - left - right, cx = (left - right) / 2
  k.box(m.dark, width - .06, .105, .49, 0, .0525, .26)
  // Panel carcass leaves room for the sink bowl below the stone.
  const baseHeight = h - top - .1
  k.box(m.dark, width, baseHeight, .024, 0, .1 + baseHeight / 2, .525)
  k.box(m.dark, width, baseHeight, .024, 0, .1 + baseHeight / 2, .012)
  k.box(m.dark, width, .024, .537, 0, .112, .2685)
  for (const side of sides) {
    k.box(m.cabinet, .021, baseHeight, .537, side * (width / 2 - .0105), .1 + baseHeight / 2, .2685)
  }
  shutters(k, m, cx, active, (h - top + .1) / 2, h - top - .1, .547, false)
  const granite = m.finish('platform')
  function slab(start: number, end: number, z: number, d: number) {
    k.panel(granite, end - start, top, d, (start + end) / 2, h - top / 2, z)
  }
  const y = h + gap + .33
  function overhead(x: number, span: number) {
    k.box(m.classic ? m.wood : m.trim, span, .66, upperDepth - .021, x, y, (upperDepth - .021) / 2 + .01)
    shutters(k, m, x, span, y, .66, upperDepth, true)
    k.box(m.light, span - .04, .006, .021, x, y - .33, upperDepth - .05)
  }
  if (appliances) {
    const sink = -.49, hob = .49
    slab(-width / 2, sink - .245, .3, .6)
    slab(sink + .245, width / 2, .3, .6)
    slab(sink - .245, sink + .245, .0625, .125)
    slab(sink - .245, sink + .245, .5525, .095)
    // Inset steel well with raised rim and waste.
    k.part('soft', m.steel, .49, .014, .38, sink, h - .177, .315)
    k.part('drum', m.dark, .056, .004, .056, sink, h - .169, .315)
    for (const s of sides) {
      k.box(m.steel, .019, top + .004, .41, sink + s * .245, h - top / 2, .315)
      k.box(m.steel, .49, top + .004, .018, sink, h - top / 2, .315 + s * .19)
      k.box(m.steel, .01, .17, .38, sink + s * .239, h - .091, .315)
      k.box(m.steel, .49, .17, .01, sink, h - .091, .315 + s * .184)
    }
    tap(k, m, sink, h, .073, .27)
    k.part('soft', m.dark, .65, .036, .45, hob, h + .018, .315)
    for (const s of sides) for (const t of sides) {
      const x = hob + s * .18, z = .294 + t * .098
      k.part('ring', m.steel, .143, .17, .143, x, h + .046, z)
      k.part('drum', m.metal, .07, .024, .07, x, h + .046, z)
      k.part('drum', m.steel, .029, .02, .029, hob + s * .06 + t * .023, h + .046, .497)
    }
    const start = -width / 2 + (left ? upperDepth + .06 : 0)
    const end = width / 2 - (right ? upperDepth + .06 : 0)
    for (const s of sides) {
      if (s < 0 ? left : right) {
        k.box(m.classic ? m.wood : m.trim, upperDepth + .06, .66, upperDepth,
          s * (width - upperDepth - .06) / 2, y, upperDepth / 2 + .01)
      }
    }
    overhead((start + hob - .36) / 2, hob - .36 - start)
    if (end > hob + .37) overhead((end + hob + .36) / 2, end - hob - .36)
    k.box(m.steel, .31, .61, .235, hob, h + .99, .13)
    k.part('soft', m.dark, .704, .075, .461, hob, h + .69, .245)
    k.box(m.steel, .7, .025, .45, hob, h + .742, .238)
  } else {
    slab(-width / 2, width / 2, .3, .6)
    const extension = side ? .59 - upperDepth : 0
    overhead(cx - side * extension / 2, active + extension)
  }
  const extra = side ? .59 : 0
  const dado = kitchenDado({ ...p, width: width + extra }, m)
  dado.position.set(-side * extra / 2, 0, .005)
  k.group.add(dado)
  return k.finish()
}

export function kitchen(layout: 'straight' | 'l' | 'u' | 'parallel'): Generator {
  return (p, m) => {
    const { width: w, depth: d } = p
    const k = kit()
    const back = run(p, m, w, true, layout === 'l' || layout === 'u' ? .61 : 0, layout === 'u' ? .61 : 0)
    back.position.z = -d / 2
    k.group.add(back)
    if (layout === 'parallel') {
      const opposite = run(p, m, w, false)
      opposite.rotation.y = Math.PI
      opposite.position.z = d / 2
      k.group.add(opposite)
    }
    if (layout === 'l' || layout === 'u') {
      for (const side of layout === 'l' ? [-1] : sides) {
        const arm = run(p, m, d - .6, false, 0, 0, side)
        arm.rotation.y = -side * quarter
        arm.position.set(side * w / 2, 0, .3)
        k.group.add(arm)
      }
    }
    return k.finish()
  }
}
