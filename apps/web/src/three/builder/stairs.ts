import {
  Box2, Box3, CatmullRomCurve3, CylinderGeometry, ExtrudeGeometry, Group, Matrix4,
  Shape, ShapeUtils, TubeGeometry, Vector2, Vector3,
} from 'three'
import type { Materials } from '../materials.ts'
import { structurePart } from '../parts/structure/index.ts'
import { Kit, pose } from '../parts/structure/kit.ts'
import type { PlanJSON } from '../planjson.ts'
import { section } from './section.ts'

type Stair = NonNullable<PlanJSON['stairs']>[number]

// Use the largest sampled inscribed circle. A bounding box alone would let
// the rail protrude through a diagonal wall or a recess in a stairwell.
function stairCircle(points: Vector2[], bounds: Box2) {
  let radius = 0
  const center = new Vector2()
  const edges = points.map((a, i) => {
    const b = points[(i + 1) % points.length]
    return { a, b, edge: b.clone().sub(a) }
  })
  const delta = new Vector2()
  function consider(p: Vector2) {
    let inside = false, distance = Infinity
    for (const { a, b, edge } of edges) {
      if (!edge.lengthSq()) continue
      if ((a.y > p.y) !== (b.y > p.y) && p.x < a.x + (p.y - a.y) * edge.x / edge.y) inside = !inside
      delta.subVectors(p, a)
      const t = Math.min(1, Math.max(0, delta.dot(edge) / edge.lengthSq()))
      distance = Math.min(distance, delta.addScaledVector(edge, -t).length())
    }
    if (inside && distance > radius) {
      center.copy(p)
      radius = distance
    }
  }
  consider(bounds.getCenter(new Vector2()))
  const stride = bounds.getSize(new Vector2()).multiplyScalar(1 / 20)
  for (let i = 1; i < 20; i++) for (let j = 1; j < 20; j++) {
    consider(new Vector2(i, j).multiply(stride).add(bounds.min))
  }
  // Triangle centroids supply interior points even for narrow, angled outlines.
  if (!radius) for (const [a, b, c] of ShapeUtils.triangulateShape(points, [])) {
    consider(points[a].clone().add(points[b]).add(points[c]).multiplyScalar(1 / 3))
  }
  return { center, radius }
}

function spiral(id: string, center: Vector2, radius: number, angle: number, rise: number, cut: number, m: Materials) {
  const kit = new Kit(id, m.style, m.structure)
  kit.group.position.set(center.x, 0, center.y)
  const count = Math.ceil(rise / 0.175)
  const step = rise / count
  const pitch = 2 * Math.PI / Math.max(14, Math.round(2 * Math.PI * radius * 0.7 / 0.27))
  const pole = Math.min(0.065, radius * 0.12)
  const rail = radius * 0.93
  const hand = 0.95
  const tread = new Shape()
  tread.absarc(0, 0, radius * 0.96, -pitch / 2, pitch / 2, false)
  tread.absarc(0, 0, pole, pitch / 2, -pitch / 2, true)
  tread.closePath()
  const slab = new ExtrudeGeometry(tread, { depth: 0.04, bevelEnabled: false, curveSegments: 5 })
    .rotateX(-Math.PI / 2)
  const steps: Matrix4[] = [], posts: Matrix4[] = []
  const path: Vector3[] = []
  const height = Math.min(cut, rise + hand)
  kit.pin('ms', pole, height, pose(0, height / 2, 0))
  for (let i = 0; i < count; i++) {
    const yaw = angle - Math.PI / 2 + i * pitch
    const y = (i + 1) * step
    if (y - 0.04 >= cut) break
    const thickness = Math.min(0.04, cut - y + 0.04)
    steps.push(pose(0, y - 0.04, 0, -yaw).scale(new Vector3(1, thickness / 0.04, 1)))
    const x = rail * Math.cos(yaw), z = rail * Math.sin(yaw)
    const post = Math.min(hand, cut - y)
    if (post > 0) posts.push(new Matrix4().makeScale(1, post, 1).setPosition(x, y + post / 2, z))
    if (y + hand <= cut) path.push(new Vector3(x, y + hand, z))
  }
  kit.repeat('stone', slab, steps)
  kit.repeat('ms', new CylinderGeometry(0.012, 0.012, 1, 10), posts)
  if (path.length > 1) {
    const curve = new CatmullRomCurve3(path)
    kit.solid('ms', new TubeGeometry(curve, path.length * 5, 0.023, 10, false))
  }
  const group = kit.finish()
  section(group, cut)
  return group
}

export function stairAssembly(stair: Stair, rise: number, cut: number, m: Materials) {
  const points = stair.polygon.map(p => new Vector2(p.x, p.y))
  const bounds = new Box2().setFromPoints(points)
  const size = bounds.getSize(new Vector2())
  const direction = stair.up_direction
  const angle = direction ? Math.atan2(direction.y, direction.x) : size.x >= size.y ? 0 : Math.PI / 2
  if (stair.type === 'spiral') {
    const { center, radius } = stairCircle(points, bounds)
    if (radius > 0) return spiral(stair.id, center, radius, angle, rise, cut, m)
    return
  }
  const kind = stair.type === 'u_shaped' ? 'dogleg' : stair.type
  const part = structurePart('stair.' + kind + '.' + m.style)
  const origin = new Vector2()
  bounds.setFromPoints(points.map(p => p.rotateAround(origin, -angle)))
  bounds.getSize(size)
  if (!size.x || !size.y) return
  const { min, max } = part.params.height
  const height = Math.min(max!, Math.max(min!, rise))
  const unit = part.generate({ height }, m.structure)
  // The catalog origin is the first riser. Fit the whole flight, including
  // the nosings and return, in the oriented plan envelope.
  const box = new Box3().setFromObject(unit)
  const extent = box.getSize(new Vector3())
  if (!(extent.x > 0 && extent.z > 0)) return
  const group = new Group()
  group.name = stair.id
  group.userData.catalogId = part.id
  unit.scale.set(size.x / extent.x, rise / height, size.y / extent.z)
  unit.position.set(bounds.min.x - box.min.x * unit.scale.x, 0, bounds.min.y - box.min.z * unit.scale.z)
  group.add(unit)
  group.rotation.y = -angle
  section(group, cut)
  return group
}
