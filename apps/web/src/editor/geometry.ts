import type { Drawing, Point, Space, Wall } from './adapter.ts'

export const ends = ['start', 'end'] as const
export type End = typeof ends[number]
export type Line = Pick<Wall, End>
export const add = (a: Point, b: Point) => ({ x: a.x + b.x, y: a.y + b.y })
export const sub = (a: Point, b: Point) => ({ x: a.x - b.x, y: a.y - b.y })
export const mul = (a: Point, k: number) => ({ x: a.x * k, y: a.y * k })
export const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y)
export const length = (l: Line) => distance(l.start, l.end)
const cross = (a: Point, b: Point) => a.x * b.y - a.y * b.x
const direction = (l: Line) => mul(sub(l.end, l.start), 1 / (length(l) || 1))
const along = (l: Line, t: number) => add(l.start, mul(direction(l), t))
const closest = (l: Line, p: Point) => along(l, Math.max(0, Math.min(length(l), project(l, p))))
const gap = (l: Line, p: Point) => cross(direction(l), sub(p, l.start))
const tolerance = 0.001

export function bounds(points: Point[]) {
  const xs = points.map(p => p.x), ys = points.map(p => p.y)
  const x = Math.min(...xs), y = Math.min(...ys)
  const width = Math.max(...xs) - x, height = Math.max(...ys) - y
  return { x: x + width / 2, y: y + height / 2, width, height }
}

export function project(l: Line, p: Point) {
  const d = direction(l), v = sub(p, l.start)
  return v.x * d.x + v.y * d.y
}

function intersection(a: Line, b: Line) {
  const divisor = cross(direction(a), direction(b))
  if (Math.abs(divisor) < 1e-6) return
  return along(a, cross(sub(b.start, a.start), direction(b)) / divisor)
}

export function nearestEnd(walls: Wall[], point: Point, radius: number) {
  let best: Point | undefined
  for (const wall of walls) {
    for (const end of ends) {
      const d = distance(point, wall[end])
      if (d < radius) {
        best = wall[end]
        radius = d
      }
    }
  }
  return best
}

function onInterior(l: Line, point: Point) {
  const t = project(l, point)
  return t > tolerance && t < length(l) - tolerance && Math.abs(gap(l, point)) < tolerance
}

// A T-junction may slide along its host, but cannot pull away from it.
export function joinedWalls(walls: Wall[], wall: Wall, delta: Point, end?: End, snap = 0) {
  const others = walls.filter(w => w !== wall && w.level === wall.level)
  const moved = { ...wall }
  const handles = end ? [end] : ends
  for (const key of handles) {
    const p = add(wall[key], delta)
    const target = nearestEnd(others.filter(w => ends.every(k => distance(w[k], wall[key]) > tolerance)), p, snap)
    if (target) {
      delta = sub(target, wall[key])
      break
    }
    const anchor = wall[key === 'start' ? 'end' : 'start']
    if (end && Math.abs(p.x - anchor.x) < snap) delta = { ...delta, x: anchor.x - wall[key].x }
    else if (end && Math.abs(p.y - anchor.y) < snap) delta = { ...delta, y: anchor.y - wall[key].y }
  }
  for (const key of handles) {
    const p = add(wall[key], delta)
    const host = others.find(w => onInterior(w, wall[key]))
    moved[key] = host ? closest(host, p) : p
  }

  // Propagate joint displacements through any branches anchored to a changed run.
  const next = walls.slice()
  next[walls.indexOf(wall)] = moved
  const queue = [wall]
  while (queue.length) {
    const before = queue.shift()!
    const after = next[walls.indexOf(before)]
    for (const w of others) {
      if (w === before) continue
      for (const k of ends) {
        const p = w[k]
        const joint = ends.find(j => distance(p, before[j]) < tolerance)
        if (joint && after[joint] === before[joint]) continue
        if (!joint && !onInterior(before, p)) continue
        const i = walls.indexOf(w)
        if (next[i][k] !== p) continue
        const q = joint ? after[joint] : closest(after, p)
        if (distance(q, p) < 1e-9) continue
        next[i] = { ...next[i], [k]: q }
        queue.push(w)
      }
    }
  }
  return next
}

export function signedArea(points: Point[]) {
  return points.reduce((sum, p, i) => sum + cross(p, points[(i + 1) % points.length]), 0) / 2
}

// Room outlines follow inner faces. Re-intersect adjacent offsets after a wall moves.
export function refit(room: Space, before: Drawing, walls: Wall[]): Space {
  const edges = room.points.map((start, i) => {
    const end = room.points[(i + 1) % room.points.length]
    const edge = { start, end }
    const index = before.walls.findIndex((w, j) => {
      if (room.level !== w.level || w === walls[j]) return false
      const t = project(w, mul(add(start, end), 0.5))
      return t >= 0 && t <= length(w) && Math.abs(gap(w, start)) <= w.thickness / 2 + 0.005
        && Math.abs(gap(w, end) - gap(w, start)) < 0.005
    })
    if (index < 0) return edge
    const d = direction(walls[index])
    const offset = mul({ x: -d.y, y: d.x }, gap(before.walls[index], start))
    return { start: add(walls[index].start, offset), end: add(walls[index].end, offset) }
  })
  const points = edges.map((edge, i) => intersection(edges.at(i - 1)!, edge) ?? room.points[i]) as Space['points']
  if (points.every((p, i) => distance(p, room.points[i]) < 1e-8)) return room
  const area = signedArea(points)
  if (Math.abs(area) < 0.001 || area * signedArea(room.points) <= 0 || points.some((p, i) => {
    const line = { start: p, end: points[(i + 1) % points.length] }
    return length(line) < tolerance || points.some((q, j) => {
      const other = { start: q, end: points[(j + 1) % points.length] }
      const hit = intersection(line, other)
      return hit && onInterior(line, hit) && onInterior(other, hit)
    })
  })) throw new RangeError('This move would fold a room across itself. Try a shorter move.')
  return { ...room, points, area: Math.abs(area) }
}
