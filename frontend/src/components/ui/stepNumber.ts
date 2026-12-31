export interface NumberLimits {
  min: number;
  max?: number;
  step?: number;
}

export function clampNumber(value: number, { min, max = Infinity }: NumberLimits): number {
  return Math.min(max, Math.max(min, value));
}

/** The next multiple of the step in that direction, so 3000 goes to 3072 or 2560 in steps of 512. */
export function stepNumber(value: number, direction: 1 | -1, limits: NumberLimits): number {
  const { step = 1 } = limits;
  const steps = value / step;
  const next = direction > 0 ? Math.floor(steps) + 1 : Math.ceil(steps) - 1;
  return clampNumber(next * step, limits);
}
