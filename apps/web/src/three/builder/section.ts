import { Box3, InstancedMesh, Matrix4, Mesh, type BufferGeometry, type Group } from 'three'

// The structural kit merges independent solids by material into triangle soup.
// Join faces by position (normals and UVs split the vertices at sharp edges).
function belowCut(geometry: BufferGeometry, cut: number) {
  if (geometry.index) return geometry
  const p = geometry.attributes.position
  const owner = new Map<string, number>()
  const parent = Array.from({ length: p.count / 3 }, (_, i) => i)
  function root(i: number) {
    while (parent[i] !== i) {
      parent[i] = parent[parent[i]]
      i = parent[i]
    }
    return i
  }
  for (let i = 0; i < p.count; i++) {
    const triangle = Math.floor(i / 3)
    const key = [p.getX(i), p.getY(i), p.getZ(i)].join(',')
    const neighbor = owner.get(key)
    if (neighbor === undefined) owner.set(key, triangle)
    else parent[root(triangle)] = root(neighbor)
  }
  const keep = new Set<number>()
  for (let i = 0; i < p.count; i++) {
    if (p.getY(i) < cut) keep.add(root(Math.floor(i / 3)))
  }
  const indices: number[] = []
  for (let i = 0; i < p.count; i += 3) {
    if (keep.has(root(i / 3))) indices.push(i, i + 1, i + 2)
  }
  if (indices.length === p.count) return geometry
  return geometry.setIndex(indices).toNonIndexed()
}

// Catalog assemblies are upright (only yaw and scale on their ancestors).
// Shorten upright boxes in place, leaving a closed top at the section.
export function section(group: Group, height: number) {
  if (!Number.isFinite(height)) return
  group.updateMatrixWorld()
  const matrix = new Matrix4()
  const box = new Box3()
  const remove: Mesh[] = []
  group.traverse(mesh => {
    if (!(mesh instanceof Mesh)) return
    const world = mesh.matrixWorld.elements
    const cut = (height - world[13]) / world[5]
    const geometry = mesh.geometry
    geometry.computeBoundingBox()
    const bounds = geometry.boundingBox
    if (mesh instanceof InstancedMesh) {
      let count = 0
      for (let i = 0; i < mesh.count; i++) {
        mesh.getMatrixAt(i, matrix)
        const e = matrix.elements
        box.copy(bounds).applyMatrix4(matrix)
        const bottom = box.min.y
        if (bottom >= cut) continue
        // Float32 instance transforms can round a pre-trimmed top just above the cut.
        if (box.max.y > cut + 1e-6) {
          // Inclined blades and curved grill details end at the last complete unit.
          if (geometry.type !== 'BoxGeometry' || e[1] || e[9]) continue
          e[5] = cut - bottom
          e[13] = (cut + bottom) / 2
        }
        mesh.setMatrixAt(count++, matrix)
      }
      mesh.count = count
      mesh.boundingBox = null
      mesh.boundingSphere = null
      if (!count) remove.push(mesh)
    } else if (bounds.min.y >= cut) {
      remove.push(mesh)
    } else if (bounds.max.y > cut) {
      mesh.geometry = belowCut(geometry, cut)
      if (mesh.geometry !== geometry) geometry.dispose()
      const positions = mesh.geometry.attributes.position
      for (let i = 0; i < positions.count; i++) {
        if (positions.getY(i) > cut) positions.setY(i, cut)
      }
      mesh.geometry.computeBoundingBox()
      mesh.geometry.computeBoundingSphere()
    }
  })
  for (const mesh of remove) mesh.removeFromParent()
}
