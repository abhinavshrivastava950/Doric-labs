import { useMemo, useRef, useState } from 'react'
import type { RootState } from '@react-three/fiber'
import { Camera, Download, PencilRuler } from 'lucide-react'
import { Editor } from './editor/Editor'
import type { projectStorage } from './editor/storage'
import { isPlanJSON, type PlanJSON } from './three/planjson'
import type { Style } from './three/presets'
import { Model, type Layers } from './results/Model'
import { Schedules } from './results/Schedules'
import { download } from './results/downloads'
import './results.css'

interface ResultsProps {
  plan?: PlanJSON | null
  onReset: () => void
  storage?: ReturnType<typeof projectStorage>
  onSave: (plan: PlanJSON) => void
}

export default function Results({ plan, ...props }: ResultsProps) {
  const valid = useMemo(() => isPlanJSON(plan), [plan])
  if (!valid || !plan) {
    return (
      <section className="project unavailable">
        <h1>Model unavailable</h1>
        <p>This project has no readable floor plan. Upload the drawing again to create a new model.</p>
        <button className="app-link" onClick={props.onReset}>Upload a plan</button>
      </section>
    )
  }
  return <Project {...props} plan={plan} />
}

function Project({ plan: initial, onReset, storage, onSave }: ResultsProps & { plan: PlanJSON }) {
  const [original] = useState(initial)
  const [saved, setSaved] = useState(() => storage?.load(original) ?? { plan: original, error: undefined })
  const [editing, setEditing] = useState(false)
  const [preview, setPreview] = useState<PlanJSON | null>(null)
  const plan = saved.plan
  const viewer = useRef<RootState | null>(null)
  const [style, setStyle] = useState<Style>('modern')
  const [layers, setLayers] = useState<Layers>({})
  const [busy, setBusy] = useState<'png' | 'glb' | null>(null)
  const [error, setError] = useState('')
  const hasModel = plan.walls.length > 0 || plan.rooms.length > 0
  const created = new Date(plan.meta.created_at)
  async function save(format: 'png' | 'glb') {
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
    <article className={editing ? 'project editing' : 'project'}>
      {!editing && <header className="project-title">
        <div>
          <p className="notation">
            {plan.levels[0].name || 'Floor plan'}
            {Number.isFinite(created.getTime()) && <> &nbsp;/&nbsp; {created.toLocaleDateString('en-GB',
              { day: 'numeric', month: 'short', year: 'numeric' })}</>}
            {plan !== original && ' · Saved on this device'}
          </p>
          <h1>{plan.name?.trim() || 'Your home in 3D'}</h1>
        </div>
        {hasModel && (
          <div className="project-downloads">
            <button className="app-link outline-link" disabled={!!busy} onClick={() => {
              setError('')
              setEditing(true)
            }}><PencilRuler size={17} aria-hidden="true" />Edit plan</button>
            <button className="app-link outline-link" disabled={!!busy} onClick={() => save('png')}>
              <Camera size={17} aria-hidden="true" />{busy === 'png' ? 'Saving…' : 'Snapshot PNG'}
            </button>
            <button className="app-link" disabled={!!busy} onClick={() => save('glb')}>
              <Download size={17} aria-hidden="true" />
              {busy === 'glb' ? 'Exporting…' : layers.cutHeight ? 'Full house (GLB)' : 'Export GLB'}
            </button>
          </div>
        )}
      </header>}
      {(error || saved.error) && <p role="alert">{error || saved.error}</p>}
      <div className="project-layout">
        {editing && <Editor initial={plan} original={original} onPreview={setPreview}
          onClose={() => {
            setPreview(null)
            setEditing(false)
          }}
          onSave={next => {
            if (!storage) throw new Error('No signed-in account')
            if (next === original) storage.clear()
            else storage.save(next)
            setSaved({ plan: next })
            onSave(next)
          }} />}
        <div className="model">
          {hasModel ? (
            <Model plan={preview ?? plan} style={style} onStyleChange={setStyle} layers={layers} setLayers={setLayers}
              onCreated={state => { viewer.current = state }} />
          ) : (
            <div className="model-empty">
              <p>No rooms or walls could be identified.</p>
              <button className="app-link" onClick={onReset}>Upload another plan</button>
            </div>
          )}
        </div>
        {!editing && <Schedules plan={plan} />}
      </div>
    </article>
  )
}
