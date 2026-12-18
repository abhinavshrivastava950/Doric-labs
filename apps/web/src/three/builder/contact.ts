import { DataTexture, LinearFilter, RedFormat } from 'three'
import type { Footprint } from './solid.ts'

// Bake ambient occlusion in floor UV space once. Use the cut footprint so
// doorways stay bright, and bound both memory and work for large plans.
export function floorOcclusion(base: Footprint) {
  const rings = base.flat()
  let left = Infinity, near = Infinity, right = -Infinity, far = -Infinity
  for (const ring of rings) {
    for (const [x, z] of ring) {
      left = Math.min(left, x)
      near = Math.min(near, z)
      right = Math.max(right, x)
      far = Math.max(far, z)
    }
  }
  const radius = 0.42
  left -= radius
  near -= radius
  const size = Math.max(right - left, far - near) + radius
  const resolution = Math.min(1024, Math.ceil(size * 64))
  const scale = resolution / size
  const pixels = new Uint8Array(resolution * resolution).fill(255)
  for (const ring of rings) {
    for (let i = 1; i < ring.length; i++) {
      const [x, z] = ring[i - 1], [u, v] = ring[i]
      const dx = u - x, dz = v - z
      const length2 = dx * dx + dz * dz
      const x0 = Math.max(0, Math.floor((Math.min(x, u) - left - radius) * scale))
      const z0 = Math.max(0, Math.floor((Math.min(z, v) - near - radius) * scale))
      const x1 = Math.min(resolution, (Math.max(x, u) - left + radius) * scale)
      const z1 = Math.min(resolution, (Math.max(z, v) - near + radius) * scale)
      for (let row = z0; row < z1; row++) {
        const b = near + (row + 0.5) / scale - z
        for (let col = x0; col < x1; col++) {
          const a = left + (col + 0.5) / scale - x
          const t = Math.max(0, Math.min(1, (a * dx + b * dz) / length2))
          const distance = Math.sqrt((a - t * dx) ** 2 + (b - t * dz) ** 2)
          if (distance >= radius) continue
          const index = row * resolution + col
          pixels[index] = Math.min(pixels[index], 255 - 146 * (1 - distance / radius) ** 3)
        }
      }
    }
  }
  const texture = new DataTexture(pixels, resolution, resolution, RedFormat)
  texture.repeat.setScalar(1 / size)
  texture.offset.set(-left / size, -near / size)
  texture.minFilter = texture.magFilter = LinearFilter
  texture.needsUpdate = true
  return texture
}
