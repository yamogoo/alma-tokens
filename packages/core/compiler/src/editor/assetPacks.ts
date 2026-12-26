import type { ImageAsset } from '@alma-tokens/tokens/backgrounds'
import type { ThemeBuilderConfig } from './domain'
import { moduleIds, type ModuleId, type ModuleSettings } from './moduleRegistry'

export interface FileMetadata {
  folder:string
  thumbnail?:string
  width?:number
  height?:number
  source?:string
  license?:string
}
export interface AssetFiles {
  folders:string[]
  images:Record<string,FileMetadata>
  datasets:Record<string,FileMetadata & {name:string;content:string}>
}
export type AssetScope = Pick<ThemeBuilderConfig,'modules'|'assets'|'assetFiles'>
export interface PackFile {
  id:string
  name:string
  owner:ModuleId
  license:string
  category:string
  width?:number
  height?:number
  content?:string
  image?:ImageAsset
}

// Original, self-contained vector artwork. IDs are independent of display labels.
// A published path always points at the same artwork across project revisions.
function artwork(owner:ModuleId,name:string,category:string,width:number,height:number,base:string,body:string):PackFile {
  const svg='<svg xmlns="http://www.w3.org/2000/svg" width="'+width+'" height="'+height+'" viewBox="0 0 '+width+' '+height+'"><rect width="100%" height="100%" fill="'+base+'"/>'+body+'</svg>'
  let cached: ImageAsset | undefined
  return {owner,name,id:'module://'+owner+'/'+name,category,width,height,license:'MIT',
    get image(){return cached ??= {name,kind:'images' as const,src:'data:image/svg+xml;base64,'+btoa(svg)}}}
}
const portrait=(name:string,base:string,skin:string,hair:string,shirt:string)=>artwork('userAvatars',name,'portrait',240,240,base,
  '<path fill="'+shirt+'" d="M13 240Q23 169 120 169T227 240"/><path fill="'+hair+'" d="M48 141Q29 20 119 20T192 141Z"/>'+
  '<path fill="'+skin+'" d="M97 143v35q23 29 46 0v-35"/><ellipse cx="120" cy="101" rx="54" ry="63" fill="'+skin+'"/>'+
  '<path fill="'+hair+'" d="M60 100Q53 26 120 26T180 100Q143 95 134 61Q121 86 60 100"/>'+
  '<g fill="#261f24"><circle cx="99" cy="109" r="4"/><circle cx="141" cy="109" r="4"/></g><path d="M108 132q12 10 24 0" fill="none" stroke="#612c25" stroke-width="3" stroke-linecap="round"/>')

function pack(owner:ModuleId,images:PackFile[]):PackFile[] {
  const name=owner+'.json'
  return [...images,{owner,name,id:'module://'+owner+'/'+name,license:'MIT',category:'dataset',
    content:JSON.stringify(images.map(({name,category,id})=>({name:name.slice(0,-4),category,imageSrc:id})),null,2)}]
}
export const assetPacks:Record<ModuleId,readonly PackFile[]>=/* @__PURE__ */ (()=>({
  userAvatars:pack('userAvatars',[
    portrait('mira.svg','#ffcf93','#99533c','#321e37','#3946ae'),
    portrait('kai.svg','#adcde3','#f3b890','#653121','#087965'),
    artwork('userAvatars','orbit.svg','abstract',240,240,'#202144','<circle cx="120" cy="120" r="82" fill="#ac99ff"/><ellipse cx="120" cy="120" rx="118" ry="32" transform="rotate(-36 120 120)" fill="none" stroke="#cdf778" stroke-width="12"/>')
  ]),
  cardImages:pack('cardImages',[
    artwork('cardImages','ridge.svg','landscape',720,480,'#fbd3ad','<circle cx="482" cy="174" r="92" fill="#f67954"/><path fill="#9d636c" d="M0 333L200 92 440 420 604 180 720 270V480H0Z"/><path fill="#342945" d="M0 220L270 402 540 293 720 330V480H0Z"/>'),
    artwork('cardImages','vessel.svg','objects',480,600,'#cdc6f7','<ellipse cx="280" cy="501" rx="172" ry="30" fill="#9890c1"/><path fill="#ec6d36" d="M176 90h128v140c173 100 48 267-11 267H187c-59 0-184-167-11-267Z"/><ellipse cx="240" cy="90" rx="64" ry="18" fill="#7a2937"/>')
  ]),
  cardBanners:pack('cardBanners',[
    artwork('cardBanners','tide.svg','waves',1200,400,'#aacdef','<path fill="#3d60d5" d="M0 100Q300 370 600 150T1200 100V400H0Z"/><path fill="#141f52" d="M0 320Q300 130 600 300T1200 190V400H0Z"/>'),
    artwork('cardBanners','dawn.svg','sunrise',1200,360,'#452452','<circle cx="830" cy="320" r="277" fill="#e56f68"/><circle cx="830" cy="320" r="182" fill="#ffca7a"/><path fill="#211738" d="M0 332L1200 240V360H0Z"/>')
  ])
}))()

export function availableFiles(settings?:ModuleSettings){
  return moduleIds.flatMap(id=>settings?.[id]?assetPacks[id]:[])
}

export function resolveAssetImage(scope:AssetScope,ref:string) {
  if(ref.startsWith('module://'))return availableFiles(scope.modules).find(file=>file.id===ref)?.image
  const key=ref.replace(/^assets:\/\//,'')
  return scope.assets && Object.hasOwn(scope.assets,key)?scope.assets[key]:undefined
}

export function validateAssetFiles(scope:AssetScope){
  const files=scope.assetFiles
  if(files===undefined)return
  if(!files||!Array.isArray(files.folders)||!files.datasets||!files.images)throw Error('Invalid asset library')
  const folders=new Set(['',...files.folders])
  if(folders.size!==files.folders.length+1)throw Error('Duplicate asset folder')
  for(const path of files.folders){
    if(typeof path!=='string'||path.split('/').some(name=>!name||name==='.'||name==='..'||/[\\:\u0000-\u001f]/.test(name))||
      !folders.has(path.split('/').slice(0,-1).join('/')))throw Error('Invalid folder '+path)
  }
  const paths=new Set(files.folders)
  function checkFile(name:string,meta:FileMetadata){
    const path=(meta.folder?meta.folder+'/':'')+name
    if(!name||name==='.'||name==='..'||/[\\/:\u0000-\u001f]/.test(name)||paths.has(path))throw Error('Invalid or duplicate file '+path)
    if(meta.thumbnail!==undefined&&!/^data:image\/webp;base64,[A-Za-z0-9+/]+=*$/.test(meta.thumbnail))throw Error('Invalid thumbnail')
    paths.add(path)
  }
  for(const [id,meta] of Object.entries(files.images)){
    if(!Object.hasOwn(scope.assets??{},id)||!folders.has(meta.folder))throw Error('Invalid image location '+id)
    checkFile(scope.assets![id].name,meta)
  }
  for(const [id,data] of Object.entries(files.datasets)){
    if(!/^[a-z][a-z0-9-]*$/.test(id)||Object.hasOwn(scope.assets??{},id)||!folders.has(data.folder)||
      typeof data.content!=='string'||typeof data.name!=='string'||!data.name.trim())throw Error('Invalid dataset '+id)
    checkFile(data.name,data)
    datasetReferences(data.content)
  }
}

// Only declared image fields participate. A string in a caption remains opaque.
export function datasetBindings(content:string,scope?:AssetScope){
  const refs=new Set<string>()
  const paths=new Map<string,string>()
  const missing=new Set<string>()
  const value=JSON.parse(content,(key,item)=>{
    if(key!=='imageSrc'||typeof item!=='string'||!/^(?:(?:assets|module):\/\/|\/(?!\/))/.test(item))return item
    let ref=item
    if(scope&&item.startsWith('/')){
      const matches=Object.entries(scope.assets??{}).filter(([id,image])=>{
        const dir=scope.assetFiles?.images[id]?.folder??'images'
        return '/'+(dir?dir+'/':'')+image.name===item
      })
      if(matches.length===1){
        ref='assets://'+matches[0][0]
        paths.set(item,ref)
      }
    }
    if(scope&&!resolveAssetImage(scope,ref))missing.add(item)
    refs.add(ref)
    return ref
  })
  return {refs:[...refs],paths,missing:[...missing],content:paths.size?JSON.stringify(value,null,2):content}
}

export function datasetReferences(content:string){
  return datasetBindings(content).refs
}
