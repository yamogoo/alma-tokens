import {effectiveSlot} from './resolve'
import {mergeLayer,get,type Product,type Condition,type Slot,type Definition,type Values} from './model'
import type {RegisteredComponent,AnatomyNode} from './registry'
import {test,groups} from './rules'
import type {Context} from './model'

export interface CompositionEdge {
 id:string;owner:string;target:string;kind:'anatomy'|'slot'|'choice'|'part'
 min:number;max:number|'unbounded';slot?:string;when?:Condition;order?:number
 rule?:Slot['accept'][number];inherited?:boolean;fallback?:boolean
}
export interface CompositionEntity {id:string;label:string;component?:string;root:boolean;owner?:string}
const key=(...ids:string[])=>ids.map(encodeURIComponent).join('/')
const normalize=(s:string)=>s.toLowerCase().replace(/\s/g,'')
/** An index of declared relationships. Instance state and renderer imports never grant permission. */
export function compositionIndex(rows:RegisteredComponent[],product?:Product,ctx?:Context){
 const nodes=new Map<string,CompositionEntity>()
 const outgoing=new Map<string,CompositionEdge[]>(),incoming=new Map<string,CompositionEdge[]>()
 const excluded=new Set(product?.excluded)
 const edges=new Set<string>()
 const byName=new Map(rows.map(row=>[row.name,row.id]))
 const layer=product&&mergeLayer(product)
 const defs=layer?.definitions??{}
 function add(edge:Omit<CompositionEdge,'id'>,suffix=''){
  if(!nodes.has(edge.owner)||!nodes.has(edge.target))return
  const entry={...edge,id:key(edge.owner,edge.kind,edge.target,suffix)}
  const list=outgoing.get(edge.owner)??[]
  if(edges.has(entry.id))return
  edges.add(entry.id)
  list.push(entry);outgoing.set(edge.owner,list)
  const parents=incoming.get(edge.target)??[]
  parents.push(entry);incoming.set(edge.target,parents)
 }
 for(const row of rows){
  if(row.lifecycle!=='implemented'||excluded.has(row.id))continue
  const owner=byName.get(row.composition?.parent??'')
  nodes.set(row.id,{id:row.id,label:row.name,component:row.id,root:!!row.contract&&!owner,owner})
 }
 for(const d of Object.values(defs))if(!excluded.has(d.id))nodes.set(d.id,{id:d.id,label:d.name,component:d.id,root:true})
 function choices(owner:string,slot:string,min:number,max:CompositionEdge['max'],ids:string[]){
  for(const target of ids){
   const parent=nodes.get(target)?.owner
   if(parent&&parent!==owner)continue
   add({owner:slot,target,slot,kind:'choice',min,max})
  }
 }
 function kit(owner:string,parent:string,part:AnatomyNode){
  if(part.id.startsWith(owner+'.uses.'))return
  const id=key('kit',owner,part.id)
  const slot=part.kind==='slot'
  nodes.set(id,{id,label:part.name,root:false,owner})
  add({owner:parent,target:id,kind:slot?'slot':'anatomy',min:part.min,max:part.max,slot:slot?part.name:undefined})
  if(slot)choices(owner,id,part.min,part.max,part.allowedChildren??[])
  for(const child of part.children)kit(owner,id,child)
 }
 for(const {id,tree} of rows)if(nodes.has(id)){
  for(const part of tree.children)kit(id,id,part)
  const parent=nodes.get(id)?.owner
  if(parent)add({owner:parent,target:id,kind:'anatomy',min:0,max:'unbounded'})
 }
 function project(d:Definition){
  const inherited=!!get(product?.extends?.definitions,d.id)&&!get(product?.definitions,d.id)
  const attached=new Set(d.slots.flatMap(s=>[...s.content??[],...s.fallback]))
  const ref=(id:string)=>key('part',d.id,id)
  for(const part of d.parts){
   if(!nodes.has(part.component))continue
   const id=ref(part.id)
   nodes.set(id,{id,label:part.name,component:part.component,root:false,owner:d.id})
   if(get(defs,part.component)&&!d.slots.some(s=>s.owner===part.id))
    add({owner:id,target:part.component,kind:'anatomy',min:1,max:1,inherited})
   if(!attached.has(part.id))add({owner:d.id,target:id,kind:'part',min:part.when?0:1,max:1,when:part.when,inherited})
  }
  for(const raw of d.slots){
   const s=ctx&&layer?effectiveSlot(d,raw,layer,ctx):raw
   const id=key('slot',d.id,s.id),owner=ref(s.owner)
   if(!nodes.has(owner))continue
   nodes.set(id,{id,label:s.name??s.outlet,root:false,owner:d.id})
   const policy={slot:s.id,min:s.min,max:s.max,inherited}
   add({...policy,owner,target:id,kind:'slot',when:s.when})
   for(const rule of s.accept)if(s.max>0)add({...policy,owner:id,target:rule.component,kind:'choice',when:rule.when,rule})
   for(const list of [s.fallback,s.content??[]])list.forEach((part,order)=>{
    const when=d.parts.find(p=>p.id===part)?.when
    add({...policy,owner:id,target:ref(part),kind:'part',order,when,fallback:list===s.fallback},part)
   })
  }
 }
 for(const d of Object.values(defs))if(nodes.has(d.id))project(d)
 const children=(id:string)=>outgoing.get(id)??[]
 const parents=(id:string)=>incoming.get(id)??[]
 // Search structural owners and constrained alternatives. A generic slot
 // accepting every component is browsable, but never expands the whole catalog.
 function search(query:string){
  const word=normalize(query),distance=new Map<string,number>(),queue:string[]=[]
  if(word)for(const node of nodes.values())if(normalize(node.label).includes(word)||node.component&&normalize(nodes.get(node.component)?.label??'').includes(word)){
   queue.push(node.id);distance.set(node.id,0)
  }
  for(let i=0;i<queue.length;i++){
   const id=queue[i]
   for(const edge of parents(id)){
    if(distance.has(edge.owner)||edge.kind==='choice'&&!edge.rule&&children(edge.owner).length>1)continue
    distance.set(edge.owner,distance.get(id)!+1);queue.push(edge.owner)
   }
  }
  return distance
 }
 return {nodes,children,parents,search,serialize:()=>({nodes:[...nodes.values()],edges:[...outgoing.values()].flat()})}
}
export type CompositionIndex=ReturnType<typeof compositionIndex>
export function allowsCompositionChoice(edge:CompositionEdge,count:number,values:Values,axes:Values,ctx:Context){
 if(edge.kind!=='choice'||!Number.isSafeInteger(count)||count<0||edge.max!=='unbounded'&&count>=edge.max||edge.when&&!test(edge.when,key=>get(values,key)))return false
 const rule=edge.rule
 return !rule||rule.variants==='all'||groups(rule,ctx).some(group=>Object.entries(group).every(([axis,choices])=>choices.includes(axes[axis])))
}
