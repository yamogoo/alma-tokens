import {CONTROL_SURFACE_ROOT,semanticAxes} from '../semanticPath'
import type {ThemeBuilderConfig,SemanticAlias} from './domain'
import {surfaceContracts} from './surfaceContract'
import {exportAppearances,generateTokenDocument} from './tokenIo'

type Level='low'|'high'
const levels=['low','high'] as const
const root=/^theme\/default\/(?:archetypes\/controlSurface|control\/button\/controlSurface)\/intent\/[^/]+\/treatment\/[^/]+/
const unqualified=(path:string)=>path.replace(/\/prominence\/(low|high)(?=\/|$)/,'')
const qualify=(path:string,level:Level)=>path.replace(root,prefix=>prefix+'/prominence/'+level)

/** A review builds a separate, validated candidate. The caller commits through project history. */
export function reviewProminence(input:ThemeBuilderConfig,enabled:boolean,choice?:Level){
  const draft=structuredClone(input)
  const revision=draft.themes.revision
  if(!revision)throw Error('Review the Core migration before enabling Prominence')
  if(choice!==undefined&&!levels.includes(choice))throw Error('Invalid Prominence choice')
  const active=!!revision.prominence?.enabled
  const conflicts=new Set<string>()
  const affected=new Set<string>()
  const target=choice??'low'
  const t=draft.themes
  const converted=new Set(revision.convertedSlots)
  const previous:Record<string,unknown>={}
  const ref=(path:string)=>{
    if(!root.test(path))return path
    affected.add(path)
    return enabled?qualify(unqualified(path),target):unqualified(path)
  }
  function project<T>(rows:Record<string,T>|undefined,label:string){
    if(!rows)return
    const entries=Object.entries(rows).filter(([id])=>root.test(id))
    for(const [id,value] of entries){
      affected.add(id)
      if(!enabled)previous[label+':'+id]=value
      delete rows[id]
    }
    for(const [id,value] of entries){
      if(enabled){
        for(const level of levels)rows[qualify(id,level)]=structuredClone(value)
      }else{
        const key=unqualified(id)
        const level=semanticAxes(id).prominence
        if(level&&!choice){
          const other=entries.find(([path])=>path===qualify(key,level==='high'?'low':'high'))
          if(!other||JSON.stringify(value)!==JSON.stringify(other[1]))conflicts.add(key)
        }
        if(!level||level===target)rows[key]=value
      }
    }
  }
  function bindings(rows:SemanticAlias[]|undefined,label:string){
    if(!rows)return
    const entries=rows.filter(row=>!converted.has(row.id)&&root.test(row.id))
    const mapping=Object.fromEntries(entries.map(({id,...value})=>[id,value]))
    project(mapping,label)
    for(const row of entries)rows.splice(rows.indexOf(row),1)
    for(const [id,value] of Object.entries(mapping)){
      const level=semanticAxes(id).prominence as Level
      const bind=(path:string)=>enabled&&root.test(path)?qualify(path,level):ref(path)
      rows.push({...value,id,light:bind(value.light),dark:bind(value.dark)})
    }
    for(const row of rows)if(!root.test(row.id)){
      row.light=ref(row.light)
      row.dark=ref(row.dark)
    }
  }
  if(active!==enabled){
    bindings(t.default?.bindings,'bindings')
    bindings(t.componentOverrides,'components')
    project(t.default?.surfaceEffects,'effects')
    project(t.surfaceBases?.branches,'branches')
    project(t.surfaceBases?.offsets,'offsets')
    project(t.stateOverrides,'states')
    project(t.stateApplications,'applications')
    project(t.transparency.overrides,'opacity')
    for(const [id,mode] of Object.entries(draft.axes?.appearance??{})){
      project(mode.colorOverrides,id+'.colors')
      project(mode.backgroundSources,id+'.backgrounds')
    }
    for(const [id,entries] of Object.entries(draft.components.recipeOverrides?.appearances??{})){
      for(const [owner,rules] of Object.entries(entries)){
        if(!enabled)for(const rule of [...rules]){
          const level=rule.when.prominence
          if(!level)continue
          if(!choice)conflicts.add(id+'.'+owner+'.'+level)
          previous[id+'.'+owner]??=structuredClone(rules)
          if(level!==target)rules.splice(rules.indexOf(rule),1)
          else delete rule.when.prominence
        }
        for(const rule of rules)for(const slot of Object.values(rule.set))for(const value of Object.values(slot))
          if(typeof value==='object'&&'token' in value)value.token=ref(value.token)
      }
    }
    for(const pair of t.contrast?.pairs??[]){
      pair.foreground=ref(pair.foreground)
      pair.background=ref(pair.background)
      if(pair.backdrop)pair.backdrop=ref(pair.backdrop)
    }
    project(t.contrast?.backdrops,'backdrops')
    for(const [id,path] of Object.entries(t.contrast?.backdrops??{}))t.contrast!.backdrops[id]=ref(path)
    if(!enabled){
      const model=t.surfaceModel
      if(model?.version===3&&(model.tones.high!==0||Object.keys(model.overrides).length)&&!choice)
        conflicts.add(CONTROL_SURFACE_ROOT+'/prominence')
      if(!conflicts.size){
        const archive=(draft.compatibility??={}).controlSurfaceTransitions??=[]
        archive.push({baseline:target,records:previous})
      }
    }
  }
  revision.prominence=enabled?{enabled:true,defaultValue:target}:{enabled:false}
  if(conflicts.size)return {conflicts:[...conflicts],affected:[...affected],candidate:undefined}
  if(active&&!enabled&&target==='high'){
    // Preserve non-identical High expressions, never resolved color literals.
    const rows=generateTokenDocument(input,false).theme
    const low=new Map(rows.filter(row=>row.id.startsWith(CONTROL_SURFACE_ROOT+'/')&&row.id.includes('/prominence/low/')).map(row=>[unqualified(row.id),row]))
    const local=(t.default??={}).bindings??=[]
    for(const row of rows){
      if(!row.id.startsWith(CONTROL_SURFACE_ROOT+'/')||!row.id.includes('/prominence/high/')||row.borderDerivation)continue
      const id=unqualified(row.id),other=low.get(id)
      if(!other||local.some(r=>r.id===id))continue
      if(JSON.stringify([row.light,row.dark])===JSON.stringify([other.light,other.dark]))continue
      local.push({id,label:id.replaceAll('/','.'),light:ref(row.light.colorRef),dark:ref(row.dark.colorRef),
        lightOpacityRef:row.light.opacityRef,darkOpacityRef:row.dark.opacityRef,lightOrigin:'user',darkOrigin:'user'})
    }
  }
  surfaceContracts(draft)
  for(const doc of exportAppearances(draft).documents.values())
    for(const issue of doc.issues)if(issue.severity==='error')conflicts.add(issue.path+' · '+issue.message)
  return {conflicts:[...conflicts],affected:[...affected],candidate:conflicts.size?undefined:draft}
}
