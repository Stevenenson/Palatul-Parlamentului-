/**
 * "The 1:1 models" room: archive photos of full-size models of parts of the palace, each next to a small plaster
 * model of the same part on a white plinth, which the visitor can turn and open full size.
 *
 * The photos were supplied by the user on 19 December 2026 (folder `1:1/`); files in `public/media/machete/`.
 * The captions say only what can be seen in the photos, without dates: the photos still need their dates and
 * sources. The models are illustrations built in code for this site (`three/rooms/plasterModels.ts`), after the
 * photos, not records or measured copies; their colours are an interpretation.
 */

import type { Recording } from './rooms'

const DIR = `${import.meta.env.BASE_URL}media/machete/`

/** Which plaster model stands on the plinth (`plasterModels.ts` builds each). */
export type PlasterModel = 'balustrade' | 'columns' | 'arch'

export type ModelPiece = {
  id: string
  title: string
  model: PlasterModel
  /** The photo, in `public/media/machete/`. */
  file: string
  /** What the photo shows, read from the photo. */
  photo: string
  /** Where the photo comes from, as far as it is known. */
  credit: string
}

/** From the smallest part to the largest: a railing, a bay of columns, the arch of a hall. */
export const MODEL_PIECES: ModelPiece[] = [
  {
    id: 'balustrada',
    title: 'A balustrade',
    model: 'balustrade',
    file: 'balustrada.jpg',
    photo:
      'In the photo: a stretch of balustrade, with turned balusters under a heavy rail, stands on a wooden platform in the open; bulldozers and site huts behind it.',
    credit: 'Source to be added',
  },
  {
    id: 'coloanele',
    title: 'A bay of columns',
    model: 'columns',
    file: 'coloanele.jpg',
    photo:
      'In the photo: two columns with Corinthian capitals carry a moulded beam with a row of dentils, and the ceiling curves up above it; scaffolding and tall windows around.',
    credit: 'Source to be added',
  },
  {
    id: 'arcul',
    title: 'The arch of a hall',
    model: 'arch',
    file: 'arcul.jpg',
    photo:
      'In the photo: a full-size arch with a decorated soffit (rosettes and a grid of panels) spans a hall still in scaffolding; workers stand below it.',
    credit: 'Source to be added',
  },
]

export const pieceImage = (piece: ModelPiece) => `${DIR}${piece.file}`

/** The pieces as the room's slides: the card shows the caption, the wall the photo, the plinth the model. */
export function modelRecordings(): Recording[] {
  return MODEL_PIECES.map((piece) => ({
    id: `machete-${piece.id}`,
    title: piece.title,
    who: piece.credit,
    text: `${piece.photo} On the plinth, a model made for this site after the photo, its colours an interpretation: drag it to turn it, click it to open it.`,
    media: { kind: 'image', src: pieceImage(piece) },
    demo: false,
    model: piece.model,
  }))
}
