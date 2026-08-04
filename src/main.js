import {
  ACESFilmicToneMapping,
  AmbientLight,
  Box3,
  DirectionalLight,
  FogExp2,
  MathUtils,
  PerspectiveCamera,
  PointLight,
  Raycaster,
  Scene,
  Vector2,
  Vector3,
  WebGLRenderer,
} from 'three';
import { PMREMGenerator } from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';

import elements from './data/elements.json';
import { ATOM, CAMERA } from './config.js';
import { shellRadius } from './layout.js';
import { AtomField } from './atomField.js';
import { LabelField } from './labels.js';
import { BondingStage } from './bonding.js';
import { createStarfield } from './starfield.js';
import { TileField } from './tiles.js';
import { ZoomJourney, formatScale } from './zoom/journey.js';
import { setEnvironment } from './zoom/environment.js';
import { createUI } from './ui.js';

const canvas = document.getElementById('scene');
const easeInOut = (x) => (x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2);

// --- renderer ---------------------------------------------------------------
const renderer = new WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.toneMapping = ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05;

const scene = new Scene();
scene.fog = new FogExp2(0x04060d, 0.0022);

const camera = new PerspectiveCamera(45, window.innerWidth / window.innerHeight, 0.5, 3000);
camera.position.fromArray(CAMERA.introStart);

const controls = new OrbitControls(camera, canvas);
controls.enableDamping = true;
controls.dampingFactor = 0.075;
controls.minDistance = 5;
controls.maxDistance = 400;
controls.zoomSpeed = 0.8;
controls.enabled = false; // released once the intro flight ends

// A soft key light plus fill; the atoms are mostly emissive, this just gives the
// nucleons enough shading to read as spheres.
// Image-based lighting, generated rather than loaded: RoomEnvironment is a few
// emissive boxes that PMREM turns into a usable studio probe, which is what makes
// the metal objects read as metal. It is attached per material — see environment.js.
const pmrem = new PMREMGenerator(renderer);
setEnvironment(pmrem.fromScene(new RoomEnvironment(), 0.04).texture);
pmrem.dispose();

scene.add(new AmbientLight(0xa8c4ff, 0.55));
const key = new DirectionalLight(0xffffff, 1.1);
key.position.set(18, 26, 40);
scene.add(key);
const fill = new PointLight(0x5a7cff, 220, 400);
fill.position.set(-40, -20, 60);
scene.add(fill);

const stars = createStarfield();
scene.add(stars);

// --- content ----------------------------------------------------------------
const field = new AtomField(elements);
scene.add(field.group);

const labels = new LabelField(elements, field.atoms.length);
scene.add(labels.mesh);

const tiles = new TileField(elements);
scene.add(tiles.mesh);

const stage = new BondingStage(field, elements);
scene.add(stage.group);

const journey = new ZoomJourney(field);
scene.add(journey.group);

const bloom = new UnrealBloomPass(
  new Vector2(window.innerWidth, window.innerHeight),
  0.85,
  0.55,
  0.12
);
const composer = new EffectComposer(renderer);
composer.addPass(new RenderPass(scene, camera));
composer.addPass(bloom);
composer.addPass(new OutputPass());

// Centre of the wall, measured rather than assumed, so the camera framing stays
// correct if the layout constants change.
const bounds = new Box3();
for (const atom of field.atoms) if (!atom.pooled) bounds.expandByPoint(atom.home);
const gridCenter = bounds.getCenter(new Vector3());
const gridSize = bounds.getSize(new Vector3());

// Fractions of the viewport reserved for the HUD, so the wall never sits under it.
const MARGIN_TOP = 0.14;
const MARGIN_BOTTOM = 0.2;
const MARGIN_SIDE = 0.04;

/** Frames the whole table in the free area between the top and bottom HUD bars. */
function homeView() {
  const halfFov = MathUtils.degToRad(camera.fov) / 2;
  const outerHeight = (gridSize.y + 6) / (1 - MARGIN_TOP - MARGIN_BOTTOM);
  const outerWidth = (gridSize.x + 6) / (1 - 2 * MARGIN_SIDE);
  const distance = Math.max(
    outerHeight / 2 / Math.tan(halfFov),
    outerWidth / 2 / (Math.tan(halfFov) * camera.aspect)
  );
  // Bias the aim point so the leftover room lands where the HUD actually is.
  // Measured against what is really on screen, which on a portrait phone is far
  // taller than the fitted height because the table is width-constrained there.
  const visibleHeight = 2 * distance * Math.tan(halfFov);
  const bottom = window.innerWidth <= 780 ? 0.28 : MARGIN_BOTTOM;
  const target = gridCenter.clone();
  target.y += (visibleHeight * (bottom - MARGIN_TOP)) / 2;
  return { position: new Vector3(target.x, target.y, gridCenter.z + distance), target };
}

/**
 * Where to stand so a focused atom fills the frame *and* clears the info panel —
 * which sits on the right on desktop and along the bottom on narrow screens.
 */
function framingFor(atom) {
  const narrow = window.innerWidth <= 780;
  const [fitX, fitY] = narrow ? CAMERA.focusFit.narrow : CAMERA.focusFit.wide;
  const [shiftX, shiftY] = narrow ? CAMERA.focusShift.narrow : CAMERA.focusShift.wide;
  const halfFov = MathUtils.degToRad(camera.fov) / 2;
  const radius = shellRadius(atom.el.shells.length, ATOM.focusExpansion) * 1.2;
  const visibleHeight = Math.max((2 * radius) / fitY, (2 * radius) / fitX / camera.aspect);
  const distance = visibleHeight / 2 / Math.tan(halfFov) + 3;
  // Aiming past the atom pushes it the other way on screen: left of the side
  // panel on desktop, above the bottom sheet on mobile.
  const target = new Vector3(
    visibleHeight * camera.aspect * shiftX,
    visibleHeight * shiftY,
    0
  );
  return { target, position: target.clone().add(new Vector3(0, 1, distance)) };
}

// Fractions of the viewport a molecule may occupy — the rest is the caption card.
const MOLECULE_FIT_Y = 0.6;
const MOLECULE_FIT_X = 0.84;

/** Frames a molecule in the space above its caption, sized to its own extent. */
function moleculeView(molecule) {
  const halfFov = MathUtils.degToRad(camera.fov) / 2;
  const [extentX, extentY] = molecule.extent;
  const visibleHeight = Math.max(
    (2 * extentY) / MOLECULE_FIT_Y,
    (2 * extentX) / MOLECULE_FIT_X / camera.aspect
  );
  const distance = visibleHeight / 2 / Math.tan(halfFov) + 2.5;
  // Aim below the molecule so it sits above the caption rather than behind it.
  const target = new Vector3(0, -visibleHeight * 0.11, 0);
  return { target, position: new Vector3(0, target.y + 1, distance) };
}

// --- camera flights ---------------------------------------------------------
const flight = {
  active: false,
  t: 0,
  duration: 1,
  from: new Vector3(),
  to: new Vector3(),
  fromTarget: new Vector3(),
  toTarget: new Vector3(),
};

function flyTo(position, target, duration = 1.3) {
  flight.active = true;
  flight.t = 0;
  flight.duration = duration;
  flight.from.copy(camera.position);
  flight.to.copy(position);
  flight.fromTarget.copy(controls.target);
  flight.toTarget.copy(target);
  controls.enabled = false;
}

function updateFlight(dt) {
  if (!flight.active) return;
  flight.t += dt;
  const k = easeInOut(Math.min(1, flight.t / flight.duration));
  camera.position.lerpVectors(flight.from, flight.to, k);
  controls.target.lerpVectors(flight.fromTarget, flight.toTarget, k);
  if (flight.t >= flight.duration) {
    flight.active = false;
    controls.enabled = true;
  }
}

/** Lets the viewer take over mid-flight instead of waiting the intro out. */
function releaseCamera() {
  if (!flight.active && controls.enabled) return;
  flight.active = false;
  controls.enabled = true;
  if (state.mode === 'intro') state.mode = 'grid';
}

// --- application state ------------------------------------------------------
const state = { mode: 'intro', focus: null, hovered: null, filter: null };

// Where the camera sits during a journey. Every stage is built to a radius of
// about 1.1, so this framing holds for all of them.
const JOURNEY_DISTANCE = 3.9;

// Faded separately from the atoms, so the printed tiles never show two captions.
let labelBrightness = 1;

/** Grid appearance for one atom, given the current filter and hover. */
function applyGridState() {
  for (const atom of field.atoms) {
    if (atom.pooled) continue;
    const muted = state.filter && atom.el.category !== state.filter;
    atom.detail = 'grid';
    atom.visible = true;
    atom.showLabel = !muted;
    atom.spin = 0;
    atom.shells = atom.el.shells;
    atom.target.position.copy(atom.home);
    atom.target.expansion = 1;
    atom.target.scale = muted ? 0.78 : 1;
    atom.target.brightness = muted ? 0.07 : 1;
  }
  if (state.hovered && state.hovered.visible) {
    state.hovered.target.brightness += 0.5;
    state.hovered.target.scale += 0.12;
  }
}

/**
 * Clicking an element hands off to the scale journey: the wall dims away and the
 * real object rushes in, with the atom you were looking at waiting six notches
 * further down.
 */
function openJourney(atom) {
  if (!atom) return;
  stopDemo({ restoreGrid: false });
  state.mode = 'journey';
  state.focus = atom;
  state.hovered = null;

  for (const other of field.atoms) {
    if (other.pooled) continue;
    other.showLabel = false;
    other.target.brightness = 0;
    other.target.scale = 0.7;
  }

  journey.open(atom.el);
  ui.showElement(atom.el);
  ui.showJourney(journey);
  ui.fadeHint();
  flyTo(new Vector3(0, 0, JOURNEY_DISTANCE), new Vector3(0, 0, 0), 1.5);
}

function closeJourney() {
  if (!journey.active) return;
  journey.close();
  ui.hideJourney();
  for (const atom of field.atoms) {
    if (atom.pooled) continue;
    atom.visible = true;
  }
}

function stopDemo({ restoreGrid = true } = {}) {
  if (!stage.active) return;
  stage.stop();
  ui.hideCaption();
  ui.setDemo(null);
  if (restoreGrid) {
    field.resetToGrid();
    applyGridState();
  }
}

function startDemo(key) {
  state.mode = 'bond';
  state.focus = null;
  state.hovered = null;
  ui.hidePanel();
  ui.fadeHint();
  const molecule = stage.start(key);
  if (!molecule) return;
  ui.showCaption(molecule);
  ui.setDemo(key);
  const view = moleculeView(molecule);
  flyTo(view.position, view.target, 1.6);
}

function resetView() {
  stopDemo();
  closeJourney();
  state.mode = 'grid';
  state.focus = null;
  state.hovered = null;
  field.resetToGrid();
  applyGridState();
  ui.hidePanel();
  const home = homeView();
  flyTo(home.position, home.target, 1.4);
}

const ui = createUI(elements, {
  onSelect: (number) => openJourney(field.atomOf(number)),
  onStep: (delta) => {
    if (!state.focus) return;
    const next = MathUtils.clamp(state.focus.el.number + delta, 1, elements.length);
    openJourney(field.atomOf(next));
  },
  onDive: () => {
    journey.autoDive = !journey.autoDive;
    ui.setDiving(journey.autoDive);
  },
  onStageStep: (direction) => journey.settle(direction),
  onStageSelect: (index) => {
    journey.autoDive = false;
    journey.setDepth(index);
  },
  onClose: () => resetView(),
  onReset: () => {
    state.filter = null;
    ui.clearFilter();
    resetView();
  },
  onDemo: (key) => (stage.active && stage.key === key ? resetView() : startDemo(key)),
  onFilter: (category) => {
    state.filter = category;
    if (state.mode !== 'grid') resetView();
    else applyGridState();
  },
});

// --- input ------------------------------------------------------------------
const raycaster = new Raycaster();
const pointer = new Vector2();
const down = { x: 0, y: 0, time: 0 };

function updatePointer(event) {
  pointer.x = (event.clientX / window.innerWidth) * 2 - 1;
  pointer.y = -(event.clientY / window.innerHeight) * 2 + 1;
  raycaster.setFromCamera(pointer, camera);
}

canvas.addEventListener('pointerdown', (event) => {
  down.x = event.clientX;
  down.y = event.clientY;
  down.time = performance.now();
  releaseCamera();
});

canvas.addEventListener('pointerup', (event) => {
  const moved = Math.hypot(event.clientX - down.x, event.clientY - down.y);
  if (moved > 6 || performance.now() - down.time > 600) return;
  updatePointer(event);
  const hit = field.pick(raycaster);
  if (hit && !hit.pooled) openJourney(hit);
});

canvas.addEventListener('pointermove', (event) => {
  if (event.pointerType === 'touch' || state.mode !== 'grid') return;
  if (journey.active) return;
  updatePointer(event);
  const hit = field.pick(raycaster);
  if (hit === state.hovered) return;
  state.hovered = hit;
  canvas.style.cursor = hit ? 'pointer' : 'default';
  applyGridState();
});

canvas.addEventListener(
  'wheel',
  (event) => {
    if (journey.active) {
      event.preventDefault();
      // One notch of the ladder per ~3 clicks of a mouse wheel.
      journey.nudge(event.deltaY * 0.0022);
      return;
    }
    releaseCamera();
  },
  { passive: false }
);

// Pinch is the natural gesture for this, so it drives depth directly rather than
// letting OrbitControls dolly the camera.
const pinch = new Map();
let pinchDistance = 0;
canvas.addEventListener('pointerdown', (event) => {
  if (event.pointerType === 'touch') pinch.set(event.pointerId, event);
});
for (const type of ['pointerup', 'pointercancel', 'pointerleave']) {
  canvas.addEventListener(type, (event) => {
    pinch.delete(event.pointerId);
    if (pinch.size < 2) pinchDistance = 0;
  });
}
canvas.addEventListener('pointermove', (event) => {
  if (!pinch.has(event.pointerId)) return;
  pinch.set(event.pointerId, event);
  if (pinch.size !== 2 || !journey.active) return;
  const [a, b] = [...pinch.values()];
  const distance = Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY);
  if (pinchDistance) journey.nudge((distance - pinchDistance) * 0.006);
  pinchDistance = distance;
});

window.addEventListener('keydown', (event) => {
  if (event.key === 'Escape') {
    resetView();
  } else if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
    if (!journey.active) return;
    event.preventDefault();
    journey.settle(event.key === 'ArrowDown' ? 1 : -1);
  } else if (event.key === 'ArrowRight' || event.key === 'ArrowLeft') {
    if (!state.focus) return;
    event.preventDefault();
    const step = event.key === 'ArrowRight' ? 1 : -1;
    openJourney(field.atomOf(MathUtils.clamp(state.focus.el.number + step, 1, elements.length)));
  } else if (event.key === ' ') {
    if (!journey.active) return;
    event.preventDefault();
    journey.autoDive = !journey.autoDive;
    ui.setDiving(journey.autoDive);
  } else if (event.key === '/') {
    event.preventDefault();
    document.getElementById('search').focus();
  }
});

let portrait = window.innerHeight > window.innerWidth;

function onResize() {
  const width = window.innerWidth;
  const height = window.innerHeight;
  camera.aspect = width / height;
  camera.updateProjectionMatrix();
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.setSize(width, height);
  composer.setSize(width, height);
  bloom.setSize(width, height);

  // Every framing above depends on the aspect ratio, so a rotated device needs a
  // new one. Only on an orientation flip — mobile browsers fire resize constantly
  // as their chrome slides in and out, and re-aiming on those would fight the user.
  const nowPortrait = height > width;
  if (nowPortrait === portrait) return;
  portrait = nowPortrait;
  if (state.mode === 'focus' && state.focus) focusAtom(state.focus);
  else if (state.mode === 'bond' && stage.molecule) {
    const view = moleculeView(stage.molecule);
    flyTo(view.position, view.target, 0.6);
  } else if (state.mode === 'grid') {
    const view = homeView();
    flyTo(view.position, view.target, 0.6);
  }
}
window.addEventListener('resize', onResize);

// --- loop -------------------------------------------------------------------
let previous = performance.now();
let firstFrame = true;

// Emissive atoms want a low bloom threshold; a lit copper pot does not, or it
// turns into a glowing blob. The two modes cross-fade rather than switch.
const BLOOM = {
  atoms: { strength: 0.85, threshold: 0.12 },
  objects: { strength: 0.42, threshold: 0.62 },
};

function updateBloom(dt) {
  // Printed tiles and lit objects both want the restrained profile; only the
  // emissive atoms want bloom turned up.
  const wantObjects =
    tiles.opacity > 0.45 || (journey.active && journey.depth < journey.atomIndex - 0.5);
  const target = wantObjects ? BLOOM.objects : BLOOM.atoms;
  const k = 1 - Math.exp(-dt * 3);
  bloom.strength += (target.strength - bloom.strength) * k;
  bloom.threshold += (target.threshold - bloom.threshold) * k;
}

/**
 * The printed table gives way to the real atoms as you come closer. One value
 * drives both, so the two are never visible at full strength at the same time.
 */
function updateTableMix() {
  if (journey.active || stage.active) {
    tiles.opacity = 0;
    field.globalBrightness = 1;
    return;
  }
  const distance = camera.position.distanceTo(controls.target);
  const far = homeView().position.z - gridCenter.z;
  const mix = MathUtils.clamp((distance - far * 0.55) / (far * 0.4), 0, 1);
  tiles.opacity = mix;
  field.globalBrightness = 1 - mix * 0.92;
  // The 3D symbols would double up with the ones printed on the tiles.
  labelBrightness = Math.max(0, 1 - mix * 1.7);
}

function frame(now) {
  const dt = Math.min(0.05, (now - previous) / 1000);
  previous = now;

  updateFlight(dt);
  controls.update();
  stage.update(dt);
  journey.update(dt);
  updateBloom(dt);
  updateTableMix();
  field.update(dt);
  labels.update(field.atoms, camera, Math.min(field.globalBrightness, labelBrightness));
  if (journey.active) ui.updateJourney(journey, formatScale(journey.scale));
  composer.render();

  if (firstFrame) {
    firstFrame = false;
    ui.ready();
  }
  requestAnimationFrame(frame);
}

// Dev-only hook used by shot.mjs to drive the scene deterministically.
if (import.meta.env.DEV) {
  window.__dbg = { camera, controls, flight, field, labels, stage, journey, tiles, bloom, composer, scene, stars, openJourney, startDemo, resetView };
}

// Open on the wide shot, then fly in.
onResize();
applyGridState();
const home = homeView();
flyTo(home.position, home.target, CAMERA.introDuration);
requestAnimationFrame(frame);
