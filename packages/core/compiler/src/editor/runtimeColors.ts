import { colorEngineVersion, foundationAlpha, validateColorManifest, type ColorManifest, type ColorChange } from '@alma-tokens/colors';
import { colorPrimitiveName, generateColors, generateColorRoles, type ThemeBuilderConfig, type ThemeMode } from './domain';
import type { Registry } from './dtcg/types';
import { colorScaleTokens } from './dtcg/registry';
import { publicName, segment } from './dtcg/naming';
import { declarationBlock } from '@alma-tokens/core-tokens/css-scopes';
import { publicCssName } from '@alma-tokens/core-tokens/public-naming';
import { transferPaletteRole } from './paletteRoleEdit';

type Colors = ThemeBuilderConfig['colors'];
const family = (name: string) => name.slice(0,name.lastIndexOf('/'));

export function colorManifest(colors: Colors, prefix: string, selected?: Map<string,string>, mode?: ThemeMode): ColorManifest {
  prefix = segment(prefix,'colors');
  const primitives = generateColors(colors);
  const roles = generateColorRoles(colors,primitives,mode);
  const byFamily = new Map<string,Colors['sources'][number]>();
  const seeds: ColorManifest['seeds'] = Object.create(null);
  for (const source of colors.sources) {
    if (!/^#[a-f0-9]{6}$/i.test(source.hex)) continue;
    const name = colorPrimitiveName(source.name);
    // generateColors uses the first definition of a shared palette.
    if (!byFamily.has(name)) byFamily.set(name,source);
    const samples = colors.recovery ? primitives.filter(p => colorPrimitiveName(family(p.name)) === name) : [];
    const distribution = byFamily.get(name)!.distribution ?? colors.distribution;
    seeds[source.id] = { name:source.name, hex:source.hex, algorithm:byFamily.get(name)!.algorithm ?? colors.profile,
      // The manifest crosses the structured-clone boundary independently of
      // the editor. Snapshot the scalar settings even for a reactive palette.
      ...distribution && { distribution: { ...distribution } },
      ...colors.recovery && { samples:Object.fromEntries(samples.map(t => [t.step,t.hex])) } };
  }
  const manifest: ColorManifest = {schemaVersion:1,engineVersion:colorEngineVersion,gamut:'srgb',prefix,seeds,roles:Object.create(null)};
  const tokens = colorScaleTokens([],roles);
  for (const [i,token] of roles.entries()) {
    const meta = tokens[i].metadata;
    if (selected && !selected.has(meta.id)) continue;
    const source = byFamily.get(colorPrimitiveName(family(token.sourceRef)));
    if (!source) throw Error('Missing palette for ' + token.sourceRef);
    const id = family(token.name);
    const role = manifest.roles[id] ??= { seedId:source.id, stops:[] };
    if (token.step === 500) role.seedId = source.id;
    const variable = publicCssName(publicName(meta,{prefix}));
    role.stops.push({step:token.step, hex:token.hex, sourceRef:token.sourceRef, variable,
      alphaVariable:variable.replace('--'+prefix+'-color-role-', '--'+prefix+'-color-alpha-'), alphaByte:foundationAlpha(token.step)});
  }
  for (const role of Object.values(manifest.roles)) role.stops.sort((a,b) => a.step-b.step);
  validateColorManifest(manifest);
  return manifest;
}

function alphaValues(manifest: ColorManifest) {
  const alpha = new Map<string,string>();
  for (const {seedId,stops} of Object.values(manifest.roles)) {
    for (const stop of stops) alpha.set(stop.alphaVariable,manifest.seeds[seedId].hex + stop.alphaByte.toString(16).padStart(2,'0'));
  }
  return alpha;
}

export function appearanceColors(colors: Colors, prefix: string, registry: Registry, selected?: Map<string,string>) {
  const axis = registry.axes.appearance;
  const mode = registry.appearanceContexts?.[axis.default]?.colorMode;
  const manifest = colorManifest(colors, prefix, selected, mode);
  const base = alphaValues(manifest);
  const block = base.size ? declarationBlock(':root', base, manifest.prefix) + '\n' : '';
  let themes = '';
  if (colors.light || colors.dark) {
    const other = mode === 'dark' ? 'light' : 'dark';
    const alternate = alphaValues(colorManifest(colors, prefix, selected, other));
    const changed = [...base.keys()].filter(key => base.get(key) !== alternate.get(key));
    for (const id of axis.contexts) {
      const values = registry.appearanceContexts?.[id]?.colorMode === other ? alternate : base;
      if (changed.length) themes += declarationBlock('[data-theme=' + JSON.stringify(id) + ']',
        new Map(changed.map(key => [key, values.get(key)!])), manifest.prefix) + '\n';
    }
  }
  return { manifest, block, themes };
}

// Build a draft first. A rejected batch must never partially edit Foundation.
export function applyColorChanges(config: ThemeBuilderConfig, manifest: ColorManifest, changes: Record<string,ColorChange>, mode?: ThemeMode) {
  const draft = { ...config, colors:JSON.parse(JSON.stringify(config.colors)) as Colors };
  for (const [role,change] of Object.entries(changes)) {
    const original = manifest.seeds[manifest.roles[role].seedId];
    const algorithm = change.algorithm ?? original.algorithm;
    let source = draft.colors.sources.find(s => s.id === change.seedId && (s.algorithm ?? draft.colors.profile) === algorithm);
    if (!source) {
      const existing = draft.colors.sources.find(s => s.id === manifest.roles[role].seedId);
      const shared = Object.values(manifest.roles).filter(binding => binding.seedId === existing?.id).length > 1;
      const unique = existing && !shared && !draft.colors.light && !draft.colors.dark && !draft.colors.recovery && draft.colors.sources.filter(s => colorPrimitiveName(s.name) === colorPrimitiveName(existing.name)).length === 1;
      if (unique && !change.seedId && !Object.values(changes).some(c => c.seedId === existing.id)) {
        existing.hex = change.hex;
        if (algorithm === draft.colors.profile) delete existing.algorithm;
        else existing.algorithm = algorithm;
        continue;
      }
      const base = role.replaceAll('/','-') + '-seed';
      let name = base;
      for (let i=2; draft.colors.sources.some(s => colorPrimitiveName(s.name) === name || s.id === name); i++) name = base + '-' + i;
      source = {id:name, name, role:'none', ...original.distribution && {distribution:original.distribution}, hex:change.hex, ...algorithm!==draft.colors.profile && {algorithm}};
      draft.colors.sources.push(source);
    }
    const scoped = mode && draft.colors[mode]?.roles;
    if (scoped && Object.hasOwn(scoped, role)) scoped[role] = colorPrimitiveName(source.name);
    else if (draft.colors.roles || draft.colors.light || draft.colors.dark)
      (draft.colors.roles ??= {})[role] = colorPrimitiveName(source.name);
    else transferPaletteRole(draft,source.id,role);
  }
  return draft.colors;
}
