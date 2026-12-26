import {migrateAlmaSizingReference,type AlmaPlatformProfile} from '@alma-tokens/foundations';
import type {FoundationProfileId,ThemeBuilderConfig} from './domain';
import type {ComponentToken,ProductNamespace} from './tokenArchitecture';

export function foundationPlatform(profile:FoundationProfileId='web'):AlmaPlatformProfile {
 return profile==='ios'?'mobile':profile;
}

/** Geometry calibration refers to Foundation slots; preserve the physical value on a scale upgrade. */
export function migrateSizingReferences<T>(value:T,profile:FoundationProfileId='web'):T {
 const platform=foundationPlatform(profile);
 const visit=(item:unknown):unknown=>{
  if(typeof item==='string')return migrateAlmaSizingReference(item,platform);
  if(Array.isArray(item))return item.map(visit);
  if(item&&typeof item==='object')return Object.fromEntries(Object.entries(item).map(([key,field])=>[key,visit(field)]));
  return item;
 };
 return visit(value) as T;
}

/** Upgrade authored geometry and Foundation override keys. Color roles and raw Figma snapshots have independent identities. */
export function migrateSizingConfig(config:ThemeBuilderConfig):void {
 if(config.schemaVersion>=48)return;
 const profile=config.foundations.profile??'web',platform=foundationPlatform(profile);
 const ref=(value:string)=>migrateAlmaSizingReference(value,platform);
 const geometry=<T>(value:T)=>migrateSizingReferences(value,profile);
 if(config.foundations.values)config.foundations.values=Object.fromEntries(Object.entries(config.foundations.values).map(([key,value])=>[ref(key),value]));
 const overrides=(tokens:ComponentToken[]|undefined)=>{
  for(const token of tokens??[]){if(token.reference)token.reference=ref(token.reference);if(token.density)token.density=geometry(token.density);}
 };
 const products=(namespaces:ProductNamespace[]|undefined)=>{for(const product of namespaces??[])overrides(product.components);};
 if(config.components){if(config.components.dimensions)config.components.dimensions=geometry(config.components.dimensions);overrides(config.components.overrides);}
 if(config.axes?.density)config.axes.density=geometry(config.axes.density);
 if(config.relationships?.layout)config.relationships.layout=geometry(config.relationships.layout);
 if(config.composition)config.composition=geometry(config.composition);
 products(config.products);
 // Older drafts stored geometry under themes before the canonical configuration was introduced.
 const legacy=config.themes as ThemeBuilderConfig['themes']&{dimensions?:ThemeBuilderConfig['components']['dimensions'];axes?:ThemeBuilderConfig['axes'];brands?:ProductNamespace[];relationships?:ThemeBuilderConfig['relationships']};
 if(legacy.dimensions)legacy.dimensions=geometry(legacy.dimensions);
 if(legacy.axes?.density)legacy.axes.density=geometry(legacy.axes.density);
 if(legacy.relationships?.layout)legacy.relationships.layout=geometry(legacy.relationships.layout);
 products(legacy.brands);
 if(config.compatibility?.layoutGeometry)config.compatibility.layoutGeometry=geometry(config.compatibility.layoutGeometry);
 if(config.compatibility?.sidebarGeometry)config.compatibility.sidebarGeometry=geometry(config.compatibility.sidebarGeometry);
 overrides(config.compatibility?.retiredGeometry);
}
