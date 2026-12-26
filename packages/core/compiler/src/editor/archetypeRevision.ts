import {cardPath} from './cardSurface'
import { resolveSemanticIdentity, semanticAxes } from '../semanticPath'
import type {ResolvedAlias,ThemeBuilderConfig} from './domain'
import type {ComponentToken} from './tokenArchitecture'

const names=new Map([['modal','dialog'],['message','notification'],['thumb','handle']])
export const archetypeName=(owner:string)=>names.get(owner)??owner
const root='theme/default/archetypes/'
const icon=root+'icon/'
const panel=root+'panel/'
const foreground=(id:string)=>id.startsWith(icon)&&id.endsWith('/foreground')

/** Only a registered owner can be renamed. Slots, assets and product names are opaque. */
export function archetypePath(id:string):string{
 if(id.startsWith(root+'card/intent/'))return cardPath(id)
 const parts=id.split('/')
 if(parts[1]!=='default'||!['theme','component'].includes(parts[0])||
    !['archetypes','composed'].includes(parts[2])||!parts[3])return id
 if(foreground(id)){
   const suffix=id.slice(icon.length)
   return root+'text/'+(suffix==='foreground'?'secondary/foreground':suffix)
 }
 if(id===panel+'background'||id===panel+'border')return panel+'treatment/solid/'+parts[4]
 parts[3]=archetypeName(parts[3])
 return parts.join('/')
}

export function revisionGeometry(config:ThemeBuilderConfig,rows:ComponentToken[]) {
 if(!config.themes.revision)return rows
 return rows.map(row=>{
   const id=archetypePath(row.id)
   const density=row.density && Object.fromEntries(Object.entries(row.density).map(([key,ref])=>[key,archetypePath(ref)]))
   return {...row,id,reference:row.reference && archetypePath(row.reference),semantic:resolveSemanticIdentity(id),density}
 })
}

export function revisionAppearance(config:ThemeBuilderConfig,rows:ResolvedAlias[]){
 if(!config.themes.revision)return rows
 const byId=new Map(rows.map(row=>[row.exportId??row.id,row]))
 const result:ResolvedAlias[]=[]
 for(const row of rows){
   const source=row.exportId??row.id
   if(foreground(source))continue
   const id=archetypePath(source)
   const token={...row,id,exportId:id,canonicalIdentity:id,semantic:resolveSemanticIdentity(id),semanticAxes:semanticAxes(id)}
   for(const mode of ['light','dark'] as const){
     const ref=row[mode],target=archetypePath(ref)
     const value=row[`${mode}ColorValue`]
     token[mode]=target
     if(value)token[`${mode}ColorValue`]={...value,colorRef:archetypePath(value.colorRef)}
     if(!foreground(ref)||!id.startsWith('theme/default/composed/icon/'))continue
     const from=byId.get(ref),to=byId.get(target)
     if(!from||!to)throw Error('Unresolved shared Text foreground '+target)
     // Preserve a distinct authored Icon presentation on the consuming slot.
     if(from[mode]!==to[mode]||from[`${mode}OpacityRef`]!==to[`${mode}OpacityRef`]){
       token[mode]=archetypePath(from[mode])
       token[`${mode}ColorValue`]=from[`${mode}ColorValue`]
       token[`${mode}OpacityRef`]=from[`${mode}OpacityRef`]
     }
   }
   result.push(token)
 }
 for(const channel of ['background','border']){
   const id=panel+'treatment/subtle/'+channel
   const ref=channel==='background'?root+'page/background':panel+'treatment/solid/border'
   const source=result.find(row=>row.id===ref)
   if(!source)throw Error('Unresolved Panel channel '+ref)
   const local=result.find(row=>row.id===id)
   if(local){
     for(const mode of ['light','dark'] as const){
       if(local[`${mode}Origin`]!=='auto')continue
       local[mode]=ref
       local[`${mode}Hex`]=source[`${mode}Hex`]
       local[`${mode}Origin`]='inherited'
       delete local[`${mode}ColorValue`]
       delete local[`${mode}OpacityRef`]
     }
     continue
   }
   result.push({id,exportId:id,lightHex:source.lightHex,darkHex:source.darkHex,label:'Panel / Subtle / '+channel,light:ref,dark:ref,lightOrigin:'inherited',darkOrigin:'inherited',
     canonicalIdentity:id,semantic:resolveSemanticIdentity(id),semanticAxes:semanticAxes(id)})
 }
 return result
}
