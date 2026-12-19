import { useEffect, useMemo, useRef } from 'react'
import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { MeshStandardMaterial } from 'three'
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js'
import type { RoomSpec } from '../content/rooms'
import type { PlasterModel } from '../content/models'
import { buildPlasterModel, createPlasterMaterial, FIT } from '../three/rooms/plasterModels'
import { useTour } from '../state/tour'

/**
 * A plaster model of the 1:1 models room, full size: its own small 3D scene in a dialog, the model on the top of its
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
      aria-label={recording ? `Plaster model: ${recording.title}` : 'Plaster model'}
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
            <strong>{recording.title}.</strong> A plaster model made for this site after the photo. Drag to turn it,
            scroll or pinch to zoom, right-drag or two fingers to move it.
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
  const geometry = useMemo(() => buildPlasterModel(model), [model])
  const plaster = useMemo(() => createPlasterMaterial(), [])
  const plinth = useMemo(() => new MeshStandardMaterial({ color: '#e6e3dd', roughness: 0.93 }), [])
  useEffect(() => () => geometry.dispose(), [geometry])
  useEffect(
    () => () => {
      plaster.dispose()
      plinth.dispose()
    },
    [plaster, plinth],
  )
  return (
    <>
      <hemisphereLight args={['#fbf8f1', '#3a403d', 1.6]} />
      <directionalLight position={[2.5, 4, 3]} intensity={2.4} />
      <directionalLight position={[-3, 2, -2]} intensity={0.7} />
      <mesh geometry={geometry} material={plaster} />
      {/* The top of the plinth, sunk under the model. */}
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
