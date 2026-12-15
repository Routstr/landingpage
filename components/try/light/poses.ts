import { reach, type Pose } from "./fibres";

/* One pose of the light for each scene, in page order. On a wide screen it
   stands beside the words; on a narrow one it stands above them. */
const still = { chosen: 0, blur: 1, mark: 0 };
const WIDE: Pose[] = [
  { ...still, form: 0, x: 2.6, y: 0.1, yaw: -0.42, pitch: 0.2, roll: -0.34, scale: 1.05, gain: 1, pulse: 0.8 },
  { ...still, form: 1, x: 2.2, y: -0.7, yaw: -0.62, pitch: 0.86, roll: 0.05, scale: 0.9, gain: 0.9, pulse: 0.2, chosen: 1, blur: 0.7 },
  { ...still, form: 2, x: 0, y: -1.42, yaw: 0, pitch: 0.12, roll: 0.05, scale: 1, gain: 0.55, pulse: 2.6 },
  { ...still, form: 3, x: -1.98, y: -0.05, yaw: 0.2, pitch: 1.0, roll: 0.3, scale: 0.98, gain: 0.4, pulse: 1.3 },
  { ...still, form: 4, x: 1.36, y: 0, yaw: 0, pitch: 0.2, roll: 0, scale: 1.0, gain: 0.38, pulse: 1.5 },
  { ...still, form: 7, x: 1.5, y: -0.1, yaw: -0.5, pitch: 0.16, roll: 0.42, scale: 0.9, gain: 0.5, pulse: 1.6, blur: 0.3 },
  { ...still, form: 7, x: 0, y: -1.0, yaw: 0, pitch: 0.1, roll: 0.02, scale: 1, gain: 0.5, pulse: 1.2, blur: 0.2 },
  { ...still, form: 5, x: 0, y: -1.45, yaw: 0, pitch: 0.08, roll: 0, scale: 1, gain: 0.7, pulse: 1.1, chosen: 0.6, blur: 0.5 },
  { ...still, form: 6, x: 0, y: 0.52, yaw: 0, pitch: 0, roll: 0, scale: 0.98, gain: 2.3, pulse: 1.2, blur: 0, mark: 1 },
];
const NARROW: Pose[] = [
  { ...still, form: 0, x: 0.12, y: 0.98, yaw: -0.5, pitch: 0.2, roll: -0.5, scale: 0.6, gain: 1, pulse: 0.8 },
  { ...still, form: 1, x: 0.2, y: 0.8, yaw: -0.62, pitch: 0.86, roll: 0.05, scale: 0.5, gain: 0.9, pulse: 0.2, chosen: 1, blur: 0.7 },
  { ...still, form: 2, x: 0, y: 0.95, yaw: 0, pitch: 0.12, roll: 0.3, scale: 0.6, gain: 0.55, pulse: 2.6 },
  { ...still, form: 3, x: 0, y: 1.25, yaw: 0.2, pitch: 1.0, roll: 0.3, scale: 0.44, gain: 0.22, pulse: 1.3 },
  { ...still, form: 4, x: 0, y: 1.02, yaw: 0, pitch: 0.2, roll: 0, scale: 0.5, gain: 0.38, pulse: 1.5 },
  { ...still, form: 7, x: 0, y: 1.0, yaw: -0.3, pitch: 0.16, roll: 0.3, scale: 0.6, gain: 0.5, pulse: 1.6, blur: 0.3 },
  { ...still, form: 7, x: 0, y: 1.02, yaw: 0, pitch: 0.1, roll: 0.08, scale: 0.62, gain: 0.5, pulse: 1.2, blur: 0.2 },
  { ...still, form: 5, x: 0, y: -1.45, yaw: 0, pitch: 0.1, roll: 0, scale: 0.8, gain: 0.55, pulse: 1.1, chosen: 0.6, blur: 0.5 },
  { ...still, form: 6, x: 0, y: 0.1, yaw: 0, pitch: 0, roll: 0, scale: 0.6, gain: 2.1, pulse: 1.4, blur: 0, mark: 1 },
];
/* How the page opens: one cable of light crosses it, then lets go into the first shape. */
const OPENING_WIDE: Pose = { ...still, form: 2, x: 0.4, y: 0.1, yaw: 0, pitch: 0.1, roll: -0.16, scale: 1, gain: 0.34, pulse: 4 };
const OPENING_NARROW: Pose = { ...still, form: 2, x: 0, y: 1.0, yaw: 0, pitch: 0.1, roll: -0.3, scale: 0.6, gain: 0.5, pulse: 4 };

export type View = { width: number; height: number; dpr: number; column: number };

export function poses({ width, height, column }: View, band: boolean) {
  const half = reach(width / height);
  if (band) {
    const size = Math.min(1.5, Math.max(0.62, half / 4.6));
    const lanes = { ...still, yaw: -0.58, pitch: 0.86, roll: 0.05, blur: 0.7 };
    return {
      opening: { ...lanes, form: 2, x: half * 0.2, y: 0.1, yaw: 0, pitch: 0.1, roll: -0.04, scale: size * 1.3, gain: 0.26, pulse: 4 },
      list: [{ ...lanes, form: 1, x: half * 0.52, y: -0.28, scale: size, gain: 0.6, pulse: 0.25, chosen: 1 }],
    };
  }
  if ((width <= 760 && height > 540) || width <= height) return { opening: OPENING_NARROW, list: NARROW };
  // Keep the Build ring to the left of the code column.
  const edge = (column * 2 - 1) * half - 0.12;
  const scale = Math.min(0.98, Math.max(0.6, (edge + half) / 2.2));
  return {
    opening: OPENING_WIDE,
    list: WIDE.map((pose) => pose.form === 3 ? { ...pose, scale, x: edge - 1.5 * scale } : pose),
  };
}
