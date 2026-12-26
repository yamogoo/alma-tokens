import { bindingProblem, propertyKind } from '@alma-tokens/tokens/recipe-token-kinds';
import type { RecipeOverrides } from '@alma-tokens/tokens/recipe-styles';

export * from '@alma-tokens/tokens/recipe-styles';

// Overrides accept fixed lengths only on geometry declarations. Keep arbitrary CSS out of project data.
const lengths = new Set([
  'height', 'minHeight', 'maxHeight', 'width', 'minWidth', 'maxWidth', 'gap', 'rowGap', 'columnGap',
  'padding', 'paddingBlockStart', 'paddingBlockEnd', 'margin', 'marginInline', 'marginBlock', 'marginTop',
  'marginBottom', 'iconSize', 'size', 'paddingInline', 'paddingInlineStart', 'paddingInlineEnd',
  'paddingBlock', 'borderRadius', 'borderWidth', 'strokeWidth', 'outlineWidth', 'outlineOffset',
]);

export function isPixelOverride(property: string, value: unknown): value is string {
  if (!lengths.has(property) || typeof value !== 'string' || !/^-?\d+(?:\.\d+)?px$/.test(value)) return false;
  const pixels = Number.parseFloat(value);
  return Number.isFinite(pixels) && (pixels >= 0 || property === 'outlineOffset');
}

export function recipeTokenProblem(property: string, source: string) {
  const kind = propertyKind(property);
  if (kind === 'color' && !source.startsWith('theme/default/')) return 'Choose a theme color.';
  if (!kind) return 'This property does not accept token overrides.';
  return bindingProblem(kind, source);
}

export function assertRecipeToken(property: string, source: string) {
  const problem = recipeTokenProblem(property, source);
  if (problem) throw Error(property + ' — ' + problem);
}

export function validateRecipeBindings(overrides?: RecipeOverrides) {
  for (const entries of Object.values(overrides?.appearances ?? {})) {
    for (const [component, rules] of Object.entries(entries)) for (const { set } of rules) {
      for (const [slot, styles] of Object.entries(set)) for (const [property, value] of Object.entries(styles)) {
        if (isPixelOverride(property, value)) continue;
        if (typeof value !== 'object' || !value || !('token' in value) || typeof value.token !== 'string' || value.field)
          throw Error('Expected a token reference or valid geometry length for ' + component + '.' + slot + '.' + property);
        const problem = recipeTokenProblem(property, value.token);
        if (problem) throw Error(component + '.' + slot + '.' + property + ' — ' + problem);
      }
    }
  }
}
