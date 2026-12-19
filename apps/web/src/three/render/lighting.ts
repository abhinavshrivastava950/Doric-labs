import {
  MathUtils, Mesh, MeshBasicMaterial, PlaneGeometry, PMREMGenerator, Scene, Vector3,
  type WebGLRenderer,
} from 'three'
import { Sky } from 'three/addons/objects/Sky.js'

export type Lighting = 'day' | 'dusk'
export type Quality = 'low' | 'balanced' | 'high'

export const tiers = {
  low: { dpr: 1, shadow: 1024, sky: 64 },
  balanced: { dpr: 1.5, shadow: 2048, sky: 128 },
  high: { dpr: 2, shadow: 4096, sky: 256 },
}

export function autoQuality(gl: WebGLRenderer, coarse: boolean, cores: number): Quality {
  const { maxTextureSize, maxSamples } = gl.capabilities
  if (coarse || cores <= 4 || maxTextureSize < 8192) return 'low'
  if (maxSamples >= 8 && maxTextureSize >= 16384 && cores >= 8) return 'high'
  return 'balanced'
}

export const lighting = {
  day: {
    elevation: 30, sun: '#ffc67d', intensity: 4.6, exposure: 1.05,
    sky: '#e3efff', bounce: '#f7e7d3', fill: 1.37, environment: 0.075,
    overhead: '#fff0d7', overheadIntensity: 0.85, background: '#efede6', shadow: 0.12,
  },
  dusk: {
    elevation: 12, sun: '#ffa35e', intensity: 3.1, exposure: 1.05,
    sky: '#99b8fe', bounce: '#f8c597', fill: 1.0, environment: 0.08,
    overhead: '#ffcc86', overheadIntensity: 0.52, background: '#555d6a', shadow: 0.22,
  },
}

// Bearings are clockwise from the top of the plan (-Z).
export function sunDirection(azimuth: number, elevation: number) {
  return new Vector3().setFromSphericalCoords(1, MathUtils.degToRad(90 - elevation), MathUtils.degToRad(180 - azimuth))
}

export function bakeSky(gl: WebGLRenderer, sun: Vector3, size: number, time: Lighting) {
  if (!gl.extensions.has('EXT_color_buffer_float') && !gl.extensions.has('EXT_color_buffer_half_float')) return
  const scene = new Scene()
  const sky = new Sky()
  sky.scale.setScalar(100)
  // The directional light supplies the solar disk. Bound its radiance in
  // the indirect bake so a single hot texel cannot wash out a whole room.
  sky.material.fragmentShader = sky.material.fragmentShader.replace(
    '#include <tonemapping_fragment>', 'gl_FragColor.rgb = min(gl_FragColor.rgb, vec3(5.0));',
  )
  const uniforms = sky.material.uniforms
  uniforms.sunPosition.value = sun
  uniforms.turbidity.value = time === 'day' ? 4 : 8
  uniforms.rayleigh.value = time === 'day' ? 1.6 : 2.8
  uniforms.cloudCoverage.value = 0.32

  // Keep the bright horizon out of downward reflections.
  const ground = new Mesh(new PlaneGeometry(100, 100), new MeshBasicMaterial({ color: lighting[time].bounce }))
  ground.rotation.x = -Math.PI / 2
  ground.position.y = -0.5
  scene.add(sky, ground)
  const generator = new PMREMGenerator(gl)
  try {
    return generator.fromScene(scene, 0, 0.1, 100, { size })
  } finally {
    sky.geometry.dispose()
    sky.material.dispose()
    ground.geometry.dispose()
    ground.material.dispose()
    generator.dispose()
  }
}
