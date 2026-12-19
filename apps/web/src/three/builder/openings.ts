import { Group, type Matrix4 } from 'three'
import type { Materials } from '../materials.ts'
import { structurePart } from '../parts/structure/index.ts'
import { door as generateDoor } from '../parts/structure/doors.ts'
import { Kit, Parameters, type Slot, type Values } from '../parts/structure/kit.ts'
import type { Opening } from '../planjson.ts'
import { section } from './section.ts'
import type { Run } from './walls.ts'

function nearest(values: number[], target: number) {
  return values.reduce((a, b) => Math.abs(a - target) <= Math.abs(b - target) ? a : b)
}

function glazing(o: Opening, m: Materials) {
  const vent = o.subtype === 'ventilator'
  const sliding = o.subtype === 'sliding'
  const kind = vent ? 'ventilator.louvred' : sliding
    ? o.width_m > 1.5 ? 'window.sliding3' : 'window.sliding2'
    : 'window.casement'
  const part = structurePart(kind + '.' + m.style)
  // The louvred unit supports two paired sizes, not their Cartesian product.
  const width = vent ? nearest([0.6, 0.9], o.width_m) : nearest([1.2, 1.5, 1.8], o.width_m)
  const height = vent ? (width === 0.6 ? 0.6 : 0.45) : nearest([0.9, 1.2], o.height_m)
  const fixed = o.subtype === 'fixed'
  const group = part.generate(fixed ? { width, height, pattern: 'none' } : { width, height }, m.structure)
  if (fixed) {
    // Fixed glazing uses the closed frame without handles and a fixed MS grill.
    const hardware = group.children.filter(c => ['brass', 'ms', 'stainless'].includes(c.name))
    group.remove(...hardware)
    const grill = structurePart('grill.' + part.params.pattern.default + '.' + m.style)
    const bars = grill.generate({ width, height, openable: false }, m.structure)
    bars.position.z = 0.09
    group.add(bars)
  }
  group.scale.set(o.width_m / width, o.height_m / height, 1)
  return group
}

// The catalog places fixed frame members in wall space and shutter details
// in pivot space. Keep the hinge jamb of each half and span both with one head.
class PairedDoorKit extends Kit {
  private hinge: number
  private width: number

  constructor(part: ReturnType<typeof structurePart>, m: Materials, params: Parameters) {
    super(part.id, m.style, m.structure)
    this.hinge = params.data.hinge === 'start' ? -1 : 1
    this.width = params.number('width')
    this.group.userData.params = params.data
  }

  override box(slot: Slot, w: number, h: number, d: number, x: number, y: number, z: number, pivot?: Matrix4) {
    if (pivot || x * this.hinge > 0) super.box(slot, w, h, d, x, y, z, pivot)
    else if (x === 0 && this.hinge < 0) super.box(slot, w + this.width, h, d, this.width / 2, y, z)
  }
}

function pairedLeaf(part: ReturnType<typeof structurePart>, m: Materials, values: Values) {
  const defaults = Object.fromEntries(Object.entries(part.params).map(([k, rule]) => [k, rule.default]))
  const params = new Parameters({ ...defaults, ...values })
  const kit = new PairedDoorKit(part, m, params)
  generateDoor(kit, params, part.kind)
  return kit.finish()
}

function door(o: Opening, exterior: boolean, wet: boolean, m: Materials) {
  if (o.subtype === 'sliding' || o.subtype === 'pocket') {
    const part = structurePart('door.balcony.' + m.style)
    const width = Math.min(1.8, Math.max(1.5, o.width_m))
    const group = part.generate({ width, slide: 0.35 }, m.structure)
    group.scale.set(o.width_m / width, o.height_m / 2.1, 1)
    return group
  }

  const main = m.style === 'classic' ? 'door.main.panelled' : 'door.main.solid'
  const part = structurePart((wet ? 'door.bathroom' : exterior ? main : 'door.internal.flush') + '.' + m.style)
  const hinges = o.subtype === 'double' || o.subtype === 'french' ? ['start', 'end'] : [o.hinge ?? 'start']
  const span = o.width_m / hinges.length
  // PlanJSON measures the entire rough opening. The catalog takes clear width
  // inside a pair of 62 mm jambs and packing. Scale X and Z together to preserve swing.
  const { min, max } = part.params.width
  const packing = Number(part.params.packing.default)
  const width = Math.max(min!, Math.min(max!, span - 2 * (0.062 + packing) / hinges.length))
  const group = new Group()
  group.name = part.id
  for (const [i, hinge] of hinges.entries()) {
    const values = {
      width, hinge, swing_side: o.swing_side ?? 'right', angle: 30,
      ...(wet ? { shutter: 'PVC' } : {}),
    }
    const leaf = hinges.length === 2 ? pairedLeaf(part, m, values) : part.generate(values, m.structure)
    const [rough, height] = leaf.userData.door.opening as [number, number]
    const scale = o.width_m / (rough + (hinges.length - 1) * width)
    leaf.scale.set(scale, o.height_m / height, scale)
    leaf.position.x = (i - (hinges.length - 1) / 2) * width * scale
    group.add(leaf)
  }
  return group
}

export function addOpenings(floor: Group, runs: Run[], wet: Set<Opening>, m: Materials, cut: number) {
  const cache = new Map<string, Group>()
  for (const { wall, start, direction, holes, height } of runs) {
    for (const { opening: o, bottom } of holes) {
      const limit = Math.min(cut, height) - bottom
      if (limit <= 0) continue
      const key = [o.type, o.subtype, o.width_m, o.height_m, o.hinge, o.swing_side,
        wall.kind, wet.has(o), limit].join('/')
      let unit = cache.get(key)
      if (unit) {
        unit = unit.clone()
      } else {
        // Plain openings retain the plastered reveal of the joined wall.
        unit = o.type === 'door' ? door(o, wall.kind === 'exterior', wet.has(o), m)
          : o.type === 'window' ? glazing(o, m) : new Group()
        unit.userData.catalogId = unit.name || 'wall.emulsion.' + m.style
        if (limit < o.height_m) section(unit, limit)
        cache.set(key, unit)
      }
      const center = start.clone().addScaledVector(direction, o.position_m)
      unit.name = o.id
      unit.position.set(center.x, bottom, center.y)
      unit.rotation.y = -Math.atan2(direction.y, direction.x)
      floor.add(unit)
    }
  }
}
