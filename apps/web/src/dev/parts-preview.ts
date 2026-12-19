import { Box3, OrthographicCamera, Vector3 } from 'three'
import { structureParts } from '../three/parts/structure/index.ts'

export const sheets = [
  { title: 'Shell & frame', families: ['wall','rcc'] },
  { title: 'Doors', families: ['door'] },
  { title: 'Windows & screens', families: ['window','grill','ventilator'] },
  { title: 'Stairs & site', families: ['stair','railing','site'] },
]

export const rows = structureParts.filter(part => part.style === 'modern').map(part => {
  const variants = structureParts.filter(p => p.family === part.family && p.kind === part.kind)
  const label = part.kind.replaceAll(/[._]/g,' ').replace('sliding2','2-track sliding')
    .replace('sliding3','3-track sliding').replace('dogleg','Dog-legged')
    .replace('l shaped','L-shaped').replace('ms','MS').replace('jali','Jali lattice')
  const dims = ['width','height','depth','projection','thickness'].flatMap(name => {
    const value = part.params[name]?.default
    return typeof value === 'number' ? [Math.round(value*1000)] : []
  })
  const size = part.kind === 'column' ? '230 × 230 × 3000'
    : part.family === 'wall' ? [...dims,part.kind === 'external' ? 230 : 115].join(' × ')
    : ['beam','plinth'].includes(part.kind) ? [dims[0],230,dims[1]].join(' × ')
    : part.kind === 'compound' ? dims.join(' × ') + ' + 600'
    : dims.join(' × ')
  return { family: part.family, label: label[0].toUpperCase()+label.slice(1), size, variants }
})

export function preview(part: typeof structureParts[number], aspect: number) {
  const model = part.generate()
  const box = new Box3().setFromObject(model), centre = box.getCenter(new Vector3())
  const stair = part.family === 'stair'
  const section = part.family === 'wall' || part.family === 'rcc'
  const direction = stair ? new Vector3(-.79,.66,1) : section
    ? new Vector3(.62,.41,1) : new Vector3(.24,.12,1)
  const camera = new OrthographicCamera(-1,1,1,-1,.01,80)
  camera.position.copy(direction.normalize().multiplyScalar(22))
  camera.lookAt(0,0,0)
  camera.updateMatrixWorld()
  const bounds = box.translate(centre.clone().negate()).applyMatrix4(camera.matrixWorldInverse)
  const half = Math.max(bounds.max.x/aspect,bounds.max.y)*1.19
  camera.left = -aspect*half
  camera.right = aspect*half
  camera.top = half
  camera.bottom = -half
  camera.updateProjectionMatrix()
  model.position.copy(centre.negate())
  return { model, camera, floor: new Box3().setFromObject(model).min.y }
}
