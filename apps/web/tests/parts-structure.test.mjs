import test from 'node:test'
import assert from 'node:assert/strict'
import { Box3, Matrix4, MeshStandardMaterial, Raycaster, Vector3 } from 'three'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import { preview, rows, sheets } from '../src/dev/parts-preview.ts'
import plan from '../../../packages/plan-schema/examples/simple-house.json' with { type:'json' }
import { structureParts, structurePart } from '../src/three/parts/structure/index.ts'
import { spaces } from '../src/three/parts/structure/grills.ts'

const bounds = group => new Box3().setFromObject(group)
const size = group => bounds(group).getSize(new Vector3())
const near = (actual,expected) => assert.ok(Math.abs(actual-expected)<1e-5,actual+' != '+expected)
const styles = ['classic','modern','regular']
const make = (name,params={},style='modern') => structurePart(name+'.'+style).generate(params)

test('catalog covers each design in all three styles, with sourced defaults and bounded inputs', () => {
  const designs = new Map()
  for (const part of structureParts) {
    const key = part.family+'.'+part.kind
    if (!designs.has(key)) designs.set(key,[])
    designs.get(key).push(part.style)
    assert.ok(part.description && part.origin && part.footprint && part.clearance)
    for (const [name,rule] of Object.entries(part.params)) {
      assert.ok(rule.source)
      if (rule.enum) assert.ok(rule.enum.includes(rule.default))
      else {
        assert.ok(rule.min<=rule.default && rule.default<=rule.max)
        for (const invalid of [rule.min-.001,rule.max+.001,NaN]) {
          assert.throws(() => part.generate({ [name]:invalid }),RangeError)
        }
      }
    }
  }
  assert.equal(designs.size,36)
  for (const variants of designs.values()) assert.deepEqual(variants.sort(),styles)
  assert.throws(() => structurePart('missing'),RangeError)
  assert.throws(() => make('door.safety',{hinge:'left'}),RangeError)
  assert.throws(() => make('wall.external',{lenght:1}),RangeError)
})

test('all catalog defaults produce finite local meshes and respect their schedule', () => {
  for (const part of structureParts) {
    const g = part.generate(), p = g.userData.params, b = bounds(g), s = size(g)
    assert.ok(g.isGroup && g.name===part.id && s.x>0 && s.y>0 && s.z>0,part.id)
    let draws = 0
    g.traverse(child => {
      if (!child.isMesh) return
      draws++
      assert.ok(child.geometry.attributes.position.array.every(Number.isFinite),part.id)
      if (child.isInstancedMesh) assert.ok(child.instanceMatrix.array.every(Number.isFinite))
    })
    assert.ok(draws<=20,part.id+' draw count '+draws)
    if (p.gap) assert.ok(p.gap<=.1)
    switch (part.family) {
      case 'wall':
        near(b.min.y,-p.plinth)
        assert.ok(p.plinth>=.45 && p.plinth<=.6 && p.height>=2.75)
        near(size(g.getObjectByName('dpc')).y,.04)
        near(size(g.getObjectByName('masonry')).z,part.kind==='external'?.23:.115)
        near(g.userData.finishedThickness,part.kind==='external'?.257:.139)
        break
      case 'rcc':
        if (part.kind==='parapet') assert.ok(s.y>=1 && s.y<=1.2)
        if (part.kind==='column') near(size(g.getObjectByName('concrete')).z,.23)
        if (part.kind==='lintel') { near(g.userData.elevation,2.1); near(s.y,.15) }
        if (part.kind==='chajja') {
          near(b.max.z,p.projection)
          assert.ok(b.max.z<=.75 && g.userData.elevation+b.min.y>=2.2-1e-6)
        }
        if (part.kind==='beam') {
          near(s.y,.45)
          near(g.userData.drop,.3)
          assert.ok(3-.056-s.y>=2.4)
        }
        if (part.kind==='plinth') near(s.y,.3)
        if (part.kind==='mumty') {
          assert.ok(s.y<=3 && s.y-.15>=2.2)
          assert.ok(g.getObjectByName('Terrace exit'))
        }
        break
      case 'door':
        near(s.y,2.1)
        assert.ok(p.width>=.75)
        if (part.kind==='balcony') assert.ok(p.width>=1.5 && p.width<=1.8)
        else {
          const {frame,handleY,opening} = g.userData.door
          near(opening[0],s.x)
          near(frame[1],.062)
          near(handleY,1.05)
          if (part.kind.startsWith('main')) {
            near(frame[0],.1)
            assert.ok(p.width>=1 && p.width<=1.2)
          }
          if (part.kind==='internal.flush') { near(p.width,.9); near(frame[0],.075) }
          if (part.kind==='bathroom') { near(p.width,.75); assert.equal(p.frame,'WPC') }
        }
        break
      case 'grill':
      case 'window':
      case 'ventilator':
        near(s.x,p.width)
        near(b.min.y,0)
        near(b.max.y+g.userData.elevation,2.1)
        if (part.family==='ventilator') {
          assert.ok(s.x*s.y>=.3 && Math.min(s.x,s.y)>=.3)
          if (part.kind==='louvred') assert.ok(g.getObjectByName('frosted').isInstancedMesh)
        } else assert.ok(g.getObjectByName('ms').isInstancedMesh)
        break
      case 'stair': {
        const {riser,flights,tread,width,landing,waist,exit} = g.userData.stair
        assert.deepEqual(flights,[9,9])
        assert.ok(riser<=.19 && tread>=.25 && width>=1 && landing>=width)
        near(waist,.15)
        near(exit[1],3)
        assert.ok(p.handrail>=.9 && p.handrail<=1)
        break
      }
      case 'railing':
        near(s.x,p.width)
        assert.ok(s.y>=1 && s.y<=1.2)
        break
      case 'site':
        if (part.kind==='compound') assert.ok(p.height<=1.5 && b.max.y<=2.4)
        else if (part.kind==='pillar') near(s.y,2.1)
        else {
          near(b.max.y,p.height)
          assert.ok(p.height>=1.5 && p.height<=2.1)
          if (part.kind==='pedestrian') assert.ok(p.width>=.9 && p.width<=1.1)
          else assert.ok(p.width>=3 && p.width<=3.6)
        }
        break
      default: assert.fail(part.id)
    }
  }
})

test('frame alignment, downstand, projection and boundary limits include finish edges', () => {
  for (const style of styles) {
    for (const section of ['230x230','230x300','300x300']) for (const flush of ['inner','outer']) {
      const g = make('rcc.column',{ section,flush },style)
      const b = bounds(g.getObjectByName('concrete')).translate(new Vector3(0,0,g.userData.wallOffsetZ))
      near(flush==='outer'?b.max.z:b.min.z,flush==='outer'?.115:-.115)
      near(b.max.z-b.min.z-.23,section==='230x230'?0:.07)
    }
    near(make('rcc.beam',{depth:.3,slab:.125},style).userData.drop,.175)
    near(bounds(make('rcc.chajja',{projection:.75},style)).max.z,.75)
    near(size(make('site.compound',{grille:0},style)).y,1.5)
    near(size(make('site.compound',{grille:.9},style)).y,2.4)
  }
})

test('PlanJSON swing rotates around the chosen jamb and toward the requested side', () => {
  const doors = plan.openings.filter(o => o.type==='door')
  for (const {hinge,width_m:width} of doors) for (const swing_side of ['left','right']) {
    const kind = width===.75?'bathroom':width===.9?'internal.flush':'main.solid'
    const g = make('door.'+kind,{hinge,swing_side,width,angle:90})
    const open = bounds(g)
    const side = swing_side==='left'?-1:1
    assert.ok((side===1 ? open.max.z : -open.min.z)>width-.03)
    const x = (hinge==='start'?-1:1)*(width/2-.014)
    const ray = new Raycaster(new Vector3(x-.05,.7,side*width*.5),new Vector3(1,0,0),0,.1)
    assert.ok(ray.intersectObject(g).length>0)
  }
})

test('opening schedules, optional openable MS panel and wet-room area', () => {
  for (const kind of ['casement','sliding2','sliding3']) {
    for (const [width,height] of [[1.2,1.2],[1.5,1.2],[1.8,1.2],[1.2,.9]]) {
      const w = make('window.'+kind,{width,height,pattern:'none'})
      near(size(w).x,width)
      near(w.userData.elevation,2.1-height)
    }
  }
  for (const kind of ['fixed','louvred']) {
    for (const [width,height] of [[.6,.6],[.9,.45]]) near(size(make('ventilator.'+kind,{width,height})).y,height)
    assert.throws(() => make('ventilator.'+kind,{width:.6,height:.45}),RangeError)
  }
  for (const kind of ['grid','jali','geometric','horizontal','scroll']) {
    assert.ok(bounds(make('grill.'+kind,{grillAngle:90})).max.z>.58)
    assert.ok(size(make('grill.'+kind,{openable:false,grillAngle:90})).z<.05)
  }
})

test('actual picket spacing and both stair runs follow the nominal section', () => {
  for (const gap of [.04,.095,.1]) {
    const bars = make('railing.ms',{gap},'regular').getObjectByName('ms')
    const m = new Matrix4(), widths = []
    for (let i=0; i<bars.count; i++) {
      bars.getMatrixAt(i,m)
      if (m.elements[5]>.5) widths.push(m.elements[12])
    }
    assert.equal(widths.length,spaces(3,.016,gap))
    for (let i=1; i<widths.length; i++) assert.ok(widths[i]-widths[i-1]-.016<=gap+1e-6)
  }
  for (const kind of ['straight','l_shaped','dogleg']) for (const height of [3,3.15,3.3]) {
    for (const target of [.15,.17,.19]) {
      const g = make('stair.'+kind,{height,riser:target,width:1,tread:.25})
      const {riser,flights:[a,b],tread,exit} = g.userData.stair
      assert.ok(a<=12 && b<=12 && riser<=target+1e-8)
      near((a+b)*riser,height)
      const steps = g.getObjectByName('stone')
      function check(x,z,y) {
        const hit = new Raycaster(new Vector3(x,5,z),new Vector3(0,-1,0)).intersectObject(steps)[0]
        near(hit.point.y,y)
      }
      for (let i=0; i<a; i++) check((i+.5)*tread,0,(i+1)*riser)
      for (let i=0; i<b-1; i++) {
        const delta = (b-1.5-i)*tread
        check(exit[0]+(kind==='dogleg'?delta:kind==='straight'?-delta:0),
          exit[2]-(kind==='l_shaped'?delta:0),(i+a+1)*riser)
      }
    }
  }
})

test('material slots preserve caller identity', () => {
  const mat = new MeshStandardMaterial()
  const wall = structurePart('wall.external.modern').generate({}, {outerPlaster:mat,texturePaint:mat})
  for (const name of ['outerPlaster','texturePaint']) assert.equal(wall.getObjectByName(name).material,mat)
})

test('contact sheet frames every ID once and supports orbit, zoom and reset', () => {
  const seen = new Set()
  for (const row of rows) {
    assert.equal(sheets.filter(sheet => sheet.families.includes(row.family)).length,1)
    assert.equal(row.variants.length,3)
    for (const part of row.variants) {
      assert.ok(!seen.has(part.id))
      seen.add(part.id)
      const { model,camera } = preview(part,366/236)
      const projection = camera.projectionMatrix.clone().multiply(camera.matrixWorldInverse)
      const b = bounds(model).applyMatrix4(projection)
      assert.ok(b.min.x>=-1 && b.min.y>=-1 && b.max.x<=1 && b.max.y<=1,part.id)
      const controls = new OrbitControls(camera)
      const initial = camera.position.clone()
      controls.rotateLeft(.4)
      controls.dollyIn(.8)
      controls.update()
      assert.ok(camera.position.distanceTo(initial)>1 && camera.zoom!==1)
      controls.reset()
      near(camera.position.distanceTo(initial),0)
      near(camera.zoom,1)
    }
  }
  assert.equal(seen.size,structureParts.length)
})
