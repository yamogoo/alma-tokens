import {canonicalSemanticPath,semanticAxes,SURFACE_MODEL_ROOT,retiredSurfaceIntentTarget as retiredActionTarget} from '../semanticPath';
import {DEFAULT_SURFACE_BORDER_TONE_OFFSET,defaultSurfaceModel} from './surfaceModel';
import type {ThemeBuilderConfig} from './domain';
export {retiredSurfaceIntentTarget as retiredActionTarget} from '../semanticPath';
export function migrateSurfaceConfig(config:ThemeBuilderConfig):void {
 const themes=config.themes as typeof config.themes&{actionVariants?:unknown};
 const archive:Record<string,unknown>={};
 const previous=themes.surfaceModel as unknown as {version?:number;protectedSources?:unknown;legacyFigmaValues?:unknown}|undefined;
 if(previous&&![1,2,3].includes(previous.version!))throw new Error('Unsupported Surface model version; original config must be preserved.');
 if(previous?.version===1){archive.surfaceModel=previous;themes.surfaceModel={...defaultSurfaceModel(),...previous.protectedSources?{protectedSources:previous.protectedSources}: {},...previous.legacyFigmaValues?{legacyFigmaValues:previous.legacyFigmaValues}: {}} as typeof themes.surfaceModel;}

 const visit=(value:unknown,path:string):unknown=>{
  if(typeof value==='string')return retiredActionTarget(value)??canonicalSemanticPath(value);
  if(Array.isArray(value))return value.filter((row,index)=>{if(row&&typeof row==='object'&&'id' in row&&typeof row.id==='string'&&retiredActionTarget(row.id)){archive[`${path}/${index}`]=row;return false}return true}).map((row,index)=>visit(row,`${path}/${index}`));
  if(!value||typeof value!=='object')return value;
  const result:Record<string,unknown>={};
  for(const [key,nested]of Object.entries(value)){
   if(key==='legacyFigmaValues'){result[key]=nested;continue;}
   if(retiredActionTarget(key)){archive[`${path}/${key}`]=nested;continue;}
   const target=canonicalSemanticPath(key),next=visit(nested,`${path}/${key}`);
   if(Object.hasOwn(result,target)&&JSON.stringify(result[target])!==JSON.stringify(next))throw new Error(`Conflicting Surface migration values at ${target}; original settings must be reconciled.`);
   result[target]=next;
  }
  return result;
 };
 if(themes.actionVariants!==undefined){archive.actionVariants=themes.actionVariants;delete themes.actionVariants;}
 config.themes=visit(themes,'themes') as typeof themes;
 if(config.axes)config.axes.appearance=visit(config.axes.appearance,'axes/appearance') as typeof config.axes.appearance;
 if(Object.keys(archive).length){config.compatibility??={};config.compatibility.surfaceProminenceV2={version:1,entries:{...config.compatibility.surfaceProminenceV2?.entries,...archive}};}
 if(previous?.version!==3&&config.schemaVersion<45){
  const oldAliases=config.themes.aliases.filter(a=>canonicalSemanticPath(a.id).startsWith(SURFACE_MODEL_ROOT+'/')&&semanticAxes(canonicalSemanticPath(a.id)).prominence==='high');
  const nextAliases=[...config.themes.aliases];
  for(const old of oldAliases){
   const id=canonicalSemanticPath(old.id).replace('/prominence/high/','/prominence/low/');
   if(!nextAliases.some(a=>canonicalSemanticPath(a.id)===id))nextAliases.push({...old,id,exportId:id,label:old.label.replace(/\bHigh\b/,'Low'),lightOrigin:'auto',darkOrigin:'auto'});
  }
  // High's authored settings keep their identities. Only automatic base seeds
  // move to Low; the archived input makes this policy migration reviewable.
  config.themes.aliases=nextAliases.filter(a=>!oldAliases.includes(a)||a.lightOrigin==='user'||a.darkOrigin==='user'||a.lightOrigin===undefined||a.darkOrigin===undefined);
  const current=config.themes.surfaceModel;
  config.themes.surfaceModel={...defaultSurfaceModel(),...current?.protectedSources?{protectedSources:current.protectedSources}:{},...current?.legacyFigmaValues?{legacyFigmaValues:current.legacyFigmaValues}:{}};
  if(current?.protectedSources)for(const [path,modes]of Object.entries(current.protectedSources))if(path.includes('/prominence/high/'))config.themes.surfaceModel.protectedSources![path.replace('/prominence/high/','/prominence/low/')]??={...modes};
  config.compatibility??={};config.compatibility.surfaceToneModelV3??={version:1,previousModel:previous,previousBaseAliases:oldAliases};
 }
 if(config.themes.surfaceModel?.version===3)config.themes.surfaceModel.borderToneOffset??=DEFAULT_SURFACE_BORDER_TONE_OFFSET;
}
