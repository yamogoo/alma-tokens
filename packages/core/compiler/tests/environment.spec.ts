import {expect,it} from 'vitest'
import {resolveComponent,environmentDomain,environmentRegistry,environmentManifest,serializeEnvironment,environmentSnapshot,
 surfaceEnvironment,contextualOperand,definition,emptyProduct,type Channel,type Context,pack,unpack} from '../src'

function channel(key:string,initial?:Channel['initial']):Channel{
 return {key,name:key,kind:'environment',environment:{consumer:'go'},...environmentDomain(environmentRegistry[key]),initial}
}
const ctx:Context={catalog:{
 panel:{name:'Panel',group:'layout',axes:{intent:{choices:['base','alt'],initial:'base'}},outlets:{default:['button']},required:[]},
 button:{name:'Button',group:'controls',axes:{size:{choices:['sm','md']},disabled:{choices:[true,false]}},outlets:{},required:[]}
},dimensions:{},variants:{},environment:{platform:'web',colors:{paper:'#ffffff',ink:'#121212'},
 tokens:{ink:{kind:'color',value:'#121212'}},surfaces:{'shell/outer':{archetype:'Panel',background:{kind:'solid',ref:'paper'},foreground:'ink'}}}}
function setup(){
 const p=emptyProduct()
 const d=p.definitions.shell=definition('shell','Shell',[{id:'outer',name:'Outer',component:'panel'},
  {id:'go',name:'Go',component:'button',label:'Run',when:{compare:['@width','greaterThan',500]}}])
 d.slots=[{id:'body',owner:'outer',outlet:'default',min:0,max:1,accept:[{component:'button',variants:'all'}],fallback:['go']}]
 d.communication={fields:{
  width:channel('env.viewport.width',400),size:channel('env.container.width'),appearance:channel('env.surface.appearance'),
  platform:channel('env.platform.id'),ink:channel('env.surface.foreground'),locale:channel('env.system.locale'),
  motion:channel('env.preferences.reducedMotion',false),theme:channel('env.theme.appearance'),density:channel('env.density.id')
 }}
 d.bindings={'go.disabled':{source:'@motion'},'go.size':{source:'@appearance',map:[{from:'light',to:'md'}],fallback:'sm'}}
 return p
}
it('resolves scoped providers and typed recipe references without loading a renderer',()=>{
 const p=unpack(pack(setup()))
 const source=JSON.stringify(p)
 const tree=resolveComponent(p,ctx,'shell',{runtime:{phase:'server',scenario:{'env.viewport.width':800,'env.platform.id':'other'}}})
 expect(tree.issues).toEqual([])
 expect(tree.values).toMatchObject({'@platform':'web','go.size':'md','@appearance':'light'})
 expect(tree.environment!.appearance.provider).toBe('shell/outer')
 expect(contextualOperand(tree.environment!.ink,'foreground-detail',ctx.environment!)).toMatchObject({ref:'ink'})
 expect(contextualOperand(tree.environment!.width,'geometry',{}, {min:100,max:900}).value).toBe(800)
 expect(()=>contextualOperand(tree.environment!.width,'foreground',{})).toThrow()
 expect(()=>contextualOperand(tree.environment!.width,'geometry',{}, {min:0,max:100})).toThrow()
 expect(JSON.stringify(p)).toBe(source)
})
it('keeps server HTML inputs across hydration and accepts actual values only afterwards',()=>{
 const p=setup()
 const first=resolveComponent(p,ctx,'shell',{runtime:{phase:'server',request:{'env.system.locale':'</script>','secret':'hidden'}}})
 expect(first.active.go).toBe(false)
 expect(first.environment!.size).toMatchObject({status:'unavailable',deferred:true})
 const raw=serializeEnvironment(first,p.base.revision)
 expect(raw).not.toMatch(/hidden|<\/script>/)
 const snapshot=JSON.parse(raw)
 const measured={'env.viewport.width':1200,'env.container.width':480,'env.preferences.reducedMotion':true}
 const initial=resolveComponent(p,ctx,'shell',{runtime:{phase:'client',snapshot,measured}})
 expect(initial.roots).toEqual(first.roots)
 expect(initial.values).toEqual(first.values)
 const live=resolveComponent(p,ctx,'shell',{runtime:{phase:'client',measured}})
 expect(live.active.go).toBe(true)
 expect(live.values['go.disabled']).toBe(true)
 expect(live.environment!.size.value).toBe(480)
 snapshot.revision='old'
 expect(resolveComponent(p,ctx,'shell',{runtime:{phase:'client',snapshot}}).issues[0].code).toBe('INVALID_ENVIRONMENT_SNAPSHOT')
 expect(environmentManifest(p)?.providers.find(f=>f.id==='width')?.ssr).toBe('fallback')
})
it('isolates requests, preserves unknowns and blocks mandatory client-only inputs',async()=>{
 const p=setup()
 const [light,dark]=await Promise.all((['light','dark'] as const).map(async colorMode=>resolveComponent(p,{...ctx,colorMode,density:colorMode==='dark'?'compact':'default'},'shell',{runtime:{phase:'server'}})))
 expect(light.values).toMatchObject({'@theme':'light','@density':'default'})
 expect(dark.values).toMatchObject({'@theme':'dark','@density':'compact'})
 p.definitions.shell.communication!.fields!.size.required=true
 const tree=resolveComponent(p,ctx,'shell')
 expect(tree.issues.some(i=>i.code==='ENVIRONMENT_BLOCKED')).toBe(true)
 expect(()=>environmentSnapshot(tree,'1')).toThrow()
})
it('rejects type drift and indirect environment cycles',()=>{
 const p=setup(),d=p.definitions.shell
 d.communication!.fields!.intent={...channel('env.parent.intent')}
 d.facets.mode={name:'mode',choices:['base','alt'],compute:{branches:[{id:'x',if:{equals:['@intent','base']},then:'alt'}],else:'base'}}
 d.bindings['outer.intent']={source:'mode'}
 expect(resolveComponent(p,ctx,'shell').issues.some(i=>i.code==='cycle')).toBe(true)
 delete d.bindings['outer.intent']
 d.communication!.fields!.width=channel('env.theme.name')
 d.communication!.fields!.width.key='env.viewport.width'
 expect(resolveComponent(p,ctx,'shell').issues.some(i=>i.code==='INVALID_ENVIRONMENT')).toBe(true)
})
it('keeps complex surfaces unverified and composites only known solid layers',()=>{
 const read=(kind:'solid'|'gradient'|'image'|'material',backdrop?:string)=>surfaceEnvironment({archetype:'CardSurface',
  background:{kind,ref:'ink',opacity:.1,backdrop}},ctx.environment!.colors)
 expect(read('gradient').appearance).toBe('mixed')
 expect(read('image').contrastContext).toBe('unverified')
 expect(read('material').luminance).toBeUndefined()
 expect(read('solid').appearance).toBe('unknown')
 expect(read('solid','paper').appearance).toBe('light')
})
it('benchmarks request-local resolution and the transfer size',()=>{
 const p=setup(),start=performance.now()
 for(let i=0;i<100;i++)resolveComponent(p,ctx,'shell',{runtime:{phase:'server'}})
 const ms=performance.now()-start,bytes=new TextEncoder().encode(serializeEnvironment(resolveComponent(p,ctx,'shell'),p.base.revision)).length
 console.info({requests:100,ms,bytes})
 expect(bytes).toBeLessThan(5000)
})
it('scopes custom inputs and rejects reserved names and undeclared domains',()=>{
 const p=setup()
 const f:Channel={kind:'environment',key:'env.custom.instrument',name:'Instrument',choices:['view','edit'],
  environment:{consumer:'go',custom:{kind:'text',availability:['static','server','client'],options:['view','edit'],hydration:'stable'}}}
 p.definitions.shell.communication!.fields!.mode=f
 const tree=resolveComponent(p,ctx,'shell',{environment:{'env.custom.instrument':'edit'},runtime:{phase:'server',scoped:{'shell/outer':{'env.custom.instrument':'view'}}}})
 expect(tree.issues).toEqual([])
 expect(tree.values['@mode']).toBe('view')
 f.key='env.platform.id'
 expect(resolveComponent(p,ctx,'shell').issues.some(i=>i.code==='INVALID_ENVIRONMENT')).toBe(true)
})

it('keeps nested system providers local and exports only declarative dependencies',()=>{
 const product=setup()
 Object.assign(product.definitions.shell.communication!.fields!,{
  system:channel('env.system.theme'),app:channel('env.application.appearance'),keyboard:channel('env.os.keyboard.height')
 })
 const runtime={phase:'client' as const,measured:{'env.system.theme':'light','env.application.appearance':'light'},
  scoped:{'shell/outer':{'env.system.theme':'dark','env.os.keyboard.height':217}}}
 const tree=resolveComponent(product,ctx,'shell',{runtime})
 expect(tree.environment!.system).toMatchObject({provider:'shell/outer',value:'dark'})
 expect(tree.values).toMatchObject({'@app':'light','@keyboard':217})
 expect(resolveComponent(product,ctx,'shell',{runtime:{...runtime,scoped:{}}}).values['@system']).toBe('light')
 expect(JSON.stringify(environmentManifest(unpack(pack(product))))).toContain('env.system.theme')
 expect(JSON.stringify(pack(product))).not.toContain('217')
})
