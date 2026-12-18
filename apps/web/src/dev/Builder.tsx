import { useState } from 'react'
import { Box, Boxes, Cuboid, Layers2, RotateCcw, SquareDashed, SquareStack } from 'lucide-react'
import fixture from '../../../../packages/plan-schema/examples/simple-house.json'
import { isPlanJSON, type PlanJSON } from '../three/planjson.ts'
import type { HomeOptions } from '../three/builder/index.ts'
import { HouseScene } from '../three/viewer/HouseScene.tsx'
import type { View } from '../three/viewer/bounds.ts'
import { modern, warmWood } from '../three/materials.ts'
import './builder.css'

if (!isPlanJSON(fixture)) throw new Error('Invalid simple-house fixture')
const plan: PlanJSON = fixture

export function Builder() {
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
        <HouseScene plan={plan} options={options} view={view} reset={reset} />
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
