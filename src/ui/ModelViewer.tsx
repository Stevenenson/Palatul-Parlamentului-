import { useEffect, useMemo, useRef } from 'react'
import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { MeshStandardMaterial } from 'three'
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js'
import type { RoomSpec } from '../content/rooms'
import type { PlasterModel } from '../content/models'
import { BASE, buildModel, createModelMaterials, FIT } from '../three/rooms/plasterModels'
import { useTour } from '../state/tour'

/**
 * A model of the 1:1 models room, full size: its own small 3D scene in a dialog, the model on the top of its
 * plinth. Drag to turn it all the way round, scroll or pinch to come closer, right-drag or two fingers to move it.
 * It opens from a click on the model in the room or from the card's 3D button (`modelView` in the store); while it
 * is open the tour's scene stops drawing (`Scene`).
 */
export function ModelViewer({ room }: { room: RoomSpec }) {
  const dialog = useRef<HTMLDialogElement>(null)
  const id = useTour((s) => s.modelView)
  const recording = room.recordings.find((item) => item.id === id && item.model)

  useEffect(() => {
    const element = dialog.current
    if (!element) return
    if (recording && !element.open) element.showModal()
    if (!recording && element.open) element.close()
  }, [recording])

  return (
    <dialog
      ref={dialog}
      className="lightbox model-viewer"
      aria-label={recording ? `Model: ${recording.title}` : 'Model'}
      onClose={() => {
        if (useTour.getState().modelView === id) useTour.getState().set({ modelView: null })
      }}
      // The tour's ← → change the slide: not behind an open viewer.
      onKeyDown={(event) => {
        if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') event.stopPropagation()
      }}
    >
      {recording?.model && (
        <>
          <div className="model-viewer__stage">
            <Canvas
              flat
              dpr={[1, 2]}
              camera={{ fov: 32, near: 0.05, far: 40, position: [1.5, 1.05, 2.1] }}
              gl={{ antialias: true }}
            >
              <color attach="background" args={['#33393a']} />
              <ViewerScene model={recording.model} />
            </Canvas>
          </div>
          <p className="lightbox__caption">
            <strong>{recording.title}.</strong> A model made for this site after the photo; its colours are an
            interpretation. Drag to turn it, scroll or pinch to zoom, right-drag or two fingers to move it.
          </p>
        </>
      )}
      <form method="dialog" className="lightbox__bar">
        <button className="btn btn--primary">Close the model</button>
      </form>
    </dialog>
  )
}

function ViewerScene({ model }: { model: PlasterModel }) {
  const gl = useThree((three) => three.gl)
  const parts = useMemo(() => buildModel(model), [model])
  const finishes = useMemo(() => createModelMaterials(gl), [gl])
  const plinth = useMemo(() => new MeshStandardMaterial({ color: '#ecebe8', roughness: 0.95 }), [])
  useEffect(
    () => () => {
      for (const part of parts) part.geometry.dispose()
    },
    [parts],
  )
  useEffect(
    () => () => {
      finishes.dispose()
      plinth.dispose()
    },
    [finishes, plinth],
  )
  return (
    <>
      <hemisphereLight args={['#fbf8f1', '#3a403d', 1.5]} />
      <directionalLight position={[2.5, 4, 3]} intensity={2.4} />
      <directionalLight position={[-3, 2, -2]} intensity={0.7} />
      <group position={[0, BASE.height, 0]}>
        {parts.map((part) => (
          <mesh key={part.finish} geometry={part.geometry} material={finishes[part.finish]} />
        ))}
      </group>
      {/* The dark plate, its soft shadow, and the top of the white plinth under them. */}
      <mesh position={[0, BASE.height / 2, 0]} material={finishes.base}>
        <cylinderGeometry args={[BASE.width / 2, BASE.width / 2, BASE.height, 64]} />
      </mesh>
      <mesh position={[0, BASE.height + 0.002, 0]} rotation={[-Math.PI / 2, 0, 0]} material={finishes.shadow}>
        <planeGeometry args={[FIT.across * 1.05, FIT.across * 0.75]} />
      </mesh>
      <mesh position={[0, -0.12, 0]} material={plinth}>
        <boxGeometry args={[0.95, 0.24, 0.95]} />
      </mesh>
      <Controls />
    </>
  )
}

/** Three's orbit controls on this canvas: turning all round, zoom and pan; a slow turn until the first touch. */
function Controls() {
  const camera = useThree((three) => three.camera)
  const element = useThree((three) => three.gl.domElement)
  const size = useThree((three) => three.size)
  // An upright screen (a phone) sees less across: start further back, so the whole model fits.
  const upright = size.width < size.height
  const controls = useMemo(() => {
    camera.position.set(1.5, 1.05, 2.1).multiplyScalar(upright ? 1.4 : 1)
    const made = new OrbitControls(camera, element)
    made.target.set(0, FIT.height * 0.45, 0)
    made.enableDamping = true
    made.minDistance = 0.6
    made.maxDistance = 6
    made.autoRotate = !window.matchMedia('(prefers-reduced-motion: reduce)').matches
    made.autoRotateSpeed = 1.2
    made.addEventListener('start', () => (made.autoRotate = false))
    made.update()
    return made
  }, [camera, element, upright])
  useEffect(() => () => controls.dispose(), [controls])
  useFrame(() => controls.update())
  return null
}
