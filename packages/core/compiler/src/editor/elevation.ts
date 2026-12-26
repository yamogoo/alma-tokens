/** Stable semantic depth levels select slots from the active Foundation profile. */
export const ELEVATION_DEPTH_REFERENCES = {
  low: 'elevation/1',
  medium: 'elevation/2',
  high: 'elevation/4',
} as const;

export function elevationDepthPath(level: string): string {
  return `component/default/archetypes/elevation/${level}/depth`;
}

/** Pick the closest visible opacity to the Foundation sample on the active scale. */
export function elevationOpacityStep(steps: readonly number[]): number {
  const target = 24;
  return steps.reduce((best, step) =>
    step > 0 && Math.abs(step - target) < Math.abs(best - target) ? step : best, 100);
}

/** Use the same depth-to-shadow calibration as the Foundation scale preview. */
export function elevationShadow(depth: number, color: string): string {
  return `0 ${depth}px ${Math.max(0, depth * 3)}px ${color}`;
}
