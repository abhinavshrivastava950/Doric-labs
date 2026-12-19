import type { Drawing, Fitting, Kind, Point, Space } from './adapter.ts'
import { distance, joinedWalls, length, mul, refit, type End } from './geometry.ts'

function checkFit(plan: Drawing, o: Fitting) {
  const wall = plan.walls.find(w => w.id === o.host)
  if (!wall) throw new RangeError('Choose a wall for this opening.')
  if (![o.center, o.width, o.height, o.sill].every(Number.isFinite) ||
    o.width <= 0 || o.height <= 0 || o.sill < 0) throw new RangeError('Enter positive dimensions and a sill of zero or more.')
  if (o.center < o.width / 2 - 1e-8 || o.center + o.width / 2 > length(wall) + 1e-8) {
    throw new RangeError('This opening extends past the wall. Move it in or reduce its width.')
  }
  if (o.sill + o.height > wall.height + 1e-8) {
    throw new RangeError('This opening reaches above the wall. Lower the sill or reduce its height.')
  }
  if (plan.openings.some(b => b.host === o.host && b.id !== o.id &&
    Math.abs(o.center - b.center) < (o.width + b.width) / 2 - 1e-8 &&
    o.sill < b.sill + b.height - 1e-8 && b.sill < o.sill + o.height - 1e-8)) {
    throw new RangeError('This overlaps another opening. Choose a clear section of wall.')
  }
}

export function moveWall(plan: Drawing, id: string, delta: Point, end?: End, snap?: number): Drawing {
  const wall = plan.walls.find(w => w.id === id)
  if (!wall) throw new RangeError('Choose a wall to move.')
  const walls = joinedWalls(plan.walls, wall, delta, end, snap)
  const next = { ...plan, walls }
  walls.forEach((w, i) => {
    if (w === plan.walls[i]) return
    if (!Number.isFinite(length(w)) || length(w) < 0.001) throw new RangeError('Keep the two wall ends apart.')
    for (const o of plan.openings) if (o.host === w.id) checkFit(next, o)
  })
  return { ...next, rooms: plan.rooms.map(room => refit(room, plan, walls)) }
}

const defaults = {
  door: { width: 0.9, height: 2.1, sill: 0 },
  window: { width: 1.2, height: 1.2, sill: 0.9 },
  ventilator: { width: 0.6, height: 0.45, sill: 1.8 },
  opening: { width: 1, height: 2.1, sill: 0 },
}

export function addOpening(plan: Drawing, host: string, kind: Kind, center: number): Drawing {
  let n = 1
  while (plan.openings.some(o => o.id === 'edit-' + n)) n++
  const opening = { id: 'edit-' + n, host, kind, center, ...defaults[kind] }
  checkFit(plan, opening)
  return { ...plan, openings: [...plan.openings, opening] }
}

export function changeOpening(plan: Drawing, id: string, patch: Partial<Omit<Fitting, 'id'>>): Drawing {
  const current = plan.openings.find(o => o.id === id)
  if (!current) throw new RangeError('Choose an opening to edit.')
  const { kind } = patch
  const retyped = kind && kind !== current.kind
    ? { ...defaults[kind], variant: undefined, hinge: undefined, swing: undefined } : {}
  const updated = { ...current, ...retyped, ...patch }
  checkFit(plan, updated)
  return { ...plan, openings: plan.openings.map(o => o === current ? updated : o) }
}

export function removeOpening(plan: Drawing, id: string): Drawing {
  return { ...plan, openings: plan.openings.filter(o => o.id !== id) }
}

export function changeRoom(plan: Drawing, id: string, patch: Partial<Pick<Space, 'type' | 'name'>>): Drawing {
  return { ...plan, rooms: plan.rooms.map(r => r.id === id ? { ...r, ...patch } : r) }
}

export function parseLength(text: string) {
  const value = text.trim().toLowerCase()
  const metric = /^(\d+(?:\.\d+)?|\.\d+)\s*(?:m|metres?|meters?)?$/.exec(value)
  const imperial = /^(\d+(?:\.\d+)?)\s*(?:'|′|ft)(?:\s*-?\s*(\d+(?:\.\d+)?)\s*(?:"|″|in)?)?$/.exec(value)
  const inches = Number(imperial?.[2] ?? 0)
  const metres = metric ? Number(metric[1]) : (Number(imperial?.[1]) + inches / 12) * 0.3048
  if (!Number.isFinite(metres) || metres <= 0 || inches >= 12) {
    throw new RangeError('Enter a length such as 3.81 m or 12′6″.')
  }
  return metres
}

export function setScale(plan: Drawing, a: Point, b: Point, text: string): Drawing {
  const span = distance(a, b)
  if (span < 0.001) throw new RangeError('Choose two different points.')
  const k = parseLength(text) / span
  const scaled = (p: Point) => mul(p, k)
  const walls = plan.walls.map(w => ({
    ...w, start: scaled(w.start), end: scaled(w.end), thickness: w.thickness * k,
  }))
  const rooms = plan.rooms.map(r => ({
    ...r, points: r.points.map(scaled) as Space['points'], area: r.area === undefined ? undefined : r.area * k * k,
  }))
  const openings = plan.openings.map(o => ({ ...o, center: o.center * k, width: o.width * k }))
  const scale = plan.scale * k
  if (!Number.isFinite(scale) || scale <= 0 || walls.some(w => length(w) > 1000 || length(w) < 0.001)) {
    throw new RangeError('Check the length and units. This would put the walls outside the drawing range.')
  }
  return { ...plan, scale, calibrated: true, walls, rooms, openings }
}

export interface History {
  past: Drawing[]
  current: Drawing
  future: Drawing[]
}

export function record({ past, current }: History, next: Drawing): History {
  return { past: [...past.slice(-99), current], current: next, future: [] }
}

export function undo(history: History): History {
  const { past, current, future } = history
  const previous = past.at(-1)
  return previous ? { past: past.slice(0, -1), current: previous, future: [current, ...future] } : history
}

export function redo(history: History): History {
  const { past, current, future } = history
  return future.length ? { past: [...past, current], current: future[0], future: future.slice(1) } : history
}
