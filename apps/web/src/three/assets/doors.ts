import { Matrix4 } from 'three'
import type { Opening } from '../planjson.ts'
import { createMaterials, type Materials } from '../materials.ts'
import { assembly } from './parts.ts'

type Swing = Pick<Opening, 'hinge' | 'swing_side'>

// Local +X follows the wall, +Z is its right side. All dimensions in metres.
function doorway(kind: 'single' | 'double' | 'sliding' | 'opening',
  w: number, h: number, t: number, swing: Swing, m: Materials) {
  const { box, finish } = assembly(kind)
  const jamb = Math.min(kind === 'opening' ? 0.018 : 0.038, w / 10, h / 10)
  const depth = t + 0.008
  const trim = Math.min(0.052, jamb * 2)
  const clear = w - 2 * jamb
  const high = h - jamb
  box(m.trim, w, jamb, depth, 0, h - jamb / 2, 0)
  for (const side of [-1, 1]) {
    box(m.trim, jamb, high, depth, side * (w - jamb) / 2, high / 2, 0)
    const z = side * (depth / 2 + 0.007)
    const span = w - jamb + 2 * trim
    box(m.trim, span, trim, 0.014, 0, h - jamb / 2 + trim / 2, z)
    for (const end of [-1, 1]) {
      const length = h - jamb / 2
      box(m.trim, trim, length, 0.014, end * (span - trim) / 2, length / 2, z)
    }
  }
  if (kind === 'opening') return finish()

  const d = Math.min(0.042, t * 0.38, clear / 10)
  const gap = Math.min(0.008, high / 20, clear / 40)
  const handleY = Math.min(high * 0.48, 1)
  if (kind === 'sliding') {
    for (const side of [-1, 1]) {
      const z = side * d * 0.6
      const x = side * clear / 4
      box(m.door, clear / 2, high - 2 * gap, d, x, high / 2, z)
      box(m.metal, clear, gap, d, 0, high - gap / 2, z)
      box(m.metal, 0.024, 0.24, 0.025, side * clear * 0.09, handleY, z + side * (d / 2 + 0.0125))
    }
    return finish()
  }

  const side = swing.swing_side === 'left' ? -1 : 1
  const ends = kind === 'double' ? [-1, 1] : [swing.hinge === 'end' ? 1 : -1]
  const leaf = clear / ends.length - gap
  for (const end of ends) {
    // Rotating an X vector around Y gives negative Z for a positive angle.
    const pivot = new Matrix4().makeRotationY(end * side * Math.PI / 6)
      .setPosition(end * (clear / 2 - gap / 2), 0, side * (depth - d) / 2)
    const x = -end * leaf / 2
    box(m.door, leaf, high - 2 * gap, d, x, high / 2, 0, pivot)
    for (const face of [-1, 1]) {
      const grip = -end * (leaf - Math.min(0.065, leaf * 0.17))
      const z = face * d / 2
      box(m.metal, 0.04, 0.075, 0.008, grip, handleY, z + face * 0.004, pivot)
      box(m.metal, 0.017, 0.017, 0.045, grip, handleY, z + face * 0.025, pivot)
      box(m.metal, 0.115, 0.018, 0.018, grip + end * 0.048, handleY, z + face * 0.05, pivot)
    }
  }
  return finish()
}

export function singleDoor(width: number, height: number, thickness: number,
  swing: Swing = {}, materials = createMaterials()) {
  return doorway('single', width, height, thickness, swing, materials)
}

export function doubleDoor(width: number, height: number, thickness: number,
  swing: Swing = {}, materials = createMaterials()) {
  return doorway('double', width, height, thickness, swing, materials)
}

export function slidingDoor(width: number, height: number, thickness: number, materials = createMaterials()) {
  return doorway('sliding', width, height, thickness, {}, materials)
}

export function openingTrim(width: number, height: number, thickness: number, materials = createMaterials()) {
  return doorway('opening', width, height, thickness, {}, materials)
}
