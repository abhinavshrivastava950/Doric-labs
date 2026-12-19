import { Group } from 'three'
import { defaultFloor } from '../three/presets/index.ts'
import { interiorPart, type RoomType, type Materials, type Params } from '../three/parts/interiors/index.ts'
import { kit, quarter, sides } from '../three/parts/interiors/kit.ts'

export const rooms: Record<RoomType, [number, number]> = {
  bedroom: [4.6, 4.1], living: [4.7, 4.4], kitchen: [3.6, 3.1], dining: [5.1, 4.1],
  bathroom: [2.9, 2.32], toilet: [1.8, 1.85], pooja: [2.25, 2.2], study: [3.4, 3.2],
  hall: [4.5, 4.2], great_room: [8.4, 4.6], foyer: [2.7, 2.4], hallway: [3.7, 1.85],
  closet: [2.85, 2.3], utility: [2.8, 2.15], laundry: [2.5, 2], balcony: [3.4, 2.1],
  staircase: [3.1, 4.5], garage: [3.6, 6.7], other: [3.3, 3.2],
}

// Review vignettes only. The assembler will derive positions from PlanJSON in Phase C.
export function sampleRoom(type: RoomType, m: Materials) {
  const [width, depth] = rooms[type], w = width / 2, d = depth / 2
  const room = new Group()
  room.name = type
  const k = kit()
  function add(key: string, x = 0, z = 0, angle = 0, params: Params = {}) {
    const item = interiorPart(key + '.' + m.style, type)(params, m)
    item.position.set(x, 0, z)
    item.rotation.y = angle
    room.add(item)
    return item
  }
  add('floor.' + defaultFloor(type, m.style), 0, 0, 0, { width, depth })
  k.box(m.trim, width + .105, .105, depth + .105, -.0525, -.078, -.0525)
  const wet = type === 'bathroom' || type === 'toilet'
  const window = ['living', 'study', 'great_room', 'hall', 'bedroom', 'dining'].includes(type)
  const balcony = type === 'balcony'
  const height = balcony ? 1.12 : 2.85
  k.box(m.wall, width + .1, height, .1, -.05, height / 2, -d - .05)
  if (window) {
    const z = type === 'bedroom' ? -1.09 : 0
    const a = 1.5
    k.box(m.wall, .1, .9, depth, -w - .05, .45, 0)
    k.box(m.wall, .1, .75, depth, -w - .05, 2.475, 0)
    for (const s of sides) {
      const span = d - a / 2 - s * z
      k.box(m.wall, .1, 1.2, span, -w - .05, 1.5, s * (d - span / 2))
      k.box(m.frame, .089, .048, a, -w - .04, 1.5 + s * .576, z)
      k.box(m.frame, .089, 1.2, .044, -w - .04, 1.5, z + s * .728)
    }
    k.box(m.frame, .074, 1.2, .041, -w - .04, 1.5, z)
    k.box(m.glass, .01, 1.17, a, -w - .05, 1.5, z)
    add('decor.curtains', -w + .08, z, quarter)
  } else {
    k.box(m.wall, .1, height, depth, -w - .05, height / 2, 0)
  }
  if (type !== 'kitchen') {
    const facing = wet ? 'wall.bath' : 'wall.skirting'
    add(facing, 0, -d + .006, 0, { width })
    add(facing, -w + .006, 0, quarter, { width: depth })
  }
  const plant = (x: number, z: number) => add('decor.plant', x, z)
  function prints(x: number) {
    for (const index of [-1, 0, 1]) {
      const px = x + index * .455
      k.box(m.wood, .397, .54, .031, px, 1.713, -d + .016)
      k.box(m.cotton, .365, .506, .009, px, 1.713, -d + .034)
      const ink = index === 0 ? m.accent : m.cabinet
      k.part('drum', ink, .104, .008, .104, px, 1.713, -d + .041, quarter)
      for (let i = 0; i < 12; i++) {
        const a = i * Math.PI / 6
        k.part('ball', ink, .091, .038, .008, px + .102 * Math.cos(a),
          1.713 + .102 * Math.sin(a), -d + .041, 0, 0, a)
      }
    }
  }
  const wardrobe = (x: number, size: number) => add('furniture.wardrobe', x, -d + .32, 0, { width: size })
  switch (type) {
    case 'bedroom':
      prints(.26)
      add('furniture.bed.queen', .26, -d + 1)
      for (const s of sides) add('furniture.side', .26 + s * 1.62, -d + .245)
      add('furniture.wardrobe', -w + .32, .52, quarter, { width: 1.29 })
      add('furniture.dressing', -w + .23, 1.594, quarter)
      add('decor.rug', .26, .35, 0, { width: 2.43, depth: 1.15 })
      add('decor.fan', .26, .14)
      break
    case 'hall': case 'living': case 'great_room': {
      const x = type === 'great_room' ? -1.97 : 0
      prints(x)
      const diwan = type === 'hall' || m.classic
      add(diwan ? 'furniture.diwan' : 'furniture.sofa', x, -d + (diwan ? .44 : .47))
      add('furniture.centre', x, .055)
      add('furniture.tv', x, d - .215, Math.PI)
      add('decor.rug', x, -.24, 0, { width: 2.49, depth: 1.84 })
      add('decor.fan', x)
      plant(-w + .435, -d + .43)
      if (type === 'great_room') add('furniture.dining.4', 2, 0)
      else add('furniture.pooja.wall', w - .608, -d + .23)
      break
    }
    case 'kitchen':
      add(m.economy ? 'kitchen.straight' : 'kitchen.l', 0, -d + (m.economy ? .3 : 1.2), 0, { width })
      break
    case 'dining':
      add(m.economy ? 'furniture.dining.4' : 'furniture.dining.6')
      add('decor.fan')
      break
    case 'bathroom': case 'toilet': {
      const wc = m.economy ? 'indian' : m.classic ? 'floor' : 'hung'
      add('bath.' + wc, -w + .433, -d + .37)
      add('bath.basin', -w + 1.276, -d + .26)
      if (type === 'bathroom') {
        add('bath.shower', w - .503, -d + .518)
        add('bath.geyser', -.96, -d + .21)
        add('bath.rail', -w + .076, .53, quarter)
      }
      break
    }
    case 'pooja':
      add(m.economy ? 'furniture.pooja.wall' : 'furniture.pooja.floor', 0, -d + .23)
      add('decor.rug', 0, .32, 0, { width: 1.06, depth: .8 })
      for (const s of sides) plant(.787 * s, -.728)
      break
    case 'closet':
      wardrobe(-.475, 1.73)
      add('furniture.dressing', .87, -d + .236)
      break
    case 'study': case 'other':
      add('furniture.study', -.161, -d + .335)
      add('decor.rug', 0, 0)
      plant(w - .45, -d + .43)
      break
    case 'balcony':
      add('furniture.diwan', -.24, -d + .44)
      plant(w - .39, -.632)
      break
    case 'staircase':
      // Context for the landing finish, not a structural stair part.
      for (let i = 0; i < 9; i++) {
        const h = (i + 1) / 6
        k.panel(m.finish('kota'), 1.1, h, .275, -w + .58, h / 2, .295 - .275 * i)
      }
      plant(w - .4, -d + .4)
      break
    case 'utility': case 'laundry': case 'garage':
      wardrobe(type === 'garage' ? 0 : -.49, type === 'garage' ? 2.8 : 1.26)
      if (type !== 'garage') {
        k.part('soft', m.white, .627, .89, .602, w - .498, .445, -d + .346)
        k.part('drum', m.dark, .402, .079, .402, w - .498, .428, -d + .647, quarter)
        k.part('drum', m.mirror, .319, .081, .319, w - .498, .428, -d + .648, quarter)
        k.box(m.frame, .524, .091, .016, w - .498, .784, -d + .65)
      }
      break
    case 'foyer': case 'hallway':
      add('decor.rug', 0, .24, 0, { width: width - .82, depth: .77 })
      plant(-w + .37, -d + .38)
      break
  }
  room.add(k.finish())
  return room
}
