import {gradientId} from '../gradientRegistry'
import {backgroundStyle,type BackgroundSource} from '@alma-tokens/tokens/backgrounds'
import {effectDeclarations} from '../metaEffects';
import {isMetaColor} from '../metaColors';
import {backgroundDeclarations,libraryDeclarations,type BackgroundTarget} from '@alma-tokens/tokens/backgrounds';
import {publicCssName} from '@alma-tokens/core-tokens/public-naming';
import {declarationBlock,scopeDeclarations,validateCssGraph,type Declarations} from '@alma-tokens/core-tokens/css-scopes';
import {readRegistry,contractMetadata,colorScaleTokens} from './registry';
import type {ColorToken,ColorRoleToken} from '../domain';
import {resolveNames,publicName,segment} from './naming';
import {dsPrefix} from '@alma-tokens/tokens/prefix';
import {assertValid} from './validator';
import {tokenClosure} from './tokenClosure';
import {isAlias,isObject,fail,type Registry,type SourceToken,type ExportOptions} from './types';

/** DTCG uses $root to represent a token which also owns a group.
 * CSS flattens the same public identity without the serialization marker. */
export const cssName=publicCssName;
export const surfaceRootCssName=(treatment:string,state:string)=>cssName(`${dsPrefix}.opacity.surface.${treatment}.${state}.root`);


export function contractCssName(path:string,category:'color'|'sizing',config:Parameters<typeof contractMetadata>[2]={products:[]}):string {
 return cssName(publicName(contractMetadata(path,category,config),{prefix:dsPrefix}));
}
export function cssValue(token:SourceToken,value:unknown,names:Map<string,string>):string {
 const ref=(id:string)=>{const name=names.get(id);if(!name)fail('missing-target',token.metadata.id,`Missing CSS dependency ${id}.`,'Include the dependency in the registry.');return `var(${name})`;};
 if(isAlias(value))return ref(value.alias);
 if(token.type==='color'&&isObject(value)){
  const channels=value.components;
  const alpha=value.alpha;
  const opacity=isAlias(alpha)?ref(alpha.alias):String(alpha??1);
  if(Array.isArray(channels)){
   if(channels.every(c=>typeof c==='number'))return value.colorSpace==='oklch'
    ? `oklch(${channels.join(' ')} / ${opacity})`
    : `color(srgb ${channels.join(' ')} / ${opacity})`;
   const first=channels[0];
   if(isAlias(first)&&channels.every((c,i)=>isAlias(c)&&c.alias===first.alias&&c.property?.join('.')===`components.${i}`))
    return value.colorSpace==='oklch'
     ? `oklch(from ${ref(first.alias)} l c h / ${opacity})`
     : `rgb(from ${ref(first.alias)} r g b / ${opacity})`;
  }
 }
 if((token.type==='dimension'||token.type==='duration')&&isObject(value)&&typeof value.value==='number'&&typeof value.unit==='string')return `${value.value}${value.unit}`;
 if(token.type==='fontFamily'&&Array.isArray(value))return value.map(font=>JSON.stringify(font)).join(', ');
 if(typeof value==='number'||typeof value==='string')return String(value);
 fail('css-value',token.metadata.id,`Unsupported CSS representation for ${token.type}.`,'Add a lossless CSS representation for the declared type.');
}

export function colorScalesCss(colors:readonly ColorToken[],roles:readonly ColorRoleToken[]):string {
 const tokens=colorScaleTokens(colors,roles);
 const names=new Map([...resolveNames(tokens,{prefix:dsPrefix}).byId].map(([id,name])=>[id,cssName(name)]));
 const values=new Map(tokens.map(token=>[names.get(token.metadata.id)!,cssValue(token,token.value,names)]));
 validateCssGraph(values);
 return declarationBlock(':root',values,dsPrefix)+'\n';
}

export type ColorOutput = 'static' | 'referenced' | 'runtime' | 'preview';
export function renderTokens(registry:Registry,options:ExportOptions,mode: ColorOutput = 'referenced') {
 assertValid(registry.diagnostics);
 const globalLayers = (options.layers ?? ['primitive','semantic','archetype','product'] as const).filter(layer=>layer!=='component');
 const selected=new Set(tokenClosure(registry,{...options,layers:globalLayers}).map(token=>token.metadata.id));
 const tokens=registry.tokens.filter(token=>selected.has(token.metadata.id)),naming=resolveNames(tokens,options),names=new Map<string,string>(),owners=new Map<string,string>();
 for(const [id,publicPath] of naming.byId){
  const name=cssName(publicPath);
  owners.set(name,id);names.set(id,name);
 }
 const axes=['density','platform','viewport','appearance'];
 const defaults=Object.fromEntries(axes.map(axis=>[axis,registry.axes[axis]!.default]));
 const contextValue=(t:SourceToken,context:Record<string,string>)=>{
  let value=t.value;
  for(const axis of axes){const variant=t.variants?.[axis]?.[context[axis]!];if(variant!==undefined)value=variant;}
  return value;
 };
 const effects=tokens.filter(token=>token.metadata.family==='effect');
 const effectNames=effects.map(token=>names.get(token.metadata.id)!);
 const filterNames=effectNames.map(name=>name.replace(/-blur$/,'-filter'));
 const library=registry.backgrounds;
 const prefix=segment(options.prefix,'backgrounds');
 const paints=library?libraryDeclarations(library,prefix):new Map<string,string>();
 const targets=new Set(Object.values(library?.appearances??{}).flatMap(bindings=>Object.keys(bindings) as BackgroundTarget[]).filter(id=>!id.startsWith('button/')&&!id.startsWith('input/')));
 const layers=new Map(registry.axes.appearance.contexts.map(id=>[id,library?backgroundDeclarations(library,library.appearances[id]??{},targets,prefix):new Map<string,string>()]));
 for(const token of tokens){
  const sources=token.extensions?.['org.alma.background'] as Record<string,BackgroundSource>|undefined
  if(!sources)continue
  const name=names.get(token.metadata.id)!
  for(const [mode,declarations] of layers){
   const source=sources[mode]
   const gradient=source?.type==='gradient'?gradientId(source.ref):undefined
   const style=backgroundStyle(library??{},{gradient},prefix,token.metadata.state)
   for(const key of ['Image','Size','Repeat','Position'] as const)
     declarations.set(name+'-'+key.toLowerCase(),style[`background${key}`])
   const opacity=source?.opacityRef&&names.get(source.opacityRef)
   declarations.set(name+'-paint-opacity',opacity?'var('+opacity+')':'1')
   declarations.set(name+'-paint-color',gradient?'transparent':'var('+name+')')
  }
 }
 const compositeEffects=new Map(registry.axes.appearance.contexts.map(id=>[id,registry.effects
  ?effectDeclarations(registry.effects,registry.appearanceContexts?.[id]?.colorMode??'light',prefix,path=>{
    const name=names.get(path);return name?'var('+name+')':undefined;
  }):new Map<string,string>()]));
 const compositeNames=[...compositeEffects.get(defaults.appearance)!.keys()];
 const roleNames = tokens.filter(t=>t.metadata.family==='role').map(t=>names.get(t.metadata.id)!);
 // Only invariant roles inherit their runtime inputs across appearance boundaries.
 const inheritedRoles = tokens.filter(t => t.metadata.family === 'role' && !t.variants?.appearance).map(t => names.get(t.metadata.id)!);
 const staticColors = new Set(tokens.filter(t=>t.type==='color').map(t=>names.get(t.metadata.id)!));
 const definitions=(context:Record<string,string>):Declarations=>{
  const result=new Map<string,string>();
  for(const token of tokens){
   const value=contextValue(token,context);
   const products=token.extensions?.['org.alma.colorCompositions'];
   const inputs=isObject(products)?products[context.appearance]:undefined;
   if(isObject(inputs)&&typeof inputs.colorRef==='string'&&isMetaColor(inputs.colorRef)&&typeof inputs.opacityRef==='string'
     && isObject(value) && value.colorSpace==='oklch' && typeof value.alpha==='number'){
    const color=names.get(inputs.colorRef), opacity=names.get(inputs.opacityRef);
    if(!color||!opacity)throw Error('Missing opacity dependency for '+token.metadata.id);
    result.set(names.get(token.metadata.id)!,`oklch(from var(${color}) l c h / calc(alpha * var(${opacity})))`);
   }else result.set(names.get(token.metadata.id)!,cssValue(token,value,names));
  }
  for(const [name,value] of compositeEffects.get(context.appearance)!)result.set(name,value);
  for(const [name,value] of paints)result.set(name,value);
  for(const [name,value] of layers.get(context.appearance)!)result.set(name,value);
  for (const [index,effect] of effects.entries()) {
   const value=contextValue(effect,context),source=isAlias(value)?tokens.find(token=>token.metadata.id===value.alias):undefined;
   const radius=source?contextValue(source,context):value;
   result.set(filterNames[index]!,isObject(radius)&&radius.value===0?'none':`blur(var(${names.get(effect.metadata.id)}))`);
  }
  if (mode === 'static') {
   validateCssGraph(result);
   const expand = (name: string): string => result.get(name)!.replace(/var\((--[\w-]+)\)/g,(_,key)=>expand(key));
   for (const name of staticColors) result.set(name,expand(name));
   for (const name of paints.keys()) result.set(name,expand(name));
  }
  return result;
 };
 const conditions=new Map<string,Declarations>()
 const base=definitions(defaults);validateCssGraph(base);
 const runtime = mode === 'runtime' || mode === 'preview';
 const dependents = (values: Declarations) => {
  const affected = scopeDeclarations(values,new Map(),roleNames);
  for(const key of roleNames) affected.delete(key);
  return affected;
 };
 const extraScopes: string[] = [];
 const rootOnly=new Map(base),blocks:string[]=[],themes:string[]=[];
 const previousAxisValues=new Map<string,Set<string>>();
 const attrs:Record<string,string>={appearance:'theme',density:'density',platform:'platform',viewport:'viewport'};
 const palette=tokens.filter(t=>t.metadata.family==='palette'||t.metadata.family==='foundation'&&t.metadata.category==='opacity').map(t=>names.get(t.metadata.id)!);
 const geometry=tokens.filter(t=>t.metadata.family==='foundation'&&t.metadata.category==='sizing').map(t=>names.get(t.metadata.id)!);
 for(const axis of axes){
  const contexts=registry.axes[axis]!.contexts.map(context=>({context,values:definitions({...defaults,[axis]:context})}));
  const changed=new Set(tokens.filter(token=>token.variants?.[axis]&&Object.keys(token.variants[axis]!).length).map(token=>names.get(token.metadata.id)!));
  if(mode==='static' && axis==='appearance')for(const name of staticColors)changed.add(name);
  if(axis==='appearance')for(const name of [...filterNames,...compositeNames,...layers.get(defaults.appearance)!.keys()])changed.add(name);
  if(!changed.size&&axis!=='appearance')continue;
  const scopes=contexts.map(({context,values})=>{
   validateCssGraph(values);
   const overrides=new Map([...changed].map(name=>[name,values.get(name)!]));
   const bound=axis==='appearance'?[...changed,...palette]:axis==='density'?[...changed,...geometry]:changed;
   const scoped=scopeDeclarations(base,overrides,bound);
   // Blur and shadow recipes vary by appearance. Foundation elevation depth is density-independent.
   if(axis!=='appearance')for(const name of [...effectNames,...filterNames,...compositeNames])scoped.delete(name);
   if (runtime && axis==='appearance') {
    // Keep the input variable on the owning element. Theme boundaries inherit
    // that input and recompute their semantic tokens, including relative alpha.
    for (const key of inheritedRoles) scoped.delete(key);
    if (mode==='runtime') {
     const affected = dependents(values);
     const theme = '[data-theme='+JSON.stringify(context)+']';
     const start = (context === defaults.appearance ? ':root:not([data-theme]), ' : '') + theme;
     extraScopes.push('@scope ('+start+') to ([data-theme]) {\n'+
       declarationBlock('[data-'+prefix+'-colors]:not(:root):not([data-theme])',affected,prefix)+'\n}');
    }
   }
   conditions.set('[data-'+attrs[axis]+'='+JSON.stringify(context)+']',scoped)
   return {context,values:scoped};
  });
  // A token affected by multiple independent dimensions can be rebound safely
  // in each scope when the expression itself is stable across those dimensions.
  const axisValues=new Map<string,Set<string>>();
  for(const scope of scopes)for(const [name,value] of scope.values){
   const expressions=axisValues.get(name)??new Set<string>();expressions.add(value);axisValues.set(name,expressions);
  }
  for(const [name,expressions] of axisValues){
   const earlier=previousAxisValues.get(name);
   if(earlier&&new Set([...earlier,...expressions]).size>1)fail('css-cross-axis',owners.get(name)!,`Multiple independent axes change the expression for ${name}.`,'Declare the combined scope contract before exporting.');
   previousAxisValues.set(name,expressions);
  }
  const defaultScope=scopes.find(scope=>scope.context===defaults[axis])!;
  for(const name of defaultScope.values.keys())rootOnly.delete(name);
  // Share equivalent definitions across selectors, so the aliases are still
  // computed on every explicit boundary. Emit root defaults before overrides.
  const groups=new Map<string,Declarations>();
  for(const [name,expressions] of axisValues)for(const expression of expressions){
   const matching=scopes.filter(scope=>scope.values.get(name)===expression);
   const selectors=matching.map(scope=>`[data-${attrs[axis]}=${JSON.stringify(scope.context)}]`);
   if(defaultScope.values.get(name)===expression)selectors.unshift(':root');
   const selector=selectors.join(', '),values=groups.get(selector)??new Map();
   values.set(name,expression);groups.set(selector,values);
  }
  const ordered=[...groups].sort(([a],[b])=>Number(b.startsWith(':root'))-Number(a.startsWith(':root'))||a.localeCompare(b));
  for(const [selector,values] of ordered){
   if(!values.size)continue;
   blocks.push(declarationBlock(selector,values,options.prefix));
   themes.push(declarationBlock(selector.replace(/^:root, /,''),values,options.prefix));
  }
 }
 if (runtime) {
  const inherit = declarationBlock('[data-theme]:not(:root)',new Map(inheritedRoles.map(key=>[key,'inherit'])),prefix);
  blocks.push(inherit,...extraScopes);
  themes.push(inherit,...extraScopes);
 }
 if(rootOnly.size)blocks.unshift(declarationBlock(':root',rootOnly,options.prefix));
 const boundary = mode==='runtime' ? declarationBlock('[data-'+prefix+'-colors]:not(:root)',dependents(base),prefix)+'\n' : '';
 return {conditions,declarations:base,boundary,base:declarationBlock(':root',base,options.prefix)+'\n',themes:themes.join('\n\n')+'\n',css:blocks.join('\n\n')+'\n',tokens,names,targets};
}

/** The live preview and naming audits need only the public token graph. */
export function registryCss(registry:Registry,options:ExportOptions):string {
 return renderTokens(registry,options).css;
}

export function registryStylesheet(registry:Registry,options:ExportOptions,format:'css'|'scss'):string {
 const output=registryCss(registry,options);
 if(format==='scss'&&output.includes('#{'))throw new Error('SCSS export contains unsafe interpolation syntax.');
 return format==='scss'?`/* Alma generated token aliases. */\n${output}`:output;
}

export function exportRegistryCss(config:Parameters<typeof readRegistry>[0],options:ExportOptions,format:'css'|'scss'='css'):string {
 return registryStylesheet(readRegistry(config,'oklch',{...options,includeRecipes:false}),options,format);
}
