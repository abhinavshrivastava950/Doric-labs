import { useState } from 'react'
import { CircleCheck, Info } from 'lucide-react'
import type { Opening, PlanJSON, Room } from '../three/planjson'
import { openingSchedule, roomSize, squareFeet } from './measurements'

function Rooms({ rooms }: { rooms: Room[] }) {
  if (!rooms.length) return <p className="schedule-empty">No rooms identified in this plan.</p>
  const rows = rooms.map(room => ({ room, ...roomSize(room) }))
  const total = rows.reduce((sum, row) => sum + row.area, 0)
  return (
    <table aria-label="Room schedule">
      <thead>
        <tr><th>Room</th><th>Overall size</th><th>Area</th></tr>
      </thead>
      <tbody>
        {rows.map(({ room, area, feet, metres }) => (
          <tr key={room.id}>
            <th scope="row">{room.name?.trim() || room.type.replaceAll('_', ' ')}</th>
            <td>{feet}<small>{metres}</small></td>
            <td>{squareFeet(area)} ft²<small>{area.toFixed(2)} m²</small></td>
          </tr>
        ))}
      </tbody>
      <tfoot>
        <tr>
          <th scope="row" colSpan={2}>Total room area</th>
          <td>{squareFeet(total)} ft²<small>{total.toFixed(2)} m²</small></td>
        </tr>
      </tfoot>
    </table>
  )
}

function Openings({ openings }: { openings: Opening[] }) {
  if (!openings.length) return <p className="schedule-empty">No openings identified in this plan.</p>
  return (
    <table aria-label="Opening schedule">
      <thead>
        <tr><th>Code</th><th>Type</th><th>W × H (mm)</th><th>Qty</th></tr>
      </thead>
      <tbody>
        {openingSchedule(openings).map(({ code, label, size, quantity }) => (
          <tr key={code}>
            <th scope="row">{code}</th><td>{label}</td><td>{size}</td><td>{quantity}</td>
          </tr>
        ))}
      </tbody>
      <tfoot>
        <tr><th colSpan={3} scope="row">Total openings</th><td>{openings.length}</td></tr>
      </tfoot>
    </table>
  )
}

export function Schedules({ plan }: { plan: PlanJSON }) {
  const [showRooms, setShowRooms] = useState(true)
  const warnings = plan.meta.warnings ?? []
  return (
    <aside className="schedules" aria-label="Plan details">
      <div className="schedule-switch" role="group" aria-label="Schedule">
        <button aria-pressed={showRooms} onClick={() => setShowRooms(true)}>
          Rooms <span>{plan.rooms.length}</span>
        </button>
        <button aria-pressed={!showRooms} onClick={() => setShowRooms(false)}>
          Openings <span>{plan.openings.length}</span>
        </button>
      </div>
      {showRooms ? <Rooms rooms={plan.rooms} /> : <Openings openings={plan.openings} />}
      <section className="findings">
        <h2>Findings</h2>
        {warnings.length ? (
          <ul>
            {warnings.map((warning, i) => <li key={i}><Info size={17} />{warning}</li>)}
          </ul>
        ) : (
          <p><CircleCheck size={17} />No findings reported for this plan.</p>
        )}
      </section>
    </aside>
  )
}
