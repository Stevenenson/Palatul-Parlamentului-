import { useEffect, useLayoutEffect, useMemo, useRef } from 'react'
import { type ThreeEvent, useFrame, useThree } from '@react-three/fiber'
import {
  Color,
  type Group,
  MathUtils,
  type Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  Object3D,
  ShaderMaterial,
  SRGBColorSpace,
  type SpotLight,
  type Texture,
  TextureLoader,
  Vector2,
  Vector3,
} from 'three'
import type { RoomSpec } from '../../content/rooms'
import { stopOfRoom } from '../../content/stops'
import { swipeCancel } from '../../state/swipe'
import { exhibitButtons } from '../../state/exhibitNav'
import { live, useTour, wrapIndex } from '../../state/tour'
import { containFit } from '../hologram/hologramMaterial'
import { NARROW_WIDTH } from '../poses'
import { BASE, buildModel, createModelMaterials, FIT } from './plasterModels'

/**
 * The plinth: a slim white block under a wider cap, which carries the turntable. Its height is in the layout. The
 * model stands larger than the plinth is wide (`scale` in the layout), as a bust stands on a narrow pedestal.
 */
const PLINTH = { body: 0.66, cap: 0.98, capHeight: 0.06 }
/** The turntable plate in the room: as wide as the cap allows. */
const PLATE = PLINTH.cap - 0.04
/** How far outside the frame's edge (wide screens) or inside it (phones) the ← → buttons sit (m). */
const ARROW_OUT = 0.55
const ARROW_IN = -0.5

/** How fast the model turns on its own while nobody holds it (radians a second). */
const SPIN = 0.32
/** Radians per pixel of drag. */
const DRAG_TURN = 0.011
/** The photo's frame: the white mount around the print and the thin dark moulding around both (m). */
const MOUNT = 0.12
const MOULDING = 0.05
const MOUNT_COLOR = '#efece6'
/** A spot over the plinth and one over the photo; at zero outside the room. */
const MODEL_SPOT = 30
const PHOTO_SPOT = 16

/**
 * Where things stand, relative to the room's floor centre. The camera's framing centres this room (`framingAt`), so
 * x = 0 is the middle of the screen. Wide screens: the photo large in the middle of the wall, above the card; a tall
 * plinth close to the camera in the lower left corner, where the room's panel would be (this room has none). Narrow
 * ones (phones): the photo across the top, the plinth in front of it to the left, its model just above the card.
 */
function layoutFor(room: RoomSpec, narrow: boolean, width: number, height: number) {
  const [, hy, hz] = room.hologram.at
  // Short screens (a small phone, a phone held sideways): the top bar takes more of the height, so the photo is a
  // little smaller and lower, its top clear of the bar.
  const tight = MathUtils.clamp((narrow ? 760 - height : 720 - height) / 330, 0, 1)
  // Narrow but less tall screens (a narrow window, a small tablet upright) keep the phone's view across, so they see
  // less in height: the photo shrinks towards the point the camera looks at, and the plinth steps back (higher on the
  // screen), so both keep their places above the card. 1 on a phone (390 × 844).
  const fit = MathUtils.clamp(0.462 / Math.max(0.1, width / Math.max(1, height)), 0.6, 1)
  const look = 2.55
  return narrow
    ? {
        photo: { x: 0, y: look + (4.0 - 0.45 * tight - look) * fit, z: hz, w: 7.0 * fit, h: 4.6 * (1 - 0.18 * tight) * fit },
        plinth: { x: -0.55 * fit, z: -6.6 - 3.2 * (1 - fit), h: 1.45, scale: 1.4 },
      }
    : {
        photo: { x: 0, y: hy - 0.3 * tight, z: hz, w: room.hologram.width, h: 3.4 * (1 - 0.2 * tight) },
        plinth: { x: -2.0, z: -8.9, h: 1.05, scale: 1.6 },
      }
}

/** The shortest distance from the slide position to slide `i`, counted around the ring of `count` slides. */
function ringDistance(position: number, i: number, count: number) {
  let d = (((position - i) % count) + count) % count
  if (d > count / 2) d -= count
  return d
}

/**
 * The print: two photos in one opaque plane, each fitted inside it with the mount's colour around, mixed by `shift`.
 * One plane instead of two overlapping see-through ones: nothing to sort or to flicker while the photos change.
 */
function createPrintMaterial() {
  const uniforms = {
    mapA: { value: null as Texture | null },
    mapB: { value: null as Texture | null },
    fitA: { value: new Vector2(1, 1) },
    fitB: { value: new Vector2(1, 1) },
    shift: { value: 0 },
    mount: { value: new Color(MOUNT_COLOR) },
  }
  const material = new ShaderMaterial({
    uniforms,
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform sampler2D mapA;
      uniform sampler2D mapB;
      uniform vec2 fitA;
      uniform vec2 fitB;
      uniform float shift;
      uniform vec3 mount;
      varying vec2 vUv;
      vec3 sampleFit(sampler2D map, vec2 fit) {
        vec2 uv = (vUv - 0.5) * fit + 0.5;
        // A soft edge of half a texel's worth, so the print's border does not shimmer.
        vec2 edge = smoothstep(vec2(0.0), vec2(0.004), uv) * smoothstep(vec2(0.0), vec2(0.004), 1.0 - uv);
        return mix(mount, texture2D(map, clamp(uv, 0.0, 1.0)).rgb, edge.x * edge.y);
      }
      void main() {
        vec3 a = sampleFit(mapA, fitA);
        vec3 b = sampleFit(mapB, fitB);
        // Through the paper of the mount, not a double exposure: the old photo fades out in the first half of the
        // change, the new one in during the second.
        float outA = 1.0 - smoothstep(0.0, 0.5, shift);
        float inB = smoothstep(0.5, 1.0, shift);
        gl_FragColor = vec4(mount * (1.0 - outA - inB) + a * outA + b * inB, 1.0);
        #include <colorspace_fragment>
      }
    `,
  })
  return { material, uniforms }
}

/**
 * The 1:1 models room: in the middle of the back wall the archive photo of the slide in front, large and framed;
 * in the corner a tall white plinth with the model of the same part on a dark turntable plate, turning slowly.
 * Changing the slide (the card, ← →, a swipe) blends one photo into the next while the frame takes the new shape,
 * and swaps the model: the old one sinks into the plinth, then the next rises. A drag on the model turns it; a click
 * opens it in the full-size viewer (`ui/ModelViewer.tsx`); a click on the photo opens the photo full size (the card's
 * dialog, through `fullRequest`).
 */
export function ModelExhibit({ room, index }: { room: RoomSpec; index: number }) {
  const group = useRef<Group>(null)
  const recordings = room.recordings
  const count = recordings.length
  const size = useThree((three) => three.size)
  const gl = useThree((three) => three.gl)
  const camera = useThree((three) => three.camera)
  const projected = useMemo(() => new Vector3(), [])
  // The same rule as the card's phone layout (CSS) and the camera's framing (`framingAt`): by width.
  const narrow = size.width <= NARROW_WIDTH
  const layout = layoutFor(room, narrow, size.width, size.height)
  const [fx, fy, fz] = room.floor
  const top = fy + layout.plinth.h

  // The photos' textures and shapes (width / height, known once each has loaded).
  const photos = useMemo(() => {
    const loader = new TextureLoader()
    return recordings.map((recording) => {
      const photo = { aspect: 4 / 3, texture: null as unknown as Texture }
      photo.texture = loader.load(recording.media.src, (texture) => {
        const image = texture.image as { width: number; height: number }
        if (image.height > 0) photo.aspect = image.width / image.height
        // Sent to the GPU now, not on the first change to this photo (a stutter in the middle of the blend).
        gl.initTexture(texture)
      })
      photo.texture.colorSpace = SRGBColorSpace
      return photo
    })
  }, [recordings, gl])
  useEffect(
    () => () => {
      for (const photo of photos) photo.texture.dispose()
    },
    [photos],
  )

  const print = useMemo(() => createPrintMaterial(), [])
  const mountMaterial = useMemo(() => new MeshBasicMaterial({ color: MOUNT_COLOR }), [])
  const mouldingMaterial = useMemo(() => new MeshStandardMaterial({ color: '#1c1d1e', roughness: 0.55 }), [])
  const plinthMaterial = useMemo(() => new MeshStandardMaterial({ color: '#ecebe8', roughness: 0.95 }), [])
  // An unseen block around the model takes the pointer, so it is easy to grab between balusters or under the arch.
  const hitMaterial = useMemo(() => new MeshBasicMaterial({ colorWrite: false, depthWrite: false }), [])
  const finishes = useMemo(() => createModelMaterials(gl), [gl])
  const models = useMemo(() => recordings.map((recording) => (recording.model ? buildModel(recording.model) : null)), [recordings])
  useEffect(
    () => () => {
      for (const parts of models) for (const part of parts ?? []) part.geometry.dispose()
    },
    [models],
  )
  useEffect(
    () => () => {
      for (const material of [print.material, mountMaterial, mouldingMaterial, plinthMaterial, hitMaterial]) material.dispose()
    },
    [print, mountMaterial, mouldingMaterial, plinthMaterial, hitMaterial],
  )
  useEffect(() => () => finishes.dispose(), [finishes])

  const printMesh = useRef<Mesh>(null)
  const mountMesh = useRef<Mesh>(null)
  const mouldingMesh = useRef<Mesh>(null)
  const modelGroups = useRef<(Group | null)[]>([])
  const spinner = useRef<Group>(null)
  const state = useRef({ position: 0, power: 0, asleep: false, yaw: 0.5 })

  // A drag on the model turns it; window listeners, so the drag goes on when the pointer leaves the model.
  const grab = useRef<{ id: number; x: number } | null>(null)
  useEffect(() => {
    const onMove = (event: PointerEvent) => {
      const held = grab.current
      if (!held || event.pointerId !== held.id) return
      state.current.yaw += (event.clientX - held.x) * DRAG_TURN
      held.x = event.clientX
    }
    const onUp = (event: PointerEvent) => {
      if (grab.current?.id !== event.pointerId) return
      grab.current = null
      live.grab = false
    }
    window.addEventListener('pointermove', onMove)
    window.addEventListener('pointerup', onUp)
    window.addEventListener('pointercancel', onUp)
    return () => {
      window.removeEventListener('pointermove', onMove)
      window.removeEventListener('pointerup', onUp)
      window.removeEventListener('pointercancel', onUp)
    }
  }, [])

  /** The slide in front, if the tour has settled in this room; `null` while it flies or is elsewhere. */
  const inFront = () => {
    const { stop, settled, flying, recording } = useTour.getState()
    if (stop !== stopOfRoom(index) || !settled || flying) return null
    return recordings[wrapIndex(Math.round(recording[index]), count)]
  }
  const grabModel = (event: ThreeEvent<PointerEvent>) => {
    if (!inFront() || event.button !== 0) return
    event.stopPropagation()
    // The scene's own drag in a room swipes to the next slide: not while the model is held.
    live.grab = true
    swipeCancel()
    grab.current = { id: event.pointerId, x: event.clientX }
  }
  const clickModel = (event: ThreeEvent<MouseEvent>) => {
    const item = inFront()
    if (!item?.model || event.delta > 6) return
    event.stopPropagation()
    useTour.getState().set({ modelView: item.id })
  }
  const clickPhoto = (event: ThreeEvent<MouseEvent>) => {
    const item = inFront()
    if (!item || event.delta > 6) return
    event.stopPropagation()
    useTour.getState().set({ fullRequest: item.id })
  }

  // The hand over the photo, an open hand over the model; checked every frame, as in the halls (`Holograms`).
  const hover = useRef<'photo' | 'model' | null>(null)
  const cursor = useRef('')
  useFrame(() => {
    const want = grab.current ? 'grabbing' : hover.current && inFront() ? (hover.current === 'photo' ? 'pointer' : 'grab') : ''
    if (want === cursor.current) return
    cursor.current = want
    gl.domElement.style.cursor = want
  })

  // The spots: always mounted (a light that comes and goes recompiles every lit material), at zero away from here.
  const modelSpot = useRef<SpotLight>(null)
  const photoSpot = useRef<SpotLight>(null)
  const targets = useMemo(() => [new Object3D(), new Object3D()], [])
  const plinthX = fx + layout.plinth.x
  const plinthZ = fz + layout.plinth.z
  const photoX = fx + layout.photo.x
  const photoY = fy + layout.photo.y
  const photoZ = fz + layout.photo.z
  useLayoutEffect(() => {
    targets[0].position.set(plinthX, top + 0.4, plinthZ)
    targets[1].position.set(photoX, photoY, photoZ)
    for (const target of targets) target.updateMatrixWorld()
    if (modelSpot.current) modelSpot.current.target = targets[0]
    if (photoSpot.current) photoSpot.current.target = targets[1]
  }, [targets, top, plinthX, plinthZ, photoX, photoY, photoZ])

  /** Moves a ← → button onto a point of the scene, by whole pixels, holding still under the pointer (`BoardNav`). */
  const placeArrow = (button: HTMLElement | null, show: boolean, x: number, y: number, z: number) => {
    if (!button) return
    let visible = show
    if (visible) {
      projected.set(x, y, z).project(camera)
      const px = Math.round(MathUtils.clamp((projected.x * 0.5 + 0.5) * size.width, 34, size.width - 34))
      const py = Math.round(MathUtils.clamp((-projected.y * 0.5 + 0.5) * size.height, 100, size.height - 34))
      const dx = Math.abs(px - Number(button.dataset.x ?? -999))
      const dy = Math.abs(py - Number(button.dataset.y ?? -999))
      const still = button.dataset.held !== undefined && dx < 6 && dy < 6
      if (!still && (dx >= 1 || dy >= 1)) {
        button.dataset.x = String(px)
        button.dataset.y = String(py)
        button.style.transform = `translate3d(${px}px, ${py}px, 0)`
      }
      visible = projected.z < 1
    }
    const state = visible ? 'visible' : 'hidden'
    if (button.style.visibility !== state) {
      button.style.visibility = state
      // Fades in (CSS), so a last pixel of settling is not seen as a jump.
      button.toggleAttribute('data-on', visible)
    }
  }

  useFrame((_, delta) => {
    const s = state.current
    const dt = Math.min(delta, 0.1)
    const store = useTour.getState()
    const stop = stopOfRoom(index)
    const here = store.stop === stop && Math.abs(live.t - stop) < 0.3
    s.power = live.reducedMotion ? (here ? 1 : 0) : MathUtils.damp(s.power, here ? 1 : 0, 4.5, dt)
    if (modelSpot.current) modelSpot.current.intensity = MODEL_SPOT * s.power
    if (photoSpot.current) photoSpot.current.intensity = PHOTO_SPOT * s.power
    if (!here && s.power < 0.004) {
      if (!s.asleep) {
        s.asleep = true
        s.power = 0
        if (group.current) group.current.visible = false
        placeArrow(exhibitButtons.back, false, 0, 0, 0)
        placeArrow(exhibitButtons.next, false, 0, 0, 0)
      }
      return
    }
    s.asleep = false
    if (group.current) group.current.visible = true

    const target = store.recording[index] + (here ? live.swipe : 0)
    s.position = live.reducedMotion ? target : MathUtils.damp(s.position, target, 7, dt)
    if (Math.abs(s.position - target) < 0.0005) s.position = target
    if (!grab.current && !live.reducedMotion && !live.debug) s.yaw += SPIN * dt
    if (spinner.current) spinner.current.rotation.y = s.yaw

    // The photo: the print takes a shape between the two photos' own, the mount and moulding follow it, and the
    // shader blends one photo into the next inside it. All in this one frame callback, so the sizes never lag.
    const base = Math.floor(s.position)
    const shift = s.position - base
    const a = photos[wrapIndex(base, count)]
    const b = photos[wrapIndex(base + 1, count)]
    const box = layout.photo
    const fitted = (aspect: number) => {
      const w = Math.min(box.w, box.h * aspect)
      return [w, w / aspect] as const
    }
    const [wa, ha] = fitted(a.aspect)
    const [wb, hb] = fitted(b.aspect)
    const w = MathUtils.lerp(wa, wb, shift)
    const h = MathUtils.lerp(ha, hb, shift)
    print.uniforms.mapA.value = a.texture
    print.uniforms.mapB.value = b.texture
    containFit(a.aspect, w / h, print.uniforms.fitA.value)
    containFit(b.aspect, w / h, print.uniforms.fitB.value)
    print.uniforms.shift.value = shift
    printMesh.current?.scale.set(w, h, 1)
    mountMesh.current?.scale.set(w + MOUNT * 2, h + MOUNT * 2, 1)
    mouldingMesh.current?.scale.set(w + (MOUNT + MOULDING) * 2, h + (MOUNT + MOULDING) * 2, 1)

    // The ← → buttons, at the middle of the frame's left and right edges (outside it on wide screens, just inside on
    // phones, where the photo is as wide as the screen), shown once the tour has settled here.
    // Placed at the widest of the photos' frames, so they hold still while one photo changes into another (a second
    // tap lands where the first did), and shown only once the camera has come to rest here.
    const settled = here && store.settled && !store.flying && s.power > 0.98 && Math.abs(live.t - stop) < 0.002
    const out = narrow ? ARROW_IN : ARROW_OUT
    let widest = 0
    for (const photo of photos) widest = Math.max(widest, fitted(photo.aspect)[0])
    const edge = widest / 2 + MOUNT + MOULDING + out
    placeArrow(exhibitButtons.back, settled, photoX - edge, photoY, photoZ)
    placeArrow(exhibitButtons.next, settled, photoX + edge, photoY, photoZ)

    // The models: the one in front stands on the plate; going to the next, the old one shrinks into the plate during
    // the first half of the change and the new one grows out of it during the second, so they never pass through each
    // other (sinking would show below the cap: a model is wider than the plinth).
    for (let i = 0; i < count; i++) {
      const model = modelGroups.current[i]
      if (!model) continue
      const near = MathUtils.clamp(1 - Math.abs(ringDistance(s.position, i, count)), 0, 1)
      const rise = MathUtils.smoothstep(near, 0.5, 1)
      // Never hidden, only tiny: so every model's geometry and shaders are ready on the GPU from the start, and the
      // first change to a model does not stutter.
      model.scale.setScalar(Math.max(0.0001, rise))
      model.position.y = BASE.height / layout.plinth.scale
    }
  })

  return (
    <>
      <spotLight
        ref={modelSpot}
        position={[plinthX + 1.2, fy + room.size[1] - 0.4, plinthZ + 2.6]}
        angle={0.3}
        penumbra={0.7}
        decay={1.4}
        distance={0}
        intensity={0}
      />
      <spotLight
        ref={photoSpot}
        position={[photoX, fy + room.size[1] - 0.4, photoZ + 5]}
        angle={0.55}
        penumbra={0.6}
        decay={1.4}
        distance={0}
        intensity={0}
      />
      <group ref={group} visible={false}>
        <mesh position={[plinthX, fy + (layout.plinth.h - PLINTH.capHeight) / 2, plinthZ]} material={plinthMaterial} castShadow receiveShadow>
          <boxGeometry args={[PLINTH.body, layout.plinth.h - PLINTH.capHeight, PLINTH.body]} />
        </mesh>
        <mesh position={[plinthX, top - PLINTH.capHeight / 2, plinthZ]} material={plinthMaterial} castShadow receiveShadow>
          <boxGeometry args={[PLINTH.cap, PLINTH.capHeight, PLINTH.cap]} />
        </mesh>
        {/* The turntable: a round dark plate with a soft shadow on it, and the models; it turns as one. */}
        <group ref={spinner} position={[plinthX, top, plinthZ]}>
          <mesh position={[0, BASE.height / 2, 0]} material={finishes.base}>
            <cylinderGeometry args={[PLATE / 2, PLATE / 2, BASE.height, 64]} />
          </mesh>
          <mesh position={[0, BASE.height + 0.002, 0]} rotation={[-Math.PI / 2, 0, 0]} material={finishes.shadow}>
            <planeGeometry args={[PLATE * 1.1, PLATE * 0.8]} />
          </mesh>
          {models.map(
            (parts, i) =>
              parts && (
                <group key={recordings[i].id} scale={layout.plinth.scale}>
                  <group
                    ref={(item) => {
                      modelGroups.current[i] = item
                    }}
                    scale={0.0001}
                  >
                    {parts.map((part) => (
                      <mesh key={part.finish} geometry={part.geometry} material={finishes[part.finish]} castShadow />
                    ))}
                  </group>
                </group>
              ),
          )}
        </group>
        <mesh
          position={[plinthX, top + (FIT.height * layout.plinth.scale) / 2, plinthZ]}
          material={hitMaterial}
          onPointerDown={grabModel}
          onClick={clickModel}
          onPointerOver={() => (hover.current = 'model')}
          onPointerOut={() => hover.current === 'model' && (hover.current = null)}
        >
          <boxGeometry args={[(FIT.across + 0.06) * layout.plinth.scale, FIT.height * layout.plinth.scale, (FIT.across + 0.06) * layout.plinth.scale]} />
        </mesh>
        {/* The photo: moulding, mount and print, each a unit plane scaled every frame. */}
        <group position={[photoX, photoY, photoZ]}>
          <mesh ref={mouldingMesh} position={[0, 0, 0.01]} material={mouldingMaterial}>
            <planeGeometry args={[1, 1]} />
          </mesh>
          <mesh ref={mountMesh} position={[0, 0, 0.025]} material={mountMaterial}>
            <planeGeometry args={[1, 1]} />
          </mesh>
          <mesh
            ref={printMesh}
            position={[0, 0, 0.04]}
            material={print.material}
            onClick={clickPhoto}
            onPointerOver={() => (hover.current = 'photo')}
            onPointerOut={() => hover.current === 'photo' && (hover.current = null)}
          >
            <planeGeometry args={[1, 1]} />
          </mesh>
        </group>
      </group>
    </>
  )
}
