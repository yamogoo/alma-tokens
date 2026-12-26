import { bindingProblem, propertyKind } from '@alma-tokens/tokens/recipe-token-kinds';
import { logicalPadding, type RecipeOverrides, type Selection } from '@alma-tokens/tokens/recipe-styles';

export * from '@alma-tokens/tokens/recipe-styles';

// Only run on the new revision's owned copy. No rewriting of inherited or pinned sources.
export function migrateRecipePadding(overrides?: RecipeOverrides) {
  for (const entries of Object.values(overrides?.appearances ?? {}))
    for (const [id,rules] of Object.entries(entries)) if (!id.includes('.'))
      for (const rule of rules)
        for (const [part,decl] of Object.entries(rule.set)) rule.set[part] = logicalPadding(decl)
}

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

export function sameSelector(a:Selection,b:Selection) {
  return Object.keys(a).length===Object.keys(b).length && Object.keys(a).every(key=>a[key]===b[key])
}

export function validateRecipeBindings(overrides?: RecipeOverrides) {
  for (const entries of Object.values(overrides?.appearances ?? {})) {
    for (const [component, rules] of Object.entries(entries)) for (const [index,{when,set}] of rules.entries()) {
      for(const earlier of rules.slice(0,index)){
        if(!earlier.locked || Object.entries(earlier.when).some(([key,value])=>when[key] && when[key]!==value))continue
        for(const [slot,styles] of Object.entries(set))for(const property of Object.keys(styles))
          if(Object.hasOwn(earlier.set[slot]??{},property))throw Error('Locked property '+component+'.'+slot+'.'+property)
      }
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
