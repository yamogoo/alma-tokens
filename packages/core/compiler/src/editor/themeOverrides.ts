import {declarationBlock,scopeDeclarations,validateCssGraph,type Declarations} from '@alma-tokens/core-tokens/css-scopes'
import {applyConfiguration,type ConfigurationPatch} from './configuration'
import type {ThemeBuilderConfig} from './domain'
import {readRegistry} from './dtcg/registry'
import {cssName,renderTokens} from './dtcg/css'
import {validateThemeParity,requireParity} from './themeParity'

export interface CoreDependency {revisionId:string;version:string}
type Sheet=Pick<ReturnType<typeof renderTokens>,'declarations'|'conditions'>
const changes=(base:Declarations,next:Declarations)=>new Map([...next].filter(([key,value])=>base.get(key)!==value))

/** The web compiler emits unlayered token blocks. Diff before selector grouping.
 * A root patch must never outrank a later mode selection on the same element. */
export function themeDelta(base:Sheet,next:Sheet,prefix:string){
 const root=changes(base.declarations,next.declarations)
 const groups=new Map<string,Declarations>()
 const masks=new Map<string,Set<string>>()
 for(const name of base.declarations.keys())if(!next.declarations.has(name))throw Error('Full theme required for removed declaration '+name)
 for(const selector of base.conditions.keys())if(!next.conditions.has(selector))throw Error('Full theme required for removed condition '+selector)
 const scopes:string[]=[]
 for(const [selector,values] of next.conditions){
   const attr=/^\[(data-(?:theme|density|platform|viewport))=/.exec(selector)?.[1]
   if(!attr)throw Error('Full theme required for unsupported CSS condition '+selector)
   const old=base.conditions.get(selector)??new Map<string,string>()
   for(const key of old.keys())if(!values.has(key))throw Error('Full theme required for changed scope '+selector+' '+key)
   for(const key of values.keys())if(root.has(key)){
     const mask=masks.get(key)??new Set<string>()
     mask.add('['+attr+']')
     masks.set(key,mask)
   }
   const delta=changes(old,values)
   if(delta.size)scopes.push(declarationBlock(selector,delta,prefix))
 }
 for(const [key,value] of root){
   const mask=masks.get(key)
   const selector=mask?':root:where(:not('+[...mask].join(', ')+'))':':root'
   const values=groups.get(selector)??new Map<string,string>()
   values.set(key,value)
   groups.set(selector,values)
 }
 const blocks=[...[...groups].map(([selector,values])=>declarationBlock(selector,values,prefix)),...scopes]
 return {overridesCss:blocks.join('\n'),preview:Object.fromEntries(scopeDeclarations(base.declarations,root))}
}

/** Product-only extensions never participate in the pinned Core intent inventory. */
export function compileThemeOverrides(core:ThemeBuilderConfig,dependency:CoreDependency,patch:ConfigurationPatch={},prefix='alma'){
 if(!dependency.revisionId?.trim()||!dependency.version?.trim())throw Error('Pin a Core revision and version')
 const effective=applyConfiguration(core,patch)
 if(effective.foundations.profile!==core.foundations.profile)throw Error('Incompatible Foundation profile')
 const {extends:extensions,...settings}=patch
 const semantic=extensions&&!core.themes.revision?applyConfiguration(core,settings):effective
 const read=(config:ThemeBuilderConfig)=>readRegistry(config,'oklch',{includeRecipes:false})
 const original=read(core)
 const registry=Object.keys(patch).length?read(semantic):original
 const fields=(doc:typeof registry)=>doc.tokens.filter(t=>t.metadata.layer!=='primitive').map(t=>({id:t.metadata.id,type:t.semanticType??t.type}))
 requireParity(validateThemeParity(new Map([['light',fields(original)],['product',fields(registry)]])))
 const base=renderTokens(original,{prefix})
 const target=registry===original?base:renderTokens(registry,{prefix})
 const local:Declarations=new Map()
 const add=(path:string,value:string)=>{
   const name=cssName(prefix+'.'+path)
   if(local.has(name)||target.declarations.has(name))throw Error('Duplicate product extension '+path)
   local.set(name,value)
 }
 for(const [role,seed] of Object.entries(patch.extends?.roles??{})){
   for(const [id,name] of target.names)if(id.startsWith('colors/primitive/'+seed+'/'))
     add('color.role.'+role+'.'+id.split('/').at(-1),'var('+name+')')
 }
 for(const [path,value] of Object.entries(patch.extends?.tokens??{}))
   add(path,typeof value==='object'?'var('+cssName(prefix+'.'+value.path)+')':String(value))
 if(local.size)validateCssGraph(new Map([...target.declarations,...local]))
 const delta=themeDelta(base,target,prefix)
 return {...delta,dependency:{...dependency},themeDefinition:structuredClone(patch),
   tokensCss:local.size?declarationBlock(':root',local,prefix):'',
   coreCss:base.base+base.themes,fullCss:target.base+target.themes,diagnostics:registry.diagnostics}
}
