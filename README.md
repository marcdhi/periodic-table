# The Periodic Table, in 3D

All 118 elements as real 3D atoms — packed nuclei, true electron shell configurations,
live orbiting electrons — floating in the shape of the periodic table.

Then click one, and fall through it: the object it's made into, its surface, its grain
structure, its crystal lattice, one atom, and finally the nucleus. About thirteen orders
of magnitude, as one continuous zoom.

Nothing here is a 3D model or an image. An atom isn't a unique organic shape, it's a
mathematical structure — and so is everything below the surface of a metal. Proton,
neutron and electron-shell counts, crystal systems and lattice constants are all exact
known data, so every atom, every unit cell and every object is generated procedurally in
Three.js at load time. The whole app is **652 KB (166 KB gzipped)** with zero textures
and zero model files.

```bash
npm install
npm run dev      # http://localhost:5173
npm run build
```

## What's in it

- **A printed table, at first.** The app opens on the familiar colour-coded wall chart.
  Zoom in and the tiles dissolve into the real atoms sitting behind them.
- **The wall.** 118 atoms in the classic 18-column grid, pushed off the plane by a
  smooth wave so the camera gets parallax flying past. Categories are colour-coded warm
  on the left (alkali metals) to cool on the right (noble gases).
- **The fall.** Click an element and you land on the thing it's made into — a copper
  vessel, an aluminium can, a silicon wafer, a lit tungsten filament, a neon tube, a
  brilliant-cut diamond. Keep scrolling and you go through it: machining marks, grain
  boundaries, the crystal lattice, a single atom, and the nucleus. A live readout tracks
  the real scale the whole way down, from 10 cm to a few femtometres.
- **Every atom.** A nucleus of packed protons and neutrons, one tilted ring per
  principal shell, and electrons actually orbiting along those rings — outer shells
  sweeping more slowly, as in a Bohr picture.
- **Bonding demos.** NaCl, H₂O, CO₂ and CH₄. Atoms fly in, a single electron visibly
  jumps from sodium to chlorine, and the molecule locks into its real geometry.
- **Search, category filter, keyboard nav.** `/` to search, ←/→ to step between
  elements, ↑/↓ to move up and down the ladder, space to auto-dive, `Esc` to go back.

## How it's built

```
scripts/build-elements.mjs   generates src/data/elements.json (run: npm run data)
src/config.js                colours, layout and camera tunables
src/layout.js                grid placement, shell radii, nucleon packing
src/atomField.js             the atom renderer — three InstancedMeshes for everything
src/labels.js                118 symbols in one texture atlas, one instanced quad
src/tiles.js                 the printed table, as a second atlas on one instanced quad
src/bonding.js               molecule definitions and the bonding sequences
src/data/materials.js        what each element looks like as a real thing, and its uses
src/zoom/journey.js          the scale ladder: stages, cross-fade, real-scale readout
src/zoom/objects.js          the procedural objects — lathes, extrusions, swept tubes
src/zoom/lattice.js          crystal cells, gas molecules and liquid packing
src/zoom/textures.js         canvas-generated brushed metal and grain structure
src/zoom/environment.js      the generated lighting probe, attached per material
src/ui.js                    panel, legend, search, ladder, captions
src/main.js                  scene, post-processing, camera flights, input
```

### The data

`elements.json` is generated, not hand-written. Shells come from the Madelung (Aufbau)
filling order; the ~20 elements whose ground state deviates from it (Cr, Cu, Pd, Au, U,
Lr…) are declared once as their accepted electron configuration, and the shell counts
are parsed back out of that string so the two can never disagree. The generator refuses
to emit a file unless every element's shells sum to its atomic number, no shell exceeds
2n², and no two elements land on the same grid cell.

It also carries phase at room temperature and, for 44 elements, the measured crystal
system and lattice constants — which is what the lattice stage renders. Copper really is
face-centred cubic with a = 3.615 Å, and the app says so and then draws it. Elements
with no measured entry fall back to a representative close-packed cell **and say so on
screen** rather than quietly inventing a structure. Crystal entries are validated too:
the system must be one the renderer knows, the constant must be physically plausible,
and a `c` axis may only appear on hexagonal cells.

### The fall

Every stage is built to the same radius, and the ladder scales stage `i` by
`9^(depth − i)` — so one notch always frames the next thing down, and two stages
cross-fade while the one you are leaving swells past the camera. Scroll, pinch, the
arrow keys and the ladder itself all drive a single `depth` value.

The atom and nucleus notches are not separate objects: they drive the same `AtomField`
that renders the periodic table, so the end of the journey is literally the same code as
the wall. That also fixed a lie. The wall exaggerates nuclear radius so the nucleus is
visible at all; the journey sets it back to the true ratio (about 1/60,000), which means
getting from the electron shells to the nucleus takes four more notches of nothing
whatsoever. Those empty notches are the most truthful thing in the app, and they are
captioned as such.

### The renderer

Every atom in the table is drawn by three `InstancedMesh`es — nucleons, shell rings and
electrons — plus one instanced quad for all 118 labels and another for all 118 printed
tiles. That's the entire table in five draw calls, ~5,400 instances, and about **1.3 ms
of CPU per frame** to rebuild the instance buffers.

Per-atom state (position, scale, shell expansion, brightness) lives in plain objects
that ease toward target values, so focusing, filtering and the bonding demos all animate
without any tweening library. Detail is level-of-detail'd: an atom in the wall draws 20
representative nucleons and 5 electrons per shell, while a focused atom draws its full
complement.

The glow is `UnrealBloomPass` over emissive materials — a patched
`MeshStandardMaterial` that takes its emissive colour per instance, so one material
covers every element's tint. Bloom is not constant: emissive atoms want a low threshold,
but a lit copper pot under the same settings turns into a glowing blob, so the two
profiles cross-fade with the mode.

Solid objects are lit by a `RoomEnvironment` probe run through `PMREMGenerator` —
image-based lighting with no image, which is what makes the metals read as metal. It is
attached per material rather than through `scene.environment`, because lighting the
emissive atom wall with it washes the whole screen out.

## Dev tools

```bash
npm run smoke    # clicks through the real UI in Chromium and asserts on the result
npm run shot -- out.png demo:nacl@4.7   # captures a specific animation moment
npm run shot -- out.png zoom:29@3       # copper's journey, parked at the lattice notch
```

Both need `npm run dev` running. They drive the scene through a `window.__dbg` hook that
only exists in dev builds; `shot.mjs` fast-forwards and then freezes the simulation,
because software GL renders this scene far too slowly to catch a moment by waiting.

## Data sources

Standard atomic weights and ground-state electron configurations are public reference
data (IUPAC / NIST). Masses of elements with no stable isotope are the mass number of
their longest-lived isotope; neutron counts are `round(mass) − Z`. Crystal systems and
lattice constants are room-temperature values; nuclear radius uses `R = 1.2 fm × A^⅓`.

The objects in `src/data/materials.js` are an editorial choice, not reference data: one
recognisable use per element for the ~35 that have an obvious one, and a cast ingot or
rough block in the element's own colour for the rest.
