import type { PlanJSON } from '../planjson.ts'

export type View = 'Orbit' | 'Plan'

export interface PlanBounds {
  cx: number
  cz: number
  width: number
  depth: number
  size: number
}

/** Footprint of the plan in meters, from its walls and rooms. */
export function planBounds(plan: PlanJSON): PlanBounds {
  const xs: number[] = []
  const ys: number[] = []
  for (const w of plan.walls) {
    xs.push(w.start.x, w.end.x)
    ys.push(w.start.y, w.end.y)
  }
  for (const r of plan.rooms) {
    for (const p of r.polygon) {
      xs.push(p.x)
      ys.push(p.y)
    }
  }
  if (!xs.length) return { cx: 0, cz: 0, width: 10, depth: 10, size: 10 }
  const minX = Math.min(...xs), maxX = Math.max(...xs)
  const minY = Math.min(...ys), maxY = Math.max(...ys)
  const width = Math.max(maxX - minX, 1)
  const depth = Math.max(maxY - minY, 1)
  return { cx: (minX + maxX) / 2, cz: (minY + maxY) / 2, width, depth, size: Math.max(width, depth) }
}
