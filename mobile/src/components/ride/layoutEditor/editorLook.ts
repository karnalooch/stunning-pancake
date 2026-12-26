import { ALPINE_DAY, ALPINE_NIGHT_RIDE } from '../../../theme/alpineIvory';

/** Colours of the editor from the boards UKLAD-JAZDY-01 and -02; night only when opened from a ride. */
export const editorLook = (night: boolean) =>
  night
    ? { ink: ALPINE_NIGHT_RIDE.ink, mark: ALPINE_NIGHT_RIDE.chip.pausedInk, face: ALPINE_NIGHT_RIDE.speedFace }
    : { ink: ALPINE_DAY.ink, mark: ALPINE_DAY.label, face: ALPINE_DAY.field };
