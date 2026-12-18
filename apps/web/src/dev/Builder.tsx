import { useEffect, useLayoutEffect, useMemo, useState } from 'react'
import { Canvas, useThree } from '@react-three/fiber'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import { NeutralToneMapping, Object3D, PCFShadowMap } from 'three'
import { Box, Boxes, Cuboid, Layers2, RotateCcw, SquareDashed, SquareStack } from 'lucide-react'
import fixture from '../../../../packages/plan-schema/examples/simple-house.json'
import { isPlanJSON, type PlanJSON } from '../three/planjson.ts'
import { buildHome, disposeHome, type HomeOptions } from '../three/builder/index.ts'
import { modern, warmWood } from '../three/materials.ts'
import './builder.css'

if (!isPlanJSON(fixture)) throw new Error('Invalid simple-house fixture')
const plan: PlanJSON = fixture

type View = 'Orbit' | 'Plan'
function Camera({ view, reset }: { view: View; reset: number }) {
  const { get, size } = useThree()
  useLayoutEffect(() => {
    const { camera, gl, invalidate } = get()
    const orbit = new OrbitControls(camera, gl.domElement)
    const top = view === 'Plan'
    orbit.enableRotate = !top
    orbit.maxPolarAngle = Math.PI / 2 - 0.01
    orbit.target.set(5, top ? 0 : 1.3, 4)
    if (top) camera.position.set(5, 22, 4.001)
    else camera.position.set(12, 18, 17)
    const fit = Math.min(size.width / (top ? 11.8 : 14), size.height / (top ? 9.4 : 12.6))
    camera.zoom = fit
    orbit.minZoom = fit * 0.5
    orbit.maxZoom = fit * 6
    camera.updateProjectionMatrix()
    orbit.update()
    const redraw = () => invalidate()
    orbit.addEventListener('change', redraw)
    redraw()
    return () => {
      orbit.removeEventListener('change', redraw)
      orbit.dispose()
    }
  }, [view, reset, get, size.width, size.height])
  return null
}

function House({ options }: { options: HomeOptions }) {
  const home = useMemo(() => buildHome(plan, options), [options])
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

export function Builder() {
  const sunTarget = useMemo(() => new Object3D(), [])
  const [view, setView] = useState<View>('Orbit')
  const [reset, setReset] = useState(0)
  const [options, setOptions] = useState<HomeOptions>({ style: modern })
  const { ceiling, cutHeight, wireframe } = options
  return (
    <main>
      <header>
        <div className="identity">
          <svg width="28" height="30" viewBox="0 0 28 30" fill="currentColor" aria-hidden="true">
            <path d="M1 1h26v3H1zM3 5h22l-2 3H5zM6 10h3l-.6 16H5.5zm6.5 0h3l.2 16h-3.4zM19 10h3l.5 16h-2.9zM3 27h22v2H3z" />
          </svg>
          Doric Labs
        </div>
        <div className="title">Simple house</div>
        <nav aria-label="Camera">
          <button aria-pressed={view === 'Orbit'} onClick={() => setView('Orbit')}><Box />Orbit</button>
          <button aria-pressed={view === 'Plan'} onClick={() => setView('Plan')}><SquareDashed />Plan</button>
          <button aria-label="Reset camera" title="Reset camera" onClick={() => setReset(reset + 1)}>
            <RotateCcw />
          </button>
        </nav>
      </header>
      <section aria-label="3D house">
        <Canvas orthographic frameloop="demand" dpr={[1, 1.75]} shadows={{ type: PCFShadowMap }}
          gl={{ antialias: true, toneMapping: NeutralToneMapping }}
          fallback={<p>WebGL 2 is required to preview this house.</p>}>
          <Camera view={view} reset={reset} />
          <hemisphereLight args={['#fffcf5', '#dcd7cc', 1.85]} />
          <directionalLight position={[6, 10, -4]} intensity={0.55} color="#e8f0ff" />
          <primitive object={sunTarget} position={[5, 0, 4]} />
          <directionalLight castShadow target={sunTarget} position={[2, 14, 13]} color="#fff3df" intensity={2.05}
            shadow-mapSize-width={2048} shadow-mapSize-height={2048}
            shadow-camera-left={-8} shadow-camera-right={8}
            shadow-camera-top={8} shadow-camera-bottom={-8}
            shadow-camera-near={0.1} shadow-camera-far={42}
            shadow-normalBias={0.012} shadow-bias={-0.00008} shadow-radius={5} />
          <mesh rotation-x={-Math.PI / 2} position={[5, -0.153, 4]} receiveShadow>
            <planeGeometry args={[120, 120]} />
            <shadowMaterial transparent opacity={wireframe ? 0 : 0.14} color="#514634" />
          </mesh>
          <House options={options} />
        </Canvas>
      </section>
      <footer>
        <div className="tools" role="group" aria-label="Model settings">
          <div className="finishes">
            {[modern, warmWood].map(style => (
              <button key={style.name} aria-pressed={options.style === style}
                onClick={() => setOptions({ ...options, style })}>
                <span className="sample" style={{ backgroundColor: style.oak }} />{style.name}
              </button>
            ))}
          </div>
          <div className="layers">
            <button aria-pressed={!!ceiling}
              onClick={() => setOptions({ ...options, ceiling: !ceiling, cutHeight: undefined })}>
              <SquareStack />Ceiling
            </button>
            <button aria-pressed={!!cutHeight} title="Cut walls at 1.3 m"
              onClick={() => setOptions({ ...options, cutHeight: cutHeight ? undefined : 1.3, ceiling: false })}>
              <Layers2 />Roof cutaway
            </button>
            <button aria-pressed={!!wireframe} onClick={() => setOptions({ ...options, wireframe: !wireframe })}>
              <Boxes />Wireframe
            </button>
          </div>
        </div>
        <div className="caption">
          <span><Cuboid />{plan.levels[0].name} · {plan.rooms.length} rooms · {plan.openings.length} openings</span>
          <span>{view === 'Orbit' && 'Drag to orbit · '}Scroll to zoom · Right-drag to pan</span>
        </div>
      </footer>
    </main>
  )
}
