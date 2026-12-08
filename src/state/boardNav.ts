import { DEMOLITION_PHOTOS } from '../content/demolitions'

/**
 * The buttons over the demolitions board (`ui/BoardNav.tsx` registers them; `three/rooms/DemolitionBoardMesh.tsx`
 * moves them onto the board every frame): ← and → on the red pins at the edges of the photo in view, and on the
 * whole board one button on each photo's numbered disc.
 */
export const boardButtons = {
  back: null as HTMLElement | null,
  next: null as HTMLElement | null,
  discs: DEMOLITION_PHOTOS.map(() => null as HTMLElement | null),
}
