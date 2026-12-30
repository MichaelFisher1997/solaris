# Solaris

Solaris is an interactive Three.js solar system with a single reversible simulation clock. It runs locally in a WebGL 2 browser. Maps, planetary textures and fonts ship with the app.

## Run

```sh
bun install
bun run dev
```

Open the URL Vite prints. The opening date is **12 April 2035**, chosen for a clear view of all eight planets. Click the date → **Today** to switch to current UTC and real time.

For an offline copy, run `bun run standalone` and open `dist/Solaris.html` directly in a browser. This bundles the entire simulator and its assets into one portable HTML file.

## Explore

- **Atlas** compresses each orbit separately, while preserving its eccentricity, orientation, and phase. Bodies are enlarged for legibility. **Explorer** restores physical distances and radii in AU and marks subpixel objects. **Realism** also hides labels and tracks.
- Select a name or a planet. **Fly to** approaches the body; **Lock on** tracks it from farther away. Drag to orbit, scroll or pinch to zoom, and right-drag to pan. Double-click to fly directly.
- While tracking, click **Lock this side** or press **L** to keep the same surface in view as the body spins. Drag to choose another spot. Zoom, reverse time or scrub the date without losing that spot. Press **L** again to resume ordinary tracking.
- Press **WASD** to enter free flight, **Q/E** to descend/ascend, **Shift** to boost. Drag to steer and scroll to change cruise speed. Press **F** to fly to your selection, **Esc** to release, **M** to return to the map and **H** to hide the interface.
- **Space** pauses time; **−/+** adjust speed. Click the date to scrub or jump to a specific UTC time. The arrows set direction and repeated clicks accelerate. The speed menu ranges from real time to one year per second.
- **Layers** controls labels, orbit lines, trails, the asteroid and Kuiper belts, moons, comets and dwarf planets. **Search** (`/`) lists all 28 bodies. Click the information icon next to a body's name for live measurements and satellite navigation.
- **Discover** (telescope) includes a six-stop grand tour, observatory camera, a light pulse, solar eclipse viewing and a diameter comparison. The light pulse propagates in physical kilometres, mapped between successive planets for display in Atlas.

## Checks

```sh
bun run test
bun run build
bunx playwright install chromium
bun run test:ui
```

The UI smoke test loads the production bundle from `dist/` using Playwright request interception and writes desktop and phone captures to `test-results/`. Set `CHROMIUM_PATH` to use an existing Chromium executable.

## Model and sources

The planet model solves Kepler's equation with [JPL's approximate elements and rates](https://ssd.jpl.nasa.gov/planets/approx_pos.html), valid for **1800–2050**. J2000 ecliptic coordinates map to Three.js as `(X, Z, −Y)`. Tests compare geometric heliocentric coordinates against [JPL Horizons](https://ssd.jpl.nasa.gov/horizons/). This is a visualization, not a navigation ephemeris. UTC is used as an approximation to the dynamical time argument.

Physical properties use [JPL planetary parameters](https://ssd.jpl.nasa.gov/planets/phys_par.html). [Astronomy Engine](https://github.com/cosinekitty/astronomy) provides the lunar and Galilean satellite positions and eclipse search. The Earth–Moon barycenter is corrected for lunar motion. Other moons use idealized circular orbits, and small bodies use approximate two-body elements from the [JPL Small-Body Database](https://ssd.jpl.nasa.gov/tools/sbdb_lookup.html). Belt particles, weather, solar activity, pole orientations, and eclipse shading are illustrative.

**Image credits:** [Solar System Scope](https://www.solarsystemscope.com/textures/) textures and Milky Way under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/), resized, recolored and converted to WebP/PNG. The Pluto mosaic is from [NASA/JHUAPL/SwRI](https://science.nasa.gov/resource/pluto-global-color-map/); missing terrain is filled by reflection. Some moon and comet surfaces use representative textures. The solar corona and atmospheric glow maps were generated for this project.
