import {resolvedPlatform} from '../../../platformContext'
import {inputSelection} from '@alma-tokens/tokens/recipe-facets'
import { buttonIntents, inputIntents } from '../../../intentPolicy';
import { componentRecipeRecords } from '../../../componentRecipes';
import { backgroundEffectTokens } from '../../../backgroundEffects';
import { validateTokenBindings } from '../../../tokenBindings';
import { getAlmaFoundationProfile } from '@alma-tokens/foundations';
import { controlProfile, required, requiredProperties, resolveProduct, type Platform, type ProductRules, type Pilot, type Environment } from '@alma-tokens/core-tokens/product';
import { readRegistry } from '../../../dtcg/registry';
import { tokenClosure } from '../../../dtcg/tokenClosure';
import { componentStyles } from '../../../componentStyles';
import { isPixelOverride, selectRecipeStyles } from '../../../recipeStyles';
import { SEMANTIC_CORE_VERSION } from '../../../tokenArchitecture';
import { defaultThemeDimensions, generateFoundations, generateTypography, type ThemeBuilderConfig } from '../../../domain';
import { foundationPlatform } from '../../../sizingMigration';
import { createThemeAxes, resolveThemeAxes } from '../../../themeAxes';
import type { buildTheme } from '../../../engine/theme';
import { mergeLayer, type Product } from './model';

type Generated = ReturnType<typeof buildTheme>['generated'];
const parts = {
  Button: { slots: ['root','label','hit'], actions: ['Provide a name', 'Reserve target space', 'Activate on click, Enter or Space'] },
  Input: { slots: ['root','input','label','message'], actions: ['Associate label and error', 'Allow height to grow with text'] },
  Select: { slots: ['trigger','content','item'], actions: ['Supply value and items', 'Commit one enabled option', 'Escape closes and restores focus'] },
};
const isPaint = (key: string) => /^(color|background|borderColor|strokeColor|outlineColor|caretColor)$/.test(key);
const dimensions = { 'hit.minTargetSize': 'platform/interaction/minTargetSize', 'hit.minTouch': 'sizing/8' };
export function productRules(config: ThemeBuilderConfig, g: Generated, product: Product): ProductRules {
  validateTokenBindings(config);
  const axes = config.axes!;
  const profile = config.foundations.profile ? foundationPlatform(config.foundations.profile) : axes.selection.platform;
  if (!(profile in controlProfile)) throw Error('Unsupported product profile ' + profile);
  const platform = axes.selection.platform;
  const data: ProductRules = {
    version: config.themes.revision ? 2 : 1, core: config.themes.revision?.version ?? SEMANTIC_CORE_VERSION, preset: config.systemPresetId, platform, profile: profile as Platform,
    profileSource: config.foundations.profile ? 'foundations.profile' : 'axes.selection.platform',
    target: config.platform.target, adapter: config.platform.adapter,
    density: axes.selection.density, appearance: axes.selection.appearance, responsive: product.responsive,
    ...(config.platform.context && {authoredPlatform:structuredClone(config.platform.context),platformContext:resolvedPlatform(config,g.components,g.foundations)}),
    profiles: {}, tokens: {}, recipes: {} as ProductRules['recipes'],
    minimum: Object.fromEntries(Object.entries(axes.platform).map(([k,v]) => [k,v.minTargetSize])) as ProductRules['minimum'],
  };
  const defaults = mergeLayer(product).defaults;
  const recipes=config.themes.revision?componentRecipeRecords(config,g.components,g.canonicalTheme,g.themeGeometry,g.typography,g.foundations,backgroundEffectTokens(axes.appearance[axes.selection.appearance],config.themes.revision)):undefined;
  const geometry = new Map(g.components.map(t => [t.id,t]));
  const needed = new Set<string>();
  for (const name of Object.keys(required) as Pilot[]) {
    const styles = recipes?.find(row=>row.id===name)?.styles ?? componentStyles(name);
    if(config.themes.revision && (name==='Button'||name==='Input')){
      const domain=name==='Button'?buttonIntents(config,product.intents?.button):inputIntents(config,product.intents?.input);
      styles.variants.intent=Object.fromEntries(domain.names.map(id=>[id,styles.variants.intent[id]]));
      if(domain.defaultName)styles.defaults.intent=domain.defaultName;
      else delete styles.defaults.intent;
      styles.compoundVariants=styles.compoundVariants.filter(rule=>!rule.when.intent||domain.names.includes(rule.when.intent));
    }
    const local = {...defaults[name.toLowerCase()]};
    if(config.themes.revision && name==='Input'){
      const selection=inputSelection(typeof local.intent==='string'?local.intent:undefined,
        typeof local.presentation==='string'?local.presentation:undefined,Object.keys(styles.variants.intent));
      delete local.intent;
      Object.assign(local,selection);
    }
    const selection = { ...styles.defaults, ...Object.fromEntries(Object.entries(local).filter(([,v]) => typeof v === 'string')), size: 'md' };
    if(config.themes.revision){
      if(typeof local.intent==='string' && !Object.hasOwn(styles.variants.intent??{},local.intent))throw Error('Unavailable '+name+' intent '+local.intent);
      if(typeof local.prominence==='string' && !Object.hasOwn(styles.variants.prominence??{},local.prominence))throw Error('Unavailable '+name+' prominence '+local.prominence);
    }
    const slots = selectRecipeStyles(styles, selection);
    const bindings: Record<string,string> = {};
    for (const key of requiredProperties(name,data.version)) {
      if (key === 'hit.minTouch' || key === 'hit.minTargetSize') bindings[key] = dimensions[key];
      else {
        const [slot, property] = key.split('.');
        const ref = slots[slot]?.[property];
        if (!ref || typeof ref !== 'object' || !('token' in ref)) throw Error('Missing binding ' + name + '.md.' + key);
        const id = ref.token;
        if (ref.field) bindings[key] = id.slice('typography/'.length) + '/' + (ref.field === 'fontSize' ? 'font-size' : 'line-height');
        else {
          const owner = name === 'Button' ? 'component/default/control/button/' : 'component/default/control/input/control/';
          const concrete = id.replace('component/default/archetypes/control/', owner);
          bindings[key] = name !== 'Select' && geometry.has(concrete) ? concrete : id;
        }
      }
      needed.add(bindings[key]);
    }
    const facets = Object.fromEntries(Object.entries(styles.variants).map(([axis,values]) => [axis,Object.keys(values)]));
    facets.size = ['md'];
    facets.state = styles.statePriority;
    const stateBindings = Object.fromEntries(styles.statePriority.map(state => {
      const selected = selectRecipeStyles(styles, { ...selection, state });
      return [state,Object.fromEntries(parts[name].slots.flatMap(slot =>
        Object.entries(selected[slot] ?? {}).flatMap(([key,value]) =>
          typeof value === 'object' && 'token' in value && value.token.startsWith('theme/') &&
          isPaint(key)
            ? [[slot+'.'+key,value.token]] : [])))];
    }));
    const conditions: ProductRules['recipes'][Pilot]['conditions'] = [];
    for (const [appearance, entries] of Object.entries(config.components.recipeOverrides?.appearances ?? {})) {
      for (const {when,set} of entries[name] ?? []) {
        if(config.themes.revision && when.intent && !facets.intent?.includes(when.intent))
          throw Error('Unavailable '+name+' recipe intent '+when.intent);
        const patch: Record<string,string> = {};
        for (const key of Object.keys(bindings)) {
          const [slot,field] = key.split('.');
          const value = set[slot]?.[field];
          if (value === undefined) continue;
          if (isPixelOverride(field, value)) {
            // The delivery format binds properties by ID. Keep fixed lengths local to this export.
            const id = 'overrides/' + name + '/' + key + '/' + value;
            data.tokens[id] = { value: Number.parseFloat(value) };
            patch[key] = id;
            continue;
          }
          if (typeof value !== 'object' || !('token' in value)) throw Error('Invalid dimension override ' + name + '.' + key);
          patch[key] = value.token;
          needed.add(value.token);
        }
        const color: Record<string, string> = {};
        for (const [slot, properties] of Object.entries(set)) {
          for (const [key, value] of Object.entries(properties)) {
            if (isPaint(key) && typeof value === 'object' && 'token' in value) color[slot + '.' + key] = value.token;
          }
        }
        const paints = Object.keys(color).length > 0;
        if (Object.keys(patch).length || paints) conditions.push({
          when: { ...when, appearance }, bindings: patch, ...(paints ? { color } : {}),
        });
      }
    }
    data.recipes[name] = { ...parts[name], bindings, defaults: selection, states: styles.statePriority, facets, stateBindings, conditions };
  }
  if (product.responsive) needed.add(product.responsive.select.breakpoint);
  for (const id of needed) {
    const t = geometry.get(id);
    if (!t) continue;
    const value = t.reference ?? t.value;
    if (value === undefined) throw Error('No dimension ' + id);
    data.tokens[id] = { value, density: t.density };
    if (t.reference) needed.add(t.reference);
    for (const ref of Object.values(t.density ?? {})) needed.add(ref);
  }
  const base = controlProfile[data.profile];
  // Rebind the preset's md slot on profile changes. Authored references stay pinned.
  const primary = data.profile === 'mobile' ? 'ios' : data.profile;
  const original = createThemeAxes(defaultThemeDimensions(primary), primary).density;
  if(data.version===1 && !data.platformContext)for (const id of Object.keys(controlProfile) as Platform[]) {
    const destination = id === 'mobile' ? 'ios' : id;
    const target = createThemeAxes(defaultThemeDimensions(destination),destination).density;
    for (const field of ['height', 'minHeight'] as const) for (const density of ['compact','default','comfortable'] as const) {
      const control = data.tokens['component/default/archetypes/control/size/md/' + field];
      if (!control) continue;
      const ref = target[density].control.md[field];
      const initial = original[density].control.md[field];
      if (ref === initial || (control.density?.[density] ?? control.value) !== initial) continue;
      const bindings = control.profileDensity ??= {};
      (bindings[id] ??= {})[density] = ref;
      needed.add(ref);
    }
  }
  for (const id of Object.keys(controlProfile) as Platform[]) {
    const active = id === profile;
    if((data.version===2 || data.platformContext) && !active)continue;
    const values: Record<string, number|string> = {};
    const foundations = active && config.foundations.profile ? g.foundations : generateFoundations({
      ...config.foundations, profile: id === 'mobile' ? 'ios' : id, values: active ? config.foundations.values : {},
    });
    for (const row of foundations) if (needed.has(row.name)) values[row.name] = row.value;
    data.profiles[id] = { version: getAlmaFoundationProfile(id).version, values };
    for (const appearance of Object.keys(axes.appearance)) {
      const { typography } = resolveThemeAxes(config, { ...axes, selection: { ...axes.selection, appearance } }, []);
      const baseSize = typography.baseSize === base.baseSize && !active ? controlProfile[id].baseSize : typography.baseSize;
      for (const row of generateTypography({ ...typography, baseSize })) {
        for (const [key,value] of [['font-size',row.fontSize],['line-height',row.lineHeight]] as const) {
          const path = row.id + '/' + key;
          if (!needed.has(path)) continue;
          const token = data.tokens[path] ??= { value, appearance: {} };
          token.appearance![id + '/' + appearance] = value;
        }
      }
    }
  }
  return data;
}

// Materialize the selected appearance only on download. Keep the catalog and
// the public state-to-slot dependencies separate from the current paint.
export function productDelivery(rules: ProductRules, env: Environment, config: ThemeBuilderConfig) {
  const result = resolveProduct(rules, env, true);
  const appearance = result.context.appearance;
  const ids = Object.values(rules.recipes).flatMap(recipe =>
    [...Object.values(recipe.stateBindings).flatMap(state => Object.values(state)),
      ...recipe.conditions.filter(rule => rule.when.appearance === appearance).flatMap(rule => Object.values(rule.color ?? {}))]);
  const registry = readRegistry(config, 'srgb-linked', { appearanceIds: [appearance], includeRecipes: false });
  const palette = tokenClosure(registry, { prefix: 'alma', layers: [] }, ids);
  const paint = Object.fromEntries(palette.map(t => [t.metadata.id, { type: t.type, value: t.value }]));
  return { rules, result, theme: { appearance, paint } };
}
