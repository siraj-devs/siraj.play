const EPSILON = 1e-9;

/** True when `value` is `min + k × step` for an integer k (float-tolerant). */
export function isOnStep(value: number, min: number, step: number): boolean {
  const k = (value - min) / step;
  return Math.abs(k - Math.round(k)) < EPSILON * Math.max(1, Math.abs(k));
}

export function isValidSliderValue(
  value: number,
  slider: { min: number; max: number; step: number },
): boolean {
  return (
    Number.isFinite(value) &&
    value >= slider.min - EPSILON &&
    value <= slider.max + EPSILON &&
    isOnStep(value, slider.min, slider.step)
  );
}
