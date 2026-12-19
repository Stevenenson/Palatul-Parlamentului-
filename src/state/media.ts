/**
 * Elementele video ale filmărilor, după `id`-ul filmării. Holograma le creează, iar cardul
 * din pagină are nevoie de ele ca să pornească sunetul chiar în handlerul de click:
 * Safari și iPhone opresc o filmare căreia i se dă sunet în afara unui gest al utilizatorului.
 */
export const recordingVideos = new Map<string, HTMLVideoElement>()

/**
 * Pauses every hall video. Used when the 3D scene stops drawing (a plaster model is open full size, or the page
 * is hidden): the hologram's own frame loop, which normally pauses them, does not run then.
 */
export function pauseAllRecordings() {
  for (const video of recordingVideos.values()) if (!video.paused) video.pause()
}
