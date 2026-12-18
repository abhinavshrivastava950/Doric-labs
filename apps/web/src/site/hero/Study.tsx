import { useEffect, useRef } from 'react'
import { useReducedMotion } from 'motion/react'

const initial = 42
const posterSources = '/assets/courtyard-small.webp 864w, /assets/courtyard.webp 1560w'

export function Study() {
  const figure = useRef<HTMLElement>(null)
  const drawing = useRef<HTMLCanvasElement>(null)
  const slider = useRef<HTMLInputElement>(null)
  const reduced = useReducedMotion()

  useEffect(() => {
    const holder = figure.current!
    const canvas = drawing.current!
    const input = slider.current!
    const track = holder.closest<HTMLElement>('.hero-track')!
    const still = holder.querySelector<HTMLImageElement>('img')!
    let scene: ReturnType<typeof import('./scene').createScene> | undefined
    let loading = false
    let disposed = false
    let frame = 0
    let target = initial
    let current = initial
    let lastPaint = 0
    let scrollPosition = 0
    let start = initial
    let unavailable = false

    function poster() {
      const name = target < 22 ? 'plan' : target > 64 ? 'model' : 'courtyard'
      if (still.dataset.study === name) return
      still.dataset.study = name
      still.srcset = name === 'courtyard' ? posterSources : '/assets/' + name + '.webp'
      if (reduced) still.animate([{ opacity: 0.7 }, { opacity: 1 }], { duration: 320 })
    }
    function paint(time: number) {
      frame = 0
      if (!scene) return
      // Time-based easing keeps the slider responsive even on a slow GPU.
      const dt = lastPaint ? time - lastPaint : 16
      current += (target - current) * (1 - Math.exp(-dt / 78))
      lastPaint = time
      if (Math.abs(target - current) < 0.2) current = target
      const width = Math.min(1600, Math.round(canvas.clientWidth * Math.min(2, devicePixelRatio)))
      scene.draw(current / 100, width)
      holder.classList.add('live')
      if (current !== target) frame = requestAnimationFrame(paint)
      else lastPaint = 0
    }
    function schedule() {
      if (!frame) frame = requestAnimationFrame(paint)
    }
    function fallback() {
      holder.classList.remove('live')
      scene?.dispose()
      scene = undefined
      unavailable = true
      poster()
    }
    async function load() {
      if (loading || reduced) return
      loading = true
      try {
        const { createScene } = await import('./scene')
        if (disposed) return
        scene = createScene(canvas)
        schedule()
      } catch {
        if (!disposed) fallback()
      }
    }
    function set(value: number) {
      target = value
      input.value = String(value)
      input.style.setProperty('--amount', value + '%')
      if (!reduced && !loading) void load()
      if (scene) schedule()
      else if (reduced || unavailable) poster()
    }
    function onScroll() {
      const distance = track.offsetHeight - track.firstElementChild!.clientHeight
      const ratio = Math.min(1, Math.max(0, window.scrollY / distance))
      if (ratio !== scrollPosition) {
        scrollPosition = ratio
        set(Math.round(start + (100 - start) * ratio))
      }
    }
    function scrub() {
      // A visitor who selects 2D can scroll through the entire build.
      if (!scrollPosition) start = Math.min(initial, input.valueAsNumber)
      set(input.valueAsNumber)
    }
    const resize = new ResizeObserver(schedule)
    if (!reduced) {
      resize.observe(holder)
      window.addEventListener('scroll', onScroll, { passive: true })
      canvas.addEventListener('webglcontextlost', fallback)
      holder.addEventListener('pointerenter', load, { once: true })
      onScroll()
    }
    input.addEventListener('input', scrub)
    return () => {
      disposed = true
      resize.disconnect()
      window.removeEventListener('scroll', onScroll)
      holder.removeEventListener('pointerenter', load)
      canvas.removeEventListener('webglcontextlost', fallback)
      input.removeEventListener('input', scrub)
      cancelAnimationFrame(frame)
      holder.classList.remove('live')
      scene?.dispose()
    }
  }, [reduced])

  function select(value: number) {
    const control = slider.current!
    control.value = String(value)
    control.dispatchEvent(new Event('input'))
  }

  return (
    <figure ref={figure} className="study">
      <div className="sheet">
        <img
          src="/assets/courtyard.webp"
          srcSet={posterSources}
          sizes="(max-width: 760px) 100vw, 60vw"
          alt="An ink plan rising into a two-storey home in plaster, oak and glass"
          width="1560"
          height="1248"
          fetchPriority="high"
        />
        <canvas ref={drawing} aria-hidden="true" />
      </div>
      <figcaption>
        <button onClick={() => select(0)} aria-label="Show the 2D floor plan">
          2D
        </button>
        <input
          ref={slider}
          type="range"
          defaultValue={initial}
          aria-label="Transform floor plan into 3D home"
        />
        <button onClick={() => select(100)} aria-label="Show the finished house in 3D">
          3D
        </button>
      </figcaption>
    </figure>
  )
}
