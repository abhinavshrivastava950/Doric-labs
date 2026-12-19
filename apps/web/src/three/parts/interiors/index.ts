import data from '../catalog-interiors.json' with { type: 'json' }
import type { Room } from '../../planjson.ts'
import type { Style } from '../../presets/index.ts'
import type { Generator, Materials, Params } from './kit.ts'
import { bathDado, ceiling, emulsion, exterior, floor, kitchenDado, skirting } from './finishes.ts'
import { kitchen } from './kitchen.ts'
import { basin, geyser, rail, shower, wc } from './bathroom.ts'
import { bed, dressing, sideTable, wardrobe } from './bedroom.ts'
import { centreTable, dining, seating, study, tv } from './living.ts'
import { pooja } from './pooja.ts'
import { curtains, fan, plant, rug } from './decor.ts'

export { createInteriorMaterials, type Materials, type Params, type Generator } from './kit.ts'
export type RoomType = Room['type']
export interface InteriorEntry {
  id: string
  family: string
  label: string
  style: Style
  roomTypes: RoomType[]
  footprint: { width: number, depth: number }
  clearance: { front: number, side: number, back: number, aisle?: number }
  parameters: Record<string, { default: number, min: number, max: number }>
  source: string
}

export const catalog = data as unknown as InteriorEntry[]
const byId = new Map(catalog.map(e => [e.id, e]))
const generators: Record<string, Generator> = {
  'floor.vitrified600': floor('vitrified600'), 'floor.vitrified800': floor('vitrified800'),
  'floor.vitrified1200': floor('vitrified1200'), 'floor.makrana': floor('makrana'),
  'floor.italian': floor('italian'), 'floor.granite': floor('granite'), 'floor.kota': floor('kota'),
  'floor.antiSkid': floor('antiSkid'), 'floor.laminate': floor('laminate'),
  'wall.emulsion': emulsion, 'wall.exterior': exterior, 'wall.bath': bathDado,
  'wall.kitchen': kitchenDado, 'wall.skirting': skirting,
  'ceiling.plain': ceiling, 'ceiling.pop': ceiling,
  'kitchen.straight': kitchen('straight'), 'kitchen.l': kitchen('l'),
  'kitchen.u': kitchen('u'), 'kitchen.parallel': kitchen('parallel'),
  'bath.hung': wc('hung'), 'bath.floor': wc('floor'), 'bath.indian': wc('indian'),
  'bath.basin': basin, 'bath.geyser': geyser, 'bath.rail': rail, 'bath.shower': shower,
  'furniture.bed.queen': bed, 'furniture.bed.king': bed, 'furniture.side': sideTable,
  'furniture.wardrobe': wardrobe, 'furniture.dressing': dressing,
  'furniture.sofa': seating(false), 'furniture.diwan': seating(true),
  'furniture.tv': tv, 'furniture.centre': centreTable, 'furniture.study': study,
  'furniture.pooja.wall': pooja(true), 'furniture.pooja.floor': pooja(false),
  'furniture.dining.4': dining(4), 'furniture.dining.6': dining(6),
  'decor.fan': fan, 'decor.curtains': curtains, 'decor.plant': plant, 'decor.rug': rug,
}

export function interiorEntry(id: string) {
  const entry = byId.get(id)
  if (!entry) throw new RangeError(`Unknown interior part: ${id}`)
  return entry
}

/**
 * Resolve a catalog ID to a validated (params, materials) → Group generator.
 * Footprints and clearances are metres. +Z is front. Dining parameters measure
 * the tabletop, its footprint includes chairs. The fan reserves its full sweep.
 */
export function interiorPart(id: string, room?: RoomType): Generator {
  const entry = interiorEntry(id)
  if (room && !entry.roomTypes.includes(room)) throw new RangeError(`${id} cannot be placed in ${room}`)
  const generate = generators[id.slice(0, id.lastIndexOf('.'))]
  return (params: Params, materials: Materials) => {
    if (materials.style !== entry.style) throw new RangeError(`Expected ${entry.style} materials`)
    for (const key of Object.keys(params)) {
      if (!Object.hasOwn(entry.parameters, key)) throw new RangeError(`Unknown parameter: ${key}`)
    }
    const resolved: Params = {}
    for (const [key, spec] of Object.entries(entry.parameters)) {
      const v = params[key] ?? spec.default
      if (!Number.isFinite(v) || v < spec.min || v > spec.max) throw new RangeError(`${id}: invalid ${key}`)
      resolved[key] = v
    }
    const part = generate(resolved, materials)
    part.name = id
    part.userData.parameters = resolved
    part.userData.footprint = {
      width: entry.footprint.width + (resolved.width - entry.parameters.width.default),
      depth: entry.footprint.depth + (resolved.depth - entry.parameters.depth.default),
    }
    part.userData.clearance = { ...entry.clearance }
    return part
  }
}
