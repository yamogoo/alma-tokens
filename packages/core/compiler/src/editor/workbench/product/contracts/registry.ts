import {coverage,type PartTree} from './coverage'
import {identityProperties} from './identity'
import {componentId,componentContract,categoryFor,validateComponentGraph,type FunctionalCategory} from './uiKit'
import type {Catalog,Layer} from './model'

interface Behavior {
  symbol:string; version:string; parts:string[]; props:string[]; events:string[]
  controlled:boolean; uncontrolled:boolean; disabled:boolean; form:boolean; focus:string[]; portal:boolean
}
interface Implementation {
  dependencies:{components:string[];packages:string[]}
  events:string[]; slots:string[]; props:Record<string,unknown>
  tokens:string[]; example?:string
  composition?:{parent?:string;requiredSlots?:string[];singleElementSlots?:string[];accessibleName?:string[]}
}
export interface ComponentManifest {
  components:Record<string,Implementation>
  referenceAliases:Record<string,string>
  behavior:{providers:Record<string,Behavior>;consumers:Record<string,{path:string;used:string[];hooks:string[]}[]>}
}
export interface AnatomyNode {
  id:string;name:string;kind:'part'|'component'|'slot'|'layout'|'provider'
  min:number;max:number|'unbounded';children:AnatomyNode[]
  editable:boolean;componentRef?:string;allowedChildren?:string[];behaviorPart?:string
}

function structure(id:string,template:PartTree,parts:Set<string>):AnatomyNode {
  function build(parent:string,tree:PartTree):AnatomyNode {
    const [label,...children]=typeof tree==='string'?[tree]:tree
    const name=label.replace(/(\?|\*|\[\])$/,'')
    const path=parent+'.'+name
    const kind=name==='Inline'||name==='Stack'?'layout':name==='Positioner'||name.startsWith('Hidden')?'provider':'part'
    return {id:path,name,kind,editable:false,min:/[?*]$/.test(label)?0:1,max:/\*|\[\]$/.test(label)?'unbounded':1,
      ...(parts.has(name)&&{behaviorPart:name}),children:children.map(child=>build(path,child))}
  }
  return build(id,template)
}

export function validateAnatomy(root:AnatomyNode,known:Set<string>){
  const ids=new Set<string>()
  function visit(n:AnatomyNode){
    if(!n.name||!n.id||ids.has(n.id))throw Error('Invalid anatomy node · '+n.id)
    ids.add(n.id)
    if(!Number.isInteger(n.min)||n.min<0||n.max!=='unbounded'&&(!Number.isInteger(n.max)||n.max<n.min))
      throw Error('Invalid cardinality · '+n.id)
    if(n.componentRef&&!known.has(n.componentRef)||n.allowedChildren?.some(id=>!known.has(id)))
      throw Error('Missing allowed child · '+n.id)
    n.children.forEach(visit)
  }
  visit(root)
}

const visualization={
  current:{provider:'SVG',recipes:['bar','line','area'],data:{label:'string',value:'number'}},
  planned:{provider:'Unovis',recipes:['groupedBar','stackedBar','scatter','pie','donut','radar','histogram','candlestick','treemap','sankey','chord','timeline']},
}

/** One discovery projection over the effective Catalog and the supplied renderer manifest.
 * Logical anatomy never grants slots beyond those allowed by the active adapter. */
export function componentRegistry(catalog:Catalog,manifest:ComponentManifest){
  const names=new Set([...Object.keys(manifest.components),...Object.values(catalog).map(e=>e.name),'Tree','SplitView'])
  // Aliases describe discovery, never override the canonical owner's anatomy.
  const targets=new Map(coverage.map(row=>[row[4]??row[0],row]))
  for(const row of coverage)if(!row[4])targets.set(row[0],row)
  const aliases=new Map<string,string[]>()
  for(const [name,,,,existing] of coverage){
    names.add(existing??name)
    if(existing)aliases.set(existing,[...aliases.get(existing)??[],name])
  }
  for(const [alias,name] of Object.entries(manifest.referenceAliases)){
    if(!names.has(name))throw Error('Missing alias owner · '+name)
    aliases.set(name,[...aliases.get(name)??[],alias])
  }
  const known=new Set([...names].map(componentId))
  const rows=[...names].map(name=>{
    const id=componentId(name)
    const target=targets.get(name)
    const impl=manifest.components[name] as Implementation|undefined
    const entry=catalog[id]
    const contract=entry&&componentContract(id,entry)
    const category:FunctionalCategory=contract?.category??(impl?categoryFor(name):target?.[1]??categoryFor(name))
    const mapping=(manifest.behavior.consumers[name]??[]).map(binding=>{
      const provider=manifest.behavior.providers[binding.path]
      if(!provider?.version||binding.used.some(part=>!provider.parts.includes(part)))throw Error('Invalid behavior mapping · '+name)
      return {...binding,provider}
    })
    const dependencies=impl?.dependencies.components.map(componentId)??contract?.dependencies??[]
    const runtime=impl?.dependencies.packages??[]
    const external=runtime.filter(p=>p!=='vue'&&!p.startsWith('@ark-ui/')&&!p.startsWith('@alma-tokens/'))
    const provenance=category==='Application Patterns'?'application-pattern':mapping.length?'ark-backed':
      external.length?'external-backed':dependencies.length?'alma-composite':'alma-native'
    const hasRenderer=!!impl
    const lifecycle=hasRenderer?'implemented' as const:'planned' as const
    const tree=structure(id,target?.[3]??'Root',new Set(mapping.flatMap(m=>m.used)))
    const slots=contract?.slots??impl?.slots??[]
    for(const slot of slots){
      tree.children.push({id:id+'.outlet.'+slot,name:slot,kind:'slot',editable:!!entry,
        min:impl?.composition?.requiredSlots?.includes(slot)?1:0,
        max:entry?.outletLimits?.[slot]??(impl?.composition?.singleElementSlots?.includes(slot)?1:'unbounded'),
        allowedChildren:entry?.outlets[slot]??[],children:[]})
    }
    for(const child of dependencies)tree.children.push({id:id+'.uses.'+child,name:child,kind:'component',
      componentRef:child,editable:false,min:0,max:'unbounded',children:[]})
    validateAnatomy(tree,known)
    return {id,name,category,aliases:[...new Set(aliases.get(name))],contract,tree,dependencies,
      extends:contract?.extends??[],runtime,external,identity:identityProperties(id),lifecycle,
      provenance:hasRenderer?provenance:undefined,implementation:hasRenderer?provenance:'planned',
      strategy:target?.[2],mapping,composition:impl?.composition,examples:impl?.example?[impl.example]:[],
      properties:entry?.props??impl?.props??{},events:impl?.events??[],slots,
      capabilities:contract?.capabilities??[],tokens:impl?.tokens??[],
      platform:hasRenderer?['web']:[],description:contract?.function??(impl?.composition?.parent?'Part of '+impl.composition.parent:name),
      ...(id==='chart'&&{visualization:hasRenderer?visualization:{planned:visualization.planned}}),...(id==='shape'&&{forward:[43,58,61]})}
  })
  validateComponentGraph(rows)
  return rows
}
export type RegisteredComponent=ReturnType<typeof componentRegistry>[number]

export function componentImpact(rows:readonly RegisteredComponent[],id:string,layer?:Layer){
  const usedBy=new Set<string>()
  const required=new Set<string>()
  const edges=new Map(rows.map(r=>[r.id,[...r.dependencies,...r.extends]]))
  for(const d of Object.values(layer?.definitions??{}))edges.set(d.id,[...d.parts.map(p=>p.component),
    ...d.slots.flatMap(s=>s.accept.map(p=>p.component)),...d.inheritedApi?[d.inheritedApi]:[]])
  function collect(key:string,reverse:boolean,result:Set<string>){
    if(!edges.has(key))throw Error('Unknown component · '+key)
    const next=reverse?[...edges].filter(([,children])=>children.includes(key)).map(([parent])=>parent):edges.get(key)!
    for(const child of next)if(!result.has(child)&&child!==id){result.add(child);collect(child,reverse,result)}
  }
  collect(id,false,required)
  collect(id,true,usedBy)
  return {required:[...required].sort(),usedBy:[...usedBy].sort()}
}
