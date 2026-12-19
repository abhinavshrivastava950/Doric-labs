import '@fontsource-variable/manrope'
import '@fontsource/instrument-serif'
import './interiors.css'
import {
  Box3, Color, DirectionalLight, Group, HemisphereLight, InstancedMesh, Mesh, MeshStandardMaterial,
  OrthographicCamera, PCFShadowMap, Scene, Vector3, WebGLRenderer,
} from 'three'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import { indianPresets, type Style } from '../three/presets/index.ts'
import {
  catalog, createInteriorMaterials, interiorPart, type RoomType,
} from '../three/parts/interiors/index.ts'
import { kit } from '../three/parts/interiors/kit.ts'
import { rooms, sampleRoom } from './interiors-rooms.ts'

const element = (id: string) => document.getElementById(id)!
const label = (s: string) => s[0].toUpperCase() + s.slice(1).replaceAll('_', ' ')
const mm = (x: number) => Math.round(x * 1000)
const size = (w: number, d: number) => `${mm(w)} × ${mm(d)} mm`
const collections = ['Rooms', 'Finishes', 'Kitchen', 'Bath', 'Furniture', 'Decor']
let style: Style = 'modern'
let collection = 'Rooms'
let materials = createInteriorMaterials(style)
let selected = 'bedroom'

interface Card {
  key: string
  name: string
  info: string
  detail: string
  make: () => Group
}

function cards(): Card[] {
  if (collection === 'Rooms') return (Object.keys(rooms) as RoomType[]).map(type => ({
    key: type, name: label(type), info: size(...rooms[type]),
    detail: `${indianPresets[style].frameType} frames · ${indianPresets[style].doorType} doors`,
    make: () => sampleRoom(type, materials),
  }))
  const finishes = collection === 'Finishes'
  const list: Card[] = catalog.filter(e => e.style === style && (finishes
    ? ['floor', 'wall', 'ceiling'].includes(e.family) : label(e.family) === collection))
    .map(e => ({
      key: e.id.slice(0, e.id.lastIndexOf('.')), name: e.label,
      info: size(e.footprint.width, e.footprint.depth),
      detail: [e.id, e.source,
        e.clearance.front ? `Front clearance ${mm(e.clearance.front)} mm` : '',
        e.clearance.side ? `Side clearance ${mm(e.clearance.side)} mm` : '',
        e.clearance.aisle ? `Aisle ${mm(e.clearance.aisle)} mm` : '',
      ].filter(Boolean).join(' · '),
      make: () => interiorPart(e.id)({}, materials),
    }))
  if (finishes) {
    const swatches = new Set([...Object.values(materials), materials.finish('platform'),
      materials.finish('teak'), materials.finish('print'), materials.finish('bathTile'), materials.finish('kitchenTile')])
    for (const mat of swatches) {
      if (!(mat instanceof MeshStandardMaterial)) continue
      list.push({
        key: 'swatch.' + mat.name, name: label(mat.name), info: '#' + mat.color.getHexString(),
        detail: `Roughness ${mat.roughness} · Metalness ${mat.metalness}`,
        make: () => {
          const k = kit()
          k.panel(mat, 1, .09, 1, 0, 0, 0)
          return k.finish()
        },
      })
    }
  }
  return list
}

// One WebGL context, on-demand frames and lazy contact-sheet thumbnails.
const renderer = new WebGLRenderer({ antialias: true })
renderer.shadowMap.enabled = true
renderer.shadowMap.type = PCFShadowMap
const scene = new Scene()
scene.background = new Color('#eeede7')
const sun = new DirectionalLight('#fff1dd', 2.12)
sun.shadow.mapSize.set(1024, 1024)
sun.castShadow = true
sun.shadow.normalBias = .009
sun.shadow.bias = -.0002
scene.add(sun, sun.target, new HemisphereLight('#fffcf5', '#c4b6a6', 1.94))
const camera = new OrthographicCamera(-1, 1, 1, -1, .01, 100)
const hero = document.createElement('canvas')
element('model').append(hero)
const controls = new OrbitControls(camera, hero)
controls.enablePan = false
controls.minZoom = .5
controls.maxZoom = 6
let current: Group
let active: Card

function fit(model: Group, key: string, aspect: number) {
  const bounds = new Box3().setFromObject(model)
  const center = bounds.getCenter(new Vector3())
  const extent = bounds.getSize(new Vector3())
  const flat = key.startsWith('floor.') || key.startsWith('swatch.') || key === 'decor.rug'
  const under = key.startsWith('ceiling.') || key === 'decor.fan'
  const direction = flat ? new Vector3(.02, 2.6, 1) : new Vector3(.66, under ? -1.42 : .78, 1)
  const target = new OrthographicCamera(-1, 1, 1, -1, .01, 100)
  target.position.copy(center).addScaledVector(direction.normalize(), 16)
  target.lookAt(center)
  target.updateMatrixWorld()
  const box = bounds.clone().applyMatrix4(target.matrixWorldInverse)
  const scale = 1.08 * Math.max(box.max.x / aspect, box.max.y, .1)
  Object.assign(target, { left: -scale * aspect, right: scale * aspect, top: scale, bottom: -scale })
  target.updateProjectionMatrix()
  const radius = extent.length() * .6
  sun.target.position.copy(center)
  sun.position.copy(center).add(new Vector3(4, under ? -7 : 8, 3))
  Object.assign(sun.shadow.camera, { left: -radius, right: radius, top: radius, bottom: -radius })
  sun.shadow.camera.updateProjectionMatrix()
  return { target, center }
}

function render(model: Group, view: OrthographicCamera, canvas: HTMLCanvasElement) {
  renderer.setSize(canvas.width, canvas.height, false)
  scene.add(model)
  renderer.render(scene, view)
  canvas.getContext('2d')!.drawImage(renderer.domElement, 0, 0)
  scene.remove(model)
}
function dispose(model: Group) {
  model.traverse(child => {
    if (child instanceof InstancedMesh) child.dispose()
    else if (child instanceof Mesh) child.geometry.dispose()
  })
}

function reset() {
  const ratio = Math.min(1.6, window.devicePixelRatio)
  hero.width = Math.round(hero.clientWidth * ratio)
  hero.height = Math.round(hero.clientHeight * ratio)
  const { target, center } = fit(current, active.key, hero.width / hero.height)
  camera.copy(target)
  controls.target.copy(center)
  controls.update()
  render(current, camera, hero)
}
controls.addEventListener('change', () => render(current, camera, hero))
element('reset').onclick = reset

function show(card: Card) {
  if (current) dispose(current)
  active = card
  selected = card.key
  current = card.make()
  element('category').textContent = style + ' / ' + collection
  element('title').textContent = card.name
  element('dimensions').textContent = card.info
  element('spec').textContent = card.detail
  for (const btn of element('gallery').querySelectorAll('button')) {
    btn.setAttribute('aria-pressed', String(btn.dataset.key === selected))
  }
  reset()
}
const thumbnails = new IntersectionObserver(entries => {
  for (const entry of entries) {
    if (!entry.isIntersecting || !(entry.target instanceof HTMLCanvasElement)) continue
    thumbnails.unobserve(entry.target)
    const canvas = entry.target
    const card = sheet[Number(canvas.dataset.index)]
    const item = card.make()
    const { target } = fit(item, card.key, 1.5)
    render(item, target, canvas)
    dispose(item)
  }
  if (current) fit(current, active.key, hero.width / hero.height)
}, { rootMargin: '80px' })
let sheet: Card[]

function refresh() {
  thumbnails.disconnect()
  sheet = cards()
  const gallery = element('gallery')
  gallery.replaceChildren()
  element('summary').textContent = indianPresets[style].name + ' / ' + sheet.length + ' ' + collection
  sheet.forEach((card, index) => {
    const button = document.createElement('button')
    button.dataset.key = card.key
    const canvas = document.createElement('canvas')
    canvas.width = 450
    canvas.height = 300
    canvas.dataset.index = String(index)
    const name = document.createElement('strong')
    name.textContent = card.name
    const info = document.createElement('small')
    info.textContent = card.info
    button.append(canvas, name, info)
    button.onclick = () => {
      show(card)
      element('model').scrollIntoView({ block: 'center' })
    }
    gallery.append(button)
    thumbnails.observe(canvas)
  })
  show(sheet.find(c => c.key === selected) ?? sheet[0])
  for (const b of document.querySelectorAll('nav button')) {
    b.setAttribute('aria-pressed', String(b.textContent === label(style) || b.textContent === collection))
  }
}

function option(id: string, name: string, action: () => void) {
  const btn = document.createElement('button')
  btn.textContent = label(name)
  btn.onclick = () => { action(); refresh() }
  element(id).append(btn)
}
const kits = new Map<Style, typeof materials>([[style, materials]])
for (const s of Object.keys(indianPresets) as Style[]) option('styles', s, () => {
  style = s
  materials = kits.get(s) ?? createInteriorMaterials(s)
  kits.set(s, materials)
})
for (const c of collections) option('filters', c, () => { collection = c })
refresh()
new ResizeObserver(reset).observe(element('model'))
