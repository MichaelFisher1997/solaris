import * as T from 'three'
import { Simulator, clamp } from '../simulator'
import { AU, Body, bodies, DAY, deg, findBody, J2000, planets, tau } from '../system'
import { Maps, Planet } from './planets'
import { Belt, Sky, Track } from './space'

type Pin = { body: Body; x: number; y: number; r: number; z: number }
type Box = { x: number; y: number; w: number; h: number }
const overlap = (a: Box, b: Box) => Math.abs(a.x - b.x) * 2 < a.w + b.w && Math.abs(a.y - b.y) * 2 < a.h + b.h

export class View {
  private scene = new T.Scene()
  private maps = new Maps()
  private sky = new Sky(this.maps)
  private renderer: T.WebGLRenderer
  private models = new Map<Body, Planet>()
  private tracks = new Map<Body, Track>()
  private labels = new Map<Body, HTMLButtonElement>()
  private belts = [new Belt(false), new Belt(true)]
  private wave = new T.LineLoop(
    new T.BufferGeometry(),
    new T.LineBasicMaterial({ color: 0x70eaff, transparent: true, opacity: 0.95 }),
  )
  private frame = 0
  private pins: Pin[] = []
  private last = 0
  private sim: Simulator
  private canvas: HTMLCanvasElement
  private events = new AbortController()
  private resize: ResizeObserver
  constructor(sim: Simulator, canvas: HTMLCanvasElement, overlay: HTMLDivElement) {
    this.sim = sim
    this.canvas = canvas
    this.renderer = new T.WebGLRenderer({
      canvas,
      antialias: true,
      alpha: false,
      powerPreference: 'high-performance',
    })
    this.renderer.autoClear = false
    const geo = new T.SphereGeometry(1, 112, 72)
    for (const b of bodies) {
      const p = new Planet(b, this.maps, geo)
      this.models.set(b, p)
      this.scene.add(p.group)
      if (b.orbit && !b.parent) {
        const track = new Track(b)
        this.tracks.set(b, track)
        this.scene.add(track.line, track.trail)
      }
      const label = document.createElement('button')
      label.className = 'pin'
      label.hidden = true
      label.style.setProperty('--tone', b.color)
      label.innerHTML = `<span class="reticle"></span><span class="pin-name">${b.name}</span>`
      label.onclick = () => sim.select(b)
      label.ondblclick = () => sim.fly(b)
      label.setAttribute('aria-label', `Select ${b.name}`)
      overlay.append(label)
      this.labels.set(b, label)
    }
    for (const belt of this.belts) this.scene.add(belt.dust, belt.rocks)
    const light = new T.DirectionalLight(0xffedcc, 2)
    light.position.set(3, 4, 2)
    this.scene.add(light, new T.AmbientLight(0xaaaabb, 0.38))
    this.wave.geometry.setFromPoints(
      Array.from(
        { length: 512 },
        (_, i) => new T.Vector3(Math.cos((i * tau) / 512), 0, Math.sin((i * tau) / 512)),
      ),
    )
    this.scene.add(this.wave)
    this.resize = new ResizeObserver(() => this.size())
    this.resize.observe(canvas)
    this.size()
    this.inputs()
    this.frame = requestAnimationFrame(this.render)
  }
  private size() {
    const { clientWidth: w, clientHeight: h } = this.canvas
    this.sim.resize(w, h)
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, this.sim.quality))
    this.renderer.setSize(w, h, false)
  }
  private inputs() {
    const { canvas, sim } = this,
      options = { signal: this.events.signal }
    const pointers = new Map<number, T.Vector2>()
    const span = () => {
      const [a, b] = pointers.values()
      return a.distanceTo(b)
    }
    let moved = 0,
      down = 0
    canvas.addEventListener('contextmenu', (e) => e.preventDefault(), options)
    canvas.addEventListener(
      'pointerdown',
      (e) => {
        canvas.setPointerCapture(e.pointerId)
        pointers.set(e.pointerId, new T.Vector2(e.clientX, e.clientY))
        moved = 0
        down = performance.now()
      },
      options,
    )
    canvas.addEventListener(
      'pointermove',
      (e) => {
        const point = pointers.get(e.pointerId)
        if (!point) return
        const dx = e.clientX - point.x,
          dy = e.clientY - point.y
        moved += Math.hypot(dx, dy)
        const before = pointers.size === 2 ? span() : 0
        point.set(e.clientX, e.clientY)
        if (before) sim.zoom(before / Math.max(1, span()))
        else if (moved > 3) sim.rotate(dx, dy, e.buttons === 2 || e.shiftKey)
      },
      options,
    )
    canvas.addEventListener(
      'pointerup',
      (e) => {
        pointers.delete(e.pointerId)
        if (!pointers.size && moved < 5 && performance.now() - down < 600) {
          const p = this.pins.find((p) => Math.hypot(e.clientX - p.x, e.clientY - p.y) < Math.max(12, p.r))
          if (p) sim.select(p.body)
        }
      },
      options,
    )
    canvas.addEventListener('pointercancel', (e) => pointers.delete(e.pointerId), options)
    canvas.addEventListener(
      'dblclick',
      (e) => {
        const pin = this.pins.find((p) => Math.hypot(e.clientX - p.x, e.clientY - p.y) < Math.max(12, p.r))
        if (pin) sim.fly(pin.body)
      },
      options,
    )
    canvas.addEventListener(
      'wheel',
      (e) => {
        e.preventDefault()
        sim.zoom(Math.exp(clamp(e.deltaY * 0.0016, -0.7, 0.7)))
      },
      { ...options, passive: false },
    )
  }
  private render = (now: number) => {
    const s = this.sim,
      cam = s.camera,
      dt = this.last ? Math.min(0.15, (now - this.last) / 1000) : 0
    this.last = now
    s.step(dt)
    if (this.renderer.getPixelRatio() !== Math.min(devicePixelRatio, s.quality)) this.size()
    const origin = cam.position.clone()
    const focal = s.height / (2 * Math.tan((cam.fov * deg) / 2))
    let near = 1000
    for (const b of bodies)
      if (s.visible(b)) near = Math.min(near, origin.distanceTo(s.display(b)) - s.radius(b))
    cam.near = clamp(near * 0.002, 1e-12, 0.2)
    cam.far = Math.max(3000, origin.length() * 2)
    cam.updateProjectionMatrix()
    // Rebase every frame in double precision before passing positions to WebGL.
    cam.position.set(0, 0, 0)
    cam.updateMatrixWorld()
    const days = (s.ms - J2000) / DAY
    const guide = s.mode !== 'Realism' && !s.hidden
    this.pins = []
    for (const [b, model] of this.models) {
      const visible = s.visible(b)
      const track = this.tracks.get(b)
      if (track) {
        const show = visible && guide && (!s.lock || s.range > 0.02 || s.motion !== null)
        track.update(
          s.ms,
          s.scale(b),
          origin,
          b === s.selected,
          show && s.layers.orbits,
          show && s.layers.trails,
          s.direction,
        )
      }
      model.group.visible = false
      if (!visible) continue
      const offset = s.display(b).sub(origin)
      const point = offset.clone().applyMatrix4(cam.matrixWorldInverse)
      const z = -point.z
      if (z <= 0) continue
      const x = s.width / 2 + (point.x * focal) / z,
        y = s.height / 2 - (point.y * focal) / z
      const radius = s.radius(b)
      const px = (radius * focal) / z
      if (x < -px * 8 - 60 || y < -px * 8 - 60 || x > s.width + px * 8 + 60 || y > s.height + px * 8 + 60)
        continue
      const real = s.real.get(b)!
      if (px > 0.22 || b.name === 'Sun') {
        model.group.visible = true
        model.group.position.copy(offset)
        model.group.scale.setScalar(radius)
        const other = b.name === 'Earth' ? findBody('Moon') : b.parent ? findBody(b.parent) : null
        model.update(
          cam,
          real,
          px,
          days,
          s.animationTime,
          s.atlas,
          other ? { v: s.real.get(other)!.clone().sub(real), r: other.radius } : undefined,
        )
      }
      if (b.parent && s.lock?.name !== b.parent && s.lock !== b && s.selected !== b && px < 1) continue
      this.pins.push({ body: b, x, y, r: px, z })
    }
    this.pins.sort((a, b) => a.z - b.z)
    this.placeLabels(guide && s.layers.labels)
    for (const belt of this.belts)
      belt.update(days, origin, origin, 1, s.atlas, belt.outer ? s.layers.kuiper : s.layers.asteroids)
    this.wave.visible = s.pulse !== null
    if (s.pulse !== null) {
      const r = ((s.ms - s.pulse) * 299.792458) / AU
      const stop = planets.findIndex((b) => s.real.get(b)!.length() > r)
      const hi = stop < 0 ? 8 : stop,
        lo = Math.max(0, hi - 1)
      const a = s.real.get(planets[lo])!.length(),
        c = s.real.get(planets[hi])!.length()
      const mapped = T.MathUtils.lerp(
        s.display(planets[lo]).length(),
        s.display(planets[hi]).length(),
        (r - a) / Math.max(0.001, c - a),
      )
      this.wave.scale.setScalar(Math.max(0, mapped))
      this.wave.position.copy(origin).negate()
    }
    this.renderer.clear()
    this.sky.draw(this.renderer, cam)
    this.renderer.clearDepth()
    this.renderer.render(this.scene, cam)
    cam.position.copy(origin)
    this.frame = requestAnimationFrame(this.render)
  }
  private placeLabels(enabled: boolean) {
    const s = this.sim
    const taken: Box[] = []
    const drawn = new Set<Body>()
    const sorted = enabled
      ? [...this.pins].sort(
          (a, b) => Number(b.body === s.selected) - Number(a.body === s.selected) || b.r - a.r,
        )
      : []
    const compact = s.width < 680
    const landscape = s.height < 550 && s.width > s.height
    const top = landscape ? 58 : compact ? 114 : 82,
      bottom = s.height - (landscape ? 66 : compact ? 167 : 92)
    const sun = sorted.find((p) => p.body === planets[0])
    for (const { body: b, x, y, r, z } of sorted) {
      if ((b === s.lock && r > 60) || r > s.height * 0.28) continue
      if (this.pins.some((p) => p.z < z && p.r > 6 && Math.hypot(p.x - x, p.y - y) < p.r - 1)) continue
      if (x < 0 || x > s.width || y < 0 || y > s.height) continue
      const label = this.labels.get(b)!
      const active = b === s.selected
      const gap = (r > 2 ? r : 5) + (active ? 25 : 16)
      const box = { w: b.name.length * (compact ? 6.4 : 7.7) + 17, h: compact ? 19 : 23, x, y: y + gap }
      const positions = [
        [0, gap],
        [0, -gap],
        [gap + box.w / 2, 0],
        [-gap - box.w / 2, 0],
      ]
      // Fan out only the annotations when the inner system is crowded.
      if (sun && sun.r < 2 && r < 2 && Math.hypot(x - sun.x, y - sun.y) < 46) {
        const slot = planets.indexOf(b)
        const outlets = [
          [0, 61],
          [69, -40],
          [-66, 47],
          [-57, -60],
          [-105, 0],
        ]
        if (outlets[slot]) {
          const [dx, dy] = outlets[slot]
          positions.unshift([sun.x - x + dx, sun.y - y + dy])
        }
      }
      for (let i = 1; i < 7; i++) positions.push([0, gap + box.h * i], [0, -gap - box.h * i])
      const fit = positions.some(([dx, dy]) => {
        box.x = clamp(x + dx, box.w / 2 + 5, s.width - box.w / 2 - 5)
        box.y = y + dy
        return (
          box.y > top &&
          box.y < bottom &&
          !taken.some((other) => overlap(box, other)) &&
          !this.pins.some(
            (p) =>
              p.body !== b &&
              overlap(box, { x: p.x, y: p.y, w: Math.max(10, p.r * 2), h: Math.max(10, p.r * 2) }),
          )
        )
      })
      if (!fit && !active) continue
      if (!fit) {
        box.x = x
        box.y = y + gap
      }
      taken.push(box)
      drawn.add(b)
      if (label.hidden) label.hidden = false
      const classes = `pin${active ? ' active' : ''}${r < 3 ? ' small' : ''}`
      if (label.className !== classes) label.className = classes
      label.style.transform = `translate3d(${x.toFixed(1)}px,${y.toFixed(1)}px,0)`
      label.style.setProperty('--size', `${Math.max(19, r * 2 + 17)}px`)
      label.style.setProperty('--dx', `${box.x - x}px`)
      label.style.setProperty('--dy', `${box.y - y}px`)
      const delta = Math.hypot(box.x - x, box.y - y)
      label.style.setProperty(
        '--lead',
        `${delta > gap + 5 ? Math.max(0, delta - (Math.abs(box.y - y) < 10 ? box.w / 2 : 11)) : 0}px`,
      )
      label.style.setProperty('--angle', `${Math.atan2(box.y - y, box.x - x)}rad`)
    }
    for (const [b, label] of this.labels) if (!drawn.has(b) && !label.hidden) label.hidden = true
  }
  dispose() {
    cancelAnimationFrame(this.frame)
    this.events.abort()
    this.resize.disconnect()
    this.labels.forEach((l) => l.remove())
    for (const scene of [this.scene, this.sky.scene])
      scene.traverse((obj) => {
        if (
          obj instanceof T.Mesh ||
          obj instanceof T.Points ||
          obj instanceof T.Line ||
          obj instanceof T.Sprite
        ) {
          obj.geometry.dispose()
          obj.material.dispose()
          if (obj instanceof T.InstancedMesh) obj.dispose()
        }
      })
    this.maps.dispose()
    this.renderer.dispose()
  }
}
