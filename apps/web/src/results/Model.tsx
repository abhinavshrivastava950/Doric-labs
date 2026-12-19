import { useMemo, useState } from 'react'
import type { RootState } from '@react-three/fiber'
import { Box, Boxes, Layers2, RotateCcw, SquareDashed, SquareStack } from 'lucide-react'
import type { PlanJSON } from '../three/planjson'
import type { HomeOptions } from '../three/builder'
import type { Style } from '../three/presets'
import type { View } from '../three/viewer/bounds'
import { HouseScene } from '../three/viewer/HouseScene'
import { finishes, viewerStyle } from './presets'

export type Layers = Pick<HomeOptions, 'ceiling' | 'cutHeight' | 'wireframe'>

interface ModelProps {
  layers: Layers
  setLayers: (layers: Layers) => void
  plan: PlanJSON
  style: Style
  onStyleChange: (style: Style) => void
  onCreated: (state: RootState) => void
}

export function Model({ plan, style, onStyleChange, onCreated, layers, setLayers }: ModelProps) {
  const [view, setView] = useState<View>('Orbit')
  const [reset, setReset] = useState(0)
  const options = useMemo(() => ({ style: viewerStyle(style) }), [style])
  const { ceiling, cutHeight, wireframe } = layers
  return (
    <>
      <div className="model-stage" role="region" aria-label="3D house">
        <HouseScene plan={plan} options={options} {...layers} view={view} reset={reset} onCreated={onCreated} />
        <div className="model-camera" role="group" aria-label="Camera">
          <button aria-pressed={view === 'Orbit'} onClick={() => setView('Orbit')}>
            <Box aria-hidden="true" />Orbit
          </button>
          <button aria-pressed={view === 'Plan'} onClick={() => setView('Plan')}>
            <SquareDashed aria-hidden="true" />Plan
          </button>
        </div>
        <button className="model-reset" aria-label="Reset camera" title="Reset camera"
          onClick={() => setReset(reset + 1)}>
          <RotateCcw aria-hidden="true" />
        </button>
        <div className="model-layers" role="group" aria-label="Model layers">
          <button aria-pressed={!!ceiling}
            onClick={() => setLayers({ ...layers, ceiling: !ceiling, cutHeight: undefined })}>
            <SquareStack aria-hidden="true" />Ceiling
          </button>
          <button aria-pressed={!!cutHeight} title="Cut walls at 1.3 m"
            onClick={() => setLayers({ ...layers, cutHeight: cutHeight ? undefined : 1.3, ceiling: false })}>
            <Layers2 aria-hidden="true" />Cutaway
          </button>
          <button aria-pressed={!!wireframe}
            onClick={() => setLayers({ ...layers, wireframe: !wireframe })}>
            <Boxes aria-hidden="true" />Wireframe
          </button>
        </div>
      </div>
      <div className="model-finishes" role="group" aria-label="Interior style">
        <span className="notation">Style</span>
        {finishes.map(preset => (
          <button key={preset.style} aria-pressed={style === preset.style}
            onClick={() => onStyleChange(preset.style)}>
            <span className="swatch" style={{ backgroundColor: preset.wall, borderColor: preset.frame }} />
            {preset.style}
          </button>
        ))}
      </div>
    </>
  )
}
