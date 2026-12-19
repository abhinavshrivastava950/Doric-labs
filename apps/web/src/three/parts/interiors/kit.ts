import {
  BoxGeometry, CylinderGeometry, Euler, Group, InstancedMesh, Matrix4, Mesh,
  MeshStandardMaterial, Quaternion, SphereGeometry, TorusGeometry, Vector3,
  type BufferGeometry,
} from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { indianPresets, type Style } from '../../presets/index.ts'
import { surface, type modules } from './surfaces.ts'

type Material = MeshStandardMaterial
type Finish = keyof typeof modules

// One kit per style per model. Maps are lazy, at most 11 x 512² + 4 x 256² RGBA.
export function createInteriorMaterials(style: Style = 'modern') {
  const p = indianPresets[style]
  const cache = new Map<Finish, Material>()
  const solid = (name: string, color: string, roughness = .64, metalness = 0) => {
    const mat = new MeshStandardMaterial({ color, roughness, metalness })
    mat.name = name
    return mat
  }
  const tints: Partial<Record<Finish, string>> = { exterior: p.exterior, teak: p.wood, print: p.accent }
  const finish = (key: Finish) => {
    let mat = cache.get(key)
    if (!mat) {
      mat = surface(key, style, tints[key])
      cache.set(key, mat)
    }
    return mat
  }
  const light = solid('Cove LED', '#ffe9b5')
  light.emissive.set('#ffd298').multiplyScalar(1.4)
  const glass = solid('Clear glass', '#b8dada', .1)
  glass.transparent = true
  glass.opacity = .25
  glass.depthWrite = false
  return {
    style, classic: style === 'classic', economy: style === 'regular', finish,
    get wood() { return finish('teak') },
    get print() { return finish('print') },
    wall: solid('Putty & emulsion', p.wall, .85), plaster: solid('Gypsum', '#fffaf2', .89),
    trim: solid('Skirting', p.trim), cabinet: solid('Laminate', p.cabinet, .4),
    dark: solid('Charcoal', '#292928', .45), frame: solid(p.frameType, p.frame, .38, .25),
    metal: solid('Hardware', p.metal, .28, .56), steel: solid('Stainless steel', '#b8c1c2', .26, .62),
    mirror: solid('Silvered glass', '#c5d5dc', .09, .3), white: solid('Ceramic', '#fffdfa', .2),
    cloth: solid('Upholstery', p.linen, .93), cotton: solid('Cotton', '#fff5e4', .95),
    accent: solid('Accent', p.accent, .8), leaf: solid('Foliage', '#376348', .83),
    light, glass,
  }
}
export type Materials = ReturnType<typeof createInteriorMaterials>
export type Params = Record<string, number>
export type Generator = (params: Params, materials: Materials) => Group

const shapes = {
  box: new BoxGeometry(), soft: new RoundedBoxGeometry(1, 1, 1, 2, .12),
  ball: new SphereGeometry(.5, 16, 12), drum: new CylinderGeometry(.5, .5, 1, 24),
  taper: new CylinderGeometry(.5, .34, 1, 24),
  ring: new TorusGeometry(.44, .06, 8, 32).rotateX(Math.PI / 2),
}
type Shape = keyof typeof shapes
export const sides = [-1, 1]
export const quarter = Math.PI / 2

/**
 * All generators return an unrotated Group at finished floor centre, +X along the wall,
 * back face at -depth/2 and front facing +Z. Mounted items keep the same floor datum.
 * Local dimensions and translations are metres. Batch by shape and finish per part.
 */
export function kit() {
  const group = new Group()
  const batches = new Map<string, { kind: Shape, mat: Material, transforms: Matrix4[] }>()
  function part(kind: Shape, mat: Material, w: number, h: number, d: number,
    x: number, y: number, z: number, rx = 0, ry = 0, rz = 0) {
    const key = kind + mat.uuid
    let batch = batches.get(key)
    if (!batch) {
      batch = { kind, mat, transforms: [] }
      batches.set(key, batch)
    }
    batch.transforms.push(new Matrix4().compose(new Vector3(x, y, z),
      new Quaternion().setFromEuler(new Euler(rx, ry, rz, 'YXZ')), new Vector3(w, h, d)))
  }
  const box = part.bind(null, 'box')
  function mesh(geometry: BufferGeometry, mat: Material, x: number, y: number, z: number) {
    const object = new Mesh(geometry, mat)
    object.position.set(x, y, z)
    object.receiveShadow = true
    object.castShadow = !mat.transparent
    group.add(object)
    return object
  }
  // Fitted finishes use full-size UVs, unlike a unit box of joinery.
  function panel(mat: Material, w: number, h: number, d: number, x: number, y: number, z: number) {
    const geo = new BoxGeometry(w, h, d)
    const { uv } = geo.attributes
    for (let i = 0; i < uv.count; i++) {
      uv.setXY(i, uv.getX(i) * (i < 8 ? d : w), uv.getY(i) * (i >= 8 && i < 16 ? d : h))
    }
    return mesh(geo, mat, x, y, z)
  }
  function finish() {
    for (const { kind, mat, transforms } of batches.values()) {
      const draw = new InstancedMesh(shapes[kind], mat, transforms.length)
      transforms.forEach((matrix, i) => draw.setMatrixAt(i, matrix))
      draw.receiveShadow = true
      draw.castShadow = !mat.transparent
      group.add(draw)
    }
    return group
  }
  return { group, part, box, mesh, panel, finish }
}
export type Kit = ReturnType<typeof kit>
