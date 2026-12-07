# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

A jury judging a student architecture project. During the presentation the student presents the site live on a
projector or big screen, while the jury members scan a QR code (`public/qr.svg`) and open the same site on their
own phones. The site exists for this presentation; visitors who find the link later are welcome but are not a
design goal.

## Product Purpose

A 3D tour of the Palace of the Parliament in Bucharest that shows the building as architecture and, with equal
weight, what was destroyed to build it. The jury should leave understanding the cost of the palace: the old
neighbourhood that was cleared, the people moved, the churches demolished or moved, and the halls that replaced
them, every fact with its source. Success is a jury that follows the tour on a phone without help and is convinced
of that story.

## Positioning

Not a tourist guide to a famous building: an evidenced account of the palace and its price, told in one continuous
3D model, from today's city, back to the neighbourhood before 1984, through the halls, the demolitions and the
moved churches, to a map. Every figure and sentence is sourced; anything read from a photo or the model is
labelled as such.

## Operating Context

- Shown live on a projector by the presenter, and explored at the same time on the jury's phones (phone view
  matters most).
- Live at `https://stevenenson.github.io/Palatul-Parlamentului-/` on GitHub Pages; every push to `main` publishes it.
- Two pages: the tour (`/`: today's city, before 1984, moved churches, the palace model, the halls with videos,
  "The demolitions" board, a map) and History (`/history/`: 11 chapters next to a fixed 3D model).

## Capabilities and Constraints

- React + three.js (react-three-fiber) built with Vite; English text; the city model is the project's own
  OpenStreetMap model.
- Facts only with a source. Text read from photos or the model is stated as such, without figures.
- OpenStreetMap attribution ("© colaboratorii OpenStreetMap, ODbL") on the first screen and in the footer.
  Google Street View only through its official embed, nothing downloaded.
- Real photos and videos of people go online only after the user approves, with a source and licence for each.
- Must work without WebGL (text and media still readable) and with reduced motion.
- Undecided: whether the source repository becomes private.

## Brand Commitments

An earlier version was rejected because it "looked cheap": the bar is an uncluttered, high-quality look. The
existing interface (serif display type, warm paper tones, restrained panels) is the incumbent design.

## Evidence on Hand

- Interviews: 2 in the Gallery of Honour, 1 teacher's interview in the Human Rights Hall (`public/media/videos/`).
- 4 demolition photos (`public/media/demolitions/`), without licences yet; photo 2 credits Andrei Pandele.
- Moved churches' archive photos with credits (`public/media/churches/`).
- History text and sources in `src/content/history.ts`; the 1911 city plan (public domain) traced in
  `public/data/uranus.json`.
- Absent, and not to be invented: names and summaries of the gallery speakers, the teacher's name, licences for
  the demolition photos, photos of the halls.

## Product Principles

1. The cost is as important as the building: demolitions and moved churches get the same care as the halls.
2. Every claim is sourced; when in doubt, say less.
3. Phone first, projector second: everything must read on a 390 px screen and hold up on a big one.
4. Quiet and precise over busy: quality is shown through restraint, never decoration.

## Accessibility & Inclusion

Usable without WebGL and with reduced motion; images have alt text and sources; controls work by keyboard and
touch (arrows, swipe).
