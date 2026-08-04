/**
 * Generates src/data/elements.json — the single source of truth for the app.
 *
 * Everything about an atom that we render is derivable from public data:
 *   protons  = atomic number
 *   neutrons = round(atomic mass) - protons
 *   shells   = electron count per principal shell, from the Madelung (Aufbau)
 *              filling order plus the well-known anomalous configurations.
 *
 * Run with: npm run data
 */
import { writeFileSync, mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');

// Z, symbol, name, standard atomic weight, category
const TABLE = [
  [1, 'H', 'Hydrogen', 1.008, 'nonmetal'],
  [2, 'He', 'Helium', 4.0026, 'noble-gas'],
  [3, 'Li', 'Lithium', 6.94, 'alkali-metal'],
  [4, 'Be', 'Beryllium', 9.0122, 'alkaline-earth-metal'],
  [5, 'B', 'Boron', 10.81, 'metalloid'],
  [6, 'C', 'Carbon', 12.011, 'nonmetal'],
  [7, 'N', 'Nitrogen', 14.007, 'nonmetal'],
  [8, 'O', 'Oxygen', 15.999, 'nonmetal'],
  [9, 'F', 'Fluorine', 18.998, 'halogen'],
  [10, 'Ne', 'Neon', 20.18, 'noble-gas'],
  [11, 'Na', 'Sodium', 22.99, 'alkali-metal'],
  [12, 'Mg', 'Magnesium', 24.305, 'alkaline-earth-metal'],
  [13, 'Al', 'Aluminium', 26.982, 'post-transition-metal'],
  [14, 'Si', 'Silicon', 28.085, 'metalloid'],
  [15, 'P', 'Phosphorus', 30.974, 'nonmetal'],
  [16, 'S', 'Sulfur', 32.06, 'nonmetal'],
  [17, 'Cl', 'Chlorine', 35.45, 'halogen'],
  [18, 'Ar', 'Argon', 39.948, 'noble-gas'],
  [19, 'K', 'Potassium', 39.098, 'alkali-metal'],
  [20, 'Ca', 'Calcium', 40.078, 'alkaline-earth-metal'],
  [21, 'Sc', 'Scandium', 44.956, 'transition-metal'],
  [22, 'Ti', 'Titanium', 47.867, 'transition-metal'],
  [23, 'V', 'Vanadium', 50.942, 'transition-metal'],
  [24, 'Cr', 'Chromium', 51.996, 'transition-metal'],
  [25, 'Mn', 'Manganese', 54.938, 'transition-metal'],
  [26, 'Fe', 'Iron', 55.845, 'transition-metal'],
  [27, 'Co', 'Cobalt', 58.933, 'transition-metal'],
  [28, 'Ni', 'Nickel', 58.693, 'transition-metal'],
  [29, 'Cu', 'Copper', 63.546, 'transition-metal'],
  [30, 'Zn', 'Zinc', 65.38, 'transition-metal'],
  [31, 'Ga', 'Gallium', 69.723, 'post-transition-metal'],
  [32, 'Ge', 'Germanium', 72.63, 'metalloid'],
  [33, 'As', 'Arsenic', 74.922, 'metalloid'],
  [34, 'Se', 'Selenium', 78.971, 'nonmetal'],
  [35, 'Br', 'Bromine', 79.904, 'halogen'],
  [36, 'Kr', 'Krypton', 83.798, 'noble-gas'],
  [37, 'Rb', 'Rubidium', 85.468, 'alkali-metal'],
  [38, 'Sr', 'Strontium', 87.62, 'alkaline-earth-metal'],
  [39, 'Y', 'Yttrium', 88.906, 'transition-metal'],
  [40, 'Zr', 'Zirconium', 91.224, 'transition-metal'],
  [41, 'Nb', 'Niobium', 92.906, 'transition-metal'],
  [42, 'Mo', 'Molybdenum', 95.95, 'transition-metal'],
  [43, 'Tc', 'Technetium', 98, 'transition-metal'],
  [44, 'Ru', 'Ruthenium', 101.07, 'transition-metal'],
  [45, 'Rh', 'Rhodium', 102.91, 'transition-metal'],
  [46, 'Pd', 'Palladium', 106.42, 'transition-metal'],
  [47, 'Ag', 'Silver', 107.87, 'transition-metal'],
  [48, 'Cd', 'Cadmium', 112.41, 'transition-metal'],
  [49, 'In', 'Indium', 114.82, 'post-transition-metal'],
  [50, 'Sn', 'Tin', 118.71, 'post-transition-metal'],
  [51, 'Sb', 'Antimony', 121.76, 'metalloid'],
  [52, 'Te', 'Tellurium', 127.6, 'metalloid'],
  [53, 'I', 'Iodine', 126.9, 'halogen'],
  [54, 'Xe', 'Xenon', 131.29, 'noble-gas'],
  [55, 'Cs', 'Caesium', 132.91, 'alkali-metal'],
  [56, 'Ba', 'Barium', 137.33, 'alkaline-earth-metal'],
  [57, 'La', 'Lanthanum', 138.91, 'lanthanide'],
  [58, 'Ce', 'Cerium', 140.12, 'lanthanide'],
  [59, 'Pr', 'Praseodymium', 140.91, 'lanthanide'],
  [60, 'Nd', 'Neodymium', 144.24, 'lanthanide'],
  [61, 'Pm', 'Promethium', 145, 'lanthanide'],
  [62, 'Sm', 'Samarium', 150.36, 'lanthanide'],
  [63, 'Eu', 'Europium', 151.96, 'lanthanide'],
  [64, 'Gd', 'Gadolinium', 157.25, 'lanthanide'],
  [65, 'Tb', 'Terbium', 158.93, 'lanthanide'],
  [66, 'Dy', 'Dysprosium', 162.5, 'lanthanide'],
  [67, 'Ho', 'Holmium', 164.93, 'lanthanide'],
  [68, 'Er', 'Erbium', 167.26, 'lanthanide'],
  [69, 'Tm', 'Thulium', 168.93, 'lanthanide'],
  [70, 'Yb', 'Ytterbium', 173.05, 'lanthanide'],
  [71, 'Lu', 'Lutetium', 174.97, 'lanthanide'],
  [72, 'Hf', 'Hafnium', 178.49, 'transition-metal'],
  [73, 'Ta', 'Tantalum', 180.95, 'transition-metal'],
  [74, 'W', 'Tungsten', 183.84, 'transition-metal'],
  [75, 'Re', 'Rhenium', 186.21, 'transition-metal'],
  [76, 'Os', 'Osmium', 190.23, 'transition-metal'],
  [77, 'Ir', 'Iridium', 192.22, 'transition-metal'],
  [78, 'Pt', 'Platinum', 195.08, 'transition-metal'],
  [79, 'Au', 'Gold', 196.97, 'transition-metal'],
  [80, 'Hg', 'Mercury', 200.59, 'transition-metal'],
  [81, 'Tl', 'Thallium', 204.38, 'post-transition-metal'],
  [82, 'Pb', 'Lead', 207.2, 'post-transition-metal'],
  [83, 'Bi', 'Bismuth', 208.98, 'post-transition-metal'],
  [84, 'Po', 'Polonium', 209, 'post-transition-metal'],
  [85, 'At', 'Astatine', 210, 'halogen'],
  [86, 'Rn', 'Radon', 222, 'noble-gas'],
  [87, 'Fr', 'Francium', 223, 'alkali-metal'],
  [88, 'Ra', 'Radium', 226, 'alkaline-earth-metal'],
  [89, 'Ac', 'Actinium', 227, 'actinide'],
  [90, 'Th', 'Thorium', 232.04, 'actinide'],
  [91, 'Pa', 'Protactinium', 231.04, 'actinide'],
  [92, 'U', 'Uranium', 238.03, 'actinide'],
  [93, 'Np', 'Neptunium', 237, 'actinide'],
  [94, 'Pu', 'Plutonium', 244, 'actinide'],
  [95, 'Am', 'Americium', 243, 'actinide'],
  [96, 'Cm', 'Curium', 247, 'actinide'],
  [97, 'Bk', 'Berkelium', 247, 'actinide'],
  [98, 'Cf', 'Californium', 251, 'actinide'],
  [99, 'Es', 'Einsteinium', 252, 'actinide'],
  [100, 'Fm', 'Fermium', 257, 'actinide'],
  [101, 'Md', 'Mendelevium', 258, 'actinide'],
  [102, 'No', 'Nobelium', 259, 'actinide'],
  [103, 'Lr', 'Lawrencium', 266, 'actinide'],
  [104, 'Rf', 'Rutherfordium', 267, 'transition-metal'],
  [105, 'Db', 'Dubnium', 268, 'transition-metal'],
  [106, 'Sg', 'Seaborgium', 269, 'transition-metal'],
  [107, 'Bh', 'Bohrium', 270, 'transition-metal'],
  [108, 'Hs', 'Hassium', 269, 'transition-metal'],
  [109, 'Mt', 'Meitnerium', 278, 'unknown'],
  [110, 'Ds', 'Darmstadtium', 281, 'unknown'],
  [111, 'Rg', 'Roentgenium', 282, 'unknown'],
  [112, 'Cn', 'Copernicium', 285, 'unknown'],
  [113, 'Nh', 'Nihonium', 286, 'unknown'],
  [114, 'Fl', 'Flerovium', 289, 'unknown'],
  [115, 'Mc', 'Moscovium', 290, 'unknown'],
  [116, 'Lv', 'Livermorium', 293, 'unknown'],
  [117, 'Ts', 'Tennessine', 294, 'unknown'],
  [118, 'Og', 'Oganesson', 294, 'noble-gas'],
];


// Phase at standard temperature and pressure. Everything not listed is solid.
const GASES = [1, 2, 7, 8, 9, 10, 17, 18, 36, 54, 86, 118];
const LIQUIDS = [35, 80];

/**
 * Crystal structure at room temperature: [system, a, c] with lengths in ångström.
 * Only measured entries are listed — elements missing from this table fall back to
 * a representative close-packed cell at render time, and say so on screen.
 */
const CRYSTALS = {
  3: ['bcc', 3.491], // Li
  4: ['hcp', 2.286, 3.584], // Be
  6: ['diamond', 3.567], // C (diamond)
  11: ['bcc', 4.225], // Na
  12: ['hcp', 3.209, 5.211], // Mg
  13: ['fcc', 4.05], // Al
  14: ['diamond', 5.431], // Si
  19: ['bcc', 5.328], // K
  20: ['fcc', 5.588], // Ca
  21: ['hcp', 3.309, 5.268], // Sc
  22: ['hcp', 2.951, 4.684], // Ti
  23: ['bcc', 3.024], // V
  24: ['bcc', 2.884], // Cr
  26: ['bcc', 2.867], // Fe
  27: ['hcp', 2.507, 4.069], // Co
  28: ['fcc', 3.524], // Ni
  29: ['fcc', 3.615], // Cu
  30: ['hcp', 2.665, 4.947], // Zn
  32: ['diamond', 5.658], // Ge
  37: ['bcc', 5.585], // Rb
  38: ['fcc', 6.085], // Sr
  39: ['hcp', 3.647, 5.731], // Y
  40: ['hcp', 3.232, 5.147], // Zr
  41: ['bcc', 3.301], // Nb
  42: ['bcc', 3.147], // Mo
  44: ['hcp', 2.706, 4.282], // Ru
  45: ['fcc', 3.803], // Rh
  46: ['fcc', 3.891], // Pd
  47: ['fcc', 4.085], // Ag
  48: ['hcp', 2.979, 5.617], // Cd
  55: ['bcc', 6.141], // Cs
  56: ['bcc', 5.028], // Ba
  58: ['fcc', 5.161], // Ce
  70: ['fcc', 5.485], // Yb
  72: ['hcp', 3.195, 5.051], // Hf
  73: ['bcc', 3.306], // Ta
  74: ['bcc', 3.165], // W
  75: ['hcp', 2.761, 4.456], // Re
  76: ['hcp', 2.734, 4.317], // Os
  77: ['fcc', 3.839], // Ir
  78: ['fcc', 3.924], // Pt
  79: ['fcc', 4.078], // Au
  82: ['fcc', 4.95], // Pb
  90: ['fcc', 5.084], // Th
};

// Gases that pair up as diatomic molecules rather than drifting as single atoms.
const DIATOMIC = [1, 7, 8, 9, 17, 35];

// Madelung / Aufbau filling order: [principal shell n, subshell letter, capacity]
const FILL_ORDER = [
  [1, 's', 2],
  [2, 's', 2],
  [2, 'p', 6],
  [3, 's', 2],
  [3, 'p', 6],
  [4, 's', 2],
  [3, 'd', 10],
  [4, 'p', 6],
  [5, 's', 2],
  [4, 'd', 10],
  [5, 'p', 6],
  [6, 's', 2],
  [4, 'f', 14],
  [5, 'd', 10],
  [6, 'p', 6],
  [7, 's', 2],
  [5, 'f', 14],
  [6, 'd', 10],
  [7, 'p', 6],
];

const NOBLE_CORES = [
  [86, 'Rn'],
  [54, 'Xe'],
  [36, 'Kr'],
  [18, 'Ar'],
  [10, 'Ne'],
  [2, 'He'],
];

/**
 * Neutral atoms whose ground state deviates from strict Aufbau order, written as
 * their accepted configuration. The shells we render are parsed back out of these
 * strings, so the anomaly is stated once and cannot drift from the shell counts.
 */
const ANOMALIES = {
  24: '[Ar] 3d5 4s1', // Cr
  29: '[Ar] 3d10 4s1', // Cu
  41: '[Kr] 4d4 5s1', // Nb
  42: '[Kr] 4d5 5s1', // Mo
  44: '[Kr] 4d7 5s1', // Ru
  45: '[Kr] 4d8 5s1', // Rh
  46: '[Kr] 4d10', // Pd
  47: '[Kr] 4d10 5s1', // Ag
  57: '[Xe] 5d1 6s2', // La
  58: '[Xe] 4f1 5d1 6s2', // Ce
  64: '[Xe] 4f7 5d1 6s2', // Gd
  78: '[Xe] 4f14 5d9 6s1', // Pt
  79: '[Xe] 4f14 5d10 6s1', // Au
  89: '[Rn] 6d1 7s2', // Ac
  90: '[Rn] 6d2 7s2', // Th
  91: '[Rn] 5f2 6d1 7s2', // Pa
  92: '[Rn] 5f3 6d1 7s2', // U
  93: '[Rn] 5f4 6d1 7s2', // Np
  96: '[Rn] 5f7 6d1 7s2', // Cm
  103: '[Rn] 5f14 7s2 7p1', // Lr
};

const SUPERSCRIPT = { 0: '\u2070', 1: '\u00b9', 2: '\u00b2', 3: '\u00b3', 4: '\u2074', 5: '\u2075', 6: '\u2076', 7: '\u2077', 8: '\u2078', 9: '\u2079' };
const sup = (n) => String(n).split('').map((d) => SUPERSCRIPT[d]).join('');

/** Fills subshells in Madelung order and returns them as [n, letter, electrons] triples. */
function aufbauSubshells(z) {
  const out = [];
  let left = z;
  for (const [n, letter, capacity] of FILL_ORDER) {
    if (left <= 0) break;
    const put = Math.min(capacity, left);
    out.push([n, letter, put]);
    left -= put;
  }
  return out;
}

function subshellsToShells(subshells) {
  const shells = [];
  for (const [n, , count] of subshells) shells[n - 1] = (shells[n - 1] || 0) + count;
  for (let i = 0; i < shells.length; i++) if (!shells[i]) shells[i] = 0;
  while (shells.length && shells[shells.length - 1] === 0) shells.pop();
  return shells;
}

/** "[Ar] 3d5 4s1" -> { subshells, z } so anomalous entries validate like generated ones. */
function parseConfiguration(text) {
  let subshells = [];
  let z = 0;
  for (const token of text.split(/\s+/)) {
    const core = token.match(/^\[([A-Z][a-z]?)\]$/);
    if (core) {
      const noble = NOBLE_CORES.find(([, symbol]) => symbol === core[1]);
      if (!noble) throw new Error(`unknown noble core ${token}`);
      subshells = subshells.concat(aufbauSubshells(noble[0]));
      z += noble[0];
      continue;
    }
    const part = token.match(/^(\d)([spdf])(\d+)$/);
    if (!part) throw new Error(`unparsable subshell "${token}"`);
    subshells.push([Number(part[1]), part[2], Number(part[3])]);
    z += Number(part[3]);
  }
  return { subshells, z };
}

/** Renders subshells with a noble-gas core once the full string gets unwieldy. */
function formatConfiguration(z, subshells) {
  const core = NOBLE_CORES.find(([coreZ]) => coreZ < z && z > 18);
  let rest = subshells;
  let prefix = '';
  if (core) {
    const coreSubshells = aufbauSubshells(core[0]);
    rest = subshells.slice(coreSubshells.length);
    prefix = `[${core[1]}] `;
  }
  // Madelung order is the fill order; convention writes subshells by increasing n.
  const rank = { s: 0, p: 1, d: 2, f: 3 };
  const ordered = rest.slice().sort((a, b) => a[0] - b[0] || rank[a[1]] - rank[b[1]]);
  return prefix + ordered.map(([n, letter, count]) => `${n}${letter}${sup(count)}`).join(' ');
}

function configFor(z) {
  if (ANOMALIES[z]) {
    const { subshells, z: parsedZ } = parseConfiguration(ANOMALIES[z]);
    if (parsedZ !== z) throw new Error(`anomaly for Z=${z} accounts for ${parsedZ} electrons`);
    return { subshells, configuration: formatConfiguration(z, subshells) };
  }
  const subshells = aufbauSubshells(z);
  return { subshells, configuration: formatConfiguration(z, subshells) };
}

/**
 * Display grid coordinates. `col` 1..18 and `row` 1..10, where rows 9 and 10
 * are the detached lanthanide and actinide strips. `period` stays chemically
 * correct (6 and 7 for those two strips).
 */
function placement(z) {
  if (z === 1) return { col: 1, row: 1, period: 1 };
  if (z === 2) return { col: 18, row: 1, period: 1 };
  if (z <= 10) return { col: z <= 4 ? z - 2 : z + 8, row: 2, period: 2 };
  if (z <= 18) return { col: z <= 12 ? z - 10 : z, row: 3, period: 3 };
  if (z <= 36) return { col: z - 18, row: 4, period: 4 };
  if (z <= 54) return { col: z - 36, row: 5, period: 5 };
  if (z <= 56) return { col: z - 54, row: 6, period: 6 };
  if (z <= 71) return { col: z - 54, row: 9, period: 6 }; // lanthanides
  if (z <= 86) return { col: z - 68, row: 6, period: 6 };
  if (z <= 88) return { col: z - 86, row: 7, period: 7 };
  if (z <= 103) return { col: z - 86, row: 10, period: 7 }; // actinides
  return { col: z - 100, row: 7, period: 7 };
}

const elements = TABLE.map(([number, symbol, name, mass, category]) => {
  const { subshells, configuration } = configFor(number);
  const shells = subshellsToShells(subshells);
  const { col, row, period } = placement(number);
  return {
    number,
    symbol,
    name,
    mass,
    category,
    col,
    row,
    period,
    group: row <= 7 ? col : null, // f-block strips have no group
    protons: number,
    neutrons: Math.max(0, Math.round(mass) - number),
    shells,
    configuration,
    phase: GASES.includes(number) ? 'gas' : LIQUIDS.includes(number) ? 'liquid' : 'solid',
    diatomic: DIATOMIC.includes(number),
    crystal: CRYSTALS[number]
      ? { system: CRYSTALS[number][0], a: CRYSTALS[number][1], c: CRYSTALS[number][2] ?? null }
      : null,
  };
});

// --- sanity checks: bad data here is invisible in the render, so fail loudly ---
const problems = [];
for (const el of elements) {
  const total = el.shells.reduce((a, b) => a + b, 0);
  if (total !== el.number) problems.push(`${el.symbol}: shells sum ${total} != Z ${el.number}`);
  el.shells.forEach((count, i) => {
    const max = 2 * (i + 1) ** 2;
    if (count > max) problems.push(`${el.symbol}: shell ${i + 1} holds ${count} > ${max}`);
    if (count <= 0) problems.push(`${el.symbol}: shell ${i + 1} is empty`);
  });
  // Palladium is the one element whose outermost shell of its period is empty
  // ([Kr] 4d10), so it occupies period 5 with only 4 populated shells.
  const expectedShells = el.number === 46 ? 4 : el.period;
  if (el.shells.length !== expectedShells) {
    problems.push(`${el.symbol}: ${el.shells.length} shells but period ${el.period}`);
  }
}
const SYSTEMS = new Set(['fcc', 'bcc', 'hcp', 'diamond']);
for (const el of elements) {
  if (!el.crystal) continue;
  if (!SYSTEMS.has(el.crystal.system)) problems.push(`${el.symbol}: unknown crystal ${el.crystal.system}`);
  if (!(el.crystal.a > 1 && el.crystal.a < 8)) problems.push(`${el.symbol}: implausible lattice constant`);
  if ((el.crystal.system === 'hcp') !== (el.crystal.c !== null)) {
    problems.push(`${el.symbol}: c axis should be set for hcp only`);
  }
  if (el.phase !== 'solid') problems.push(`${el.symbol}: crystal data on a non-solid`);
}

const seen = new Set();
for (const el of elements) {
  const key = `${el.row}:${el.col}`;
  if (seen.has(key)) problems.push(`${el.symbol}: grid collision at ${key}`);
  seen.add(key);
}
if (elements.length !== 118) problems.push(`expected 118 elements, got ${elements.length}`);
if (problems.length) {
  console.error('Element data failed validation:\n  ' + problems.join('\n  '));
  process.exit(1);
}

mkdirSync(resolve(ROOT, 'src/data'), { recursive: true });
writeFileSync(resolve(ROOT, 'src/data/elements.json'), JSON.stringify(elements) + '\n');
console.log(`Wrote ${elements.length} elements to src/data/elements.json`);
