import { Group, Mesh, MeshStandardMaterial, Plane, Vector3 } from 'three'
import { sectionFaces, wallRun } from '../builder/walls.ts'
import { Solid } from '../builder/solid.ts'
import { disposeHome, type HomeOptions } from '../builder/index.ts'
import { neutralMaterials } from '../parts/structure/index.ts'
import type { PlanJSON } from '../planjson.ts'
import type { Style } from '../presets/index.ts'

export type Layers = Pick<HomeOptions, 'ceiling' | 'wireframe' | 'cutHeight'>

export function createLayers(home: Group, plan: PlanJSON, style: Style) {
  const levels = home.children.map((floor, index) => {
    const level = plan.levels[index]
    const plane = new Plane(new Vector3(0, -1, 0))
    const planes = [plane]
    const meshes: Mesh[] = []
    floor.traverse(child => {
      if (child instanceof Mesh) meshes.push(child)
    })
    let cap: Group | undefined
    let height: number | undefined
    function section(cut: number) {
      if (cap && cut === height) return
      const runs = plan.walls.filter(w => w.level_id === level.id && (w.height_m ?? level.height_m) > cut)
        .map(w => wallRun(w, level, plan.openings))
      const faces = sectionFaces(runs, cut, style)
      const materials = neutralMaterials(style)
      if (cap) {
        disposeHome(cap)
        floor.remove(cap)
      }
      height = cut
      cap = new Group()
      const core = new Solid(), plaster = new Solid()
      core.cap(faces.core, cut, true)
      plaster.cap(faces.plaster, cut, true)
      cap.add(core.mesh('Masonry', materials.masonry!), plaster.mesh('Plaster', materials.innerPlaster!))
      floor.add(cap)
    }
    return ({ ceiling, wireframe = false, cutHeight }: Layers) => {
      const cut = cutHeight !== undefined && Number.isFinite(cutHeight)
      if (cut) {
        plane.constant = level.elevation_m + cutHeight
        section(cutHeight)
      }
      if (cap) {
        cap.visible = cut
        for (const mesh of cap.children) if (mesh instanceof Mesh) mesh.material.wireframe = wireframe
      }
      // A world-space clipping plane can only be shared within one storey.
      const local = new Map<MeshStandardMaterial, MeshStandardMaterial>()
      for (const mesh of meshes) {
        if (mesh.userData.ceiling) mesh.visible = !!ceiling && !cut
        if (!(mesh.material instanceof MeshStandardMaterial)) continue
        let material = mesh.material
        if (cut && material.clippingPlanes && material.clippingPlanes[0] !== plane) {
          const copy = local.get(material) ?? material.clone()
          local.set(material, copy)
          mesh.material = copy
          material = copy
        }
        material.wireframe = wireframe
        material.clippingPlanes = cut ? planes : null
        material.clipShadows = cut
      }
    }
  })
  return (layers: Layers) => levels.forEach(update => update(layers))
}
