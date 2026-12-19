import type { StylePreset } from '../materials.ts'
import { surface, type Floor } from '../parts/interiors/surfaces.ts'
import type { Room } from '../planjson.ts'

export type Style = 'modern' | 'classic' | 'regular'

interface Palette {
  floor: Floor
  wall: string
  exterior: string
  frame: string
  frameType: string
  doorType: string
  wood: string
  cabinet: string
  linen: string
  accent: string
  trim: string
  metal: string
}

const palettes: Record<Style, Palette> = {
  modern: {
    floor: 'vitrified800', wall: '#faf9f5', exterior: '#d3cfc5', frame: '#222527',
    frameType: 'black aluminium', doorType: 'flush veneer', wood: '#996a4d',
    cabinet: '#586e65', linen: '#ded4c3', accent: '#aa4c2c', trim: '#e2dfd8', metal: '#a58d68',
  },
  classic: {
    floor: 'makrana', wall: '#f5e5c9', exterior: '#e3c795', frame: '#57321f',
    frameType: 'teak', doorType: 'panelled teak', wood: '#794025',
    cabinet: '#934e2e', linen: '#e2b975', accent: '#922f35', trim: '#bb915c', metal: '#daa34d',
  },
  regular: {
    floor: 'vitrified600', wall: '#dce9dd', exterior: '#ebcfb4', frame: '#737c7d',
    frameType: 'aluminium', doorType: 'flush laminate', wood: '#aa7150',
    cabinet: '#748c9a', linen: '#8baeb6', accent: '#bd623e', trim: '#c3cbc0', metal: '#a1abae',
  },
}

function preset(style: Style) {
  const p = palettes[style]
  const name = `indian-${style}` as const
  return {
    ...p, style, name,
    // The v1 viewer uses "oak" as its swatch colour. The factory supplies the actual floor.
    oak: style === 'classic' ? '#f0e2ce' : '#e1e0db', joinery: p.wood, stone: '#adafa9',
    floorMaterial: (wet: boolean) => surface(wet ? 'antiSkid' : p.floor, style),
  } satisfies Palette & StylePreset & { style: Style }
}

export const indianModern = preset('modern')
export const indianClassic = preset('classic')
export const indianRegular = preset('regular')
export const indianPresets = { modern: indianModern, classic: indianClassic, regular: indianRegular }
export type IndianPreset = typeof indianModern

export function defaultFloor(room: Room['type'], style: Style): Floor {
  switch (room) {
    case 'bathroom': case 'toilet': case 'laundry': case 'balcony': return 'antiSkid'
    case 'garage': case 'utility': case 'staircase': return 'kota'
    case 'kitchen': return style === 'modern' ? 'vitrified1200' : 'vitrified600'
    default: return indianPresets[style].floor
  }
}
