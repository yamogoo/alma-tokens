import { semanticAxes } from '../../semanticPath';
import { gradientStates, type GradientState, backgroundCssName, backgroundDeclarations, parentSurface, type BackgroundTarget } from '@alma-tokens/tokens/backgrounds';
import {propertyKind} from '@alma-tokens/tokens/recipe-token-kinds';
import { compileRecipePart, supportsRecipeProperty, compileRecipe, recipeClass, type WebOptions } from '@alma-tokens/tokens/recipe-css';
import { assertCssTokenName, declarationBlock } from '@alma-tokens/core-tokens/css-scopes';
import { validateRecipeBindings } from '../recipeStyles';
import { backgroundTarget } from '../backgroundLayers';
import type { ComponentRecipeRecord } from '../componentRecipes';
import { appearanceColors } from '../runtimeColors';
import { cssName, cssValue, renderTokens, type ColorOutput } from './css';
import { publicName, segment } from './naming';
import { canonicalComponentRecipes, projectedRecipes } from './recipes';
import { selectTokens } from './package';
import { splitButtonTones } from './splitButtonTones';
import { isAlias, type ExportOptions, type Registry } from './types';

export interface WebSelection {
  foundations: boolean;
  semantic: boolean;
  themes: boolean;
  recipes: boolean;
  components: boolean;
  overrides: boolean;
  selected?: string[];
  colorMode?: Exclude<ColorOutput,'preview'>;
}
export const fullSystem: WebSelection = {
  foundations: true, semantic: true, themes: true, recipes: true, components: true, overrides: true,
};

function scope(axis: string, value: string, fallback: boolean, css: string) {
  const attr = 'data-' + (axis === 'appearance' ? 'theme' : axis);
  const selector = '[' + attr + '=' + JSON.stringify(value) + ']' + (fallback ? ',:root:not([' + attr + '])' : '');
  return '@scope (' + selector + ') to ([' + attr + ']) {\n' + css + '}\n';
}

// The renderer knows the DOM aliases for native controls. Recipes only name parts.
function webParts(prefix: string): Record<string, WebOptions['parts']> {
  return {
    Button: { leading: [' > [data-slot=leading]'], trailing: [' > [data-slot=trailing]'] },
    Input: {
      icon: [' > .' + prefix + '-input__leading-slot > .' + prefix + '-icon', ' > .' + prefix + '-input__trailing-slot > .' + prefix + '-icon'],
      input: [' > input', ' .' + prefix + '-input__trigger-label'], placeholder: [' > input::placeholder'],
      stepper: [' .' + prefix + '-input__number-stepper'], stepButton: [' .' + prefix + '-input__number-stepper > button'],
    },
    Slider: { track: ['::-webkit-slider-runnable-track', '::-moz-range-track'],
      thumb: ['::-webkit-slider-thumb', '::-moz-range-thumb'], activeTrack: ['::-moz-range-progress'] },
    Progressbar: { track: ['::-webkit-progress-bar'], fill: ['::-webkit-progress-value', '::-moz-progress-bar'] },
  };
}

export type ComponentCache = Map<string, { key: string; css: string; overrides:string }>;
export function componentSheets(registry: Registry, options: ExportOptions, cache?: ComponentCache) {
  if (registry.recipeOverrides && registry.recipeOverrides.version !== 1) throw Error('Unsupported component override version');
  validateRecipeBindings(registry.recipeOverrides);
  const tokens = selectTokens(registry, options);
  const recipes = projectedRecipes(registry, options, tokens, false);
  const prefix = segment(options.prefix, 'components');
  const names = new Map(tokens.map(({metadata}) => [metadata.id, cssName(publicName(metadata, options))]));
  const byId = new Map(tokens.map(t => [t.metadata.id, t]));
  const library = registry.backgrounds;
  const targets = new Set(Object.values(library?.appearances ?? {}).flatMap(b => Object.keys(b) as BackgroundTarget[]));
  const parts = webParts(prefix);

  function sheet(recipe: ComponentRecipeRecord) {
    const name = recipeClass(recipe.id, prefix);
    const selector = '.' + name;
    const local = new Map<string, string>();
    const contextual: string[] = [];
    const visited = new Set<string>();
    // Collapse only concrete indirections. Never resolve semantic aliases to literals.
    function resolve(id: string): string | undefined {
      const token = byId.get(id);
      if (!token) return;
      const property = names.get(id)!;
      if (token.metadata.layer !== 'component' || local.has(property)) return 'var(' + property + ')';
      if (visited.has(id)) throw Error('Circular recipe alias ' + id);
      visited.add(id);
      const expression = (value: unknown) => {
        if (!isAlias(value)) return cssValue(token, value, names);
        const result = resolve(value.alias);
        if (!result) throw Error('Missing component target ' + value.alias);
        return result;
      };
      const value = expression(token.value);
      for (const [axis, variants] of Object.entries(token.variants ?? {})) {
        for (const [context, alternative] of Object.entries(variants)) {
          const computed = expression(alternative);
          if (computed === value) continue;
          local.set(property, value);
          contextual.push(scope(axis, context, registry.axes[axis].default === context,
            declarationBlock(selector, new Map([[property, computed]]), prefix)));
        }
      }
      visited.delete(id);
      return local.has(property) ? 'var(' + property + ')' : value;
    }
    const own = [...targets].filter(target => parentSurface(target) && target.startsWith(recipe.contract?.id + '/'));
    if (library && own.length) {
      for (const [context, bindings] of Object.entries(library.appearances)) {
        const layers = backgroundDeclarations(library, bindings, own, prefix);
        contextual.push(scope('appearance', context, registry.axes.appearance.default === context,
          declarationBlock(selector, layers, prefix)));
      }
    }
    let sourcePaint=false
    const typed=recipe.tokenRefs.appearance.concat(recipe.tokenRefs.materialized).some(id=>byId.get(id)?.extensions?.['org.alma.background'])
    let buttonPaint = false;
    const adapter: WebOptions = {
      conditionalHover:!!registry.interaction&&registry.interaction.output!=='Legacy',
      prefix, resolve, parts: parts[recipe.id],
      overrides: recipe.id === 'Button' ? { 'root.background': 'bg' } : undefined,
      background(id): Record<string,string>|undefined {
        if(typed){
          const key=names.get(id)
          if(key&&byId.get(id)?.extensions?.['org.alma.background']){
            sourcePaint=true
            return {backgroundColor:'var('+key+'-paint-color)',
              ['--'+prefix+'-fill-image']:'var('+key+'-image)',
              ['--'+prefix+'-fill-size']:'var('+key+'-size)',
              ['--'+prefix+'-fill-position']:'var('+key+'-position)',
              ['--'+prefix+'-fill-repeat']:'var('+key+'-repeat)',
              ['--'+prefix+'-fill-opacity']:'var('+key+'-paint-opacity)'}
          }
        }
        const target = backgroundTarget(id, recipe.contract?.id);
        const owner = target && (targets.has(target) ? target : parentSurface(target));
        const reset=typed?{['--'+prefix+'-fill-image']:'none'}:undefined
        if (!owner || !targets.has(owner)) return reset;
        const root = backgroundCssName(owner, prefix);
        const state = semanticAxes(id).state as GradientState;
        const animated = recipe.id === 'Button';
        const active = animated && state !== 'default' && gradientStates.includes(state);
        const key = active ? root + '-' + state : root;
        if (animated) buttonPaint = true;
        return {...reset,backgroundImage:'var('+key+'-image)',backgroundSize:'var('+key+'-size)',
          backgroundRepeat:'var('+key+'-repeat)',backgroundPosition:'var('+key+'-position)',
          ...(animated ? {['--' + prefix + '-gradient-idle-target']:'var('+root+'-idle-position)', transition:'var('+key+'-transition)', animation:active ? 'none' : 'var('+root+'-animation)'} : {})};
      },
    };
    const patches = Object.entries(registry.recipeOverrides?.appearances ?? {})
      .filter(([appearance, entries]) => registry.axes.appearance.contexts.includes(appearance) && entries[recipe.id]?.length)
      .map(([appearance, entries]) => [appearance, entries[recipe.id]] as const);
    const key = cache && JSON.stringify([prefix,adapter.conditionalHover,recipe.contract?.id,recipe.styles,recipe.responsive,patches,[...targets],own.length && library,typed&&recipe.tokenRefs.appearance.concat(recipe.tokenRefs.materialized).filter(id=>byId.get(id)?.extensions?.['org.alma.background']),
      registry.axes.appearance.default,registry.axes.density.default,patches.length && [...byId.values()].filter(t=>t.metadata.component).map(t=>t.variants),
      Object.values(recipe.tokenRefs).flat().map(id => [names.get(id),byId.get(id)?.metadata.component && byId.get(id)?.variants])]);
    const hit = cache?.get(recipe.id);
    const file = assertCssTokenName(recipe.id.toLowerCase());
    if (hit && hit.key === key) return {id:recipe.id,file,css:hit.css,overrides:hit.overrides};
    const base = compileRecipe(recipe, adapter);
    const overrides = patches.map(([appearance, compoundVariants]) => {
      for (const {set} of compoundVariants) for (const slot of Object.keys(set))
        if (!recipe.slots.includes(slot)) throw Error('Unknown override slot ' + slot);
      const styles = { ...recipe.styles, base:{}, states:{}, compoundVariants };
      const blank = (values: Record<string, unknown>) => Object.fromEntries(Object.keys(values).map(key => [key, {}]));
      styles.size = blank(styles.size);
      styles.variants = Object.fromEntries(Object.entries(styles.variants).map(([axis,values]) => [axis,blank(values)]));
      const patch = compileRecipe({...recipe, styles}, adapter);
      return scope('appearance', appearance, registry.axes.appearance.default === appearance, patch);
    }).join('');
    if(sourcePaint){
      // Composite the stack first. Stop opacity and content stay independent.
      contextual.push(selector+'{position:relative;isolation:isolate;--'+prefix+'-fill-image:none}'+selector+'::before{content:"";pointer-events:none;position:absolute;inset:0;z-index:-1;border-radius:inherit;'+
        ['image','size','position','repeat'].map(key=>'background-'+key+':var(--'+prefix+'-fill-'+key+');').join('')+'opacity:var(--'+prefix+'-fill-opacity,1)}')
    }
    if (buttonPaint) {
      contextual.push('@keyframes ' + prefix + '-gradient-idle{to{background-position:var(--' + prefix + '-gradient-idle-target)}}\n');
      contextual.push('@media (prefers-reduced-motion:reduce){' + selector + '{animation:none!important;transition:none!important}}\n');
    }
    const css = (local.size ? declarationBlock(selector,local,prefix)+'\n' : '') + contextual.join('') + base;
    if (cache && key) cache.set(recipe.id, {key,css,overrides});
    return {id:recipe.id,file,css,overrides};
  }
  return recipes.map(recipe => {
    const compiled = sheet(recipe);
    if (recipe.id !== 'Button') return compiled;
    // A palette edit can change the divider even when the cached recipe is unchanged.
    const tones = registry.axes.appearance.contexts.map(appearance => {
      const css = splitButtonTones(recipe.styles, byId, names, prefix, appearance);
      return css ? scope('appearance', appearance, appearance === registry.axes.appearance.default, css) : '';
    }).join('');
    return { ...compiled, css: compiled.css + tones };
  });
}

export function webFiles(registry: Registry, options: ExportOptions, selection: WebSelection = fullSystem, colors?: import('../domain').ThemeBuilderConfig['colors'], profile?:RecipeProfile) {
  const files: Record<string,string> = {};
  let combined = '';
  const filtered = selection.selected ? {...registry, componentRecipes:registry.componentRecipes?.filter(r=>selection.selected!.includes(r.id))} : registry;
  if (selection.foundations || selection.semantic || selection.themes) {
    const global = renderTokens(registry, selection.semantic || selection.themes ? options : {...options,layers:['primitive']},selection.colorMode);
    combined = selection.themes ? global.css : global.base;
    if (selection.colorMode === 'runtime' && (!colors || !selection.semantic && !selection.themes))
      throw Error('Runtime colors require semantic tokens.');
    if (colors && selection.colorMode) {
      const { manifest, block, themes } = appearanceColors(colors, options.prefix, registry, global.names);
      global.base += block;
      global.themes += themes;
      combined += block + (selection.themes ? themes : '');
      if (selection.colorMode === 'runtime') {
        if (!block) throw Error('Select at least one color role.');
        files['colors.manifest.json'] = JSON.stringify(manifest,null,2);
        if (!selection.themes) {
          global.base += global.boundary;
          combined += global.boundary;
        }
      }
    }
    files['tokens.css'] = global.base;
    if (global.base.includes('#{')) throw Error('Unsafe Sass interpolation');
    files['tokens.scss'] = global.base;
    if (selection.themes) files['themes.css'] = global.themes;
  }
  const extra=profile?profileSheets(profile,registry,options,selection):[];
  if (selection.recipes) {
    if(profile)files['recipes/'+assertCssTokenName(profile.profile)+'.json']=JSON.stringify(profileDocument(profile,registry,selection));
    const {recipes,...manifest} = canonicalComponentRecipes(filtered,options,selectTokens(filtered,options));
    const index: Record<string,string> = {};
    for (const recipe of recipes) {
      const file = assertCssTokenName(recipe.id.toLowerCase()) + '.json';
      index[recipe.id] = file;
      files['recipes/'+file] = JSON.stringify(recipe);
    }
    files['recipes/index.json'] = JSON.stringify({...manifest,recipes:index});
  }
  if (selection.components || selection.overrides) {
    const sheets = componentSheets(filtered,options);
    for(const sheet of extra)sheets.push({...sheet,file:sheet.id.replace('.','-').toLowerCase()});
    if (!sheets.length) throw Error('Select at least one component.');
    for (const sheet of sheets) {
      if(sheet.css)files['components/'+sheet.file+'.css'] = sheet.css;
      if (selection.overrides && sheet.overrides) files['overrides/'+sheet.file+'.css'] = sheet.overrides;
    }
    files['components.css'] = sheets.map(sheet=>sheet.css+(selection.overrides ? sheet.overrides : '')).join('');
    if (files['tokens.css']) files['alma.css'] = combined+files['components.css'];
  }
  if (selection.colorMode === 'runtime' && !files['colors.manifest.json']) throw Error('Runtime colors require semantic tokens.');
  if (!Object.keys(files).length) throw Error('Select at least one layer.');
  return files;
}

/** A trusted build adapter supplies the declarations, never the editable project.
 * Persist only the adapter rule identity and ordinary typed recipe bindings. */
export interface ProfileRule {
  id:string;
  selector:string;
  declarations:string[][];
  context?:string[][];
}
export interface RecipeProfile {
  profile:string;
  version:number;
  components:Record<string,{rules?:number[];parts?:string[];uses?:string[];tokens?:string[];layout?:Record<string,string[]>}>;
  declarations:ProfileRule[];
}

export function profileProperty(rule:ProfileRule, name:string) {
  // CSS confined to the original SFC, keyframes and browser workarounds
  // cannot safely be re-emitted as document-wide overrides.
  if(!rule.selector.split(/,(?![^(]*\))/).every(part=>part.includes('.alma-')) ||
     /:(?:deep|global|slotted)\(/.test(rule.selector) ||
     rule.context?.some(([type])=>!['media','supports','container','layer'].includes(type)))return;
  const property=name.replace(/-([a-z])/g,(_,letter)=>letter.toUpperCase());
  if(supportsRecipeProperty(property) && propertyKind(property))return property;
}

export function profileSheets(profile:RecipeProfile,registry:Registry,options:ExportOptions,selection?:WebSelection) {
  const patches=registry.recipeOverrides;
  if(!patches)return [];
  validateRecipeBindings(patches);
  const prefix=segment(options.prefix,'components');
  const names=new Map(selectTokens(registry,options).map(({metadata})=>[metadata.id,cssName(publicName(metadata,options))]));
  const sheets=new Map<string,string>();
  for(const appearance of registry.axes.appearance.contexts) {
    for(const [key,entries] of Object.entries(patches.appearances[appearance]??{})){
      if(!key.startsWith(profile.profile+'.'))continue;
      const id=key.slice(profile.profile.length+1);
      const owner=profile.components[id];
      if(!owner?.rules)throw Error('Missing recipe '+key);
      if(selection?.selected && !selection.selected.includes(id))continue;
      const rules=new Map(owner.rules.map(index=>profile.declarations[index]).map(rule=>[rule.id,rule]));
      const seen=new Set<string>();
      const declarations=entries.map(({when,set})=>{
        const rule=rules.get(when.rule);
        if(!rule||Object.keys(when).length!==1)throw Error('Unreachable recipe rule '+key);
        const allowed=new Set(rule.declarations.map(([name])=>profileProperty(rule,name)));
        let body='';
        for(const [part,values] of Object.entries(set)){
          if(!owner.parts?.includes(part))throw Error('Invalid recipe part '+part);
          for(const property of Object.keys(values)){
            if(!allowed.has(property))throw Error('Unsupported profile property '+property);
            const path=rule.id+'.'+property;
            if(seen.has(path))throw Error('Conflicting bindings '+path);
            seen.add(path);
          }
          body+=compileRecipePart(id,part,values,{prefix,resolve:token=>names.has(token)?'var('+names.get(token)+')':undefined})+';';
        }
        // Match Vue's extra scoped attribute specificity without depending on generated IDs.
        const selector=rule.selector.replace(/\.alma-[\w-]+/g,'$&$&')
        let css=selector.replaceAll('alma-',prefix+'-')+'{'+body+'}';
        for(const [name,params] of [...rule.context??[]].reverse())css='@'+name+' '+params+'{'+css+'}';
        return css;
      }).join('\n');
      sheets.set(key,(sheets.get(key)??'')+scope('appearance',appearance,appearance===registry.axes.appearance.default,declarations));
    }
  }
  return [...sheets].map(([id,overrides])=>({id,css:'',overrides}));
}

export function profileDocument(profile:RecipeProfile, registry:Registry, selection:WebSelection) {
  const selected=new Set(selection.selected??Object.keys(profile.components));
  for(const id of selected)for(const child of profile.components[id]?.uses??[])selected.add(child);
  const indices=new Map<number,number>();
  const components=Object.fromEntries(Object.entries(profile.components).filter(([id])=>selected.has(id)).map(([id,owner])=>
    [id,{...owner,rules:owner.rules?.map(index=>{
      if(!indices.has(index))indices.set(index,indices.size);
      return indices.get(index);
    })}]));
  const overrides=Object.fromEntries(registry.axes.appearance.contexts.map(appearance=>[appearance,Object.fromEntries(
    Object.entries(registry.recipeOverrides?.appearances[appearance]??{}).filter(([key])=>key.startsWith(profile.profile+'.')&&selected.has(key.slice(profile.profile.length+1)))
  )]));
  return {...profile,components,declarations:[...indices.keys()].map(index=>profile.declarations[index]),overrides};
}
