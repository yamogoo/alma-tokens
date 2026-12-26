export * from './engine.js';
export * from './stops.js';
export { rgb as hexToRgb, generatedColorAtStep as colorAtStep } from './engine.js';
export * from './distribution.js';
export type { ColorScaleDistribution, ColorConfig, SourceColor, ColorToken, ColorRoleToken, AlphaColorToken, AlphaAlias, ScaleProfile } from '../../types.js';
import type { ColorConfig } from '../../types.js';
import { resolveColorSteps } from './stops.js';

export const DEFAULT_COLOR_PROFILE = 'hct';

export function createColorConfig(overrides: Partial<ColorConfig> = {}): ColorConfig & { steps: number[] } {
  const config = structuredClone<ColorConfig>({ profile: DEFAULT_COLOR_PROFILE, sources: [{ id: 'primary', name: 'Primary', hex: '#6750A4', role: 'action' }], ...overrides });
  return { ...config, steps: resolveColorSteps(config), sources: config.sources.map(({ scale: _legacyScale, ...source }) => source) };
}

export * from './runtime.js';
export { foundationAlpha } from './alphaCurve.js';
