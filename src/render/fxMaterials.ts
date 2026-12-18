import * as THREE from 'three';

/** Seconds since start; every animated shader reads this one uniform. */
export const timeUniform = { value: 0 };

const colorspace = /* glsl */ `
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
`;

const ribbonVertex = /* glsl */ `
  varying vec2 vUv;
  varying vec3 vWorldPos;
  void main() {
    vUv = uv;
    vec4 world = modelMatrix * vec4(position, 1.0);
    vWorldPos = world.xyz;
    gl_Position = projectionMatrix * viewMatrix * world;
  }
`;

export type FxMaterial = THREE.ShaderMaterial & {
  uniforms: Record<string, THREE.IUniform<unknown>> & {
    uColor: THREE.IUniform<THREE.Color>;
    uOpacity: THREE.IUniform<number>;
  };
};

/** Marching dashed edge for empty slots; uGlow lifts it when the current cut would fit here. */
export function createSlotMarkerMaterial(
  color: THREE.ColorRepresentation,
  glow: THREE.ColorRepresentation,
): FxMaterial {
  return new THREE.ShaderMaterial({
    vertexShader: ribbonVertex,
    fragmentShader: /* glsl */ `
      uniform vec3 uColor;
      uniform vec3 uGlowColor;
      uniform float uGlow;
      uniform float uOpacity;
      uniform float uTime;
      varying vec2 vUv;
      void main() {
        float dash = step(0.45, fract(vUv.x * 5.0 - uTime * 0.6));
        float edge = 1.0 - smoothstep(0.35, 1.0, vUv.y);
        float pulse = 0.75 + 0.25 * sin(uTime * 3.0);
        vec3 col = mix(uColor, uGlowColor, uGlow);
        float a = edge * mix(0.35 + 0.65 * dash, 1.0, uGlow) * pulse * uOpacity;
        gl_FragColor = vec4(col, a);
        ${colorspace}
      }
    `,
    uniforms: {
      uColor: { value: new THREE.Color(color) },
      uGlowColor: { value: new THREE.Color(glow) },
      uGlow: { value: 0 },
      uOpacity: { value: 1 },
      uTime: timeUniform,
    },
    transparent: true,
    depthWrite: false,
  }) as FxMaterial;
}

/** Soft darkening along walls and obstacles, standing in for ambient occlusion. */
export function createAoMaterial(strength = 0.32): FxMaterial {
  return new THREE.ShaderMaterial({
    vertexShader: ribbonVertex,
    fragmentShader: /* glsl */ `
      uniform vec3 uColor;
      uniform float uOpacity;
      varying vec2 vUv;
      void main() {
        float a = pow(1.0 - clamp(vUv.y, 0.0, 1.0), 2.2) * uOpacity;
        gl_FragColor = vec4(uColor, a);
        ${colorspace}
      }
    `,
    uniforms: {
      uColor: { value: new THREE.Color('#1c1a33') },
      uOpacity: { value: strength },
    },
    transparent: true,
    depthWrite: false,
  }) as FxMaterial;
}

/**
 * Grout that floods in along the room diagonal: fragments beyond uReveal are discarded and a wet
 * bright edge leads the front.
 */
export function createGroutMaterial(color: THREE.ColorRepresentation): FxMaterial {
  return new THREE.ShaderMaterial({
    vertexShader: ribbonVertex,
    fragmentShader: /* glsl */ `
      uniform vec3 uColor;
      uniform float uOpacity;
      uniform float uReveal;
      varying vec3 vWorldPos;
      void main() {
        float front = vWorldPos.x - vWorldPos.z * 0.5;
        if (front > uReveal) discard;
        float wet = 1.0 - smoothstep(0.0, 0.6, uReveal - front);
        vec3 col = mix(uColor, uColor * 0.82, wet) + wet * 0.12;
        gl_FragColor = vec4(col, uOpacity);
        ${colorspace}
      }
    `,
    uniforms: {
      uColor: { value: new THREE.Color(color) },
      uOpacity: { value: 1 },
      uReveal: { value: -100 },
    },
    polygonOffset: true,
    polygonOffsetFactor: -1,
  }) as FxMaterial;
}

/** Cartoon water: banded depth colour with drifting highlight streaks. */
export function createWaterMaterial(
  shallow: THREE.ColorRepresentation,
  deep: THREE.ColorRepresentation,
): FxMaterial {
  return new THREE.ShaderMaterial({
    vertexShader: ribbonVertex,
    fragmentShader: /* glsl */ `
      uniform vec3 uColor;
      uniform vec3 uDeep;
      uniform float uOpacity;
      uniform float uTime;
      varying vec3 vWorldPos;
      void main() {
        vec2 p = vWorldPos.xz;
        float w = sin(p.x * 3.1 + uTime * 1.2) * 0.5 + sin(p.y * 4.3 - uTime * 0.9) * 0.5;
        float streak = step(0.82, sin(p.x * 5.0 + p.y * 2.0 + w * 1.5 + uTime * 0.7));
        vec3 col = mix(uDeep, uColor, 0.55 + 0.25 * w);
        col = mix(col, vec3(1.0), streak * 0.55);
        gl_FragColor = vec4(col, uOpacity);
        ${colorspace}
      }
    `,
    uniforms: {
      uColor: { value: new THREE.Color(shallow) },
      uDeep: { value: new THREE.Color(deep) },
      uOpacity: { value: 1 },
      uTime: timeUniform,
    },
  }) as FxMaterial;
}

/**
 * Cut preview line: a solid bright core with a dark outline, so it reads on light and dark tiles
 * alike, and lighter dashes marching along it so a still finger still reads as "live".
 */
export function createCutLineMaterial(color: THREE.ColorRepresentation): FxMaterial {
  return new THREE.ShaderMaterial({
    vertexShader: ribbonVertex,
    fragmentShader: /* glsl */ `
      uniform vec3 uColor;
      uniform float uOpacity;
      uniform float uDash;
      uniform float uTime;
      varying vec2 vUv;
      void main() {
        float y = abs(vUv.y - 0.5) * 2.0;
        float body = 1.0 - smoothstep(0.82, 1.0, y);
        float core = 1.0 - smoothstep(0.42, 0.58, y);
        float d = fract(vUv.x / uDash - uTime * 1.5);
        float dash = step(0.5, d);
        vec3 lit = mix(uColor, vec3(1.0), dash * 0.55);
        vec3 col = mix(vec3(0.07, 0.09, 0.16), lit, core);
        gl_FragColor = vec4(col, body * mix(0.8, 1.0, core) * uOpacity);
        ${colorspace}
      }
    `,
    uniforms: {
      uColor: { value: new THREE.Color(color) },
      uOpacity: { value: 1 },
      uDash: { value: 0.12 },
      uTime: timeUniform,
    },
    transparent: true,
    side: THREE.DoubleSide,
    depthWrite: false,
    depthTest: false,
  }) as FxMaterial;
}

/** Plain textured or coloured transparent quad material (shadows, decals). */
export function createDecalMaterial(
  map: THREE.Texture | null,
  color: THREE.ColorRepresentation,
  opacity = 1,
): THREE.MeshBasicMaterial {
  return new THREE.MeshBasicMaterial({ map, color, transparent: true, opacity, depthWrite: false });
}
