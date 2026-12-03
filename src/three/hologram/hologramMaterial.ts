import {
  AdditiveBlending,
  BufferGeometry,
  Color,
  DoubleSide,
  Float32BufferAttribute,
  Points,
  PointsMaterial,
  ShaderMaterial,
  type Texture,
  Vector2,
} from 'three'

/**
 * The hologram's material: two neighbouring videos that slide one after the other (`shift`), each kept at its own
 * proportions ("contain") and shown at its true colours, with nothing drawn over it. A dark glass in the hall's
 * colour fills the rest of the panel. The hologram's look lives only around the picture (`createHaloMaterial`,
 * `createMotes`).
 */

const vertex = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`

const fragment = /* glsl */ `
  uniform sampler2D mapA;
  uniform sampler2D mapB;
  uniform vec2 fitA;
  uniform vec2 fitB;
  /** 1 for a video: three uploads video frames without sRGB decoding, so the shader decodes them itself. */
  uniform float decodeA;
  uniform float decodeB;
  uniform float shift;
  uniform float power;
  uniform float backing;
  uniform vec3 tint;
  varying vec2 vUv;

  vec3 toLinear(vec3 c) {
    return mix(c / 12.92, pow((c + 0.055) / 1.055, vec3(2.4)), step(0.04045, c));
  }

  vec4 contain(sampler2D map, vec2 uv, vec2 fit, float decode) {
    vec2 p = (uv - 0.5) * fit + 0.5;
    if (p.x < 0.0 || p.x > 1.0 || p.y < 0.0 || p.y > 1.0) return vec4(0.0);
    vec4 c = texture2D(map, p);
    if (decode > 0.5) c.rgb = toLinear(c.rgb);
    return c;
  }

  void main() {
    float x = vUv.x + shift;
    vec4 media = x < 1.0
      ? contain(mapA, vec2(x, vUv.y), fitA, decodeA)
      : contain(mapB, vec2(x - 1.0, vUv.y), fitB, decodeB);

    // Behind the picture (on a wall frame, beside an upright video) a dark glass in the hall's colour.
    vec3 glass = tint * 0.12;
    vec3 color = mix(glass, media.rgb, media.a);
    float alpha = mix(backing, 1.0, media.a);

    gl_FragColor = vec4(color, alpha * power);
    #include <colorspace_fragment>
  }
`

export type HologramUniforms = {
  mapA: { value: Texture | null }
  mapB: { value: Texture | null }
  fitA: { value: Vector2 }
  fitB: { value: Vector2 }
  decodeA: { value: number }
  decodeB: { value: number }
  shift: { value: number }
  power: { value: number }
  backing: { value: number }
  tint: { value: Color }
}

export function createHologramMaterial(accent: string, backing: number) {
  const uniforms: HologramUniforms = {
    mapA: { value: null },
    mapB: { value: null },
    fitA: { value: new Vector2(1, 1) },
    fitB: { value: new Vector2(1, 1) },
    decodeA: { value: 0 },
    decodeB: { value: 0 },
    shift: { value: 0 },
    power: { value: 0 },
    backing: { value: backing },
    // Tenta e culoarea sălii, deschisă spre alb ca filmarea să rămână lizibilă.
    tint: { value: new Color(accent).lerp(new Color('#e8f6ff'), 0.45) },
  }
  const material = new ShaderMaterial({
    uniforms,
    vertexShader: vertex,
    fragmentShader: fragment,
    transparent: true,
    // The panel writes depth: the ambient-occlusion pass (`Effects.tsx`) would otherwise read the hall behind it
    // and darken the video in bands that follow the columns and beams.
    depthWrite: true,
    side: DoubleSide,
  })
  return { material, uniforms }
}

/** Factorii prin care o imagine cu proporția `media` încape întreagă într-un panou cu proporția `panel`. */
export function containFit(media: number, panel: number, out: Vector2) {
  if (media > panel) out.set(1, media / panel)
  else out.set(panel / media, 1)
}

/**
 * A soft halo of light round the picture, in the hall's colour: drawn behind the panel, on a plane larger than
 * the picture by `margin`, fading out from the picture's edge. Also the glowing emitter on the plinth.
 */
export function createHaloMaterial(accent: string) {
  const color = new Color(accent).lerp(new Color('#dff2ff'), 0.55)
  const uniforms = {
    size: { value: new Vector2(1, 1) },
    margin: { value: 0.3 },
    power: { value: 0 },
    color: { value: color },
  }
  const material = new ShaderMaterial({
    uniforms,
    vertexShader: vertex,
    fragmentShader: /* glsl */ `
      uniform vec2 size;
      uniform float margin;
      uniform float power;
      uniform vec3 color;
      varying vec2 vUv;
      void main() {
        // Distance from the picture's edge, in metres (0 inside it).
        vec2 p = abs(vUv - 0.5) * (size + 2.0 * margin);
        float d = length(max(p - size * 0.5, 0.0));
        float glow = 1.0 - smoothstep(0.0, margin, d);
        gl_FragColor = vec4(color, glow * glow * 0.32 * power);
        #include <colorspace_fragment>
      }
    `,
    transparent: true,
    depthWrite: false,
    blending: AdditiveBlending,
    side: DoubleSide,
  })
  const emitter = new ShaderMaterial({
    uniforms,
    vertexShader: vertex,
    fragmentShader: /* glsl */ `
      uniform float power;
      uniform vec3 color;
      varying vec2 vUv;
      void main() {
        float r = length(vUv - 0.5) * 2.0;
        float glow = (1.0 - smoothstep(0.0, 1.0, r)) * 0.7 + (1.0 - smoothstep(0.86, 1.0, r)) * smoothstep(0.7, 0.86, r) * 0.6;
        gl_FragColor = vec4(color, glow * power);
        #include <colorspace_fragment>
      }
    `,
    transparent: true,
    depthWrite: false,
    blending: AdditiveBlending,
  })
  return {
    material,
    emitter,
    uniforms,
    dispose() {
      material.dispose()
      emitter.dispose()
    },
  }
}

/** A few faint motes of light rising slowly in the beam over a plinth (still with reduced motion). */
export function createMotes(accent: string, width: number) {
  const count = 26
  const radius = width * 0.2
  const rise = 0.75
  const seeds = Array.from({ length: count }, (_, i) => {
    const r = Math.sqrt(((i * 0.618) % 1) * 0.9) * radius
    const a = i * 2.399
    return { x: Math.cos(a) * r, z: Math.sin(a) * r, y: ((i * 0.37) % 1) * rise, speed: 0.08 + ((i * 0.53) % 1) * 0.1 }
  })
  const positions = new Float32Array(count * 3)
  const geometry = new BufferGeometry()
  geometry.setAttribute('position', new Float32BufferAttribute(positions, 3))
  const material = new PointsMaterial({
    color: new Color(accent).lerp(new Color('#ffffff'), 0.6),
    size: 0.06,
    transparent: true,
    opacity: 0,
    depthWrite: false,
    blending: AdditiveBlending,
  })
  const points = new Points(geometry, material)
  points.renderOrder = 2
  const write = () => {
    seeds.forEach((s, i) => {
      positions[i * 3] = s.x
      positions[i * 3 + 1] = s.y
      positions[i * 3 + 2] = s.z
    })
    geometry.getAttribute('position').needsUpdate = true
  }
  write()
  return {
    points,
    update(dt: number, power: number, still: boolean) {
      material.opacity = 0.55 * power
      if (still || power < 0.01) return
      for (const s of seeds) s.y = (s.y + s.speed * dt) % rise
      write()
    },
    dispose() {
      geometry.dispose()
      material.dispose()
    },
  }
}
