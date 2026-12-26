import {
  applyAlmaBorderRelationships,
  applyTypographyPreset,
  ALMA_SURFACE_MODEL_ROOT,
  type TypographyPresetId,
} from '../domain';
import { planContrastResets } from '../validationOverrides';
import { buildTheme } from './theme';
import { carrier, preset } from './project';
import { transferPaletteRole } from '../paletteRoleEdit';
import { changeColorScale } from '../specializedEditors';
import { NO_COLOR_ROLE, isUnassignedColorRole } from '../colorRole';
import {
  generateColors,
  generateColorRoles,
  colorPrimitiveName,
  colorScaleSteps,
  type ColorScaleProfile,
  type ThemeBuilderConfig,
  type SourceColor,
} from '../domain';

type Edit =
  | { kind: 'reset'; appearance: string }
  | { kind: 'typography'; id: TypographyPresetId }
  | {
      kind: 'contrast';
      field: 'cardContrast' | 'cardBorderContrast' | 'layoutBorderContrast' | 'accent';
      value: number;
    }
  | ({ kind: 'preset' } & Omit<Parameters<typeof preset>[0], 'config'>)
  | ({ kind: 'carrier' } & Omit<Parameters<typeof carrier>[0], 'config'>)
  | { kind: 'scale'; scale: ColorScaleProfile }
  | { kind: 'add'; source: SourceColor }
  | { kind: 'role'; id: string; role: string };

export function editProject({ config, edit }: { config: ThemeBuilderConfig; edit: Edit }) {
  switch (edit.kind) {
    case 'reset': {
      const { validationErrors } = buildTheme(config, edit.appearance);
      planContrastResets(config, validationErrors).apply();
      break;
    }
    case 'typography':
      applyTypographyPreset(config, edit.id);
      break;
    case 'contrast': {
      if (!Number.isFinite(edit.value)) throw new Error('Invalid contrast.');
      if (edit.field === 'accent') {
        const alias = config.themes.aliases.find(
          (item) =>
            item.id === `${ALMA_SURFACE_MODEL_ROOT}/intent/accent/treatment/solid/prominence/high/background`,
        );
        if (alias) alias.light = alias.dark = `accent/${edit.value}`;
      } else if (['cardContrast', 'cardBorderContrast', 'layoutBorderContrast'].includes(edit.field)) {
        config.platform[edit.field] = edit.value;
      } else throw new Error('Unknown contrast control.');
      applyAlmaBorderRelationships(config);
      config.platform.starter = 'custom';
      break;
    }
    case 'preset':
      return preset({ ...edit, config });
    case 'carrier':
      return carrier({ ...edit, config });
    case 'scale':
      changeColorScale(config, colorScaleSteps(edit.scale));
      break;
    case 'add': {
      const { source } = edit;
      config.colors.sources.push(source);
      if (config.colors.recovery) {
        const all = generateColors(config.colors),
          aliases = generateColorRoles({ ...config.colors, recovery: undefined }, all).filter((role) =>
            role.sourceRef.startsWith(source.name + '/'),
          );
        config.colors.recovery.roles.push(...aliases.map(({ name, sourceRef }) => ({ name, sourceRef })));
      }
      break;
    }
    case 'role': {
      const { id, role } = edit;
      const source = config.colors.sources.find((item) => item.id === id);
      if (!source) throw new Error('Unknown palette.');
      const old = colorPrimitiveName(source.role),
        next = isUnassignedColorRole(role) ? NO_COLOR_ROLE : colorPrimitiveName(role);
      if (
        !isUnassignedColorRole(role) &&
        config.colors.sources.some((other) => other.id !== id && colorPrimitiveName(other.role) === next)
      ) {
        transferPaletteRole(config, id, role);
        break;
      }
      source.role = isUnassignedColorRole(role) ? NO_COLOR_ROLE : role;
      const recovery = config.colors.recovery;
      if (recovery) {
        const owns = (entry: { name: string; sourceRef: string }) =>
          !isUnassignedColorRole(old) &&
          entry.name.startsWith(old + '/') &&
          entry.sourceRef.startsWith(colorPrimitiveName(source.name) + '/');
        const owned = recovery.roles.filter(owns);
        recovery.roles = recovery.roles.filter((entry) => !owns(entry));
        if (!isUnassignedColorRole(role)) {
          const assigned = owned.length
            ? owned.map((entry) => ({ ...entry, name: next + entry.name.slice(old.length) }))
            : generateColorRoles({ ...config.colors, recovery: undefined }, generateColors(config.colors))
                .filter(
                  (entry) =>
                    entry.name.startsWith(next + '/') &&
                    entry.sourceRef.startsWith(colorPrimitiveName(source.name) + '/'),
                )
                .map(({ name, sourceRef }) => ({ name, sourceRef }));
          for (const entry of assigned)
            if (!recovery.roles.some((existing) => existing.name === entry.name)) recovery.roles.push(entry);
        }
        for (const palette of recovery.palettes) if (palette.name === source.name) palette.role = source.role;
      }

      break;
    }
    default:
      throw new Error('Unknown project edit.');
  }
  return config;
}
