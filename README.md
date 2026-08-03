# The Periodic Table, in 3D

All 118 elements as real 3D atoms — packed nuclei, true electron shell configurations,
live orbiting electrons — floating in the shape of the periodic table.

Nothing here is a 3D model or an image. An atom isn't a unique organic shape, it's a
mathematical structure: the proton, neutron and electron-shell counts are exact known
data for every element, so every atom is generated procedurally in Three.js at load
time. The whole app is **574 KB (143 KB gzipped)** with zero textures and zero model
files.

```bash
npm install
npm run dev      # http://localhost:5173
npm run build
```

## What's in it

- **The wall.** 118 atoms in the classic 18-column grid, pushed off the plane by a
  smooth wave so the camera gets parallax flying past. Categories are colour-coded warm
  on the left (alkali metals) to cool on the right (noble gases).
- **Every atom.** A nucleus of packed protons and neutrons, one tilted ring per
  principal shell, and electrons actually orbiting along those rings — outer shells
  sweeping more slowly, as in a Bohr picture.
- **Click to inspect.** The atom detaches from the wall, the camera pushes in and the
  shells fan apart so overlapping ones become readable. The panel shows mass, protons,
  neutrons, period, group, electron configuration and electrons per shell.
- **Bonding demos.** NaCl, H₂O, CO₂ and CH₄. Atoms fly in, a single electron visibly
  jumps from sodium to chlorine, and the molecule locks into its real geometry.
- **Search, category filter, keyboard nav.** `/` to search, arrows to step between
  elements, `Esc` to go back.

## How it's built

```
scripts/build-elements.mjs   generates src/data/elements.json (run: npm run data)
src/config.js                colours, layout and camera tunables
src/layout.js                grid placement, shell radii, nucleon packing
src/atomField.js             the atom renderer — three InstancedMeshes for everything
src/labels.js                118 symbols in one texture atlas, one instanced quad
src/bonding.js               molecule definitions and the bonding sequences
src/ui.js                    panel, legend, search, captions
src/main.js                  scene, post-processing, camera flights, input
```

### The data

`elements.json` is generated, not hand-written. Shells come from the Madelung (Aufbau)
filling order; the ~20 elements whose ground state deviates from it (Cr, Cu, Pd, Au, U,
Lr…) are declared once as their accepted electron configuration, and the shell counts
are parsed back out of that string so the two can never disagree. The generator refuses
to emit a file unless every element's shells sum to its atomic number, no shell exceeds
2n², and no two elements land on the same grid cell.

### The renderer

Every atom in the table is drawn by three `InstancedMesh`es — nucleons, shell rings and
electrons — plus one instanced quad for all 118 labels. That's the entire scene in four
draw calls, ~5,400 instances, and about **1.3 ms of CPU per frame** to rebuild the
instance buffers.

Per-atom state (position, scale, shell expansion, brightness) lives in plain objects
that ease toward target values, so focusing, filtering and the bonding demos all animate
without any tweening library. Detail is level-of-detail'd: an atom in the wall draws 20
representative nucleons and 5 electrons per shell, while a focused atom draws its full
complement.

The glow is `UnrealBloomPass` over emissive materials — a patched
`MeshStandardMaterial` that takes its emissive colour per instance, so one material
covers every element's tint.

## Dev tools

```bash
npm run smoke    # clicks through the real UI in Chromium and asserts on the result
npm run shot -- out.png demo:nacl@4.7   # captures a specific animation moment
```

Both need `npm run dev` running. They drive the scene through a `window.__dbg` hook that
only exists in dev builds; `shot.mjs` fast-forwards and then freezes the simulation,
because software GL renders this scene far too slowly to catch a moment by waiting.

## Data sources

Standard atomic weights and ground-state electron configurations are public reference
data (IUPAC / NIST). Masses of elements with no stable isotope are the mass number of
their longest-lived isotope; neutron counts are `round(mass) − Z`.
