import { difference, intersection } from 'polyclip-ts'
import { Group, Mesh, Vector2 } from 'three'
import { interiorEntry, interiorPart, type Materials } from '../parts/interiors/index.ts'
import type { Room } from '../planjson.ts'
import type { Footprint, XY } from './solid.ts'
import type { Run } from './walls.ts'
import { section } from './section.ts'

export function wetRoom(room: Room) {
  return room.type === 'bathroom' || room.type === 'toilet'
}

// Intersect the normalized, inward-facing room edge with its supporting wall.
// Both wall directions and partial runs along a shared wall are possible.
export function roomFaces(polygon: Footprint, runs: Run[]) {
  const faces = []
  for (const ring of polygon.flat()) {
    for (let i = 1; i < ring.length; i++) {
      const start = new Vector2(...ring[i - 1])
      const axis = new Vector2(...ring[i]).sub(start)
      const length = axis.length()
      axis.normalize()
      const normal = new Vector2(-axis.y, axis.x)
      for (const run of runs) {
        const sign = axis.dot(run.direction)
        if (Math.abs(axis.cross(run.direction)) > 0.001) continue
        const delta = run.start.clone().sub(start)
        if (Math.abs(delta.dot(normal) + run.wall.thickness_m / 2) > 0.02) continue
        const origin = delta.dot(axis)
        const end = origin + sign * run.length
        const left = Math.max(0, Math.min(origin, end))
        const right = Math.min(length, Math.max(origin, end))
        if (right - left < 0.001) continue
        const holes = run.holes.map(h => ({
          ...h, a: origin + sign * (sign > 0 ? h.a : h.b), b: origin + sign * (sign > 0 ? h.b : h.a),
        })).filter(h => h.b > left && h.a < right).sort((a, b) => a.a - b.a)
        faces.push({ start, axis, normal, run, left, right, holes, sign })
      }
    }
  }
  return faces
}

type Face = ReturnType<typeof roomFaces>[number]

function place(part: Group, face: Face, center: number, depth: number) {
  const p = face.start.clone().addScaledVector(face.axis, center).addScaledVector(face.normal, depth / 2)
  part.position.set(p.x, 0, p.y)
  part.rotation.y = -Math.atan2(face.axis.y, face.axis.x)
}

export function bathDado(faces: Face[], m: Materials, cut: number) {
  const id = 'wall.bath.' + m.style
  const generate = interiorPart(id)
  const { width: range, depth } = interiorEntry(id).parameters
  const group = new Group()
  group.name = id
  for (const face of faces) {
    const { left, right, holes, run } = face
    const top = Math.min(cut, run.height, 2.1)
    const edges = [left, right, ...holes.flatMap(h => [h.a, h.b]).filter(x => x > left && x < right)]
    edges.sort((a, b) => a - b)
    for (let i = 1; i < edges.length; i++) {
      const a = edges[i - 1], b = edges[i], width = b - a
      if (width < 0.001) continue
      const center = (a + b) / 2
      const blocked = holes.filter(h => h.a < center && center < h.b).sort((x, y) => x.bottom - y.bottom)
      function panel(bottom: number, end: number) {
        if (bottom >= end) return
        const span = Math.min(range.max, Math.max(range.min, width))
        const part = generate({ width: span }, m)
        part.scale.x = width / span
        // Keep grout aligned across strips and retain the top trim only at 2.1 m.
        for (const mesh of part.children) {
          if (!(mesh instanceof Mesh) || mesh.material !== m.finish('bathTile')) continue
          const { position, uv } = mesh.geometry.attributes
          for (let j = 0; j < position.count; j++) {
            const y = position.getY(j) > 0 ? end : bottom
            position.setY(j, y - mesh.position.y)
            uv.setXY(j, a + uv.getX(j) * part.scale.x, y)
          }
        }
        section(part, end)
        place(part, face, center, depth.default)
        group.add(part)
      }
      let y = 0
      for (const hole of blocked) {
        panel(y, Math.min(top, hole.bottom))
        y = Math.max(y, hole.top)
      }
      panel(y, top)
    }
  }
  return group
}

function doorSweeps(faces: Face[]) {
  const sweeps = []
  for (const face of faces) {
    for (const { opening, a, b, bottom } of face.holes) {
      if (opening.type !== 'door' || bottom >= 2.1 ||
          opening.subtype === 'sliding' || opening.subtype === 'pocket') continue
      const side = opening.swing_side === 'left' ? -1 : 1
      if (side * face.sign < 0) continue
      // Bound the full 90-degree sweep from either jamb, including the handles.
      const paired = opening.subtype === 'double' || opening.subtype === 'french'
      const reach = opening.width_m / (paired ? 2 : 1) + 0.08
      const p = face.start.clone().addScaledVector(face.axis, a - 0.08)
      const q = face.start.clone().addScaledVector(face.axis, b + 0.08)
      sweeps.push({ face, corners: [p, q, q.clone().addScaledVector(face.normal, reach),
        p.clone().addScaledVector(face.normal, reach)] })
    }
  }
  return sweeps
}

export function kitchen(faces: Face[], polygon: Footprint, m: Materials, cut: number) {
  const id = 'kitchen.straight.' + m.style
  const { parameters, clearance } = interiorEntry(id)
  const depth = parameters.depth.default
  const sweeps = doorSweeps(faces)
  let best: { face: Face, center: number, width: number } | undefined
  for (const face of faces) {
    const { left, right, holes, run, start, axis, normal } = face
    if (run.height < 2.1) continue
    function candidate(a: number, b: number) {
      const width = Math.min(parameters.width.max, b - a)
      if (width < parameters.width.min || (best && width <= best.width)) return
      const center = (a + b) / 2
      const point = (s: number, d: number): XY => {
        const p = start.clone().addScaledVector(axis, s).addScaledVector(normal, d)
        return [p.x, p.y]
      }
      const x = center - width / 2, y = center + width / 2, front = depth + clearance.front
      const footprint = [[point(x, 0.001), point(y, 0.001), point(y, front), point(x, front)]]
      if (!difference(footprint, polygon).length) best = { face, center, width }
    }
    const blocked = holes.map(({ a, b }) => ({ a, b }))
    for (const sweep of sweeps) {
      if (sweep.face === face) continue
      const corners = sweep.corners.map(p => {
        const delta = p.clone().sub(start)
        return [delta.dot(axis), delta.dot(normal)] as XY
      })
      const overlap = intersection([corners], [[[left, 0], [right, 0], [right, depth], [left, depth]]])
      const xs = overlap.flat(2).map(([x]) => x)
      if (xs.length) blocked.push({ a: Math.min(...xs), b: Math.max(...xs) })
    }
    let cursor = left + 0.05
    for (const { a, b } of blocked.sort((a, b) => a.a - b.a)) {
      candidate(cursor, a - 0.05)
      cursor = Math.max(cursor, b + 0.05)
    }
    candidate(cursor, right - 0.05)
  }
  if (!best) return
  const part = interiorPart(id, 'kitchen')({ width: best.width }, m)
  section(part, cut)
  place(part, best.face, best.center, depth)
  return part
}
