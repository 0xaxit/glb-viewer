import { Box3, MathUtils, Sphere, Vector3 } from 'three'
import type { Object3D } from 'three'

export const FOV = 40
/** Framing slack around the model's bounding sphere. */
export const FIT_PADDING = 1.25
/** Zooming out stops once the model is this tall relative to the viewport. */
export const MIN_SCREEN_COVERAGE = 0.7

/**
 * Candidate opening angles, in radians of azimuth around Y. A GLB carries no idea
 * of which way is "front", and the corner-on default lands on the back of about
 * half of them, so the preview renderer scores these four and keeps the winner.
 */
export const CANDIDATE_AZIMUTHS = [Math.PI / 4, (3 * Math.PI) / 4, (5 * Math.PI) / 4, (7 * Math.PI) / 4]

/** Default when nothing has been scored yet — the front-right three-quarter view. */
export const DEFAULT_AZIMUTH = CANDIDATE_AZIMUTHS[0]

/** Elevation of the camera relative to its horizontal reach, matching a 3/4 view. */
const ELEVATION = 0.55

/** Unit-ish camera direction for an azimuth; call `setLength(distance)` on it. */
export function cameraDirection(azimuth: number) {
  return new Vector3(Math.sin(azimuth) * Math.SQRT2, ELEVATION, Math.cos(azimuth) * Math.SQRT2)
}

export type ModelFit = {
  /** Bounding-sphere radius of the centred model. */
  radius: number
  /** Camera distance that frames the whole model. */
  distance: number
  /** Furthest the camera may dolly before the model shrinks past the floor. */
  maxDistance: number
  /** Y of the model's underside once centred — where the ground plane sits. */
  floor: number
  /** Offset that moves the model's centre onto the origin. */
  offset: Vector3
}

/**
 * Measures an object and works out how to frame it: the offset that centres it on
 * the origin, and the camera distances that fit it without letting the camera fly
 * inside it or drift so far the model shrinks to nothing.
 *
 * Shared by the viewer and the preview renderer so a card's cover art shows the
 * same framing the model opens with.
 */
export function computeFit(object: Object3D, aspect: number): ModelFit {
  const box = new Box3().setFromObject(object)
  const center = box.getCenter(new Vector3())
  const sphere = box.getBoundingSphere(new Sphere())
  const radius = Math.max(sphere.radius, 0.001)

  // Fit against whichever field of view is tighter — vertical on wide
  // viewports, horizontal on narrow ones.
  const vFov = MathUtils.degToRad(FOV)
  const hFov = 2 * Math.atan(Math.tan(vFov / 2) * aspect)
  const fov = Math.min(vFov, hFov)
  const fitDistance = (radius / Math.sin(fov / 2)) * FIT_PADDING

  // Pull-back limit: the model's own height must still span MIN_SCREEN_COVERAGE
  // of the viewport. Measured against the vertical FOV, since that is what
  // "screen height" means regardless of aspect.
  const halfHeight = (box.max.y - box.min.y) / 2
  // The silhouette is set by the face nearest the camera, not the centre, so
  // add the footprint's reach toward the camera — worst case over any orbit
  // angle. Without it the model overshoots the target by that magnification.
  const halfDepth = Math.hypot(box.max.x - box.min.x, box.max.z - box.min.z) / 2
  const coverageLimit = halfHeight / (MIN_SCREEN_COVERAGE * Math.tan(vFov / 2)) + halfDepth
  // Floored at the dolly-in limit so a very flat model can't pull the camera
  // inside itself.
  const maxDistance = Math.max(coverageLimit, radius * 1.2)

  return {
    radius,
    // The coverage floor outranks the fit, so the opening view already obeys it
    // rather than starting outside the range the controls allow.
    distance: Math.min(fitDistance, maxDistance),
    maxDistance,
    floor: box.min.y - center.y,
    offset: center.clone().multiplyScalar(-1),
  }
}
