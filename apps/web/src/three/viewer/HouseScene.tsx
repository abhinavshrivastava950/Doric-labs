import { useEffect, useLayoutEffect, useMemo } from 'react'
import { Canvas, useThree, type RootState } from '@react-three/fiber'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import { NeutralToneMapping, Object3D, PCFShadowMap } from 'three'
import type { PlanJSON } from '../planjson.ts'
import { buildHome, disposeHome, type HomeOptions } from '../builder/index.ts'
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

function House({ plan, options }: { plan: PlanJSON; options: HomeOptions }) {
  const home = useMemo(() => buildHome(plan, options), [plan, options])
  const get = useThree(state => state.get)
  useLayoutEffect(() => {
    const { gl, invalidate } = get()
    gl.shadowMap.autoUpdate = false
    gl.shadowMap.needsUpdate = true
    invalidate()
  }, [home, get])
  useEffect(() => () => disposeHome(home), [home])
  return <primitive object={home} />
}

/** The 3D house for a plan: camera, sun, soft ground shadow and the built home. */
export function HouseScene({ plan, options, view, reset, onCreated }: {
  plan: PlanJSON
  options: HomeOptions
  view: View
  reset: number
  onCreated?: (state: RootState) => void
}) {
  const bounds = useMemo(() => planBounds(plan), [plan])
  const sunTarget = useMemo(() => new Object3D(), [])
  const k = bounds.size / 10
  const reach = 8 * Math.max(k, 1)
  return (
    <Canvas onCreated={onCreated} orthographic frameloop="demand" dpr={[1, 1.75]} shadows={{ type: PCFShadowMap }}
      gl={{ antialias: true, toneMapping: NeutralToneMapping }}
      fallback={<p>WebGL 2 is required to preview this house.</p>}>
      <Camera bounds={bounds} view={view} reset={reset} />
      <hemisphereLight args={['#fffcf5', '#dcd7cc', 1.85]} />
      <directionalLight position={[bounds.cx + 1, 10, bounds.cz - 8]} intensity={0.55} color="#e8f0ff" />
      <primitive object={sunTarget} position={[bounds.cx, 0, bounds.cz]} />
      <directionalLight castShadow target={sunTarget}
        position={[bounds.cx - 3 * k, 14 * Math.max(k, 1), bounds.cz + 9 * k]} color="#fff3df" intensity={2.05}
        shadow-mapSize-width={2048} shadow-mapSize-height={2048}
        shadow-camera-left={-reach} shadow-camera-right={reach}
        shadow-camera-top={reach} shadow-camera-bottom={-reach}
        shadow-camera-near={0.1} shadow-camera-far={42 * Math.max(k, 1)}
        shadow-normalBias={0.012} shadow-bias={-0.00008} shadow-radius={5} />
      <mesh rotation-x={-Math.PI / 2} position={[bounds.cx, -0.153, bounds.cz]} receiveShadow>
        <planeGeometry args={[Math.max(120, 12 * bounds.size), Math.max(120, 12 * bounds.size)]} />
        <shadowMaterial transparent opacity={options.wireframe ? 0 : 0.14} color="#514634" />
      </mesh>
      <House plan={plan} options={options} />
    </Canvas>
  )
}
