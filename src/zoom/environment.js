/**
 * The generated lighting probe. It is applied per material rather than through
 * `scene.environment`, because the periodic table's atoms are emissive and get
 * washed out by image-based lighting — only the solid objects of the zoom
 * journey should be lit by it.
 */
let envMap = null;

export function setEnvironment(texture) {
  envMap = texture;
}

/** Attaches the probe to a material, if one has been generated yet. */
export function lit(material, intensity = 1) {
  if (envMap) {
    material.envMap = envMap;
    material.envMapIntensity = intensity;
  }
  return material;
}
