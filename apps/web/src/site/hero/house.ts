import {
  BoxGeometry,
  Color,
  CylinderGeometry,
  Group,
  InstancedMesh,
  MeshStandardMaterial,
  Object3D,
  Vector3,
  type BufferGeometry,
} from 'three'

const plaster = '#f6f4ee'
const limestone = '#dad6cb'
const frame = '#342e27'
const oak = '#996b47'
const shadow = '#594435'

export function courtyardHouse() {
  let seed = 540
  function random() {
    seed = (seed * 16807) % 2147483647
    return seed / 2147483647
  }

  const stone = new MeshStandardMaterial({ roughness: 0.88 })
  // Shade the plaster, timber grain and glass without texture downloads.
  stone.onBeforeCompile = (shader) => {
    shader.vertexShader =
      'varying vec3 local;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\nlocal = (instanceMatrix * vec4(position, 1.)).xyz;',
      )
    shader.fragmentShader =
      `
      varying vec3 local;
      float grain(vec3 p) {
        vec3 q = fract(p * vec3(.1031,.11369,.13787));
        q += dot(q, q.yzx + 19.19);
        return fract((q.x + q.y) * q.z);
      }
    ` +
      shader.fragmentShader.replace(
        '#include <color_fragment>',
        `
      #include <color_fragment>
      float y = mod(local.y-.23,2.86);
      float speckle = grain(floor(local*128.));
      float pigment = grain(floor(local*vec3(36.,2.,36.)));
      diffuseColor.rgb *= .89 + .22*speckle;
      if (diffuseColor.b > diffuseColor.r*1.02) {
        diffuseColor.rgb *= .38 + .25*pigment + 1.9*smoothstep(.25,2.8,y);
        diffuseColor.rgb += .016 * step(.79,fract(local.x+local.z-y*.51));
      } else if (diffuseColor.r > diffuseColor.b*2.) {
        diffuseColor.rgb *= .76 + .48*pigment;
      }
      if (y > .001 && y < 2.579 && abs(dFdx(local.y)) + abs(dFdy(local.y)) > .00001) {
        diffuseColor.rgb *= (.54 + .46*smoothstep(0.,.58,y)) *
          (.35 + .65*smoothstep(0.,.76,2.58-y));
      }
    `,
      )
  }
  const cube = new BoxGeometry()
  const twig = new CylinderGeometry(0.65, 1, 1, 5)
  const leaf = new CylinderGeometry(0, 1, 1, 4)
  const dummy = new Object3D()

  // Batch by construction stage. Each stage rises about the ground plane.
  function stage() {
    const group = new Group()
    const batches = new Map<BufferGeometry, { matrix: typeof dummy.matrix; color: Color }[]>()
    function add(shape: BufferGeometry, paint: string, variation = 0) {
      dummy.updateMatrix()
      const batch = batches.get(shape) ?? []
      const color = new Color(paint).multiplyScalar(1 + (random() - 0.5) * variation)
      batch.push({ matrix: dummy.matrix.clone(), color })
      batches.set(shape, batch)
    }
    function block(
      x: number,
      y: number,
      z: number,
      w: number,
      h: number,
      d: number,
      paint = plaster,
      variation = 0,
    ) {
      dummy.position.set(x + w / 2, y + h / 2, z + d / 2)
      dummy.scale.set(w, h, d)
      dummy.rotation.set(0, 0, 0)
      add(cube, paint, variation)
    }
    function garden(x: number, z: number, size: number) {
      function branch(at: Vector3, height: number, radius: number, depth: number) {
        const end = new Vector3((random() - 0.5) * 1.8, 0.2 + random() * 0.72, (random() - 0.5) * 1.8)
        if (depth === 3) end.set(0.09, 0.74, 0.04)
        end.multiplyScalar(height).add(at)
        dummy.position.lerpVectors(at, end, 0.5)
        dummy.scale.set(radius, at.distanceTo(end), radius)
        dummy.quaternion.setFromUnitVectors(new Vector3(0, 1, 0), end.clone().sub(at).normalize())
        add(twig, '#574433', 0.4)
        if (depth) {
          for (let i = 0; i < 4; i++) branch(end, height * 0.78, radius * 0.49, depth - 1)
        } else {
          for (let i = 0; i < 36; i++) {
            dummy.position
              .set(random() - 0.5, random() - 0.5, random() - 0.5)
              .multiplyScalar(size * 0.5)
              .add(end)
            dummy.rotation.set(random() * 4, random() * 4, random() * 4)
            dummy.scale.set(0.038 * size, 0.103 * size, 0.029 * size)
            add(leaf, i % 2 ? '#777a49' : '#505d34', 1)
          }
        }
      }
      branch(new Vector3(x, 0.04, z), size, 0.042 * size, 3)
    }
    function roof(x: number, y: number, z: number, w: number, d: number) {
      block(x, y, z, w, 0.27, d)
      block(x + 0.06, y + 0.27, z + 0.06, w - 0.12, 0.018, d - 0.12, limestone)
      for (let i = 1; i < w - 1; i++)
        block(x + i, y + 0.288, z + 0.08, 0.009, 0.002, d - 0.16, '#aaa79d')
      for (let i = 1; i < d - 1; i++)
        block(x + 0.08, y + 0.288, z + i, w - 0.16, 0.002, 0.009, '#aaa79d')
      for (const a of [x, x + w - 0.08]) block(a, y + 0.27, z, 0.08, 0.09, d)
      for (const b of [z, z + d - 0.08]) block(x + 0.08, y + 0.27, b, w - 0.16, 0.09, 0.08)
    }
    function screen(x: number, y: number, z: number, w: number, side = false) {
      const slats = Math.round(w / 0.093)
      block(x, y, z, side ? 0.09 : w, 2.58, side ? w : 0.09, shadow)
      for (let i = 0; i < slats; i++) {
        const t = (i * w) / slats
        block(
          x + (side ? 0.08 : t),
          y,
          z + (side ? t : 0.08),
          side ? 0.08 : 0.067,
          2.58,
          side ? 0.067 : 0.08,
          oak,
          0.5,
        )
      }
    }
    function glazing(x: number, y: number, z: number, w: number, n: number, side = false) {
      function piece(
        u: number,
        v: number,
        offset: number,
        a: number,
        b: number,
        d: number,
        color: string,
      ) {
        block(
          x + (side ? offset : u),
          y + v,
          z + (side ? u : offset),
          side ? d : a,
          b,
          side ? a : d,
          color,
        )
      }
      piece(0, 0, 0, w, 2.58, 0.04, frame)
      for (let i = 0; i < n; i++) {
        const width = w / n
        const u = i * width
        piece(u, 0.08, 0.04, width, 2.4, 0.025, ['#5f696a', '#50595d', '#727c7e', '#4d5254'][i % 4])
        if (i === 0 || i === n - 1) {
          for (let j = 0; j < 10; j++)
            piece(u + 0.058 * j, 0.08, 0.067, 0.055, 2.39, 0.012, j % 2 ? '#c5bba6' : '#ddd6c7')
        }
        piece(u, 0, 0.04, 0.052, 2.58, 0.105, frame)
        piece(u + 0.053, 0.08, 0.066, 0.014, 2.39, 0.02, limestone)
      }
      piece(w - 0.05, 0, 0.04, 0.05, 2.58, 0.105, frame)
      for (const h of [0, 2.5]) piece(0, h, 0.04, w, 0.08, 0.11, frame)
    }
    function finish() {
      for (const [geometry, batch] of batches) {
        const mesh = new InstancedMesh(geometry, stone, batch.length)
        batch.forEach(({ matrix, color }, i) => {
          mesh.setMatrixAt(i, matrix)
          mesh.setColorAt(i, color)
        })
        mesh.castShadow = mesh.receiveShadow = true
        group.add(mesh)
      }
      return group
    }
    return { block, garden, roof, screen, glazing, finish }
  }

  const rear = stage()
  rear.block(-6, 0, -5, 12, 0.23, 5.8, limestone)
  rear.block(-6, 0.23, -5, 11.75, 2.58, 4.94)
  rear.glazing(-5.8, 0.23, -0.05, 4.65, 4)
  rear.screen(-1.15, 0.23, -0.05, 1.25)
  rear.block(0.1, 0.23, -0.05, 1.12, 2.58, 0.03, shadow)
  rear.block(1.04, 0.96, 0, 0.029, 1.25, 0.07, limestone)
  rear.block(1.22, 0.23, -0.05, 0.68, 2.58, 0.84)
  rear.glazing(1.9, 0.23, -0.05, 3.85, 4)
  rear.screen(5.75, 0.23, -5, 2.2, true)
  rear.glazing(5.75, 0.23, -2.8, 2.8, 3, true)
  rear.block(-6, 0.23, -0.06, 0.2, 2.58, 0.86)
  rear.roof(-6.12, 2.81, -5.14, 12.26, 6.06)
  rear.block(-5.88, 3.09, -4.82, 7.38, 2.58, 4.55)
  rear.screen(-5.88, 3.09, -0.27, 1.68)
  rear.glazing(-4.2, 3.09, -0.27, 5.7, 5)
  rear.glazing(1.5, 3.09, -4.82, 4.7, 4, true)
  rear.block(-5.99, 3.09, -0.27, 0.14, 2.58, 1.12)
  rear.block(1.5, 3.09, -4.82, 0.15, 2.58, 1.21)
  rear.roof(-6.12, 5.67, -5.14, 8.46, 6.06)
  for (let i = 0; i < 15; i++) rear.block(0.12 + i * 0.145, 3.09, 0.64, 0.071, 2.58, 0.23, oak, 0.36)
  rear.block(-4.9, 5.99, -4.1, 1.23, 0.68, 0.81, limestone)
  rear.block(-4.95, 6.67, -4.15, 1.33, 0.08, 0.91, plaster)
  rear.garden(-6.96, 0.82, 1.9)
  rear.garden(6.85, -1.08, 1.46)
  for (let i = 0; i < 8; i++) {
    const a = i * 0.52
    rear.block(6.05, 0.01, -4.7 + a, 0.74, 0.31 + random() * 0.24, 0.55, '#73744e', 0.29)
  }
  // A recessed roof light and slender steel balcony rail.
  rear.block(-2.8, 5.974, -3.84, 2.6, 0.11, 1.48, plaster)
  for (let i = 0; i < 3; i++) rear.block(-2.73 + i * 0.83, 6.084, -3.77, 0.8, 0.012, 1.34, '#546167')
  for (let i = 0; i < 30; i++) rear.block(2.21, 3.15, -4.95 + i * 0.19, 0.024, 0.88, 0.024, frame)
  for (let i = 0; i < 12; i++) rear.block(-4.17 + i * 0.38, 3.1, 0.74, 0.028, 0.91, 0.028, frame)
  rear.block(-4.17, 4.01, 0.74, 4.3, 0.04, 0.04, frame)
  rear.block(2.21, 4.03, -4.95, 0.032, 0.038, 5.7, frame)
  rear.block(2.18, 3.15, 0.74, 0.04, 0.91, 0.04, frame)

  const wing = stage()
  wing.block(2, 0, 0.8, 4, 0.23, 4.2, limestone)
  wing.block(2, 0.23, 0, 3.76, 2.58, 4.43)
  wing.screen(5.76, 0.23, 0, 1.38, true)
  wing.glazing(5.76, 0.23, 1.38, 3.05, 3, true)
  wing.glazing(2.12, 0.23, 4.43, 2.35, 2)
  wing.screen(4.47, 0.23, 4.43, 1.29)
  wing.block(2, 0.23, 4.43, 0.14, 2.58, 0.56)
  wing.block(5.76, 0.23, 4.43, 0.16, 2.58, 0.56)
  wing.roof(1.88, 2.81, 0.92, 4.26, 4.22)
  for (let i = 0; i < 3; i++) {
    wing.block(1.97, 0.08 * i, 5 + (2 - i) * 0.29, 4.04, 0.08, 0.29, limestone)
  }
  wing.garden(6.6, 3.9, 0.95)
  const front = stage()
  front.block(-6, 0, 0.8, 3.65, 0.23, 4.2, limestone)
  front.block(-6, 0.23, 0, 3.65, 2.58, 4.31)
  front.glazing(-5.83, 0.23, 4.31, 3.26, 3)
  front.block(-6, 0.23, 4.31, 0.17, 2.58, 0.68)
  front.block(-2.57, 0.23, 4.31, 0.22, 2.58, 0.68)
  front.screen(-2.35, 0.23, 0.05, 4.26, true)
  front.roof(-6.12, 2.81, 0.92, 4, 4.22)
  for (let i = 0; i < 10; i++)
    front.block(-2.35, 0.008, 0.81 + i * 0.42, 4.35, 0.2 - i * 0.018, 0.41, limestone, 0.09)
  front.garden(-1.57, 3.55, 1.35)
  return [rear.finish(), wing.finish(), front.finish()]
}
