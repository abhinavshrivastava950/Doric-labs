import type { Drawing, Fitting, Point } from './adapter'
import { bounds, ends, length, signedArea } from './geometry'

function Symbol({ o, thickness, unit, selected }: {
  o: Fitting; thickness: number; unit: number; selected: boolean
}) {
  const half = o.width / 2
  const depth = thickness / 2
  const side = o.swing === 'left' ? -1 : 1
  const paired = o.variant === 'double' || o.variant === 'french'
  const hinged = o.kind === 'door' && o.variant !== 'sliding' && o.variant !== 'pocket'
  const span = paired ? half : o.width
  const hinges = paired ? [1, -1] : [o.hinge === 'end' ? -1 : 1]
  return (
    <g transform={`translate(${o.center} 0)`} data-item={`opening:${o.id}`}
      className={selected ? 'selected fitting' : 'fitting'} stroke="currentColor" strokeWidth={1.5 * unit}>
      <rect x={-half} y={-depth - unit} width={o.width} height={thickness + unit * 2}
        fill="var(--color-card)" stroke="none" />
      {hinged && hinges.map(sign => (
        <g key={sign} transform={`translate(${-sign * half} 0) scale(${sign} ${side})`} fill="none">
          <path d={`M0 0 V${span}`} strokeWidth={2.5 * unit} />
          <path d={`M0 ${span} A${span} ${span} 0 0 0 ${span} 0`} strokeWidth={unit} />
        </g>
      ))}
      {(o.kind === 'window' || o.kind === 'ventilator') && <>
        <rect x={-half} y={-depth} width={o.width} height={thickness} fill="none" />
        <path d={`M${-half} 0 H${half}`} strokeDasharray={o.kind === 'ventilator' ? 3 * unit : undefined} />
      </>}
      <path d={`M${-half} ${-depth} V${depth} M${half} ${-depth} V${depth}`} />
      <rect x={-half} y={-Math.max(depth, 10 * unit)} width={o.width} height={Math.max(thickness, 20 * unit)}
        fill={selected ? 'currentColor' : 'transparent'} fillOpacity=".18" stroke={selected ? 'currentColor' : 'none'} />
    </g>
  )
}

export function DrawingView({ plan, selected, unit, marks }: {
  plan: Drawing; selected: string; unit: number; marks: Point[]
}) {
  return <>
    {plan.rooms.map(r => {
      const box = bounds(r.points)
      const name = r.name?.trim() || r.type.replaceAll('_', ' ')
      const font = Math.min(14 * unit, Math.max(9 * unit, box.width * 1.55 / name.length), box.height / 3)
      const item = 'room:' + r.id
      return (
        <g key={item} data-item={item} className={selected === item ? 'space selected' : 'space'}>
          <polygon points={r.points.map(p => p.x + ',' + p.y).join(' ')} />
          <text x={box.x} y={box.y - font * 0.17} fontSize={font} fontWeight="650" textAnchor="middle">
            {name.length > box.width * 1.8 / font ? name.slice(0, Math.floor(box.width * 1.55 / font)) + '…' : name}
            <tspan x={box.x} dy="1.5em" fontSize={Math.max(9 * unit, font * 0.85)} fontWeight="500">
              {(r.area ?? Math.abs(signedArea(r.points))).toFixed(2)} m²
            </tspan>
          </text>
        </g>
      )
    })}
    {plan.walls.map(w => {
      const item = 'wall:' + w.id
      const path = `M${w.start.x} ${w.start.y} L${w.end.x} ${w.end.y}`
      return (
        <g key={item} data-item={item} className={selected === item ? 'wall selected' : 'wall'}>
          <path d={path} stroke="currentColor" strokeWidth={w.thickness} strokeLinecap="square" />
          <path d={path} stroke="transparent" strokeWidth={Math.max(w.thickness, 18 * unit)} />
        </g>
      )
    })}
    {plan.walls.map(w => (
      <g key={w.id} transform={`translate(${w.start.x} ${w.start.y}) rotate(${
        Math.atan2(w.end.y - w.start.y, w.end.x - w.start.x) * 180 / Math.PI})`}>
        {plan.openings.filter(o => o.host === w.id).map(o =>
          <Symbol key={o.id} o={o} thickness={w.thickness} unit={unit} selected={selected === 'opening:' + o.id} />)}
      </g>
    ))}
    {plan.walls.filter(w => selected === 'wall:' + w.id).map(w => (
      <g key={w.id} data-item={selected} className="handles" stroke="var(--color-accent)" fill="var(--color-card)">
        {ends.map(k => (
          <g key={k} data-end={k}>
            <circle cx={w[k].x} cy={w[k].y} r={6 * unit} strokeWidth={2 * unit} />
            <circle cx={w[k].x} cy={w[k].y} r={14 * unit} fill="transparent" stroke="none" />
          </g>
        ))}
        <title>{length(w).toFixed(3)} m</title>
      </g>
    ))}
    <g stroke="var(--color-accent)" strokeWidth={2 * unit} fill="var(--color-card)" pointerEvents="none">
      {marks.length === 2 && <path d={`M${marks[0].x} ${marks[0].y} L${marks[1].x} ${marks[1].y}`}
        strokeDasharray={5 * unit} />}
      {marks.map((p, i) => <circle key={i} cx={p.x} cy={p.y} r={5 * unit} />)}
    </g>
  </>
}
