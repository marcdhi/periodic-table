import { Color } from 'three';

/** Category → hex. Warm on the left of the table, cool on the right. */
export const CATEGORY_COLORS = {
  'alkali-metal': 0xff4f2f,
  'alkaline-earth-metal': 0xff8a3d,
  'transition-metal': 0xffc247,
  'post-transition-metal': 0x8fe36b,
  metalloid: 0x3fe6b0,
  nonmetal: 0x3fb9ff,
  halogen: 0x6f7dff,
  'noble-gas': 0xb163ff,
  lanthanide: 0xff5fa8,
  actinide: 0xff7ae0,
  unknown: 0x7f8ba3,
};

export const CATEGORY_LABELS = {
  'alkali-metal': 'Alkali metal',
  'alkaline-earth-metal': 'Alkaline earth metal',
  'transition-metal': 'Transition metal',
  'post-transition-metal': 'Post-transition metal',
  metalloid: 'Metalloid',
  nonmetal: 'Reactive nonmetal',
  halogen: 'Halogen',
  'noble-gas': 'Noble gas',
  lanthanide: 'Lanthanide',
  actinide: 'Actinide',
  unknown: 'Unknown / predicted',
};

const cache = new Map();
export function categoryColor(category) {
  if (!cache.has(category)) {
    cache.set(category, new Color(CATEGORY_COLORS[category] ?? CATEGORY_COLORS.unknown));
  }
  return cache.get(category);
}

export const PROTON_COLOR = new Color(0xff3b30);
export const NEUTRON_COLOR = new Color(0x7d95b4);

export const LAYOUT = {
  spacing: 6.4,
  rowSpacing: 6.0,
  fBlockGap: 0.75, // extra rows of air above the lanthanide/actinide strips
  depth: 2.4, // amplitude of the z-wave that keeps the wall from reading as flat
};

export const ATOM = {
  shellBase: 0.75, // radius of shell 1
  shellStep: 0.30, // radius added per shell
  ringTube: 0.016,
  gridNucleons: 20, // nucleons drawn per atom in the wide shot
  focusNucleons: 260, // …and when an atom is pulled out and inspected
  gridElectronsPerShell: 5,
  focusExpansion: 2.2, // shells fan out this much when focused
  baseOrbitSpeed: 1.5,
};

export const CAMERA = {
  introStart: [10, 34, 300],
  introDuration: 4.6,
  // Fraction of the viewport a focused atom may fill, per layout. The info panel
  // takes the right third on desktop and the bottom half on narrow screens.
  focusFit: { wide: [0.46, 0.62], narrow: [0.82, 0.32] },
  focusShift: { wide: [0.15, 0], narrow: [0, -0.2] },
};
