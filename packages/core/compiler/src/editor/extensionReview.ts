import {intentDefinitions,type IntentOwner} from './intentPolicy'
import {exportAppearances} from './tokenIo'
import type {RoleScope} from './semanticReplacer'
import type {IntentExtension} from './archetypeExtensions'
import type {ThemeBuilderConfig} from './domain'

/** Inspect references in the editable project and supplied ProductDS layers before replacing any definition. */
export function reviewExtensions(input:RoleScope,owner:IntentOwner,entries:IntentExtension[]){
 const conflicts=new Set<string>()
 const config=structuredClone(input.config)
 const group=config.themes.extended
 const previous=group.archetypes?.[owner]??[]
 if(!config.themes.revision)throw Error('Review the Core revision first')
 if(!['cardSurface','controlSurface'].includes(owner))throw Error('Unknown extension owner')
 for(const item of previous){
   if(item.operation!=='add')continue
   const kept=entries.find(next=>next.id===item.id)
   if(kept?.operation==='add'&&item.name===kept.name)continue
   const name=item.name
   const paths=['/intent/'+name+'/','.intent.'+name+'.']
   function scan(value:unknown,location:string,facet=false){
     if(typeof value==='string'){
       if(paths.some(path=>value.includes(path))||value===item.id||facet&&value===name)conflicts.add('Referenced '+name+' at '+location)
     }else if(value&&typeof value==='object')for(const [key,child] of Object.entries(value)){
       if(paths.some(path=>key.includes(path)))conflicts.add('Referenced '+name+' at '+location+'.'+key)
       scan(child,location+'.'+key,facet||/intent/i.test(key))
     }
   }
   const {extended,...themes}=config.themes
   scan({...config,themes},'Core')
   scan(input.products,'ProductDS')
   scan(entries,owner)
 }
 const groups=group.archetypes??={}
 if(entries.length)groups[owner]=structuredClone(entries)
 else delete groups[owner]
 if(!Object.keys(groups).length)delete group.archetypes
 try{
   const definitions=intentDefinitions(config,owner)
   // Store only differences from the live parent. No inherited rows enter project history.
   for(const item of groups[owner]??[]){
     const inherited=item.operation==='add'?definitions.find(d=>d.id===item.base)?.roleRef:item.id.replace(/:inverse$/,'')
     if(item.roleRef===inherited)delete item.roleRef
     const parent=item.operation==='add'?definitions.find(d=>d.id===item.base):undefined
     for(const mode of ['light','dark'] as const){
       const bindings=item.bindings?.[mode]
       if(!bindings)continue
       for(const [key,id] of Object.entries(bindings)){
         const role=parent?.bindings[mode+'.'+key]?.role
         if(role&&definitions.find(d=>d.id===id)?.name===role)delete bindings[key]
       }
       if(!Object.keys(bindings).length)delete item.bindings![mode]
     }
     if(item.bindings&&!Object.keys(item.bindings).length)delete item.bindings
   }
   if(groups[owner]){
     groups[owner]=groups[owner].filter(item=>item.operation==='add'||item.roleRef||item.bindings)
     if(!groups[owner].length)delete groups[owner]
     if(!Object.keys(groups).length)delete group.archetypes
   }
   if(!conflicts.size){
     const {documents}=exportAppearances(config)
     for(const doc of documents.values())for(const issue of doc.issues)
       if(issue.severity==='error')conflicts.add(issue.path+' — '+issue.message)
   }
 }catch(error){conflicts.add((error as Error).message)}
 const candidate:ThemeBuilderConfig|undefined=conflicts.size?undefined:config
 return {conflicts:[...conflicts],candidate}
}
