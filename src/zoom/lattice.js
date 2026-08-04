import {
  AdditiveBlending,
  BufferGeometry,
  Color,
  CylinderGeometry,
  DynamicDrawUsage,
  Float32BufferAttribute,
  Group,
  InstancedBufferAttribute,
  InstancedMesh,
  LineBasicMaterial,
  LineSegments,
  Matrix4,
  MeshStandardMaterial,
  Quaternion,
  SphereGeometry,
  Vector3,
} from 'three';
import { lit } from './environment.js';

const _m = new Matrix4();
const _q = new Quaternion();
const _scale = new Vector3();
const _dir = new Vector3();
const _mid = new Vector3();
const _from = new Vector3();
const _to = new Vector3();
const UP = new Vector3(0, 1, 0);

/**
 * Fractional atom positions inside one unit cell, per crystal system. These are
 * the actual bases — face-centred cubic really does put an atom at the centre of
 * every face, and diamond really is two interpenetrating fcc lattices.
 */
const BASES = {
  fcc: [
    [0, 0, 0],
    [0.5, 0.5, 0],
    [0.5, 0, 0.5],
    [0, 0.5, 0.5],
  ],
  bcc: [
    [0, 0, 0],
    [0.5, 0.5, 0.5],
  ],
  diamond: [
    [0, 0, 0],
    [0.5, 0.5, 0],
    [0.5, 0, 0.5],
    [0, 0.5, 0.5],
    [0.25, 0.25, 0.25],
    [0.75, 0.75, 0.25],
    [0.75, 0.25, 0.75],
    [0.25, 0.75, 0.75],
  ],
  hcp: [
    [0, 0, 0],
    [1 / 3, 2 / 3, 0.5],
  ],
};

const SYSTEM_NAMES = {
  fcc: 'Face-centred cubic',
  bcc: 'Body-centred cubic',
  diamond: 'Diamond cubic',
  hcp: 'Hexagonal close-packed',
};

/** The three cell vectors, in ångström. Only hcp is non-orthogonal. */
function cellVectors(system, a, c) {
  if (system === 'hcp') {
    return [
      new Vector3(a, 0, 0),
      new Vector3(-a / 2, 0, (a * Math.sqrt(3)) / 2),
      new Vector3(0, c, 0),
    ];
  }
  return [new Vector3(a, 0, 0), new Vector3(0, a, 0), new Vector3(0, 0, a)];
}

/** Expands the basis over `repeat` cells in each direction. */
function buildPositions(system, vectors, repeat) {
  const basis = BASES[system] ?? BASES.fcc;
  const points = [];
  const seen = new Set();
  for (let i = 0; i <= repeat; i++) {
    for (let j = 0; j <= repeat; j++) {
      for (let k = 0; k <= repeat; k++) {
        for (const [fa, fb, fc] of basis) {
          const u = i + fa;
          const v = j + fb;
          const w = k + fc;
          // Keep the block a clean box: drop the basis atoms that spill past the edge.
          if (u > repeat + 1e-6 || v > repeat + 1e-6 || w > repeat + 1e-6) continue;
          const key = `${u.toFixed(3)},${v.toFixed(3)},${w.toFixed(3)}`;
          if (seen.has(key)) continue;
          seen.add(key);
          points.push(
            new Vector3()
              .addScaledVector(vectors[0], u)
              .addScaledVector(vectors[1], v)
              .addScaledVector(vectors[2], w)
          );
        }
      }
    }
  }
  return points;
}

function nearestNeighbourDistance(points) {
  let best = Infinity;
  const limit = Math.min(points.length, 60);
  for (let i = 0; i < limit; i++) {
    for (let j = 0; j < points.length; j++) {
      if (i === j) continue;
      const d = points[i].distanceToSquared(points[j]);
      if (d < best) best = d;
    }
  }
  return Math.sqrt(best);
}

function bondPairs(points, cutoff) {
  const pairs = [];
  const cutoffSq = cutoff * cutoff;
  for (let i = 0; i < points.length; i++) {
    for (let j = i + 1; j < points.length; j++) {
      if (points[i].distanceToSquared(points[j]) <= cutoffSq) pairs.push([i, j]);
    }
  }
  return pairs;
}

/** Wireframe edges of a single cell, so the repeating unit is legible. */
function cellOutline(vectors, color) {
  const corners = [];
  for (let i = 0; i < 8; i++) {
    corners.push(
      new Vector3()
        .addScaledVector(vectors[0], i & 1)
        .addScaledVector(vectors[1], (i >> 1) & 1)
        .addScaledVector(vectors[2], (i >> 2) & 1)
    );
  }
  const edges = [
    [0, 1], [2, 3], [4, 5], [6, 7],
    [0, 2], [1, 3], [4, 6], [5, 7],
    [0, 4], [1, 5], [2, 6], [3, 7],
  ];
  const vertices = [];
  for (const [a, b] of edges) vertices.push(...corners[a].toArray(), ...corners[b].toArray());
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(vertices, 3));
  return new LineSegments(
    geometry,
    new LineBasicMaterial({ color, transparent: true, opacity: 0.75, blending: AdditiveBlending, depthWrite: false })
  );
}

function instancedSpheres(count, color, radius) {
  const mesh = new InstancedMesh(
    new SphereGeometry(radius, 20, 14),
    lit(new MeshStandardMaterial({ color, metalness: 0.65, roughness: 0.3 })),
    count
  );
  mesh.instanceMatrix.setUsage(DynamicDrawUsage);
  mesh.frustumCulled = false;
  return mesh;
}

function placeBond(mesh, index, from, to, thickness) {
  _dir.copy(to).sub(from);
  const length = _dir.length();
  _mid.copy(from).add(to).multiplyScalar(0.5);
  _q.setFromUnitVectors(UP, _dir.normalize());
  _m.compose(_mid, _q, _scale.set(thickness, length, thickness));
  mesh.setMatrixAt(index, _m);
}

/**
 * A block of the element's real crystal structure, in ball-and-stick, with one
 * unit cell outlined. Elements with no measured entry in the dataset get a
 * representative close-packed cell, and the caption says so.
 */
export function buildCrystal(el, spec) {
  const measured = el.crystal;
  const system = measured?.system ?? 'fcc';
  const a = measured?.a ?? 4.0;
  const c = measured?.c ?? null;
  const repeat = system === 'diamond' ? 1 : 2;

  const vectors = cellVectors(system, a, c ?? a * 1.633);
  const points = buildPositions(system, vectors, repeat);
  const neighbour = nearestNeighbourDistance(points);

  // Centre the block on the origin and normalise it to a predictable size.
  const centre = points.reduce((sum, p) => sum.add(p), new Vector3()).divideScalar(points.length);
  for (const point of points) point.sub(centre);
  const extent = Math.max(...points.map((p) => p.length()));
  const norm = 1.1 / extent;

  const group = new Group();
  const color = new Color(spec.color);
  const atoms = instancedSpheres(points.length, color, neighbour * 0.26 * norm);
  points.forEach((point, i) => {
    _m.compose(point.clone().multiplyScalar(norm), _q.identity(), _scale.setScalar(1));
    atoms.setMatrixAt(i, _m);
  });
  group.add(atoms);

  const pairs = bondPairs(points, neighbour * 1.06);
  if (pairs.length) {
    const bonds = new InstancedMesh(
      new CylinderGeometry(1, 1, 1, 8),
      lit(
        new MeshStandardMaterial({
          color: color.clone().multiplyScalar(0.55),
          metalness: 0.5,
          roughness: 0.45,
        })
      ),
      pairs.length
    );
    bonds.frustumCulled = false;
    pairs.forEach(([i, j], index) => {
      placeBond(
        bonds,
        index,
        points[i].clone().multiplyScalar(norm),
        points[j].clone().multiplyScalar(norm),
        neighbour * 0.055 * norm
      );
    });
    group.add(bonds);
  }

  const outline = cellOutline(
    vectors.map((v) => v.clone().multiplyScalar(norm)),
    0x9fd8ff
  );
  outline.position.copy(centre).multiplyScalar(-norm);
  group.add(outline);

  const name = SYSTEM_NAMES[system] ?? 'Close-packed';
  return {
    group,
    caption: measured
      ? `${name} · a = ${a} Å${c ? ` · c = ${c} Å` : ''}`
      : `${name} — representative cell; no measured structure in this dataset`,
    detail: measured
      ? `${points.length} atoms shown. Nearest neighbours sit ${neighbour.toFixed(2)} Å apart.`
      : `Shown at a = ${a} Å for scale.`,
    scale: neighbour * 1e-10,
  };
}

/**
 * A gas has no lattice — it has molecules with a lot of room. Diatomic elements
 * pair up; noble gases drift as single atoms.
 */
export function buildGas(el, spec) {
  const group = new Group();
  const count = el.diatomic ? 16 : 22;
  const perMolecule = el.diatomic ? 2 : 1;
  const radius = 0.13;
  const color = new Color(spec.glow ?? spec.fill ?? spec.color);

  const atoms = instancedSpheres(count * perMolecule, color, radius);
  atoms.material.emissive = color.clone().multiplyScalar(0.45);
  group.add(atoms);

  let bonds = null;
  if (el.diatomic) {
    bonds = new InstancedMesh(
      new CylinderGeometry(1, 1, 1, 8),
      new MeshStandardMaterial({ color, emissive: color.clone().multiplyScalar(0.3), roughness: 0.5 }),
      count
    );
    bonds.frustumCulled = false;
    group.add(bonds);
  }

  const bound = 1.15;
  const molecules = Array.from({ length: count }, () => ({
    position: new Vector3().randomDirection().multiplyScalar(Math.random() * bound),
    velocity: new Vector3().randomDirection().multiplyScalar(0.25 + Math.random() * 0.35),
    axis: new Vector3().randomDirection(),
    spin: (Math.random() - 0.5) * 2.5,
    angle: Math.random() * Math.PI * 2,
  }));

  function update(dt) {
    molecules.forEach((molecule, i) => {
      molecule.position.addScaledVector(molecule.velocity, dt);
      molecule.angle += molecule.spin * dt;
      // Elastic walls: the point is constant motion, not accurate kinetics.
      for (const axis of ['x', 'y', 'z']) {
        if (Math.abs(molecule.position[axis]) > bound) {
          molecule.position[axis] = Math.sign(molecule.position[axis]) * bound;
          molecule.velocity[axis] *= -1;
        }
      }
      if (!el.diatomic) {
        _m.compose(molecule.position, _q.identity(), _scale.setScalar(1));
        atoms.setMatrixAt(i, _m);
        return;
      }
      _dir
        .copy(molecule.axis)
        .applyAxisAngle(UP, molecule.angle)
        .normalize()
        .multiplyScalar(0.17);
      _from.copy(molecule.position).sub(_dir);
      _to.copy(molecule.position).add(_dir);
      _m.compose(_from, _q.identity(), _scale.setScalar(1));
      atoms.setMatrixAt(i * 2, _m);
      _m.compose(_to, _q.identity(), _scale.setScalar(1));
      atoms.setMatrixAt(i * 2 + 1, _m);
      placeBond(bonds, i, _from, _to, 0.05);
    });
    atoms.instanceMatrix.needsUpdate = true;
    if (bonds) bonds.instanceMatrix.needsUpdate = true;
  }

  update(0);
  return {
    group,
    update,
    caption: el.diatomic ? `Free ${el.symbol}₂ molecules — no lattice` : 'Free atoms — no lattice',
    detail: el.diatomic
      ? `${el.name} is a gas at room temperature: its molecules are far apart and never stop moving.`
      : `A noble gas does not even pair up. Single ${el.symbol} atoms, moving freely.`,
    scale: 3e-10,
  };
}

/** A liquid: dense as a solid, but with no repeating order at all. */
export function buildLiquid(el, spec) {
  const group = new Group();
  const count = 90;
  const color = new Color(spec.fill ?? spec.color);
  const atoms = instancedSpheres(count, color, 0.13);
  atoms.material.metalness = 0.95;
  atoms.material.roughness = 0.15;
  group.add(atoms);

  const particles = Array.from({ length: count }, () => ({
    home: new Vector3().randomDirection().multiplyScalar(Math.pow(Math.random(), 1 / 3) * 1.05),
    phase: Math.random() * Math.PI * 2,
    rate: 0.5 + Math.random(),
  }));

  let time = 0;
  function update(dt) {
    time += dt;
    particles.forEach((particle, i) => {
      // Jostling in place: close-packed but disordered, which is the whole point.
      _mid
        .copy(particle.home)
        .addScalar(Math.sin(time * particle.rate + particle.phase) * 0.035);
      _m.compose(_mid, _q.identity(), _scale.setScalar(1));
      atoms.setMatrixAt(i, _m);
    });
    atoms.instanceMatrix.needsUpdate = true;
  }

  update(0);
  return {
    group,
    update,
    caption: 'Dense, but disordered — a liquid',
    detail: `${el.name} is liquid at room temperature: its atoms touch, but they never settle into a lattice.`,
    scale: 3e-10,
  };
}

export function buildStructure(el, spec) {
  if (el.phase === 'gas') return buildGas(el, spec);
  if (el.phase === 'liquid') return buildLiquid(el, spec);
  return buildCrystal(el, spec);
}
