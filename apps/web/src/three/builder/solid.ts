import {
  BufferGeometry, Float32BufferAttribute, Mesh, ShapeUtils, Vector2,
  type Material,
} from 'three'

export type XY = [number, number]
export type Footprint = XY[][][]

// Accumulate hard-edged faces into one static mesh. polyclip returns closed
// CCW outlines and CW holes in plan XY, which maps to a downward normal in XZ.
export class Solid {
  private positions: number[] = []
  private uvs: number[] = []

  sides(polygons: Footprint, bottom: number, top: number, finish?: (a: XY, b: XY) => Solid) {
    if (bottom === top) return
    for (const ring of polygons.flat()) {
      for (let i = 1; i < ring.length; i++) {
        const [x, z] = ring[i - 1], [u, v] = ring[i]
        const len = Math.hypot(u - x, v - z)
        const target = finish?.(ring[i - 1], ring[i]) ?? this
        target.positions.push(
          x, bottom, z, x, top, z, u, top, v,
          x, bottom, z, u, top, v, u, bottom, v,
        )
        target.uvs.push(0, bottom, 0, top, len, top, 0, bottom, len, top, len, bottom)
      }
    }
  }

  cap(polygons: Footprint, y: number, up: boolean) {
    for (const polygon of polygons) {
      const [outline, ...holes] = polygon.map(ring =>
        ring.slice(0, -1).map(([a, b]) => new Vector2(a, b)))
      const vertices = outline.concat(...holes)
      for (const [a, b, c] of ShapeUtils.triangulateShape(outline, holes)) {
        for (const index of up ? [a, c, b] : [a, b, c]) {
          const p = vertices[index]
          this.positions.push(p.x, y, p.y)
          this.uvs.push(p.x, p.y)
        }
      }
    }
  }

  slab(polygons: Footprint, bottom: number, top: number) {
    this.sides(polygons, bottom, top)
    this.cap(polygons, top, true)
    if (bottom < top) this.cap(polygons, bottom, false)
    return this
  }

  mesh(name: string, material: Material) {
    const geometry = new BufferGeometry()
    geometry.setAttribute('position', new Float32BufferAttribute(this.positions, 3))
    geometry.setAttribute('uv', new Float32BufferAttribute(this.uvs, 2))
    geometry.computeVertexNormals()
    const mesh = new Mesh(geometry, material)
    mesh.name = name
    mesh.castShadow = mesh.receiveShadow = true
    return mesh
  }
}
