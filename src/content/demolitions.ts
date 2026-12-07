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
 *   },
 *
 * While the list is empty, the room shows three placeholders marked "Test content".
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
}

export const DEMOLITION_PHOTOS: DemolitionPhoto[] = []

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
  return DEMOLITION_PHOTOS.map((photo, i) => ({
    id: `demolarile-${i + 1}`,
    title: photo.year ? `${photo.title}, ${photo.year}` : photo.title,
    who: photo.credit,
    text: '',
    media: { kind: 'image', src: `${MEDIA}demolitions/${photo.file}` },
    demo: false,
    source: photo.source,
  }))
}
