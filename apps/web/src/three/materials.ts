import {
  DataTexture, LinearFilter, LinearMipmapLinearFilter, MeshStandardMaterial,
  RepeatWrapping, SRGBColorSpace,
} from 'three'

export interface StylePreset {
  floorMaterial?: (wet: boolean) => MeshStandardMaterial
  name: string
  wall: string
  oak: string
  joinery: string
  trim: string
  frame: string
  metal: string
  stone: string
}

export const modern: StylePreset = {
  name: 'Modern', wall: '#fffdf8', oak: '#efd1a6', joinery: '#c28f60',
  trim: '#f9f6ee', frame: '#23272b', metal: '#535457', stone: '#cecac1',
}

export const warmWood: StylePreset = {
  name: 'Warm Wood', wall: '#f9e9d5', oak: '#bf8358', joinery: '#8f5737',
  trim: '#a26b47', frame: '#603c29', metal: '#d8ad6c', stone: '#c6b297',
}

// Deterministic, tileable albedo. Floor UVs are measured in metres. Door
// parts use a single sheet of vertical grain in the unit box UV space.
type Finish = 'oak' | 'veneer' | 'stone'
const samples = new Map<Finish, Uint8Array>()

function albedo(kind: Finish, size: number) {
  const cached = samples.get(kind)
  if (cached) return cached.slice()
  const pixels = new Uint8Array(size * size * 4)
  let seed = 137
  function random() {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    return seed / 4294967296
  }
  const variation = Array.from({ length: 32 }, random)
  const tau = 2 * Math.PI
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const u = x / size, v = y / size
      let value: number
      if (kind === 'stone') {
        const grout = x % 256 < 2 || y % 256 < 2
        value = grout ? 174 : 237 + 13 * random() + 4 * Math.sin(11 * u + 19 * v)
      } else {
        const t = kind === 'oak' ? u : v
        const cross = kind === 'oak' ? v * 16 : u * 5
        const row = Math.floor(cross)
        const board = (2 * t + variation[row]) % 2
        const tone = variation[row * 2 + Math.floor(board)]
        const seam = kind === 'oak' && (y % 64 === 0 || board % 1 < 0.003)
        const wave = cross * 10 + 0.65 * Math.sin(tau * t + cross)
          + 0.24 * Math.sin(tau * 3 * t + cross * 3)
        const grain = Math.sin(wave * tau) + 0.6 * Math.sin(wave * tau * 2.5)
        value = seam ? 160 : 223 + (kind === 'oak' ? tone * 23 : 12) + 6 * grain + random() * 8
      }
      const i = (y * size + x) * 4
      pixels[i] = pixels[i + 1] = pixels[i + 2] = Math.min(255, value)
      pixels[i + 3] = 255
    }
  }
  samples.set(kind, pixels.slice())
  return pixels
}

function surface(kind: Finish) {
  const size = kind === 'oak' ? 1024 : 512
  const map = new DataTexture(albedo(kind, size), size, size)
  map.colorSpace = SRGBColorSpace
  map.wrapS = map.wrapT = RepeatWrapping
  if (kind === 'oak') map.repeat.set(1 / 3.6, 1 / 2.88)
  if (kind === 'stone') map.repeat.setScalar(1 / 1.2)
  map.magFilter = LinearFilter
  map.minFilter = LinearMipmapLinearFilter
  map.generateMipmaps = true
  map.anisotropy = 4
  map.needsUpdate = true
  return map
}

export function createMaterials(style: StylePreset = modern) {
  const solid = (color: string, roughness = 0.78, metalness = 0) =>
    new MeshStandardMaterial({ color, roughness, metalness })
  let veneer: MeshStandardMaterial | undefined
  let planks: MeshStandardMaterial | undefined
  let tiles: MeshStandardMaterial | undefined
  return {
    wall: solid(style.wall),
    ceiling: solid(style.wall),
    foundation: solid('#aba59c'),
    trim: solid(style.trim, 0.52),
    frame: solid(style.frame, 0.36, 0.28),
    metal: solid(style.metal, 0.27, 0.6),
    glass: new MeshStandardMaterial({
      color: '#93bdcb', roughness: 0.12, transparent: true, opacity: 0.32, depthWrite: false,
    }),
    get door() {
      return veneer ??= new MeshStandardMaterial({
        color: style.joinery, map: surface('veneer'), roughness: 0.48,
      })
    },
    get floor() {
      if (style.floorMaterial) return planks ??= style.floorMaterial(false)
      return planks ??= new MeshStandardMaterial({
        color: style.oak, map: surface('oak'), roughness: 0.58,
      })
    },
    get tile() {
      if (style.floorMaterial) return tiles ??= style.floorMaterial(true)
      return tiles ??= new MeshStandardMaterial({
        color: style.stone, map: surface('stone'), roughness: 0.47,
      })
    },
  }
}

export type Materials = ReturnType<typeof createMaterials>
