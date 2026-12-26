import {get,mergeLayer,validId,type Context,type Product,type Diagnostic,type Call,type Item} from './model'

export function componentAvailable(product:Pick<Product,'excluded'>,id:string){
  return id==='debugComponent'||!product.excluded?.includes(id)
}
export function changeAvailability(product:Product,ctx:Context,id:string,enabled:boolean){
  if(!validId(id)||id==='debugComponent'||!get(ctx.catalog,id)&&!get(mergeLayer(product).definitions,id))
    throw Error('Unknown or protected component · '+id)
  const excluded=new Set(product.excluded)
  if(enabled)excluded.delete(id)
  else excluded.add(id)
  const next={...product}
  if(excluded.size)next.excluded=[...excluded].sort()
  else delete next.excluded
  return next
}

/** Walk authored edges and actual implementation imports. Slot policies only
 * constrain potential content, so they cannot establish an instance. */
export function availabilityIssues(product:Product,ctx:Context,id:string,path=id,call?:Call){
  const issues:Diagnostic[]=[]
  if(!product.excluded?.length)return issues
  const layer=mergeLayer(product)
  function visit(key:string,address:string,trail:string[]){
    if(trail.includes(key))return
    const chain=[...trail,key]
    if(!componentAvailable(product,key)){
      const name=get(ctx.catalog,key)?.name??get(layer.definitions,key)?.name??key
      issues.push({code:'COMPONENT_EXCLUDED',address,chain,reason:name+' is excluded from this ProductDS',
        fix:'Enable '+name+', replace the component or remove the instance where permitted'})
    }
    const d=get(layer.definitions,key)
    if(d){
      for(const part of d.parts)visit(part.component,address+'/'+part.id,chain)
    }else{
      for(const child of get(ctx.catalog,key)?.structure?.dependencies??[])visit(child,address+'/'+child,chain)
    }
  }
  function supplied(item:Item,address:string){
    if(!item||!validId(item.id)||!validId(item.component))return
    visit(item.component,address+'/'+item.id,[id])
    for(const children of Object.values(item.slots??{}))if(Array.isArray(children))
      for(const child of children)supplied(child,address+'/'+item.id)
  }
  visit(id,path,[])
  for(const [slot,items] of Object.entries(call?.slots??{}))if(Array.isArray(items))
    for(const child of items)supplied(child,path+'/'+slot)
  return issues
}
