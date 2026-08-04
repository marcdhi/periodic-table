import {
  AdditiveBlending,
  Color,
  DynamicDrawUsage,
  Euler,
  Group,
  InstancedBufferAttribute,
  InstancedMesh,
  Matrix4,
  MeshBasicMaterial,
  MeshStandardMaterial,
  Quaternion,
  Sphere,
  SphereGeometry,
  TorusGeometry,
  Vector3,
} from 'three';
import { ATOM, NEUTRON_COLOR, PROTON_COLOR, categoryColor } from './config.js';
import { gridPosition, nucleonOffset, nucleusRadius, shellRadius } from './layout.js';

const TAU = Math.PI * 2;
const WHITE = new Color(0xffffff);

/** Spare atom slots so a molecule can show several copies of one element (CH₄ needs four H). */
const POOL_SIZE = 6;

// Scratch objects — allocating inside the per-frame loops would trash the GC.
const _m = new Matrix4();
const _pos = new Vector3();
const _scale = new Vector3();
const _quat = new Quaternion();
const _euler = new Euler();
const _offset = new Vector3();
const _color = new Color();
const _sphere = new Sphere();

/**
 * Tilt for shell `n`. The pitch and yaw stay well inside a quarter turn so no ring
 * is ever seen exactly edge-on — each one reads as its own ellipse from the front.
 */
function ringOrientation(n, phase, spin, out) {
  return out.set(
    0.6 * Math.sin(n * 1.7 + phase * TAU),
    0.6 * Math.cos(n * 2.3 + phase * TAU) + spin,
    n * 0.4 + phase * TAU
  );
}

/** Makes a MeshStandardMaterial glow in its per-instance colour rather than one fixed emissive. */
function tintEmissiveByInstance(material) {
  material.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace(
      'vec3 totalEmissiveRadiance = emissive;',
      [
        '#if defined( USE_COLOR ) || defined( USE_INSTANCING_COLOR )',
        '  vec3 totalEmissiveRadiance = emissive * vColor;',
        '#else',
        '  vec3 totalEmissiveRadiance = emissive;',
        '#endif',
      ].join('\n')
    );
  };
  return material;
}

function instanced(geometry, material, capacity) {
  const mesh = new InstancedMesh(geometry, material, capacity);
  mesh.instanceMatrix.setUsage(DynamicDrawUsage);
  const colors = new InstancedBufferAttribute(new Float32Array(capacity * 3), 3);
  colors.setUsage(DynamicDrawUsage);
  mesh.instanceColor = colors;
  mesh.frustumCulled = false;
  return mesh;
}

function makeAtom(el, index, pooled) {
  return {
    el,
    index,
    pooled,
    home: pooled ? new Vector3() : gridPosition(el),
    position: pooled ? new Vector3() : gridPosition(el),
    color: pooled ? new Color(0xffffff) : categoryColor(el.category).clone(),
    shells: el ? el.shells : [],
    scale: 1,
    expansion: 1,
    brightness: 1,
    visible: !pooled,
    detail: 'grid',
    showLabel: true,
    // Multiplier on the drawn nuclear radius. The wall exaggerates it so the
    // nucleus is visible at all; the zoom journey sets it to the true ratio.
    nucleusScale: 1,
    spin: 0, // rad/s of shell precession, used when focused
    phase: el ? (el.number * 0.618) % 1 : 0,
    target: {
      position: pooled ? new Vector3() : gridPosition(el),
      scale: 1,
      expansion: 1,
      brightness: 1,
    },
  };
}

/**
 * Every atom in the table is drawn by three InstancedMeshes — nucleons, shell
 * rings and orbiting electrons — so the whole 118-element wall costs three draw
 * calls. Per-atom state (position, shell expansion, dimming) lives in plain
 * objects that `update` flattens into the instance buffers each frame, easing
 * each value toward its target so every state change animates for free.
 */
export class AtomField {
  constructor(elements) {
    this.group = new Group();
    this.time = 0;
    this.elements = elements;
    // Dimmed as a whole while the printed tiles are showing.
    this.globalBrightness = 1;

    this.atoms = elements.map((el, i) => makeAtom(el, i, false));
    this.pool = [];
    for (let i = 0; i < POOL_SIZE; i++) {
      const atom = makeAtom(null, elements.length + i, true);
      this.pool.push(atom);
      this.atoms.push(atom);
    }

    // Capacity: every element at grid detail, plus headroom for atoms shown in
    // full detail (one focused element, or a molecule's worth of pool atoms).
    const detailed = 1 + POOL_SIZE;
    let nucleonCap = detailed * ATOM.focusNucleons;
    let electronCap = detailed * 130;
    let ringCap = detailed * 7;
    for (const el of elements) {
      nucleonCap += Math.min(el.protons + el.neutrons, ATOM.gridNucleons);
      for (const count of el.shells) {
        electronCap += Math.min(count, ATOM.gridElectronsPerShell);
        ringCap += 1;
      }
    }

    this.nucleons = instanced(
      new SphereGeometry(1, 10, 8),
      tintEmissiveByInstance(
        new MeshStandardMaterial({
          roughness: 0.4,
          metalness: 0.05,
          emissive: 0xffffff,
          emissiveIntensity: 0.42,
        })
      ),
      nucleonCap
    );

    this.rings = instanced(
      new TorusGeometry(1, ATOM.ringTube, 6, 64),
      new MeshBasicMaterial({
        transparent: true,
        opacity: 0.9,
        blending: AdditiveBlending,
        depthWrite: false,
      }),
      ringCap
    );
    this.rings.renderOrder = 1;

    this.electrons = instanced(
      new SphereGeometry(1, 8, 6),
      new MeshBasicMaterial({ blending: AdditiveBlending, depthWrite: false, transparent: true }),
      electronCap
    );
    this.electrons.renderOrder = 2;

    this.group.add(this.nucleons, this.rings, this.electrons);
  }

  atomOf(number) {
    return this.atoms[number - 1];
  }

  /** Binds a spare slot to an element so molecules can show duplicates of it. */
  acquire(el) {
    const atom = this.pool.find((a) => !a.visible);
    if (!atom) throw new Error('atom pool exhausted');
    atom.el = el;
    atom.shells = el.shells;
    atom.color.copy(categoryColor(el.category));
    atom.phase = (el.number * 0.618) % 1;
    atom.visible = true;
    atom.detail = 'focus';
    atom.brightness = atom.target.brightness = 1;
    atom.scale = atom.target.scale = 1;
    atom.expansion = atom.target.expansion = 1;
    atom.nucleusScale = 1;
    return atom;
  }

  releasePool() {
    for (const atom of this.pool) {
      atom.visible = false;
      atom.el = null;
      atom.shells = [];
    }
  }

  /** Returns every element to its place in the wall, at full brightness. */
  resetToGrid() {
    this.releasePool();
    for (const atom of this.atoms) {
      if (atom.pooled) continue;
      atom.visible = true;
      atom.detail = 'grid';
      atom.showLabel = true;
      atom.shells = atom.el.shells;
      atom.spin = 0;
      atom.target.position.copy(atom.home);
      atom.target.scale = 1;
      atom.target.expansion = 1;
      atom.target.brightness = 1;
    }
  }

  /** Radius the atom currently occupies on screen, used for picking and label placement. */
  radiusOf(atom) {
    return shellRadius(Math.max(1, atom.shells.length), atom.expansion) * atom.scale;
  }

  /** World position of a point at `angle` on shell `n` (1-based) of an atom. */
  shellPoint(atom, n, angle, out) {
    const r = shellRadius(n, atom.expansion) * atom.scale;
    ringOrientation(n, atom.phase, atom.spin * this.time, _euler);
    _quat.setFromEuler(_euler);
    return out
      .set(Math.cos(angle) * r, Math.sin(angle) * r, 0)
      .applyQuaternion(_quat)
      .add(atom.position);
  }

  /** Nearest atom hit by the ray, or null. */
  pick(raycaster) {
    let best = null;
    let bestDist = Infinity;
    for (const atom of this.atoms) {
      if (!atom.visible || atom.brightness < 0.05) continue;
      _sphere.set(atom.position, Math.max(1.6, this.radiusOf(atom)));
      if (!raycaster.ray.intersectsSphere(_sphere)) continue;
      const dist = raycaster.ray.origin.distanceToSquared(atom.position);
      if (dist < bestDist) {
        bestDist = dist;
        best = atom;
      }
    }
    return best;
  }

  update(dt) {
    this.time += dt;
    const t = this.time;
    const ease = 1 - Math.exp(-dt * 4.5);

    let nucleonAt = 0;
    let ringAt = 0;
    let electronAt = 0;
    const nucleonMatrix = this.nucleons.instanceMatrix.array;
    const nucleonColor = this.nucleons.instanceColor.array;
    const ringMatrix = this.rings.instanceMatrix.array;
    const ringColor = this.rings.instanceColor.array;
    const electronMatrix = this.electrons.instanceMatrix.array;
    const electronColor = this.electrons.instanceColor.array;

    for (const atom of this.atoms) {
      if (!atom.el) continue;
      atom.position.lerp(atom.target.position, ease);
      atom.scale += (atom.target.scale - atom.scale) * ease;
      atom.expansion += (atom.target.expansion - atom.expansion) * ease;
      atom.brightness += (atom.target.brightness - atom.brightness) * ease;
      if (!atom.visible || atom.brightness * this.globalBrightness <= 0.015) continue;

      const focused = atom.detail === 'focus';
      const bright = atom.brightness * this.globalBrightness;

      // --- nucleus: a packed cluster of protons and neutrons ---
      const protons = atom.el.protons;
      const nucleons = protons + atom.el.neutrons;
      const shown = Math.min(nucleons, focused ? ATOM.focusNucleons : ATOM.gridNucleons);
      const shownProtons = Math.max(1, Math.round((shown * protons) / nucleons));
      // Grow the nucleus along with the shells, so an inspected atom shows a
      // legible cluster of nucleons rather than a dot at the centre of a big ring.
      const radius =
        nucleusRadius(nucleons) * atom.scale * atom.nucleusScale * (1 + (atom.expansion - 1) * 0.9);
      const pulse = 1 + Math.sin(t * 2.1 + atom.phase * TAU) * 0.06;
      // Fewer particles standing in for more nucleons ⇒ draw each one bigger.
      const nucleonScale = (radius / Math.cbrt(shown)) * 0.95 * pulse;

      for (let i = 0; i < shown; i++) {
        nucleonOffset(i, shown, radius, _offset);
        _pos.copy(atom.position).add(_offset);
        _m.compose(_pos, _quat.identity(), _scale.setScalar(nucleonScale));
        _m.toArray(nucleonMatrix, nucleonAt * 16);
        _color.copy(i < shownProtons ? PROTON_COLOR : NEUTRON_COLOR).multiplyScalar(bright);
        _color.toArray(nucleonColor, nucleonAt * 3);
        nucleonAt++;
      }

      // --- shells: a tilted ring per principal shell, with electrons riding it ---
      const shells = atom.shells;
      for (let s = 0; s < shells.length; s++) {
        const n = s + 1;
        const r = shellRadius(n, atom.expansion) * atom.scale;
        ringOrientation(n, atom.phase, atom.spin * t, _euler);
        _quat.setFromEuler(_euler);

        _m.compose(atom.position, _quat, _scale.setScalar(r));
        _m.toArray(ringMatrix, ringAt * 16);
        _color.copy(atom.color).multiplyScalar(bright * (focused ? 0.95 : 0.6));
        _color.toArray(ringColor, ringAt * 3);
        ringAt++;

        const total = shells[s];
        if (total <= 0) continue;
        const count = focused ? total : Math.min(total, ATOM.gridElectronsPerShell);
        // Outer shells sweep more slowly, as they do in a Bohr picture.
        const speed = ATOM.baseOrbitSpeed / Math.pow(n, 1.4);
        const size = 0.05 * atom.scale * (focused ? 1.2 : 1);
        _color.copy(atom.color).lerp(WHITE, 0.55).multiplyScalar(bright * 1.7);
        for (let e = 0; e < count; e++) {
          const angle = t * speed + (e / count) * TAU + atom.phase * TAU;
          _offset.set(Math.cos(angle) * r, Math.sin(angle) * r, 0).applyQuaternion(_quat);
          _pos.copy(atom.position).add(_offset);
          _m.compose(_pos, _quat, _scale.setScalar(size));
          _m.toArray(electronMatrix, electronAt * 16);
          _color.toArray(electronColor, electronAt * 3);
          electronAt++;
        }
      }
    }

    this.nucleons.count = nucleonAt;
    this.rings.count = ringAt;
    this.electrons.count = electronAt;
    for (const mesh of [this.nucleons, this.rings, this.electrons]) {
      mesh.instanceMatrix.needsUpdate = true;
      mesh.instanceColor.needsUpdate = true;
    }
  }
}
