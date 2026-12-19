/**
 * "The construction" room: five stages of an illustrated model, each next to one archive photo.
 *
 * The renders come from the Blender scene in `blender/construction.py` (`render_stages()`), and the files are in
 * `public/media/construction/`:
 * - `stage-<n>.jpg` (1920 px) and `stage-<n>-1280.jpg`: the model on the drawing, the print of the photo on the right;
 * - `stage-<n>-phone.jpg`: the building alone, in portrait, for phones (the page shows the photo below it);
 * - `photo-<n>.jpg`: the archive photo of the stage; `visit.jpg`: a close-up of stage 4.
 *
 * The model is an illustration made for this site, not a record. The photo captions say only what can be seen in
 * them, without dates: the photos still need their dates and sources.
 */

import type { Recording } from './rooms'

const DIR = `${import.meta.env.BASE_URL}media/construction/`

export type ConstructionStage = {
  id: string
  /** The stage of the illustrated model. */
  title: string
  /** What the model shows at this stage. */
  model: string
  /** What the archive photo shows, read from the photo. */
  photo: string
  /** Where the photo comes from, as far as it is known. */
  credit: string
  /** A close-up of the model that goes with this stage. */
  detail?: { src: string; alt: string; caption: string }
}

export const CONSTRUCTION_STAGES: ConstructionStage[] = [
  {
    id: 'schita',
    title: 'The sketch',
    model: 'The palace is still only a drawing: its volumes stand as blue lines over the plan, while the ground is dug.',
    photo: 'In the photo: five people walk across a concrete roof on the site; behind them a tower crane, and more cranes over the city.',
    credit: 'Source to be added (a still from archive footage, captioned “arhivă”)',
  },
  {
    id: 'structura',
    title: 'The frame',
    model: 'The terraces are poured and a concrete frame rises over the whole footprint of the palace.',
    photo: 'In the photo: workers walk across the site; behind them the wings already stand, with cranes.',
    credit: 'Source to be added',
  },
  {
    id: 'corpul',
    title: 'The lower floors',
    model: 'The lower floors are closed in, the upper ones are framed, and scaffolding covers the front.',
    photo: 'In the photo: the centre of the palace in scaffolding, with cranes on both sides.',
    credit: 'Source to be added',
  },
  {
    id: 'vizita',
    title: 'The visit',
    model: 'The upper floors are done and the central tower rises in scaffolding. On a crane, the visit from the photo.',
    photo: 'In the photo: Nicolae Ceaușescu, then the leader of Romania, looks over the site with officials.',
    credit: 'AGERPRES (watermark on the photo)',
    detail: {
      src: `${DIR}visit.jpg`,
      alt: 'Close-up of the model: five small figures on a crane platform with a red railing, one pointing at the palace.',
      caption: 'The visit, staged on a crane after the photo',
    },
  },
  {
    id: 'final',
    title: 'Almost finished',
    model: 'The tower, the portico and the steps are done; a few cranes still stand around the palace.',
    photo: 'In the photo: the palace near completion, still surrounded by cranes.',
    credit: 'TVR archive (logo on the photo)',
  },
]

export const stageImage = (n: number) => ({
  wide: `${DIR}stage-${n}.jpg`,
  medium: `${DIR}stage-${n}-1280.jpg`,
  phone: `${DIR}stage-${n}-phone.jpg`,
  photo: `${DIR}photo-${n}.jpg`,
})

/**
 * The same stages as slides, for the parts of the tour that work with slides: the hologram wall of the room in the
 * 3D scene, the map and the cards without WebGL.
 */
export function constructionRecordings(): Recording[] {
  return CONSTRUCTION_STAGES.map((stage, i) => ({
    id: `constructia-${stage.id}`,
    title: `${i + 1} · ${stage.title}`,
    who: stage.credit,
    text: `${stage.model} ${stage.photo}`,
    media: { kind: 'image', src: stageImage(i + 1).medium },
    demo: false,
  }))
}
