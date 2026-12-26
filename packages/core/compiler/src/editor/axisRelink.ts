import { assertBinding } from '@alma-tokens/tokens/recipe-token-kinds';
import {compositionOwners} from "./composition";
import {appearancePath,type ComponentToken} from './tokenArchitecture';
import type {ResolvedAlias,ThemeBuilderConfig} from './domain';
import {previewAxisReference,type ReferenceLeaf,type RelinkPlan} from './axisTree';
import {appearanceMapping} from './interactiveInheritance';

export function referenceLeaves(config:ThemeBuilderConfig,theme:ResolvedAlias[],components:ComponentToken[]):ReferenceLeaf[]{
 const recipeOwners=compositionOwners();
 return [...theme.map(token=>{const path=appearancePath(token),authored=config.themes.aliases.find(item=>appearancePath(item)===path),state=config.themes.stateOverrides?.[path],explicit:string[]=[];
  for(const mode of ['light','dark'] as const){const override=appearanceMapping(config,path,mode),value=override??state??authored;if(value&&(value[`${mode}Origin`]==='user'||((override||state)&&!value[`${mode}Origin`])))explicit.push(mode);if(config.themes.transparency.overrides[path]?.[mode])explicit.push(mode)}
  return {path,namespace:path.split('/')[1],sourceNamespaces:['default',path.split('/')[1]!],writable:!(path.split('/')[2]==='composed'&&recipeOwners.has(path.split('/')[3]!)),type:'color',role:path.split('/').at(-1)!,references:{light:token.light,dark:token.dark},explicit};
 }),...components.map(token=>{const namespace=token.id.split('/')[1]!,product=config.products.find(product=>product.slug===namespace),override=config.components.overrides.find(item=>item.id===token.id)??product?.components?.find(item=>`component/${namespace}/${item.id.replace(/^component\/[^/]+\//,'')}`===token.id);return {path:token.id,namespace,sourceNamespaces:['default',namespace],type:'dimension',role:token.id.split('/').at(-1)!,references:{reference:token.reference??'',...Object.fromEntries(Object.entries(token.density??{}).map(([mode,ref])=>['density:'+mode,ref]))},explicit:override&&override.origin!=='inherited'?['reference',...Object.keys(token.density??{}).map(mode=>'density:'+mode)]:[]}})];
}

/** Persist aliases in the existing override records. Source opacity is inherited once. */
export function applyAxisReference(config:ThemeBuilderConfig,plan:RelinkPlan):void {
 if(plan.error)throw new Error(plan.error);
 for(const {target,references} of plan.changes){
  for(const source of Object.values(references))if(source)assertBinding(target,source);
 }
 const recipeOwners=compositionOwners();
 if(plan.changes.some(change=>change.target.startsWith('theme/')&&change.target.split('/')[2]==='composed'&&recipeOwners.has(change.target.split('/')[3]!)))throw new Error('Generated Recipe aliases must be edited through their composition mapping.');
 for(const change of plan.changes){
  if(change.target.startsWith('theme/')){
   config.themes.componentOverrides??=[];let override=appearanceMapping(config,change.target);
   if(!override){const authored=config.themes.stateOverrides?.[change.target]??config.themes.aliases.find(item=>appearancePath(item)===change.target);override={...authored,id:change.target,label:change.target,required:false,light:change.current.light,dark:change.current.dark,lightOrigin:change.references.light?'inherited':'user',darkOrigin:change.references.dark?'inherited':'user'};config.themes.componentOverrides.push(override)}
   for(const mode of ['light','dark'] as const)if(change.references[mode]){override[mode]=change.references[mode];override[`${mode}Origin`]='inherited';delete override[`${mode}OpacityRef`]}
  }else if(change.target.startsWith('component/')){
   const namespace=change.target.split('/')[1]!,product=config.products.find(product=>product.slug===namespace);
   let override=product?.components?.find(item=>`component/${namespace}/${item.id.replace(/^component\/[^/]+\//,'')}`===change.target)??config.components.overrides.find(item=>item.id===change.target);if(!override){override={id:change.target,origin:'inherited'};config.components.overrides.push(override)}
   if(change.references.reference){override.reference=change.references.reference;delete override.value;override.origin='inherited'}
   for(const [mode,ref]of Object.entries(change.references))if(mode.startsWith('density:')){override.density??={};override.density[mode.slice(8) as 'default']=ref}
  }
 }
}

export function planAxisReference(config:ThemeBuilderConfig,theme:ResolvedAlias[],components:ComponentToken[],target:string,source:string,replace=false,keyMap:Record<string,string>={}):RelinkPlan {
 return previewAxisReference(referenceLeaves(config,theme,components),target,source,replace,keyMap);
}
