import type {ResolvedAlias,ThemeMode} from './domain'
import type {ThemeRevision} from './intentPolicy'

export const derivedBorders = ['low','medium','high','separator'] as const
export type BorderEmphasis = 'low'|'medium'|'high'
export type BorderChannel = 'default'|typeof derivedBorders[number]
export type BorderPattern = Partial<Record<typeof derivedBorders[number],number>>
export interface BorderBindings {
  button?:BorderEmphasis|'default'
  input?:BorderEmphasis|'default'
  separator?:'surface'|'semantic'
}
export interface BorderDerivation {
  required?:boolean
  source:string
  channel:typeof derivedBorders[number]
  shift:number
  orderWarning?:boolean
  origin:'local'|'inherited'|'default'
  modes:Partial<Record<ThemeMode,{
    from:string
    to:string
    opacityRef?:string
    status:'derived'|'inherited'|'boundary'|'unresolved'
    reason?:string
  }>>
}

// One adjacent stop on Alma's scale. Keep the original border at the midpoint.
const defaults={low:-1,medium:0,high:1,separator:-2}
export function borderPattern(local:BorderPattern={},parent:BorderPattern={}){
  for(const patch of [local,parent]){
    if(!patch||typeof patch!=='object'||Array.isArray(patch))throw Error('Invalid Border Pattern')
    for(const [key,n] of Object.entries(patch))
      if(!Object.hasOwn(defaults,key)||!Number.isInteger(n)||Math.abs(n)>100)throw Error('Invalid border shift '+key)
  }
  return derivedBorders.map(channel=>({
    channel,shift:local[channel]??parent[channel]??defaults[channel],
    origin:local[channel]!==undefined?'local' as const:parent[channel]!==undefined?'inherited' as const:'default' as const
  }))
}
export function borderPath(base:string,channel:BorderChannel){
  if(!base.endsWith('/border'))throw Error('Border binding needs a base border')
  if(channel==='default')return base
  if(!derivedBorders.includes(channel))throw Error('Invalid border channel')
  return base+channel[0].toUpperCase()+channel.slice(1)
}
export function borderContracts(revision:ThemeRevision) {
  const patch=revision.borderBindings??{}
  const allowed=['default','low','medium','high']
  for(const [owner,value] of Object.entries(patch)){
    const choices=owner==='separator'?['semantic','surface']:['input','button'].includes(owner)?allowed:[]
    if(!choices.includes(value))throw Error('Invalid border binding for '+owner)
  }
  const control=(owner:'button'|'input')=>({allowed,default:'default',selected:patch[owner]??'default',exposed:false,facet:false})
  return {button:control('button'),input:control('input'),
    separator:{allowed:['semantic','surface'],default:'semantic',selected:patch.separator??'semantic',
      context:'nearest surface in same theme',channel:'borderSeparator',fallback:'semantic'}}
}

export function borderIssues(theme:ResolvedAlias[]){
  const issues:import('./domain').ValidationIssue[]=[]
  const ids=new Set(theme.map(t=>t.id))
  for(const token of theme){
    const info=token.borderDerivation
    if(!info)continue
    const report=(message:string,severity:'warning'|'error'='warning')=>{
      issues.push({id:'border-'+issues.length,path:token.id,message,severity})
    }
    if(!ids.has(info.source)||borderPath(info.source,info.channel)!==token.id)report('Invalid border provenance','error')
    for(const mode of ['light','dark'] as const){
      const step=info.modes[mode]
      if(!step||!step.from||!step.to)report('Missing border tone provenance in '+mode,'error')
      else if(step.status==='unresolved')report(mode+' · '+step.reason+'. Inheriting base border unchanged.')
    }
    if(info.orderWarning)report('Border contrast decreases between successive emphasis channels.')
  }
  return issues
}
