import { Group, InstancedMesh, Matrix4, Mesh, MeshStandardMaterial, type BufferGeometry } from 'three'
import { union } from 'polyclip-ts'
import type { Opening, PlanJSON } from '../planjson.ts'
import { createMaterials, type Materials, type StylePreset } from '../materials.ts'
import { doubleDoor, openingTrim, singleDoor, slidingDoor } from '../assets/doors.ts'
import { casementWindow, fixedWindow, slidingWindow, ventilator } from '../assets/windows.ts'
import { Solid, type Footprint } from './solid.ts'
import { buildWalls, wallRun } from './walls.ts'
import { floorOcclusion } from './contact.ts'

export interface HomeOptions {
  style?: StylePreset
  ceiling?: boolean
  wireframe?: boolean
  /** Horizontal section in metres above each floor. Defaults to full height. */
  cutHeight?: number
}

function asset(o: Opening, thickness: number, m: Materials) {
  const w = o.width_m, h = o.height_m
  if (o.type === 'opening') return openingTrim(w, h, thickness, m)
  if (o.type === 'window') {
    switch (o.subtype) {
      case 'sliding': return slidingWindow(w, h, thickness, m)
      case 'ventilator': return ventilator(w, h, thickness, m)
      case 'fixed': return fixedWindow(w, h, thickness, m)
      default: return casementWindow(w, h, thickness, m)
    }
  }
  switch (o.subtype) {
    case 'sliding': return slidingDoor(w, h, thickness, m)
    case 'double': return doubleDoor(w, h, thickness, o, m)
    default: return singleDoor(w, h, thickness, o, m)
  }
}

// Trim upright parts to the section, keeping their cut ends closed. Tilted
// ventilator slats are kept whole up to the last one below the cut.
function section(group: Group, height: number) {
  const matrix = new Matrix4()
  for (const mesh of group.children) {
    if (!(mesh instanceof InstancedMesh)) continue
    let count = 0
    for (let i = 0; i < mesh.count; i++) {
      mesh.getMatrixAt(i, matrix)
      const e = matrix.elements
      const bottom = e[13] - e[5] / 2
      if (bottom >= height) continue
      if (e[13] + (e[5] + Math.abs(e[9])) / 2 > height) {
        if (e[9]) continue
        e[5] = height - bottom
        e[13] = (height + bottom) / 2
      }
      mesh.setMatrixAt(count++, matrix)
    }
    mesh.count = count
  }
}

export function buildHome(plan: PlanJSON, options: HomeOptions = {}): Group {
  const home = new Group()
  home.name = plan.id
  const cut = options.cutHeight ?? Infinity
  for (const level of plan.levels) {
    const m = createMaterials(options.style)
    const floor = new Group()
    floor.name = level.id
    floor.position.y = level.elevation_m
    home.add(floor)
    const slab = level.slab_thickness_m ?? 0.15
    const rooms: Footprint = []
    const finishes = new Set<MeshStandardMaterial>()
    for (const room of plan.rooms) {
      if (room.level_id !== level.id) continue
      // Normalize either winding and close the outline without mutating the plan.
      const polygon = union([room.polygon.map(p => [p.x, p.y] as [number, number])])
      rooms.push(...polygon)
      const tiled = ['bathroom', 'toilet', 'kitchen', 'utility', 'laundry'].includes(room.type)
      const finish = tiled ? m.tile : m.floor
      finishes.add(finish)
      floor.add(new Solid().slab(polygon, -slab, 0).mesh(room.id, finish))
    }

    const runs = plan.walls.filter(w => w.level_id === level.id)
      .map(w => wallRun(w, level, plan.openings))
    const { walls, base, backing, thresholds, skirting } = buildWalls(runs, rooms, cut)
    floor.add(walls.mesh('Walls', m.wall))
    if (slab > 0) {
      const foundation = new Solid()
      foundation.sides(backing, -slab, 0)
      foundation.cap(backing, -slab, false)
      floor.add(foundation.mesh('Foundation', m.foundation))
    }
    if (thresholds.length) {
      finishes.add(m.floor)
      floor.add(new Solid().slab(thresholds, 0, 0).mesh('Thresholds', m.floor))
    }
    if (base.length && finishes.size) {
      const contact = floorOcclusion(base)
      for (const finish of finishes) finish.aoMap = contact
    }
    if (skirting.length) {
      floor.add(new Solid().slab(skirting, 0, Math.min(0.095, cut)).mesh('Skirting', m.trim))
    }
    if (options.ceiling && cut >= level.height_m) {
      floor.add(new Solid().slab(rooms, level.height_m, level.height_m + 0.04).mesh('Ceiling', m.ceiling))
    }

    for (const { wall, start, direction, holes } of runs) {
      for (const { opening, bottom } of holes) {
        if (bottom >= cut) continue
        const unit = asset(opening, wall.thickness_m, m)
        if (Number.isFinite(cut)) section(unit, cut - bottom)
        const center = start.clone().addScaledVector(direction, opening.position_m)
        unit.name = opening.id
        unit.position.set(center.x, bottom, center.y)
        unit.rotation.y = -Math.atan2(direction.y, direction.x)
        floor.add(unit)
      }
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
    geometries.add(child.geometry)
    materials.add(child.material)
  })
  geometries.forEach(geometry => geometry.dispose())
  const maps = new Set([...materials].flatMap(material => [material.map, material.aoMap]))
  maps.forEach(map => map?.dispose())
  materials.forEach(material => material.dispose())
}
