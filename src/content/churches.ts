/**
 * The churches moved in the 1980s instead of being demolished, shown on today's city ("Moved churches").
 * They were moved on rails by the team of engineer Eugeniu Iordăchescu, who moved 29 buildings, 13 of them
 * churches or monasteries (ro.wikipedia, "Eugeniu Iordăchescu").
 *
 * Positions: model metres (+X north, +Z east), from OpenStreetMap, converted with the model's frame
 * (`scripts/fetch-city.mjs`). Olari stands in the eastern strip `public/data/oras-est.json`, which is shown only
 * with "Moved churches" on (and Olari's model with it).
 *
 * Every statement comes from the linked source, or from the user's own notes where marked (`notes`). Where the
 * two differ, the panel keeps the published source:
 * - Mihai Vodă: 289 m in ro.wikipedia ("Mănăstirea Mihai Vodă", "Mutarea clădirilor"); 300 m in the notes.
 * - Schitul Maicilor: 245 m, June 1982 in "Eugeniu Iordăchescu"; the church's own article says 1986; the notes
 *   say 80 m. We show 1982 and 245 m, the engineer's article being the one about the moves.
 * Figures only in the notes: Antim ≈30 m and 9,000 t, Olari ≈80 m, the bell tower of Mihai Vodă 255 m.
 *
 * Photos: archive photos of the moves supplied by the user (credit as known: Agerpres for Mihai Vodă), and a
 * Fortepan photo from Wikimedia Commons (CC BY-SA 3.0) for Sfântul Ioan Nou.
 */

export type Church = {
  id: string
  name: string
  /** The short name on the model, where space is tight. */
  short: string
  /** Where it stands today, in model metres; `y` is the height of the label above the ground. */
  at: [x: number, y: number, z: number]
  /** Footprints to highlight: points inside them, in model metres (the church, and the bell tower). */
  marks: [x: number, z: number][]
  /**
   * From which side the camera looks at it, as a horizontal direction (north, east) from the church to the
   * camera: chosen so that the blocks of flats around it do not stand in front.
   */
  view: [north: number, east: number]
  /** How close the camera comes, relative to the usual distance (small churches closer). */
  near?: number
  /** The short line above the name. */
  moved: string
  address: string
  history: string[]
  source: { title: string; url: string }
  photo: { file: string; alt: string; credit: string; creditUrl?: string }
}

const IORDACHESCU = { title: 'Wikipedia, “Eugeniu Iordăchescu”', url: 'https://ro.wikipedia.org/wiki/Eugeniu_Iord%C4%83chescu' }

export const CHURCHES: Church[] = [
  {
    id: 'mihai-voda',
    name: 'Mihai Vodă Church',
    short: 'Mihai Vodă',
    at: [484, 30, 433],
    marks: [
      [482, 435],
      [473, 453],
    ],
    view: [-0.6, 0.5],
    moved: 'Moved in 1985 · 289 m, 6.2 m lower',
    address: '4 Sapienței Street',
    history: [
      'The church of the monastery founded by Michael the Brave stood on Mihai Vodă Hill, above the Dâmbovița. ' +
        'The rest of the monastery, which had housed the State Archives, was demolished for the palace.',
      'After protests by intellectuals, the church and its bell tower were moved instead: slid down the slope ' +
        'on rails, 289 m and 6.2 m lower, to where they stand today, behind blocks of flats.',
    ],
    source: { title: 'Wikipedia, “Mănăstirea Mihai Vodă”', url: 'https://ro.wikipedia.org/wiki/M%C4%83n%C4%83stirea_Mihai_Vod%C4%83' },
    photo: { file: 'mihai-voda.jpg', alt: 'Mihai Vodă church on rails during the move, with a crowd around it', credit: 'Photo: Agerpres' },
  },
  {
    id: 'antim',
    name: 'Antim Monastery',
    short: 'Antim',
    at: [-102, 22, 539],
    marks: [],
    view: [-0.3, -0.9],
    moved: 'Moved in the 1980s · about 30 m',
    address: '29 Mitropolit Antim Ivireanul Street',
    history: [
      'Founded by Metropolitan Antim Ivireanul and built in 1713–1715, on the site of an older wooden church.',
      'Iordăchescu’s team moved part of the monastery a short distance, about 30 m, to keep it out of the way ' +
        'of the new boulevard; at some 9,000 tonnes it was the heaviest building moved in Romania.',
    ],
    source: { title: 'Wikipedia, “Mănăstirea Antim”', url: 'https://ro.wikipedia.org/wiki/M%C4%83n%C4%83stirea_Antim' },
    photo: { file: 'antim.jpg', alt: 'A building of Antim Monastery raised on a concrete frame for the move', credit: 'Archive photo of the move' },
  },
  {
    id: 'schitul-maicilor',
    name: 'Schitul Maicilor',
    short: 'Schitul Maicilor',
    at: [-257, 16, 386],
    marks: [[-256, 385]],
    view: [-0.6, 0.5],
    near: 0.72,
    moved: 'Moved in 1982 · 245 m',
    address: '49 Antim Ivireanul Street',
    history: [
      'A small church in the Brâncovenesc style, built before 1726 at the foot of Dealul Spirii, founded by ' +
        'Tatiana Hagi Dina.',
      'It was the first church Iordăchescu’s team saved: in June 1982 it was slid 245 m to a place behind the ' +
        'new blocks. Only the church could be moved; the monks’ cells were destroyed.',
    ],
    source: IORDACHESCU,
    photo: { file: 'schitul-maicilor.jpg', alt: 'Schitul Maicilor church on rails, with engineers at a table in front', credit: 'Archive photo of the move' },
  },
  {
    id: 'ilie-rahova',
    name: 'Sfântul Ilie-Rahova Church',
    short: 'Sf. Ilie-Rahova',
    at: [-105, 22, 831],
    marks: [[-105, 832]],
    view: [0.6, 0.7],
    moved: 'Moved in the 1980s · 51 m',
    address: 'Sfântul Ilie Street',
    history: [
      'A church of 1745 on the old Calea Rahovei, once called the church “de la Gorgănel”.',
      'It was slid 51 m to make room for Unirii Boulevard, and stands today between Constantin Silvestru and ' +
        'Sfântul Ilie streets.',
    ],
    source: { title: 'Wikipedia, “Biserica Sfântul Ilie - Rahova”', url: 'https://ro.wikipedia.org/wiki/Biserica_Sf%C3%A2ntul_Ilie_-_Rahova_din_Bucure%C8%99ti' },
    photo: { file: 'ilie-rahova.jpg', alt: 'Sfântul Ilie-Rahova church on rails, workers between the tracks', credit: 'Archive photo of the move' },
  },
  {
    id: 'ioan-nou',
    name: 'Sfântul Ioan Nou Church',
    short: 'Sf. Ioan Nou',
    at: [292, 20, 1335],
    marks: [[296, 1336]],
    view: [0.7, -0.6],
    moved: 'Moved in the 1980s',
    address: '39 Ion C. Brătianu Boulevard',
    history: [
      'An 18th-century church at the corner of Piața Unirii and Ion C. Brătianu Boulevard.',
      'It is one of the churches Iordăchescu’s team moved rather than demolish, when Piața Unirii was doubled ' +
        'in size for the new boulevard.',
    ],
    source: { title: 'Wikipedia, “Ceaușima”', url: 'https://en.wikipedia.org/wiki/Ceau%C8%99ima' },
    photo: {
      file: 'ioan-nou.jpg',
      alt: 'Sfântul Ioan Nou church seen across Piața Unirii, passers-by in winter coats',
      credit: 'Photo: Fortepan / Urbán Tamás, 1986, CC BY-SA 3.0',
      creditUrl:
        'https://commons.wikimedia.org/wiki/File:Piata_Unirii_a_Bulevardul_Ion_C._Bratianu_torkolat%C3%A1n%C3%A1l,_szemben_a_Szent_%C3%9Aj_J%C3%A1nos_(Sfantul_Ioan_cel_Nou)_templom._Fortepan_31984.jpg',
    },
  },
  {
    id: 'olari',
    name: 'Olari Church',
    short: 'Olari',
    at: [1380, 22, 2179],
    marks: [[1381, 2180]],
    view: [-0.5, -0.8],
    moved: 'Moved in 1982 · about 80 m',
    address: '6 Olari Street',
    history: [
      'Built in 1758 by the potters’ guild (olari), in the time of Prince Scarlat Ghica, on a trefoil plan with a ' +
        'tower over the nave.',
      'It was slid about 80 m to a place behind a block of flats; the move was filmed in 1982 (“Mutarea ' +
        'bisericii Olari”, directed by Slavomir Popovici).',
    ],
    source: { title: 'Wikipedia, “Biserica Olari”', url: 'https://ro.wikipedia.org/wiki/Biserica_Olari_din_Bucure%C8%99ti' },
    photo: { file: 'olari.jpg', alt: 'Olari church on its new site, with new blocks and cranes behind', credit: 'Archive photo of the move' },
  },
]
