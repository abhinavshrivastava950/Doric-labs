import assert from 'node:assert/strict'
import test from 'node:test'
import { Box3, Scene } from 'three'
import example from '../../../packages/plan-schema/examples/simple-house.json' with { type: 'json' }
import { buildHome, disposeHome } from '../src/three/builder/index.ts'
import { resultFile } from '../src/results/downloads.ts'
import { openingSchedule } from '../src/results/measurements.ts'
import { viewerStyle } from '../src/results/presets.ts'

test('GLB preserves the chosen finish and full solid walls during a wireframe cutaway', async t => {
  // Use a texture-free wall so Three's binary writer only needs the browser FileReader API.
  const plan = { ...example, walls: [{ ...example.walls[0], kind: 'interior' }], rooms: [], openings: [] }
  if (!globalThis.FileReader) {
    globalThis.FileReader = class {
      async readAsArrayBuffer(blob) {
        this.result = await blob.arrayBuffer()
        this.onloadend()
      }
    }
    t.after(() => { delete globalThis.FileReader })
  }
  const scene = new Scene()
  const home = buildHome(plan, { style: viewerStyle('classic'), wireframe: true, cutHeight: 1.3 })
  t.after(() => disposeHome(home))
  scene.add(home)
  const live = home.getObjectByName('Walls')
  const blob = await resultFile({ scene }, plan, 'classic', 'glb')
  const bytes = Buffer.from(await blob.arrayBuffer())
  assert.equal(bytes.toString('ascii', 0, 4), 'glTF')
  assert.equal(bytes.readUInt32LE(8), bytes.length)
  const gltf = JSON.parse(bytes.toString('utf8', 20, 20 + bytes.readUInt32LE(12)))
  for (const mesh of gltf.meshes) {
    for (const primitive of mesh.primitives) assert.equal(primitive.mode ?? 4, 4, 'TRIANGLES')
  }
  const wall = gltf.nodes.find(node => node.name === 'Walls')
  const primitive = gltf.meshes[wall.mesh].primitives[0]
  const positions = gltf.accessors[primitive.attributes.POSITION]
  assert.ok(Math.abs(positions.max[1] - plan.levels[0].height_m) < 1e-5)
  const color = gltf.materials[primitive.material].pbrMetallicRoughness.baseColorFactor
  assert.deepEqual(color.slice(0, 3), live.material.color.toArray())
  assert.equal(live.material.wireframe, true)
  assert.ok(Math.abs(new Box3().setFromObject(live).max.y - 1.3) < 1e-5)
})

test('opening marks match type, preserve unique marks and reserve case collisions', () => {
  const door = example.openings.find(o => o.type === 'door')
  const vent = example.openings.find(o => o.subtype === 'ventilator')
  const window = example.openings.find(o => o.subtype === 'casement')
  const rows = openingSchedule([
    { ...door, id: 'o1' },
    { ...vent, id: 'W12' },
    { ...door, id: 'D1', width_m: 0.9 },
    { ...door, id: 'd1', width_m: 0.8 },
    { ...door, id: ' d3 ', width_m: 0.7 },
    { ...window, id: 'w1' },
    { ...door, id: 'passage', type: 'opening', subtype: undefined },
  ])
  assert.deepEqual(rows.map(r => r.code), ['D2', 'D3', 'D4', 'D5', 'W1', 'V1', 'O2'])
  assert.equal(new Set(rows.map(r => r.code)).size, rows.length)
  assert.equal(rows.find(r => r.code === 'V1').label, 'Ventilator')
  assert.equal(rows.find(r => r.code === 'D3').size, '700 × 2100')
})

test('marks sort numerically and unmarked sizes group at millimetre precision', () => {
  const rows = openingSchedule([
    ...['D10', 'D2', 'D1'].map(id => ({ ...example.openings[0], id })),
    ...[1.2001, 1.2004, 1.2006].map((width_m, i) =>
      ({ id: `window-${i}`, type: 'window', width_m, height_m: 1.2 + i * 0.0001 })),
  ])
  assert.deepEqual(rows.map(r => r.code), ['D1', 'D2', 'D10', 'W1', 'W2'])
  assert.deepEqual(rows.slice(3).map(r => [r.size, r.quantity]), [['1200 × 1200', 2], ['1201 × 1200', 1]])
})

test('identical unmarked fittings share a row and retain the total quantity', () => {
  const rows = openingSchedule(example.openings)
  assert.equal(rows.reduce((total, row) => total + row.quantity, 0), example.openings.length)
  assert.equal(rows.find(row => row.label === 'Casement window').quantity, 3)
})
