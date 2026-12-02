/** A whole number from one to another, each as likely as the rest. */
export const between = (min: number, max: number): number =>
  min + Math.floor(Math.random() * (max - min + 1));
export const clamp = (value: number, min: number, max: number): number =>
  Math.min(max, Math.max(min, value));
