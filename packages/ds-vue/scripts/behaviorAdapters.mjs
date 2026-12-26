import {readFileSync} from 'node:fs'
import {createRequire} from 'node:module'

// Resolve public provider exports only during manifest generation. Shared modules
// may import a behavior used by just one of their exported parts.
export async function behaviorAdapters(components) {
  const require=createRequire(import.meta.url)
  const {version}=require('@ark-ui/vue/package.json')
  const providers={}
  const consumers={}
  for(const [name,row] of Object.entries(components)){
   const file=readFileSync(row.source,'utf8')
   const source=row.source.endsWith('.vue')?file.split('<template>')[1]??file:file.split('export const '+name+' =')[1]?.split('export const')[0]??file
   for(const path of row.dependencies.packages.filter(x=>x.startsWith('@ark-ui/vue/')&&!['factory','presence','locale'].includes(x.split('/').at(-1)))){
    const api=await import(path)
    const symbol=Object.keys(api).find(x=>api[x]?.Root)
    if(!symbol)throw Error(path)
    const exported=api[symbol]
    const props=Object.keys(exported.Root.props??{})
    const events=exported.Root.emits??[]
    const parts=Object.keys(exported)
    providers[path]={symbol,version,parts,props,events,
     controlled:props.some(k=>['modelValue','open','pressed','checked','page'].includes(k)),
     uncontrolled:props.some(k=>k.startsWith('default')),
     form:props.includes('form'),disabled:props.includes('disabled'),
     portal:parts.includes('Positioner'),focus:props.filter(k=>/focus/i.test(k)),
    }
    const aliases=Array.from(file.matchAll(new RegExp('\\b'+symbol+'\\s+as\\s+(\\w+)','g')),m=>m[1])
    const used=[...new Set([...source.matchAll(new RegExp('(?:<|h[(])(?:'+[symbol,...aliases].join('|')+')\\.(\\w+)','g'))].map(x=>x[1]))]
    const hooks=Object.keys(api).filter(k=>/^(use|create)/.test(k)&&file.includes(k+'('))
    if(!used.length&&!hooks.length)continue
    else if(used.some(part=>!parts.includes(part)))throw Error('Missing public behavior part · '+path+' · '+used)
    ;(consumers[name]??=[]).push({path,used,hooks})
   }
  }
  return {providers,consumers}
}
