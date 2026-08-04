import {
  CanvasTexture,
  DynamicDrawUsage,
  InstancedBufferAttribute,
  InstancedMesh,
  LinearFilter,
  LinearMipmapLinearFilter,
  Matrix4,
  PlaneGeometry,
  Quaternion,
  ShaderMaterial,
  SRGBColorSpace,
  Vector3,
} from 'three';
import { CATEGORY_COLORS } from './config.js';
import { LAYOUT } from './config.js';
import { gridPosition } from './layout.js';

const COLS = 12;
const ROWS = 12;
const CELL_W = 170;
const CELL_H = 159;
const CANVAS = 2048;

const _m = new Matrix4();
const _pos = new Vector3();
const _scale = new Vector3();
const IDENTITY = new Quaternion();

const hex = (n) => '#' + n.toString(16).padStart(6, '0');

function roundedRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

/** Draws all 118 printed tiles into one atlas — the familiar wall-chart look. */
function buildAtlas(elements) {
  const canvas = document.createElement('canvas');
  canvas.width = CANVAS;
  canvas.height = CANVAS;
  const ctx = canvas.getContext('2d');
  const pad = 6;

  elements.forEach((el, i) => {
    const x = (i % COLS) * CELL_W;
    const y = Math.floor(i / COLS) * CELL_H;
    const color = hex(CATEGORY_COLORS[el.category] ?? CATEGORY_COLORS.unknown);

    ctx.save();
    ctx.translate(x, y);

    roundedRect(ctx, pad, pad, CELL_W - pad * 2, CELL_H - pad * 2, 12);
    ctx.fillStyle = color;
    ctx.globalAlpha = 0.16;
    ctx.fill();
    ctx.globalAlpha = 1;
    ctx.strokeStyle = color;
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.fillStyle = 'rgba(232,238,252,0.72)';
    ctx.font = '500 20px "Helvetica Neue", Helvetica, Arial, sans-serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillText(String(el.number), pad + 12, pad + 11);

    ctx.textAlign = 'center';
    ctx.fillStyle = color;
    ctx.font = '600 62px "Helvetica Neue", Helvetica, Arial, sans-serif';
    ctx.textBaseline = 'middle';
    ctx.fillText(el.symbol, CELL_W / 2, CELL_H / 2 + 2);

    ctx.fillStyle = 'rgba(232,238,252,0.66)';
    ctx.font = '400 17px "Helvetica Neue", Helvetica, Arial, sans-serif';
    ctx.textBaseline = 'bottom';
    // Long names get squeezed rather than clipped.
    ctx.fillText(el.name, CELL_W / 2, CELL_H - pad - 10, CELL_W - pad * 4);
    ctx.restore();
  });

  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  // Mipmaps are essential here: a 170px cell is drawn ~50px wide in the wide
  // shot, and without them minification eats the thin strokes — enough to turn
  // an O into a C.
  texture.generateMipmaps = true;
  texture.minFilter = LinearMipmapLinearFilter;
  texture.magFilter = LinearFilter;
  texture.anisotropy = 8;
  return texture;
}

/**
 * The flat periodic table you already know: printed tiles, sitting exactly where
 * the atoms sit. Zooming in cross-fades these out and the real atoms in, so the
 * app opens as something familiar and only then comes apart.
 */
export class TileField {
  constructor(elements) {
    const count = elements.length;
    const geometry = new PlaneGeometry(1, 1);
    const uvOffset = new InstancedBufferAttribute(new Float32Array(count * 2), 2);
    elements.forEach((el, i) => {
      uvOffset.setXY(
        i,
        ((i % COLS) * CELL_W) / CANVAS,
        1 - (Math.floor(i / COLS) + 1) * (CELL_H / CANVAS)
      );
    });
    geometry.setAttribute('aUvOffset', uvOffset);

    const material = new ShaderMaterial({
      uniforms: { uAtlas: { value: buildAtlas(elements) }, uOpacity: { value: 1 } },
      transparent: true,
      depthWrite: false,
      vertexShader: /* glsl */ `
        attribute vec2 aUvOffset;
        varying vec2 vUv;
        void main() {
          vUv = uv * vec2(${(CELL_W / CANVAS).toFixed(6)}, ${(CELL_H / CANVAS).toFixed(6)}) + aUvOffset;
          gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: /* glsl */ `
        uniform sampler2D uAtlas;
        uniform float uOpacity;
        varying vec2 vUv;
        void main() {
          vec4 texel = texture2D(uAtlas, vUv);
          float alpha = texel.a * uOpacity;
          if (alpha < 0.004) discard;
          gl_FragColor = vec4(texel.rgb, alpha);
        }
      `,
    });

    this.mesh = new InstancedMesh(geometry, material, count);
    this.mesh.instanceMatrix.setUsage(DynamicDrawUsage);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 4;

    const width = LAYOUT.spacing * 0.94;
    const height = width * (CELL_H / CELL_W);
    elements.forEach((el, i) => {
      _pos.copy(gridPosition(el));
      _pos.z += 0.1; // sit just in front of the atom it stands for
      _m.compose(_pos, IDENTITY, _scale.set(width, height, 1));
      this.mesh.setMatrixAt(i, _m);
    });
    this.mesh.instanceMatrix.needsUpdate = true;
  }

  /** 1 = printed table, 0 = fully dissolved into atoms. */
  set opacity(value) {
    this.mesh.material.uniforms.uOpacity.value = value;
    this.mesh.visible = value > 0.004;
  }

  get opacity() {
    return this.mesh.material.uniforms.uOpacity.value;
  }
}
