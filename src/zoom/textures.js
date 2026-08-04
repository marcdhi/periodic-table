import { CanvasTexture, RepeatWrapping, SRGBColorSpace } from 'three';

/**
 * Every texture in the app is drawn here, at runtime, on a canvas — there are no
 * image files. Height fields are converted to normal maps with a Sobel pass so
 * surfaces catch the light properly instead of just being tinted.
 */

function canvasOf(size) {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  return canvas;
}

function wrap(texture, repeat = 1) {
  texture.wrapS = RepeatWrapping;
  texture.wrapT = RepeatWrapping;
  texture.repeat.set(repeat, repeat);
  return texture;
}

/** Sobel-filters a height canvas into a tangent-space normal map. */
function normalFromHeight(source, strength = 2.4) {
  const size = source.width;
  const src = source.getContext('2d').getImageData(0, 0, size, size).data;
  const out = canvasOf(size);
  const image = out.getContext('2d').createImageData(size, size);
  const at = (x, y) => src[((((y + size) % size) * size + ((x + size) % size)) << 2)] / 255;

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const dx =
        at(x - 1, y - 1) + 2 * at(x - 1, y) + at(x - 1, y + 1) -
        (at(x + 1, y - 1) + 2 * at(x + 1, y) + at(x + 1, y + 1));
      const dy =
        at(x - 1, y - 1) + 2 * at(x, y - 1) + at(x + 1, y - 1) -
        (at(x - 1, y + 1) + 2 * at(x, y + 1) + at(x + 1, y + 1));
      const nx = dx * strength;
      const ny = dy * strength;
      const length = Math.hypot(nx, ny, 1);
      const i = (y * size + x) << 2;
      image.data[i] = ((nx / length) * 0.5 + 0.5) * 255;
      image.data[i + 1] = ((ny / length) * 0.5 + 0.5) * 255;
      image.data[i + 2] = ((1 / length) * 0.5 + 0.5) * 255;
      image.data[i + 3] = 255;
    }
  }
  out.getContext('2d').putImageData(image, 0, 0);
  return out;
}

/**
 * Brushed metal: fine directional streaks plus a scatter of deeper scratches.
 * `scale` stretches the streaks — small values read as machining marks up close.
 */
export function brushedMetal(size = 512, streaks = 2600, scale = 1) {
  const height = canvasOf(size);
  const ctx = height.getContext('2d');
  ctx.fillStyle = '#808080';
  ctx.fillRect(0, 0, size, size);

  ctx.lineWidth = 1;
  for (let i = 0; i < streaks; i++) {
    const y = Math.random() * size;
    const length = (0.08 + Math.random() * 0.5) * size * scale;
    const x = Math.random() * size;
    const shade = 128 + (Math.random() - 0.5) * 90;
    ctx.strokeStyle = `rgb(${shade},${shade},${shade})`;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + length, y + (Math.random() - 0.5) * 2);
    ctx.stroke();
  }

  // A few deep scratches so the surface has incident, not just noise.
  ctx.lineWidth = 1.6;
  for (let i = 0; i < 14; i++) {
    const y = Math.random() * size;
    ctx.strokeStyle = Math.random() > 0.5 ? '#e8e8e8' : '#3a3a3a';
    ctx.beginPath();
    ctx.moveTo(Math.random() * size, y);
    ctx.lineTo(Math.random() * size, y + (Math.random() - 0.5) * 30);
    ctx.stroke();
  }

  const roughness = wrap(new CanvasTexture(height));
  const normal = wrap(new CanvasTexture(normalFromHeight(height, 1.6)));
  return { roughnessMap: roughness, normalMap: normal };
}

/**
 * Polycrystalline microstructure: a Voronoi mosaic of grains, each one shaded
 * slightly differently because its crystal planes catch the light at a different
 * angle. This is what a polished and etched metal actually looks like.
 */
export function grainStructure(size = 512, cells = 90) {
  const seeds = Array.from({ length: cells }, () => ({
    x: Math.random() * size,
    y: Math.random() * size,
    shade: 0.55 + Math.random() * 0.45,
  }));

  const height = canvasOf(size);
  const ctx = height.getContext('2d');
  const image = ctx.createImageData(size, size);

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      let best = Infinity;
      let second = Infinity;
      let shade = 0;
      for (const seed of seeds) {
        // Toroidal distance so the tile repeats without visible seams.
        let dx = Math.abs(seed.x - x);
        let dy = Math.abs(seed.y - y);
        if (dx > size / 2) dx = size - dx;
        if (dy > size / 2) dy = size - dy;
        const d = dx * dx + dy * dy;
        if (d < best) {
          second = best;
          best = d;
          shade = seed.shade;
        } else if (d < second) {
          second = d;
        }
      }
      // Darken toward the boundary, where the ridge between two cells lies.
      const edge = Math.min(1, (Math.sqrt(second) - Math.sqrt(best)) / 6);
      const value = shade * (0.35 + 0.65 * edge);
      const i = (y * size + x) << 2;
      image.data[i] = image.data[i + 1] = image.data[i + 2] = value * 255;
      image.data[i + 3] = 255;
    }
  }
  ctx.putImageData(image, 0, 0);

  return {
    map: wrap(Object.assign(new CanvasTexture(height), { colorSpace: SRGBColorSpace })),
    roughnessMap: wrap(new CanvasTexture(height)),
    normalMap: wrap(new CanvasTexture(normalFromHeight(height, 3.2))),
  };
}

// Both are shared by every object and surface that needs them; generating one of
// each is enough, and they are not cheap to build.
let brushedCache = null;
let grainCache = null;

export function sharedBrushedMetal() {
  if (!brushedCache) brushedCache = brushedMetal();
  return brushedCache;
}

export function sharedGrainStructure() {
  if (!grainCache) grainCache = grainStructure();
  return grainCache;
}
