import type {ThemeBuilderConfig} from '../domain';
import {cssName} from './css';
import {preparePackage,prepareRegistry,resolvePackage} from './package';
import {resolveGraph,serializeToken,stableJson} from './graph';
import type {ExportOptions,Registry} from './types';

const identity=(path:string)=>path.replace(/\.\$root$/,'');

/** TypeScript consumers receive the same public identities, selected resolved
 * values and named scope aliases as the DTCG and CSS exporters. */
function serialize(prepared:ReturnType<typeof prepareRegistry>):string {
 const names=Object.fromEntries([...prepared.names.byId.values()].map(path=>[identity(path),cssName(path)]));
 const values=Object.fromEntries([...resolveGraph(resolvePackage(prepared))].map(([path,token])=>[identity(path),token.$value]));
 const variants=Object.fromEntries(prepared.tokens.filter(token=>token.variants).map(token=>[
  identity(prepared.names.byId.get(token.metadata.id)!),
  Object.fromEntries(Object.entries(token.variants!).map(([axis,contexts])=>[
   axis,Object.fromEntries(Object.entries(contexts).map(([context,value])=>[context,serializeToken(token,value,prepared.names.byId).$value])),
  ])),
 ]));
 return [
  '// Generated Alma public token contract.',
  `export const tokenNames = ${stableJson(names).trim()} as const;`,
  `export const tokenValues = ${stableJson(values).trim()} as const;`,
  `export const tokenVariants = ${stableJson(variants).trim()} as const;`,
  `export const tokenAxes = ${stableJson(prepared.registry.axes).trim()} as const;`,
  ...(prepared.registry.channels?[`export const channels = ${stableJson(prepared.registry.channels).trim()} as const;`]:[]),
  ...(prepared.registry.effects?[`export const effects = ${stableJson(prepared.registry.effects).trim()} as const;`]:[]),
  ...(prepared.registry.backgrounds?[`export const backgrounds = ${stableJson(prepared.registry.backgrounds).trim()} as const;`]:[]),
  ...(prepared.componentRecipes?.surfaceMaterials?[`export const surfaceMaterials = ${stableJson(prepared.componentRecipes.surfaceMaterials.config).trim()} as const;`]:[]),
  ...(prepared.componentRecipes?[`export const componentRecipes = ${stableJson(prepared.componentRecipes).trim()} as const;`]:[]),
  'export type TokenPath = keyof typeof tokenNames;',
  'export type TokenName = (typeof tokenNames)[TokenPath];',
  '',
 ].join('\n\n');
}

export function registryTypeScript(registry:Registry,options:ExportOptions):string {
 return serialize(prepareRegistry(registry,options));
}

export function exportRegistryTypeScript(config:ThemeBuilderConfig,options:ExportOptions):string {
 return serialize(preparePackage(config,options));
}
