import { useMemo, useRef, useState } from 'react'
import type { RootState } from '@react-three/fiber'
import { Camera, Download } from 'lucide-react'
import { isPlanJSON, type PlanJSON } from './three/planjson'
import type { Style } from './three/presets'
import { Model } from './results/Model'
import { Schedules } from './results/Schedules'
import { download } from './results/downloads'
import './results.css'

interface ResultsProps {
  plan?: PlanJSON | null
  onReset: () => void
}

export default function Results({ plan, onReset }: ResultsProps) {
  const valid = useMemo(() => isPlanJSON(plan), [plan])
  const viewer = useRef<RootState | null>(null)
  const [style, setStyle] = useState<Style>('modern')
  const [busy, setBusy] = useState<'png' | 'glb' | null>(null)
  const [error, setError] = useState('')
  if (!valid || !plan) {
    return (
      <section className="project unavailable">
        <h1>Model unavailable</h1>
        <p>This project has no readable floor plan. Upload the drawing again to create a new model.</p>
        <button className="app-link" onClick={onReset}>Upload a plan</button>
      </section>
    )
  }

  const hasModel = plan.walls.length > 0 || plan.rooms.length > 0
  async function save(format: 'png' | 'glb') {
    if (!plan) return
    setBusy(format)
    setError('')
    try {
      await download(viewer.current, plan, style, format)
    } catch (cause) {
      console.error('Download failed', cause)
      setError(format === 'png'
        ? 'Could not save the snapshot. Wait for the model to load and try again.'
        : 'Could not export the model. Please try again.')
    } finally {
      setBusy(null)
    }
  }

  return (
    <article className="project">
      <header className="project-title">
        <div>
          <p className="notation">
            {plan.levels[0].name || 'Floor plan'} &nbsp;/&nbsp; {new Date(plan.meta.created_at)
              .toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })}
          </p>
          <h1>{plan.name?.trim() || 'Your home in 3D'}</h1>
        </div>
        {hasModel && (
          <div className="project-downloads">
            <button className="app-link outline-link" disabled={!!busy} onClick={() => save('png')}>
              <Camera size={17} />{busy === 'png' ? 'Saving…' : 'Snapshot PNG'}
            </button>
            <button className="app-link" disabled={!!busy} onClick={() => save('glb')}>
              <Download size={17} />{busy === 'glb' ? 'Exporting…' : 'Export GLB'}
            </button>
          </div>
        )}
      </header>
      {error && <p role="alert">{error}</p>}
      <div className="project-layout">
        <div className="model">
          {hasModel ? (
            <Model plan={plan} style={style} onStyleChange={setStyle}
              onCreated={state => { viewer.current = state }} />
          ) : (
            <div className="model-empty">
              <p>No rooms or walls could be identified.</p>
              <button className="app-link" onClick={onReset}>Upload another plan</button>
            </div>
          )}
        </div>
        <Schedules plan={plan} />
      </div>
    </article>
  )
}
