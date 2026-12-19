import { createInteriorMaterials } from './parts/interiors/index.ts'
import { neutralMaterials } from './parts/structure/index.ts'
import { indianPresets, type Style } from './presets/index.ts'

// Swatches used by HouseViewer and the development viewer.
export const modern = indianPresets.modern
export const warmWood = indianPresets.classic

export function createMaterials(style: Style) {
  const interior = createInteriorMaterials(style)
  const structure = {
    ...neutralMaterials(style),
    innerPlaster: interior.wall,
    outerPlaster: interior.finish('exterior'),
    aluminium: interior.frame,
    wood: interior.wood,
    trim: interior.trim,
  }
  return { style, interior, structure }
}

export type Materials = ReturnType<typeof createMaterials>
