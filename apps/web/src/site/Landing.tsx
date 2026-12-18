import { useEffect, useRef, useState, type PointerEvent } from 'react'
import { Link } from 'react-router-dom'
import {
  ArrowUpRight,
  ArrowDown,
  ArrowUp,
  Box,
  DoorOpen,
  Footprints,
  SwatchBook,
  Link2,
  Download,
  Menu,
  X,
  Plus,
} from 'lucide-react'
import { inView, useReducedMotion } from 'motion/react'
import Lenis from 'lenis'
import 'lenis/dist/lenis.css'
import { Wordmark } from '../brand/Wordmark'
import { Study } from './hero/Study'
import './landing.css'

const steps = [
  [
    'Upload your plan',
    'Start with a clear floor plan image. Leave the room names and dimensions in place.',
  ],
  [
    'Watch it take shape',
    'Doric Labs reads the drawing, tracing walls and locating openings to build your model.',
  ],
  [
    'Step inside',
    'Explore the layout in your browser. See how the rooms connect and where light can enter.',
  ],
] as const

const features = [
  [Box, 'Instant 3D', 'Turn a flat drawing into a model you can orbit in your browser.'],
  [
    DoorOpen,
    'Doors & windows',
    'See the openings in each wall, from the front door to the smallest window.',
  ],
  [Footprints, 'Walkthrough', 'Follow the path from room to room at eye level.'],
  [SwatchBook, 'Style presets', 'Try out different combinations of materials and finishes.'],
  [Link2, 'Share link', 'Send a link so others can explore the same home.'],
  [Download, 'GLB export', 'Take your model into other 3D design tools.'],
] as const

const questions = [
  [
    'What kind of plan can I upload?',
    'Choose a PNG, JPG or WebP image of a single floor. For a PDF, export the page as an image first.',
  ],
  [
    'Do I need design software?',
    'No. Upload your plan and explore the model in a web browser with WebGL enabled.',
  ],
  [
    'How can I get the best results?',
    'Use a straight, high-resolution image with clear walls, openings and dimensions. Crop away borders and notes outside the plan.',
  ],
  [
    'What’s available today?',
    'You can upload a plan, review the analysis and inspect a 3D view. Walkthroughs, style presets, sharing and GLB export are in development.',
  ],
]

function magnetic(event: PointerEvent<HTMLAnchorElement>) {
  if (event.pointerType !== 'mouse' || matchMedia('(prefers-reduced-motion: reduce)').matches) return
  const el = event.currentTarget
  const bounds = el.getBoundingClientRect()
  const x = event.clientX - bounds.left - bounds.width / 2
  const y = event.clientY - bounds.top - bounds.height / 2
  el.style.translate = x * 0.065 + 'px ' + y * 0.13 + 'px'
}

function AppLink({ compact = false }) {
  return (
    <Link
      className={compact ? 'app-link outline-link' : 'app-link'}
      to="/app"
      viewTransition
      onPointerMove={magnetic}
      onPointerLeave={(e) => e.currentTarget.style.removeProperty('translate')}
    >
      {compact ? 'Open app' : 'Upload your plan'}{' '}
      <ArrowUpRight aria-hidden size={compact ? 17 : 21} strokeWidth={1.7} />
    </Link>
  )
}

function Navigation() {
  const [open, setOpen] = useState(false)
  const toggle = useRef<HTMLButtonElement>(null)
  const menu = useRef<HTMLElement>(null)
  useEffect(() => {
    if (open) menu.current?.querySelector('a')?.focus()
  }, [open])
  return (
    <header
      className="mast frame"
      onKeyDown={(e) => {
        if (e.key === 'Escape' && open) {
          setOpen(false)
          toggle.current?.focus()
        }
      }}
    >
      <Wordmark />
      <nav
        ref={menu}
        aria-label="Main"
        id="menu"
        className={open ? 'open' : ''}
        onClick={() => setOpen(false)}
      >
        <a href="#process">How it works</a>
        <a href="#features">Features</a>
        <a href="#faq">FAQ</a>
      </nav>
      <AppLink compact />
      <button
        ref={toggle}
        className="menu-button"
        aria-expanded={open}
        aria-controls="menu"
        aria-label="Menu"
        onClick={() => setOpen(!open)}
      >
        {open ? <X /> : <Menu />}
      </button>
    </header>
  )
}

function Heading({ index, children }: { index: string; children: string }) {
  return (
    <div className="section-title">
      <span className="notation">
        {index} <span>/ 03</span>
      </span>
      <h2 data-reveal>{children}</h2>
    </div>
  )
}

export function Landing() {
  const reduced = useReducedMotion()
  useEffect(() => {
    if (reduced) return
    const lenis = new Lenis({ autoRaf: true, anchors: true, lerp: 0.115 })
    const stop = inView('[data-reveal]', (el) => {
      el.classList.add('revealed')
    })
    return () => {
      stop()
      lenis.destroy()
    }
  }, [reduced])

  return (
    <div className="landing" id="top">
      <a className="skip" href="#process">
        Skip animation
      </a>
      <Navigation />
      <main>
        <div className="hero-track">
          <section className="hero frame" aria-label="From plan to home">
            <div className="intro">
              <h1>
                <span>
                  <span>From plan</span>
                </span>{' '}
                <span>
                  <span>
                    to <em>home.</em>
                  </span>
                </span>
              </h1>
              <p>Upload a 2D home plan. Walk through your home in 3D, in seconds.</p>
              <AppLink />
            </div>
            <Study />
            <svg className="north" aria-hidden="true" viewBox="0 0 52 70">
              <text x="26" y="10" textAnchor="middle" fontSize="10" fill="currentColor">
                N
              </text>
              <g stroke="currentColor" strokeWidth=".85" fill="none">
                <circle cx="26" cy="41" r="19" />
                <path d="M0 41h52M26 15v52M26 16l-6 36 6-6 6 6Z" />
                <path d="M26 16l-6 36 6-6Z" fill="currentColor" />
              </g>
            </svg>
            <a className="scroll-note notation" href="#process">
              <ArrowDown strokeWidth={1.4} size={18} /> Scroll to explore
            </a>
            <span className="caption notation">
              <i>Fig. 01</i> Courtyard House
            </span>
          </section>
        </div>
        <section id="process" className="chapter frame">
          <Heading index="01">How it works</Heading>
          <div className="comparison">
            <figure data-reveal>
              <img
                loading="lazy"
                src="/assets/plan.webp"
                alt="Dimensioned ground floor plan"
                width="1280"
                height="1024"
              />
              <figcaption className="notation">01 A &nbsp; / &nbsp; Floor plan</figcaption>
            </figure>
            <figure data-reveal>
              <img
                loading="lazy"
                src="/assets/model.webp"
                alt="The courtyard house with all three wings raised"
                width="1280"
                height="1024"
              />
              <figcaption className="notation">01 B &nbsp; / &nbsp; 3D model</figcaption>
            </figure>
          </div>
          <ol className="steps">
            {steps.map(([title, text], i) => (
              <li key={title} data-reveal>
                <span className="notation">0{i + 1}</span>
                <h3>{title}</h3>
                <p>{text}</p>
              </li>
            ))}
          </ol>
        </section>
        <section id="features" className="chapter frame">
          <Heading index="02">Features</Heading>
          <div className="features">
            {features.map(([Icon, title, text], i) => (
              <article key={title} data-reveal>
                <Icon aria-hidden size={32} strokeWidth={1.1} />
                <h3>{title}</h3>
                <p>{text}</p>
                {i >= 2 && <small className="notation">In development</small>}
              </article>
            ))}
          </div>
        </section>
        <section id="faq" className="chapter frame">
          <Heading index="03">FAQ</Heading>
          <div>
            {questions.map(([q, a]) => (
              <details name="faq" key={q}>
                <summary>
                  {q}
                  <Plus aria-hidden size={19} strokeWidth={1.4} />
                </summary>
                <p>{a}</p>
              </details>
            ))}
          </div>
        </section>
      </main>
      <footer className="site-end">
        <div className="frame">
          <div>
            <h2 data-reveal>
              Step <em>inside.</em>
            </h2>
            <AppLink />
          </div>
          <div>
            <Wordmark />
            <small>© {new Date().getFullYear()} Doric Labs</small>
            <a href="#top" className="notation">
              Back to top <ArrowUp size={16} />
            </a>
          </div>
        </div>
      </footer>
    </div>
  )
}
