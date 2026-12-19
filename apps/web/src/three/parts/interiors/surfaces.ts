import {
  DataTexture, LinearFilter, LinearMipmapLinearFilter, MeshStandardMaterial,
  RepeatWrapping, SRGBColorSpace,
} from 'three'
import type { Style } from '../../presets/index.ts'

// Metres per module. UVs on fitted finishes are metres, independent of room size.
export const modules = {
  vitrified600: [.6, .6], vitrified800: [.8, .8], vitrified1200: [1.2, .6],
  makrana: [1.2, .9], italian: [1.2, .9], granite: [.6, .6], kota: [.6, .6],
  antiSkid: [.3, .3], laminate: [1.2, .18],
  bathTile: [.6, .3], kitchenTile: [.3, .15], platform: [.6, .6],
  exterior: [.5, .5], teak: [1, 1], print: [.24, .24],
} as const
type Finish = keyof typeof modules
export type Floor = Exclude<Finish, 'bathTile' | 'kitchenTile' | 'platform' | 'exterior' | 'teak' | 'print'>
export const joint = .0025

const tones: Record<Finish, [string, number]> = {
  vitrified600: ['#eee8df', .34], vitrified800: ['#e7e7e5', .24], vitrified1200: ['#d9dcda', .22],
  makrana: ['#fffbef', .19], italian: ['#f5e2cb', .18], granite: ['#686260', .26],
  kota: ['#85958d', .56], antiSkid: ['#b9bbb6', .9], laminate: ['#b8855f', .46],
  bathTile: ['#e9e7de', .32], kitchenTile: ['#d8dfd6', .31], platform: ['#454545', .23],
  exterior: ['#ffffff', .95], teak: ['#ffffff', .51], print: ['#ffffff', .94],
}

// Periodic, multi-scale value noise keeps veins continuous across the wrap.
function noise(u: number, v: number, n: number) {
  const x = Math.floor(u * n), y = Math.floor(v * n)
  const smooth = (t: number) => t * t * (3 - 2 * t)
  const a = smooth(u * n - x), b = smooth(v * n - y)
  function hash(i: number, j: number) {
    let k = Math.imul((i % n + n) % n + 57, 374761393) + Math.imul((j % n + n) % n, 668265263)
    k = Math.imul(k ^ (k >>> 13), 1274126177)
    return (k >>> 0) / 4294967296
  }
  return (1 - b) * ((1 - a) * hash(x, y) + a * hash(x + 1, y))
    + b * ((1 - a) * hash(x, y + 1) + a * hash(x + 1, y + 1))
}

// Shared by every home for the lifetime of the viewer. Only the finite
// catalog keys are cached, never per-plan AO or mutable materials.
const patterns = new Map<string, DataTexture>()

function pattern(kind: Finish, style: Style) {
  const key = style + '/' + kind
  const cached = patterns.get(key)
  if (cached) return cached
  const [w, h] = modules[kind]
  const tiled = !['platform', 'exterior', 'teak', 'print'].includes(kind)
  const cols = tiled && w <= .8 ? 2 : 1
  const rows = kind === 'laminate' ? 6 : tiled && h <= .8 ? 2 : 1
  const size = tiled ? 512 : 256
  const data = new Uint8Array(size * size * 4)
  const stone = kind === 'makrana' || kind === 'italian'
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const u = (x + .5) / size, v = (y + .5) / size
      const t = v * rows, s = u * cols + (kind === 'laminate' ? Math.floor(t) * .375 : 0)
      const grain = noise(u, v, size), cloud = noise(u, v, 7) - .5
      let tone = 247 + 3 * grain + 7 * cloud
      if (stone || kind.startsWith('vitrified')) {
        const bend = cloud * .7 + .18 * noise(u, v, 23) + .06 * noise(u, v, 71)
        const vein = Math.abs(Math.sin(Math.PI * (2 * u + v + bend)))
        tone -= (stone ? 1 : .22) * (57 * Math.exp(-vein * 22) + 17 * Math.exp(-vein * 4))
      } else if (kind === 'granite' || kind === 'platform') {
        tone = 125 + grain * 95 + 50 * noise(u, v, 88) + (grain > .94 ? 90 : 0)
      } else if (kind === 'kota') {
        tone = 226 + cloud * 18 + 20 * noise(u, v, 38) + 10 * grain
      } else if (kind === 'laminate' || kind === 'teak') {
        const cross = kind === 'teak' ? u : v
        tone = 224 + 10 * Math.sin(440 * cross + cloud * 5) + 20 * grain
      } else if (kind === 'exterior' || kind === 'antiSkid') {
        tone = 213 + 42 * grain
      } else if (kind === 'print') {
        const a = u - .5, b = v - .5
        const r = Math.hypot(a, b), petals = Math.cos(8 * Math.atan2(a, b))
        tone = r < .1 || Math.abs(r - .29 - .09 * petals) < .044 || Math.abs(a) + Math.abs(b) > .87 ? 144 : 247
      }
      if (tiled) {
        // Integrate fractional texel coverage, including when a joint is < 1 texel wide.
        const coverage = (p: number, m: number, count: number) =>
          Math.max(0, Math.min(1, .5 + (joint / (2 * m) - Math.abs(p - Math.round(p))) * size / count))
        const grout = Math.max(coverage(s, w, cols), coverage(t, h, rows))
        tone -= (kind === 'kota' ? 22 : 6) * noise(Math.floor(s) / 4, Math.floor(t) / 8, 8)
        tone += (104 - tone) * grout
      }
      const i = (y * size + x) * 4
      data[i] = data[i + 1] = data[i + 2] = Math.min(255, tone)
      data[i + 3] = 255
    }
  }
  const map = new DataTexture(data, size, size)
  map.wrapS = map.wrapT = RepeatWrapping
  map.repeat.set(1 / (w * cols), 1 / (h * rows))
  map.colorSpace = SRGBColorSpace
  map.generateMipmaps = true
  map.magFilter = LinearFilter
  map.minFilter = LinearMipmapLinearFilter
  map.anisotropy = 4
  map.needsUpdate = true
  patterns.set(key, map)
  return map
}

export function surface(kind: Finish, style: Style, tint?: string) {
  const [base, roughness] = tones[kind]
  const color = tint ?? (kind === 'kitchenTile' && style === 'classic' ? '#ecd3ab'
    : kind === 'bathTile' && style === 'regular' ? '#d7e6ec' : base)
  const map = pattern(kind, style)
  const material = new MeshStandardMaterial({ color, map, roughness })
  material.name = kind
  if (kind === 'exterior' || kind === 'antiSkid') {
    material.bumpMap = map
    material.bumpScale = .0012
  }
  return material
}
