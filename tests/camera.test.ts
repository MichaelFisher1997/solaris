import { expect, test } from 'bun:test'
import { Quaternion, Vector3 } from 'three'
import { Simulator, speeds } from '../src/simulator'
import { AU, DAY, MAX, MIN, START, bodies, deg, planets } from '../src/system'

function create() {
  const sim = new Simulator()
  sim.resize(1440, 900)
  sim.paused = true
  return sim
}

function advance(s: Simulator, seconds: number) {
  for (let i = 0; i < Math.round(60 * seconds); i++) s.step(1 / 60)
}

test('cinematic arrivals stay above the surface at both planetary and comet scales', () => {
  const s = create()
  for (const body of bodies) {
    s.fly(body)
    advance(s, 3)
    expect((s.travelDistance * AU) / body.radius, body.name).toBeWithin(4, 8)
    expect(s.atlas).toBe(0)
  }
  s.home()
  advance(s, 2)
  expect(s.atlas).toBe(1)
  expect(s.ms).toBe(START)
})

test('reversing time while locked keeps the planet framed and recovers its position', () => {
  const s = create()
  s.fly(planets[3])
  advance(s, 3)
  const start = s.camera.position.clone()
  const dist = s.travelDistance
  s.rate = speeds.indexOf(86400)
  s.play(1)
  advance(s, 2)
  expect(s.ms).toBeCloseTo(START + 2 * DAY, 0)
  expect(start.distanceTo(s.camera.position)).toBeGreaterThan(0.03)
  expect(s.travelDistance).toBeCloseTo(dist, 10)
  s.play(-1)
  advance(s, 2)
  expect(s.camera.position.distanceTo(start)).toBeLessThan(1e-10)
})

test('side lock follows the tilted Earth without a jump, even across date changes and reverse playback', () => {
  const s = create()
  const earth = planets[3]
  s.fly(earth)
  advance(s, 3)
  const initial = s.camera.quaternion.clone()
  const eye = s.camera.position.clone()
  s.toggleSideLock()
  advance(s, 1)
  expect(s.camera.position.distanceTo(eye)).toBeLessThan(1e-10)
  const pole = new Vector3(0, Math.cos(earth.tilt * deg), -Math.sin(earth.tilt * deg))
  const quarter = new Quaternion().setFromAxisAngle(pole, Math.PI / 2)
  s.setTime(START + (earth.spin * DAY) / 4)
  expect(s.camera.quaternion.angleTo(quarter.clone().multiply(initial))).toBeLessThan(1e-6)
  s.rotate(120, -40)
  s.zoom(0.75)
  const adjusted = s.camera.quaternion.clone()
  const range = s.travelDistance
  expect(adjusted.angleTo(quarter.multiply(initial))).toBeGreaterThan(0.1)
  s.resize(390, 844)
  expect(s.travelDistance * s.camera.aspect).toBeCloseTo(range, 10)
  s.resize(1440, 900)
  s.rate = speeds.indexOf(3600)
  s.play(-1)
  advance(s, 3)
  const reverse = new Quaternion().setFromAxisAngle(pole, (-3 * Math.PI * 2) / (24 * earth.spin))
  expect(s.camera.quaternion.angleTo(reverse.multiply(adjusted))).toBeLessThan(1e-6)
  expect(s.travelDistance).toBeCloseTo(range, 10)
  s.toggleSideLock()
  const released = s.camera.quaternion.clone()
  advance(s, 3)
  expect(s.camera.quaternion.angleTo(released)).toBeLessThan(1e-6)
  expect(s.lock).toBe(earth)
})

test('side lock follows retrograde spin and survives a closer approach, but not a new target', () => {
  const s = create()
  const venus = planets[2]
  s.select(venus)
  s.lockOn()
  advance(s, 1)
  const far = s.travelDistance
  const start = s.camera.quaternion.clone()
  s.toggleSideLock()
  s.fly()
  advance(s, 3)
  expect(s.travelDistance).toBeLessThan(far)
  expect(s.camera.quaternion.angleTo(start)).toBeLessThan(1e-6)
  const axis = new Vector3(-Math.sin(venus.tilt * deg), Math.cos(venus.tilt * deg), 0)
  s.setTime(START + (venus.spin * DAY) / 4)
  expect(
    s.camera.quaternion.angleTo(new Quaternion().setFromAxisAngle(axis, Math.PI / 2).multiply(start)),
  ).toBeLessThan(1e-6)
  s.fly(planets[6])
  expect(s.sideLocked).toBe(false)
  advance(s, 3)
  s.toggleSideLock()
  s.release()
  expect(s.sideLocked).toBe(false)
})

test('flight input interrupts the camera independently of a paused clock', () => {
  const s = create()
  s.fly(planets[5])
  advance(s, 1)
  const eye = s.camera.position.clone()
  s.keys.add('w')
  advance(s, 1)
  expect(s.free).toBe(true)
  expect(s.lock).toBeNull()
  expect(s.motion).toBeNull()
  expect(s.camera.position.distanceTo(eye)).toBeGreaterThan(1)
  expect(s.ms).toBe(START)
})

test('the grand tour visits the six stops and returns to the whole atlas', () => {
  const s = create()
  const stops = new Set<string>()
  s.startTour()
  for (let i = 0; i < 40; i++) {
    advance(s, 1)
    if (s.lock) stops.add(s.lock.name)
  }
  expect([...stops]).toEqual(['Earth', 'Mars', 'Jupiter', 'Saturn', 'Uranus', 'Neptune'])
  expect(s.mode).toBe('Atlas')
  expect(s.motion).toBeNull()
  expect(s.tour).toBe(-1)
})

test('the clock stops rather than extrapolating past the model bounds', () => {
  const s = create()
  for (const bound of [MAX, MIN]) {
    const direction = bound === MAX ? 1 : -1
    s.setTime(bound - direction * 1000)
    s.play(direction)
    s.step(0.1)
    expect(s.ms).toBe(bound)
    expect(s.paused).toBe(true)
  }
})
