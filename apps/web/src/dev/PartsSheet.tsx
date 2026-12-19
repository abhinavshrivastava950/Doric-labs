import '@fontsource-variable/manrope'
import '@fontsource/instrument-serif/latin-400.css'
import './parts.css'
import { useEffect, useRef, useState } from 'react'
import {
  Color, DirectionalLight, HemisphereLight, InstancedMesh, Mesh, PCFShadowMap,
  PlaneGeometry, Scene, ShadowMaterial, WebGLRenderer,
} from 'three'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import { preview, rows, sheets } from './parts-preview.ts'

type Part = typeof rows[number]['variants'][number]

// One WebGL context for the entire sheet. Only draw a tile on reveal, resize or orbit.
const renderer = new WebGLRenderer({ antialias:true })
renderer.shadowMap.enabled = true
renderer.shadowMap.type = PCFShadowMap
const scene = new Scene()
scene.background = new Color(0xf1efe9)
const sun = new DirectionalLight(0xfff2de,2.35)
sun.position.set(-4,7,5)
sun.castShadow = true
sun.shadow.mapSize.set(1024,1024)
sun.shadow.normalBias = .004
sun.shadow.bias = -.00015
const ground = new Mesh(new PlaneGeometry(40,40),new ShadowMaterial({ opacity:.14 }))
ground.rotation.x = -Math.PI/2
ground.receiveShadow = true
scene.add(sun,ground,new HemisphereLight(0xfffaff,0xe2d7ca,1.8))

function Tile({ part }: { part: Part }) {
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const canvas = ref.current!
    const context = canvas.getContext('2d')!
    let dispose: (() => void) | undefined
    function mount() {
      dispose?.()
      const { clientWidth:w, clientHeight:h } = canvas
      if (!w || !h) return
      const ratio = Math.min(2,window.devicePixelRatio*1.5)
      canvas.width = Math.round(w*ratio)
      canvas.height = Math.round(h*ratio)
      const { camera, model, floor } = preview(part,w/h)
      const controls = new OrbitControls(camera,canvas)
      controls.enablePan = false
      controls.minZoom = .65
      controls.maxZoom = 6
      controls.saveState()
      const draw = () => {
        renderer.setSize(canvas.width,canvas.height,false)
        ground.position.y = floor-.002
        scene.add(model)
        renderer.render(scene,camera)
        context.drawImage(renderer.domElement,0,0)
        scene.remove(model)
      }
      controls.addEventListener('change',draw)
      const reset = () => controls.reset()
      canvas.addEventListener('dblclick',reset)
      draw()
      dispose = () => {
        controls.dispose()
        canvas.removeEventListener('dblclick',reset)
        model.traverse(child => {
          if (child instanceof Mesh) child.geometry.dispose()
          if (child instanceof InstancedMesh) child.dispose()
        })
      }
    }
    const resize = new ResizeObserver(mount)
    const observer = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting) resize.observe(canvas)
      else {
        resize.disconnect()
        dispose?.()
        dispose = undefined
      }
    }, { rootMargin:'350px' })
    observer.observe(canvas)
    return () => { observer.disconnect(); resize.disconnect(); dispose?.() }
  },[part])
  return <figure title={part.description + ' · ' + part.clearance}>
    <canvas ref={ref} aria-label={part.id}/>
    <figcaption>{part.id}</figcaption>
  </figure>
}

export function PartsSheet() {
  const [active,setActive] = useState(0)
  const visible = rows.filter(row => !active || sheets[active-1].families.includes(row.family))
  return <>
    <header><strong>Doric Labs</strong><span>Residential parts library &nbsp; / &nbsp; 01</span></header>
    <div className="title">
      <h1>Structure &amp; openings</h1>
      <p>Drag to orbit · Scroll to zoom · Double-click to reset</p>
    </div>
    <nav>{['All parts',...sheets.map(sheet => sheet.title)].map((title,i) =>
      <button key={title} aria-pressed={active===i} onClick={() => setActive(i)}>{title}</button>)}
      <span>{visible.length*3} parts</span>
    </nav>
    <div className="row heading"><span>Schedule · mm</span><b>Modern</b><b>Classic</b><b>Regular</b></div>
    {visible.map(({ family,label,size,variants }) =>
      <section className="row" key={variants[0].id}>
        <div className="label"><span>{family}</span><h2>{label}</h2><small>{size}</small></div>
        {variants.map(part => <Tile key={part.id} part={part}/>)}
      </section>)}
  </>
}

