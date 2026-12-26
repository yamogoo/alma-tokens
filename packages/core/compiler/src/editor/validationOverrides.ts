import type {ContrastResult} from './contrast';
import {ALMA_MODULES_ROOT, canonicalThemeAliases, type ThemeBuilderConfig, type ThemeMode} from './domain';
import {appearancePath} from './tokenArchitecture';
import {appearanceColorIsOverridden, resetAppearanceReference} from './tokenAuthoringMutations';

type Check = Pick<ContrastResult, 'status' | 'mode' | 'foreground' | 'background'> & {
  appearance: string;
  overrides: {foreground: boolean; background: boolean};
};

function removeMode(records: Record<string, Partial<Record<ThemeMode, string>>>, id: string, mode: ThemeMode) {
  delete records[id][mode];
  if (!Object.keys(records[id]).length) delete records[id];
}

export function planContrastResets(config: ThemeBuilderConfig, checks: readonly Check[]) {
  // A shared mode can fail in multiple appearances and against multiple backgrounds.
  const resets = new Map<string, () => void>();
  const paths = new Set<string>();
  const appearances = config.axes?.appearance;
  const {transparency, modules, aliases} = config.themes;
  let defaults: typeof aliases | undefined;

  for (const check of checks) {
    if (check.status !== 'fail') continue;
    const {mode} = check;
    for (const channel of ['foreground', 'background'] as const) {
      const path = check[channel];
      if (!path || !check.overrides[channel]) continue;
      const add = (key: string, reset: () => void) => {
        resets.set(key, reset);
        paths.add(path);
      };
      if (appearanceColorIsOverridden(config, path, mode)) {
        add(`reference/${mode}/${path}`, () => resetAppearanceReference(config, path, mode));
        continue;
      }
      // Resetting just opacity must preserve any preset color on the same token.
      const opacity = transparency.overrides[path]?.[mode];
      if (opacity && opacity !== 'inherit') {
        add(`opacity/${mode}/${path}`, () => removeMode(transparency.overrides, path, mode));
      }

      // Only remove the effective color source, keeping any underlying defaults.
      const code = modules.code.overrides;
      const codeId = path.startsWith(ALMA_MODULES_ROOT + '/code/') ? path.slice(ALMA_MODULES_ROOT.length + 1) : undefined;
      const alias = codeId ? undefined : aliases.find(item => appearancePath(item) === path);
      const id = codeId ?? alias?.id;
      if (!id) continue;
      const appearance = appearances?.[check.appearance];
      const base = appearance?.inherits && appearances?.[appearance.inherits];
      const source = appearance?.colorOverrides[id] !== undefined ? appearance : base;
      const origin = `${mode}Origin` as const;
      if (source && source.colorOverrides[id] !== undefined) {
        add(`appearance/${source.id}/${id}`, () => { delete source.colorOverrides[id]; });
      } else if (codeId && code?.[codeId]?.[mode]) {
        add(`code/${mode}/${codeId}`, () => removeMode(code, codeId, mode));
      } else if (alias?.[origin] === 'user') {
        // Older drafts store manual values directly on standard aliases.
        defaults ??= canonicalThemeAliases([]);
        const original = defaults.find(item => item.id === id);
        if (original) add(`alias/${mode}/${id}`, () => {
          alias[mode] = original[mode];
          alias[origin] = 'auto';
          delete alias[`${mode}OpacityRef`];
        });
      }
    }
  }
  return {tokenCount: paths.size, apply: () => { for (const reset of resets.values()) reset(); }};
}
