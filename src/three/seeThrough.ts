/**
 * A window through whatever stands between the camera and a watched pet: there, most pixels of anything
 * nearer than the pet are left out. It is done in the shaders, so it works however the tree was put together.
 */
import * as THREE from 'three';

/** One set for every material: the window moves by changing these. */
export const cut = {
  /** 0 nothing is cut, 1 the window is fully open. */
  uCut: { value: 0 },
  /** The window's middle and half-size, in clip space, and the depth of the pet's near side. */
  uCutAt: { value: new THREE.Vector2() },
  uCutSize: { value: new THREE.Vector2(1, 1) },
  uCutNear: { value: 0 },
};

/** Below this is the snow and what lies on it, which hides nothing and would leave a hole. */
const GROUND = 0.06;
const done = new WeakSet<THREE.Material>();

export function cutShader(shader: { vertexShader: string; fragmentShader: string; uniforms: Record<string, unknown> }) {
  // a shader put together some other way is left as it is
  if (!shader.vertexShader.includes('#include <project_vertex>')) return;
  Object.assign(shader.uniforms, cut);
  shader.vertexShader = `varying vec3 vCutClip;\nvarying float vCutY;\n${shader.vertexShader.replace('#include <project_vertex>', `#include <project_vertex>
  vec4 cutPoint = vec4(transformed, 1.0);
  #ifdef USE_INSTANCING
    cutPoint = instanceMatrix * cutPoint;
  #endif
  vCutY = (modelMatrix * cutPoint).y;
  vCutClip = gl_Position.xyw;`)}`;
  shader.fragmentShader = `uniform float uCut;\nuniform float uCutNear;\nuniform vec2 uCutAt;\nuniform vec2 uCutSize;\nvarying vec3 vCutClip;\nvarying float vCutY;\n${shader.fragmentShader.replace('void main() {', `void main() {
  if (uCut > 0.0 && vCutClip.z < uCutNear && vCutY > ${GROUND}) {
    float inside = 1.0 - smoothstep(0.75, 1.0, length((vCutClip.xy / vCutClip.z - uCutAt) / uCutSize));
    float grain = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
    if (grain < inside * uCut * 0.92) discard;
  }`)}`;
}

/** Readies every material under `root` that can stand in the way, once each. */
export function letThrough(root: THREE.Object3D, spared: ReadonlySet<THREE.Object3D>) {
  if (spared.has(root)) return;
  const own = (root as THREE.Mesh).material;
  for (const material of Array.isArray(own) ? own : own ? [own] : []) {
    if (done.has(material) || (material as THREE.SpriteMaterial).isSpriteMaterial) continue;
    done.add(material);
    const compile = material.onBeforeCompile, key = material.customProgramCacheKey.bind(material);
    material.onBeforeCompile = (shader, renderer) => {
      compile.call(material, shader, renderer);
      cutShader(shader);
    };
    // three's own key is the text of the hook, which is now the same wrapper for all: keep the one it had
    const plain = material.customProgramCacheKey === THREE.Material.prototype.customProgramCacheKey;
    const source = compile.toString();
    material.customProgramCacheKey = () => `${plain ? source : key()}|cut`;
    material.needsUpdate = true;
  }
  for (const child of root.children) letThrough(child, spared);
}
