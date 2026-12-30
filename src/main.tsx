import { useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from 'react'
import { createRoot } from 'react-dom/client'
import { asset } from './assets'
import {
  CalendarDays,
  ChevronDown,
  CircleHelp,
  Crosshair,
  Ellipsis,
  Eye,
  FastForward,
  Focus,
  Globe2,
  Info,
  Layers,
  LockOpen,
  Maximize,
  Minimize,
  Minus,
  Navigation,
  Orbit,
  Pause,
  Pin,
  Play,
  Plus,
  Rewind,
  Scan,
  Search,
  Settings2,
  Telescope,
  X,
} from 'lucide-react'
import { Simulator, rates, clamp } from './simulator'
import { AU, distance, planets } from './system'
import { View } from './render/view'
import { PanelView, Portrait, dateText, type Panel } from './panels'
import '@fontsource-variable/inter'
import '@fontsource-variable/space-grotesk'
import './style.css'

function Tool({
  label,
  click,
  children,
  active = false,
}: {
  label: string
  click: () => void
  children: ReactNode
  active?: boolean
}) {
  return (
    <button className={'tool' + (active ? ' on' : '')} aria-label={label} data-tip={label} onClick={click}>
      {children}
    </button>
  )
}
const modes = [
  { name: 'Atlas', icon: Orbit, tip: 'Compressed distances · enlarged planets' },
  { name: 'Explorer', icon: Navigation, tip: 'True scale · assisted navigation' },
  { name: 'Realism', icon: Globe2, tip: 'True scale · no guides' },
] as const
const s = new Simulator()
function App() {
  const canvas = useRef<HTMLCanvasElement>(null),
    overlay = useRef<HTMLDivElement>(null)
  const [panel, setPanel] = useState<Panel>()
  const [failure, setFailure] = useState(false)
  const [full, setFull] = useState(false)
  useSyncExternalStore(s.subscribe, s.getFrame)
  const open = (name?: Panel) => setPanel((prev) => (prev === name ? undefined : name))
  const toggle = () => {
    s.paused = !s.paused
    s.sync()
  }
  const restore = () => {
    s.hidden = false
    s.auto = false
    s.sync()
  }
  useEffect(() => {
    try {
      const view = new View(s, canvas.current!, overlay.current!)
      return () => view.dispose()
    } catch (e) {
      console.error(e)
      setFailure(true)
    }
  }, [])
  useEffect(() => {
    function keydown(e: KeyboardEvent) {
      const key = e.key.length === 1 ? e.key.toLowerCase() : e.key
      if (e.metaKey || e.ctrlKey || e.altKey) return
      if (key === 'Escape') {
        if (panel) setPanel(undefined)
        else if (s.hidden) restore()
        else if (s.pulse !== null) {
          s.pulse = null
          s.sync()
        } else s.release()
        return
      }
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLSelectElement) return
      if (['w', 'a', 's', 'd', 'e', 'q', 'Shift'].includes(key)) {
        s.keys.add(key)
        return
      }
      if (e.repeat) return
      if (key === ' ') {
        e.preventDefault()
        toggle()
      }
      if (key === 'h') {
        if (s.hidden) restore()
        else {
          setPanel(undefined)
          s.hidden = true
          s.sync()
        }
      }
      if (key === 'm') {
        s.home()
        setPanel(undefined)
      }
      if (key === 'f') {
        s.fly()
        setPanel(undefined)
      }
      if (key === 'l') s.toggleSideLock()
      if (key === '/' || key === '?') {
        e.preventDefault()
        open(key === '/' ? 'Object browser' : 'Controls')
      }
      if (['-', '+', '='].includes(key)) {
        s.rate = clamp(s.rate + (key === '-' ? -1 : 1), 0, rates.length - 1)
        s.sync()
      }
    }
    const keyup = (e: KeyboardEvent) => s.keys.delete(e.key.length === 1 ? e.key.toLowerCase() : e.key)
    const blur = () => s.keys.clear()
    const fs = () => setFull(!!document.fullscreenElement)
    window.addEventListener('keydown', keydown)
    window.addEventListener('keyup', keyup)
    window.addEventListener('blur', blur)
    document.addEventListener('fullscreenchange', fs)
    return () => {
      window.removeEventListener('keydown', keydown)
      window.removeEventListener('keyup', keyup)
      window.removeEventListener('blur', blur)
      document.removeEventListener('fullscreenchange', fs)
    }
  }, [panel])
  const fullscreen = async () => {
    if (document.fullscreenElement) await document.exitFullscreen()
    else await document.documentElement.requestFullscreen()
  }
  const b = s.selected,
    locked = s.lock === b
  const pulse = s.pulse === null ? null : Math.max(0, (s.ms - s.pulse) / 1000)
  const next =
    pulse === null ? null : planets.find((p) => (s.real.get(p)!.length() * AU) / 299792.458 > pulse)
  return (
    <main className={full ? 'full' : ''}>
      <canvas
        ref={canvas}
        aria-label="Solar system. Drag to orbit and scroll to zoom."
        onPointerDown={() => setPanel(undefined)}
      />
      <div className="vignette" />
      <div ref={overlay} className="overlay" onClick={() => setPanel(undefined)} />
      {failure && (
        <div className="error">WebGL 2 is unavailable. Enable hardware acceleration and reload Solaris.</div>
      )}
      {s.hidden ? (
        <button className="restore" aria-label="Show interface" onClick={restore}>
          <Eye />
        </button>
      ) : (
        <>
          <header>
            <button
              className="brand"
              aria-label="Solaris home"
              onClick={() => {
                s.home()
                setPanel(undefined)
              }}
            >
              <img src={asset('/solaris.svg')} alt="" />
              SOLARIS
            </button>
            <nav className="glass modes" aria-label="Viewing mode">
              {modes.map(({ name, icon: Icon, tip }) => (
                <button
                  key={name}
                  aria-pressed={s.mode === name}
                  data-tip={tip}
                  onClick={() => {
                    s.setMode(name)
                    setPanel(undefined)
                  }}
                >
                  <Icon />
                  {name}
                </button>
              ))}
            </nav>
            <div className="utilities">
              <Tool label="Search objects" click={() => open('Object browser')}>
                <Search />
              </Tool>
              <Tool label="Settings" click={() => open('Settings')}>
                <Settings2 />
              </Tool>
              {document.fullscreenEnabled && (
                <Tool label={full ? 'Exit fullscreen' : 'Fullscreen'} click={fullscreen}>
                  {full ? <Minimize /> : <Maximize />}
                </Tool>
              )}
            </div>
          </header>
          <nav className="rail glass" aria-label="Planets">
            {planets.map((obj) => (
              <button
                key={obj.name}
                aria-label={obj.name}
                aria-pressed={b === obj}
                data-tip={obj.name}
                onClick={() => {
                  s.select(obj)
                  if (s.lock || s.free || s.mode === 'Realism') s.fly(obj)
                  setPanel(undefined)
                }}
                onDoubleClick={() => s.fly(obj)}
              >
                <Portrait b={obj} />
              </button>
            ))}
            <Tool label="All objects" click={() => open('Object browser')}>
              <Ellipsis />
            </Tool>
          </nav>
          <div className="tools glass">
            <Tool label="Layers" click={() => open('Layers')} active={panel === 'Layers'}>
              <Layers />
            </Tool>
            <Tool label="Discover" click={() => open('Discover')} active={panel === 'Discover'}>
              <Telescope />
            </Tool>
            <Tool label="Controls" click={() => open('Controls')}>
              <CircleHelp />
            </Tool>
          </div>
          <div className="zoom">
            <div className="glass">
              <Tool
                label="System map"
                click={() => {
                  s.home()
                  setPanel(undefined)
                }}
              >
                <Scan />
              </Tool>
            </div>
            <div className="glass">
              <Tool label="Zoom in" click={() => s.zoom(0.72)}>
                <Plus />
              </Tool>
              <Tool label="Zoom out" click={() => s.zoom(1 / 0.72)}>
                <Minus />
              </Tool>
            </div>
          </div>
          <section className="selection" aria-label="Selected body">
            <div className="eyebrow">
              <i style={{ background: b.color }} />
              {b.kind}
            </div>
            <div className="name">
              <h1>{b.name}</h1>
              <button className="info" aria-label={`${b.name} details`} onClick={() => open('Details')}>
                <Info />
              </button>
            </div>
            <div className="actions">
              <button
                className="primary"
                onClick={() => {
                  s.fly()
                  setPanel(undefined)
                }}
              >
                <Navigation />
                Fly to
              </button>
              <button
                className="glass"
                onClick={() => {
                  s.lockOn()
                  setPanel(undefined)
                }}
              >
                {locked ? <LockOpen /> : <Crosshair />}
                {locked ? 'Unlock' : 'Lock on'}
              </button>
            </div>
          </section>
          <div className="time glass">
            <button className="date" aria-label="Simulation date" onClick={() => open('Simulation date')}>
              <CalendarDays />
              <span>
                {dateText(s.ms)}
                <small>{new Date(s.ms).toISOString().slice(11, 19)} UTC</small>
              </span>
            </button>
            <span className="divider" />
            <div className="playback">
              <Tool
                label="Reverse time"
                active={s.direction < 0}
                click={() => {
                  if (s.direction === -1 && !s.paused) s.rate = Math.min(rates.length - 1, s.rate + 1)
                  s.play(-1)
                }}
              >
                <Rewind />
              </Tool>
              <button className="play" aria-label={s.paused ? 'Play' : 'Pause'} onClick={toggle}>
                {s.paused ? <Play /> : <Pause />}
              </button>
              <Tool
                label="Forward time"
                click={() => {
                  if (s.direction === 1 && !s.paused) s.rate = Math.min(rates.length - 1, s.rate + 1)
                  s.play(1)
                }}
              >
                <FastForward />
              </Tool>
            </div>
            <span className="divider" />
            <button className="rate" aria-label="Time speed" onClick={() => open('Time speed')}>
              {s.direction < 0 ? '−' : ''}
              {rates[s.rate]}
              <ChevronDown />
            </button>
          </div>
          <div className="camera-state">
            {s.lock ? (
              <>
                <Focus />
                <span>
                  {s.motion ? 'Approaching' : 'Tracking'} {s.lock.name}
                </span>
                <span className="camera-distance">· {distance(s.travelDistance)}</span>
                {s.canLockSide && (
                  <button
                    className="side-lock glass"
                    aria-label="Lock this side"
                    aria-pressed={s.sideLocked}
                    aria-keyshortcuts="L"
                    title={
                      s.sideLocked
                        ? 'Let the surface rotate again (L)'
                        : 'Follow this side as the body spins (L)'
                    }
                    onClick={() => s.toggleSideLock()}
                  >
                    <Pin />
                    {s.sideLocked ? 'Side locked' : 'Lock this side'}
                  </button>
                )}
              </>
            ) : s.free ? (
              <>Free flight · {s.cruise.toFixed(1)}×</>
            ) : null}
          </div>
          {(s.tour >= 0 || pulse !== null) && (
            <div className="activity glass">
              {s.tour >= 0 ? (
                `Grand tour  ${s.tour + 1} / 6`
              ) : (
                <>
                  Light travel · {((pulse ?? 0) / 60).toFixed(1)} min ·{' '}
                  {next ? `Next: ${next.name}` : 'Beyond Neptune'}
                </>
              )}
              <button
                aria-label="End activity"
                onClick={() => {
                  s.tour = -1
                  s.pulse = null
                  s.sync()
                }}
              >
                <X />
              </button>
            </div>
          )}
          {panel && <PanelView key={panel} name={panel} s={s} open={open} />}
        </>
      )}
    </main>
  )
}
createRoot(document.getElementById('root')!).render(<App />)
