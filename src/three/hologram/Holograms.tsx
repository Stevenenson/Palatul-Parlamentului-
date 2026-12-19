import { useEffect, useMemo, useRef, useState } from 'react'
import { type ThreeEvent, useFrame, useThree } from '@react-three/fiber'
import {
  Color,
  DoubleSide,
  type Group,
  MathUtils,
  type Mesh,
  MeshBasicMaterial,
  SRGBColorSpace,
  type Texture,
  TextureLoader,
  VideoTexture,
  LinearFilter,
} from 'three'
import { ROOMS, type Recording, type RoomSpec } from '../../content/rooms'
import { stopOfRoom } from '../../content/stops'
import { pauseAllRecordings, recordingVideos } from '../../state/media'
import { live, useTour, wrapIndex } from '../../state/tour'
import { ArchiveLights } from '../rooms/ArchiveLights'
import { DemolitionBoardMesh } from '../rooms/DemolitionBoardMesh'
import { ModelExhibit } from '../rooms/ModelExhibit'
import { containFit, createHaloMaterial, createHologramMaterial, createMotes } from './hologramMaterial'

type Slide = { texture: Texture; aspect: number; video: HTMLVideoElement | null }

/** O filmare care rulează deja cu sunet a fost pornită de utilizator: nu ne atingem de ea. */
const shouldBeHeard = (video: HTMLVideoElement) => !video.paused && !video.muted

function loadSlide(recording: Recording): Slide {
  if (recording.media.kind === 'video') {
    const video = document.createElement('video')
    video.src = recording.media.src
    video.muted = true
    video.loop = true
    video.playsInline = true
    video.preload = 'metadata'
    recordingVideos.set(recording.id, video)
    const texture = new VideoTexture(video)
    texture.colorSpace = SRGBColorSpace
    // Plain linear sampling, no mipmaps: the frame is shown near its own size, sharp and without shimmer.
    texture.generateMipmaps = false
    texture.minFilter = LinearFilter
    texture.magFilter = LinearFilter
    const slide: Slide = { texture, aspect: 16 / 9, video }
    video.addEventListener('loadedmetadata', () => {
      if (video.videoHeight > 0) slide.aspect = video.videoWidth / video.videoHeight
    })
    return slide
  }
  const slide: Slide = { texture: null as unknown as Texture, aspect: 1, video: null }
  slide.texture = new TextureLoader().load(recording.media.src, (texture) => {
    const image = texture.image as { width: number; height: number }
    if (image.height > 0) slide.aspect = image.width / image.height
  })
  slide.texture.colorSpace = SRGBColorSpace
  return slide
}

/**
 * Holograma unei săli: un panou pe care alunecă filmările, deasupra soclului
 * (`table`) sau în rama de pe perete (`wall`). Se aprinde când turul ajunge în sală;
 * filmările video pornesc doar cât sala e activă și se opresc la plecare.
 */
function Hologram({ room, index }: { room: RoomSpec; index: number }) {
  const group = useRef<Group>(null)
  const panel = useRef<Mesh>(null)
  const wall = room.hologram.kind === 'wall'
  const width = wall ? room.hologram.width - 0.3 : room.hologram.width
  // Over a plinth the panel is as tall as it is wide: the interviews are filmed upright.
  const height = wall ? (room.hologram.width * 9) / 16 - 0.3 : room.hologram.width

  const { material, uniforms } = useMemo(
    () => createHologramMaterial(room.accent, wall ? 0 : 0.3),
    [room.accent, wall],
  )
  const beam = useMemo(
    () =>
      new MeshBasicMaterial({
        color: new Color(room.accent).lerp(new Color('#ffffff'), 0.35),
        transparent: true,
        opacity: 0,
        depthWrite: false,
        side: DoubleSide,
      }),
    [room.accent],
  )
  // The video elements are made in an effect, not during render: in development React runs effects twice, and
  // elements made in a memo would be torn down by the first cleanup and left broken (or playing) afterwards.
  const [slides, setSlides] = useState<Slide[]>([])
  const state = useRef({ position: 0, power: 0, asleep: false })
  // Small hologram details, all outside the picture: a soft halo behind it, and (over a plinth) a glowing
  // emitter and a few motes of light rising in the beam.
  const halo = useMemo(() => createHaloMaterial(room.accent), [room.accent])
  const halo3 = useRef<Mesh>(null)
  const motes = useMemo(() => (wall ? null : createMotes(room.accent, room.hologram.width)), [room.accent, room.hologram.width, wall])
  useEffect(
    () => () => {
      halo.dispose()
      motes?.dispose()
    },
    [halo, motes],
  )

  useEffect(() => {
    const made = room.recordings.map(loadSlide)
    setSlides(made)
    return () => {
      for (const recording of room.recordings) recordingVideos.delete(recording.id)
      for (const slide of made) {
        if (slide.video) {
          slide.video.pause()
          slide.video.removeAttribute('src')
          slide.video.load() // abia `load()` eliberează efectiv fișierul și decodorul
        }
        slide.texture.dispose()
      }
    }
  }, [room.recordings])

  useEffect(() => {
    if (live.debug) {
      // Scripturile de test întreabă care filmări video rulează.
      const tour = (window as unknown as { __tour?: { playing?: Record<string, () => boolean[]> } }).__tour
      if (tour) {
        tour.playing = tour.playing ?? {}
        tour.playing[room.id] = () => slides.map((slide) => Boolean(slide.video && !slide.video.paused))
      }
    }
  }, [slides, room.id])

  useEffect(
    () => () => {
      material.dispose()
      beam.dispose()
    },
    [material, beam],
  )

  // A click on the video in front opens it full size, with the browser's controls (play, timeline to seek, full
  // screen), as the card's "full size" button does. Only in the hall the tour has settled in, and not after a drag.
  const videoInFront = () => {
    const { stop, settled, flying, recording } = useTour.getState()
    if (stop !== stopOfRoom(index) || !settled || flying) return null
    const item = room.recordings[wrapIndex(Math.round(recording[index]), room.recordings.length)]
    return item.media.kind === 'video' && !item.demo ? item : null
  }
  const clickPanel = (event: ThreeEvent<MouseEvent>) => {
    if (event.delta > 6) return
    const item = videoInFront()
    if (!item) return
    event.stopPropagation()
    useTour.getState().set({ fullRequest: item.id })
  }
  // The hand over the video, set on the canvas and checked every frame (no pointer-out arrives when the camera
  // moves away under a still mouse).
  const gl = useThree((three) => three.gl)
  const hovered = useRef(false)
  const pointing = useRef(false)
  useFrame(() => {
    const want = hovered.current && videoInFront() !== null
    if (want === pointing.current) return
    pointing.current = want
    gl.domElement.style.cursor = want ? 'pointer' : ''
  })

  useFrame((_, delta) => {
    const s = state.current
    const dt = Math.min(delta, 0.1)
    const store = useTour.getState()
    const stop = stopOfRoom(index)
    const here = store.stop === stop && Math.abs(live.t - stop) < 0.3
    s.power = live.reducedMotion ? (here ? 1 : 0) : MathUtils.damp(s.power, here ? 1 : 0, 4.5, dt)

    // Stinsă și departe de sală, holograma nu mai are nimic de calculat.
    if (!here && s.power < 0.004) {
      if (!s.asleep) {
        s.asleep = true
        s.power = 0
        if (group.current) group.current.visible = false
        for (const slide of slides) slide.video?.pause()
      }
      return
    }
    s.asleep = false

    const target = store.recording[index] + (here ? live.swipe : 0)
    s.position = live.reducedMotion ? target : MathUtils.damp(s.position, target, 10, dt)
    if (Math.abs(s.position - target) < 0.0005) s.position = target

    const count = slides.length
    if (count === 0) return
    const base = Math.floor(s.position)
    const a = slides[wrapIndex(base, count)]
    const b = slides[wrapIndex(base + 1, count)]
    const shift = s.position - base
    // Rama de pe perete are forma ei; panoul de deasupra soclului ia forma filmării din față.
    const shape = wall
      ? width / height
      : MathUtils.clamp(MathUtils.lerp(a.aspect, b.aspect, shift), 0.5, 16 / 9)
    if (panel.current && !wall) panel.current.scale.x = (shape * height) / width
    uniforms.mapA.value = a.texture
    uniforms.mapB.value = b.texture
    containFit(a.aspect, shape, uniforms.fitA.value)
    containFit(b.aspect, shape, uniforms.fitB.value)
    uniforms.decodeA.value = a.video ? 1 : 0
    uniforms.decodeB.value = b.video ? 1 : 0
    // The halo follows the picture itself (on a wall screen, an upright video is narrower than the screen).
    const panelWidth = wall ? width : shape * height
    const fitW = (aspect: number) => (aspect > panelWidth / height ? panelWidth : height * aspect)
    const pictureW = MathUtils.lerp(fitW(a.aspect), fitW(b.aspect), shift)
    const pictureH = MathUtils.lerp(Math.min(height, fitW(a.aspect) / a.aspect), Math.min(height, fitW(b.aspect) / b.aspect), shift)
    const margin = Math.min(pictureW, pictureH) * 0.12
    halo.uniforms.size.value.set(pictureW, pictureH)
    halo.uniforms.margin.value = margin
    halo.uniforms.power.value = s.power
    halo3.current?.scale.set(pictureW + margin * 2, pictureH + margin * 2, 1)
    motes?.update(dt, s.power, live.reducedMotion)
    uniforms.shift.value = shift
    uniforms.power.value = s.power
    beam.opacity = 0.13 * s.power
    if (group.current) group.current.visible = s.power > 0.01

    // Rulează doar filmarea din față, și doar cât sala e activă.
    const current = wrapIndex(Math.round(s.position), count)
    slides.forEach((slide, i) => {
      const video = slide.video
      if (!video) return
      // Sunetul se pornește în handlerul de click al cardului; aici doar îl ținem la zi pentru celelalte filmări.
      if (video.muted !== store.muted && (store.muted || !shouldBeHeard(video))) video.muted = store.muted
      const shouldPlay = here && i === current && !store.paused
      if (shouldPlay && video.paused) void video.play().catch(() => {})
      if (!shouldPlay && !video.paused) video.pause()
    })
  })

  const [fx, fy, fz] = room.floor
  const [hx, hy, hz] = room.hologram.at
  const yaw = room.hologram.yaw
  // Pe perete, panoul stă cu puțin în fața ramei; deasupra soclului, plutește la înălțimea ochilor.
  const out = wall ? 0.12 : 0
  const base = wall ? hy + 0.15 : hy + 1.8
  const position: [number, number, number] = [
    fx + hx + Math.sin(yaw) * out,
    fy + base + height / 2,
    fz + hz + Math.cos(yaw) * out,
  ]

  return (
    <group ref={group} visible={false}>
      <mesh
        ref={panel}
        position={position}
        rotation={[0, yaw, 0]}
        material={material}
        renderOrder={3}
        onClick={clickPanel}
        onPointerOver={() => (hovered.current = true)}
        onPointerOut={() => (hovered.current = false)}
      >
        <planeGeometry args={[width, height]} />
      </mesh>
      <mesh
        ref={halo3}
        position={[position[0] - Math.sin(yaw) * 0.02, position[1], position[2] - Math.cos(yaw) * 0.02]}
        rotation={[0, yaw, 0]}
        material={halo.material}
        renderOrder={2}
      >
        <planeGeometry args={[1, 1]} />
      </mesh>
      {motes && <primitive object={motes.points} position={[fx + hx, fy + hy + 1.1, fz + hz]} />}
      {!wall && (
        <mesh position={[fx + hx, fy + hy + 1.11, fz + hz]} rotation={[-Math.PI / 2, 0, 0]} material={halo.emitter} renderOrder={2}>
          <circleGeometry args={[room.hologram.width * 0.19, 40]} />
        </mesh>
      )}
      {!wall && (
        <mesh position={[fx + hx, fy + hy + 1.1 + 0.45, fz + hz]} material={beam} renderOrder={2}>
          <cylinderGeometry args={[width * 0.44, room.hologram.width * 0.17, 0.9, 40, 1, true]} />
        </mesh>
      )}
    </group>
  )
}

export function Holograms() {

  // While a plaster model is open full size, or the page is hidden, the frame loop that pauses the videos stops:
  // pause them here, or a hall's video keeps talking in the background.
  useEffect(() => {
    const unsubscribe = useTour.subscribe((s, before) => {
      if (s.modelView !== null && before.modelView === null) pauseAllRecordings()
    })
    const onHidden = () => {
      if (document.hidden) pauseAllRecordings()
    }
    document.addEventListener('visibilitychange', onHidden)
    window.addEventListener('pagehide', pauseAllRecordings)
    return () => {
      unsubscribe()
      document.removeEventListener('visibilitychange', onHidden)
      window.removeEventListener('pagehide', pauseAllRecordings)
    }
  }, [])

  return (
    <>
      {ROOMS.map((room, index) =>
        // The construction room is a page of its own over the scene (`ConstructionSite`, opaque): its hologram would
        // never be seen, yet would download every stage's large image (also on phones, which show other files).
        room.id === 'constructia' ? null : room.hologram.kind === 'board' ? (
          <group key={room.id}>
            <DemolitionBoardMesh room={room} index={index} />
            <ArchiveLights room={room} index={index} />
          </group>
        ) : room.hologram.kind === 'plinth' ? (
          <ModelExhibit key={room.id} room={room} index={index} />
        ) : (
          <Hologram key={room.id} room={room} index={index} />
        ),
      )}
    </>
  )
}
