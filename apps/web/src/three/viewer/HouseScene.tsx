import { useEffect, useLayoutEffect, useMemo, useState } from 'react'
import { Canvas, useThree, type RootState } from '@react-three/fiber'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import { ACESFilmicToneMapping, Object3D, PCFShadowMap, PlaneGeometry, type Texture } from 'three'
import type { PlanJSON } from '../planjson.ts'
import { buildHome, disposeHome, type HomeOptions } from '../builder/index.ts'
import { autoQuality, bakeSky, lighting, sunDirection, tiers, type Lighting, type Quality } from '../render/lighting.ts'
import { fadeGroundShadow, wallOcclusion } from '../render/occlusion.ts'
import { RenderSettings } from './RenderSettings.tsx'
import { createLayers, type Layers } from './layers.ts'
import { defaultStyle } from '../presets/index.ts'
import { planBounds, type PlanBounds, type View } from './bounds.ts'

function Camera({ bounds, view, reset }: { bounds: PlanBounds; view: View; reset: number }) {
  const { get, size } = useThree()
  useLayoutEffect(() => {
    const { camera, gl, invalidate } = get()
    // The canvas can report 0 x 0 on its first layout (e.g. when lazy-loaded);
    // fitting to that would set zoom 0 and leave the view blank.
    if (!size.width || !size.height) return
    const orbit = new OrbitControls(camera, gl.domElement)
    const top = view === 'Plan'
    const { cx, cz, width, depth, size: s } = bounds
    orbit.enableRotate = !top
    orbit.maxPolarAngle = Math.PI / 2 - 0.01
    orbit.target.set(cx, top ? 0 : 1.3, cz)
    if (top) camera.position.set(cx, 2.2 * s + 4, cz + 0.001)
    else camera.position.set(cx + 0.7 * s, 1.8 * s, cz + 1.3 * s)
    // Fit the house to the canvas (ratios tuned on the 10 x 8 m example house).
    const fit = top
      ? Math.min(size.width / (1.18 * width), size.height / (1.18 * depth))
      : Math.min(size.width / (0.78 * (width + depth)), size.height / (0.7 * (width + depth)))
    camera.zoom = fit
    orbit.minZoom = fit * 0.5
    orbit.maxZoom = fit * 6
    camera.updateProjectionMatrix()
    orbit.update()
    const redraw = () => invalidate()
    orbit.addEventListener('change', redraw)
    redraw()
    // On-demand rendering: make sure a frame is drawn once layout settles.
    const frame = requestAnimationFrame(redraw)
    return () => {
      cancelAnimationFrame(frame)
      orbit.removeEventListener('change', redraw)
      orbit.dispose()
    }
  }, [bounds, view, reset, get, size.width, size.height])
  return null
}

function Contact({ map, y, color }: { map: Texture; y: number; color: string }) {
  const plane = useMemo(() => {
    const width = 1 / map.repeat.x, depth = 1 / map.repeat.y
    const geometry = new PlaneGeometry(width, depth).rotateX(-Math.PI / 2)
    geometry.translate((0.5 - map.offset.x) * width, 0, (0.5 - map.offset.y) * depth)
    const { position, uv } = geometry.attributes
    for (let i = 0; i < position.count; i++) uv.setXY(i, position.getX(i), position.getZ(i))
    return geometry
  }, [map])
  useEffect(() => () => plane.dispose(), [plane])
  return (
    <mesh geometry={plane} position-y={y}>
      <meshBasicMaterial color={color} toneMapped={false} aoMap={map} aoMapIntensity={0.75} />
    </mesh>
  )
}

interface SceneProps extends Layers {
  plan: PlanJSON
  options: HomeOptions
  bounds: PlanBounds
  time: Lighting
  quality: Quality
  azimuth: number
}

function House({ plan, options, bounds, time, quality, azimuth, ceiling, cutHeight, wireframe }: SceneProps) {
  const style = typeof options.style === 'string' ? options.style : options.style?.style ?? defaultStyle
  const floors = options.floors
  const { home, contact, updateLayers } = useMemo(() => {
    const home = buildHome(plan, { style, floors, ceiling: true })
    const contact = wallOcclusion(home)
    return { home, contact, updateLayers: createLayers(home, plan, style) }
  }, [plan, style, floors])
  useEffect(() => () => disposeHome(home), [home])

  const get = useThree(state => state.get)
  const light = lighting[time]
  const { shadow, sky } = tiers[quality]
  const sun = useMemo(() => sunDirection(azimuth, light.elevation), [azimuth, light])
  const target = useMemo(() => new Object3D(), [])
  const ground = Math.min(...plan.levels.map(l => l.elevation_m - (l.slab_thickness_m ?? 0.15))) - 0.003
  const height = Math.max(...plan.levels.map(l => l.elevation_m + l.height_m)) - ground
  const { cx, cz, width, depth } = bounds
  const reach = Math.hypot(width, depth, height) / 2 + 0.8
  const distance = reach + height / sun.y
  const centerY = ground + height / 2

  useLayoutEffect(() => {
    const { gl, scene, invalidate } = get()
    let env: ReturnType<typeof bakeSky>
    function refreshSky() {
      env?.dispose()
      env = bakeSky(gl, sun, sky, time)
      scene.environment = env?.texture ?? null
      scene.environmentIntensity = light.environment
      gl.toneMappingExposure = light.exposure
      gl.shadowMap.needsUpdate = true
      invalidate()
    }
    refreshSky()
    gl.domElement.addEventListener('webglcontextrestored', refreshSky)
    return () => {
      gl.domElement.removeEventListener('webglcontextrestored', refreshSky)
      scene.environment = null
      env?.dispose()
    }
  }, [get, sun, sky, time, light])

  useLayoutEffect(() => {
    const { gl, invalidate } = get()
    updateLayers({ ceiling, cutHeight, wireframe })
    gl.localClippingEnabled = cutHeight !== undefined
    gl.shadowMap.autoUpdate = false
    gl.shadowMap.needsUpdate = true
    invalidate()
  }, [get, updateLayers, ceiling, cutHeight, wireframe, sun, shadow])

  return (
    <>
      <color attach="background" args={[light.background]} />
      <hemisphereLight args={[light.sky, light.bounce, light.fill]} />
      <directionalLight key={quality === 'low' ? 'fill' : 'soft'} target={target}
        position={[cx + reach * 0.05, centerY + 2 * reach, cz - reach * 0.08]}
        castShadow={quality !== 'low'} shadow-mapSize-width={1024} shadow-mapSize-height={1024}
        shadow-camera-left={-reach} shadow-camera-right={reach}
        shadow-camera-top={reach} shadow-camera-bottom={-reach}
        shadow-camera-near={0.1} shadow-camera-far={4 * reach}
        shadow-normalBias={0.01} shadow-radius={56 / reach} shadow-intensity={0.62}
        onUpdate={lamp => lamp.shadow.camera.updateProjectionMatrix()}
        color={light.overhead} intensity={light.overheadIntensity} />
      <primitive object={target} position={[cx, centerY, cz]} />
      <directionalLight key={shadow} castShadow target={target}
        position={[cx + sun.x * distance, centerY + sun.y * distance, cz + sun.z * distance]}
        color={light.sun} intensity={light.intensity}
        shadow-mapSize-width={shadow} shadow-mapSize-height={shadow}
        shadow-camera-left={-reach} shadow-camera-right={reach}
        shadow-camera-top={reach} shadow-camera-bottom={-reach}
        shadow-camera-near={distance - reach} shadow-camera-far={2 * distance + reach}
        shadow-normalBias={0.005} shadow-bias={-0.00008} shadow-radius={0.012 * shadow / reach}
        onUpdate={lamp => lamp.shadow.camera.updateProjectionMatrix()} />
      {!wireframe && <>
        {contact && <Contact map={contact} y={ground} color={light.background} />}
        <mesh rotation-x={-Math.PI / 2} position={[cx, ground + 0.001, cz]} receiveShadow>
          <planeGeometry args={[4 * distance, 4 * distance]} />
          <shadowMaterial transparent onBeforeCompile={fadeGroundShadow}
            opacity={light.shadow} color="#242535" toneMapped={false} />
        </mesh>
      </>}
      <primitive object={home} />
    </>
  )
}

export function HouseScene({
  plan, options, view, reset, onCreated, lighting, quality, azimuth = 242,
  ceiling = options.ceiling, cutHeight = options.cutHeight, wireframe = options.wireframe,
}: Layers & {
  plan: PlanJSON
  options: HomeOptions
  view: View
  reset: number
  onCreated?: (state: RootState) => void
  lighting?: Lighting
  quality?: Quality
  /** Sun bearing in degrees clockwise from plan up. */
  azimuth?: number
}) {
  const bounds = useMemo(() => planBounds(plan), [plan])
  const [automatic, setAutomatic] = useState<Quality>()
  const [selected, setSelected] = useState<Quality | 'auto'>('auto')
  const [time, setTime] = useState<Lighting>('day')
  const tier = quality ?? (selected === 'auto' ? automatic : selected)
  return (
    <div className="house-viewer" data-light={lighting ?? time}>
      <Canvas onCreated={state => {
        setAutomatic(autoQuality(state.gl, matchMedia('(pointer: coarse)').matches, navigator.hardwareConcurrency))
        onCreated?.(state)
      }} orthographic frameloop="demand" dpr={[1, tier ? tiers[tier].dpr : 1]} shadows={{ type: PCFShadowMap }}
        gl={{ antialias: true, toneMapping: ACESFilmicToneMapping }}
        fallback={<p>WebGL 2 is required to preview this house.</p>}>
        <Camera bounds={bounds} view={view} reset={reset} />
        {tier && <House plan={plan} options={options} bounds={bounds}
          ceiling={ceiling} wireframe={wireframe} cutHeight={cutHeight}
          time={lighting ?? time} quality={tier} azimuth={azimuth} />}
      </Canvas>
      {automatic && <RenderSettings time={lighting ?? time} quality={quality ?? selected} automatic={automatic}
        onTime={lighting ? undefined : setTime} onQuality={quality ? undefined : setSelected} />}
    </div>
  )
}
