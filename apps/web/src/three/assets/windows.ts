import { Matrix4 } from 'three'
import { createMaterials, type Materials } from '../materials.ts'
import { assembly } from './parts.ts'

function windowUnit(kind: 'fixed' | 'casement' | 'sliding' | 'ventilator',
  w: number, h: number, t: number, m: Materials) {
  const { box, finish } = assembly(kind)
  const rim = Math.min(0.045, w / 10, h / 10)
  const depth = Math.min(t, 0.105)
  const width = w - 2 * rim, height = h - 2 * rim
  function frame(x: number, z: number, span: number, rise: number, bar: number, d: number) {
    for (const sign of [-1, 1]) {
      box(m.frame, bar, rise, d, x + sign * (span - bar) / 2, h / 2, z)
      box(m.frame, span - 2 * bar, bar, d, x, h / 2 + sign * (rise - bar) / 2, z)
    }
  }

  frame(0, 0, w, h, rim, depth)
  box(m.trim, w + 0.08, rim * 0.7, t + 0.092, 0, -rim * 0.35, 0)
  if (kind === 'ventilator') {
    const count = Math.max(2, Math.ceil(height / 0.08))
    const step = height / count
    for (let i = 0; i < count; i++) {
      const pivot = new Matrix4().makeRotationX(-Math.PI / 5)
        .setPosition(0, rim + (i + 0.5) * step, 0)
      box(m.glass, width, step, 0.007, 0, 0, 0, pivot)
      box(m.frame, width, step * 0.13, 0.012, 0, step * 0.46, 0, pivot)
    }
  } else if (kind === 'fixed') {
    box(m.glass, width, height, 0.012, 0, h / 2, 0)
  } else {
    const sliding = kind === 'sliding'
    const bar = rim * 0.64
    const span = (width + (sliding ? bar : 0)) / 2
    for (const sign of [-1, 1]) {
      const x = sign * (width - span) / 2
      const z = sliding ? sign * depth * 0.25 : 0
      frame(x, z, span, height, bar, depth * 0.46)
      box(m.glass, span - 2 * bar, height - 2 * bar, 0.012, x, h / 2, z)
      box(m.metal, bar * 0.6, Math.min(0.14, height / 3), 0.028,
        x + (sliding ? sign : -sign) * (span - bar) / 2, h / 2, z + depth * 0.23 + 0.014)
    }
  }
  return finish()
}

export function fixedWindow(width: number, height: number, thickness: number, materials = createMaterials()) {
  return windowUnit('fixed', width, height, thickness, materials)
}

export function casementWindow(width: number, height: number, thickness: number, materials = createMaterials()) {
  return windowUnit('casement', width, height, thickness, materials)
}

export function slidingWindow(width: number, height: number, thickness: number, materials = createMaterials()) {
  return windowUnit('sliding', width, height, thickness, materials)
}

export function ventilator(width: number, height: number, thickness: number, materials = createMaterials()) {
  return windowUnit('ventilator', width, height, thickness, materials)
}
