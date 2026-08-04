import {
  CanvasTexture,
  Color,
  DynamicDrawUsage,
  InstancedBufferAttribute,
  InstancedMesh,
  LinearFilter,
  LinearMipmapLinearFilter,
  Matrix4,
  PlaneGeometry,
  ShaderMaterial,
  SRGBColorSpace,
  Vector3,
} from 'three';
import { shellRadius } from './layout.js';

const COLS = 16;
const ROWS = 8;
const CELL = 128;

const _m = new Matrix4();
const _pos = new Vector3();
const _scale = new Vector3();
const _color = new Color();
const WHITE = new Color(0xffffff);

/**
 * All 118 symbols are baked into one texture atlas and drawn as a single
 * instanced, camera-facing quad — 118 labels for one draw call and one texture.
 */
function buildAtlas(elements) {
  const canvas = document.createElement('canvas');
  canvas.width = COLS * CELL;
  canvas.height = ROWS * CELL;
  const ctx = canvas.getContext('2d');
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#ffffff';

  elements.forEach((el, i) => {
    const cx = (i % COLS) * CELL + CELL / 2;
    const cy = Math.floor(i / COLS) * CELL + CELL / 2;
    ctx.font = '600 76px "Helvetica Neue", Helvetica, Arial, sans-serif';
    ctx.fillText(el.symbol, cx, cy);
  });

  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  // Mipmaps are essential here: a 170px cell is drawn ~50px wide in the wide
  // shot, and without them minification eats the thin strokes — enough to turn
  // an O into a C.
  texture.generateMipmaps = true;
  texture.minFilter = LinearMipmapLinearFilter;
  texture.magFilter = LinearFilter;
  texture.anisotropy = 4;
  return texture;
}

export class LabelField {
  /** `capacity` may exceed the element count so pooled molecule atoms get labels too. */
  constructor(elements, capacity = elements.length) {
    const count = capacity;
    const geometry = new PlaneGeometry(1, 1);
    const uvOffset = new InstancedBufferAttribute(new Float32Array(count * 2), 2);
    const opacity = new InstancedBufferAttribute(new Float32Array(count), 1);
    uvOffset.setUsage(DynamicDrawUsage);
    opacity.setUsage(DynamicDrawUsage);
    geometry.setAttribute('aUvOffset', uvOffset);
    geometry.setAttribute('aOpacity', opacity);

    const material = new ShaderMaterial({
      uniforms: { uAtlas: { value: buildAtlas(elements) } },
      transparent: true,
      depthWrite: false,
      vertexShader: /* glsl */ `
        // instanceMatrix / instanceColor are declared by three's instancing prefix.
        attribute vec2 aUvOffset;
        attribute float aOpacity;
        varying vec2 vUv;
        varying vec3 vTint;
        varying float vOpacity;
        void main() {
          vUv = uv * vec2(${(1 / COLS).toFixed(6)}, ${(1 / ROWS).toFixed(6)}) + aUvOffset;
          vTint = instanceColor;
          vOpacity = aOpacity;
          gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: /* glsl */ `
        uniform sampler2D uAtlas;
        varying vec2 vUv;
        varying vec3 vTint;
        varying float vOpacity;
        void main() {
          float mask = texture2D(uAtlas, vUv).a * vOpacity;
          if (mask < 0.01) discard;
          gl_FragColor = vec4(vTint, mask);
        }
      `,
    });

    this.mesh = new InstancedMesh(geometry, material, count);
    this.mesh.instanceMatrix.setUsage(DynamicDrawUsage);
    this.mesh.instanceColor = new InstancedBufferAttribute(new Float32Array(count * 3), 3);
    this.mesh.instanceColor.setUsage(DynamicDrawUsage);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 3;
    this.opacityAttr = opacity;
    this.uvAttr = uvOffset;
  }

  /** Billboards every label under its atom and tints it with the element's category colour. */
  update(atoms, camera, globalBrightness = 1) {
    const matrix = this.mesh.instanceMatrix.array;
    const colors = this.mesh.instanceColor.array;
    let at = 0;
    for (const atom of atoms) {
      if (!atom.el) continue;
      const visible = atom.visible && atom.brightness > 0.02 && atom.showLabel !== false;
      const cell = atom.el.number - 1;
      this.uvAttr.setXY(at, (cell % COLS) / COLS, 1 - (Math.floor(cell / COLS) + 1) / ROWS);
      // Sized against the atom itself, so a focused hydrogen and a focused
      // oganesson both get a caption in proportion to what is on screen.
      const radius = shellRadius(Math.max(1, atom.shells.length), atom.expansion) * atom.scale;
      const size = Math.max(0.9, radius * 0.5);
      const drop = radius + size * 0.8;
      _pos.copy(atom.position);
      _pos.y -= drop;
      _m.compose(_pos, camera.quaternion, _scale.set(size, size, size));
      _m.toArray(matrix, at * 16);
      _color.copy(atom.color).lerp(WHITE, 0.45);
      _color.toArray(colors, at * 3);
      this.opacityAttr.setX(at, visible ? Math.min(1, atom.brightness) * globalBrightness : 0);
      at++;
    }
    this.mesh.count = at;
    this.mesh.instanceMatrix.needsUpdate = true;
    this.mesh.instanceColor.needsUpdate = true;
    this.opacityAttr.needsUpdate = true;
    this.uvAttr.needsUpdate = true;
  }
}
