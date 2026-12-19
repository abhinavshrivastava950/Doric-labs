import test from 'node:test'
import assert from 'node:assert/strict'
import { Box3, Raycaster, Vector3 } from 'three'
import plan from '../../../packages/plan-schema/examples/simple-house.json' with { type: 'json' }
import schema from '../../../packages/plan-schema/planjson.schema.json' with { type: 'json' }
import { buildHome, disposeHome } from '../src/three/builder/index.ts'
import { catalog, createInteriorMaterials, interiorEntry, interiorPart } from '../src/three/parts/interiors/index.ts'
import { modules, joint } from '../src/three/parts/interiors/surfaces.ts'
import { defaultFloor, indianPresets } from '../src/three/presets/index.ts'
import { rooms, sampleRoom } from '../src/dev/interiors-rooms.ts'

const styles = Object.keys(indianPresets)
const kits = Object.fromEntries(styles.map(style => [style, createInteriorMaterials(style)]))
const roomTypes = schema.properties.rooms.items.properties.type.enum
const part = (key, style, params = {}) => interiorPart(key + '.' + style)(params, kits[style])
const near = (a, b) => assert.ok(Math.abs(a - b) < .00001, `${a} ≠ ${b}`)
const bounds = object => new Box3().setFromObject(object)
const dimensions = object => bounds(object).getSize(new Vector3())
const down = (item, x, z, from = 3) =>
  new Raycaster(new Vector3(x, from, z), new Vector3(0, -1, 0)).intersectObject(item)[0].point.y

test('all catalog IDs resolve, with valid PlanJSON room types and bounded geometry', () => {
  assert.equal(new Set(catalog.map(e => e.id)).size, catalog.length)
  const families = new Set()
  for (const e of catalog) {
    const key = e.id.slice(0, e.id.lastIndexOf('.'))
    families.add(key)
    assert.ok(e.source && e.label && e.roomTypes.length && e.roomTypes.every(t => roomTypes.includes(t)), e.id)
    assert.equal(e.family, e.id.split('.')[0])
    for (const prop of ['min', 'default', 'max']) {
      const params = Object.fromEntries(Object.entries(e.parameters).map(([k, s]) => [k, s[prop]]))
      const model = interiorPart(e.id)(params, kits[e.style])
      assert.ok(model.isGroup)
      const b = bounds(model)
      const { width, depth } = model.userData.footprint
      assert.ok(!b.isEmpty() && b.min.y >= -.026 && b.max.y < 5, e.id)
      assert.ok(Math.max(-b.min.x, b.max.x) <= width / 2 + .0001, e.id + ' width ' + prop)
      assert.ok(Math.max(-b.min.z, b.max.z) <= depth / 2 + .0001, e.id + ' depth ' + prop)
    }
  }
  for (const id of families) for (const style of styles) assert.ok(interiorEntry(id + '.' + style))
  assert.throws(() => interiorPart('floor.laminate.modern', 'living'), RangeError)
  assert.throws(() => part('kitchen.u', 'regular', { counter: .911 }), RangeError)
  assert.throws(() => part('kitchen.parallel', 'classic', { depth: 2.1 }), RangeError)
  assert.throws(() => part('furniture.side', 'modern', { width: NaN }), RangeError)
  assert.throws(() => part('decor.plant', 'classic', { unsupported: 1 }), RangeError)
})

for (const style of styles) {
  const make = (key, params) => part(key, style, params)
  test(style + ' · brief bed sizes, H variants, storage and chair clearances', () => {
    for (const [key, width, market] of [['queen', 1.5, 1.52], ['king', 1.8, 1.83]]) {
      const bed = make('furniture.bed.' + key)
      near(dimensions(bed).x, width)
      near(dimensions(bed).z, 1.95)
      const variant = make('furniture.bed.' + key, { width: market, depth: 1.98 })
      near(dimensions(variant).x, market)
      near(dimensions(variant).z, 1.98)
      const { front, side } = bed.userData.clearance
      assert.ok(front >= .75 && side >= .6 && side <= .75)
    }
    const wardrobe = make('furniture.wardrobe')
    near(dimensions(wardrobe).z, .6)
    assert.ok(wardrobe.userData.clearance.front >= .75)
    for (const id of ['floor', 'wall']) {
      const shrine = dimensions(make('furniture.pooja.' + id))
      assert.ok(shrine.z >= .29 && shrine.z <= .51 && shrine.y >= 1.31999 && shrine.y <= 1.98001)
    }
    for (const seats of [4, 6]) {
      const set = make('furniture.dining.' + seats)
      if (seats === 6) near(set.userData.parameters.width, 1.8)
      near(set.userData.parameters.depth, .9)
      for (const gap of Object.values(set.userData.clearance)) assert.ok(gap >= .9)
    }
  })

  test(style + ' · H measured counter stack, aisle, dado and ceiling drop', () => {
    for (const layout of ['straight', 'l', 'u', 'parallel']) {
      for (const counter of [.81, .85, .91]) {
        const item = make('kitchen.' + layout, { counter })
        item.updateMatrixWorld()
        near(down(item, .02, -item.userData.footprint.depth / 2 + .42, counter + .1), counter)
        const run = item.children[0]
        const granite = run.children.filter(c => c.material?.name === 'platform').map(bounds)
        near(Math.max(...granite.map(b => b.max.z)) - run.position.z, .6)
        near(Math.min(...granite.map(b => b.min.z)) - run.position.z, 0)
        for (const b of granite) near(b.max.y - b.min.y, .02)
        const upper = new Raycaster(new Vector3(-.2, counter + .12, -item.userData.footprint.depth / 2 + .19),
          new Vector3(0, 1, 0)).intersectObject(item)[0]
        near(upper.point.y - counter, .6)
        const { width, depth } = item.userData.footprint
        if (layout === 'parallel') assert.ok(depth - 1.2 >= 1.2)
        if (layout === 'u') assert.ok(width - 1.2 >= 1.2)
      }
    }
    near(bounds(make('wall.bath')).max.y, 2.1)
    const dado = bounds(make('wall.kitchen', { counter: .88, dado: .75 }))
    near(dado.min.y, .88)
    near(dado.max.y, 1.63)
    for (const drop of [.075, .15]) {
      const pop = bounds(make('ceiling.pop', { height: 2.75, drop }))
      assert.ok(pop.min.y >= 2.4)
      assert.ok(Math.abs(pop.min.y - (2.75 - drop)) < .002)
    }
    const tray = make('bath.shower')
    tray.updateMatrixWorld()
    near(down(tray, 0, .35, .5) - down(tray, 0, -.35, .5), .7 * .015)
  })

  test(style + ' · floor UV scale and v1 builder integration', () => {
    const model = buildHome(plan, { style: indianPresets[style] })
    for (const r of plan.rooms) {
      const mat = model.getObjectByName(r.id).material
      assert.ok(mat.map?.isDataTexture)
      assert.ok(!['laminate', 'oak'].includes(mat.name))
      if (r.type === 'bedroom') assert.equal(mat.name, defaultFloor(r.type, style))
    }
    disposeHome(model)
    for (const name of ['vitrified600', 'vitrified800', 'vitrified1200']) {
      const mesh = make('floor.' + name, { width: 4.1, depth: 3.2 }).children[0]
      const { map } = mesh.material
      assert.equal(map, kits[style].finish(name).map)
      const [w, d] = modules[name]
      near(map.repeat.x * w * (w > .8 ? 1 : 2), 1)
      near(map.repeat.y * d * 2, 1)
      const uv = mesh.geometry.attributes.uv
      near(Math.max(...[8, 9, 10, 11].map(i => uv.getX(i))), 4.1)
      near(Math.max(...[8, 9, 10, 11].map(i => uv.getY(i))), 3.2)
      assert.ok(joint >= .002 && joint <= .003)
      assert.ok(map.image.data[0] < map.image.data[(27 * 512 + 35) * 4])
    }
  })

  test(style + ' · room samples, clear routes and bed access', () => {
    assert.deepEqual(Object.keys(rooms).sort(), [...roomTypes].sort())
    for (const type of roomTypes) {
      const room = sampleRoom(type, kits[style])
      assert.notEqual(defaultFloor(type, style), 'laminate')
      assert.ok(room.children.length >= 3)
      const [w, d] = rooms[type]
      const solids = room.children.filter(c => /^(furniture|bath|kitchen)\.|^decor\.plant/.test(c.name))
      const rects = solids.map(item => {
        const b = bounds(item)
        assert.ok(b.min.x >= -w / 2 - .001 && b.max.x <= w / 2 + .001 &&
          b.min.z >= -d / 2 - .001 && b.max.z <= d / 2 + .001, type + ' ' + item.name)
        return b
      })
      for (const [i, a] of rects.entries()) for (const b of rects.slice(i + 1)) {
        assert.ok(!a.intersectsBox(b), type + ' overlap ' + solids[i].name)
      }
      if (type === 'bedroom') {
        const [bed, left, right, wardrobe] = rects
        assert.ok(bed.min.x - left.max.x >= .6 && right.min.x - bed.max.x >= .6)
        assert.ok(d / 2 - bed.max.z >= .9 && bed.min.x - wardrobe.max.x >= .9)
      }
      if (type === 'dining') {
        assert.ok(w / 2 - rects[0].max.x >= .9 && d / 2 - rects[0].max.z >= .9)
      }
      if (type === 'living') {
        const [sofa, table, tv] = rects
        assert.ok(table.min.z - sofa.max.z >= .9 && tv.min.z - table.max.z >= .9)
      }
    }
  })
}
