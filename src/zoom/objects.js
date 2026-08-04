import {
  AdditiveBlending,
  BoxGeometry,
  CatmullRomCurve3,
  CylinderGeometry,
  DoubleSide,
  ExtrudeGeometry,
  Group,
  InstancedMesh,
  LatheGeometry,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  MeshPhysicalMaterial,
  MeshStandardMaterial,
  Quaternion,
  Shape,
  SphereGeometry,
  TorusGeometry,
  TubeGeometry,
  Vector2,
  Vector3,
} from 'three';
import { sharedBrushedMetal } from './textures.js';
import { lit } from './environment.js';

/**
 * Real objects, generated. Each builder returns a Group that fits inside a unit
 * sphere of radius ~1 so the zoom ladder can treat them interchangeably. Nothing
 * here loads a file: it is all lathes, extrusions and swept tubes.
 */

const _m = new Matrix4();
const _v = new Vector3();
const _q = new Quaternion();

function lathePoints(pairs) {
  return pairs.map(([x, y]) => new Vector2(x, y));
}

function solidMaterial(spec, { brushed = true, flat = false } = {}) {
  const material = new MeshStandardMaterial({
    color: spec.color,
    metalness: spec.metalness ?? 0.9,
    roughness: spec.roughness ?? 0.35,
    flatShading: flat,
  });
  if (brushed && (spec.metalness ?? 0.9) > 0.4) {
    // Only a whisper of it at this scale — the machining marks get their own
    // stage further down, where they are the subject rather than the finish.
    const maps = sharedBrushedMetal();
    material.roughnessMap = maps.roughnessMap;
    material.normalMap = maps.normalMap;
    material.normalScale.set(0.1, 0.1);
  }
  return lit(material);
}

function glassMaterial(tint = 0xffffff, roughness = 0.05) {
  return lit(new MeshPhysicalMaterial({
    color: tint,
    metalness: 0,
    roughness,
    transmission: 1,
    thickness: 0.4,
    ior: 1.48,
    transparent: true,
    side: DoubleSide,
  }));
}

/** A soft inner glow used for gases: bright core plus a shell that reads as haze. */
function glowMesh(geometry, color, opacity = 0.5) {
  const mesh = new Mesh(
    geometry,
    new MeshBasicMaterial({
      color,
      transparent: true,
      opacity,
      blending: AdditiveBlending,
      depthWrite: false,
      side: DoubleSide,
    })
  );
  return mesh;
}

// --- builders ---------------------------------------------------------------

/** A cooking pot: the everyday face of copper. */
function vessel(spec) {
  const group = new Group();
  const body = new Mesh(
    new LatheGeometry(
      lathePoints([
        [0, -0.6],
        [0.5, -0.6],
        [0.6, -0.52],
        [0.67, -0.2],
        [0.72, 0.22],
        [0.8, 0.42],
        [0.73, 0.42],
        [0.65, 0.2],
        [0.6, -0.18],
        [0.52, -0.5],
        [0, -0.5],
      ]),
      96
    ),
    solidMaterial(spec)
  );
  body.material.side = DoubleSide;
  group.add(body);

  const handleMaterial = solidMaterial(spec);
  for (const side of [1, -1]) {
    const handle = new Mesh(new TorusGeometry(0.26, 0.048, 12, 40, Math.PI * 1.15), handleMaterial);
    handle.position.set(side * 0.86, 0.2, 0);
    handle.rotation.set(Math.PI / 2, 0, side > 0 ? -0.6 : Math.PI + 0.6);
    group.add(handle);
  }
  return group;
}

/** A cast bar with draft angles, the way metal actually comes out of a mould. */
function ingot(spec) {
  const group = new Group();
  const bar = new Mesh(new CylinderGeometry(0.5, 0.66, 0.44, 4), solidMaterial(spec, { flat: true }));
  bar.rotation.y = Math.PI / 4;
  bar.scale.set(1.75, 1, 1);
  group.add(bar);
  return group;
}

/** A drink can — aluminium's most recognisable form. */
function can(spec) {
  const group = new Group();
  const body = new Mesh(
    new LatheGeometry(
      lathePoints([
        [0, -0.62],
        [0.26, -0.66],
        [0.4, -0.56],
        [0.42, 0.3],
        [0.34, 0.5],
        [0.3, 0.56],
        [0.32, 0.6],
        [0.27, 0.62],
        [0, 0.6],
      ]),
      72
    ),
    solidMaterial(spec)
  );
  group.add(body);

  const tab = new Mesh(new TorusGeometry(0.09, 0.016, 8, 24), solidMaterial(spec));
  tab.position.set(0.08, 0.63, 0);
  tab.rotation.x = Math.PI / 2;
  group.add(tab);
  return group;
}

/** A structural I-beam: the shape steel takes when it holds a city up. */
function beam(spec) {
  const w = 0.38;
  const h = 0.58;
  const flange = 0.1;
  const web = 0.09;
  const shape = new Shape();
  shape.moveTo(-w, -h);
  shape.lineTo(w, -h);
  shape.lineTo(w, -h + flange);
  shape.lineTo(web, -h + flange);
  shape.lineTo(web, h - flange);
  shape.lineTo(w, h - flange);
  shape.lineTo(w, h);
  shape.lineTo(-w, h);
  shape.lineTo(-w, h - flange);
  shape.lineTo(-web, h - flange);
  shape.lineTo(-web, -h + flange);
  shape.lineTo(-w, -h + flange);
  shape.closePath();

  const geometry = new ExtrudeGeometry(shape, { depth: 1.7, bevelEnabled: true, bevelSize: 0.012, bevelThickness: 0.012, bevelSegments: 2 });
  geometry.center();
  const group = new Group();
  const mesh = new Mesh(geometry, solidMaterial(spec));
  mesh.rotation.set(0.18, -0.5, 0.06);
  group.add(mesh);
  return group;
}

/** A patterned wafer — silicon's whole reason for being interesting. */
function wafer(spec) {
  const group = new Group();
  const disc = new Mesh(new CylinderGeometry(0.95, 0.95, 0.05, 96), solidMaterial(spec, { brushed: false }));
  group.add(disc);

  // The die grid, as instanced tiles inside the wafer's radius.
  const pitch = 0.17;
  const cells = [];
  for (let x = -5; x <= 5; x++) {
    for (let y = -5; y <= 5; y++) {
      const px = x * pitch;
      const py = y * pitch;
      if (Math.hypot(px, py) < 0.8) cells.push([px, py]);
    }
  }
  const dies = new InstancedMesh(
    new BoxGeometry(pitch * 0.86, 0.012, pitch * 0.86),
    lit(
      new MeshStandardMaterial({
        color: spec.color,
        metalness: 0.95,
        roughness: 0.22,
        emissive: 0x0a1a2a,
      })
    ),
    cells.length
  );
  cells.forEach(([x, y], i) => {
    _m.compose(_v.set(x, 0.031, y), _q.identity(), new Vector3(1, 1, 1));
    dies.setMatrixAt(i, _m);
  });
  group.add(dies);
  group.rotation.set(-0.55, 0.3, 0);
  return group;
}

/** A filament lamp: glass, screw base and a tungsten coil that actually glows. */
function bulb(spec) {
  const group = new Group();
  const glass = new Mesh(
    new LatheGeometry(
      lathePoints([
        [0, 0.92],
        [0.3, 0.84],
        [0.48, 0.6],
        [0.52, 0.26],
        [0.42, -0.02],
        [0.24, -0.2],
        [0.2, -0.32],
      ]),
      64
    ),
    glassMaterial(0xeaf2ff, 0.03)
  );
  group.add(glass);

  const base = new Mesh(
    new CylinderGeometry(0.2, 0.19, 0.34, 32),
    solidMaterial({ color: 0xb9bec6, metalness: 1, roughness: 0.34 })
  );
  base.position.y = -0.48;
  group.add(base);
  for (let i = 0; i < 4; i++) {
    const thread = new Mesh(
      new TorusGeometry(0.2, 0.022, 8, 32),
      solidMaterial({ color: 0xb9bec6, metalness: 1, roughness: 0.3 })
    );
    thread.position.y = -0.38 - i * 0.075;
    thread.rotation.x = Math.PI / 2;
    group.add(thread);
  }

  // Filament: a helix, swept as a tube, hot enough to be its own light source.
  const turns = 14;
  const points = [];
  for (let i = 0; i <= turns * 12; i++) {
    const t = i / (turns * 12);
    const angle = t * turns * Math.PI * 2;
    points.push(new Vector3(Math.cos(angle) * 0.075, -0.1 + t * 0.42, Math.sin(angle) * 0.075));
  }
  const filament = new Mesh(
    new TubeGeometry(new CatmullRomCurve3(points), 260, 0.012, 6),
    new MeshStandardMaterial({
      color: 0xfff0c0,
      emissive: 0xffb347,
      emissiveIntensity: 3.2,
      roughness: 0.5,
    })
  );
  group.add(filament);

  for (const side of [1, -1]) {
    const wire = new Mesh(
      new CylinderGeometry(0.008, 0.008, 0.34, 6),
      solidMaterial({ color: 0x9aa0a8, metalness: 1, roughness: 0.4 })
    );
    wire.position.set(side * 0.05, -0.24, 0);
    group.add(wire);
  }
  return group;
}

/** A discharge tube — for a noble gas, the glow *is* the element. */
function tube(spec) {
  const group = new Group();
  const path = new CatmullRomCurve3([
    new Vector3(-0.85, -0.42, 0.1),
    new Vector3(-0.45, 0.34, -0.12),
    new Vector3(0.05, -0.3, 0.14),
    new Vector3(0.55, 0.36, -0.1),
    new Vector3(0.88, -0.24, 0.06),
  ]);
  const glow = spec.glow ?? spec.color;

  const core = new Mesh(
    new TubeGeometry(path, 180, 0.052, 12),
    new MeshStandardMaterial({ color: glow, emissive: glow, emissiveIntensity: 2.6, roughness: 0.4 })
  );
  group.add(core);
  group.add(glowMesh(new TubeGeometry(path, 120, 0.115, 12), glow, 0.32));

  const glass = new Mesh(new TubeGeometry(path, 160, 0.082, 14), glassMaterial(0xffffff, 0.02));
  group.add(glass);

  for (const end of [0, 1]) {
    const cap = new Mesh(
      new CylinderGeometry(0.06, 0.06, 0.1, 20),
      solidMaterial({ color: 0x9aa0a8, metalness: 1, roughness: 0.35 })
    );
    cap.position.copy(path.getPoint(end));
    group.add(cap);
  }
  return group;
}

/** A brilliant cut, faceted the way a real one is — and with diamond's own IOR. */
function gem(spec) {
  const group = new Group();
  const material = lit(
    new MeshPhysicalMaterial({
      color: spec.color,
      metalness: 0,
      roughness: 0.02,
      transmission: 1,
      thickness: 0.9,
      ior: 2.42,
      transparent: true,
      flatShading: true,
      side: DoubleSide,
    })
  );
  const crown = new Mesh(new CylinderGeometry(0.5, 0.9, 0.32, 8), material);
  crown.position.y = 0.3;
  group.add(crown);
  const girdle = new Mesh(new CylinderGeometry(0.9, 0.88, 0.07, 8), material);
  girdle.position.y = 0.11;
  group.add(girdle);
  const pavilion = new Mesh(new CylinderGeometry(0.88, 0.02, 0.78, 8), material);
  pavilion.position.y = -0.31;
  group.add(pavilion);
  group.rotation.set(0.22, 0.4, 0.08);
  return group;
}

/** A struck coin, milled edge and all. */
function coin(spec) {
  const group = new Group();
  const material = solidMaterial(spec);
  const body = new Mesh(new CylinderGeometry(0.88, 0.88, 0.13, 80), material);
  group.add(body);
  for (const side of [1, -1]) {
    const rim = new Mesh(new TorusGeometry(0.8, 0.022, 10, 80), material);
    rim.position.y = side * 0.055;
    rim.rotation.x = Math.PI / 2;
    group.add(rim);
  }

  const milling = new InstancedMesh(new BoxGeometry(0.022, 0.13, 0.03), material, 96);
  for (let i = 0; i < 96; i++) {
    const angle = (i / 96) * Math.PI * 2;
    _q.setFromAxisAngle(new Vector3(0, 1, 0), -angle);
    _m.compose(_v.set(Math.cos(angle) * 0.885, 0, Math.sin(angle) * 0.885), _q, new Vector3(1, 1, 1));
    milling.setMatrixAt(i, _m);
  }
  group.add(milling);
  group.rotation.set(-0.85, 0, 0.2);
  return group;
}

/** A cylindrical cell, the shape lithium reaches most people in. */
function battery(spec) {
  const group = new Group();
  const shell = solidMaterial(spec);
  const body = new Mesh(new CylinderGeometry(0.4, 0.4, 1.1, 48), shell);
  group.add(body);
  const label = new Mesh(
    new CylinderGeometry(0.405, 0.405, 0.78, 48, 1, true),
    new MeshStandardMaterial({ color: 0x1d2a4a, metalness: 0.2, roughness: 0.6, side: DoubleSide })
  );
  group.add(label);
  const stripe = new Mesh(
    new CylinderGeometry(0.408, 0.408, 0.1, 48, 1, true),
    new MeshStandardMaterial({ color: spec.color, metalness: 0.6, roughness: 0.4, side: DoubleSide })
  );
  stripe.position.y = 0.18;
  group.add(stripe);
  const terminal = new Mesh(new CylinderGeometry(0.14, 0.14, 0.08, 28), shell);
  terminal.position.y = 0.59;
  group.add(terminal);
  group.rotation.set(0.12, 0, 0.35);
  return group;
}

/** A grown crystal cluster — cubic habit, like halite. */
function crystal(spec) {
  const group = new Group();
  const material = spec.transmission
    ? glassMaterial(spec.color, spec.roughness ?? 0.1)
    : solidMaterial(spec, { brushed: false, flat: true });
  const blocks = [
    [0, 0, 0, 0.86],
    [0.55, -0.22, 0.2, 0.5],
    [-0.42, -0.3, -0.25, 0.42],
    [0.18, 0.5, -0.3, 0.38],
    [-0.35, 0.32, 0.36, 0.3],
    [0.42, 0.28, 0.42, 0.24],
  ];
  for (const [x, y, z, size] of blocks) {
    const block = new Mesh(new BoxGeometry(size, size, size), material);
    block.position.set(x, y, z);
    block.rotation.set(x * 1.7, y * 2.1, z * 1.3);
    group.add(block);
  }
  group.rotation.set(0.2, 0.6, 0);
  return group;
}

/** A stoppered flask: the only honest way to hold a gas or a liquid metal. */
function flask(spec) {
  const group = new Group();
  const glass = new Mesh(
    new LatheGeometry(
      lathePoints([
        [0, -0.72],
        [0.36, -0.66],
        [0.56, -0.36],
        [0.58, -0.06],
        [0.42, 0.2],
        [0.22, 0.34],
        [0.2, 0.62],
        [0.24, 0.68],
      ]),
      64
    ),
    glassMaterial(0xf0f6ff, 0.02)
  );
  group.add(glass);

  const fill = spec.fill ?? spec.color;
  if (spec.liquid) {
    // A dense liquid pools in the bottom and takes a flat, mirror-like surface.
    const pool = new Mesh(
      new SphereGeometry(0.5, 40, 24, 0, Math.PI * 2, Math.PI * 0.52, Math.PI * 0.48),
      lit(new MeshStandardMaterial({ color: fill, metalness: 1, roughness: 0.08 }))
    );
    pool.position.y = -0.24;
    group.add(pool);
    const surface = new Mesh(
      new CylinderGeometry(0.5, 0.5, 0.01, 48),
      lit(new MeshStandardMaterial({ color: fill, metalness: 1, roughness: 0.04 }))
    );
    surface.position.y = -0.24;
    group.add(surface);
  } else {
    group.add(glowMesh(new SphereGeometry(0.48, 32, 20), fill, 0.28));
    group.add(glowMesh(new SphereGeometry(0.3, 24, 16), fill, 0.3));
  }

  const stopper = new Mesh(
    new CylinderGeometry(0.16, 0.2, 0.22, 24),
    new MeshStandardMaterial({ color: 0x2c3340, metalness: 0.2, roughness: 0.8 })
  );
  stopper.position.y = 0.74;
  group.add(stopper);
  return group;
}

/** Helium, doing the one thing everyone has seen it do. */
function balloon(spec) {
  const group = new Group();
  const skin = new Mesh(
    new SphereGeometry(0.62, 48, 32),
    lit(new MeshPhysicalMaterial({
      color: spec.color,
      metalness: 0,
      roughness: 0.22,
      clearcoat: 1,
      clearcoatRoughness: 0.15,
      transmission: 0.35,
      thickness: 0.6,
      transparent: true,
    }))
  );
  skin.scale.set(1, 1.12, 1);
  skin.position.y = 0.3;
  group.add(skin);

  const knot = new Mesh(new CylinderGeometry(0.05, 0.09, 0.16, 16), skin.material);
  knot.position.y = -0.42;
  group.add(knot);

  const string = new Mesh(
    new TubeGeometry(
      new CatmullRomCurve3([
        new Vector3(0, -0.5, 0),
        new Vector3(0.12, -0.75, 0.05),
        new Vector3(-0.05, -0.95, -0.04),
        new Vector3(0.06, -1.15, 0.03),
      ]),
      40,
      0.008,
      6
    ),
    new MeshStandardMaterial({ color: 0xd8dee8, roughness: 0.9, metalness: 0 })
  );
  group.add(string);
  return group;
}

/** The fallback: a rough-cut chunk, in the element's own colour. */
function block(spec) {
  const geometry = new BoxGeometry(1.5, 1.0, 1.1, 4, 3, 3);
  // Jitter the vertices so it reads as broken material rather than a cube.
  const position = geometry.attributes.position;
  for (let i = 0; i < position.count; i++) {
    position.setXYZ(
      i,
      position.getX(i) + (Math.random() - 0.5) * 0.13,
      position.getY(i) + (Math.random() - 0.5) * 0.13,
      position.getZ(i) + (Math.random() - 0.5) * 0.13
    );
  }
  geometry.computeVertexNormals();
  const group = new Group();
  group.add(new Mesh(geometry, solidMaterial(spec, { brushed: false, flat: true })));
  group.rotation.set(0.2, 0.5, 0.1);
  return group;
}

const BUILDERS = { vessel, ingot, can, beam, wafer, bulb, tube, gem, coin, battery, crystal, flask, balloon, block };

export function buildObject(spec) {
  const builder = BUILDERS[spec.object] ?? block;
  return builder(spec);
}

/** Frees everything a built object owns; shared textures survive on purpose. */
export function disposeObject(root) {
  root.traverse((node) => {
    if (!node.isMesh) return;
    node.geometry.dispose();
    const materials = Array.isArray(node.material) ? node.material : [node.material];
    for (const material of materials) material.dispose();
  });
}
