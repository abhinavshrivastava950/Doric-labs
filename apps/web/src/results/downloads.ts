import type { RootState } from '@react-three/fiber'
import { InstancedMesh, Mesh, MeshStandardMaterial, RedFormat, type Texture } from 'three'
import { buildHome, disposeHome } from '../three/builder/index.ts'
import type { PlanJSON } from '../three/planjson.ts'
import type { Style } from '../three/presets/index.ts'
import { viewerStyle } from './presets.ts'

type Format = 'png' | 'glb'

function snapshot(canvas: HTMLCanvasElement) {
  const copy = document.createElement('canvas')
  copy.width = canvas.width
  copy.height = canvas.height
  const context = copy.getContext('2d')
  if (!context) throw new Error('Could not create a snapshot canvas.')
  context.fillStyle = getComputedStyle(canvas).backgroundColor
  context.fillRect(0, 0, copy.width, copy.height)
  context.drawImage(canvas, 0, 0)
  return new Promise<Blob>((resolve, reject) => {
    copy.toBlob(blob => blob ? resolve(blob) : reject(new Error('PNG encoding failed.')))
  })
}

export async function resultFile(state: RootState | null, plan: PlanJSON, style: Style, format: Format) {
  if (format === 'png') {
    if (!state?.scene.getObjectByName(plan.id)) throw new Error('The model is still loading.')
    // Read the live camera in the same frame, before WebGL clears the drawing buffer.
    state.gl.render(state.scene, state.camera)
    return snapshot(state.gl.domElement)
  }

  const { GLTFExporter } = await import('three/addons/exporters/GLTFExporter.js')
  const model = buildHome(plan, { style: viewerStyle(style) })
  const shadows = new Set<Texture>()
  try {
    model.traverse(node => {
      if (!(node instanceof Mesh)) return
      if (!node.geometry.attributes.position.count || (node instanceof InstancedMesh && !node.count)) {
        node.visible = false
      }
      // The viewer's single-channel floor shadow is unsupported by GLTFExporter.
      if (node.material instanceof MeshStandardMaterial && node.material.aoMap?.format === RedFormat) {
        shadows.add(node.material.aoMap)
        node.material.aoMap = null
      }
    })
    const data = await new GLTFExporter().parseAsync(model, { binary: true })
    if (!(data instanceof ArrayBuffer)) throw new Error('GLB encoding failed.')
    return new Blob([data], { type: 'model/gltf-binary' })
  } finally {
    shadows.forEach(map => map.dispose())
    disposeHome(model)
  }
}

export async function download(state: RootState | null, plan: PlanJSON, style: Style, format: Format) {
  const blob = await resultFile(state, plan, style, format)
  const link = document.createElement('a')
  link.href = URL.createObjectURL(blob)
  link.download = `doric-${plan.id.replace(/[^\w-]/g, '-')}.${format}`
  link.click()
  window.setTimeout(() => URL.revokeObjectURL(link.href), 1000)
}
