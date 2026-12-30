import { expect, test } from 'bun:test'
import { AU, DAY, MAX, MIN, bodies, ephemeris, findBody, velocity } from '../src/system'

// Horizons geometric heliocentric vectors, Ecliptic J2000, 2025-Jan-01 00:00 TDB.
// The simulator accepts UTC milliseconds; TDB − UTC ≈ 69.184 s at this epoch.
const epoch = Date.UTC(2025, 0, 1) - 69_184
const references = [
  {
    name: 'Earth',
    xyz: [-0.1786834409731047, 0.9669827953774551, -0.00005109423915082682],
    toleranceAU: 0.00002,
  },
  { name: 'Jupiter', xyz: [1.056033545576702, 4.971452162023883, -0.04427806378454757], toleranceAU: 0.005 },
]

for (const {
  name,
  xyz: [x, y, z],
  toleranceAU,
} of references) {
  test(`${name} is within ${toleranceAU} AU of JPL Horizons`, () => {
    // Undo the scene's Y-up rotation before measuring the 3D position error.
    const scene = ephemeris(epoch).get(findBody(name))!
    expect(Math.hypot(scene.x - x, -scene.z - y, scene.y - z)).toBeLessThan(toleranceAU)
  })
}

test('Mercury reaches both apsides in 88 days and moves fastest at perihelion', () => {
  const mercury = findBody('Mercury')
  const samples = Array.from({ length: 89 }, (_, day) => {
    const time = epoch + day * DAY
    return { time, radius: ephemeris(time).get(mercury)!.length() }
  }).sort((a, b) => a.radius - b.radius)
  const perihelion = samples[0]
  const aphelion = samples.at(-1)!
  expect(perihelion.radius).toBeCloseTo(0.3075, 3)
  expect(aphelion.radius).toBeCloseTo(0.4667, 3)
  expect(velocity(mercury, perihelion.time)).toBeCloseTo(59, 0)
  expect(velocity(mercury, aphelion.time)).toBeCloseTo(38.9, 0)
})

test('Halley retains two-body orbital energy on its highly eccentric orbit', () => {
  const halley = findBody('Halley')
  const solarGM = 1.3271244e11 // km³/s²
  const a = halley.orbit![0] * AU
  for (const time of [Date.UTC(1986, 1, 9), Date.UTC(1986, 2, 9), Date.UTC(2024, 0, 1)]) {
    const radius = ephemeris(time).get(halley)!.length() * AU
    const speed = velocity(halley, time)
    expect(speed ** 2 / 2 - solarGM / radius).toBeCloseTo(-solarGM / (2 * a), 2)
  }
})

test('the Moon follows Earth through a noncircular sidereal orbit', () => {
  function relativePosition(days: number) {
    const points = ephemeris(epoch + days * DAY)
    return points
      .get(findBody('Moon'))!
      .clone()
      .sub(points.get(findBody('Earth'))!)
      .multiplyScalar(AU)
  }
  const start = relativePosition(0)
  expect(start.angleTo(relativePosition(13.66))).toBeGreaterThan(2.9)
  expect(start.angleTo(relativePosition(27.32))).toBeLessThan(0.1)
  const distances = Array.from({ length: 28 }, (_, day) => relativePosition(day).length())
  expect(Math.min(...distances)).toBeWithin(355_000, 375_000)
  expect(Math.max(...distances)).toBeWithin(400_000, 407_000)
  const moon = findBody('Moon')
  const speedAt = (km: number) => velocity(moon, epoch + distances.indexOf(km) * DAY)
  expect(speedAt(Math.min(...distances))).toBeGreaterThan(speedAt(Math.max(...distances)) + 0.07)
})

test('all bodies have finite positions at both ends of the supported date range', () => {
  for (const time of [MIN, MAX]) {
    const points = ephemeris(time)
    expect(points.get(findBody('Sun'))!.length()).toBe(0)
    for (const body of bodies) {
      expect(points.get(body)!.length(), body.name).toBeFinite()
    }
  }
})
