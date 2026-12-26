import {get,validId,type Definition,type Item,type Node,type Instance,type Layer} from './model'
import {dependencies} from './rules'

/** Public addresses never replace the definition, node, or instance keys. */
export interface BaseComponentProps { id?: string }
export interface ScreenIdentityProps extends BaseComponentProps { screenId?: string }
export interface Identity extends ScreenIdentityProps {
  addressable?: boolean
  references?: Partial<Record<'labelledBy'|'describedBy'|'controls',string>>
}
export const screenComponent=(component:string)=>component==='page'||component==='sheet'
export function identityProperties(component:string) {
  return {id:{type:'string',required:false},...(screenComponent(component)&&{screenId:{type:'string',required:false}})}
}
export function identityImpact(d:Definition,key:string){
  return [...new Set([...dependencies(d,key),...d.parts.flatMap(p=>Object.entries(p.identity?.references??{})
    .filter(([,target])=>target===key).map(([name])=>p.id+'.'+name))])]
}
export function identityErrors(items:readonly Item[]){
  const errors:{key:string;reason:string}[]=[]
  const seen=new Set<string>()
  const screens=new Set<string>()
  const byId=new Map(items.map(item=>[item.id,item]))
  for(const item of items){
    const identity=item.identity
    if(identity===undefined)continue
    const fail=(reason:string)=>errors.push({key:item.id,reason})
    if(!identity||typeof identity!=='object'||Array.isArray(identity)){fail('Expected an identity object');continue}
    const {id,screenId,addressable,references}=identity
    if(Object.keys(identity).some(key=>!['id','screenId','addressable','references'].includes(key))||
      references!==undefined&&(!references||typeof references!=='object'||Array.isArray(references)))fail('Invalid identity fields')
    if(id!==undefined){
      if(!validId(id))fail('Invalid public ID')
      else if(seen.has(id))fail('Duplicate public ID · '+id)
      seen.add(id)
    }
    if(addressable!==undefined||screenId!==undefined){
      if(!screenComponent(item.component))fail('Screen identity requires Page or Sheet')
      if(addressable!==undefined&&typeof addressable!=='boolean')fail('Invalid screen registration')
      if(addressable&&!screenId)fail('Addressable screens require a screen ID')
      if(screenId!==undefined){
        if(typeof screenId!=='string'||!/^[a-z][\w-]*(?:\.[a-z][\w-]*)*$/i.test(screenId))fail('Invalid screen ID')
        else if(screens.has(screenId))fail('Duplicate screen ID · '+screenId)
        screens.add(screenId)
      }
    }
    for(const [relation,key] of Object.entries(references??{})){
      if(!['labelledBy','describedBy','controls'].includes(relation)||!validId(key)||!byId.get(key)?.identity?.id)
        fail('Missing or private identity target · '+key)
    }
  }
  return errors
}

export function editIdentity(d:Definition,key:string,patch:Partial<Identity>){
  const part=d.parts.find(item=>item.id===key)
  if(!part||get(d.locks,key+'.id'))throw Error('Missing or locked identity')
  const identity={...part.identity,...patch}
  const errors=identityErrors(d.parts.map(row=>row===part?{...row,identity}:row))
  if(errors.length)throw Error(errors[0].reason)
  if(Object.values(identity).some(v=>v!==undefined))part.identity=identity
  else delete part.identity
}
export function registeredScreens(layer:Layer){
  const screens=new Map<string,{definitionId:string;nodeId:string}>()
  for(const d of Object.values(layer.definitions))for(const p of d.parts){
    const id=p.identity?.screenId
    if(!p.identity?.addressable||!id)continue
    if(screens.has(id))throw Error('Duplicate screen ID · '+id)
    screens.set(id,{definitionId:d.id,nodeId:p.id})
  }
  return screens
}

/** Scope lookups are local, including for slotted nodes that retained their source scope. */
export function instanceIdentities(tree:Instance){
  const scopes=new Map<string,Map<string,Node>>()
  const paths=new Map<string,Node>()
  function visit(n:Node){
    const id=n.identity?.id
    if(id!==undefined){
      const local=scopes.get(n.scope)??new Map<string,Node>()
      if(!validId(id)||local.has(id)||paths.has(n.path))throw Error('Invalid or duplicate identity · '+n.path)
      local.set(id,n)
      scopes.set(n.scope,local)
    }
    paths.set(n.path,n)
    for(const children of Object.values(n.slots))children.forEach(visit)
  }
  tree.roots.forEach(visit)
  for(const n of paths.values())for(const key of Object.values(n.identity?.references??{})){
    if(!validId(key)||!paths.get(n.scope+'/'+key)?.identity?.id)throw Error('Unavailable identity target · '+key)
  }
  return {lookup:(scope:string,id:string)=>scopes.get(scope)?.get(id),
    available:(scope:string,id:string)=>validId(id)&&!scopes.get(scope)?.has(id),
    target:(node:Node,key:string)=>validId(key)?paths.get(node.scope+'/'+key):undefined}
}
