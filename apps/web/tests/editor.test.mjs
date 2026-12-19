import assert from 'node:assert/strict'
import test from 'node:test'
import example from '../../../packages/plan-schema/examples/simple-house.json' with { type: 'json' }
import { isPlanJSON } from '../src/three/planjson.ts'
import { readPlan, writePlan } from '../src/editor/adapter.ts'
import { projectStorage } from '../src/editor/storage.ts'
import {
  addOpening, changeOpening, changeRoom, moveWall, parseLength, record,
  redo, removeOpening, setScale, undo,
} from '../src/editor/ops.ts'

const plan = readPlan(example)
const wall = (p, id) => p.walls.find(w => w.id === id)
const close = (a, b) => assert.ok(Math.abs(a - b) < 1e-8, `${a} differs from ${b}`)

test('wall drag keeps corners and T-junctions joined and recalculates room areas', () => {
  const p = moveWall(plan, 'w_top', { x: 0, y: -1 })
  assert.deepEqual(wall(p, 'w_left').end, { x: 0, y: -1 })
  assert.deepEqual(wall(p, 'w_right').start, { x: 10, y: -1 })
  assert.deepEqual(wall(p, 'w_mid_v').start, { x: 6, y: -1 })
  close(p.rooms[0].points[0].y, -0.885)
  close(p.rooms[0].area, (5.9425 - 0.115) * (4.4425 + 0.885))
  assert.equal(p.rooms[2], plan.rooms[2])
  const q = moveWall(plan, 'w_mid_h', { x: 0, y: 0.25 })
  close(wall(q, 'w_bath').start.y, 4.75)
  close(wall(plan, 'w_bath').start.y, 4.5)
  assert.ok(isPlanJSON(writePlan(p)))
})

test('endpoint snaps to an axis or another end, without dragging the opposite end', () => {
  const p = moveWall(plan, 'w_top', { x: 0.5, y: 0.02 }, 'start', 0.05)
  assert.deepEqual(wall(p, 'w_top').start, { x: 0.5, y: 0 })
  assert.deepEqual(wall(p, 'w_left').end, { x: 0.5, y: 0 })
  assert.deepEqual(wall(p, 'w_top').end, wall(plan, 'w_top').end)
  const stub = { ...plan.walls[0], id: 'stub', start: { x: -2, y: -2 }, end: { x: -1, y: -1 } }
  const q = moveWall({ ...plan, walls: [...plan.walls, stub] }, 'stub', { x: 1, y: 0.98 }, 'end', 0.05)
  assert.deepEqual(wall(q, 'stub').end, { x: 0, y: 0 })
})

test('a partition slides along its host and cannot invert a room', () => {
  const p = moveWall(plan, 'w_bath', { x: -0.25, y: 0.5 })
  assert.deepEqual(wall(p, 'w_bath').start, { x: 3.75, y: 4.5 })
  assert.deepEqual(wall(p, 'w_bath').end, { x: 3.75, y: 8 })
  assert.throws(() => moveWall(plan, 'w_bath', { x: 2.5, y: 0 }), /fold/)
})

test('opening bounds, vertical clearance, collisions and shortening a host are validated', () => {
  assert.throws(() => addOpening(plan, 'w_top', 'door', 0.2), /past/)
  assert.throws(() => addOpening(plan, 'w_top', 'door', 3), /overlaps/)
  assert.throws(() => changeOpening(plan, 'd_main', { height: 3 }), /above/)
  assert.throws(() => changeOpening(plan, 'd_main', { width: NaN }), /positive/)
  assert.throws(() => changeOpening(plan, 'd_main', { center: 9.6 }), /past/)
  assert.throws(() => moveWall(plan, 'w_top', { x: -7, y: 0 }, 'end'), /past/)
  assert.throws(() => moveWall(plan, 'w_top', { x: 0, y: 4 }), /past/)
})

test('openings can be added, moved, resized, flipped, retyped and deleted', () => {
  const p = addOpening(plan, 'w_top', 'door', 5)
  const id = p.openings.at(-1).id
  const q = changeOpening(p, id, { center: 6, width: 1.1, hinge: 'end', swing: 'left' })
  assert.equal(writePlan(q).openings.at(-1).swing_side, 'left')
  const v = changeOpening(q, id, { kind: 'ventilator' })
  const o = writePlan(v).openings.at(-1)
  assert.equal(o.type, 'window')
  assert.equal(o.subtype, 'ventilator')
  assert.equal(o.hinge, undefined)
  assert.equal(o.position_m, 6)
  assert.ok(isPlanJSON(writePlan(v)))
  assert.deepEqual(removeOpening(v, id), plan)
})

test('two-point calibration scales all plan geometry and areas, preserving vertical dimensions', () => {
  close(parseLength(`12'6"`), 3.81)
  close(parseLength('12′ 6″'), 3.81)
  close(parseLength('12 ft 6 in'), 3.81)
  close(parseLength('3.81 m'), 3.81)
  close(parseLength('3.81'), 3.81)
  for (const invalid of ['-1', '0', '12ft 12in', '1,2', '3 bananas']) assert.throws(() => parseLength(invalid))
  const a = { x: 1, y: 1 }
  assert.throws(() => setScale(plan, a, a, '12'), /different/)
  const stairs = [{ id: 's', level_id: 'L0', type: 'straight', polygon: example.rooms[0].polygon, up_direction: { x: 1, y: 0 } }]
  const p = setScale(readPlan({ ...example, stairs }), a, { x: 1, y: 2.905 }, `12'6"`)
  const out = writePlan(p)
  close(out.walls[0].end.x, 20)
  close(out.walls[0].thickness_m, 0.46)
  close(out.openings[0].position_m, 6)
  close(out.openings[0].width_m, 2)
  close(out.openings[0].height_m, 2.1)
  close(out.rooms[0].area_m2, 25.22 * 4)
  close(out.stairs[0].polygon[0].y, 0.23)
  close(out.stairs[0].up_direction.x, 1)
  close(out.annotations[0].position.x, 6.0576)
  close(out.source.pixels_per_meter, 50)
  assert.ok(isPlanJSON(out))
})

test('history undoes and redoes complete edits, drops future on a branch and supports reset', () => {
  const h = { current: plan, past: [], future: [] }
  const p = changeRoom(plan, 'r_living', { name: 'Library', type: 'study' })
  const edited = record(h, p)
  assert.equal(undo(edited).current, plan)
  assert.equal(redo(undo(edited)).current, p)
  assert.equal(writePlan(p).rooms[0].type, 'study')
  assert.equal(undo(record(edited, plan)).current, p)
  const branch = record(undo(edited), removeOpening(plan, 'd_main'))
  assert.equal(redo(branch), branch)
  assert.equal(example.rooms[0].name, 'Living Room')
})

test('saved plans are scoped to account, project and source, and can be cleared', t => {
  const values = new Map()
  globalThis.localStorage = {
    getItem: key => values.get(key), setItem: (key, value) => values.set(key, value),
    removeItem: key => values.delete(key),
  }
  t.after(() => { delete globalThis.localStorage })
  const storage = projectStorage('a', '1')
  storage.save(writePlan(removeOpening(plan, 'd_main')))
  assert.throws(() => storage.save({ ...example, units: 'ft' }), /Invalid/)
  assert.equal(storage.load(example).plan.openings.length, 9)
  assert.equal(projectStorage('b', '1').load(example).plan, example)
  assert.equal(projectStorage('a', '2').load(example).plan, example)
  assert.equal(storage.load({ ...example, id: 'new' }).plan.id, 'new')
  storage.clear()
  assert.equal(storage.load(example).plan, example)
})
