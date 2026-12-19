import type { HomeOptions } from '../three/builder'
import { indianPresets, type Style } from '../three/presets/index.ts'

export const finishes = Object.values(indianPresets)

export function viewerStyle(style: Style): HomeOptions['style'] {
  return indianPresets[style]
}
