import type {ThemeBuilderConfig} from './domain'
import {resolveAssetImage,availableFiles,datasetBindings} from './assetPacks'
import {modulePlatform,moduleRegistry,resolveModules} from './moduleRegistry'

export function backgroundAssets(config:ThemeBuilderConfig){
  return Object.entries(config.axes?.appearance??{}).flatMap(([mode,appearance])=>
    Object.entries(appearance.backgroundLayers??{}).flatMap(([target,layer])=>
      layer.image&&layer.image!=='none'?[{consumer:'appearance/'+mode+'/'+target,ref:layer.image}]:[]))
}

export function checkModuleBindings(config:ThemeBuilderConfig){
  for(const {consumer,ref} of backgroundAssets(config)){
    if(ref.startsWith('module://')&&!resolveAssetImage(config,ref))
      throw Error('Required by '+consumer+' · unlink '+ref+' first')
  }
}

// Extend the existing product build graph in place. Resolve only retained consumers.
export function collectAssets(config:ThemeBuilderConfig,graph:Record<string,string[]>,
  inputs:{consumer:string;ref:string}[]){
  const {active}=resolveModules(moduleRegistry,modulePlatform(config),config.modules)
  const files=availableFiles(config.modules)
  const missing:string[]=[]
  const resources=new Map<string,{id:string;name:string;license?:string;source?:string;src?:string;content?:string}>()
  function edge(owner:string,target:string){
    const deps=graph[owner]??=[]
    if(!deps.includes(target))deps.push(target)
  }
  for(const id of active)graph['module:'+id]=moduleRegistry[id].requires.map(dep=>'module:'+dep)
  function add(consumer:string,ref:string){
    const id=ref.includes('://')?ref:'assets://'+ref
    const key=id.slice('assets://'.length)
    const file=files.find(item=>item.id===id)
    const local=id.startsWith('assets://')?config.assetFiles:undefined
    const image=resolveAssetImage(config,id)
    const dataset=file?.content!==undefined?file:local?.datasets[key]
    const meta=file??local?.images[key]??local?.datasets[key]
    if(!image&&!dataset){ missing.push(consumer+' → '+id);return }
    edge(consumer,id)
    if(resources.has(id))return
    if(file)edge(id,'module:'+file.owner)
    const bindings=dataset?.content===undefined?undefined:datasetBindings(dataset.content,config)
    const content=bindings?.content
    resources.set(id,{id,name:image?.name??dataset!.name,license:meta?.license,
      source:file?.id??(meta&&'source' in meta?meta.source:undefined),src:image?.src,content})
    if(bindings)for(const dep of bindings.refs){
      if(bindings.missing.includes(dep))missing.push(id+' → '+dep)
      else add(id,dep)
    }
  }
  for(const {consumer,ref} of [...backgroundAssets(config),...inputs])add(consumer,ref)
  return {active,resources:[...resources.values()],missing}
}
