import assert from 'node:assert/strict'
import test from 'node:test'
import example from '../../../../../packages/plan-schema/examples/simple-house.json' with { type: 'json' }
import { buildHome, disposeHome } from '../builder/index.ts'
import { autoQuality, lighting, sunDirection } from './lighting.ts'
import { wallOcclusion } from './occlusion.ts'

test('sun bearings follow plan coordinates and dusk lowers the sun', () => {
  const north = sunDirection(0, lighting.day.elevation)
  const east = sunDirection(90, lighting.day.elevation)
  assert.ok(Math.abs(north.x) < 1e-8 && north.z < 0)
  assert.ok(Math.abs(east.z) < 1e-8 && east.x > 0)
  const dusk = sunDirection(90, lighting.dusk.elevation)
  assert.ok(dusk.y > 0 && dusk.y < east.y)
  assert.ok(Math.abs(dusk.length() - 1) < 1e-8)
})

test('automatic quality respects touch, CPU and GPU limits', () => {
  const gl = { capabilities: { maxSamples: 8, maxTextureSize: 16384 } }
  assert.equal(autoQuality(gl, true, 8), 'low')
  assert.equal(autoQuality(gl, false, 4), 'low')
  assert.equal(autoQuality(gl, false, 8), 'high')
  gl.capabilities.maxSamples = 4
  assert.equal(autoQuality(gl, false, 8), 'balanced')
  gl.capabilities.maxTextureSize = 4096
  assert.equal(autoQuality(gl, false, 8), 'low')
})

test('wall shading reuses floor pixels without changing floor or plaster UVs', t => {
  const home = buildHome(example)
  t.after(() => disposeHome(home))
  const walls = home.getObjectByName('Walls')
  const original = walls.geometry.attributes.uv
  const floor = home.getObjectByName(example.rooms[0].id).material
  const map = wallOcclusion(home)
  assert.equal(map, floor.aoMap)
  assert.equal(map.channel, 0)
  assert.equal(walls.material.aoMap.channel, 1)
  assert.equal(walls.material.aoMap.source, map.source)
  assert.equal(walls.geometry.attributes.uv, original)
  const uv = walls.geometry.attributes.uv1
  assert.equal(uv.count, original.count)
  assert.ok(uv.array.every(Number.isFinite))
})

test('a room called Walls keeps its shared floor UVs and both AO maps dispose once', () => {
  for (const count of [1, example.rooms.length]) {
    const plan = structuredClone(example)
    plan.rooms.length = count
    plan.rooms[0].id = 'Walls'
    const home = buildHome(plan)
    const floor = home.getObjectByName('Walls')
    const shell = home.children[0].children.find(child => child.userData.catalogId?.startsWith('wall.partition.'))
    const contact = floor.material.aoMap
    assert.equal(wallOcclusion(home), contact)
    assert.equal(floor.material.aoMap, contact)
    assert.equal(contact.channel, 0)
    assert.equal(floor.geometry.attributes.uv1, undefined)
    assert.ok(shell.geometry.attributes.uv1)
    const wallMap = shell.material.aoMap
    assert.equal(wallMap.channel, 1)
    assert.equal(wallMap.source, contact.source)
    const disposed = [0, 0]
    contact.addEventListener('dispose', () => disposed[0]++)
    wallMap.addEventListener('dispose', () => disposed[1]++)
    disposeHome(home)
    assert.deepEqual(disposed, [1, 1])
  }
})

test('a lower slab without a map never borrows the floor shadow from above', t => {
  const plan = structuredClone(example)
  plan.levels.push({ ...plan.levels[0], id: 'lower', elevation_m: -3 })
  plan.walls.push({ ...plan.walls[0], id: 'lower-wall', level_id: 'lower' })
  for (const elevation of [-3, 0.1]) {
    plan.levels[1].elevation_m = elevation
    plan.levels[1].slab_thickness_m = 0.4
    const home = buildHome(plan)
    t.after(() => disposeHome(home))
    assert.equal(wallOcclusion(home), undefined)
    assert.ok(home.children[0].getObjectByName('Walls').material.aoMap)
    assert.equal(home.children[1].getObjectByName('Walls').material.aoMap, null)
  }
})
