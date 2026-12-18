import { useState } from 'react'
import { Box, Boxes, Cuboid, Layers2, RotateCcw, SquareDashed, SquareStack } from 'lucide-react'
import type { PlanJSON } from '../planjson.ts'
import type { HomeOptions } from '../builder/index.ts'
import { modern, warmWood } from '../materials.ts'
import { HouseScene } from './HouseScene.tsx'
import type { View } from './bounds.ts'
import './house-viewer.css'

/** Self-contained 3D viewer for a plan, with view, finish and layer controls. */
export default function HouseViewer({ plan }: { plan: PlanJSON }) {
  const [view, setView] = useState<View>('Orbit')
  const [reset, setReset] = useState(0)
  const [options, setOptions] = useState<HomeOptions>({ style: modern })
  const { ceiling, cutHeight, wireframe } = options
  const doors = plan.openings.filter(o => o.type === 'door').length
  const windows = plan.openings.filter(o => o.type === 'window').length

  return (
    <div className="hv">
      <div className="hv-canvas" aria-label="3D house">
        <HouseScene plan={plan} options={options} view={view} reset={reset} />
      </div>
      <div className="hv-bar hv-top" role="group" aria-label="Camera">
        <button aria-pressed={view === 'Orbit'} onClick={() => setView('Orbit')}><Box />Orbit</button>
        <button aria-pressed={view === 'Plan'} onClick={() => setView('Plan')}><SquareDashed />Plan</button>
        <button aria-label="Reset camera" title="Reset camera" onClick={() => setReset(reset + 1)}><RotateCcw /></button>
      </div>
      <div className="hv-bar hv-bottom" role="group" aria-label="Model settings">
        {[modern, warmWood].map(style => (
          <button key={style.name} aria-pressed={options.style === style}
            onClick={() => setOptions({ ...options, style })}>
            <span className="hv-sample" style={{ backgroundColor: style.oak }} />{style.name}
          </button>
        ))}
        <span className="hv-sep" />
        <button aria-pressed={!!ceiling} aria-label="Ceiling" title="Ceiling"
          onClick={() => setOptions({ ...options, ceiling: !ceiling, cutHeight: undefined })}>
          <SquareStack /><span className="hv-label">Ceiling</span>
        </button>
        <button aria-pressed={!!cutHeight} aria-label="Cutaway" title="Cut walls at 1.3 m"
          onClick={() => setOptions({ ...options, cutHeight: cutHeight ? undefined : 1.3, ceiling: false })}>
          <Layers2 /><span className="hv-label">Cutaway</span>
        </button>
        <button aria-pressed={!!wireframe} aria-label="Wireframe" title="Wireframe"
          onClick={() => setOptions({ ...options, wireframe: !wireframe })}>
          <Boxes /><span className="hv-label">Wireframe</span>
        </button>
      </div>
      <div className="hv-caption">
        <Cuboid />
        {plan.rooms.length} rooms · {doors} doors · {windows} windows
        {plan.meta.llm_calls === 0 && <span className="hv-badge" title="Built without any AI calls">No AI calls</span>}
      </div>
    </div>
  )
}
