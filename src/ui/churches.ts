import { useTour } from '../state/tour'

/** The control that opened the church panel, so that closing it gives the focus back there. */
let opener: HTMLElement | null = null

/** Opens the panel of a moved church and flies the camera to it. */
export function openChurch(index: number, from?: EventTarget | null) {
  if (from instanceof HTMLElement && !from.closest('.churchpanel')) opener = from
  useTour.getState().set({ church: index, churches: true })
}

/** Closes the panel; the camera returns to the city. */
export function closeChurch() {
  if (useTour.getState().church === null) return
  useTour.getState().set({ church: null })
  const back = opener
  opener = null
  // The chip may be gone if the mode was turned off meanwhile; then the focus stays where it is.
  if (back?.isConnected) back.focus({ preventScroll: true })
}
