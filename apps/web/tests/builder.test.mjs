import test from 'node:test'
import assert from 'node:assert/strict'
import { Box3, Matrix4, Raycaster, Vector3 } from 'three'
import plan from '../../../packages/plan-schema/examples/simple-house.json' with { type: 'json' }
import { isPlanJSON } from '../src/three/planjson.ts'
import { buildHome, disposeHome } from '../src/three/builder/index.ts'
import { warmWood } from '../src/three/materials.ts'
import { doubleDoor, singleDoor, slidingDoor } from '../src/three/assets/doors.ts'
import { fixedWindow } from '../src/three/assets/windows.ts'

const home = buildHome(plan)
home.updateMatrixWorld()
const walls = home.getObjectByName('Walls')
const down = new Vector3(0, -1, 0)

test('guard follows the shared contract, including optional and nullable fields', () => {
  assert.ok(isPlanJSON(plan))
  assert.ok(!isPlanJSON({ ...plan, units: 'ft' }))
  assert.ok(!isPlanJSON({ ...plan, extra: 0 }))
  assert.ok(!isPlanJSON({ ...plan, rooms: [{ ...plan.rooms[0], polygon: [] }] }))
})

test('all ten openings are clear to both jambs and bounded by the correct sill and header', () => {
  assert.equal(plan.openings.length, 10)
  for (const o of plan.openings) {
    const { start, end } = plan.walls.find(w => w.id === o.wall_id)
    const along = new Vector3(end.x - start.x, 0, end.y - start.y).normalize()
    const across = new Vector3(-along.z, 0, along.x)
    const center = new Vector3(start.x, o.sill_m, start.y).addScaledVector(along, o.position_m)
    assert.ok(center.distanceTo(home.getObjectByName(o.id).position) < 1e-6)
    function hits(offset, dy, mesh = walls) {
      const from = center.clone().addScaledVector(along, offset).addScaledVector(across, -0.3)
      from.y += dy
      return new Raycaster(from, across, 0, 0.6).intersectObject(mesh).length
    }
    for (const sign of [-1, 1]) {
      assert.equal(hits(sign * (o.width_m / 2 - 0.001), 0.02), 0, o.id)
      assert.ok(hits(sign * (o.width_m / 2 + 0.001), 0.02), o.id)
    }
    assert.equal(hits(0, o.height_m - 0.001), 0, o.id)
    assert.ok(hits(0, o.height_m + 0.001), o.id)
    if (o.sill_m) assert.ok(hits(0, -0.001), o.id)
    else {
      assert.equal(hits(0, 0.05, home.getObjectByName('Skirting')), 0)
      // Avoid the shared diagonal of the two threshold triangles.
      const ray = new Raycaster(center.clone().setY(0.2).addScaledVector(along, 0.05), down)
      assert.equal(ray.intersectObject(home.getObjectByName('Thresholds')).length, 1)
    }
  }
})

test('outer miters, T and cross joints have a single uninterrupted top', () => {
  for (const [x, z] of [[-0.09, -0.06], [10.09, 8.03], [6.01, 0.04], [6.02, 4.51], [4.01, 4.52]]) {
    const hits = new Raycaster(new Vector3(x, 3, z), down).intersectObject(walls)
    assert.equal(hits.length, 1)
    assert.ok(Math.abs(hits[0].point.y - 2.8) < 1e-6)
  }
})

test('leaf rotates 30 degrees toward the specified side from the selected jamb', () => {
  function check(door, hinge, side) {
    const matrix = new Matrix4()
    door.children.find(part => part.material.map).getMatrixAt(0, matrix)
    const axis = new Vector3(1, 0, 0).transformDirection(matrix)
    assert.ok(Math.abs(axis.x - Math.cos(Math.PI / 6)) < 1e-6)
    assert.ok(Math.abs(axis.z - hinge * side * 0.5) < 1e-6)
    assert.equal(Math.sign(matrix.elements[14]), side)
  }
  check(home.getObjectByName('d_main'), 1, 1)
  check(home.getObjectByName('d_bath'), -1, 1)
  check(singleDoor(1, 2, 0.2, { swing_side: 'left' }), 1, -1)
  for (const make of [doubleDoor, slidingDoor, fixedWindow]) {
    const group = make(1.6, 2, 0.2)
    assert.ok(group.isGroup)
    assert.ok(!new Box3().setFromObject(group).isEmpty())
  }
})

test('reversed rooms, raised levels, short walls, ceiling and capped section', () => {
  const p = structuredClone(plan)
  p.levels[0].elevation_m = 3
  p.rooms[0].polygon.reverse()
  p.walls.at(-1).height_m = 1.5
  const raised = buildHome(p, { ceiling: true })
  raised.updateMatrixWorld()
  const ray = new Raycaster(new Vector3(2, 8, 2), down)
  const hit = name => ray.intersectObject(raised.getObjectByName(name))[0].point.y
  assert.equal(hit('r_living'), 3)
  assert.ok(Math.abs(hit('Ceiling') - 5.84) < 1e-5)
  ray.ray.origin.set(4, 8, 6.1)
  assert.equal(hit('Walls'), 4.5)
  const cut = buildHome(p, { cutHeight: 1.3, ceiling: true })
  assert.ok(Math.abs(new Box3().setFromObject(cut).max.y - 4.3) < 1e-5)
  assert.ok(!cut.getObjectByName('Ceiling'))
  disposeHome(raised)
  disposeHome(cut)
})

test('a diagonal wall carries its opening, local swing and world transform together', () => {
  const diagonal = {
    ...plan, rooms: [],
    levels: [{ ...plan.levels[0], elevation_m: 2.5 }],
    walls: [{ ...plan.walls[0], start: { x: 2, y: 1 }, end: { x: 5, y: 5 } }],
    openings: [{ ...plan.openings[0], position_m: 2.5, swing_side: 'left' }],
  }
  const model = buildHome(diagonal, { style: warmWood, wireframe: true })
  model.updateMatrixWorld()
  const door = model.getObjectByName('d_main')
  const center = new Vector3(3.5, 2.5, 3)
  assert.ok(door.getWorldPosition(new Vector3()).distanceTo(center) < 1e-6)
  const right = new Vector3(-0.8, 0, 0.6)
  const leaf = new Box3().setFromObject(door.children.find(m => m.material.map))
  assert.ok(leaf.getCenter(new Vector3()).sub(center).dot(right) < 0)
  const ray = new Raycaster(center.clone().setY(3.5).sub(right), right)
  const mesh = model.getObjectByName('Walls')
  assert.equal(ray.intersectObject(mesh).length, 0)
  ray.ray.origin.y = 4.7
  assert.equal(ray.intersectObject(mesh).length, 1)
  assert.equal(mesh.material.wireframe, true)
  assert.equal(walls.material.wireframe, false)
  disposeHome(model)
})
