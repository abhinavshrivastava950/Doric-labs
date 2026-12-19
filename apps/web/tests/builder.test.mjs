import test from 'node:test'
import assert from 'node:assert/strict'
import { Box3, Matrix4, Raycaster, Vector3 } from 'three'
import plan from '../../../packages/plan-schema/examples/simple-house.json' with { type: 'json' }
import { isPlanJSON } from '../src/three/planjson.ts'
import { buildHome, disposeHome } from '../src/three/builder/index.ts'
import { indianPresets } from '../src/three/presets/index.ts'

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

test('catalog doors fit the rough opening and swing from the specified jamb', () => {
  for (const id of ['d_main', 'd_bath', 'd_bed1']) {
    const opening = plan.openings.find(o => o.id === id)
    const unit = home.getObjectByName(id)
    const leaf = unit.children[0]
    assert.equal(leaf.userData.params.hinge, opening.hinge)
    assert.equal(leaf.userData.params.angle, 30)
    assert.ok(Math.abs(leaf.userData.door.opening[0] * leaf.scale.x - opening.width_m) < 1e-6)
    const bounds = new Box3().setFromObject(unit)
    assert.ok(bounds.max.z - unit.position.z > 0.3)
    assert.ok(unit.position.z - bounds.min.z < 0.1)
  }
  assert.ok(home.getObjectByName('d_bath').getObjectByName('PVC'))
})

test('each style maps room finishes, fitted parts, grills and the non-standard vent', () => {
  for (const style of Object.keys(indianPresets)) {
    const model = buildHome(plan, { style })
    const item = name => model.getObjectByName(name)
    const check = (name, kind) => assert.equal(item(name).userData.catalogId, kind + '.' + style)
    check('d_main', style === 'classic' ? 'door.main.panelled' : 'door.main.solid')
    check('d_bath', 'door.bathroom')
    check('d_bed1', 'door.internal.flush')
    check('win_kit', 'window.sliding2')
    check('vent_bath', 'ventilator.louvred')
    assert.ok(item('win_liv').getObjectByName('ms'))
    const vent = new Box3().setFromObject(item('vent_bath')).getSize(new Vector3())
    assert.ok(Math.abs(vent.x - 0.6) < 1e-5 && Math.abs(vent.y - 0.45) < 1e-5)
    assert.match(item('r_living').material.name, /^vitrified/)
    check('r_bath', 'floor.antiSkid')
    assert.ok(item('kitchen.straight.' + style))
    const dado = item('wall.bath.' + style)
    model.updateMatrixWorld()
    const hits = (x, y, z, dz) => new Raycaster(new Vector3(x, y, z), new Vector3(0, 0, dz), 0, 1)
      .intersectObject(dado).length
    assert.ok(hits(4.2, 1, 5, -1))
    assert.equal(hits(5, 1, 5, -1), 0)
    assert.ok(hits(5, 1.7, 7, 1))
    assert.equal(hits(5, 1.9, 7, 1), 0)
    disposeHome(model)
  }
})

test('double and French doors have a single perimeter frame and clear centre passage', () => {
  const [main] = plan.openings
  for (const subtype of ['double', 'french']) for (const style of Object.keys(indianPresets)) {
    const p = { ...plan, rooms: [], walls: [plan.walls[0]], openings: [{ ...main, subtype, width_m: 1.6 }] }
    const model = buildHome(p, { style })
    model.updateMatrixWorld()
    const door = model.getObjectByName(main.id)
    const through = (x, y) => new Raycaster(new Vector3(main.position_m + x, y, -1),
      new Vector3(0, 0, 1), 0, 2).intersectObject(door)
    assert.equal(through(0, 1).length, 0)
    assert.ok(through(0, 2.07).length, 'continuous head')
    for (const sign of [-1, 1]) {
      assert.ok(through(sign * 0.78, 1).length, 'outer jamb')
      assert.ok(through(sign * 0.4, 1).some(hit => hit.point.z > 0.1), 'open shutter')
    }
    disposeHome(model)
  }
})

test('adjacent inward swing stays clear of the kitchen counter', () => {
  const p = structuredClone(plan)
  Object.assign(p.openings.find(o => o.id === 'win_kit'), {
    type: 'door', subtype: 'single', width_m: 0.9, height_m: 2.1, sill_m: 0,
    position_m: 0.75, hinge: 'start', swing_side: 'right',
  })
  const model = buildHome(p)
  model.updateMatrixWorld()
  const door = new Box3().setFromObject(model.getObjectByName('win_kit'))
  const kitchen = new Box3().setFromObject(model.getObjectByName('kitchen.straight.modern'))
  const conflict = new Vector3(9.79, 0.84, 0.66)
  assert.ok(door.containsPoint(conflict))
  assert.ok(!kitchen.isEmpty() && !kitchen.containsPoint(conflict))
  assert.ok(!kitchen.intersectsBox(door))
  assert.ok(!kitchen.intersectsBox(new Box3(new Vector3(9.1, 0, 0.3), new Vector3(10, 2.1, 1.2))))
  disposeHome(model)
})

test('disposing a home releases its own geometry and preserves shared interior shapes', () => {
  const first = buildHome(plan)
  const second = buildHome(plan)
  const shapes = new Set()
  second.traverse(mesh => { if (mesh.isMesh) shapes.add(mesh.geometry) })
  const shared = new Set()
  first.traverse(mesh => { if (mesh.isMesh && shapes.has(mesh.geometry)) shared.add(mesh.geometry) })
  assert.ok(shared.size > 0)
  const disposed = new Set()
  for (const geometry of [...shared, first.getObjectByName('Walls').geometry]) {
    geometry.addEventListener('dispose', () => disposed.add(geometry))
  }
  disposeHome(first)
  assert.deepEqual([...disposed], [first.getObjectByName('Walls').geometry])
  disposeHome(second)
  assert.equal(disposed.size, 1)
})

test('alternative floor finishes, double and sliding doors, and fixed glazing', () => {
  const p = structuredClone(plan)
  p.openings.find(o => o.id === 'd_main').subtype = 'double'
  p.openings.find(o => o.id === 'd_bed1').subtype = 'sliding'
  p.openings.find(o => o.id === 'win_liv').subtype = 'fixed'
  const model = buildHome(p, { floors: { living: 'kota', bedroom: 'granite' } })
  const item = name => model.getObjectByName(name)
  assert.equal(item('r_living').material.name, 'kota')
  assert.equal(item('r_bed1').material.name, 'granite')
  assert.deepEqual(item('d_main').children.map(c => c.userData.params.hinge), ['start', 'end'])
  assert.equal(item('d_bed1').userData.catalogId, 'door.balcony.modern')
  assert.ok(item('win_liv').getObjectByName('glass'))
  assert.equal(item('win_liv').getObjectByName('grill.horizontal.modern').userData.params.openable, false)
  disposeHome(model)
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
  cut.updateMatrixWorld()
  const hardware = cut.getObjectByName('d_main').children[0].children
    .find(mesh => mesh.name === 'ms' && !mesh.isInstancedMesh)
  const metal = new Box3().setFromObject(hardware)
  assert.ok(metal.max.y > 4.2 && metal.max.y < 4.29, 'handle retained, upper hinge fully removed')
  const core = cut.getObjectByName('Masonry')
  const through = z => new Raycaster(new Vector3(1, 6, z), down)
  assert.equal(through(0).intersectObject(core).length, 1)
  assert.equal(through(0.11).intersectObject(core).length, 0)
  assert.equal(through(0.11).intersectObject(cut.getObjectByName('Walls')).length, 1)
  disposeHome(raised)
  disposeHome(cut)
})

test('all stair types stay within the section and plan envelope', () => {
  const stair = {
    id: 'first', level_id: plan.levels[0].id, up_direction: { x: 0, y: 1 },
    polygon: [{ x: 1, y: 2 }, { x: 3, y: 2 }, { x: 3, y: 6 }, { x: 1, y: 6 }],
  }
  for (const type of ['straight', 'l_shaped', 'u_shaped', 'spiral']) {
    const p = { ...plan, rooms: [], walls: [], openings: [], stairs: [{ ...stair, type }] }
    const model = buildHome(p, { cutHeight: 1.3 })
    const unit = model.getObjectByName(stair.id)
    const box = new Box3().setFromObject(unit)
    assert.ok(!box.isEmpty() && box.max.y <= 1.30001)
    assert.ok(box.min.x > 0.999 && box.max.x < 3.001 && box.min.z > 1.999 && box.max.z < 6.001)
    disposeHome(model)
  }
})

function spiralPlan(rise) {
  const stair = {
    id: 'spiral', type: 'spiral', level_id: plan.levels[0].id, up_direction: { x: 0, y: 1 },
    polygon: [{ x: 1, y: 2 }, { x: 3, y: 2 }, { x: 3, y: 4 }, { x: 1, y: 4 }],
  }
  return { ...plan, levels: [...plan.levels, { ...plan.levels[0], id: 'L1', elevation_m: rise }],
    rooms: [], walls: [], openings: [], stairs: [stair] }
}

for (const [rise, expectedTreads] of [[2.95, 7], [2.98, 8]]) {
  test(`spiral cut at 1.3 m retains trimmed posts and treads for a ${rise} m rise`, () => {
    const model = buildHome(spiralPlan(rise), { cutHeight: 1.3 })
    const unit = model.getObjectByName('spiral')
    const posts = unit.children.find(mesh => mesh.isInstancedMesh && mesh.name === 'ms')
    const treads = unit.getObjectByName('stone')
    assert.equal(posts.count, 7)
    assert.equal(treads.count, expectedTreads)
    assert.ok(Math.abs(new Box3().setFromObject(posts).max.y - 1.3) < 1e-6)
    assert.ok(new Box3().setFromObject(treads).max.y <= 1.3 + 1e-6)
    disposeHome(model)
  })
}

test('spiral steps ascend around a central pole to the next level with a continuous handrail', () => {
  const p = spiralPlan(3.2)
  assert.ok(isPlanJSON(p))
  const model = buildHome(p)
  model.updateMatrixWorld()
  const unit = model.getObjectByName('spiral')
  const treads = unit.getObjectByName('stone')
  assert.ok(treads.isInstancedMesh && treads.count > 12)
  const matrix = new Matrix4()
  for (let i = 0; i < treads.count; i++) {
    treads.getMatrixAt(i, matrix)
    assert.ok(Math.abs(matrix.elements[13] + 0.04 - 3.2 * (i + 1) / treads.count) < 1e-5)
  }
  const metal = unit.children.find(mesh => mesh.name === 'ms' && !mesh.isInstancedMesh)
  assert.ok(new Raycaster(new Vector3(2, 5, 3), down).intersectObject(metal).length)
  const bounds = new Box3().setFromObject(metal)
  assert.ok(bounds.max.y > 4.14 && bounds.min.x < 1.1 && bounds.max.x > 2.9)
  disposeHome(model)
})

test('a diagonal wall carries its opening, local swing and world transform together', () => {
  const diagonal = {
    ...plan, rooms: [],
    levels: [{ ...plan.levels[0], elevation_m: 2.5 }],
    walls: [{ ...plan.walls[0], start: { x: 2, y: 1 }, end: { x: 5, y: 5 } }],
    openings: [{ ...plan.openings[0], position_m: 2.5, swing_side: 'left' }],
  }
  const model = buildHome(diagonal, { style: indianPresets.classic, wireframe: true })
  model.updateMatrixWorld()
  const door = model.getObjectByName('d_main')
  const center = new Vector3(3.5, 2.5, 3)
  assert.ok(door.getWorldPosition(new Vector3()).distanceTo(center) < 1e-6)
  const right = new Vector3(-0.8, 0, 0.6)
  const leaf = new Box3().setFromObject(door)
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
