import { Matrix4 } from 'three'
import { type Kit, type Parameters, signs } from './kit.ts'
import { frameSlot } from './windows.ts'

export function ventilator(k: Kit, p: Parameters, kind: string) {
  const w = p.number('width'), h = p.number('height'), frame = frameSlot(p.data.frame)
  if (!((w === .6 && h === .6) || (w === .9 && h === .45))) throw new RangeError('Ventilator size pair')
  const f = k.style === 'modern' ? .03 : .042, a = w-2*f, b = h-2*f
  k.frame(frame,w,h,f,.09,0,h/2,0)
  if (kind === 'fixed') {
    k.frame('rubber',a,b,.007,.022,0,h/2,0)
    k.box('frosted',a-.014,b-.014,.008,0,h/2,0)
    if (k.style === 'classic') for (const s of signs) k.box(frame,.023,b,.028,s*a/6,h/2,0)
    return
  }
  const count = Math.ceil(b/.095), pitch = b/count
  for (let i=0; i<count; i++) {
    const blade = new Matrix4().makeRotationX(-.54).setPosition(0,f+(i+.5)*pitch,0)
    k.box('frosted',a,(pitch+.008)/Math.cos(.54),.006,0,0,0,blade)
    for (const s of signs) k.box(frame,.016,pitch,.015,s*(a-.016)/2,0,0,blade)
  }
}
