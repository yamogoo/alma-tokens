import {almaCodeRoleSchema,type ThemeBuilderConfig,type ThemeMode,type ThemeModules} from './domain'
import {domains,type Domain,type ThemeRegistry,type ThemeScopes} from './themeScopes'

type ModuleId=Exclude<keyof ThemeModules,'version'>
// A module owns a subset of one domain. Scope definitions may include other owners.
export const moduleContracts={
  code:{domain:'syntax',roles:almaCodeRoleSchema,roots:{light:'day',dark:'night'}},
} as const satisfies Record<ModuleId,{domain:Domain;roles:readonly {id:string}[];roots:Record<ThemeMode,string>}>

export function moduleThemes(scopes:ThemeScopes,module:ModuleId){
  return scopes.definitions.filter(def=>def.domain===moduleContracts[module].domain)
}

export function modulePreview(registry:ThemeRegistry,scopes:ThemeScopes,module:ModuleId,mode:ThemeMode,selected?:string){
  const {domain,roots}=moduleContracts[module]
  const id=selected??scopes.rootThemes[domain]??roots[mode]
  const context=registry.resolve(registry.root,'Preview',{
    ui:{mode:'local',themeId:mode},
    [domain]:{mode:'local',themeId:id},
  })
  const theme=registry.lookup(domain,context[domain].id)
  return {context,theme,values:registry.values(theme)}
}

/** A nested definition is a single branch of the domain, unlike its two-mode root. */
export function moduleBranch(registry:ThemeRegistry,module:ModuleId,id:string){
  const {domain,roots}=moduleContracts[module]
  const theme=registry.lookup(domain,id)
  const parent=registry.lookup(domain,theme.extends??domains[domain].defaultId)
  const mode:ThemeMode=registry.lineage(theme)[0].id===roots.dark?'dark':'light'
  return {theme,mode,parent,inherited:registry.values(parent),values:registry.values(theme)}
}

export function moduleOverrides(config:ThemeBuilderConfig,module:ModuleId,themeId?:string){
  const contract=moduleContracts[module]
  const root=config.themes.modules[module]
  const nested=themeId===undefined?undefined:config.themes.default?.scopes?.definitions.find(d=>d.id===themeId&&d.domain===contract.domain)
  if(themeId!==undefined&&!nested)throw Error('Unknown or incompatible module scope '+themeId)
  const owned=new Set<string>(contract.roles.map(role=>role.id))
  function read(id:string,mode:ThemeMode){
    return nested?nested.values[id]:root.overrides?.[id]?.[mode]
  }
  function write(id:string,mode:ThemeMode,reference:string){
    if(!owned.has(id)||!reference)throw Error('Invalid module override '+id)
    if(nested)nested.values[id]=reference
    else ((root.overrides??={})[id]??={})[mode]=reference
  }
  function reset(role?:string,mode?:ThemeMode){
    for(const id of owned){
      if(role!==undefined&&role!==id)continue
      if(nested){
        delete nested.values[id]
        continue
      }
      const entry=root.overrides?.[id]
      if(!entry)continue
      if(mode)delete entry[mode]
      if(!mode||!Object.keys(entry).length)delete root.overrides![id]
    }
    if(!nested&&root.overrides&&!Object.keys(root.overrides).length)delete root.overrides
  }
  function count(role?:string){
    let total=0
    for(const id of owned){
      if(role!==undefined&&role!==id)continue
      total+=nested?Number(Object.hasOwn(nested.values,id)):Object.keys(root.overrides?.[id]??{}).length
    }
    return total
  }
  return {read,write,reset,count}
}
