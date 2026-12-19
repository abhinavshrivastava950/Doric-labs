import type { Opening, PlanJSON, Point, Polygon, Room } from '../three/planjson.ts'

export type { Point }
export type ProjectPlan = PlanJSON
export { isPlanJSON as isProjectPlan } from '../three/planjson.ts'
export const roomTypes = [
  'living', 'bedroom', 'kitchen', 'dining', 'bathroom', 'toilet', 'hall', 'hallway', 'foyer',
  'study', 'pooja', 'staircase', 'balcony', 'closet', 'utility', 'laundry', 'garage', 'great_room', 'other',
] as const satisfies readonly Room['type'][]
export type RoomType = typeof roomTypes[number]
export const kinds = ['door', 'window', 'ventilator', 'opening'] as const
export type Kind = typeof kinds[number]
export interface Fitting {
  id: string
  host: string
  kind: Kind
  variant?: Opening['subtype']
  center: number
  width: number
  height: number
  sill: number
  hinge?: 'start' | 'end'
  swing?: 'left' | 'right'
  confidence?: number
}

export function readPlan(base: PlanJSON) {
  const walls = base.walls.map(w => ({
    id: w.id, level: w.level_id, kind: w.kind, start: w.start, end: w.end, thickness: w.thickness_m,
    height: w.height_m ?? (base.levels.find(l => l.id === w.level_id) ?? base.levels[0]).height_m,
  }))
  const openings = base.openings.map((o): Fitting => {
    const vent = o.subtype === 'ventilator'
    const height = walls.find(w => w.id === o.wall_id)?.height ?? base.levels[0].height_m
    const preferred = vent ? 2.1 - o.height_m : 0.9
    return {
      id: o.id, host: o.wall_id, kind: vent ? 'ventilator' : o.type, variant: o.subtype,
      center: o.position_m, width: o.width_m, height: o.height_m,
      sill: o.sill_m ?? (o.type === 'window' ? Math.max(0, Math.min(preferred, height - o.height_m)) : 0),
      hinge: o.hinge, swing: o.swing_side, confidence: o.confidence,
    }
  })
  const rooms = base.rooms.map(r => ({
    id: r.id, level: r.level_id, type: r.type, name: r.name, points: r.polygon, area: r.area_m2,
  }))
  return { base, walls, openings, rooms, scale: 1, calibrated: false }
}

export type Drawing = ReturnType<typeof readPlan>
export type Wall = Drawing['walls'][number]
export type Space = Drawing['rooms'][number]

export function writePlan({ base, walls, openings, rooms, scale, calibrated }: Drawing): PlanJSON {
  const scaled = ({ x, y }: Point) => ({ x: x * scale, y: y * scale })
  return {
    ...base,
    walls: walls.map(({ start, end, thickness }, i) => ({
      ...base.walls[i], start, end, thickness_m: thickness,
    })),
    rooms: rooms.map(({ points, name, type, area }, i) => ({
      ...base.rooms[i], polygon: points, name, type, area_m2: area,
    })),
    openings: openings.map(o => ({
      id: o.id, wall_id: o.host, type: o.kind === 'ventilator' ? 'window' : o.kind,
      subtype: o.kind === 'ventilator' ? 'ventilator' : o.variant,
      position_m: o.center, width_m: o.width, height_m: o.height, sill_m: o.sill,
      hinge: o.hinge, swing_side: o.swing, confidence: o.confidence,
    })),
    ...(calibrated && {
      source: { ...base.source, scale_method: 'user', scale_confidence: 1,
        pixels_per_meter: base.source.pixels_per_meter / scale },
      stairs: base.stairs?.map(s => ({ ...s, polygon: s.polygon.map(scaled) as Polygon })),
      annotations: base.annotations?.map(a => ({ ...a, position: scaled(a.position) })),
    }),
  }
}
