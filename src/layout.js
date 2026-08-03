import { Vector3 } from 'three';
import { LAYOUT, ATOM } from './config.js';

/**
 * Places an element in the classic 18-column grid, but pushed off the plane by a
 * smooth wave so the wall has parallax when the camera flies past it.
 */
export function gridPosition(el) {
  const rowY = el.row <= 7 ? el.row : el.row + LAYOUT.fBlockGap;
  return new Vector3(
    (el.col - 9.5) * LAYOUT.spacing,
    -(rowY - 5.1) * LAYOUT.rowSpacing,
    Math.sin(el.col * 0.55) * LAYOUT.depth + Math.cos(el.row * 0.8) * LAYOUT.depth * 0.8
  );
}

/**
 * Radius of shell `n` (1-based). `expansion` scales only the per-shell step, so a
 * focused atom fans its shells apart evenly instead of just scaling up.
 */
export function shellRadius(n, expansion = 1) {
  return ATOM.shellBase + ATOM.shellStep * n * expansion;
}

/** Nuclear radius grows with the cube root of the mass number, compressed to fit inside shell 1. */
export function nucleusRadius(nucleonCount) {
  return 0.045 + 0.055 * Math.cbrt(Math.max(1, nucleonCount));
}

/**
 * Deterministic packed-ball placement: a golden-angle spiral whose radius grows
 * as the cube root of the index, which distributes points evenly through the
 * volume instead of bunching them at the centre.
 */
const GOLDEN_ANGLE = Math.PI * (3 - Math.sqrt(5));
export function nucleonOffset(index, count, radius, out) {
  const t = count <= 1 ? 0 : (index + 0.5) / count;
  const r = radius * Math.cbrt(t);
  const phi = Math.acos(1 - 2 * t);
  const theta = GOLDEN_ANGLE * index;
  return out.set(
    r * Math.sin(phi) * Math.cos(theta),
    r * Math.sin(phi) * Math.sin(theta),
    r * Math.cos(phi)
  );
}
