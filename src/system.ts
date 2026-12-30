import { Euler, Quaternion, Vector3 } from 'three'
import { GeoMoon, JupiterMoons, RotateVector, RotateState, Rotation_EQJ_ECL } from 'astronomy-engine'

export const AU = 149597870.7
export const DAY = 86400000
export const J2000 = Date.UTC(2000, 0, 1, 12)
export const MIN = Date.UTC(1800, 0, 1)
export const MAX = Date.UTC(2050, 11, 31, 23, 59, 59)
export const START = Date.UTC(2035, 3, 12)
export const deg = Math.PI / 180
export const tau = Math.PI * 2
export type Elements = [number, number, number, number, number, number]
export interface Body {
  name: string
  kind: string
  radius: number // km
  spin: number // sidereal days
  tilt: number
  color: string
  atlas: number
  icon: number
  orbit?: Elements
  rates?: Elements
  parent?: string
  texture?: string
}

// The camera and the mesh use the same pole and rotation phase, including retrograde poles.
export function axialTilt(b: Body) {
  if (b.name === 'Earth') return new Euler(-b.tilt * deg, 0, 0)
  return new Euler(0, b.name === 'Saturn' ? 1.43 : 0, b.tilt * deg)
}

export function spinAngle(b: Body, days: number) {
  // Greenwich sidereal angle at J2000.
  return ((days / b.spin) % 1) * tau + (b.name === 'Earth' ? 280.4606 * deg : 0)
}

const localNorth = new Vector3(0, 1, 0)
export function surfaceOrientation(b: Body, ms: number) {
  const spin = new Quaternion().setFromAxisAngle(localNorth, spinAngle(b, (ms - J2000) / DAY))
  return new Quaternion().setFromEuler(axialTilt(b)).multiply(spin)
}

// JPL, Approximate Positions of the Planets, table 1 (1800–2050).
// a (AU), e, inclination, mean longitude, longitude of perihelion, node; rates/century.
export const planets: Body[] = [
  {
    name: 'Sun',
    kind: 'G-type star',
    radius: 695700,
    spin: 25.38,
    tilt: 7.25,
    color: '#ffc25b',
    atlas: 0,
    icon: 57,
  },
  {
    name: 'Mercury',
    kind: 'Terrestrial planet',
    radius: 2439.7,
    spin: 58.646,
    tilt: 0.034,
    color: '#c2b6a9',
    atlas: 0.105,
    icon: 10,
    orbit: [0.38709927, 0.20563593, 7.00497902, 252.2503235, 77.45779628, 48.33076593],
    rates: [0.00000037, 0.00001906, -0.00594749, 149472.67411175, 0.16047689, -0.12534081],
  },
  {
    name: 'Venus',
    kind: 'Terrestrial planet',
    radius: 6051.8,
    spin: 243.018,
    tilt: 177.36,
    color: '#f4c886',
    atlas: 0.166,
    icon: 16,
    orbit: [0.72333566, 0.00677672, 3.39467605, 181.9790995, 131.60246718, 76.67984255],
    rates: [0.0000039, -0.00004107, -0.0007889, 58517.81538729, 0.00268329, -0.27769418],
  },
  {
    name: 'Earth',
    kind: 'Terrestrial planet',
    radius: 6371,
    spin: 0.99726968,
    tilt: 23.44,
    color: '#69baff',
    atlas: 0.222,
    icon: 21,
    orbit: [1.00000261, 0.01671123, -0.00001531, 100.46457166, 102.93768193, 0],
    rates: [0.00000562, -0.00004392, -0.01294668, 35999.37244981, 0.32327364, 0],
  },
  {
    name: 'Mars',
    kind: 'Terrestrial planet',
    radius: 3389.5,
    spin: 1.025957,
    tilt: 25.19,
    color: '#ff9167',
    atlas: 0.276,
    icon: 13,
    orbit: [1.52371034, 0.0933941, 1.84969142, -4.55343205, -23.94362959, 49.55953891],
    rates: [0.00001847, 0.00007882, -0.00813131, 19140.30268499, 0.44441088, -0.29257343],
  },
  {
    name: 'Jupiter',
    kind: 'Gas giant',
    radius: 69911,
    spin: 0.41354,
    tilt: 3.13,
    color: '#e8bb98',
    atlas: 0.35,
    icon: 43,
    orbit: [5.202887, 0.04838624, 1.30439695, 34.39644051, 14.72847983, 100.47390909],
    rates: [-0.00011607, -0.00013253, -0.00183714, 3034.74612775, 0.21252668, 0.20469106],
  },
  {
    name: 'Saturn',
    kind: 'Gas giant',
    radius: 58232,
    spin: 0.44401,
    tilt: 26.73,
    color: '#e5cd98',
    atlas: 0.416,
    icon: 36,
    orbit: [9.53667594, 0.05386179, 2.48599187, 49.95424423, 92.59887831, 113.66242448],
    rates: [-0.0012506, -0.00050991, 0.00193609, 1222.49362201, -0.41897216, -0.28867794],
  },
  {
    name: 'Uranus',
    kind: 'Ice giant',
    radius: 25362,
    spin: 0.71833,
    tilt: 97.77,
    color: '#94e3ed',
    atlas: 0.477,
    icon: 24,
    orbit: [19.18916464, 0.04725744, 0.77263783, 313.23810451, 170.9542763, 74.01692503],
    rates: [-0.00196176, -0.00004397, -0.00242939, 428.48202785, 0.40805281, 0.04240589],
  },
  {
    name: 'Neptune',
    kind: 'Ice giant',
    radius: 24622,
    spin: 0.67125,
    tilt: 28.32,
    color: '#608cff',
    atlas: 0.55,
    icon: 23,
    orbit: [30.06992276, 0.00859048, 1.77004347, -55.12002969, 44.96476227, 131.78422574],
    rates: [0.00026291, 0.00005105, 0.00035372, 218.45945325, -0.32241464, -0.00508664],
  },
]

// Small-body two-body approximations from JPL SBDB. Convert epoch mean anomaly to J2000.
function small(
  a: number,
  e: number,
  i: number,
  node: number,
  w: number,
  M: number,
  epoch = 2461200.5,
): Elements {
  return [a, e, i, M + node + w + ((2451545 - epoch) * 360) / (365.2569 * a ** 1.5), node + w, node]
}
export const extras: Body[] = [
  {
    name: 'Pluto',
    kind: 'Dwarf planet',
    radius: 1188.3,
    spin: 6.387,
    tilt: 122.53,
    color: '#e1b99d',
    atlas: 0.62,
    icon: 9,
    orbit: [39.48211675, 0.2488273, 17.14001206, 238.92903833, 224.06891629, 110.30393684],
    rates: [-0.00031596, 0.0000517, 0.00004818, 145.20780515, -0.04062942, -0.01183482],
  },
  {
    name: 'Ceres',
    kind: 'Dwarf planet',
    radius: 469.7,
    spin: 0.378,
    tilt: 4,
    color: '#c9c2b4',
    atlas: 0.31,
    icon: 7,
    orbit: small(2.77, 0.0797, 10.6, 80.2, 73.3, 274),
  },
  {
    name: 'Haumea',
    kind: 'Dwarf planet',
    radius: 798,
    spin: 0.163,
    tilt: 126,
    color: '#afc4dd',
    atlas: 0.665,
    icon: 8,
    orbit: small(43.1, 0.194, 28.2, 122, 241, 223),
  },
  {
    name: 'Makemake',
    kind: 'Dwarf planet',
    radius: 715,
    spin: 0.951,
    tilt: 29,
    color: '#d4956d',
    atlas: 0.71,
    icon: 8,
    orbit: small(45.6, 0.159, 29, 79.3, 297, 170),
  },
  {
    name: 'Eris',
    kind: 'Dwarf planet',
    radius: 1163,
    spin: 15.79,
    tilt: 78,
    color: '#c1cee2',
    atlas: 0.77,
    icon: 9,
    orbit: small(67.9, 0.438, 43.9, 36, 151, 212),
  },
  {
    name: 'Halley',
    kind: 'Periodic comet',
    radius: 5.5,
    spin: 2.2,
    tilt: 30,
    color: '#b1f3ff',
    atlas: 0.41,
    icon: 5,
    orbit: small(17.834, 0.96714, 162.26, 58.42, 111.33, 0, 2446467.4),
    texture: 'ceres',
  },
  {
    name: 'Encke',
    kind: 'Periodic comet',
    radius: 2.4,
    spin: 0.47,
    tilt: 20,
    color: '#a3d8de',
    atlas: 0.262,
    icon: 5,
    orbit: small(2.22, 0.847, 11.3, 334, 187, 152, 2460750.5),
    texture: 'ceres',
  },
]
function moon(
  name: string,
  parent: string,
  radius: number,
  dist: number,
  period: number,
  incl: number,
  phase: number,
  color: string,
  texture = 'moon',
): Body {
  return {
    name,
    parent,
    radius,
    spin: period,
    kind: `Moon of ${parent}`,
    color,
    texture,
    atlas: 0,
    icon: 6,
    tilt: incl,
    orbit: [dist / AU, 0, incl, phase, 0, 0],
    rates: [0, 0, 0, (360 * 36525) / period, 0, 0],
  }
}
export const moons = [
  moon('Moon', 'Earth', 1737.4, 384400, 27.32166, 5.14, 218, '#cccdd1'),
  moon('Phobos', 'Mars', 11.1, 9376, 0.3189, 25, 33, '#b8a490', 'ceres'),
  moon('Deimos', 'Mars', 6.2, 23463, 1.263, 24, 145, '#c4aa95', 'ceres'),
  moon('Io', 'Jupiter', 1821.6, 421700, 1.769, 3, 54, '#ffd267', 'ceres'),
  moon('Europa', 'Jupiter', 1560.8, 671100, 3.551, 3, 98, '#efd5bc', 'eris'),
  moon('Ganymede', 'Jupiter', 2634.1, 1070400, 7.155, 3, 39, '#c6ad92', 'ceres'),
  moon('Callisto', 'Jupiter', 2410, 1882700, 16.689, 3, 77, '#a99984'),
  moon('Enceladus', 'Saturn', 252.1, 238000, 1.37, 26.7, 77, '#def6ff', 'eris'),
  moon('Titan', 'Saturn', 2574.7, 1221870, 15.945, 27, 160, '#ffc56a', 'venus'),
  moon('Titania', 'Uranus', 788.9, 436300, 8.706, 98, 63, '#ddccc4'),
  moon('Triton', 'Neptune', 1353.4, 354759, 5.877, 157, 24, '#e4d6d5', 'eris'),
  moon('Charon', 'Pluto', 606, 19596, 6.387, 122, 57, '#b9ada7'),
]
export const bodies = [...planets, ...extras, ...moons]
export const findBody = (name: string) => bodies.find((b) => b.name === name)!
export const source = (b: Body) => b.texture ?? b.name.toLowerCase()
export const period = (b: Body) =>
  b.rates ? (360 * 36525) / b.rates[3] : b.orbit ? 365.2569 * b.orbit[0] ** 1.5 : 0

export function elements(b: Body, ms: number): Elements {
  const dt = (ms - J2000) / DAY
  const values = [...b.orbit!] as Elements
  if (b.rates) for (let i = 0; i < 6; i++) values[i] += (b.rates[i] * dt) / 36525
  else values[3] += (360 * dt) / period(b)
  return values
}

export function position(el: Elements, anomaly?: number) {
  const [a, e, i, L, p, n] = el
  const M = ((((L - p) % 360) + 540) % 360) * deg - Math.PI
  let E = anomaly ?? (e > 0.8 ? Math.sign(M) * Math.PI : M)
  if (anomaly === undefined)
    for (let k = 0; k < 18; k++) {
      const step = (E - e * Math.sin(E) - M) / (1 - e * Math.cos(E))
      E -= step
      if (Math.abs(step) < 1e-12) break
    }
  const x = a * (Math.cos(E) - e),
    y = a * Math.sqrt(1 - e * e) * Math.sin(E)
  const w = (p - n) * deg,
    node = n * deg
  const u = x * Math.cos(w) - y * Math.sin(w),
    v = x * Math.sin(w) + y * Math.cos(w)
  // Ecliptic XYZ to right-handed Three.js Y-up.
  return new Vector3(
    u * Math.cos(node) - v * Math.sin(node) * Math.cos(i * deg),
    v * Math.sin(i * deg),
    -u * Math.sin(node) - v * Math.cos(node) * Math.cos(i * deg),
  )
}

const rotation = Rotation_EQJ_ECL()
function lunar(v: ReturnType<typeof GeoMoon>) {
  const p = RotateVector(rotation, v)
  return new Vector3(p.x, p.z, -p.y)
}
export function ephemeris(ms: number) {
  const points = new Map<Body, Vector3>()
  const date = new Date(ms),
    moon = lunar(GeoMoon(date)),
    jovian = JupiterMoons(date)
  for (const b of bodies) {
    let r = b.orbit ? position(elements(b, ms)) : new Vector3()
    if (b.name === 'Earth') r.addScaledVector(moon, -0.0121505856)
    if (b.name === 'Moon') r = moon
    if (b.parent === 'Jupiter') {
      const v = RotateState(rotation, jovian[b.name.toLowerCase() as keyof typeof jovian])
      r.set(v.x, v.z, -v.y)
    }
    if (b.parent) r.add(points.get(findBody(b.parent))!)
    points.set(b, r)
  }
  return points
}
export function velocity(b: Body, ms: number) {
  if (!b.orbit) return 0
  if (b.parent || b.name === 'Earth') {
    const relative = (t: number) => {
      const points = ephemeris(t),
        p = points.get(b)!
      return b.parent ? p.sub(points.get(findBody(b.parent))!) : p
    }
    return (relative(ms + 1000).distanceTo(relative(ms - 1000)) * AU) / 2
  }
  return (position(elements(b, ms + 1000)).distanceTo(position(elements(b, ms - 1000))) * AU) / 2
}

export function distance(au: number) {
  return au > 0.05 ? `${au.toFixed(2)} AU` : `${Math.round(au * AU).toLocaleString('en-US')} km`
}
export function duration(days: number) {
  if (days > 730) return `${(days / 365.256).toFixed(2)} yr`
  if (days >= 2) return `${days.toFixed(2)} d`
  return `${(days * 24).toFixed(2)} h`
}
