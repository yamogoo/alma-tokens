import {gradientsOf} from './gradientRegistry'
/** Editing aids and commands over the existing schema. No token generation algorithms. */
import {gradientLayers} from '@alma-tokens/tokens/backgrounds';
import {colorPrimitiveName,generateColors,generateColorRoles,resolveColorSteps,type ColorToken,type FoundationToken,type SourceColor,type ThemeBuilderConfig}from './domain';
import {hexToRgb,rgbToOklch} from './engines.ts';
import type{InspectedToken}from './tokenAuthoring';
export function foundationUnit(kind:string){return kind==='opacity'?'ratio':/motionDuration|duration/i.test(kind)?'ms':/zIndex|weight|easing|motion$/i.test(kind)?'':'px'}
export function thresholdProblem(items:readonly FoundationToken[],name:string,value:number){const i=items.findIndex(item=>item.name===name);if(!Number.isFinite(value)||value<0)return 'Enter a non-negative finite threshold.';if(i>0&&value<=items[i-1].value)return `Must be greater than ${items[i-1].name} (${items[i-1].value}px).`;if(i>=0&&i<items.length-1&&value>=items[i+1].value)return `Must be less than ${items[i+1].name} (${items[i+1].value}px).`}
export function paletteUsage(index:ReadonlyMap<string,InspectedToken>,primitivePaths:readonly string[],rolePaths:readonly string[]){const affected=new Set([...primitivePaths,...rolePaths]),consumers=new Set<string>();let changed=true;while(changed){changed=false;for(const token of index.values()){if(affected.has(token.path))continue;if(Object.values(token.references??{}).some(ref=>affected.has(ref))){affected.add(token.path);consumers.add(token.path);changed=true}}}return [...consumers]}
export function paletteNameProblem(config:ThemeBuilderConfig,source:SourceColor,name:string){
 if(!name.trim())return 'Enter a palette name.';
 if(/[.{}]/.test(name)||name.includes('/'))return 'Use a single palette name without path separators.';
 const family=colorPrimitiveName(name.trim());
 if(!config.colors.sources.some(item=>colorPrimitiveName(item.name)===family)
  &&config.colors.recovery?.palettes.some(palette=>palette.name!==source.name&&colorPrimitiveName(palette.name)===family))
  return 'This name is reserved by an imported palette.';
}

/** A primitive family has one seed, even when several roles use it. */
export function setPaletteSeed(config:ThemeBuilderConfig,source:SourceColor,hex:string){
 const family=colorPrimitiveName(source.name);
 for(const item of config.colors.sources){
  if(colorPrimitiveName(item.name)===family)item.hex=hex;
 }
}

export function renamePalette(config:ThemeBuilderConfig,source:SourceColor,name:string){
 const error=paletteNameProblem(config,source,name);
 if(error)throw new Error(error);
 const old=colorPrimitiveName(source.name),next=colorPrimitiveName(name.trim());
 if(old===next)return;
 const {sources,recovery}=config.colors;
 const target=sources.find(item=>colorPrimitiveName(item.name)===next);
 const shared=sources.some(item=>item.id!==source.id&&colorPrimitiveName(item.name)===old);
 const reference=(value:string)=>value.startsWith(old+'/')&&/^\d+$/.test(value.slice(old.length+1))?next+value.slice(old.length):value;

 if (!shared) {
  for (const bindings of [config.colors.roles, config.colors.light?.roles, config.colors.dark?.roles]) {
   if (bindings) for (const role of Object.keys(bindings)) if (bindings[role] === old) bindings[role] = next;
  }
 }
 // Keep other roles and direct references on the old family when only one role moves.
 if(recovery){
  const original=recovery.palettes.find(palette=>colorPrimitiveName(palette.name)===old);
  if(original&&!target){
   if(shared)recovery.palettes.push({...original,name:next,role:source.role,stops:[...original.stops],values:{...original.values}});
   else original.name=next;
  }
  for(const role of recovery.roles){
   if(!shared||role.name.startsWith(colorPrimitiveName(source.role)+'/'))role.sourceRef=reference(role.sourceRef);
  }
 }
 // A role such as neutral/0 takes priority over a primitive with the same path.
 const shadowsRole=sources.some(item=>colorPrimitiveName(item.role)===old);
 if(!shared&&!shadowsRole){
  const visit=(value:unknown):unknown=>typeof value==='string'?reference(value):Array.isArray(value)?value.map(visit):value&&typeof value==='object'?Object.fromEntries(Object.entries(value).map(([key,item])=>[key,visit(item)])):value;
  config.themes=visit(config.themes)as ThemeBuilderConfig['themes'];
  config.products=visit(config.products)as ThemeBuilderConfig['products'];
  if(config.axes)for(const appearance of Object.values(config.axes.appearance))appearance.colorOverrides=visit(appearance.colorOverrides)as Record<string,string>;
  if(config.relationships)config.relationships=visit(config.relationships)as ThemeBuilderConfig['relationships'];
 }
 source.name=target?.name??next;
 if(target)source.hex=target.hex;
}
const familyOf = (name: string) => name.slice(0, name.lastIndexOf('/'));

/** Match removed tones by their actual perceptual color within the same family. */
function nearestRetainedColors(before: ColorToken[], after: ColorToken[]): Map<string, string> {
 const retained = new Set(after.map(token => token.name));
 const coordinates = (hex: string) => {
  const {l,c,h} = rgbToOklch(hexToRgb(hex));
  return [l,c*Math.cos(h),c*Math.sin(h)];
 };
 const candidates = after.map(token => ({token,lab:coordinates(token.hex)}));
 const replacements = new Map<string,string>();
 for (const token of before) {
  if (retained.has(token.name)) continue;
  const lab = coordinates(token.hex);
  const nearest = candidates.filter(candidate => familyOf(candidate.token.name) === familyOf(token.name))
   .map(candidate => ({
    token:candidate.token,
    distance:Math.hypot(...candidate.lab.map((channel,index) => channel-lab[index])),
   }))
   .sort((a,b) => a.distance-b.distance || Math.abs(a.token.step-token.step)-Math.abs(b.token.step-token.step) || b.token.step-a.token.step)[0];
  if (nearest) replacements.set(token.name,nearest.token.name);
 }
 return replacements;
}

/** Change the common scale and migrate authored references in the same edit. */
export function changeColorScale(config: ThemeBuilderConfig, steps: readonly number[]): void {
 const previous = config.colors;
 const next = {...previous,steps:resolveColorSteps({...previous,steps:[...steps]})};
 const oldColors = generateColors(previous), oldRoles = generateColorRoles(previous,oldColors);
 const newColors = generateColors(next);
 const primitiveReplacements = nearestRetainedColors(oldColors,newColors);
 if (next.recovery) {
  const retainedSteps = new Set(next.steps);
  // Retained imported role aliases may point to a removed primitive tone.
  next.recovery = {...next.recovery,roles:next.recovery.roles.map(role => ({
   ...role,
   sourceRef:retainedSteps.has(Number(role.name.split('/').at(-1)))
    ? primitiveReplacements.get(role.sourceRef) ?? role.sourceRef : role.sourceRef,
  }))};
  // A recovered role can have multiple palette owners and no surviving alias.
  // Preserve that role family at the closest available primitive tone.
  const remainingFamilies = new Set(generateColorRoles(next,newColors).map(role => familyOf(role.name)));
  const bindings = new Set(next.recovery.roles.map(role => role.name));
  for (const role of oldRoles) {
   if (remainingFamilies.has(familyOf(role.name))) continue;
   const sourceRef = primitiveReplacements.get(role.sourceRef) ?? role.sourceRef;
   const name = `${familyOf(role.name)}/${sourceRef.split('/').at(-1)}`;
   if (bindings.has(name)) continue;
   next.recovery.roles.push({name,sourceRef});
   bindings.add(name);
  }
 }
 const roleReplacements = nearestRetainedColors(oldRoles,generateColorRoles(next,newColors));
 const oldRoleNames = new Set(oldRoles.map(role => role.name));
 const reference = (value: string): string => {
  const alpha = value.match(/^generated\/alpha\/(.+)\/(\d+)$/);
  const base = alpha?.[1] ?? value;
  // Semantic role references take precedence over primitives with the same name.
  const replacement = oldRoleNames.has(base)
   ? roleReplacements.get(base) : primitiveReplacements.get(base);
  return replacement ? alpha ? `generated/alpha/${replacement}/${alpha[2]}` : replacement : value;
 };
 const modes = (value: Partial<Record<'light'|'dark',string>>) => {
  for (const mode of ['light','dark'] as const) {
   if (value[mode] !== undefined) value[mode] = reference(value[mode]);
  }
 };
 const {themes} = config;
 for (const effect of Object.values(themes.default?.meta?.effects ?? {}))
  if (!effect.level && effect.type!=='blur') for (const mode of ['light','dark'] as const) effect[mode].color=reference(effect[mode].color);
 for (const gradient of Object.values(gradientsOf(themes) ?? {}))
  for (const layer of gradientLayers(gradient)) for (const stop of layer.stops) stop.color = reference(stop.color);
 for (const alias of [...themes.aliases,...(themes.default?.bindings??[]),...(themes.componentOverrides ?? [])]) modes(alias);
 for (const color of Object.values(themes.default?.meta?.color ?? {})) modes(color);
 for (const theme of themes.default?.scopes?.definitions ?? []) {
  for(const [key,ref] of Object.entries(theme.values)) theme.values[key]=reference(ref);
 }
 for (const value of Object.values(themes.stateOverrides ?? {})) modes(value);
 for (const value of Object.values(themes.surfaceBases?.branches ?? {})) modes(value);
 for (const role of themes.extended.roles) for (const value of Object.values(role.values)) if(value)modes(value);
 for (const value of Object.values(themes.modules.code.overrides ?? {})) modes(value);
 for (const appearance of Object.values(config.axes?.appearance ?? {})) {
  for (const [id,value] of Object.entries(appearance.colorOverrides)) appearance.colorOverrides[id] = reference(value);
 }
 for (const product of config.products) for (const token of product.tokens) for (const mode of ['light','dark'] as const) {
  token[mode].ref = reference(token[mode].ref);
 }
 if (config.relationships) {
  modes(config.relationships.content.card.contentNeutralBase);
  modes(config.relationships.content.popover.surfaceAnchors.default);
  modes(config.relationships.content.popover.surfaceAnchors.inverse);
 }
 config.colors = next;
}

/** Read alias IDs from the snapshot, never codeSyntax or guessed semantic ownership. */
export function rawPaletteConsumers(config:ThemeBuilderConfig,paths:readonly string[]){const snapshot=config.documentVariables;if(!snapshot)return[];const names=new Set(paths),collections=new Map(snapshot.collections.map(collection=>[collection.id,collection.canonicalName??collection.name])),affected=new Set(snapshot.variables.filter(variable=>['Colors','Color Roles'].includes(collections.get(variable.collectionId)??'')&&names.has(variable.name)).map(variable=>variable.id)),consumers=new Set<string>();const aliasIds=(value:unknown):string[]=>Array.isArray(value)?value.flatMap(aliasIds):value&&typeof value==='object'?(value as {type?:string}).type==='VARIABLE_ALIAS'&&typeof(value as{id?:unknown}).id==='string'?[(value as{id:string}).id]:Object.values(value).flatMap(aliasIds):[];let changed=true;while(changed){changed=false;for(const variable of snapshot.variables){if(affected.has(variable.id))continue;if(Object.values(variable.valuesByMode).flatMap(aliasIds).some(id=>affected.has(id))){affected.add(variable.id);changed=true;if(!['Colors','Color Roles'].includes(collections.get(variable.collectionId)??''))consumers.add(variable.canonicalIdentity??`Figma / ${collections.get(variable.collectionId)??variable.collectionId} / ${variable.name}`)}}}return [...consumers]}
