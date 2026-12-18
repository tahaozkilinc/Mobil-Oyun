import * as THREE from 'three';
import { theme } from './theme';

const vertexShader = /* glsl */ `
  varying vec3 vNormal;
  varying vec3 vViewDir;
  varying vec2 vUv;
  varying vec3 vWorldPos;
  void main() {
    vec4 worldPos = modelMatrix * vec4(position, 1.0);
    #ifdef USE_INSTANCING
      worldPos = modelMatrix * instanceMatrix * vec4(position, 1.0);
      vNormal = normalize(mat3(modelMatrix) * mat3(instanceMatrix) * normal);
    #else
      vNormal = normalize(mat3(modelMatrix) * normal);
    #endif
    vViewDir = normalize(cameraPosition - worldPos.xyz);
    vWorldPos = worldPos.xyz;
    vUv = uv;
    gl_Position = projectionMatrix * viewMatrix * worldPos;
  }
`;

const fragmentShader = /* glsl */ `
  uniform vec3 uColor;
  uniform sampler2D uMap;
  uniform float uUseMap;
  uniform vec3 uLightDir;
  uniform vec3 uLightColor;
  uniform vec3 uAmbientTop;
  uniform vec3 uAmbientBottom;
  uniform float uGloss;
  uniform float uRim;
  uniform float uOpacity;
  uniform vec3 uFlashColor;
  uniform float uFlash;
  uniform float uSweep;
  uniform float uSweepGain;
  varying vec3 vNormal;
  varying vec3 vViewDir;
  varying vec2 vUv;
  varying vec3 vWorldPos;
  void main() {
    vec3 n = normalize(vNormal);
    vec3 l = normalize(uLightDir);
    vec3 base = uColor;
    if (uUseMap > 0.5) base *= texture2D(uMap, vUv).rgb;
    float ndl = dot(n, l);
    float bands = smoothstep(-0.02, 0.06, ndl) * 0.55 + smoothstep(0.42, 0.5, ndl) * 0.3;
    vec3 ambient = mix(uAmbientBottom, uAmbientTop, n.y * 0.5 + 0.5);
    vec3 color = base * (ambient * 0.75 + uLightColor * bands);
    vec3 h = normalize(l + vViewDir);
    float spec = pow(max(dot(n, h), 0.0), 60.0);
    color += uGloss * smoothstep(0.35, 0.45, spec) * 0.55;
    float rim = 1.0 - max(dot(n, vViewDir), 0.0);
    color += uRim * smoothstep(0.6, 0.8, rim) * 0.3 * uLightColor;
    // End-of-level shine: a soft diagonal band of light sweeping across glossy faces.
    float band = 1.0 - smoothstep(0.0, 0.55, abs(vWorldPos.x - vWorldPos.z * 0.6 - uSweep));
    color += uSweepGain * band * max(n.y, 0.0) * 0.45;
    color = mix(color, uFlashColor, uFlash);
    gl_FragColor = vec4(color, uOpacity);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

export interface ToonOptions {
  readonly color: THREE.ColorRepresentation;
  readonly map?: THREE.Texture | null;
  readonly gloss?: number;
  readonly rim?: number;
  readonly opacity?: number;
  readonly side?: THREE.Side;
}

export type ToonMaterial = THREE.ShaderMaterial & {
  uniforms: {
    uColor: THREE.IUniform<THREE.Color>;
    uMap: THREE.IUniform<THREE.Texture | null>;
    uUseMap: THREE.IUniform<number>;
    uOpacity: THREE.IUniform<number>;
    uFlash: THREE.IUniform<number>;
    uFlashColor: THREE.IUniform<THREE.Color>;
    uGloss: THREE.IUniform<number>;
  };
};

/** Shared light uniforms so a theme change relights every material at once. */
const lightUniforms = {
  uLightDir: { value: new THREE.Vector3() },
  uLightColor: { value: new THREE.Color() },
  uAmbientTop: { value: new THREE.Color() },
  uAmbientBottom: { value: new THREE.Color() },
};

/**
 * Scene-wide effect uniforms shared by every toon material: the shine sweep position (world units
 * along the x - 0.6 z diagonal) and its strength.
 */
export const sweepUniforms = {
  uSweep: { value: -100 },
  uSweepGain: { value: 0 },
};

export function syncLightUniforms(): void {
  const { light } = theme();
  lightUniforms.uLightDir.value.set(...light.direction).normalize();
  lightUniforms.uLightColor.value.set(light.color);
  lightUniforms.uAmbientTop.value.set(light.ambientTop);
  lightUniforms.uAmbientBottom.value.set(light.ambientBottom);
}
syncLightUniforms();

export function createToonMaterial(options: ToonOptions): ToonMaterial {
  const t = theme().toon;
  const opacity = options.opacity ?? 1;
  const material = new THREE.ShaderMaterial({
    vertexShader,
    fragmentShader,
    transparent: opacity < 1,
    side: options.side ?? THREE.FrontSide,
    uniforms: {
      ...lightUniforms,
      ...sweepUniforms,
      uColor: { value: new THREE.Color(options.color) },
      uMap: { value: options.map ?? null },
      uUseMap: { value: options.map ? 1 : 0 },
      uGloss: { value: options.gloss ?? t.gloss },
      uRim: { value: options.rim ?? t.rim },
      uOpacity: { value: opacity },
      uFlash: { value: 0 },
      uFlashColor: { value: new THREE.Color('#fff3c4') },
    },
  });
  return material as ToonMaterial;
}

const outlineVertex = /* glsl */ `
  uniform float uWidth;
  void main() {
    vec3 pushed = position + normal * uWidth;
    #ifdef USE_INSTANCING
      gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(pushed, 1.0);
    #else
      gl_Position = projectionMatrix * modelViewMatrix * vec4(pushed, 1.0);
    #endif
  }
`;

const outlineFragment = /* glsl */ `
  uniform vec3 uColor;
  uniform float uOpacity;
  void main() {
    gl_FragColor = vec4(uColor, uOpacity);
    #include <colorspace_fragment>
  }
`;

/** Inverted-hull outline: the back faces of a slightly inflated copy, drawn in ink. */
export function createOutlineMaterial(width = theme().outline.width): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    vertexShader: outlineVertex,
    fragmentShader: outlineFragment,
    side: THREE.BackSide,
    uniforms: {
      uWidth: { value: width },
      uColor: { value: new THREE.Color(theme().outline.color) },
      uOpacity: { value: 1 },
    },
  });
}
