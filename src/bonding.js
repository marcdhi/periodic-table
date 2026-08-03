import {
  AdditiveBlending,
  CylinderGeometry,
  Group,
  Mesh,
  MeshBasicMaterial,
  Quaternion,
  SphereGeometry,
  Vector3,
} from 'three';

const APPROACH = 3.2; // seconds for the atoms to fly together
const TRANSFER_START = 3.5;
const TRANSFER_END = 5.8;
const BOND_FADE = 1.0; // seconds for covalent sticks to appear

const _a = new Vector3();
const _b = new Vector3();
const _axis = new Vector3();
const _perp = new Vector3();
const _perp2 = new Vector3();
const _mid = new Vector3();
const _quat = new Quaternion();
const UP = new Vector3(0, 1, 0);
const X_AXIS = new Vector3(1, 0, 0);
const easeInOut = (x) => (x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2);

/**
 * Hand-authored molecules. `at` is the atom's resting position in molecule space
 * (already centred); `from` is where it flies in from. Bonds are [i, j, order].
 */
export const MOLECULES = {
  nacl: {
    formula: 'NaCl',
    title: 'Sodium chloride',
    kind: 'Ionic bond',
    note: 'Sodium gives up its single 3s electron. Chlorine takes it, completing its outer shell — and the two are left as Na⁺ and Cl⁻, held together by their opposite charges.',
    atoms: [
      { z: 11, at: [-3.3, 0, 0], from: [-20, 5, 6] },
      { z: 17, at: [3.3, 0, 0], from: [20, -5, -6] },
    ],
    bonds: [],
    extent: [5.2, 2.0],
    transfer: { from: 0, to: 1, donorShells: [2, 8], acceptorShells: [2, 8, 8] },
  },
  h2o: {
    formula: 'H₂O',
    title: 'Water',
    kind: 'Covalent bonds',
    note: 'Oxygen shares an electron pair with each hydrogen. Two lone pairs on the oxygen push the bonds down to 104.5°, which is why water is bent — and why it is a solvent at all.',
    extent: [3.7, 2.7],
    atoms: [
      { z: 8, at: [0, -0.6, 0], from: [0, 16, -8] },
      { z: 1, at: [2.5, 1.35, 0], from: [-18, -6, 6] },
      { z: 1, at: [-2.5, 1.35, 0], from: [18, -6, 6] },
    ],
    bonds: [
      [0, 1, 1],
      [0, 2, 1],
    ],
  },
  co2: {
    formula: 'CO₂',
    title: 'Carbon dioxide',
    kind: 'Double bonds',
    note: 'Carbon shares two electron pairs with each oxygen. The two double bonds sit opposite one another, so the molecule is linear and its dipoles cancel exactly.',
    extent: [5.5, 1.7],
    atoms: [
      { z: 6, at: [0, 0, 0], from: [0, 18, 0] },
      { z: 8, at: [4.0, 0, 0], from: [20, -6, 5] },
      { z: 8, at: [-4.0, 0, 0], from: [-20, -6, -5] },
    ],
    bonds: [
      [0, 1, 2],
      [0, 2, 2],
    ],
  },
  ch4: {
    formula: 'CH₄',
    title: 'Methane',
    kind: 'Tetrahedral',
    note: "Four shared pairs repel each other equally, so the hydrogens sit at the corners of a tetrahedron, 109.5° apart. It is the same geometry behind every carbon chain in organic chemistry.",
    extent: [3.0, 3.0],
    // A tetrahedron reads from every side, so this one turns all the way round.
    spin: true,
    atoms: [
      { z: 6, at: [0, 0, 0], from: [0, 0, -24] },
      { z: 1, at: [1.85, 1.85, 1.85], from: [16, 14, 14] },
      { z: 1, at: [1.85, -1.85, -1.85], from: [16, -14, -14] },
      { z: 1, at: [-1.85, 1.85, -1.85], from: [-16, 14, -14] },
      { z: 1, at: [-1.85, -1.85, 1.85], from: [-16, -14, 14] },
    ],
    bonds: [
      [0, 1, 1],
      [0, 2, 1],
      [0, 3, 1],
      [0, 4, 1],
    ],
  },
};

function bondMesh() {
  const mesh = new Mesh(
    new CylinderGeometry(0.035, 0.035, 1, 8, 1, true),
    new MeshBasicMaterial({
      color: 0xbfe4ff,
      transparent: true,
      blending: AdditiveBlending,
      depthWrite: false,
    })
  );
  mesh.visible = false;
  return mesh;
}

function glowSphere(radius, color) {
  const mesh = new Mesh(
    new SphereGeometry(radius, 12, 10),
    new MeshBasicMaterial({
      color,
      transparent: true,
      blending: AdditiveBlending,
      depthWrite: false,
    })
  );
  mesh.visible = false;
  return mesh;
}

/**
 * Drives a short bonding sequence: the atoms fly in, an electron visibly moves
 * (ionic) or settles into shared pairs (covalent), the bonds lock in, and the
 * finished molecule turns slowly for the camera.
 */
export class BondingStage {
  constructor(field, elements) {
    this.field = field;
    this.elements = elements;
    this.group = new Group();
    this.molecule = null;
    this.atoms = [];
    this.t = 0;

    this.bondMeshes = Array.from({ length: 8 }, bondMesh);
    this.pairMeshes = Array.from({ length: 16 }, () => glowSphere(0.075, 0xdff1ff));
    this.transferMesh = glowSphere(0.17, 0xfff2b0);
    this.transferHalo = glowSphere(0.3, 0x6b5a1e);
    // A short trail makes the direction of travel obvious in a single frame.
    this.trailMeshes = Array.from({ length: 5 }, () => glowSphere(0.09, 0x554520));
    this.group.add(
      ...this.bondMeshes,
      ...this.pairMeshes,
      ...this.trailMeshes,
      this.transferHalo,
      this.transferMesh
    );
  }

  get active() {
    return this.molecule !== null;
  }

  start(key) {
    const molecule = MOLECULES[key];
    if (!molecule) return null;
    this.stop();
    this.molecule = molecule;
    this.key = key;
    this.t = 0;

    for (const atom of this.field.atoms) {
      if (atom.pooled) continue;
      atom.visible = false;
      atom.target.brightness = 0;
    }

    this.atoms = molecule.atoms.map((spec) => {
      const atom = this.field.acquire(this.elements[spec.z - 1]);
      atom.position.fromArray(spec.from);
      atom.target.position.fromArray(spec.from);
      atom.detail = 'focus';
      atom.expansion = atom.target.expansion = 1.15;
      atom.scale = atom.target.scale = 1;
      atom.brightness = atom.target.brightness = 1;
      atom.spin = 0.08;
      return atom;
    });
    return molecule;
  }

  stop() {
    if (!this.molecule) return;
    this.molecule = null;
    this.atoms = [];
    for (const mesh of this.bondMeshes) mesh.visible = false;
    for (const mesh of this.pairMeshes) mesh.visible = false;
    for (const mesh of this.trailMeshes) mesh.visible = false;
    this.transferMesh.visible = false;
    this.transferHalo.visible = false;
    this.field.releasePool();
  }

  update(dt) {
    if (!this.molecule) return;
    this.t += dt;
    const t = this.t;
    const molecule = this.molecule;
    const settled = Math.max(0, t - APPROACH);
    // Flat and linear molecules sway instead of turning, so they never present
    // themselves edge-on and lose the geometry the demo is there to show.
    const spin = molecule.spin ? settled * 0.22 : Math.sin(settled * 0.4) * 0.6;
    const tilt = Math.sin(t * 0.25) * 0.12;

    // Ions pull in tighter once the electron has actually changed hands.
    const contraction = molecule.transfer && t > TRANSFER_END ? 0.82 : 1;

    molecule.atoms.forEach((spec, i) => {
      const atom = this.atoms[i];
      _a.fromArray(spec.at).multiplyScalar(contraction);
      _a.applyAxisAngle(UP, spin);
      _a.applyAxisAngle(X_AXIS, tilt);
      if (t < APPROACH) {
        _b.fromArray(spec.from).lerp(_a, easeInOut(t / APPROACH));
        atom.target.position.copy(_b);
      } else {
        atom.target.position.copy(_a);
      }
    });

    if (molecule.transfer) this.updateTransfer(t);
    this.updateBonds(t);
  }

  /** The single moment the demo exists for: one electron leaving one atom for another. */
  updateTransfer(t) {
    const { from, to, donorShells, acceptorShells } = this.molecule.transfer;
    const donor = this.atoms[from];
    const acceptor = this.atoms[to];

    if (t < TRANSFER_START) {
      this.showTransfer(false);
      donor.shells = donor.el.shells;
      acceptor.shells = acceptor.el.shells;
      return;
    }

    // The donor loses the electron the instant it departs; the acceptor gains it on arrival.
    donor.shells = donorShells;
    acceptor.shells = t >= TRANSFER_END ? acceptorShells : acceptor.el.shells;

    if (t >= TRANSFER_END) {
      this.showTransfer(false);
      return;
    }

    // Cross the visible gap between the two outer shells rather than centre to
    // centre, so the electron is never lost inside either atom's rings.
    _axis.copy(acceptor.position).sub(donor.position).normalize();
    _a.copy(donor.position).addScaledVector(_axis, this.field.radiusOf(donor));
    _b.copy(acceptor.position).addScaledVector(_axis, -this.field.radiusOf(acceptor));

    const k = easeInOut((t - TRANSFER_START) / (TRANSFER_END - TRANSFER_START));
    const place = (mesh, at) => {
      _mid.copy(_a).lerp(_b, at);
      // Arc it above the axis so the jump reads as a hop, not a slide.
      _mid.y += Math.sin(at * Math.PI) * 1.1;
      mesh.position.copy(_mid);
      mesh.visible = true;
    };

    place(this.transferMesh, k);
    place(this.transferHalo, k);
    this.transferHalo.material.opacity = 0.45;
    this.transferMesh.scale.setScalar(1 + Math.sin(k * Math.PI) * 0.35);
    this.trailMeshes.forEach((mesh, i) => {
      const lag = k - (i + 1) * 0.05;
      if (lag <= 0) {
        mesh.visible = false;
        return;
      }
      place(mesh, lag);
      mesh.material.opacity = 0.7 - i * 0.13;
    });
  }

  showTransfer(visible) {
    this.transferMesh.visible = visible;
    this.transferHalo.visible = visible;
    for (const mesh of this.trailMeshes) mesh.visible = visible;
  }

  updateBonds(t) {
    const fade = Math.min(1, Math.max(0, (t - APPROACH) / BOND_FADE));
    let bondAt = 0;
    let pairAt = 0;

    for (const [i, j, order] of this.molecule.bonds) {
      const a = this.atoms[i].position;
      const b = this.atoms[j].position;
      _axis.copy(b).sub(a);
      const length = _axis.length();
      _mid.copy(a).add(b).multiplyScalar(0.5);
      _axis.normalize();
      _quat.setFromUnitVectors(UP, _axis);
      // Any vector off the bond axis works as the offset direction for a double bond.
      _perp.set(_axis.y, _axis.z, _axis.x).cross(_axis).normalize();

      for (let k = 0; k < order; k++) {
        const mesh = this.bondMeshes[bondAt++];
        if (!mesh) break;
        const offset = order === 1 ? 0 : (k - (order - 1) / 2) * 0.34;
        mesh.visible = fade > 0.01;
        mesh.position.copy(_mid).addScaledVector(_perp, offset);
        mesh.quaternion.copy(_quat);
        mesh.scale.set(1, Math.max(0.001, length * 0.62 * fade), 1);
        mesh.material.opacity = 0.5 * fade;
      }

      // Two shared electrons per bond order, circling the bond they belong to.
      for (let k = 0; k < order * 2; k++) {
        const mesh = this.pairMeshes[pairAt++];
        if (!mesh) break;
        const angle = t * 2.1 + (k / (order * 2)) * Math.PI * 2;
        const radius = 0.42;
        mesh.visible = fade > 0.01;
        mesh.position
          .copy(_mid)
          .addScaledVector(_perp, Math.cos(angle) * radius)
          .addScaledVector(_perp2.copy(_perp).cross(_axis), Math.sin(angle) * radius);
        mesh.material.opacity = fade;
      }
    }

    for (let i = bondAt; i < this.bondMeshes.length; i++) this.bondMeshes[i].visible = false;
    for (let i = pairAt; i < this.pairMeshes.length; i++) this.pairMeshes[i].visible = false;
  }
}

