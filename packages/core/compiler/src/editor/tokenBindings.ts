import { assertBinding, propertyKind } from '@alma-tokens/tokens/recipe-token-kinds';
import type { ThemeBuilderConfig } from './domain';
import { validateRecipeBindings } from './recipeStyles';

function calibration(path: string, table: object) {
  for (const [key, value] of Object.entries(table)) {
    const target = path + '/' + key;
    if (value && typeof value === 'object') calibration(target, value);
    else if (typeof value === 'string') assertBinding(target, value, propertyKind(key));
  }
}

/** Validate authored edges after migrations, before accepting or exporting a project. */
export function validateTokenBindings(config: ThemeBuilderConfig) {
  const { components, composition } = config;
  validateRecipeBindings(components.recipeOverrides);
  calibration('dimensions', components.dimensions);
  if (config.axes) calibration('density', config.axes.density);
  if (config.relationships) calibration('relationships/layout', config.relationships.layout);
  for (const role of config.opacity ?? []) assertBinding(role.id, role.reference, 'opacity');
  if (components.card) calibration('card', components.card.density);
  for (const records of [components.overrides, ...config.products.map(product => product.components)]) {
    for (const { id, reference, density } of records ?? []) {
      const path = id.startsWith('component/') ? id : 'component/default/' + id;
      if (reference) assertBinding(path, reference);
      for (const source of Object.values(density ?? {})) assertBinding(path, source);
    }
  }
  if (!composition) return;
  for (const [key, scale] of Object.entries(composition.view))
    for (const [size, source] of Object.entries(scale)) assertBinding('view/' + key + '/size/' + size, source);
  for (const mappings of [composition.mappings, ...Object.values(composition.themes)]) {
    for (const [owner, mapping] of Object.entries(mappings)) {
      const prefix = 'theme/default/composed/' + owner + '/';
      for (const [slot, source] of Object.entries(mapping.geometry ?? {})) assertBinding(prefix + slot, source);
      if (mapping.gap) assertBinding(prefix + 'gap', mapping.gap);
      const insets = typeof mapping.inset === 'string' ? [mapping.inset] : Object.values(mapping.inset ?? {});
      for (const source of insets) assertBinding(prefix + 'inset', source);
    }
  }
}
