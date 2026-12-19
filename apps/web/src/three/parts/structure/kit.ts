import {
  BoxGeometry, CylinderGeometry, ExtrudeGeometry, Group, InstancedMesh, Matrix4,
  Mesh, MeshStandardMaterial, Shape, type BufferGeometry, type Material,
} from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'

export type Style = 'modern' | 'classic' | 'regular'
export type Values = Record<string, number | string | boolean>
export class Parameters {
  readonly data: Values
  constructor(values: Values) { this.data = values }
  number(key: string) {
    const v = this.data[key]
    if (typeof v !== 'number') throw new TypeError(key)
    return v
  }
}

const palette = {
  innerPlaster: 0xf4f0e6, outerPlaster: 0xe3dccd, texturePaint: 0xc4b7a1,
  masonry: 0xb0755b, plinth: 0x817d76, dpc: 0x383839, concrete: 0xbab7af,
  coping: 0xd6cfc0, stone: 0x79746b, wood: 0x875439, panel: 0x69412e,
  trim: 0xbc9164, ms: 0x373937, aluminium: 0x494b4a, stainless: 0xbcc3c7,
  brass: 0xd6a257, uPVC: 0xe5e4dd, PVC: 0xd7d4ca, WPC: 0xb59e82,
  glass: 0x9dc7ca, frosted: 0xbacccc, rubber: 0x202628,
}
export type Slot = keyof typeof palette
export type Materials = Partial<Record<Slot, Material>>

// A kit owns only the geometry it emits. Reuse a materials map across a house.
export function neutralMaterials(style: Style) {
  const colors = { ...palette }
  if (style === 'classic') Object.assign(colors, {
    outerPlaster: 0xeadcc2, wood: 0x754129, panel: 0x522c21, stone: 0xd4bd9e, ms: 0x453d36,
  })
  if (style === 'regular') Object.assign(colors, {
    outerPlaster: 0xddd9c7, wood: 0xa7805f, panel: 0x91725a, ms: 0x53615b, concrete: 0xaaa79e,
  })
  const result: Materials = {}
  for (const key of Object.keys(colors) as Slot[]) {
    const metal = ['brass','stainless','aluminium','ms'].includes(key)
    const glass = key === 'glass'
    result[key] = new MeshStandardMaterial({
      name: key, color: colors[key], roughness: glass ? .14 : metal ? .34 : .76,
      metalness: metal ? .53 : 0, transparent: glass, opacity: glass ? .46 : 1,
      depthWrite: !glass,
    })
  }
  return result
}

export const signs = [-1, 1]
export const pose = (x: number, y: number, z: number, yaw = 0) =>
  new Matrix4().makeRotationY(yaw).setPosition(x, y, z)
export type Point = [number, number]

/** Local coordinates are metres. +Y is up, +Z right of wall.start → wall.end. */
export class Kit {
  readonly group = new Group()
  readonly style: Style
  private materials: Materials
  private boxes = new Map<Slot, Matrix4[]>()
  private solids = new Map<Slot, BufferGeometry[]>()
  constructor(name: string, style: Style, materials: Materials) {
    this.group.name = name
    this.style = style
    this.materials = materials
  }
  get hardware() { return this.style === 'classic' ? 'brass' : this.style === 'modern' ? 'ms' : 'stainless' }
  box(slot: Slot, w: number, h: number, d: number, x: number, y: number, z: number, transform?: Matrix4) {
    const m = new Matrix4().makeScale(w,h,d).setPosition(x,y,z)
    if (transform) m.premultiply(transform)
    if (!this.boxes.has(slot)) this.boxes.set(slot, [])
    this.boxes.get(slot)!.push(m)
  }
  frame(slot: Slot, w: number, h: number, face: number, depth: number,
    x: number, y: number, z: number, transform?: Matrix4) {
    for (const s of signs) {
      this.box(slot, face,h,depth,x+s*(w-face)/2,y,z,transform)
      this.box(slot, w-2*face,face,depth,x,y+s*(h-face)/2,z,transform)
    }
  }
  // Extrude an XY section symmetrically about Z.
  profile(slot: Slot, points: Point[], depth: number, transform: Matrix4) {
    const shape = new Shape()
    shape.moveTo(...points[0])
    for (const point of points.slice(1)) shape.lineTo(...point)
    shape.closePath()
    const geometry = new ExtrudeGeometry(shape, { depth, bevelEnabled: false })
    this.solid(slot, geometry.translate(0,0,-depth/2).applyMatrix4(transform))
  }
  solid(slot: Slot, geometry: BufferGeometry) {
    if (!this.solids.has(slot)) this.solids.set(slot, [])
    this.solids.get(slot)!.push(geometry.index ? geometry.toNonIndexed() : geometry)
  }
  pin(slot: Slot, radius: number, height: number, transform: Matrix4) {
    this.solid(slot, new CylinderGeometry(radius,radius,height,12).applyMatrix4(transform))
  }
  private attach(slot: Slot, mesh: Mesh) {
    mesh.name = slot
    mesh.castShadow = slot !== 'glass'
    mesh.receiveShadow = true
    this.group.add(mesh)
  }
  repeat(slot: Slot, geometry: BufferGeometry, matrices: Matrix4[]) {
    if (!matrices.length) return
    const mesh = new InstancedMesh(geometry, this.materials[slot], matrices.length)
    matrices.forEach((matrix, i) => mesh.setMatrixAt(i, matrix))
    this.attach(slot, mesh)
  }
  finish() {
    const cube = new BoxGeometry()
    for (const [slot, matrices] of this.boxes) {
      if (matrices.length >= 4) this.repeat(slot, cube, matrices)
      else for (const matrix of matrices) this.solid(slot, cube.clone().applyMatrix4(matrix))
    }
    for (const [slot, geometries] of this.solids) {
      const geometry = geometries.length === 1 ? geometries[0] : mergeGeometries(geometries)
      this.attach(slot, new Mesh(geometry, this.materials[slot]))
    }
    return this.group
  }
}
