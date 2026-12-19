import { useState } from 'react'
import { kinds, roomTypes, type Drawing, type Kind, type RoomType } from './adapter'
import type { Apply } from './Board'
import { ends, length } from './geometry'
import { addOpening, changeOpening, changeRoom, moveWall, removeOpening } from './ops'

function title(text: string) {
  return text[0].toUpperCase() + text.slice(1).replaceAll('_', ' ')
}

function Field({ label, value, update }: { label: string; value: number; update: (value: number) => void }) {
  const display = +value.toFixed(4)
  return (
    <label>{label}
      <input key={value} type="number" step="0.01" defaultValue={display} onBlur={e => {
        const input = e.currentTarget
        const next = input.valueAsNumber
        input.value = String(display)
        if (next !== display) update(next)
      }} onKeyDown={e => {
        if (e.key === 'Escape') e.currentTarget.value = String(display)
        if (e.key === 'Enter' || e.key === 'Escape') e.currentTarget.blur()
      }} />
    </label>
  )
}

interface Props {
  plan: Drawing
  selected: string
  select: (item: string) => void
  apply: Apply
}

export function Inspector({ plan, selected, select, apply }: Props) {
  const [kind, setKind] = useState<Kind>('door')
  const w = plan.walls.find(w => 'wall:' + w.id === selected)
  const o = plan.openings.find(o => 'opening:' + o.id === selected)
  const r = plan.rooms.find(r => 'room:' + r.id === selected)
  const hinged = o?.kind === 'door' && o.variant !== 'sliding' && o.variant !== 'pocket'
  const paired = o?.variant === 'double' || o?.variant === 'french'
  const options = kinds.map(k => <option key={k} value={k}>{title(k)}</option>)
  return <>
    <label>Selection
      <select value={w || o || r ? selected : ''} onChange={e => select(e.target.value)}>
        <option value="">Choose a wall, opening or room</option>
        <optgroup label="Walls">
          {plan.walls.map((wall, i) => <option key={wall.id} value={'wall:' + wall.id}>
            {title(wall.kind)} wall {i + 1} · {length(wall).toFixed(2)} m
          </option>)}
        </optgroup>
        <optgroup label="Openings">
          {plan.openings.map((opening, i) => <option key={opening.id} value={'opening:' + opening.id}>
            {title(opening.kind)} {i + 1} · {opening.width.toFixed(2)} m
          </option>)}
        </optgroup>
        <optgroup label="Rooms">
          {plan.rooms.map(room => <option key={room.id} value={'room:' + room.id}>
            {room.name || title(room.type)}
          </option>)}
        </optgroup>
      </select>
    </label>
    {w && <>
      {ends.map(k => (
        <div key={k} className="edit-fields">
          {(['x', 'y'] as const).map(axis => (
            <Field key={axis} label={`${k} ${axis} (m)`} value={w[k][axis]} update={value =>
              apply(() => moveWall(plan, w.id, { x: 0, y: 0, [axis]: value - w[k][axis] }, k))} />
          ))}
        </div>
      ))}
      <form className="edit-fields" key={w.id} onSubmit={e => {
        e.preventDefault()
        const center = Number(new FormData(e.currentTarget).get('position'))
        const next = apply(() => addOpening(plan, w.id, kind, center))
        if (next) select('opening:' + next.openings.at(-1)!.id)
      }}>
        <label>Add opening<select value={kind} onChange={e => setKind(e.target.value as Kind)}>{options}</select></label>
        <label>From start (m)<input type="number" name="position" step="any" required defaultValue={+(length(w) / 2).toFixed(3)} /></label>
        <button className="wide">Add {kind}</button>
      </form>
    </>}
    {o && <>
      <label>Opening type<select value={o.kind} onChange={e =>
        apply(() => changeOpening(plan, o.id, { kind: e.target.value as Kind }))}>{options}</select></label>
      <div className="edit-fields">
        {(['center', 'width', 'height', 'sill'] as const).map(key =>
          <Field key={key} label={key === 'center' ? 'From start (m)' : key + ' (m)'} value={o[key]}
            update={value => apply(() => changeOpening(plan, o.id, { [key]: value }))} />)}
      </div>
      <div className="edit-fields">
        {hinged && <>
          {!paired && <button onClick={() => apply(() => changeOpening(plan, o.id,
            { hinge: o.hinge === 'end' ? 'start' : 'end' }))}>Flip hinge</button>}
          <button onClick={() => apply(() => changeOpening(plan, o.id,
            { swing: o.swing === 'left' ? 'right' : 'left' }))}>Flip swing</button>
        </>}
        <button className="wide delete" onClick={() => {
          apply(() => removeOpening(plan, o.id))
          select('wall:' + o.host)
        }}>Delete opening</button>
      </div>
    </>}
    {r && <>
      <label>Room name<input key={JSON.stringify([r.id, r.name])} defaultValue={r.name} onBlur={e => {
        const name = e.currentTarget.value.trim()
        if (name !== (r.name ?? '')) apply(() => changeRoom(plan, r.id, { name }))
      }} onKeyDown={e => {
        if (e.key === 'Escape') e.currentTarget.value = r.name ?? ''
        if (e.key === 'Enter' || e.key === 'Escape') e.currentTarget.blur()
      }} /></label>
      <label>Room type<select value={r.type} onChange={e =>
        apply(() => changeRoom(plan, r.id, { type: e.target.value as RoomType }))}>
        {roomTypes.map(t => <option key={t} value={t}>{title(t)}</option>)}
      </select></label>
    </>}
  </>
}
