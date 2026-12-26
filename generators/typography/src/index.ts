export { generateTypography } from './engine.js';
export type { TypographyConfig, TypographyRow, TypographyCalibration, TypographyPreset, TypographyPresetId, TypographyModelId } from '../../types.js';
import { modernIdeTypography, typographyPresets } from './engine.js';
import type { TypographyConfig, TypographyPreset, TypographyPresetId } from '../../types.js';

export function getTypographyPresets(): TypographyPreset[] { return structuredClone(typographyPresets); }
export function getModernIdeTypographyPreset(): TypographyPreset { return structuredClone(modernIdeTypography); }
import {isSemanticTypographyId} from './semantic.js'
export function createTypographyConfig(preset: TypographyPresetId = 'alma', overrides: Partial<TypographyConfig> = {}): TypographyConfig {
  const selected = [modernIdeTypography, ...typographyPresets].find(item => item.id === preset);
  if (!selected) throw new Error(`Unknown typography preset: ${preset}`);
  const calibration = overrides.semanticScale && selected.calibration
    ? Object.fromEntries(Object.entries(selected.calibration).filter(([id])=>isSemanticTypographyId(id)))
    : selected.calibration
  return structuredClone({ ...selected.defaults, presetId: preset, calibration, ...overrides });
}
export { isSemanticTypographyId,typographyRoles,legacyTypographyBindings,type SemanticTypographyId } from './semantic.js';
