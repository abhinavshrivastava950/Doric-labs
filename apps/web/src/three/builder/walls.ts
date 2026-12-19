import { difference, intersection, union } from 'polyclip-ts'
import { Vector2 } from 'three'
import type { Level, Opening, Wall } from '../planjson.ts'
import { structurePart } from '../parts/structure/index.ts'
import { interiorEntry } from '../parts/interiors/index.ts'
import type { Style } from '../presets/index.ts'
import type { Materials } from '../materials.ts'
import { Solid, type Footprint, type XY } from './solid.ts'

export function sill(opening: Opening, height: number) {
  const preferred = opening.subtype === 'ventilator' ? 2.1 - opening.height_m : 0.9
  return opening.sill_m ?? (opening.type === 'window' ? Math.max(0, Math.min(preferred, height - opening.height_m)) : 0)
}

export function wallRun(wall: Wall, level: Level, openings: Opening[]) {
  const start = new Vector2(wall.start.x, wall.start.y)
  const end = new Vector2(wall.end.x, wall.end.y)
  const direction = end.clone().sub(start)
  const length = direction.length()
  direction.normalize()
  const height = wall.height_m ?? level.height_m
  const holes = openings.filter(o => o.wall_id === wall.id).map(o => ({
    opening: o, bottom: sill(o, height), top: sill(o, height) + o.height_m,
    a: o.position_m - o.width_m / 2, b: o.position_m + o.width_m / 2,
  })).sort((a, b) => a.a - b.a)
  return { wall, start, end, length, direction, height, holes }
}

export type Run = ReturnType<typeof wallRun>
type End = { direction: Vector2; radius: number; point: Vector2 }

// Snap independent calculations of the same join to a micrometre.
function xy(p: Vector2): XY {
  return [Math.round(p.x * 1e6) / 1e6, Math.round(p.y * 1e6) / 1e6]
}

function offset(p: Vector2, direction: Vector2, distance: number) {
  return new Vector2(p.x - direction.y * distance, p.y + direction.x * distance)
}

// Rectangles already overlap at T and cross junctions. At shared ends
// intersect the two outside face lines to complete the missing corner.
function corner(a: End, b: End): XY[] | undefined {
  const cross = a.direction.cross(b.direction)
  if (Math.abs(cross) < 1e-8) return
  const sign = Math.sign(cross)
  const p = offset(a.point, a.direction, -sign * a.radius)
  const q = offset(b.point, b.direction, sign * b.radius)
  const distance = q.clone().sub(p).cross(b.direction) / cross
  const tip = p.clone().addScaledVector(a.direction, distance)
  const ring = [xy(a.point), xy(p)]
  // Bevel very acute corners instead of producing long spikes.
  if (tip.distanceTo(a.point) <= 4 * Math.max(a.radius, b.radius)) ring.push(xy(tip))
  ring.push(xy(q))
  return ring
}

function footprint(runs: Run[], y: number, padding = 0, plaster?: (run: Run) => number): Footprint {
  const pieces: Footprint = []
  const ends = new Map<string, End[]>()
  function join(end: End) {
    const key = xy(end.point).join(',')
    const neighbors = ends.get(key) ?? []
    for (const other of neighbors) {
      const patch = corner(end, other)
      if (patch) pieces.push([patch])
    }
    neighbors.push(end)
    ends.set(key, neighbors)
  }

  for (const run of runs) {
    const { direction, length, height, start, end } = run
    if (y >= height) continue
    const radius = run.wall.thickness_m / 2 + padding - (plaster?.(run) ?? 0)
    if (radius <= 0) continue
    function segment(a: number, b: number) {
      if (b - a < 1e-6) return
      const p = start.clone().addScaledVector(direction, a)
      const q = start.clone().addScaledVector(direction, b)
      pieces.push([[
        xy(offset(p, direction, radius)), xy(offset(p, direction, -radius)),
        xy(offset(q, direction, -radius)), xy(offset(q, direction, radius)),
      ]])
      if (a === 0) join({ point: start, direction, radius })
      if (b === length) join({ point: end, direction: direction.clone().negate(), radius })
    }
    let cursor = 0
    for (const hole of run.holes) {
      if (y < hole.bottom || y >= hole.top) continue
      segment(cursor, hole.a)
      cursor = Math.max(cursor, hole.b)
    }
    segment(cursor, length)
  }
  return pieces.length ? union(pieces) : []
}

// Both static sections and live clipping need the same inset masonry face.
export function sectionFaces(runs: Run[], y: number, style: Style, cap = footprint(runs, y)) {
  const inner = interiorEntry('wall.emulsion.' + style).parameters.depth.default
  const outer = Number(structurePart('wall.external.' + style).params.plaster.default)
  const masonry = footprint(runs, y, 0, run =>
    run.wall.kind === 'exterior' ? (inner + outer) / 2 : inner)
  return { core: intersection(cap, masonry), plaster: difference(cap, masonry) }
}

export function buildWalls(runs: Run[], rooms: Footprint, cut: number, inside: Map<Run, number>, m: Materials) {
  const externalPart = structurePart('wall.external.' + m.style)
  const partition = structurePart('wall.partition.' + m.style)
  const core = new Solid()
  const heights = new Set([0])
  for (const run of runs) {
    heights.add(Math.min(cut, run.height))
    for (const hole of run.holes) {
      if (hole.bottom < cut) heights.add(hole.bottom)
      if (hole.top < cut) heights.add(hole.top)
    }
  }

  const walls = new Solid()
  const exterior = new Solid()
  const external = runs.filter(r => r.wall.kind === 'exterior')
  function plaster([x, z]: XY, [u, v]: XY) {
    for (const run of external) {
      const { direction, start, length, wall } = run
      const sign = inside.get(run)
      if (Math.abs(direction.x * (v - z) - direction.y * (u - x)) > 1e-5) continue
      const mid = new Vector2((x + u) / 2, (z + v) / 2).sub(start)
      const along = direction.dot(mid)
      if (along < -0.001 || along > length + 0.001) continue
      const across = direction.cross(mid)
      const outside = sign ? -across * sign : Math.abs(across)
      if (Math.abs(outside - wall.thickness_m / 2) < 1e-5) return exterior
    }
    return walls
  }
  const bands = [...heights].sort((a, b) => a - b)
  let previous: Footprint = []
  let base: Footprint = []
  for (const [i, y] of bands.entries()) {
    const next = bands[i + 1]
    const current = next === undefined ? [] : footprint(runs, y)
    if (!i) base = current
    // Only expose the difference between consecutive slices. This avoids
    // internal caps and coplanar faces even where two walls cross.
    if (previous.length) {
      const cap = difference(previous, current)
      if (y === cut) {
        const faces = sectionFaces(runs, bands[i - 1], m.style, cap)
        core.cap(faces.core, y, true)
        walls.cap(faces.plaster, y, true)
      } else walls.cap(cap, y, true)
    }
    if (current.length) {
      walls.cap(difference(current, previous), y, false)
      walls.sides(current, y, next, plaster)
    }
    previous = current
  }

  const backing = footprint(runs, -1)
  const thresholds = difference(backing, base)
  const skirting = intersection(rooms, difference(footprint(runs, 0, 0.016), base))
  const shell = walls.mesh('Walls', m.structure.innerPlaster)
  shell.userData.catalogId = partition.id
  shell.add(exterior.mesh(externalPart.id, m.structure.outerPlaster))
  if (Number.isFinite(cut)) shell.add(core.mesh('Masonry', m.structure.masonry!))
  return { shell, base, backing, thresholds, skirting }
}
