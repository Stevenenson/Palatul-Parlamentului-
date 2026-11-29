/**
 * The time journey above today's city: the texts of its two stops. Every statement comes from the
 * sources below (the English Wikipedia article "Ceaușima", section "Uranus area", and the Romanian
 * article on Mihai Vodă Monastery for Michael the Brave and the 289 m). The old streets on the model come from the 1911
 * city plan; the houses along them are illustrative, and the texts say so.
 */

export const PAST_SOURCE = {
  title: 'Wikipedia, “Ceaușima”',
  url: 'https://en.wikipedia.org/wiki/Ceau%C8%99ima',
}

export const PLAN_1911 = {
  title: 'City plan of Bucharest, 1911 (Serviciul Geografic al Armatei)',
  url: 'https://commons.wikimedia.org/wiki/File:Bucure%C8%99ti,_harta_1911,_Serviciul_Geografic_al_Armatei.jpg',
}

/** The project that laid the Civic Centre over other cities: the idea behind "Show what was built". */
export const PORTMANTEAU = {
  url: 'https://www.portmanteau.ro',
  authors: 'Bogdan Ilie, Dan Achim',
}

export const PAST_TEXT = {
  overline: 'Before 1984 · Uranus',
  title: 'The hill before the palace',
  lead:
    'Uranus was a neighbourhood of houses, villas and monuments on Dealul Spirii, the most prominent hill in ' +
    'Bucharest. Mihai Vodă Monastery, built by Michael the Brave, stood on a smaller hill beside it.',
  note: 'Streets after the 1911 city plan; the houses are illustrative, not surveyed.',
}

export const SITE_TEXT = {
  overline: '1983–1989 · The building site',
  title: 'Cleared for the palace',
  lead:
    'Demolition began in 1983. The hill was reshaped to carry the palace, and Mihai Vodă church was moved ' +
    'to a new place between blocks of flats.',
  facts: [
    { label: 'Area cleared', value: '≈154 ha' },
    { label: 'Works began', value: 'June 1984' },
    { label: 'Church moved', value: '289 m' },
  ],
}
