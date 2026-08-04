import { DoubleSide, Group, MeshStandardMaterial, PlaneGeometry, Mesh } from 'three';
import { materialFor } from '../data/materials.js';
import { nucleusRadius, shellRadius } from '../layout.js';
import { buildObject, disposeObject } from './objects.js';
import { buildStructure } from './lattice.js';
import { sharedBrushedMetal, sharedGrainStructure } from './textures.js';
import { lit } from './environment.js';

/** How much closer each notch of the ladder takes you. */
export const ZOOM_PER_STAGE = 9;

/** Radius every stage is built to, so one notch always frames the next thing. */
const STAGE_RADIUS = 1.1;

/**
 * Fades a stage in as it grows from a speck, holds it, then fades it out as it
 * swells past the camera. `d` is the distance from the stage's own notch.
 */
function fade(d) {
  if (d <= -1.05 || d >= 0.9) return 0;
  if (d < -0.55) return (d + 1.05) / 0.5;
  // Asymmetric on purpose: the stage you are leaving swells past the camera and
  // would otherwise smear across the one you are arriving at, so it goes early.
  if (d > 0.2) return (0.9 - d) / 0.7;
  return 1;
}

function surfacePatch(spec, maps, { repeat = 3, tint = null, metalness, roughness } = {}) {
  for (const map of Object.values(maps)) map.repeat.set(repeat, repeat);
  const material = new MeshStandardMaterial({
    color: tint ?? spec.color,
    metalness: metalness ?? spec.metalness ?? 0.9,
    roughness: roughness ?? spec.roughness ?? 0.4,
    roughnessMap: maps.roughnessMap,
    normalMap: maps.normalMap,
    side: DoubleSide,
  });
  material.normalScale.set(1.1, 1.1);
  lit(material);
  const mesh = new Mesh(new PlaneGeometry(2.9, 2.9, 1, 1), material);
  mesh.rotation.set(-0.5, 0.28, 0.12);
  const group = new Group();
  group.add(mesh);
  return group;
}

/**
 * The scale ladder for one element: a real object you could hold, then its
 * surface, its grain structure, its crystal lattice, one atom, and finally the
 * nucleus — about thirteen orders of magnitude, as one continuous zoom.
 *
 * Stages that own geometry build it here; the atom and nucleus notches instead
 * drive the existing AtomField, so the end of the journey is literally the same
 * renderer as the periodic table's focus view.
 */
export class ZoomJourney {
  constructor(field) {
    this.field = field;
    this.group = new Group();
    this.stages = [];
    this.el = null;
    this.atom = null;
    this.depth = 0;
    this.target = 0;
    this.autoDive = false;
  }

  get active() {
    return this.el !== null;
  }

  get maxDepth() {
    return this.stages.length - 1;
  }

  /** The notch nearest the current depth, for captioning. */
  get current() {
    return this.stages[Math.max(0, Math.min(this.maxDepth, Math.round(this.depth)))];
  }

  /** Real-world size at the current depth, log-interpolated between notches. */
  get scale() {
    const d = Math.max(0, Math.min(this.maxDepth, this.depth));
    const low = this.stages[Math.floor(d)];
    const high = this.stages[Math.min(this.maxDepth, Math.ceil(d))];
    const t = d - Math.floor(d);
    return Math.exp(Math.log(low.scale) * (1 - t) + Math.log(high.scale) * t);
  }

  open(el) {
    this.close();
    this.el = el;
    const spec = materialFor(el);
    this.spec = spec;

    const object = buildObject(spec);
    const structure = buildStructure(el, spec);
    // The metallic radius really is half the nearest-neighbour distance.
    const atomRadius = structure.scale ? structure.scale / 2 : 1.4e-10;
    const nucleons = el.protons + el.neutrons;
    const nuclearRadius = 1.2e-15 * Math.cbrt(nucleons);

    const stages = [
      {
        key: 'object',
        title: spec.known ? 'Where you meet it' : 'The element itself',
        caption: spec.use ?? `A cast piece of pure ${el.name.toLowerCase()}`,
        detail: spec.known
          ? null
          : 'No everyday object in this dataset — shown as the raw element.',
        scale: 0.1,
        group: object,
      },
    ];

    if (el.phase !== 'gas') {
      stages.push({
        key: 'surface',
        title: 'The surface',
        caption: 'Machining marks and scratches',
        detail: 'What looks smooth in the hand is cut and dragged at this scale.',
        scale: 2e-4,
        group: surfacePatch(spec, sharedBrushedMetal(), { repeat: 3 }),
      });
    }

    if (el.phase === 'solid') {
      stages.push({
        key: 'grains',
        title: 'Grain structure',
        caption: 'Crystal grains, each one pointing a different way',
        detail:
          'A metal is not one crystal but millions of them, fused along the boundaries you can see here.',
        scale: 2e-5,
        group: surfacePatch(spec, sharedGrainStructure(), {
          repeat: 1,
          metalness: 0.75,
          roughness: 0.5,
        }),
      });
    }

    stages.push({
      key: 'structure',
      title: el.phase === 'solid' ? 'The lattice' : el.phase === 'gas' ? 'Free molecules' : 'The liquid',
      caption: structure.caption,
      detail: structure.detail,
      scale: structure.scale,
      group: structure.group,
      update: structure.update ?? null,
    });

    stages.push({
      key: 'atom',
      title: 'One atom',
      caption: `${el.protons} protons, ${el.neutrons} neutrons, ${el.number} electrons`,
      detail: `Shells: ${el.shells.join(' · ')}`,
      scale: atomRadius,
      atom: true,
    });

    // The nucleus is ~1/60,000 of the atom, so getting to it honestly takes
    // several more notches of nothing at all. That emptiness is the point.
    const VOIDS = [
      {
        title: 'Past the electrons',
        caption: 'The outermost shell is already behind you',
        detail: 'From here on there is nothing to see, and that is the finding.',
      },
      {
        title: 'Empty space',
        caption: 'Nothing. Still nothing.',
        detail: `An atom of ${el.name.toLowerCase()} is, by volume, essentially vacuum.`,
      },
      {
        title: 'Almost there',
        caption: 'A speck ahead — that is all the mass',
        detail: 'The nucleus holds over 99.9% of the atom in a rounding error of its width.',
      },
    ];
    const steps = VOIDS.length + 1;
    VOIDS.forEach((voidStage, i) => {
      stages.push({
        ...voidStage,
        key: `void${i}`,
        // Geometric steps, so the readout falls at a steady rate per notch.
        scale: atomRadius * Math.pow(nuclearRadius / atomRadius, (i + 1) / steps),
        atom: true,
      });
    });

    stages.push({
      key: 'nucleus',
      title: 'The nucleus',
      caption: `${nucleons} nucleons in a ball ${(nuclearRadius * 1e15).toFixed(1)} fm across`,
      detail: `Every proton and neutron in ${el.name}, across ${((nuclearRadius / atomRadius) * 100).toExponential(1)}% of the atom's width.`,
      scale: nuclearRadius,
      atom: true,
    });

    for (const stage of stages) {
      if (!stage.group) continue;
      stage.materials = [];
      stage.group.traverse((node) => {
        if (node.material) stage.materials.push(node.material);
      });
      this.group.add(stage.group);
    }

    this.stages = stages;
    this.atomIndex = stages.findIndex((stage) => stage.atom);

    // The atom notch borrows a pool slot, so the shells and nucleus are drawn by
    // exactly the same renderer as the periodic table's focus view.
    this.atom = this.field.acquire(el);
    this.atom.detail = 'focus';
    this.atom.expansion = this.atom.target.expansion = 1;
    this.atom.spin = 0.1;
    this.atom.showLabel = false;
    this.atom.position.set(0, 0, 0);
    this.atom.target.position.set(0, 0, 0);
    // Two anchors: the shells frame the view at the atom notch, and the nucleus
    // frames it at the nucleus notch. In between, the atom's scale is interpolated
    // in log space — which is exactly what falling through empty space looks like.
    this.atomBaseScale = STAGE_RADIUS / shellRadius(el.shells.length, 1);
    this.atom.nucleusScale =
      (shellRadius(el.shells.length, 1) * (nuclearRadius / atomRadius)) / nucleusRadius(nucleons);
    this.nucleusIndex = stages.length - 1;
    this.nucleusBaseScale = STAGE_RADIUS / (nucleusRadius(nucleons) * this.atom.nucleusScale);

    this.depth = -0.75; // start just before the object, so it rushes in
    this.target = 0;
    this.autoDive = false;
    this.update(0);
    return this.stages;
  }

  close() {
    if (!this.el) return;
    for (const stage of this.stages) {
      if (!stage.group) continue;
      this.group.remove(stage.group);
      disposeObject(stage.group);
    }
    this.stages = [];
    this.el = null;
    this.atom = null;
    this.field.releasePool();
  }

  /** Scroll, pinch and the buttons all land here. */
  nudge(delta) {
    this.autoDive = false;
    this.setDepth(this.target + delta);
  }

  setDepth(depth) {
    this.target = Math.max(0, Math.min(this.maxDepth, depth));
  }

  /** Snaps to the nearest notch, so a stage can be read without hunting. */
  settle(direction) {
    this.autoDive = false;
    this.setDepth(Math.round(this.target) + direction);
  }

  update(dt) {
    if (!this.el) return;
    if (this.autoDive) {
      this.target = Math.min(this.maxDepth, this.target + dt * 0.42);
      if (this.target >= this.maxDepth) this.autoDive = false;
    }
    this.depth += (this.target - this.depth) * (1 - Math.exp(-dt * 5));

    this.stages.forEach((stage, i) => {
      const distance = this.depth - i;
      const opacity = fade(distance);
      if (stage.atom) return;
      const visible = opacity > 0.012;
      stage.group.visible = visible;
      if (!visible) return;
      stage.group.scale.setScalar(Math.pow(ZOOM_PER_STAGE, distance));
      for (const material of stage.materials) {
        material.transparent = opacity < 0.995;
        material.opacity = opacity;
        material.depthWrite = opacity > 0.995;
      }
      if (stage.update) stage.update(dt);
    });

    // The atom spans every notch from its own down to the nucleus, as one object
    // that never stops growing — which is what makes the fall feel continuous.
    const distance = this.depth - this.atomIndex;
    const opacity = distance < 0 ? fade(distance) : 1;
    this.atom.visible = opacity > 0.012;
    const span = this.nucleusIndex - this.atomIndex;
    const t = Math.min(1, Math.max(0, distance / span));
    const logScale =
      Math.log(this.atomBaseScale) * (1 - t) + Math.log(this.nucleusBaseScale) * t;
    // Past the nucleus notch it simply keeps going at the ladder's usual rate.
    const overshoot = Math.max(0, distance - span);
    this.atom.scale = this.atom.target.scale =
      Math.exp(logScale) * Math.pow(ZOOM_PER_STAGE, overshoot) *
      (distance < 0 ? Math.pow(ZOOM_PER_STAGE, distance) : 1);
    this.atom.brightness = this.atom.target.brightness = opacity * 1.15;
  }
}

/** Formats a length in metres the way a scientist would say it out loud. */
export function formatScale(metres) {
  const units = [
    [1, 'm'],
    [1e-2, 'cm'],
    [1e-3, 'mm'],
    [1e-6, 'µm'],
    [1e-9, 'nm'],
    [1e-12, 'pm'],
    [1e-15, 'fm'],
  ];
  for (const [size, unit] of units) {
    if (metres >= size * 0.999) {
      const value = metres / size;
      return `${value < 10 ? value.toFixed(1) : Math.round(value)} ${unit}`;
    }
  }
  return `${(metres / 1e-15).toFixed(2)} fm`;
}
