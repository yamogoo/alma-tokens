import {it,expect} from 'vitest'
import {applyConfiguration,defineConfig,defineProductDS,resolveModules,moduleRegistry,availableFiles,
  collectAssets,defaultConfig,normalizeEditorConfig,resolveAssetImage,datasetReferences} from '../src'
import {paintLibrary} from '../src/editor/backgroundLayers'
import {libraryDeclarations} from '@alma-tokens/tokens/backgrounds'

const legacy=normalizeEditorConfig(defaultConfig())
const config=defineConfig({modules:{userAvatars:true,cardImages:true,cardBanners:true}})
const base={...legacy,...config}
it('keeps pinned theme modules and resolves sparse activation independently',()=>{
  expect(legacy.modules).toBeUndefined()
  const product=defineProductDS({modules:{userAvatars:false,cardImages:true}},config)
  const local=applyConfiguration(base,product)
  expect(local.modules).toEqual({...config.modules,userAvatars:false})
  expect(local.themes.modules).toEqual(legacy.themes.modules)
  expect(applyConfiguration(base,{}).modules).toEqual(config.modules)
  expect(normalizeEditorConfig(local).modules).toEqual(local.modules)
  expect(availableFiles(local.modules).some(file=>file.owner==='userAvatars')).toBe(false)
  expect(base.modules.userAvatars).toBe(true)
  for(const modules of [null,[],{unknown:true},{userAvatars:1}]){
    expect(()=>applyConfiguration(base,{modules} as never)).toThrow(/modules/)
  }
})
it('checks required dependencies, ordering, cycles, scope and platform without auto-enabling',()=>{
  const registry={...moduleRegistry,cardImages:{...moduleRegistry.cardImages,requires:['cardBanners'] as const}}
  expect(()=>resolveModules(registry,'web',config.modules,{cardBanners:false})).toThrow(/cardImages → cardBanners/)
  expect(resolveModules(registry,'web',config.modules).active).toEqual(['userAvatars','cardBanners','cardImages'])
  expect(()=>resolveModules({...registry,cardBanners:{...registry.cardBanners,requires:['cardImages']}},'web',config.modules)).toThrow(/Circular/)
  expect(()=>resolveModules({...registry,userAvatars:{...registry.userAvatars,scopes:['core']}},'web',config.modules,{userAvatars:false})).toThrow(/product/)
  expect(()=>resolveModules({...registry,userAvatars:{...registry.userAvatars,platforms:['mobile']}},'web',config.modules)).toThrow(/web/)
})
it('exports only reachable files with stable provenance and existing graph edges',()=>{
  const graph:Record<string,string[]>={photo:['image']}
  const ref='module://userAvatars/mira.svg'
  const result=collectAssets(base,graph,[{consumer:'photo',ref},{consumer:'photo',ref}])
  expect(result.resources.map(file=>file.id)).toEqual([ref])
  expect(result.resources[0].license).toBe('MIT')
  expect(graph.photo).toEqual(['image',ref])
  expect(graph[ref]).toEqual(['module:userAvatars'])
  const off=applyConfiguration(base,{modules:{userAvatars:false}})
  expect(collectAssets(off,{},[{consumer:'photo',ref}])).toMatchObject({resources:[],missing:['photo → '+ref]})
  expect(resolveAssetImage(off,ref)).toBeUndefined()
  expect(resolveAssetImage(base,ref)?.src).toMatch(/^data:image/)
  expect(datasetReferences(JSON.stringify([{imageSrc:ref,title:'module://other/b'}]))).toEqual([ref])
  const data=collectAssets(base,{},[{consumer:'list',ref:'module://cardImages/cardImages.json'}])
  expect(data.resources).toHaveLength(3)
})
it('guards live background dependencies and emits CSS-safe keys',()=>{
  const pinned=structuredClone(base)
  pinned.axes!.appearance.light.backgroundLayers={'surface/solid':{image:'module://userAvatars/mira.svg'}}
  expect(()=>applyConfiguration(pinned,{modules:{userAvatars:false}})).toThrow(/Required by/)
  expect(libraryDeclarations(paintLibrary(pinned),'alma').has('--alma-asset--module-userAvatars-mira')).toBe(true)
})
