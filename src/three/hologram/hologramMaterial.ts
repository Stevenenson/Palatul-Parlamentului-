import { Color, DoubleSide, ShaderMaterial, type Texture, Vector2 } from 'three'

/**
 * The hologram's material: two neighbouring videos that slide one after the other (`shift`), each kept at its own
 * proportions ("contain") and shown at its true colours: no tint, scan lines or flicker. A dark glass in the
 * hall's colour fills the rest of the panel; the carved gilded frame round the picture is geometry (`frame.ts`).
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
    depthWrite: false,
    side: DoubleSide,
  })
  return { material, uniforms }
}

/** Factorii prin care o imagine cu proporția `media` încape întreagă într-un panou cu proporția `panel`. */
export function containFit(media: number, panel: number, out: Vector2) {
  if (media > panel) out.set(1, media / panel)
  else out.set(panel / media, 1)
}
