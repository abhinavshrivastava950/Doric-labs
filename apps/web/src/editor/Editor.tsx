import { useEffect, useMemo, useState } from 'react'
import { DoorOpen, Hand, MousePointer2, PanelsTopLeft, Redo2, Ruler, Undo2, Wind } from 'lucide-react'
import { readPlan, writePlan, type Drawing, type Point, type ProjectPlan } from './adapter'
import { Board, type Apply, type Tool } from './Board'
import { Inspector } from './Inspector'
import { distance } from './geometry'
import { record, redo, setScale, undo, type History } from './ops'
import './editor.css'

const tools = [
  ['select', 'Select', MousePointer2], ['pan', 'Pan', Hand], ['door', 'Door', DoorOpen],
  ['window', 'Window', PanelsTopLeft], ['ventilator', 'Vent', Wind], ['scale', 'Set scale', Ruler],
] as const

interface Props {
  initial: ProjectPlan
  original: ProjectPlan
  onPreview: (plan: ProjectPlan) => void
  onSave: (plan: ProjectPlan) => void
  onClose: () => void
}

export function Editor({ initial, original, onPreview, onSave, onClose }: Props) {
  const [source] = useState(() => readPlan(original))
  const [history, setHistory] = useState<History>(() => ({
    current: initial === original ? source : readPlan(initial), past: [], future: [],
  }))
  const plan = history.current
  const [saved, setSaved] = useState(plan)
  const [preview, setPreview] = useState<Drawing | null>(null)
  const [tool, setTool] = useState<Tool>('select')
  const [selected, setSelected] = useState('')
  const [marks, setMarks] = useState<Point[]>([])
  const [error, setError] = useState('')
  const [hasSaved, setHasSaved] = useState(initial !== original)
  const dirty = saved !== plan
  const active = preview ?? plan
  const model = useMemo(() => {
    if (active === source) return original
    if (active === saved) return initial
    return writePlan(active)
  }, [active, initial, original, saved, source])

  useEffect(() => {
    const timer = window.setTimeout(() => onPreview(model), 320)
    return () => window.clearTimeout(timer)
  }, [model, onPreview])

  function choose(next: Tool, item = '') {
    setSelected(item)
    setTool(next)
    setMarks([])
    setPreview(null)
    setError('')
  }

  function travel(action: typeof undo) {
    setHistory(action)
    choose('select', selected)
  }

  useEffect(() => {
    function key(e: KeyboardEvent) {
      if (e.target instanceof HTMLInputElement) return
      if (e.key === 'Escape') choose('select')
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault()
        travel(e.shiftKey ? redo : undo)
      }
    }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  })

  const apply: Apply = (operation, dragging) => {
    try {
      const next = operation()
      setError('')
      setPreview(dragging ? next : null)
      if (!dragging && next !== plan) {
        setHistory(h => record(h, next))
      }
      return next
    } catch (cause) {
      if (!(cause instanceof RangeError)) throw cause
      setPreview(null)
      setError(cause.message)
      return null
    }
  }

  function save() {
    try {
      onSave(model)
      onPreview(model)
      setSaved(plan)
      setError('')
      setHasSaved(true)
    } catch (cause) {
      console.error('Could not save edits', cause)
      setError('Could not save on this device. Check browser storage and try again.')
    }
  }

  const select = (item: string) => choose('select', item)
  const board = { plan, preview, selected, tool, marks, select, apply }
  return <>
    <header className="edit-heading">
      <div>
        <p className="notation" role="status">{dirty ? 'Unsaved changes' : hasSaved ? 'Saved on this device' : 'Floor plan'}</p>
        <h1>Edit plan</h1>
      </div>
      <div className="edit-actions">
        <button disabled={!history.past.length} aria-label="Undo" title="Undo (Ctrl+Z)" onClick={() => travel(undo)}><Undo2 /></button>
        <button disabled={!history.future.length} aria-label="Redo" title="Redo (Ctrl+Shift+Z)" onClick={() => travel(redo)}><Redo2 /></button>
        <button disabled={plan === source} title="Restore the original plan" onClick={() => {
          choose('select')
          apply(() => source)
        }}>Reset</button>
        <button onClick={onClose}>{dirty ? 'Discard' : 'Done'}</button>
        <button className="app-link" disabled={!!preview} onClick={save}>Save</button>
      </div>
    </header>
    <section className="drafting" aria-label="Edit floor plan">
      <div className="drawing-tools" role="group" aria-label="Drawing tools">
        {tools.map(([id, label, Icon]) => (
          <button key={id} aria-pressed={tool === id} onClick={() => choose(id)} title={id === 'ventilator' ? 'Ventilator' : label}>
            <Icon aria-hidden="true" />{label}
          </button>
        ))}
      </div>
      <Board key={plan.scale} {...board} cancel={() => setPreview(null)} message={setError}
        onPoint={p => {
          setMarks(marks.length === 1 ? [...marks, p] : [p])
          setError('')
        }} />
      <p className="drawing-hint" role="status" id="drawing-help">
        {error ? <strong>{error}</strong> : tool === 'select'
          ? 'Select a wall to reveal its ends. Drag or use arrow keys to move. Hold Shift for 10 cm steps.'
          : tool === 'pan' ? 'Drag the plan or use the arrow keys to pan.'
          : tool === 'scale' ? 'Pick two known points. You can also use arrow keys and Enter.'
          : `Choose a wall where the centre of the ${tool} should sit.`}
      </p>
    </section>
    <aside className="edit-details" aria-label="Plan properties">
      <h2>{tool === 'scale' ? 'Set scale' : 'Properties'}</h2>
      {tool === 'scale' ? <>
        {marks.length < 2 ? <p>Choose the {marks.length ? 'second' : 'first'} point on the drawing.</p> : (
          <form onSubmit={e => {
            e.preventDefault()
            const text = String(new FormData(e.currentTarget).get('length'))
            if (apply(() => setScale(plan, marks[0], marks[1], text))) choose('select')
          }}>
            <p>Measured distance · {distance(marks[0], marks[1]).toFixed(3)} m</p>
            <label>True length<input required name="length" placeholder="3.81 m or 12′6″" /></label>
            <button className="wide">Apply scale</button>
          </form>
        )}
        <p>Rescales the drawing. Heights and sill levels stay fixed.</p>
      </> : <>
        <Inspector plan={plan} selected={selected} select={select} apply={apply} />
        {!selected && <p>Choose an item on the drawing or from the list to adjust its dimensions and details.</p>}
      </>}
    </aside>
  </>
}
