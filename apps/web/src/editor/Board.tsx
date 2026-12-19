import { useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react'
import { Minus, Plus, Scan } from 'lucide-react'
import type { Drawing, Kind, Point } from './adapter'
import { add, bounds, distance, length, mul, nearestEnd, project, sub, type End } from './geometry'
import { addOpening, changeOpening, moveWall, removeOpening } from './ops'
import { DrawingView } from './DrawingView'

export type Tool = 'select' | 'pan' | 'scale' | Kind
export type Apply = (edit: () => Drawing, preview?: boolean) => Drawing | null

interface BoardProps {
  plan: Drawing
  preview: Drawing | null
  selected: string
  tool: Tool
  marks: Point[]
  onPoint: (point: Point) => void
  select: (item: string) => void
  apply: Apply
  cancel: () => void
  message: (text: string) => void
}

interface Drag {
  item: string
  end?: End
  origin: Point
  moved: boolean
  pan: boolean
}

function target(e: PointerEvent) {
  return (e.target as Element).closest<SVGElement>('[data-item]')?.dataset.item ?? ''
}

function measure(plan: Drawing, item: string) {
  const w = plan.walls.find(w => 'wall:' + w.id === item)
  if (w) return `${length(w).toFixed(3)} m · ${Math.round(w.thickness * 1000)} mm thick`
  const o = plan.openings.find(o => 'opening:' + o.id === item)
  if (o) return `${o.kind} · ${Math.round(o.width * 1000)} × ${Math.round(o.height * 1000)} mm`
  const r = plan.rooms.find(r => 'room:' + r.id === item)
  if (r) {
    const b = bounds(r.points)
    return `${b.width.toFixed(2)} × ${b.height.toFixed(2)} m`
  }
  return 'Drag to pan · Pinch or scroll to zoom'
}

export function Board({ plan, preview, selected, tool, marks, onPoint, select, apply, cancel, message }: BoardProps) {
  const svg = useRef<SVGSVGElement>(null)
  const pointers = useRef(new Map<number, Point>())
  const drag = useRef<Drag | null>(null)
  const [size, setSize] = useState({ x: 600, y: 480 })
  const [hover, setHover] = useState('')
  const [cursor, setCursor] = useState<Point>()
  function extent() {
    return bounds([...plan.walls.flatMap(w => [w.start, w.end]), ...plan.rooms.flatMap(r => r.points)])
  }
  const [frame, setFrame] = useState(extent)
  const [camera, setCamera] = useState({ x: 0, y: 0, zoom: 1 })
  const fit = Math.min((size.x - 64) / Math.max(frame.width, 1), (size.y - 64) / Math.max(frame.height, 1))
  const unit = 1 / (Math.max(1, fit) * camera.zoom)
  const middle = mul(size, 0.5)
  const offset = sub(add(middle, camera), mul(frame, 1 / unit))
  const toPlan = (p: Point) => mul(sub(p, offset), unit)
  const local = (e: PointerEvent) => {
    const rect = e.currentTarget.getBoundingClientRect()
    return { x: e.clientX - rect.left, y: e.clientY - rect.top }
  }

  function zoom(factor: number, focus = middle, shift = { x: 0, y: 0 }) {
    setCamera(c => {
      const zoom = Math.min(12, Math.max(0.4, c.zoom * factor))
      const delta = mul(sub(sub(focus, middle), c), 1 - zoom / c.zoom)
      return { ...add(add(c, delta), shift), zoom }
    })
  }

  useLayoutEffect(() => {
    const node = svg.current!
    const observer = new ResizeObserver(([entry]) => {
      setSize({ x: entry.contentRect.width, y: entry.contentRect.height })
    })
    observer.observe(node)
    return () => observer.disconnect()
  }, [])

  useEffect(() => {
    const node = svg.current!
    function wheel(e: WheelEvent) {
      e.preventDefault()
      const rect = node.getBoundingClientRect()
      zoom(Math.exp(-e.deltaY * 0.002), { x: e.clientX - rect.left, y: e.clientY - rect.top })
    }
    node.addEventListener('wheel', wheel, { passive: false })
    return () => node.removeEventListener('wheel', wheel)
  })

  function down(e: PointerEvent<SVGSVGElement>) {
    if (e.button > 1) return
    const p = local(e)
    pointers.current.set(e.pointerId, p)
    e.currentTarget.setPointerCapture(e.pointerId)
    e.currentTarget.focus({ preventScroll: true })
    setCursor(undefined)
    if (pointers.current.size > 1) {
      drag.current = null
      cancel()
      return
    }
    const item = target(e)
    const end = (e.target as Element).closest<SVGElement>('[data-end]')?.dataset.end as End | undefined
    const pan = tool === 'pan' || e.button === 1 || (tool === 'select' && (!item || item.startsWith('room:')))
    drag.current = { item, end, origin: p, moved: false, pan }
    if (tool === 'select' && !pan) select(item)
  }

  function move(e: PointerEvent<SVGSVGElement>) {
    const active = pointers.current
    const last = active.get(e.pointerId)
    if (!last) {
      setHover(target(e))
      return
    }
    const p = local(e)
    active.set(e.pointerId, p)
    if (active.size === 2) {
      const other = [...active.entries()].find(([id]) => id !== e.pointerId)![1]
      zoom(distance(p, other) / Math.max(1, distance(last, other)), mul(add(last, other), 0.5), mul(sub(p, last), 0.5))
      return
    }
    const d = drag.current
    if (!d || (!d.moved && distance(p, d.origin) < 4)) return
    d.moved = true
    setHover('')
    if (d.pan) zoom(1, middle, sub(p, last))
    else if (tool === 'select') {
      const delta = mul(sub(p, d.origin), unit)
      const wall = plan.walls.find(w => 'wall:' + w.id === d.item)
      const o = plan.openings.find(o => 'opening:' + o.id === d.item)
      if (wall) apply(() => moveWall(plan, wall.id, delta, d.end, e.altKey ? 0 : unit * 9), true)
      if (o) {
        const host = plan.walls.find(w => w.id === o.host)
        if (host) apply(() => changeOpening(plan, o.id, { center: o.center + project(host, add(host.start, delta)) }), true)
      }
    }
  }

  function finish(e: PointerEvent<SVGSVGElement>) {
    pointers.current.delete(e.pointerId)
    const d = drag.current
    drag.current = null
    if (e.type === 'pointercancel') return cancel()
    if (!d) return
    if (d.moved) {
      if (preview) apply(() => preview)
      return
    }
    const point = toPlan(d.origin)
    if (tool === 'scale') onPoint(nearestEnd(plan.walls, point, 10 * unit) ?? point)
    else if (tool === 'select') select(d.item)
    else if (tool !== 'pan') {
      const host = plan.walls.find(w => 'wall:' + w.id === d.item)
      if (!host) return message('Choose a clear section of wall for the opening.')
      const next = apply(() => addOpening(plan, host.id, tool, project(host, point)))
      if (next) select('opening:' + next.openings.at(-1)!.id)
    }
  }

  function keyDown(e: KeyboardEvent<SVGSVGElement>) {
    const w = plan.walls.find(w => 'wall:' + w.id === selected)
    const o = plan.openings.find(o => 'opening:' + o.id === selected)
    const x = Number(e.key === 'ArrowRight') - Number(e.key === 'ArrowLeft')
    const y = Number(e.key === 'ArrowDown') - Number(e.key === 'ArrowUp')
    const step = e.shiftKey ? 0.1 : 0.01
    const p = cursor ?? toPlan(middle)
    if (tool === 'scale' && e.key === 'Enter') onPoint(p)
    else if (e.key === 'Delete' && o) apply(() => removeOpening(plan, o.id))
    else if (x || y) {
      const delta = mul({ x, y }, step)
      if (tool === 'scale') setCursor(add(p, delta))
      else if (tool === 'select' && w) apply(() => moveWall(plan, w.id, delta))
      else if (tool === 'select' && o) apply(() => changeOpening(plan, o.id, { center: o.center + (x || y) * step }))
      else zoom(1, middle, mul({ x, y }, -24))
    } else return
    e.preventDefault()
  }

  return <>
    <svg ref={svg} className="drawing" data-tool={tool} tabIndex={0} role="group" aria-label="Floor plan"
      aria-describedby="drawing-help" onPointerDown={down} onPointerMove={move} onPointerLeave={() => setHover('')}
      onPointerUp={finish} onPointerCancel={finish} onKeyDown={keyDown}>
      <g transform={`translate(${offset.x} ${offset.y}) scale(${1 / unit})`}>
        <DrawingView plan={preview ?? plan} selected={selected} marks={marks} unit={unit} />
        {tool === 'scale' && cursor && <circle cx={cursor.x} cy={cursor.y} r={8 * unit} fill="none"
          stroke="var(--color-foreground)" strokeWidth={unit} />}
      </g>
    </svg>
    <div className="drawing-footer">
      <span>{measure(preview ?? plan, hover || selected)}</span>
      <button aria-label="Zoom out" onClick={() => zoom(0.8)}><Minus /></button>
      <button aria-label="Fit plan" title="Fit plan" onClick={() => {
        setFrame(extent())
        setCamera({ x: 0, y: 0, zoom: 1 })
      }}><Scan />{Math.round(camera.zoom * 100)}%</button>
      <button aria-label="Zoom in" onClick={() => zoom(1.25)}><Plus /></button>
    </div>
  </>
}
