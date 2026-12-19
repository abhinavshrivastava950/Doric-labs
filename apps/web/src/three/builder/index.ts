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
  for (const level of plan.levels) {
    const m = createMaterials(style)
    const floor = new Group()
    floor.name = level.id
    floor.position.y = level.elevation_m
    home.add(floor)
    const slab = level.slab_thickness_m ?? 0.15
    const runs = plan.walls.filter(w => w.level_id === level.id)
      .map(w => wallRun(w, level, plan.openings))
    const inside = new Map<Run, number>()
    const wet = new Set<Opening>()
    const rooms: Footprint = []
    const finishes = new Set<MeshStandardMaterial>()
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
      const finish = m.interior.finish(kind)
      finishes.add(finish)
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
      const finish = m.interior.finish(options.floors?.living ?? defaultFloor('living', style))
      finishes.add(finish)
      floor.add(new Solid().slab(thresholds, 0, 0).mesh('Thresholds', finish))
    }
    if (base.length && finishes.size) {
      const contact = floorOcclusion(base)
      for (const finish of finishes) finish.aoMap = contact
    }
    if (skirting.length) {
      const { height } = interiorEntry('wall.skirting.' + style).parameters
      floor.add(new Solid().slab(skirting, 0, Math.min(height.default, cut)).mesh('Skirting', m.interior.trim))
    }
    if (options.ceiling && cut >= level.height_m) {
      floor.add(new Solid().slab(rooms, level.height_m, level.height_m + 0.04).mesh('Ceiling', m.interior.plaster))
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
  const maps = new Set([...materials].flatMap(material => [material.map, material.aoMap, material.bumpMap]))
  maps.forEach(map => map?.dispose())
  materials.forEach(material => material.dispose())
}
