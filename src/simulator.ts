import * as T from 'three'
import {
  AU,
  Body,
  DAY,
  MAX,
  MIN,
  START,
  bodies,
  deg,
  ephemeris,
  extras,
  findBody,
  moons,
  planets,
  surfaceOrientation,
} from './system'

export type Mode = 'Atlas' | 'Explorer' | 'Realism'
export const speeds = [1, 60, 600, 3600, 86400, 604800, 2592000, 31557600]
export const rates = [
  'Real time',
  '1 min / sec',
  '10 min / sec',
  '1 hr / sec',
  '1 day / sec',
  '1 week / sec',
  '1 month / sec',
  '1 year / sec',
]
export const openingRate = speeds.indexOf(3600)
export const layers = {
  labels: true,
  orbits: true,
  trails: false,
  asteroids: true,
  kuiper: false,
  dwarfs: false,
  comets: false,
  moons: true,
}
export type Layer = keyof typeof layers
export const clamp = T.MathUtils.clamp
const lerp = T.MathUtils.lerp
const smooth = (x: number) => T.MathUtils.smoothstep(x, 0, 1)
const logMix = (a: number, b: number, t: number) => Math.exp(lerp(Math.log(a), Math.log(b), t))
const axis = new T.Vector3(0, 0, 1)
const Y = new T.Vector3(0, 1, 0)
const origin = new T.Vector3()
type Motion = {
  start: T.Vector3
  startRange: number
  rotation: T.Quaternion
  atlas: number
  fov: number
  duration: number
  elapsed: number
  home: boolean
  lockOnly: boolean
}

export class Simulator {
  ms = START
  paused = false
  rate = openingRate
  direction = 1
  mode: Mode = 'Atlas'
  layers = { ...layers }
  selected = planets[3]
  lock: Body | null = null
  private surfaceView: T.Quaternion | null = null
  auto = false
  free = false
  hidden = false
  quality = 1.75
  reduced = typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches
  pulse: number | null = null
  tour = -1
  private tourTime = 0
  private subscribers = new Set<() => void>()
  frame = 0
  subscribe = (f: () => void) => {
    this.subscribers.add(f)
    return () => {
      this.subscribers.delete(f)
    }
  }
  sync = () => {
    this.frame++
    this.subscribers.forEach((f) => f())
  }
  getFrame = () => this.frame
  private lastSync = 0
  time = 0
  animationTime = 0
  real = ephemeris(this.ms)
  atlas = 1
  width = 0
  height = 0
  camera = new T.PerspectiveCamera(10, 1, 0.0001, 4000)
  focus = new T.Vector3()
  range = 1
  motion: Motion | null = null
  keys = new Set<string>()
  cruise = 1
  private fit = true
  private get compact() {
    return this.width / this.height < 0.87
  }
  private get portrait() {
    return this.width / this.height < 0.58
  }
  private get unit() {
    return Math.min(this.width, this.height * 1.75)
  }
  private get homeRange() {
    return (
      (((65 / (2 * Math.tan(5 * deg))) * this.height) / this.unit) *
      (this.portrait ? 0.86 : this.compact ? 1.1 : 1.01)
    )
  }
  private homeRotation() {
    return new T.Quaternion().setFromEuler(
      new T.Euler(
        -(this.portrait ? 42 : this.compact ? 45 : 22) * deg,
        78 * deg,
        -(this.portrait ? 98 : this.compact ? 26 : 12) * deg,
        'YXZ',
      ),
    )
  }
  resize(width: number, height: number) {
    const previousAspect = this.camera.aspect
    this.width = width
    this.height = height
    this.camera.aspect = width / height
    if (this.fit && !this.motion) this.setHome()
    if (this.lock && !this.motion && previousAspect > 0 && this.camera.aspect > 0) {
      // Preserve the framing on the shorter screen axis when rotating a phone.
      this.range *= Math.min(1, previousAspect) / Math.min(1, this.camera.aspect)
      this.range = Math.max(this.range, this.radius(this.lock) * 1.015)
      this.updateCamera()
    }
  }
  private setHome() {
    this.camera.quaternion.copy(this.homeRotation())
    this.focus.copy(this.homeFocus())
    this.range = this.homeRange
    this.camera.fov = 10
    this.fit = true
    this.updateCamera()
  }
  private homeFocus() {
    return new T.Vector3(0.017, this.portrait ? -0.025 : this.compact ? -0.075 : -0.016, 0)
      .multiplyScalar(65)
      .applyQuaternion(this.homeRotation())
  }
  get travelDistance() {
    return this.camera.position.distanceTo(this.display(this.lock ?? this.selected))
  }
  get sideLocked() {
    return this.surfaceView !== null
  }
  get canLockSide() {
    return !!this.lock && !this.motion && !this.auto && this.tour < 0
  }
  toggleSideLock() {
    if (!this.canLockSide || !this.lock) return
    this.surfaceView = this.surfaceView ? null : this.viewRelativeTo(this.lock)
    this.sync()
  }
  private viewRelativeTo(body: Body) {
    // Store the entire view, including roll, relative to the rotating body.
    return surfaceOrientation(body, this.ms).invert().multiply(this.camera.quaternion)
  }
  private track(body: Body) {
    this.focus.copy(this.display(body))
    if (this.surfaceView) {
      this.camera.quaternion.copy(surfaceOrientation(body, this.ms)).multiply(this.surfaceView)
    }
    this.updateCamera()
  }
  scale(b: Body) {
    if (!b.orbit || b.parent) return 1
    return lerp(1, (b.atlas * 65) / b.orbit[0], this.atlas)
  }
  display(b: Body): T.Vector3 {
    const v = this.real.get(b)!.clone()
    if (b.parent) {
      const parent = findBody(b.parent)
      return v.sub(this.real.get(parent)!).add(this.display(parent))
    }
    return v.multiplyScalar(this.scale(b))
  }
  radius(b: Body) {
    const mapped = ((b.icon * 65) / 1410) * (this.compact ? (b.name === 'Sun' ? 1.16 : 1.68) : 1)
    return lerp(b.radius / AU, mapped, this.atlas)
  }
  select(b: Body) {
    this.selected = b
    if (extras.includes(b)) this.layers[b.kind === 'Periodic comet' ? 'comets' : 'dwarfs'] = true
    if (b.parent) this.layers.moons = true
    this.sync()
  }
  visible(b: Body) {
    if (b === this.selected || b === this.lock || this.lock?.parent === b.name) return true
    if (b.parent) return this.layers.moons && this.atlas < 0.001
    if (extras.includes(b)) return this.layers[b.kind === 'Periodic comet' ? 'comets' : 'dwarfs']
    return true
  }
  setTime(ms: number) {
    if (!Number.isFinite(ms)) return
    this.ms = clamp(ms, MIN, MAX)
    this.real = ephemeris(this.ms)
    if (this.lock && !this.motion) this.track(this.lock)
    this.sync()
  }
  play(direction: number) {
    this.direction = direction
    this.paused = false
    this.sync()
  }
  setMode(mode: Mode) {
    if (mode === 'Atlas') {
      this.home(mode)
      return
    }
    this.mode = mode
    if (this.atlas > 0) this.home(mode)
    else this.sync()
  }
  private begin(home: boolean, lockOnly = false) {
    this.free = false
    this.fit = false
    this.auto = false
    this.motion = {
      start: this.camera.position.clone(),
      startRange: this.range,
      rotation: this.camera.quaternion.clone(),
      atlas: this.atlas,
      fov: this.camera.fov,
      duration: this.reduced ? 0 : home ? 1.35 : lockOnly ? 0.85 : 2.45,
      elapsed: 0,
      home,
      lockOnly,
    }
    this.sync()
  }
  home(mode: Mode = 'Atlas') {
    this.pulse = null
    this.tour = -1
    if (this.selected.parent) this.selected = findBody(this.selected.parent)
    this.hidden = false
    this.lock = null
    this.surfaceView = null
    this.mode = mode
    this.begin(true)
  }
  fly(b = this.selected, lockOnly = false, fromTour = false) {
    this.pulse = null
    if (b !== this.lock || fromTour) this.surfaceView = null
    if (!fromTour) this.tour = -1
    this.select(b)
    this.lock = b
    if (this.mode === 'Atlas') this.mode = 'Explorer'
    this.begin(false, lockOnly)
  }
  lockOn() {
    if (this.lock === this.selected) this.release()
    else this.fly(this.selected, true)
  }
  release() {
    this.tour = -1
    this.auto = false
    this.motion = null
    this.lock = null
    this.surfaceView = null
    this.hidden = false
    this.fit = false
    this.free = this.atlas === 0
    this.mode = this.free ? this.mode : 'Atlas'
    this.sync()
  }
  startTour() {
    this.tour = 0
    this.tourTime = 0
    this.fly(planets[3], false, true)
  }
  observatory() {
    this.surfaceView = null
    if (this.lock !== this.selected) this.fly()
    this.auto = true
    this.hidden = true
    this.sync()
  }
  eclipse(ms: number) {
    this.surfaceView = null
    this.setTime(ms)
    this.paused = true
    this.fly(planets[3])
    this.motion = null
    this.atlas = 0
    this.camera.fov = 40
    const earth = this.display(this.selected),
      toMoon = this.display(findBody('Moon')).sub(earth)
    const sunDirection = earth.clone().negate().normalize()
    const shadow = toMoon.clone().addScaledVector(sunDirection, -toMoon.dot(sunDirection)).normalize()
    const eye = earth.clone().negate().normalize().addScaledVector(shadow, 0.55).normalize()
    this.focus.copy(earth)
    this.camera.quaternion.setFromRotationMatrix(new T.Matrix4().lookAt(eye, origin, Y))
    this.range = this.radius(this.selected) * 4.55
    this.updateCamera()
    this.sync()
  }
  light() {
    this.home()
    this.direction = 1
    this.rate = speeds.indexOf(600)
    this.pulse = this.ms
    this.paused = false
    this.sync()
  }
  private updateCamera() {
    this.camera.position
      .copy(axis)
      .applyQuaternion(this.camera.quaternion)
      .multiplyScalar(this.range)
      .add(this.focus)
  }
  private move(dt: number) {
    const m = this.motion!,
      camera = this.camera
    m.elapsed += dt
    const t = m.duration ? smooth(m.elapsed / m.duration) : 1
    const b = this.lock
    const startTarget = b ? this.real.get(b)! : origin
    const distance = m.start.distanceTo(startTarget)
    const endFov = m.home ? 10 : 42
    camera.fov = lerp(m.fov, endFov, t)
    const targetAtlas = this.mode === 'Atlas' ? 1 : 0
    this.atlas = lerp(m.atlas, targetAtlas, m.home ? smooth((t - 0.32) / 0.68) : smooth(t / 0.38))
    const end = this.homeRotation()
    let targetRange = this.homeRange
    if (b) {
      const towardSun = startTarget.clone().negate().normalize()
      if (!towardSun.length()) towardSun.set(1, 0, 0)
      const eye = towardSun.applyAxisAngle(Y, -0.78).addScaledVector(Y, 0.24).normalize()
      if (m.lockOnly) {
        // Lock gives a wider, trackable framing. Preserve the viewpoint if already close.
        const wide = (b.radius / AU) * 14 * Math.max(1, 1 / camera.aspect)
        if (distance < wide) eye.copy(m.start).sub(startTarget).normalize()
        targetRange = clamp(distance, (b.radius / AU) * 1.1, wide)
      } else
        targetRange = (b.radius / AU) * (b.name === 'Saturn' ? 7.6 : 4.85) * Math.max(1, 1 / camera.aspect)
      end.setFromRotationMatrix(new T.Matrix4().lookAt(eye, origin, Y))
    }
    // Flying closer to the pinned body is a dolly, not a trip back to its sunlit side.
    if (b && this.surfaceView) {
      this.range = logMix(m.startRange, targetRange, t)
      this.track(b)
      if (t >= 1) {
        this.motion = null
        this.sync()
      }
      return
    }
    camera.quaternion.copy(m.rotation).slerp(end, m.home ? t : smooth(t / 0.8))
    const pivot = b ? this.display(b) : this.homeFocus()
    const from = m.start.clone().sub(pivot)
    const len = Math.max(from.length(), 1e-10)
    const scale = m.home ? t : smooth((t - 0.23) / 0.77)
    this.range = logMix(len, targetRange, scale)
    const aim = new T.Quaternion().setFromUnitVectors(axis, from.normalize())
    const to = new T.Quaternion().setFromUnitVectors(axis, axis.clone().applyQuaternion(end))
    camera.position
      .copy(axis)
      .applyQuaternion(aim.slerp(to, m.home ? t : smooth(t / 0.8)))
      .multiplyScalar(this.range)
      .add(pivot)
    this.focus
      .copy(camera.position)
      .addScaledVector(axis.clone().applyQuaternion(camera.quaternion), -this.range)
    if (t >= 1) {
      this.motion = null
      if (m.home) this.setHome()
      else {
        this.focus.copy(pivot)
        this.range = targetRange
        this.updateCamera()
      }
      this.sync()
    }
  }
  private interrupt() {
    if (this.motion) {
      this.motion = null
      if (this.atlas > 0) {
        this.mode = 'Atlas'
        this.lock = null
      } else if (this.lock) this.focus.copy(this.display(this.lock))
    }
    this.fit = false
  }
  rotate(dx: number, dy: number, pan = false) {
    this.interrupt()
    if (pan) {
      const v = new T.Vector3(-dx, dy, 0).applyQuaternion(this.camera.quaternion)
      if (this.lock) this.release()
      this.focus.addScaledVector(v, (this.range * 2 * Math.tan((this.camera.fov * deg) / 2)) / this.height)
    } else {
      const speed = this.free ? -0.003 : 0.005
      if (this.surfaceView) this.camera.rotateY(-dx * speed)
      else this.camera.rotateOnWorldAxis(Y, -dx * speed)
      this.camera.rotateX(-dy * speed)
      if (this.surfaceView && this.lock) this.surfaceView = this.viewRelativeTo(this.lock)
      if (this.free)
        this.focus
          .copy(this.camera.position)
          .addScaledVector(axis.clone().applyQuaternion(this.camera.quaternion), -this.range)
    }
    this.updateCamera()
  }
  zoom(factor: number) {
    this.interrupt()
    if (this.free) {
      this.cruise = clamp(this.cruise / factor, 0.01, 1000)
      this.drive(0, 0, Math.sign(factor - 1), 0.14)
      return
    }
    const min = this.lock ? this.radius(this.lock) * 1.015 : this.radius(planets[0]) * 1.08
    this.range = clamp(this.range * factor, min, Math.max(1000, this.homeRange * 3))
    this.updateCamera()
  }
  private drive(x: number, y: number, z: number, dt: number) {
    if (!this.free) {
      this.release()
      this.free = true
      if (this.mode === 'Atlas') this.mode = 'Explorer'
    }
    let nearest = Infinity
    for (const b of bodies)
      nearest = Math.min(nearest, this.camera.position.distanceTo(this.display(b)) - this.radius(b))
    const offset = new T.Vector3(x, y, z).normalize().applyQuaternion(this.camera.quaternion)
    const boost = this.keys.has('Shift') ? 6 : 1
    this.camera.position.addScaledVector(
      offset,
      Math.min(0.75, dt * boost * this.cruise) * clamp(nearest, 1e-10, 100),
    )
    for (const b of bodies) {
      const v = this.display(b),
        min = this.radius(b) * 1.01
      if (this.camera.position.distanceTo(v) < min) this.camera.position.sub(v).setLength(min).add(v)
    }
    this.focus
      .copy(this.camera.position)
      .addScaledVector(axis.clone().applyQuaternion(this.camera.quaternion), -this.range)
  }
  step(dt: number) {
    this.time += dt
    if (!this.paused && !(this.pulse !== null && this.motion?.home)) {
      if (!this.reduced) this.animationTime += dt
      this.ms = clamp(this.ms + dt * 1000 * speeds[this.rate] * this.direction, MIN, MAX)
      if (this.ms === MIN || this.ms === MAX) this.paused = true
      this.real = ephemeris(this.ms)
    }
    if (this.tour >= 0) {
      this.tourTime += dt
      if (this.tourTime > 6) {
        this.tourTime = 0
        const route = [3, 4, 5, 6, 7, 8]
        if (++this.tour === route.length) this.home()
        else this.fly(planets[route[this.tour]], false, true)
      }
    }
    if (this.motion) this.move(dt)
    else if (this.lock) {
      if (this.auto || this.tour >= 0) this.camera.rotateOnWorldAxis(Y, dt * 0.105)
      this.track(this.lock)
    }
    if (!this.motion) {
      const speed = 1 - Math.exp(-dt * 8)
      const dest = this.mode === 'Atlas' ? 1 : 0
      this.atlas = lerp(this.atlas, dest, speed)
      if (Math.abs(this.atlas - dest) < 0.00001) this.atlas = dest
      if (this.free) this.camera.fov = lerp(this.camera.fov, 53, speed)
    }
    const key = (a: string, b: string) => Number(this.keys.has(a)) - Number(this.keys.has(b))
    const x = key('d', 'a'),
      y = key('e', 'q'),
      z = key('s', 'w')
    if (x || y || z) this.drive(x, y, z, dt)
    if (this.pulse !== null && (this.ms < this.pulse || this.ms - this.pulse > DAY / 5)) this.pulse = null
    if (this.time - this.lastSync > 0.1) {
      this.lastSync = this.time
      this.sync()
    }
  }
}

export function satellites(b: Body) {
  return moons.filter((m) => m.parent === b.name)
}
