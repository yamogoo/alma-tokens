import { assertCssTokenName } from '@alma-tokens/core-tokens/css-scopes';
import { moveScaleStep } from '../colorScales';
import type { RecipeStyles } from '../recipeStyles';
import { isAlias, isObject, type SourceToken } from './types';

// Follow the resting fill to its role before resolving the role to a primitive.
// The step order is absolute and must not reverse when the theme changes.
export function splitButtonTones(styles: RecipeStyles, tokens: Map<string, SourceToken>,
  names: Map<string, string>, prefix: string, appearance: string) {
  const scales = new Map<string, number[]>();
  function palette(id: string, seen = new Set<string>()): string | undefined {
    const token = tokens.get(id);
    if (!token || seen.has(id)) return;
    if (token.metadata.family === 'palette' || token.metadata.family === 'role') return id;
    seen.add(id);
    const fill = token.variants?.appearance?.[appearance] ?? token.value;
    const source = isObject(fill) && Array.isArray(fill.components) ? fill.components[0] : fill;
    if (isAlias(source)) return palette(source.alias, seen);
    const colors = token.extensions?.['org.alma.colorCompositions'];
    const color = isObject(colors) && colors[appearance];
    if (isObject(color) && typeof color.colorRef === 'string') return palette(color.colorRef, seen);
  }

  const groups = new Map<string, string[]>();
  for (const { when, set } of styles.compoundVariants) {
    const fill = set.root?.background;
    if (when.state !== 'default' || !when.intent || !when.treatment || !when.prominence ||
        !fill || typeof fill !== 'object' || !('token' in fill)) continue;
    const id = palette(fill.token);
    if (!id) continue;
    const family = id.slice(0, id.lastIndexOf('/') + 1);
    const step = Number(id.slice(family.length));
    let steps = scales.get(family);
    if (!steps) {
      steps = [...tokens.keys()].filter(key => key.startsWith(family))
        .map(key => Number(key.slice(family.length))).filter(Number.isFinite).sort((a, b) => a - b);
      scales.set(family, steps);
    }
    const darker = names.get(family + moveScaleStep(step, 1, steps));
    const lighter = names.get(family + moveScaleStep(step, -1, steps));
    if (!darker || !lighter) continue;
    const body = '--' + prefix + '-split-button-darker:var(' + darker + ');--' + prefix + '-split-button-lighter:var(' + lighter + ')';
    const selectors = groups.get(body) ?? [];
    const attributes = ['intent', 'treatment', 'prominence'].map(axis =>
      '[data-' + axis + '="' + assertCssTokenName(when[axis]) + '"]').join('');
    selectors.push('.' + prefix + '-split-button__main' + attributes + '+.' + prefix + '-split-button__separator');
    groups.set(body, selectors);
  }
  return [...groups].map(([body, selectors]) => selectors.join(',') + '{' + body + '}').join('\n');
}
