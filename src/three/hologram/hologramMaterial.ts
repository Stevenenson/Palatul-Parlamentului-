import { Color, DoubleSide, ShaderMaterial, type Texture, Vector2 } from 'three'

/**
 * The hologram's material: two neighbouring videos that slide one after the other (`shift`), each kept at its own
 * proportions ("contain") and shown at its true colours: no tint, scan lines or flicker. A thin gilded frame runs
 * round the picture, and a dark glass in the hall's colour fills the rest of the panel.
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
  /** Panel width / height, so the frame is as thick on the sides as at the top. */
  uniform float panelAspect;
  uniform float shift;
  uniform float power;
  uniform float backing;
  uniform vec3 tint;
  uniform vec3 gold;
  varying vec2 vUv;

  /** The frame's width, as a share of the panel's height; the picture sits inside it. */
  const float FRAME = 0.014;

  vec3 toLinear(vec3 c) {
    return mix(c / 12.92, pow((c + 0.055) / 1.055, vec3(2.4)), step(0.04045, c));
  }

  /**
   * One video "contained" in the panel, inset by the frame. Returns the picture (alpha 1 inside it) and, in
   * band, how far outside the picture this point is, in frame widths (0 at its edge, 1 at the frame's outer edge).
   */
  vec4 contain(sampler2D map, vec2 uv, vec2 fit, float decode, out float band) {
    vec2 margin = vec2(FRAME / panelAspect, FRAME) * 2.0;
    vec2 scale = fit / (1.0 - margin);
    vec2 p = (uv - 0.5) * scale + 0.5;
    // Distance outside the picture, measured in panel heights.
    vec2 out2 = max(abs(p - 0.5) - 0.5, 0.0) / scale * vec2(panelAspect, 1.0);
    band = length(out2) / FRAME;
    if (p.x < 0.0 || p.x > 1.0 || p.y < 0.0 || p.y > 1.0) return vec4(0.0);
    vec4 c = texture2D(map, p);
    if (decode > 0.5) c.rgb = toLinear(c.rgb);
    return c;
  }

  void main() {
    float x = vUv.x + shift;
    float band;
    vec4 media = x < 1.0
      ? contain(mapA, vec2(x, vUv.y), fitA, decodeA, band)
      : contain(mapB, vec2(x - 1.0, vUv.y), fitB, decodeB, band);

    // A thin gilded frame round the picture: a darker outer rim, the gold, and a fine light line inside.
    float inFrame = 1.0 - step(1.0, band);
    vec3 frame = gold * (0.78 + 0.32 * smoothstep(0.15, 0.6, band) * (1.0 - smoothstep(0.65, 1.0, band)));
    frame = mix(frame, vec3(1.0, 0.96, 0.86), (1.0 - smoothstep(0.0, 0.14, band)) * 0.7);
    frame = mix(frame, gold * 0.55, smoothstep(0.88, 1.0, band));

    // Behind the picture (on a wall frame, beside an upright video) a dark glass in the hall's colour.
    vec3 glass = tint * 0.12;
    vec3 color = mix(glass, media.rgb, media.a);
    color = mix(color, frame, inFrame * (1.0 - media.a));
    float alpha = max(mix(backing, 1.0, media.a), inFrame);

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
  panelAspect: { value: number }
  shift: { value: number }
  power: { value: number }
  backing: { value: number }
  tint: { value: Color }
  gold: { value: Color }
}

export function createHologramMaterial(accent: string, backing: number) {
  const uniforms: HologramUniforms = {
    mapA: { value: null },
    mapB: { value: null },
    fitA: { value: new Vector2(1, 1) },
    fitB: { value: new Vector2(1, 1) },
    decodeA: { value: 0 },
    decodeB: { value: 0 },
    panelAspect: { value: 1 },
    shift: { value: 0 },
    power: { value: 0 },
    backing: { value: backing },
    // Tenta e culoarea sălii, deschisă spre alb ca filmarea să rămână lizibilă.
    tint: { value: new Color(accent).lerp(new Color('#e8f6ff'), 0.45) },
    // The palace's gilding, as in the halls' gold (`MATERIALS.gold` in `rooms/kit.ts`), a touch warmer.
    gold: { value: new Color('#cfae62') },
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
