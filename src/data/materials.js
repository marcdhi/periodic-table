import { categoryColor } from '../config.js';

/**
 * What each element looks like as a real thing you could hold, and what it is
 * used for. `object` names a procedural builder in zoom/objects.js — there are no
 * model files, every one of these is generated geometry.
 *
 * Elements not listed fall back to a generic form chosen from their phase and
 * category: a discharge tube for a noble gas, a sealed flask for another gas or a
 * liquid, an ingot for a metal, a rough-cut block for everything else — tinted
 * with the element's own category colour.
 */
export const MATERIALS = {
  1: { object: 'flask', use: 'Rocket fuel, ammonia for fertiliser, fuel cells', color: 0x9fd8ff, fill: 0x6fc0ff },
  2: { object: 'balloon', use: 'Lifting gas, and cooling MRI magnets to 4 K', color: 0xffb3c7, fill: 0xff8fb0 },
  3: { object: 'battery', use: 'Rechargeable cells in phones, laptops and cars', color: 0xd9dde3, metalness: 0.9, roughness: 0.35 },
  6: { object: 'gem', use: 'Diamond: cutting tools, abrasives, jewellery', color: 0xeaf6ff, metalness: 0, roughness: 0.02, transmission: true },
  7: { object: 'flask', use: 'Fertiliser, food packaging, cryogenic freezing', color: 0xbfe4ff, fill: 0x7fc4ff },
  8: { object: 'flask', use: 'Steelmaking, medicine, life support', color: 0xa8e6ff, fill: 0x5fc8ff },
  9: { object: 'flask', use: 'Toothpaste, refrigerants, non-stick coatings', color: 0xd6ffb3, fill: 0xb6f07a },
  10: { object: 'tube', use: 'Neon signage — the orange-red glow is the element itself', color: 0xff6a3d, glow: 0xff5a2a },
  11: { object: 'crystal', use: 'Table salt, glass, soap, street lighting', color: 0xf2f5fa, metalness: 0, roughness: 0.12, transmission: true },
  12: { object: 'ingot', use: 'Lightweight alloys for aircraft and laptop shells', color: 0xc9ccd1, metalness: 0.85, roughness: 0.38 },
  13: { object: 'can', use: 'Drink cans, foil, aircraft bodies, window frames', color: 0xd2d7de, metalness: 1, roughness: 0.26 },
  14: { object: 'wafer', use: 'Every chip ever made, plus glass and concrete', color: 0x3c424c, metalness: 0.75, roughness: 0.18 },
  16: { object: 'block', use: 'Sulfuric acid, vulcanised rubber, fertiliser', color: 0xe9d84b, metalness: 0, roughness: 0.6 },
  17: { object: 'flask', use: 'Water treatment, PVC, bleach', color: 0xd9f07a, fill: 0xc2e05a },
  18: { object: 'tube', use: 'Shielding gas for welding, and insulated windows', color: 0xa07dff, glow: 0x8f6bff },
  20: { object: 'block', use: 'Cement, plaster, bone and shell', color: 0xf0efe8, metalness: 0.1, roughness: 0.75 },
  22: { object: 'ingot', use: 'Jet engines, hip implants, spacecraft', color: 0xb9bfc6, metalness: 0.95, roughness: 0.32 },
  24: { object: 'ingot', use: 'Chrome plating and stainless steel', color: 0xd6dce4, metalness: 1, roughness: 0.08 },
  26: { object: 'beam', use: 'Steel: buildings, bridges, ships, and your blood', color: 0x9aa2ac, metalness: 0.92, roughness: 0.42 },
  28: { object: 'coin', use: 'Stainless steel, coins, battery electrodes', color: 0xc7ccd2, metalness: 1, roughness: 0.25 },
  29: { object: 'vessel', use: 'Cookware, wiring, plumbing, coins', color: 0xb87333, metalness: 1, roughness: 0.3 },
  30: { object: 'ingot', use: 'Galvanising steel against rust, and brass', color: 0xbcc6cc, metalness: 0.9, roughness: 0.4 },
  36: { object: 'tube', use: 'High-performance lighting and photographic flash', color: 0x8fd8ff, glow: 0x6fc8ff },
  47: { object: 'coin', use: 'Coins, mirrors, solar panels, antibacterials', color: 0xdfe3e8, metalness: 1, roughness: 0.09 },
  50: { object: 'ingot', use: 'Solder, bronze, and the coating inside tin cans', color: 0xd0d4d8, metalness: 0.9, roughness: 0.34 },
  53: { object: 'crystal', use: 'Antiseptic, iodised salt, contrast dyes', color: 0x5b2f6b, metalness: 0.3, roughness: 0.35 },
  54: { object: 'tube', use: 'Car headlights, ion thrusters, anaesthesia', color: 0xb388ff, glow: 0x9d6bff },
  74: { object: 'bulb', use: 'Lamp filaments, drill bits, radiation shielding', color: 0x9aa0a8, metalness: 0.95, roughness: 0.36 },
  78: { object: 'ingot', use: 'Catalytic converters, lab ware, jewellery', color: 0xd8dce2, metalness: 1, roughness: 0.12 },
  79: { object: 'ingot', use: 'Jewellery, reserves, and the contacts in your phone', color: 0xffd34d, metalness: 1, roughness: 0.14 },
  80: { object: 'flask', use: 'Thermometers, fluorescent lamps, amalgams', color: 0xdfe3e8, fill: 0xc8ced6, liquid: true },
  82: { object: 'ingot', use: 'Car batteries, radiation shielding, roofing', color: 0x7b8189, metalness: 0.85, roughness: 0.5 },
  92: { object: 'block', use: 'Nuclear fuel pellets and reactor cores', color: 0x6f7a5e, metalness: 0.6, roughness: 0.62 },
};

const GAS_FILL = 0x8fb8ff;

/** Resolves the render recipe for any element, falling back by phase and category. */
export function materialFor(el) {
  const explicit = MATERIALS[el.number];
  if (explicit) return { ...explicit, known: true };

  const tint = categoryColor(el.category).getHex();
  if (el.category === 'noble-gas') {
    return { object: 'tube', use: null, color: tint, glow: tint, known: false };
  }
  if (el.phase === 'gas') {
    return { object: 'flask', use: null, color: tint, fill: GAS_FILL, known: false };
  }
  if (el.phase === 'liquid') {
    return { object: 'flask', use: null, color: tint, fill: tint, liquid: true, known: false };
  }
  const metallic = /metal|lanthanide|actinide/.test(el.category);
  return {
    object: metallic ? 'ingot' : 'block',
    use: null,
    // "A nice colourful block of the element" — the category colour, in metal.
    color: tint,
    metalness: metallic ? 0.85 : 0.25,
    roughness: metallic ? 0.42 : 0.66,
    known: false,
  };
}
