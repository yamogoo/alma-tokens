import {archetypePath,revisionGeometry} from './archetypeRevision'
import { bindingProblem, tokenKind } from '@alma-tokens/tokens/recipe-token-kinds';
import {controlPath,appearanceReference,canonicalSemanticPath,resolveSemanticIdentity} from "../semanticPath";
import type {ThemeBuilderConfig,ResolvedAlias,ValidationIssue} from "./domain";
import {generateAlmaFoundations} from '@alma-tokens/foundations';
import type {ComponentToken} from "./tokenArchitecture";

export const VIEW_SIZES=["none","xs","sm","md","lg","xl"] as const;
export type ViewSize=typeof VIEW_SIZES[number];
export const LOGICAL_DIRECTIONS=["inline","block","inlineStart","inlineEnd","blockStart","blockEnd"] as const;
export type LogicalDirection=typeof LOGICAL_DIRECTIONS[number];
export type ViewReference=`view/${"inset"|"gap"}/size/${ViewSize}`;
export interface CompositionMapping {
 /** Canonical archetype prefix, independent of serialization. */
 surface:string;
 inset?:ViewReference|Partial<Record<LogicalDirection,ViewReference>>;
 gap?:ViewReference;
 /** Relationship slots, never independent numeric values. */
 geometry:Record<string,string>;
}

export type CompositionOverride=Partial<CompositionMapping>;
export interface CompositionConfig {
 profile?:string;
 view:{inset:Record<ViewSize,string>;gap:Record<ViewSize,string>};
 mappings:Record<string,CompositionOverride>;
 /** Sparse overrides inherit default aliases. Keys are existing product slugs. */
 themes:Record<string,Record<string,CompositionOverride>>;
}

export interface CompositionRecipe {id:string;owner:string;mapping:CompositionMapping}
const v=(kind:"inset"|"gap",size:ViewSize):ViewReference=>`view/${kind}/size/${size}`;
const intrinsic=(owner:string,property:string)=>`component/default/archetypes/${owner}/size/md/${property}`;

/** Recipes describe token relationships only. No rendering, widths or product anatomy. */
export function compositionRecipes(config:ThemeBuilderConfig):CompositionRecipe[]{
 const c=config.foundations,foundations=generateAlmaFoundations({...c,platform:c.profile==="ios"?"mobile":c.profile??"web"});
 const radii=foundations.filter(token=>token.name.startsWith("radius/")&&!token.name.endsWith("/full"));
 const radius=(target:number)=>radii.reduce((best,token)=>Math.abs(Number(token.value)-target*(["desktop-modern-ide","android-material3"].includes(c.profile??"")?1:c.radiusBase/8))<Math.abs(Number(best.value)-target*(["desktop-modern-ide","android-material3"].includes(c.profile??"")?1:c.radiusBase/8))?token:best,radii[0]).name;

 return recipeDefinitions(radius);
}

// Owner identities are independent of the Foundation profile.
export function compositionOwners(){
 return new Set(recipeDefinitions(()=>"").map(recipe=>recipe.owner));
}
function recipeDefinitions(radius:(target:number)=>string):CompositionRecipe[]{
 const surface=(owner:string,source:string,inset?:ViewSize,gap?:ViewSize,radius?:string):CompositionRecipe=>({id:`Compose${owner[0].toUpperCase()+owner.slice(1)}`,owner,mapping:{surface:canonicalSemanticPath(source),inset:inset?v("inset",inset):undefined,gap:gap?v("gap",gap):undefined,geometry:radius?{radius}: {}}});
 const recipes=[
  surface("sidebar","sidebar/mode/default","lg","sm",radius(12)),
  surface("panel","panel","lg","md",radius(32)),
  surface("card","card/intent/neutral/treatment/subtle","md","sm",radius(12)),
  surface("canvas","canvas","none"),surface("page","page","none"),
  surface("modal","modal","xl","xs",radius(32)),
  surface("popover","popover/polarity/default","sm","sm",radius(12)),
  surface("item","surface/intent/action/treatment/transparent/prominence/high","sm","sm",intrinsic("item","radius")),
  surface("control","surface/intent/action/treatment/solid/prominence/high"),
  surface("track","track"),surface("indicator","indicator"),
  surface("message","message/intent/info","md","sm",radius(12)),
  surface("thumbnail","thumbnail"),
  surface("tooltip","tooltip","sm","xs",radius(8)),
  surface("thumb","thumb"),surface("icon","icon"),surface("separator","separator"),
  surface("scrollbar","scrollbar"),surface("overlay","overlay"),
 ];
 const add=(owner:string,properties:string[])=>{const recipe=recipes.find(recipe=>recipe.owner===owner)!;for(const property of properties)recipe.mapping.geometry[property]=intrinsic(owner,property)};
 add("item",["height"]);add("control",["height","minHeight","paddingInline","paddingBlock","gap","radius"]);
 add("track",["thickness"]);add("indicator",["size","innerSize","radius"]);
 add("thumbnail",["size","radius"]);add("thumb",["crossAxisSize","minMainAxisSize","radius"]);add("icon",["size"]);
 recipes.find(recipe=>recipe.owner==="separator")!.mapping.geometry.borderWidth="component/default/archetypes/separator/default/borderWidth";
 recipes.find(recipe=>recipe.owner==="scrollbar")!.mapping.geometry={thickness:"component/default/archetypes/scrollbar/thickness",gutterInset:v("inset","xs")};
 recipes.find(recipe=>recipe.owner==="modal")!.mapping.geometry={radius:radius(32),"sections/gap":v("gap","sm"),"footer/inset/inline":v("inset","none"),"footer/inset/block":v("inset","md")};
 return recipes;
}

/** Foundation identities are profile-local. Select canonical steps once, before edits. */
export function defaultCompositionConfig(config:ThemeBuilderConfig):CompositionConfig{
 const c=config.foundations;
 const spacing=generateAlmaFoundations({...c,platform:c.profile==="ios"?"mobile":c.profile??"web"}).filter(token=>token.name.startsWith("spacing/")).map(token=>({name:token.name,value:Number(token.value)}));
 const targets:Record<ViewSize,number>={none:0,xs:4,sm:8,md:12,lg:16,xl:24};
 // Targets scale with the profile's base calibration, not with authored primitive overrides.
 const factor=["desktop-modern-ide","android-material3"].includes(config.foundations.profile??"")?1:config.foundations.spacingBase;
 const scale=Object.fromEntries(VIEW_SIZES.map(size=>[size,spacing.reduce((best,token)=>Math.abs(token.value-targets[size]*factor)<Math.abs(best.value-targets[size]*factor)?token:best,spacing[0]).name])) as Record<ViewSize,string>;
 return{profile:config.foundations.profile??"web",view:{inset:{...scale},gap:{...scale}},mappings:{},themes:{}};
}

export function effectiveComposition(config:ThemeBuilderConfig,owner:string,slug="default"):CompositionMapping{
 return mergeComposition(config,compositionRecipes(config),owner,slug);
}
export function mergeComposition(config:ThemeBuilderConfig,recipes:CompositionRecipe[],owner:string,slug="default"):CompositionMapping{
 const recipe=recipes.find(recipe=>recipe.owner===owner);
 if(!recipe)throw new Error(`Unknown composition archetype ${owner}`);
 const base=recipe.mapping,defaults=config.composition?.mappings[owner],override=slug==="default"?undefined:config.composition?.themes[slug]?.[owner];
 const merge=(value:CompositionMapping,patch?:CompositionOverride):CompositionMapping=>{const inherited=typeof value.inset==='string'?{inline:value.inset,block:value.inset}:value.inset,inset=typeof patch?.inset==='object'?{...inherited,...patch.inset}:patch?.inset??value.inset;return {...value,...patch,inset,geometry:{...value.geometry,...patch?.geometry}}};
 const mapping=merge(merge(base,defaults),override);
 if(config.themes.revision && mapping.surface.startsWith('card/intent/')){
  return {...mapping,surface:archetypePath(appearanceReference(mapping.surface)).slice('theme/default/archetypes/'.length)}
 }
 if(config.themes.revision && mapping.surface.startsWith('surface/')){
  return {...mapping,surface:controlPath(appearanceReference(mapping.surface),config.themes.revision).slice('theme/default/archetypes/'.length)};
 }
 return mapping;
}

export function viewTokens(config:ThemeBuilderConfig):ComponentToken[]{
 const calibration=config.composition&&(!config.composition.profile||config.composition.profile===(config.foundations.profile??"web"))?config.composition.view:defaultCompositionConfig(config).view;
 return(["inset","gap"]as const).flatMap(kind=>VIEW_SIZES.map(size=>{const id=`component/default/archetypes/${v(kind,size)}`;return{id,semantic:resolveSemanticIdentity(id),reference:calibration[kind][size]}}));
}

function fullReference(reference:string):string{return reference.startsWith("view/")?`component/default/archetypes/${reference}`:canonicalSemanticPath(reference)}

export function compositionGeometry(config:ThemeBuilderConfig):ComponentToken[]{
 const output:ComponentToken[]=[];
 for(const recipe of compositionRecipes(config)){
  const mapping=effectiveComposition(config,recipe.owner),slots:{[slot:string]:string}={...mapping.geometry};
  if(typeof mapping.inset==="string")slots.inset=mapping.inset;
  else for(const [direction,reference]of Object.entries(mapping.inset??{}))slots[`inset/${direction}`]=reference;
  if(mapping.gap)slots.gap=mapping.gap;
  for(const[slot,reference]of Object.entries(slots)){const id=`theme/default/composed/${recipe.owner}/${slot}`;output.push({id,semantic:resolveSemanticIdentity(id),reference:fullReference(reference)})}
  for(const product of config.products){const selected=effectiveComposition(config,recipe.owner,product.slug),productSlots:{[slot:string]:string}={...selected.geometry};if(typeof selected.inset==="string")productSlots.inset=selected.inset;else for(const[direction,reference]of Object.entries(selected.inset??{}))productSlots[`inset/${direction}`]=reference;if(selected.gap)productSlots.gap=selected.gap;
   for(const[slot,reference]of Object.entries(productSlots)){const inherited=slots[slot]===reference;const id=`theme/${product.slug}/composed/${recipe.owner}/${slot}`;output.push({id,reference:inherited?`theme/default/composed/${recipe.owner}/${slot}`:fullReference(reference),semantic:resolveSemanticIdentity(id)})}
  }
 }
 return revisionGeometry(config,output);
}

export function compositionAppearance(config:ThemeBuilderConfig,archetypes:ResolvedAlias[]):ResolvedAlias[]{
 const output:ResolvedAlias[]=[];
 for(const recipe of compositionRecipes(config))for(const slug of ["default",...config.products.map(product=>product.slug)]){
  const mapping=effectiveComposition(config,recipe.owner,slug),prefix=`${appearanceReference(mapping.surface)}/`;
  for(const source of archetypes){const path=appearanceReference(source.exportId??source.id);if(!path.startsWith(prefix))continue;
   const id=`theme/${slug}/composed/${recipe.owner}/${path.slice(prefix.length)}`,ref=slug!=="default"&&mapping.surface===effectiveComposition(config,recipe.owner).surface?`theme/default/composed/${recipe.owner}/${path.slice(prefix.length)}`:path;
   output.push({...source,id,exportId:id,semantic:resolveSemanticIdentity(id),light:ref,dark:ref,lightColorValue:undefined,darkColorValue:undefined,lightOpacityRef:undefined,darkOpacityRef:undefined,lightAlphaRef:undefined,darkAlphaRef:undefined,lightMaterialized:undefined,darkMaterialized:undefined});
  }
 }
 return output;
}

/** Retired layout declarations survive only as explicitly scoped compatibility relationships. */
export function validateCompositions(config:ThemeBuilderConfig,geometry:ComponentToken[],appearance:ResolvedAlias[]):ValidationIssue[]{
 const issues:ValidationIssue[]=[],foundations=new Set(generateAlmaFoundations({...config.foundations,platform:config.foundations.profile==="ios"?"mobile":config.foundations.profile??"web"}).map(token=>token.name)),all=[...geometry,...compositionGeometry(config)],byId=new Map(all.map(token=>[token.id,token])),visiting=new Set<string>(),visited=new Set<string>();
 const fail=(path:string,message:string)=>issues.push({id:`composition-${issues.length}`,severity:"error",path,message});
 const walk=(id:string)=>{if(visited.has(id))return;if(visiting.has(id)){fail(id,"Composition alias cycle.");return}visiting.add(id);const token=byId.get(id);if(token?.reference){if(byId.has(token.reference))walk(token.reference);else if(!foundations.has(token.reference))fail(id,`Unresolved composition mapping ${token.reference}.`)}visiting.delete(id);visited.add(id)};
 for(const token of all)walk(token.id);
 const owners=new Set(compositionRecipes(config).map(recipe=>recipe.owner));
 for(const token of [...config.components.overrides,...(config.themes.componentOverrides??[])]){const parts=token.id.split('/');if(parts[0]==='theme'&&parts[2]==='composed'&&owners.has(parts[3]))fail(token.id,"Composed tokens are generated aliases. Edit Recipe mappings instead of independent token overrides.")}
 for(const owner of Object.keys(config.composition?.mappings??{}))if(!owners.has(owner))fail(`composition/mappings/${owner}`,"Unknown composition owner.");
 for(const slug of Object.keys(config.composition?.themes??{}))if(!config.products.some(product=>product.slug===slug))fail(`composition/themes/${slug}`,"Composition theme must match an existing product slug.");
 const appearanceIds=new Set(appearance.map(token=>token.exportId??token.id));
 for(const token of compositionGeometry(config))if(appearanceIds.has(token.id))fail(token.id,"Geometry and appearance cannot share an identity.");
 for(const recipe of compositionRecipes(config))for(const slug of["default",...config.products.map(product=>product.slug)]){
  const mapping=effectiveComposition(config,recipe.owner,slug),prefix=`${appearanceReference(mapping.surface)}/`;
  const canonical=config.themes.revision?archetypePath(prefix).replace('/archetypes/icon/','/archetypes/text/'):prefix;
  if(!appearance.some(token=>(token.exportId??token.id).startsWith(canonical)))fail(`theme/${slug}/composed/${recipe.owner}`,`Unresolved semantic surface ${mapping.surface}.`);
  for(const ref of Object.values(mapping.geometry))if(!ref.startsWith("view/")&&!ref.startsWith("component/default/archetypes/")&&!foundations.has(ref))fail(`theme/${slug}/composed/${recipe.owner}`,"Recipe geometry must reference View, an intrinsic archetype or a Foundation.");
  if(mapping.surface.split('/')[0]!==(config.themes.revision && recipe.mapping.surface.startsWith('surface/')?'controlSurface':config.themes.revision&&recipe.mapping.surface.startsWith('card/intent/')?'cardSurface':recipe.mapping.surface.split('/')[0]))fail(`theme/${slug}/composed/${recipe.owner}/surface`,"Recipe presentation must preserve the archetype responsibility.");
  for(const [slot,reference]of Object.entries(mapping.geometry)){
   const target='theme/'+slug+'/composed/'+recipe.owner+'/'+slot;
   const problem=bindingProblem(tokenKind(target),reference);
   if(problem)fail(target,problem);
   if(!(slot in recipe.mapping.geometry))fail(`theme/${slug}/composed/${recipe.owner}/${slot}`,"Unknown responsibility in this Recipe.");
   const spatial=/inset|gap/i.test(slot),intrinsic=recipe.owner==='control'&&slot==='gap';
   if(spatial&&!intrinsic&&!/^(?:component\/default\/archetypes\/)?view\/(inset|gap)\/size\/(none|xs|sm|md|lg|xl)$/.test(reference))fail(`theme/${slug}/composed/${recipe.owner}/${slot}`,"Composition geometry must alias shared View calibration.");
  }
  const insets=typeof mapping.inset==="string"?[mapping.inset]:Object.values(mapping.inset??{});
  if(insets.some(reference=>!/^view\/inset\/size\/(none|xs|sm|md|lg|xl)$/.test(reference)))fail(`theme/${slug}/composed/${recipe.owner}/inset`,"Inset must reference shared View inset calibration.");
  if(mapping.gap&&!/^view\/gap\/size\/(none|xs|sm|md|lg|xl)$/.test(mapping.gap))fail(`theme/${slug}/composed/${recipe.owner}/gap`,"Gap must reference shared View gap calibration.");
  if(Object.keys(mapping.geometry).some(slot=>/(^|\/)(width|minWidth|maxWidth|left|right|top|bottom)$/.test(slot)))fail(`theme/${slug}/composed/${recipe.owner}`,"Product dimensions and physical inset directions are outside the generic composition contract.");
  if(typeof mapping.inset==="object"&&Object.keys(mapping.inset).some(direction=>!LOGICAL_DIRECTIONS.includes(direction as LogicalDirection)))fail(`theme/${slug}/composed/${recipe.owner}/inset`,"Insets require logical directions.");
 }
 return issues;
}
