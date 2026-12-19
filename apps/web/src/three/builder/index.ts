import { Group, InstancedMesh, Mesh, MeshStandardMaterial, type BufferGeometry } from 'three'
import { union } from 'polyclip-ts'
import type { Opening, PlanJSON, Room } from '../planjson.ts'
import { createMaterials } from '../materials.ts'
import { interiorEntry } from '../parts/interiors/index.ts'
import type { Floor } from '../parts/interiors/surfaces.ts'
import { defaultFloor, defaultStyle, type IndianPreset, type Style } from '../presets/index.ts'
import { Solid, type Footprint } from './solid.ts'
import { buildWalls, wallRun, type Run } from './walls.ts'
import { floorOcclusion } from './contact.ts'
import { bathDado, kitchen, roomFaces, wetRoom } from './rooms.ts'
import { addOpenings } from './openings.ts'
import { stairAssembly } from './stairs.ts'

export interface HomeOptions {
  style?: Style | IndianPreset
  floors?: Partial<Record<Room['type'], Floor>>
  ceiling?: boolean
  wireframe?: boolean
  /** Horizontal section in metres above each floor. Defaults to full height. */
  cutHeight?: number
}

// Interior kit instances borrow module-level primitives. The panels and all
// structural geometries belong to this build, including instanced hardware.
const sharedShapes = new WeakSet<BufferGeometry>()

function addInterior(floor: Group, part: Group) {
  part.traverse(child => {
    if (child instanceof InstancedMesh) sharedShapes.add(child.geometry)
  })
  floor.add(part)
}

export function buildHome(plan: PlanJSON, options: HomeOptions = {}): Group {
  const home = new Group()
  home.name = plan.id
  const style = typeof options.style === 'string' ? options.style : options.style?.style ?? defaultStyle
  const cut = options.cutHeight ?? Infinity
  const m = createMaterials(style)
  for (const level of plan.levels) {
    const floor = new Group()
    floor.name = level.id
    floor.position.y = level.elevation_m
    home.add(floor)
    const slab = level.slab_thickness_m ?? 0.15
    floor.userData.slabBottom = level.elevation_m - slab
    const runs = plan.walls.filter(w => w.level_id === level.id)
      .map(w => wallRun(w, level, plan.openings))
    const inside = new Map<Run, number>()
    const wet = new Set<Opening>()
    const rooms: Footprint = []
    // Floor AO is local to this storey. Keep the shared finish maps intact.
    const finishes = new Map<Floor, MeshStandardMaterial>()
    function floorFinish(kind: Floor) {
      let material = finishes.get(kind)
      if (!material) {
        material = m.interior.finish(kind).clone()
        finishes.set(kind, material)
      }
      return material
    }
    for (const room of plan.rooms) {
      if (room.level_id !== level.id) continue
      const polygon = union([room.polygon.map(p => [p.x, p.y] as [number, number])])
      rooms.push(...polygon)
      const faces = roomFaces(polygon, runs)
      for (const face of faces) {
        inside.set(face.run, Math.sign(face.sign))
        if (wetRoom(room)) for (const hole of face.holes) wet.add(hole.opening)
      }
      const kind = options.floors?.[room.type] ?? defaultFloor(room.type, style)
      const finish = floorFinish(kind)
      // Use the catalog finish in metre UVs on the exact polygon, including concave rooms.
      const surface = new Solid().slab(polygon, -slab, 0).mesh(room.id, finish)
      surface.userData.catalogId = interiorEntry('floor.' + kind + '.' + style).id
      floor.add(surface)
      if (wetRoom(room)) addInterior(floor, bathDado(faces, m.interior, cut))
      if (room.type === 'kitchen') {
        const platform = kitchen(faces, polygon, m.interior, cut)
        if (platform) addInterior(floor, platform)
      }
    }

    const { shell, base, backing, thresholds, skirting } = buildWalls(runs, rooms, cut, inside, m)
    floor.add(shell)
    if (slab > 0) {
      const foundation = new Solid()
      foundation.sides(backing, -slab, 0)
      foundation.cap(backing, -slab, false)
      floor.add(foundation.mesh('Foundation', m.structure.plinth!))
    }
    if (thresholds.length) {
      const finish = floorFinish(options.floors?.living ?? defaultFloor('living', style))
      floor.add(new Solid().slab(thresholds, 0, 0).mesh('Thresholds', finish))
    }
    if (base.length && finishes.size) {
      const contact = floorOcclusion(base)
      for (const finish of finishes.values()) finish.aoMap = contact
    }
    if (skirting.length) {
      const { height } = interiorEntry('wall.skirting.' + style).parameters
      floor.add(new Solid().slab(skirting, 0, Math.min(height.default, cut)).mesh('Skirting', m.interior.trim))
    }
    if (options.ceiling && cut >= level.height_m) {
      const ceiling = new Solid().slab(rooms, level.height_m, level.height_m + 0.04).mesh('Ceiling', m.interior.plaster)
      ceiling.userData.ceiling = true
      floor.add(ceiling)
    }
    addOpenings(floor, runs, wet, m, cut)
    for (const stair of plan.stairs ?? []) {
      if (stair.level_id !== level.id) continue
      const above = plan.levels.filter(l => l.elevation_m > level.elevation_m)
      const rise = above.length ? Math.min(...above.map(l => l.elevation_m)) - level.elevation_m : level.height_m + slab
      const unit = stairAssembly(stair, rise, cut, m)
      if (unit) floor.add(unit)
    }
  }
  if (options.wireframe) {
    home.traverse(child => {
      if (child instanceof Mesh) child.material.wireframe = true
    })
  }
  return home
}

export function disposeHome(home: Group) {
  const materials = new Set<MeshStandardMaterial>()
  const geometries = new Set<BufferGeometry>()
  home.traverse(child => {
    if (!(child instanceof Mesh)) return
    if (child instanceof InstancedMesh) child.dispose()
    if (!sharedShapes.has(child.geometry)) geometries.add(child.geometry)
    materials.add(child.material)
  })
  geometries.forEach(geometry => geometry.dispose())
  // Diffuse and bump maps belong to the shared procedural finish cache.
  const maps = new Set([...materials].map(material => material.aoMap))
  maps.forEach(map => map?.dispose())
  materials.forEach(material => material.dispose())
}
