/**
 * Tot conținutul editabil al turului stă aici: sălile, textele, filmările și pozele.
 * Ca să înlocuiești o filmare de test, pune fișierul în `public/media/videos/`
 * și schimbă `media` în `{ kind: 'video', src: `${MEDIA}videos/nume.mp4` }`.
 *
 * Coordonatele sunt în metri. Fațada principală a palatului privește spre +Z,
 * iar pozițiile sălilor în clădire sunt aproximative (schematice).
 *
 * Cifrele despre săli vin din articolul „Palatul Parlamentului” de pe ro.wikipedia.org
 * (secțiunile „Galeria de Onoare și holul Intrării Oficiale”, „Sala Unirii”,
 * „Sala Drepturilor Omului” și „Sala A.I. Cuza”).
 */

import { constructionRecordings } from './construction'
import { demolitionRecordings } from './demolitions'
import { artsView, type StreetView } from './streetView'

export type Vec3 = [number, number, number]

export type Media =
  | { kind: 'image'; src: string }
  /** `silent: true` pentru o filmare fără pistă audio: playerul nu-i mai arată butonul de sunet. */
  | { kind: 'video'; src: string; poster?: string; silent?: boolean }

export type Recording = {
  id: string
  /** Titlul afișat pe card. */
  title: string
  /** Cine vorbește: nume și vârstă, sau descrierea locului rezervat. */
  who: string
  /** Rezumatul filmării sau transcrierea scurtă. */
  text: string
  media: Media
  /** `true` cât timp e conținut de test, fără o persoană reală în spate. */
  demo: boolean
  /** Where a photo comes from; the card links to it. */
  source?: { label: string; url: string }
  /** The slide that shows the whole board of the demolitions room: not counted as a photo, no "full size". */
  overview?: boolean
}

export type Photo = { src: string; alt: string }

export type RoomSpec = {
  /** Folosit și ca ancoră în pagină (`#sala-unirii`). */
  id: string
  name: string
  /** Un rând scurt sub titlu: ce are sala deosebit. */
  note: string
  text: string
  facts: { value: string; label: string }[]
  accent: string
  /** Centrul pardoselii, în sistemul palatului. */
  floor: Vec3
  /** Lățime (X) × înălțime (Y) × adâncime (Z). */
  size: Vec3
  style: 'gallery' | 'hall' | 'round' | 'plenary' | 'archive' | 'studio'
  /**
   * `true` for a room that is not a real hall of the palace (the demolitions room): it is left out of the halls'
   * numbering, and its panel says so.
   */
  virtual?: boolean
  /** What the card calls its slides; videos unless set. The test slides of a hall are images, yet stand for videos. */
  slides?: 'videos' | 'photos'
  /** The id of a chapter on the History page that tells this room's story in full; the panel links to it. */
  chapter?: string
  /**
   * Poziția camerei și punctul privit, relative la centrul pardoselii. `phone`: a closer frame for narrow
   * screens, where the panel of text covers the lower half and the video should still fill the upper one.
   */
  camera: { eye: Vec3; look: Vec3; fov: number; phone?: { eye: Vec3; look: Vec3 } }
  hologram: {
    /** `board`: no hologram, but the investigation board of the demolitions room (`demolitionBoard.ts`), `width` wide. */
    kind: 'table' | 'wall' | 'board'
    /** Baza hologramei, relativă la centrul pardoselii. */
    at: Vec3
    /** Rotație în jurul axei Y, astfel încât holograma să privească spre cameră. */
    yaw: number
    width: number
  }
  recordings: Recording[]
  photos: Photo[]
  /** Vederea reală 360° a sălii, din Google Street View. Fără ea, sala are doar macheta. */
  streetView?: StreetView
}

/** Folderul `public/media/`, cu tot cu subfolderul în care e publicat site-ul. */
const MEDIA = `${import.meta.env.BASE_URL}media/`

const TEST_IMAGE = `${MEDIA}placeholders/filmare-test.svg`

/** Generată cu `node scripts/make-test-video.mjs`; arată că și calea video funcționează. */
const TEST_VIDEO = `${MEDIA}videos/filmare-test.mp4`

function testRecordings(
  roomId: string,
  topics: [string, string, string],
  firstIsVideo = false,
): Recording[] {
  const slots = ['a pupil or a student', 'an adult', 'an older person']
  return topics.map((topic, i) => ({
    id: `${roomId}-test-${i + 1}`,
    title: `Test video ${i + 1}`,
    who: `Reserved for ${slots[i]}`,
    text: topic,
    media:
      firstIsVideo && i === 0
        ? { kind: 'video', src: TEST_VIDEO, silent: true }
        : { kind: 'image', src: TEST_IMAGE },
    demo: true,
  }))
}

/**
 * Placeholder slides for an archive room whose material has not arrived yet (the construction, the 1:1 models): the
 * user keeps these places for their photos and videos.
 */
function placeholderSlides(roomId: string, topics: [string, string, string]): Recording[] {
  return topics.map((topic, i) => ({
    id: `${roomId}-test-${i + 1}`,
    title: `Test slide ${i + 1}`,
    who: 'Reserved for a photo or a video',
    text: topic,
    media: { kind: 'image', src: TEST_IMAGE },
    demo: true,
  }))
}

/** A real interview about the architecture, from `public/media/videos/arhitectura-<n>.mp4` (+ poster `.jpg`). */
function architectureVideo(n: number): Recording {
  return {
    id: `arhitectura-${n}`,
    title: `On the architecture · ${n}`,
    who: 'Interview, filmed outdoors',
    text: 'A short interview about the architecture of the palace. Turn the sound on to listen.',
    media: { kind: 'video', src: `${MEDIA}videos/arhitectura-${n}.mp4`, poster: `${MEDIA}videos/arhitectura-${n}.jpg` },
    demo: false,
  }
}

/**
 * An interview with a teacher, from `public/media/videos/profesori-<n>.mp4` (+ poster `.jpg`). The user confirmed
 * on 3 December 2026 that the teacher agreed to be published.
 */
function teacherVideo(n: number): Recording {
  return {
    id: `profesori-${n}`,
    title: `A teacher's view · ${n}`,
    who: 'Interview, filmed in a classroom',
    text: 'A short interview with a teacher. Turn the sound on to listen.',
    media: { kind: 'video', src: `${MEDIA}videos/profesori-${n}.mp4`, poster: `${MEDIA}videos/profesori-${n}.jpg` },
    demo: false,
  }
}

/**
 * A documentary excerpt, from `public/media/videos/documentar-<n>.mp4` (+ poster `.jpg`), with English subtitles
 * burned into the picture. Supplied by the user on 19 December 2026 (their "documentare" folder); the speakers'
 * names and topics come from the file names, the rest from what is seen and read in the video. Source and licence
 * are still to be added (the first shows a TVR logo and is captioned "arhivă").
 */
function documentaryVideo(n: number, title: string, who: string, text: string): Recording {
  return {
    id: `documentar-${n}`,
    title,
    who,
    text: `${text} English subtitles; turn the sound on to listen.`,
    media: { kind: 'video', src: `${MEDIA}videos/documentar-${n}.mp4`, poster: `${MEDIA}videos/documentar-${n}.jpg` },
    demo: false,
  }
}

export const ROOMS: RoomSpec[] = [
  {
    id: 'galeria-de-onoare',
    name: 'Gallery of Honour',
    note: 'The east side of the palace',
    text: 'A corridor 150 m long and 18 m wide, with 34 octagonal columns and 67 crystal chandeliers. The two monumental staircases up to the first floor start here.',
    facts: [
      { value: '150 m', label: 'length' },
      { value: '18 m', label: 'width' },
      { value: '34', label: 'octagonal columns' },
      { value: '67', label: 'crystal chandeliers' },
    ],
    accent: '#c8452b',
    floor: [0, 2, 100],
    size: [150, 11, 18],
    style: 'gallery',
    camera: { eye: [-13.2, 4.6, 1.5], look: [0, 4.4, 0], fov: 46, phone: { eye: [-11.8, 5.2, 0.9], look: [0, 5.9, 0] } },
    hologram: { kind: 'table', at: [0, 0, 0], yaw: -Math.PI / 2, width: 6 },
    // The first two are real interviews on the palace's architecture (supplied by the user, 1 December 2026,
    // from their "arhitecture" folder); names and summaries are still to come. The third slot stays a test.
    recordings: [
      architectureVideo(1),
      architectureVideo(2),
      testRecordings('galeria', ['', '', 'The third video goes here: what the gallery is used for today.'])[2],
    ],
    photos: [],
    // De confirmat de utilizator că panorama e din Galeria de Onoare (coloane de marmură albă, covor roșu).
    streetView: artsView(
      'https://artsandculture.google.com/streetview/palatul-parlamentului-camera-deputa%C5%A3ilor-bucure%C5%9Fti-rom%C3%A2nia/zQEC7KIv69LFug?sv_lng=26.087973174509607&sv_lat=44.42811747889636&sv_h=183.2362377121136&sv_p=1.2913230928367625&sv_pid=14eTnatAqjBDRpLrMDlVdg&sv_z=0.3020190226523405',
    ),
  },
  {
    id: 'sala-unirii',
    name: 'Union Hall',
    note: 'With a direct exit to the park',
    text: 'Designed for grand receptions, the hall has an 18 × 54 m central nave under a glass ceiling. Today it mostly hosts fairs and exhibitions.',
    facts: [
      { value: '18 × 54 m', label: 'central nave' },
      { value: '15 m', label: 'average height of the nave' },
      { value: '1,100 m²', label: 'the carpet, about 3 tonnes' },
    ],
    accent: '#1f5fbf',
    floor: [0, 6, 20],
    size: [54, 15, 30],
    style: 'hall',
    camera: { eye: [3, 6.4, 0], look: [-26, 7.2, 0], fov: 46, phone: { eye: [4, 5.4, 0], look: [-26, 7.6, 0] } },
    hologram: { kind: 'wall', at: [-26.92, 2, 0], yaw: Math.PI / 2, width: 20 },
    // The hall for the documentary excerpts (the user's "documentare" folder); the third slot stays a test.
    recordings: [
      documentaryVideo(
        1,
        'The Brâncovenesc Hospital',
        'Archive footage, recalled by Horia Bernea',
        'Archive film of the demolition of the Brâncovenesc Hospital in the snow, with a recollection of that night.',
      ),
      documentaryVideo(
        2,
        'On the 1:1 models',
        'Interview with the architect Ștefan Burcea',
        'An interview excerpt on designing the large halls: the plans were presented, then changed again.',
      ),
      testRecordings('unirii', ['', '', 'The third video goes here: what events take place here.'])[2],
    ],
    photos: [],
  },
  {
    id: 'sala-drepturilor-omului',
    name: 'Human Rights Hall',
    note: 'Panelled entirely in oak',
    text: 'In the middle stands a round oak table with 60 chairs. Above it hangs a chandelier of Mediaș crystal weighing about 2 tonnes, the second largest in the building.',
    facts: [
      { value: '625 m²', label: 'floor area' },
      { value: '60', label: 'chairs at the round table' },
      { value: '2 t', label: 'the chandelier, roughly' },
    ],
    accent: '#0f8a74',
    floor: [-110, 12, 30],
    size: [25, 10, 25],
    style: 'round',
    camera: { eye: [0, 4.8, 11.2], look: [0, 3.7, 0], fov: 54, phone: { eye: [0, 4.8, 10.2], look: [0, 4.9, 0] } },
    hologram: { kind: 'table', at: [0, 0, 0], yaw: 0, width: 4.4 },
    // The hall for the interviews with teachers (the user's "Profesori" folder); more will be added later.
    // The second (IMG_6792.mov) was added on 19 December 2026; whether this teacher agreed to be published is
    // still to be confirmed before it is pushed.
    recordings: [teacherVideo(1), teacherVideo(2)],
    photos: [],
    // De confirmat de utilizator că panorama e din Sala Drepturilor Omului (sală lambrisată în stejar).
    streetView: artsView(
      'https://artsandculture.google.com/streetview/palatul-parlamentului-camera-deputa%C5%A3ilor-bucure%C5%9Fti-rom%C3%A2nia/zQEC7KIv69LFug?sv_lng=26.088336328231183&sv_lat=44.42816184643911&sv_h=248.49521466771355&sv_p=-1.6791443112335287&sv_pid=hIaGuTOuL8428i_hbIqn6w&sv_z=0.3020190226523405',
    ),
  },
  {
    id: 'sala-alexandru-ioan-cuza',
    name: 'Alexandru Ioan Cuza Hall',
    note: 'First floor, on the palace axis',
    text: 'The tallest hall in the palace and the second largest by area. A wide loggia opens it towards Constitution Square and Unirii Boulevard.',
    facts: [
      { value: '20 m', label: 'height, roughly' },
      { value: '2,040 m²', label: 'floor area' },
      { value: '7', label: 'skylights in the ceiling' },
    ],
    accent: '#b7791a',
    floor: [0, 28.2, 81],
    size: [60, 19.6, 34],
    style: 'plenary',
    camera: { eye: [6, 6.5, -2.5], look: [29.4, 9.4, 0.5], fov: 60, phone: { eye: [-6, 6, -4], look: [29.4, 9.4, 0] } },
    hologram: { kind: 'wall', at: [29.92, 2.6, 0], yaw: -Math.PI / 2, width: 24 },
    recordings: testRecordings('cuza', [
      'The first video goes here: how the city looks from the loggia.',
      'The second video goes here: the history of the hall and its orchestra balcony.',
      'The third video goes here: what happens in the hall during events.',
    ]),
    photos: [],
  },
  {
    // Not a real hall: a virtual exhibition room, placed in the front-east pavilion of the palace, where its pin on
    // the map stays clear of the halls' pins (also on phones). Its walls enclose no corner of the palace's volumes
    // (`massing.ts`), whose outlines would otherwise cross the room.
    // Its text and facts come from the History chapter "The demolitions" (`history.ts`, `capitol-demolarile`),
    // which uses the same Wikipedia article as the halls. The photos are listed in `demolitions.ts`.
    id: 'demolarile',
    name: 'The demolitions',
    note: 'A virtual room, not a hall of the palace',
    text: 'This room is an exhibition of old photographs, not a real hall. For the palace and the new civic centre, over 7 km² of the old city were demolished and over 40,000 people were moved. Between 1977 and 1989, 20 churches were demolished and another 8 were moved.',
    facts: [
      { value: 'over 7 km²', label: 'of the old city demolished' },
      { value: 'over 40,000', label: 'people moved' },
      { value: '20', label: 'churches demolished, 1977–1989' },
      { value: '8', label: 'churches moved' },
    ],
    accent: '#8a7560',
    floor: [116, 12, 100],
    size: [22, 10, 25],
    style: 'archive',
    slides: 'photos',
    virtual: true,
    chapter: 'capitol-demolarile',
    camera: { eye: [1.3, 5, 1.5], look: [1.3, 5.1, -12.5], fov: 46, phone: { eye: [0, 4.6, 2.5], look: [0, 5.5, -12.5] } },
    hologram: { kind: 'board', at: [0, 1.5, -12.42], yaw: 0, width: 20 },
    recordings: demolitionRecordings(),
    photos: [],
  },
  {
    // A virtual room for the construction that came after the demolitions, in the front-west pavilion, the mirror of
    // the demolitions room. The page shows it as a section of its own (`ConstructionSite.tsx`): an illustrated
    // model that grows in five stages (steps, ← →, swipe), each next to an archive photo (`construction.ts`).
    id: 'constructia',
    name: 'The construction',
    note: 'A virtual room, not a hall of the palace',
    text: 'How the palace rose, in five stages, next to photos from the time. The model is an illustration made for this site, not a record.',
    facts: [],
    accent: '#7a776f',
    floor: [-116, 12, 100],
    size: [22, 10, 25],
    style: 'studio',
    slides: 'photos',
    virtual: true,
    camera: { eye: [0, 4.8, 7], look: [0, 4.4, -12.5], fov: 46, phone: { eye: [0, 4.6, 5], look: [0, 5.2, -12.5] } },
    hologram: { kind: 'wall', at: [0, 1.6, -12.42], yaw: 0, width: 13 },
    recordings: constructionRecordings(),
    photos: [],
  },
  {
    // A virtual room for the 1:1 models: the palace as it was designed and as it was built. Placeholder slides
    // until the material arrives. In the back-east pavilion.
    id: 'machetele',
    name: 'The 1:1 models',
    note: 'A virtual room, not a hall of the palace',
    text: 'This room will show the 1:1 models: the palace as it was designed, and as it was built in real life. Its photos and videos are still to be added.',
    facts: [],
    accent: '#6d7a86',
    floor: [116, 12, -100],
    size: [22, 10, 25],
    style: 'studio',
    slides: 'photos',
    virtual: true,
    camera: { eye: [0, 4.8, 7], look: [0, 4.4, -12.5], fov: 46, phone: { eye: [0, 4.6, 5], look: [0, 5.2, -12.5] } },
    hologram: { kind: 'wall', at: [0, 1.6, -12.42], yaw: 0, width: 13 },
    recordings: placeholderSlides('machetele', [
      'The first photo of the models goes here.',
      'The second photo or video of the models goes here.',
      'The third photo or video of the models goes here.',
    ]),
    photos: [],
  },
]

/** Din introducerea aceluiași articol; unde articolul dă două valori, e folosită cea din introducere. */
export const PALACE_FACTS = [
  { value: '270 × 240 m', label: 'footprint' },
  { value: '84 m', label: 'height above ground' },
  { value: '25 June 1984', label: 'foundation stone' },
]
