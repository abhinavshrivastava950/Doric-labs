import { BoxGeometry, Group, InstancedMesh, Matrix4, type MeshStandardMaterial } from 'three'

// Keep each assembly independently placeable, with one draw per finish.
export function assembly(name: string) {
  const batches = new Map<MeshStandardMaterial, Matrix4[]>()
  const cube = new BoxGeometry()
  function box(material: MeshStandardMaterial, w: number, h: number, d: number,
    x: number, y: number, z: number, transform?: Matrix4) {
    const matrix = new Matrix4().makeScale(w, h, d).setPosition(x, y, z)
    if (transform) matrix.premultiply(transform)
    const instances = batches.get(material) ?? []
    instances.push(matrix)
    batches.set(material, instances)
  }
  function finish(): Group {
    const group = new Group()
    group.name = name
    for (const [material, matrices] of batches) {
      const mesh = new InstancedMesh(cube, material, matrices.length)
      matrices.forEach((m, i) => mesh.setMatrixAt(i, m))
      mesh.castShadow = !material.transparent
      mesh.receiveShadow = true
      group.add(mesh)
    }
    return group
  }
  return { box, finish }
}
