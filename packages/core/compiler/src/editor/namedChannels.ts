import {ALMA_EXTENDED_ROOT,ALMA_INTERACTION_STATES,extendedRoleTokenPath,type ExtendedSemanticRole,type ThemeBuilderConfig} from './domain'
import {unlinkToken} from './themeTokens'
import {appearanceChannels,channelDefaults,roleProblem,type AppearanceChannel} from './appearanceChannels'

export type ChannelKey=AppearanceChannel|`${AppearanceChannel}-${string}`
export function channelType(key:string):AppearanceChannel{
 const type=appearanceChannels.find(c=>key===c||key.startsWith(c+'-'))
 if(!type)throw Error('Unknown channel type '+key)
 return type
}
export function channelKey(type:AppearanceChannel,name=''):ChannelKey{
 if(!appearanceChannels.includes(type)||typeof name!=='string'||name&&(!/^[a-z][a-z0-9]*(?:-[a-z0-9]+)*$/.test(name)
   ||['default','state','constructor','prototype','root','inherit'].includes(name)))throw Error('Choose a lowercase kebab-case channel name')
 return name?`${type}-${name}`:type
}
export const channelId=(role:ExtendedSemanticRole,key:ChannelKey)=>role.channelIds?.[key]??role.id+':'+key
const paths=(role:ExtendedSemanticRole,key:ChannelKey)=>role.interactive?
 ALMA_INTERACTION_STATES.map(state=>extendedRoleTokenPath(role,key,state)):[extendedRoleTokenPath(role,key)]

export function channelInventory(config:ThemeBuilderConfig){
 const roles=config.themes.extended.roles
 const ids=new Set<string>(),names=new Set<string>()
 const channels=new Map<string,{roleId:string;id:string;type:AppearanceChannel;name:string;key:ChannelKey}>()
 const links=new Map<string,{light:string;dark:string}>()
 for(const role of roles){
   const error=roleProblem(roles,role)
   if(error||!role.id||!role.channels.length)throw Error(error||'Missing custom role ID or channel')
   for(const key of Object.keys(role.channelEffects??{}))if(!role.channels.some(k=>k===key&&channelType(k)==='effect'))
     throw Error('Invalid effect channel '+key)
   for(const key of role.channels){
     const type=channelType(key),name=key.slice(type.length+1)
     if(channelKey(type,name)!==key)throw Error('Invalid channel key '+key)
     const id=channelId(role,key)
     if(!id||typeof id!=='string'||ids.has(id))throw Error('Duplicate or invalid channel ID '+id)
     ids.add(id)
     if(name&&!config.themes.revision)throw Error('Named channels require Core 45')
     for(const path of paths(role,key)){
       const css=path.replaceAll('/','-').toLowerCase()
       if(names.has(css))throw Error('Duplicate channel or export collision '+path)
       names.add(css)
       channels.set(path,{id,roleId:role.id,key,type,name})
       if(type==='effect'){
         if(role.values[key])throw Error('Color on effect channel '+key)
         const effects=key==='effect'?role.effect:role.channelEffects?.[key]
         if(Object.keys(effects??{}).some(state=>!ALMA_INTERACTION_STATES.some(s=>s===state&&(role.interactive||s==='default'))))
           throw Error('Unsupported effect state at '+path)
         continue
       }
       const pair=role.values[key]
       if(!pair&&!name)continue
       if(!pair||typeof pair.light!=='string'||typeof pair.dark!=='string'||!pair.light||!pair.dark)
         throw Error('Expected a color pair at '+path)
       const state=config.themes.stateOverrides?.[path]
       links.set(path,{light:state?.lightOrigin==='user'?state.light:pair.light,dark:state?.darkOrigin==='user'?state.dark:pair.dark})
     }
   }
 }
 for(const mode of ['light','dark'] as const){
   const seen=new Set<string>(),stack=new Set<string>()
   function visit(path:string){
     if(stack.has(path))throw Error('Circular channel reference '+path)
     if(seen.has(path))return
     const target=links.get(path)?.[mode]
     if(target?.startsWith(ALMA_EXTENDED_ROOT+'/')){
       if(!links.has(target))throw Error('Unknown or incompatible channel reference '+target)
       stack.add(path);visit(target);stack.delete(path)
     }
     seen.add(path)
   }
   for(const path of links.keys())visit(path)
 }
 return channels
}

type Edit=
 | {op:'add';type:AppearanceChannel;name:string;id:string}
 | {op:'duplicate';key:ChannelKey;name:string;id:string}
 | {op:'rename';key:ChannelKey;name:string}
 | {op:'remove'|'reset';key:ChannelKey}
 | {op:'move';key:ChannelKey;index:number}

/** Exact path migration, restricted to authored binding containers. */
function transfer(config:ThemeBuilderConfig,from:string[],to?:string[],copy=false,reset=false){
 const map=new Map<string,string|undefined>()
 for(const [i,key] of from.entries()){
   map.set(key,to?.[i])
   map.set(key.replaceAll('/','.'),to?.[i]?.replaceAll('/','.'))
 }
 const remap=(value:string)=>{
   if(!map.has(value))return value
   const next=map.get(value)
   if(!next)throw Error('Channel still referenced · '+value)
   return next
 }
 function visit(value:unknown){
   if(!value||typeof value!=='object')return
   for(const [key,item] of Object.entries(value)){
     if(map.has(key)){
       const next=map.get(key)
       if(next){
         if(Object.hasOwn(value,next))throw Error('Conflicting channel override '+next)
         Reflect.set(value,next,structuredClone(item))
       }
       if(!copy)Reflect.deleteProperty(value,key)
       continue
     }
     if(typeof item==='string'){
       if(!copy&&!reset&&map.has(item))Reflect.set(value,key,remap(item))
     }else visit(item)
   }
 }
 const {themes,components,axes}=config
 for(const area of [themes.aliases,themes.modules,themes.contrast,themes.gradients,themes.surfaceBases,themes.componentOverrides,themes.default,themes.extended.roles,themes.stateApplications,
    themes.stateOverrides,themes.transparency.overrides,axes?.appearance,components.recipeOverrides,config.settings?.interaction?.targets,config.products])visit(area)
}

function checkConsumers(paths:string[],consumers:unknown){
 if(!consumers)return
 const serialized=JSON.stringify(consumers)
 if(paths.some(path=>serialized.includes(JSON.stringify(path))||serialized.includes(JSON.stringify(path.replaceAll('/','.')))))
   throw Error('Migrate dependent ProductDS bindings before changing these channels')
}

export function changeCustomRole(input:ThemeBuilderConfig,id:string,patch:Partial<Pick<ExtendedSemanticRole,'path'|'interactive'>>|null,consumers?:unknown){
 if(!input.themes.revision)throw Error('Role migration requires Core 45')
 const config=structuredClone(input)
 const roles=config.themes.extended.roles
 const role=roles.find(item=>item.id===id)
 if(!role)throw Error('Unknown custom role')
 const next=patch&&{...role,...patch}
 const prior=role.channels.flatMap(key=>paths(role,key))
 checkConsumers(prior,consumers)
 if(!next){
   roles.splice(roles.indexOf(role),1)
   unlinkToken(config,'semantic',id)
   transfer(config,prior)
 }else{
   if(role.interactive&&!next.interactive){
     const serialized=JSON.stringify(config)
     if(prior.some(path=>!path.endsWith('/default')&&serialized.includes(JSON.stringify(path))))
       throw Error('Review state bindings before disabling interaction')
   }
   for(const key of role.channels){
     const source=paths(role,key)
     const target=paths(next,key)
     if(role.interactive)source.push(extendedRoleTokenPath(role,key))
     if(next.interactive&&role.interactive)target.push(extendedRoleTokenPath(next,key))
     transfer(config,source,target)
   }
   Object.assign(role,patch)
 }
 channelInventory(config)
 return config
}

export function changeChannel(input:ThemeBuilderConfig,roleId:string,edit:Edit,consumers?:unknown){
 if(!input.themes.revision)throw Error('Named channels require Core 45')
 const config=structuredClone(input)
 const role=config.themes.extended.roles.find(row=>row.id===roleId)
 if(!role)throw Error('Unknown custom role')
 const source=edit.op==='add'?undefined:edit.key
 const type=source?channelType(source):(edit as Extract<Edit,{op:'add'}>).type
 const index=source?role.channels.indexOf(source):-1
 if(source&&index<0)throw Error('Missing channel '+source)
 const ids=role.channelIds??={}
 if(edit.op==='move'){
   if(!Number.isInteger(edit.index)||edit.index<0||edit.index>=role.channels.length)throw Error('Invalid column index')
   role.channels.splice(edit.index,0,...role.channels.splice(index,1))
 }else{
   const dest='name' in edit?channelKey(type,edit.name):undefined
   if(dest&&role.channels.includes(dest))throw Error('Duplicate channel '+dest)
   if(dest){
     ids[dest]='id' in edit?edit.id:channelId(role,source!)
     role.channels.splice(index<0?role.channels.length:index+1,0,dest)
     if(type==='effect'){
       const value=structuredClone((source==='effect'?role.effect:source?role.channelEffects?.[source]:undefined)??{})
       if(dest==='effect')role.effect=value
       else (role.channelEffects??={})[dest]=value
     }else role.values[dest]=structuredClone(source?role.values[source]:channelDefaults[type])
   }
   if(source){
     const prior=paths(role,source),target=dest?paths(role,dest):undefined
     if(role.interactive){
       prior.push(extendedRoleTokenPath(role,source))
       if(dest)target!.push(extendedRoleTokenPath(role,dest))
     }
     if(edit.op!=='duplicate'&&edit.op!=='reset')checkConsumers(prior,consumers)
     transfer(config,prior,target,edit.op==='duplicate',edit.op==='reset')
     if(edit.op==='remove'||edit.op==='rename'){
       role.channels.splice(index,1)
       delete ids[source]
       delete role.values[source]
       if(source==='effect')delete role.effect
       else delete role.channelEffects?.[source]
     }else if(edit.op==='reset'){
       if(type!=='effect')role.values[source]={...channelDefaults[type]}
       else if(source==='effect')delete role.effect
       else delete role.channelEffects?.[source]
     }
   }
 }
 channelInventory(config)
 return config
}
