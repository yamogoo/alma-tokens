import {
  materialContract, materialFields, materialOwners, materialParts, presets, resolveMaterial, validateMaterials,
  type MaterialConfig, type MaterialMode, type MaterialOwner,
} from '@alma-tokens/tokens/materials';

export function materialFacet(config: MaterialConfig, owner: MaterialOwner) {
  return {
    part: materialParts[owner],
    assignment: config.materialRecipes?.[owner],
    light: resolveMaterial(config, owner, 'light'),
    dark: resolveMaterial(config, owner, 'dark'),
  };
}

export function materialDocument(config: MaterialConfig, owners = materialOwners) {
  validateMaterials(config);
  const library = presets(config);
  function fields(id: string, mode: MaterialMode) {
    const resolved = resolveMaterial({ ...config, materialRecipes: undefined }, 'Surface', mode, { material: id });
    const values = resolved.values!;
    return Object.fromEntries(materialFields.map(key => [key, {
      $type: key === 'blur' ? 'dimension' : 'number', $value: values[key],
    }]));
  }
  return {
    contract: materialContract, config,
    presets: Object.fromEntries(Object.entries(library).map(([id, preset]) => [id, {
      ...preset, light: fields(id, 'light'), dark: fields(id, 'dark'),
    }])),
    parts: Object.fromEntries(owners.map(owner => [owner, materialFacet(config, owner)])),
  };
}

export function materialMarkdown(config: MaterialConfig) {
  const doc = materialDocument(config);
  return ['## Surface materials', '', materialContract.selection, materialContract.geometry, materialContract.tint,
    materialContract.protection, materialContract.fallback, materialContract.inactive, '',
    ...Object.entries(doc.parts).map(([owner, part]) => '- ' + owner + '.' + part.part + ' · ' +
      (part.light.id ?? 'standard') + ' · ' + part.light.source + ' · ' + JSON.stringify(part)),
    '', '~~~json', JSON.stringify(doc.presets, null, 2), '~~~', ''].join('\n').replaceAll('<', '&lt;');
}

// A composition stores scalar edits at ordinary part addresses. Only this
// boundary reconstructs a dimension and a sparse instance patch.
export function materialInputs(props: Record<string, string | boolean | number>) {
  const overrides: Partial<import('@alma-tokens/tokens/materials').MaterialValues> = {};
  for (const field of materialFields) {
    const value = props[field];
    if (typeof value !== 'number') continue;
    if (field === 'blur') overrides.blur = { value, unit: 'px' };
    else overrides[field] = value;
  }
  return { material: typeof props.material === 'string' ? props.material : undefined, overrides };
}

export function partMaterials(config: MaterialConfig, name: string, props: Record<string, string | boolean | number>, selectionInherited = false) {
  const owner = materialOwners.find(key => key === name);
  if (!owner) return;
  const local = materialInputs(props);
  if (selectionInherited) local.material = undefined;
  if (!Object.keys(local.overrides).length && local.material === undefined && !config.materialRecipes?.[owner] && !config.components?.[owner]?.defaults?.material) return;
  return { part: materialParts[owner], local, light: resolveMaterial(config, owner, 'light', local),
    dark: resolveMaterial(config, owner, 'dark', local) };
}
