import {
  BufferAttribute, Mesh, MeshStandardMaterial, type BufferGeometry, type Group, type Texture, type WebGLProgramParametersWithUniforms,
} from 'three'

// Each storey has a floor AO map in metre coordinates. Sample into the room
// along the plaster normal so only adjacent walls darken vertical corners.
export function wallOcclusion(home: Group) {
  let ground: Texture | undefined
  const lowest = home.children.reduce((a, b) => a.userData.slabBottom <= b.userData.slabBottom ? a : b)
  for (const level of home.children) {
    const floor = level.children.find((child): child is Mesh<BufferGeometry, MeshStandardMaterial> =>
      child instanceof Mesh && child.material instanceof MeshStandardMaterial && child.material.aoMap !== null)
    const map = floor?.material.aoMap
    if (!map) continue
    if (level === lowest) ground = map

    const walls = level.children.find(child => child.userData.catalogId?.startsWith('wall.partition.'))
    if (!(walls instanceof Mesh) || !(walls.material instanceof MeshStandardMaterial)) continue
    const { position, normal } = walls.geometry.attributes
    const uv = new BufferAttribute(new Float32Array(position.count * 2), 2)
    for (let i = 0; i < position.count; i++) {
      if (Math.abs(normal.getY(i)) > 0.5) {
        uv.setXY(i, -map.offset.x / map.repeat.x, -map.offset.y / map.repeat.y)
        continue
      }
      const offset = 0.015 + 0.27 * Math.min(1, position.getY(i) / 2.2)
      uv.setXY(i, position.getX(i) + offset * normal.getX(i), position.getZ(i) + offset * normal.getZ(i))
    }
    walls.geometry.setAttribute('uv1', uv)
    // The unshaded plaster is shared between storeys, but their maps differ.
    const plaster = walls.material.clone()
    plaster.aoMap = map.clone()
    plaster.aoMap.channel = 1
    walls.material = plaster
  }
  return ground
}

// The orthographic canvas ends inside the surrounding paper margin.
export function fadeGroundShadow(shader: WebGLProgramParametersWithUniforms) {
  const varying = 'varying vec2 vScreen;\n'
  shader.vertexShader = varying + shader.vertexShader.replace(
    '#include <project_vertex>', '#include <project_vertex>\n vScreen = gl_Position.xy;',
  )
  shader.fragmentShader = varying + shader.fragmentShader.replace(
    '#include <fog_fragment>', 'gl_FragColor.a *= 1.0 - smoothstep(0.72, 1.0, max(abs(vScreen.x), abs(vScreen.y)));',
  )
}
