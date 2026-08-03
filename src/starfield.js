import {
  AdditiveBlending,
  BufferGeometry,
  Color,
  Float32BufferAttribute,
  Points,
  PointsMaterial,
} from 'three';

/** A very faint dust of stars on a shell far behind the table, purely for depth. */
export function createStarfield(count = 2600, radius = 900) {
  const positions = new Float32Array(count * 3);
  const colors = new Float32Array(count * 3);
  const color = new Color();

  for (let i = 0; i < count; i++) {
    // Uniform on a sphere, then pushed out to a random depth in a thick shell.
    const u = Math.random() * 2 - 1;
    const theta = Math.random() * Math.PI * 2;
    const s = Math.sqrt(1 - u * u);
    const r = radius * (0.55 + Math.random() * 0.45);
    positions[i * 3] = Math.cos(theta) * s * r;
    positions[i * 3 + 1] = u * r;
    positions[i * 3 + 2] = Math.sin(theta) * s * r;

    const warmth = Math.random();
    color.setHSL(warmth < 0.8 ? 0.58 : 0.09, 0.35, 0.35 + Math.random() * 0.45);
    color.toArray(colors, i * 3);
  }

  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(positions, 3));
  geometry.setAttribute('color', new Float32BufferAttribute(colors, 3));

  const points = new Points(
    geometry,
    new PointsMaterial({
      size: 1.6,
      sizeAttenuation: true,
      vertexColors: true,
      transparent: true,
      opacity: 0.55,
      depthWrite: false,
      blending: AdditiveBlending,
    })
  );
  points.frustumCulled = false;
  return points;
}
