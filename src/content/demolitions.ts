/**
 * The photos of the demolitions room ("The demolitions", the last room of the tour). Edit only this list.
 *
 * To add a photo:
 *  1. Put the file (JPG or PNG, about 1600 px on the long side is plenty) in `public/media/demolitions/`.
 *  2. Add one entry below, in the order the photos should appear. Every photo needs a credit with its licence,
 *     and a source where the photo was found: only facts with a source go on the site.
 *
 * Example:
 *   {
 *     file: 'mihai-voda-1985.jpg',
 *     title: 'Mihai Vodă Monastery during the move',
 *     year: '1985',
 *     credit: 'Photo: author name, CC BY-SA 4.0',
 *     source: { label: 'Wikimedia Commons', url: 'https://commons.wikimedia.org/wiki/File:...' },
 *     board: { x: 40, y: 36, width: 440, tilt: -1.4 },
 *   },
 *
 * While the list is empty, the room shows three placeholders marked "Test content".
 *
 * The photos are also pinned on the board on the room's end wall; each entry's `board` says where.
 */

import type { Recording } from './rooms'

export type DemolitionPhoto = {
  /** The file name in `public/media/demolitions/`. */
  file: string
  /** What the photo shows, in one short line. */
  title: string
  /** When it was taken, if the source says so. */
  year?: string
  /** Author and licence, as the source gives them. */
  credit: string
  /** Where the photo comes from. */
  source?: { label: string; url: string }
  /**
   * Where the print is pinned on the room's investigation board (`demolitionBoard.ts`), in centimetres from the
   * board's top-left corner (the board is 2000 × 720, `BOARD`), its width, and its tilt in degrees. The red string
   * runs through the prints in the order of this list, and the camera follows it.
   */
  board: { x: number; y: number; width: number; tilt: number }
}

/** Until the user sends years, places and sources, the titles only describe what each photo shows. */
const PENDING = 'Source to be added'

export const DEMOLITION_PHOTOS: DemolitionPhoto[] = [
  {
    file: 'demolare-1.jpg',
    title: 'A building with its roof torn open',
    credit: PENDING,
    board: { x: 40, y: 36, width: 440, tilt: -1.4 },
  },
  {
    file: 'demolare-2.jpg',
    title: 'Lorries and rubble on a dirt road',
    credit: 'Photo: Andrei Pandele',
    board: { x: 520, y: 330, width: 440, tilt: 1.2 },
  },
  {
    file: 'demolare-3.jpg',
    title: 'A villa half torn down, flats behind',
    credit: PENDING,
    board: { x: 1020, y: 30, width: 440, tilt: -1 },
  },
  {
    file: 'demolare-4.jpg',
    title: 'Cranes over a building site on a hill',
    credit: PENDING,
    board: { x: 1500, y: 330, width: 440, tilt: 1.3 },
  },
]

const MEDIA = `${import.meta.env.BASE_URL}media/`
const PLACEHOLDER = `${MEDIA}placeholders/foto-demolare.svg`

/** The photos as the room's slides: the hologram and the card show them one at a time, like the videos. */
export function demolitionRecordings(): Recording[] {
  if (DEMOLITION_PHOTOS.length === 0) {
    return [1, 2, 3].map((n) => ({
      id: `demolarile-test-${n}`,
      title: `Old photo ${n}`,
      who: 'Reserved for a photo of the demolitions',
      text: 'Each photo will have its year, its author and its source.',
      media: { kind: 'image', src: PLACEHOLDER },
      demo: true,
    }))
  }
  const overview: Recording = {
    id: 'demolarile-board',
    title: 'The whole board',
    who: `${DEMOLITION_PHOTOS.length} photos along the red string`,
    text: 'Follow the string from one photo to the next: use the arrows, or swipe.',
    media: { kind: 'image', src: `${MEDIA}demolitions/${DEMOLITION_PHOTOS[0].file}` },
    demo: false,
    overview: true,
  }
  const photos = DEMOLITION_PHOTOS.map((photo, i): Recording => ({
    id: `demolarile-${i + 1}`,
    title: photo.year ? `${photo.title}, ${photo.year}` : photo.title,
    who: photo.credit,
    text: 'Described from the photo; its year and place will be added with its source.',
    media: { kind: 'image', src: `${MEDIA}demolitions/${photo.file}` },
    demo: false,
    source: photo.source,
  }))
  return [overview, ...photos]
}
