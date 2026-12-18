import {
  CanvasTexture,
  Color,
  DirectionalLight,
  HemisphereLight,
  MathUtils,
  Mesh,
  MeshBasicMaterial,
  OrthographicCamera,
  PCFShadowMap,
  PlaneGeometry,
  Scene,
  ShadowMaterial,
  SRGBColorSpace,
  WebGLRenderer,
  InstancedMesh,
} from 'three'
import { courtyardHouse } from './house'
import { draftingSheet } from './plan'

export function createScene(canvas: HTMLCanvasElement) {
  const renderer = new WebGLRenderer({ canvas, alpha: true, antialias: true })
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = PCFShadowMap
  const scene = new Scene()
  const camera = new OrthographicCamera(-10.38, 10.38, 8.304, -8.304, 0.1, 80)
  const sun = new DirectionalLight(0xfff5e4, 2.3)
  sun.castShadow = true
  Object.assign(sun.shadow.camera, { left: -12, right: 12, top: 12, bottom: -12, near: 0.5, far: 55 })
  const shadowSize = canvas.clientWidth < 760 ? 1024 : 2048
  sun.shadow.mapSize.set(shadowSize, shadowSize)
  sun.shadow.normalBias = 0.016
  sun.shadow.radius = shadowSize / 300
  scene.add(new HemisphereLight(0xfffefe, 0xffe7d0, 1.48), sun)

  const sheet = new CanvasTexture(draftingSheet(shadowSize))
  sheet.colorSpace = SRGBColorSpace
  sheet.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy())
  const drawing = new Mesh(
    new PlaneGeometry(24, 24),
    new MeshBasicMaterial({ map: sheet, transparent: true, depthWrite: false }),
  )
  drawing.rotation.x = -Math.PI / 2
  const ground = new Mesh(
    new PlaneGeometry(40, 40),
    new ShadowMaterial({ color: new Color('#493524'), opacity: 0.18 }),
  )
  ground.rotation.x = -Math.PI / 2
  ground.position.y = 0.001
  ground.receiveShadow = true
  ground.renderOrder = 1
  const [rear, wing, front] = courtyardHouse()
  scene.add(drawing, ground, rear, wing, front)

  function draw(progress: number, width: number) {
    if (canvas.width !== width) renderer.setSize(width, Math.round(width * 0.8), false)
    const rise = (a: number, b: number) => MathUtils.smoothstep(progress, a, b)
    rear.scale.y = Math.max(0.001, rise(0, 0.42))
    wing.scale.y = Math.max(0.001, rise(0.42, 0.72))
    front.scale.y = Math.max(0.001, rise(0.62, 0.95))
    rear.visible = progress > 0
    wing.visible = progress > 0.42
    front.visible = progress > 0.62
    drawing.material.opacity = 1 - 0.54 * rise(0.62, 1)
    sun.position.set(-11 + progress * 9, 20, 8 + progress * 5)
    const angle = 0.32 + progress * 0.62
    const pitch = 0.94 - 0.54 * rise(0, 0.65)
    const focus = 2.25 * rise(0, 0.45)
    camera.position.set(30 * Math.sin(angle), focus + 30 * Math.tan(pitch), 30 * Math.cos(angle))
    camera.lookAt(0, focus, 0)
    renderer.render(scene, camera)
  }

  function dispose() {
    scene.traverse((node) => {
      if (node instanceof Mesh) {
        if (node instanceof InstancedMesh) node.dispose()
        node.geometry.dispose()
        node.material.dispose()
      }
    })
    sheet.dispose()
    sun.shadow.dispose()
    renderer.dispose()
  }
  return { draw, dispose }
}
