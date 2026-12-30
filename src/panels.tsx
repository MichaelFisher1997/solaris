import { useMemo, useState, type CSSProperties } from 'react'
import { asset } from './assets'
import { SearchGlobalSolarEclipse, NextGlobalSolarEclipse } from 'astronomy-engine'
import {
  ArrowLeftRight,
  Check,
  ChevronRight,
  CircleHelp,
  Eclipse,
  EyeOff,
  Film,
  MousePointer2,
  Orbit,
  Search,
  Telescope,
  X,
  Zap,
} from 'lucide-react'
import {
  AU,
  Body,
  DAY,
  MAX,
  MIN,
  START,
  bodies,
  distance,
  duration,
  extras,
  moons,
  period,
  planets,
  source,
  velocity,
} from './system'
import { Simulator, openingRate, rates, satellites, type Layer } from './simulator'

export const dateText = (ms: number) =>
  new Date(ms).toLocaleDateString('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  })
export type Panel =
  | 'Discover'
  | 'Object browser'
  | 'Details'
  | 'Layers'
  | 'Settings'
  | 'Eclipses'
  | 'Compare sizes'
  | 'Controls'
  | 'Simulation date'
  | 'Time speed'
type Props = { s: Simulator; open: (p?: Panel) => void }
export function Portrait({ b }: { b: Body }) {
  return (
    <span
      aria-hidden
      className={'portrait ' + b.name}
      style={{ '--map': `url(${asset(`/maps/${source(b)}-sm.webp`)})`, '--tone': b.color } as CSSProperties}
    />
  )
}

function ObjectList({ s, open, list }: { list: Body[] } & Props) {
  return list.map((b) => (
    <button
      className="object"
      key={b.name}
      onClick={() => {
        s.select(b)
        if (b.parent || s.lock || extras.includes(b)) s.fly(b)
        open()
      }}
    >
      <Portrait b={b} />
      <span>
        {b.name}
        <small>{b.kind}</small>
      </span>
      {b === s.selected ? <Check size={17} /> : <ChevronRight size={16} />}
    </button>
  ))
}
function Browser(props: Props) {
  const [q, set] = useState('')
  const groups = [
    ['Solar system', planets],
    ['Dwarf planets & comets', extras],
    ['Moons', moons],
  ] as const
  const matches = (b: Body) => `${b.name} ${b.kind}`.toLowerCase().includes(q.trim().toLowerCase())
  return (
    <>
      <label className="search">
        <Search size={16} />
        <input
          autoFocus
          type="search"
          placeholder="Search celestial bodies"
          aria-label="Search celestial bodies"
          value={q}
          onChange={(e) => set(e.target.value)}
        />
      </label>
      {groups.map(
        ([title, list]) =>
          list.some(matches) && (
            <section key={title}>
              <h3>{title}</h3>
              <ObjectList {...props} list={list.filter(matches)} />
            </section>
          ),
      )}
      {!bodies.some(matches) && <p>No matching objects.</p>}
    </>
  )
}
function Details({ s, open }: Props) {
  const b = s.selected,
    children = satellites(b),
    orbit = b.orbit
  const facts = [
    ['Diameter', `${(2 * b.radius).toLocaleString('en-US')} km`],
    ['Sidereal day', duration(b.spin)],
    ['Axial tilt', b.tilt + '°'],
    ...(orbit
      ? [
          ['Orbital period', duration(period(b))],
          ['Semi-major axis', distance(orbit[0])],
          ['Orbital speed', velocity(b, s.ms).toFixed(2) + ' km/s'],
          ['Inclination', orbit[2].toFixed(2) + '°'],
          ['Distance to Sun', distance(s.real.get(b)!.length())],
        ]
      : []),
    ...(!s.atlas
      ? [
          [
            'Camera altitude',
            distance(Math.max(0, s.camera.position.distanceTo(s.real.get(b)!) - b.radius / AU)),
          ],
        ]
      : []),
  ]
  return (
    <>
      <div className="object hero">
        <Portrait b={b} />
        <span>
          {b.name}
          <small>{b.kind}</small>
        </span>
      </div>
      <dl>
        {facts.map(([label, value]) => (
          <div key={label}>
            <dt>{label}</dt>
            <dd>{value}</dd>
          </div>
        ))}
      </dl>
      <button className="line" onClick={() => open('Compare sizes')}>
        <ArrowLeftRight />
        Compare sizes
        <ChevronRight />
      </button>
      {children.length > 0 && (
        <section>
          <h3>Moons in this simulation</h3>
          <ObjectList s={s} open={open} list={children} />
        </section>
      )}
      {b.parent && (
        <button
          className="line"
          onClick={() => {
            s.fly(bodies.find((x) => x.name === b.parent)!)
            open()
          }}
        >
          <Orbit />
          Fly to {b.parent}
          <ChevronRight />
        </button>
      )}
    </>
  )
}
const switches: Record<Layer, string> = {
  labels: 'Planet labels',
  orbits: 'Orbit lines',
  trails: 'Orbital trails',
  asteroids: 'Asteroid belt',
  kuiper: 'Kuiper belt',
  dwarfs: 'Dwarf planets',
  comets: 'Comets',
  moons: 'Moons on approach',
}
function Toggle({ label, on, change }: { label: string; on: boolean; change: () => void }) {
  return (
    <button className="toggle" role="switch" aria-checked={on} onClick={change}>
      {label}
      <i />
    </button>
  )
}
function Layers({ s }: Props) {
  return (
    <>
      {s.mode === 'Realism' && <p>Switch to Explorer or Atlas to see labels, lines and trails.</p>}
      {(Object.keys(switches) as Layer[]).map((k) => (
        <Toggle
          key={k}
          label={switches[k]}
          on={s.layers[k]}
          change={() => {
            s.layers[k] = !s.layers[k]
            s.sync()
          }}
        />
      ))}
      <p>Selected objects stay visible. Zoom out to see more distant orbits.</p>
    </>
  )
}
function Settings({ s, open }: Props) {
  return (
    <>
      <h3>Rendering quality</h3>
      <div className="options">
        {['Low', 'Auto', 'High'].map((val, i) => (
          <button
            key={val}
            aria-pressed={s.quality === [0.75, 1.75, 3][i]}
            onClick={() => {
              s.quality = [0.75, 1.75, 3][i]
              s.sync()
            }}
          >
            {val}
          </button>
        ))}
      </div>
      <Toggle
        label="Reduce motion"
        on={s.reduced}
        change={() => {
          s.reduced = !s.reduced
          s.sync()
        }}
      />
      <button
        className="line"
        onClick={() => {
          s.hidden = true
          s.sync()
          open()
        }}
      >
        <EyeOff />
        Hide interface<kbd>H</kbd>
      </button>
      <button className="line" onClick={() => open('Controls')}>
        <CircleHelp />
        Controls & shortcuts
        <ChevronRight />
      </button>
      <h3>Scale & accuracy</h3>
      <p>
        Atlas enlarges bodies and compresses distances. Explorer uses true scale with markers. Realism removes
        the guides.
      </p>
      <p>
        Approximate orbits from{' '}
        <a href="https://ssd.jpl.nasa.gov/planets/approx_pos.html" target="_blank" rel="noreferrer">
          NASA JPL
        </a>{' '}
        and eclipse predictions from Astronomy Engine. Textures adapted from{' '}
        <a href="https://www.solarsystemscope.com/textures/" target="_blank" rel="noreferrer">
          Solar System Scope
        </a>{' '}
        (CC BY 4.0) and NASA / New Horizons. Some moons and small bodies are illustrative.
      </p>
    </>
  )
}
function Discover({ s, open }: Props) {
  return (
    <>
      <button
        className="line"
        onClick={() => {
          s.startTour()
          open()
        }}
      >
        <Film />
        Grand tour
        <ChevronRight />
      </button>
      <button
        className="line"
        onClick={() => {
          s.observatory()
          open()
        }}
      >
        <Telescope />
        Observatory mode
        <ChevronRight />
      </button>
      <button
        className="line"
        onClick={() => {
          s.light()
          open()
        }}
      >
        <Zap />
        Light from the Sun
        <ChevronRight />
      </button>
      <button className="line" onClick={() => open('Eclipses')}>
        <Eclipse />
        Solar eclipses
        <ChevronRight />
      </button>
      <button className="line" onClick={() => open('Compare sizes')}>
        <ArrowLeftRight />
        Compare sizes
        <ChevronRight />
      </button>
      <button className="line" onClick={() => open('Controls')}>
        <MousePointer2 />
        Flight controls
        <ChevronRight />
      </button>
    </>
  )
}
function Eclipses({ s, open }: Props) {
  const [start] = useState(s.ms)
  const events = useMemo(() => {
    let event = SearchGlobalSolarEclipse(new Date(start))
    const results = []
    while (results.length < 5 && event.peak.date.getTime() <= MAX) {
      if (event.kind !== 'partial') results.push(event)
      event = NextGlobalSolarEclipse(event.peak)
    }
    return results
  }, [start])
  return (
    <>
      <p>Jump to peak eclipse. The clock pauses so you can inspect the Moon’s shadow on Earth.</p>
      {events.map((e) => (
        <button
          className="object"
          key={e.peak.ut}
          onClick={() => {
            s.eclipse(e.peak.date.getTime())
            open()
          }}
        >
          <Eclipse />
          <span>
            {dateText(e.peak.date.getTime())}
            <small>{e.kind} solar eclipse</small>
          </span>
          <ChevronRight />
        </button>
      ))}
      {!events.length && (
        <button className="line" onClick={() => open('Simulation date')}>
          Choose an earlier date
          <ChevronRight />
        </button>
      )}
    </>
  )
}
function Comparison({ s }: Props) {
  const [a, setA] = useState(s.selected),
    [b, setB] = useState(s.selected === planets[5] ? planets[3] : planets[5])
  const max = Math.max(a.radius, b.radius)
  const larger = a.radius > b.radius ? a : b,
    smaller = larger === a ? b : a
  return (
    <>
      <div className="comparison">
        {[a, b].map((item, i) => (
          <div key={i}>
            <select
              aria-label={`Body ${i + 1}`}
              value={item.name}
              onChange={(e) => (i ? setB : setA)(bodies.find((obj) => obj.name === e.target.value)!)}
            >
              {bodies.map((obj) => (
                <option key={obj.name}>{obj.name}</option>
              ))}
            </select>
            <div className="sample">
              <div style={{ width: `${(item.radius / max) * 94}%` }}>
                <Portrait b={item} />
              </div>
            </div>
            <strong>{item.name}</strong>
            <small>{(item.radius * 2).toLocaleString('en-US')} km</small>
          </div>
        ))}
      </div>
      <p>
        {larger.name} is{' '}
        {(larger.radius / smaller.radius).toLocaleString('en-US', { maximumFractionDigits: 2 })}× the diameter
        of {smaller.name}. Rings excluded. At this scale, the smaller body may be less than one pixel wide.
      </p>
    </>
  )
}
function Calendar({ s, open }: Props) {
  const [anchor] = useState(s.ms)
  return (
    <>
      <h3>Simulation time · UTC</h3>
      <input
        aria-label="Simulation time"
        type="datetime-local"
        min="1800-01-01T00:00"
        max="2050-12-31T23:59"
        value={new Date(s.ms).toISOString().slice(0, 16)}
        onChange={(e) => {
          if (e.target.value) {
            s.paused = true
            s.setTime(Date.parse(e.target.value + 'Z'))
          }
        }}
      />
      <h3>Scrub ±1 year</h3>
      <input
        aria-label="Scrub time"
        type="range"
        min={Math.max(MIN, anchor - DAY * 365)}
        max={Math.min(MAX, anchor + DAY * 365)}
        step={3600000}
        value={s.ms}
        onChange={(e) => {
          s.paused = true
          s.setTime(+e.target.value)
        }}
      />
      <div className="options">
        <button
          onClick={() => {
            s.setTime(Date.now())
            s.rate = 0
            s.play(1)
            open()
          }}
        >
          Today
        </button>
        <button
          onClick={() => {
            s.select(planets[3])
            s.setTime(START)
            s.rate = openingRate
            s.play(1)
            s.home()
            open()
          }}
        >
          Opening view
        </button>
      </div>
      <p>Available dates: 1800–2050. The clock stops at either endpoint.</p>
    </>
  )
}
function Speed({ s, open }: Props) {
  return (
    <>
      {rates.map((name, i) => (
        <button
          className="line"
          key={name}
          onClick={() => {
            s.rate = i
            s.sync()
            open()
          }}
        >
          {name}
          {s.rate === i && <Check />}
        </button>
      ))}
    </>
  )
}
function Controls() {
  return (
    <>
      <p>
        Drag to orbit or look around. Scroll or pinch to zoom. Right-drag to pan. Double-click a body to fly
        to it.
      </p>
      <p>
        While tracking, choose <strong>Lock this side</strong> to follow the surface as it spins. Drag to pin
        a different spot.
      </p>
      <dl>
        {[
          ['Free flight', 'W A S D'],
          ['Down / up', 'Q / E'],
          ['Boost', 'Shift'],
          ['Focus selection', 'F'],
          ['Toggle side lock', 'L'],
          ['Pause / play', 'Space'],
          ['Change speed', '− / +'],
          ['System map', 'M'],
          ['Hide interface', 'H'],
          ['Exit / unlock', 'Esc'],
        ].map(([l, k]) => (
          <div key={l}>
            <dt>{l}</dt>
            <dd>
              <kbd>{k}</kbd>
            </dd>
          </div>
        ))}
      </dl>
      <p>In free flight, scroll to change your cruising speed. Use the system map to return to the Sun.</p>
    </>
  )
}
const panels: Record<Panel, React.ComponentType<Props>> = {
  Discover,
  Details,
  Layers,
  Settings,
  Controls,
  Eclipses,
  'Compare sizes': Comparison,
  'Object browser': Browser,
  'Simulation date': Calendar,
  'Time speed': Speed,
}
export function PanelView({ name, ...props }: Props & { name: Panel }) {
  const Content = panels[name]
  return (
    <aside
      className={
        'panel glass ' +
        (name === 'Compare sizes'
          ? 'wide'
          : name === 'Time speed' || name === 'Simulation date'
            ? 'timeline-pop'
            : '')
      }
      aria-label={name}
    >
      <div className="panel-head">
        <h2>{name}</h2>
        <button aria-label="Close panel" onClick={() => props.open()}>
          <X size={19} />
        </button>
      </div>
      <div className="panel-scroll">
        <Content {...props} />
      </div>
    </aside>
  )
}
