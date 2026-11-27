export type TreeState = 'CONVERGED' | 'SCATTERED' | 'PHOTO_FOCUS';

export type GestureType = 'NONE' | 'FIST' | 'OPEN_PALM' | 'PINCH';

export interface PhotoItem {
  id: string;
  title: string;
  url: string;
  isUserUploaded: boolean;
  aspectRatio: number;
}

export interface HandTrackingUpdate {
  detected: boolean;
  gesture: GestureType;
  /** Normalized mirrored cursor [0..1, 0..1] in viewport space */
  pointerX: number;
  pointerY: number;
  /** Smoothed movement delta since previous frame */
  deltaX: number;
  deltaY: number;
  /** Confidence or pinch ratio for subtle feedback */
  pinchStrength: number;
}
