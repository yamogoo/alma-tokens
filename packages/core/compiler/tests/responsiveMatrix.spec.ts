import {it,expect} from 'vitest'
import {responsiveRecipes} from '../src/editor/dtcg/recipes'
import {readRegistry,prepareRegistry,initialize,definition,emptyProduct,emptyMatrix,resolveComponent,resolveResponsive,responsiveIssues,responsiveCss,
 patternUsers,detachPattern,validateComposition,pack,unpack,spatialRecipe,mediaInputs,type Context,type ResponsiveRule} from '../src'

const ctx:Context={catalog:Object.fromEntries(['button','input','textInput','container'].map(component=>[component,{name:component[0].toUpperCase()+component.slice(1),group:'test',
 required:[],axes:{size:{choices:['md','lg'],initial:'md'}},outlets:{default:['button','input','container']}}])),variants:{},dimensions:{},
 mediaTokens:{'sizing/7':36,'sizing/8':44,'sizing/9':56,'sizing/wide':136,'spacing/2':8,'breakpoint/md':640}}
const token=(n:number)=>({token:'sizing/'+n})
function setup(){
 const p=emptyProduct(),m=emptyMatrix()
 p.matrix=m
 m.thresholds={md:{name:'Medium',value:{token:'breakpoint/md'}},lg:{name:'Large',value:900.5}}
 const narrow={source:'container' as const,below:'md'},wide={source:'container' as const,above:'md'}
 m.patterns.adaptiveControl={name:'Adaptive control',rules:[
  {id:'width',property:'width',value:'self'},{id:'height',property:'height',value:'self'},
  {...narrow,id:'fill',property:'width',value:'fill'},{...wide,id:'own',property:'width',value:'self'}]}
 const small:ResponsiveRule={...narrow,id:'short',property:'height',value:token(7)}
 m.patterns.denseControl={name:'Dense control',extends:['adaptiveControl'],rules:[small,{...wide,id:'natural',property:'height',value:'self'}]}
 for(const id of ['button','input','textInput'])m.targets[id]={extends:['denseControl'],rules:[]}
 m.targets.button.rules=[{...small,value:'self'}]
 m.targets.input.rules=[{...small,value:token(8)}]
 const read=(id:string,width:number)=>resolveResponsive(p,ctx,id,{'env.container.width':width})
 return {p,m,read,small}
}
it('inherits live references, distinguishes self from reset, and detaches without baking the preview',()=>{
 const {p,m,read,small}=setup()
 expect(responsiveIssues(p,ctx)).toEqual([])
 expect(patternUsers(m,'adaptiveControl').targets).toEqual(['button','input','textInput'])
 for(const [id,height] of [['button',undefined],['input','44px'],['textInput','36px']] as const){
  expect(read(id,639.99).style.width).toBe('100%')
  expect(read(id,639.99).style.height).toBe(height)
  for(const width of [640,900.5,910])expect(read(id,width).style).toEqual({})
 }
 small.value=token(9)
 expect(read('textInput',300).style.height).toBe('56px')
 expect(read('button',300).winners.height.owner).toBe('button')
 expect(read('input',300).style.height).toBe('44px')
 m.targets.button.rules=[]
 expect(read('button',300).winners.height.owner).toBe('pattern/denseControl')
 m.targets.button.pinned=true
 expect(()=>detachPattern(p,ctx,'button')).toThrow(/Pinned/)
 m.targets.button.pinned=false
 m.targets.button=detachPattern(p,ctx,'button')
 small.value=token(7)
 expect(read('button',300).style.height).toBe('56px')
 expect(read('button',640).style.height).toBeUndefined()
 expect(unpack(pack(p)).matrix).toEqual(m)
})
it('resolves open and half-open ranges and applies independent constraints after geometry',()=>{
 const {p,m,read}=setup()
 const rules=m.targets.button.rules=[
  {id:'md',source:'container',above:'md',property:'height',value:token(9)},
  {id:'lg',source:'container',above:'lg',property:'height',value:'self'},
  {id:'max',property:'maxHeight',value:token(8)},
  {id:'min',property:'minWidth',value:token(7)}] as ResponsiveRule[]
 expect(read('button',900.499).actual.height).toBe(44)
 expect(read('button',900.5).style.height).toBeUndefined()
 rules.splice(1,1)
 expect(read('button',999).style.height).toBe('56px')
 rules.push({id:'minHeight',property:'minHeight',value:token(9)})
 expect(read('button',999).issues.join()).toMatch(/Inverted/)
 expect(validateComposition(p,ctx).some(i=>i.reason.includes('Inverted'))).toBe(true)
})
it('uses context precedence, detects ambiguous intersections and rejects invalid dependencies',()=>{
 const {p,m}=setup()
 m.targets.button.rules.push({id:'between',property:'size',above:'md',below:'lg',value:'lg'},
 {id:'vertical',property:'size',axis:'height',above:'md',value:'md'})
 expect(responsiveIssues(p,ctx).join()).toMatch(/conflict/)
 m.targets.button.rules[1].priority=2
 expect(resolveResponsive(p,ctx,'button',{'env.viewport.width':749,'env.viewport.height':649}).props.size).toBe('lg')
 m.targets.button.rules[1].above='lg'
 m.targets.input.rules[0].value={token:'spacing/2'}
 m.patterns.adaptiveControl.extends=['denseControl']
 const report=responsiveIssues(p,ctx).join()
 for(const reason of ['Invalid interval','Invalid dimension','cycle'])expect(report).toContain(reason)
})
it('preserves historical defaults and active slot ownership for nested instances and server delivery',()=>{
 const p=emptyProduct()
 p.definitions.shell=definition('shell','Shell',[{id:'first',name:'First',component:'field'},{id:'second',name:'Second',component:'field'}])
 const d=p.definitions.field=definition('field','Field',[{id:'child',component:'input',name:'Child',label:'Child'}])
 const historical=pack(p)
 const m=p.matrix=emptyMatrix()
 m.thresholds.md={name:'Medium',value:600}
 m.targets['shell/first/child']={rules:[{id:'resize',property:'size',value:'lg',below:'md'},
  {id:'hidden',property:'visible',value:false,below:'md',source:'container'},
  {id:'presence',property:'render',value:false,conditionId:'rtl',when:{equals:['env.system.direction','rtl']}}]}
 const tree=resolveComponent(unpack(pack(p)),ctx,'shell',{runtime:{phase:'client',measured:{'env.viewport.width':530,'env.container.width':320,'env.system.direction':'ltr'}}})
 expect(tree.issues).toEqual([])
 expect(tree.children.first.roots[0]).toMatchObject({hidden:true,props:{size:'lg'}})
 expect(tree.children.second.roots[0].props.size).toBe('md')
 expect(resolveComponent(p,ctx,'shell',{runtime:{phase:'server',request:{'env.system.direction':'rtl'}}}).children.first.roots).toEqual([])
 expect(resolveComponent(unpack(historical),ctx,'shell').children.first.roots[0].props.size).toBe('md')
 expect(resolveComponent(p,ctx,'shell').issues.some(i=>i.code==='MISSING_MEDIA_CONTEXT'&&i.warning)).toBe(true)
 d.locks['child.size']='value'
 expect(responsiveIssues(p,ctx).join()).toMatch(/Locked/)
})
it('tracks each layout property independently and validates ancestor measurements',()=>{
 const {p,m}=setup()
 const d=p.definitions.shell=spatialRecipe('Sidebar')
 const path='shell/'+d.parts[0].id
 const rules=m.targets[path]={rules:[
  {id:'cols',property:'columns',above:'md',value:3},{id:'grid',property:'layoutType',value:'grid'},
  {id:'gutter',property:'gap',above:'lg',value:{token:'spacing/2'}},
  {id:'limit',property:'maxWidth',below:'lg',value:{token:'sizing/wide'}}] as ResponsiveRule[]}
 expect(responsiveIssues(p,ctx)).toEqual([])
 const tree=resolveComponent(p,ctx,'shell',{environment:{'env.viewport.width':700}})
 expect(tree.roots[0].spatial?.columns).toBe(3)
 expect(tree.roots[0].mediaStyle).toEqual({maxWidth:'136px'})
 expect(resolveResponsive(p,ctx,path,{'env.viewport.width':901}).style).toEqual({gap:'8px'})
 expect(responsiveCss(p,ctx,path,'.shell')).toContain('@media (width < 900.5px){.shell{max-width:136px}}')
 m.providers={[path]:'Main'}
 const nested='shell/space-side'
 m.targets[nested]={rules:[{id:'small',source:'container',provider:path,property:'width',below:'md',value:'fill'}]}
 const inputs=mediaInputs(ctx,{runtime:{phase:'client',measured:{'env.container.width':800},scoped:{[path]:{'env.container.width':530}}}},nested,[path],m.providers)
 expect(resolveResponsive(p,ctx,nested,inputs).style.width).toBe('100%')
 rules.rules[0].provider=path
 expect(responsiveIssues(p,ctx).join()).toContain('self measurement')
})
it('ships selected live patterns with their dimension dependencies and public token names',()=>{
 const {p}=setup()
 const registry=readRegistry(initialize({}).config)
 const responsive=responsiveRecipes(p,ctx)
 const selection={prefix:'alma',excludedFacets:{recipe:registry.componentRecipes!.filter(r=>r.id!=='Button').map(r=>r.id)}}
 const model=prepareRegistry({...registry,responsive},selection)
 const document=model.componentRecipes!
 expect(Object.keys(document.responsive!)).toEqual(['Button'])
 const exported=JSON.parse(JSON.stringify(document.responsive!.Button))
 expect(exported.matrix.patterns.denseControl.extends).toEqual(['adaptiveControl'])
 expect(exported.matrix.targets.input).toBeUndefined()
 expect(exported.dependencies).toContain('breakpoint/md')
 expect(document.publicNames!['breakpoint/md']).toBeTruthy()
 expect(resolveResponsive({...emptyProduct(),matrix:exported.matrix},ctx,'button',{'env.container.width':480}).style).toEqual({width:'100%'})
 expect(registry.responsive).toBeUndefined()
},90000)
it('isolates instance overrides and blocks replacement of pinned inherited patterns',()=>{
 const {p,m}=setup()
 p.definitions.shell=definition('shell','Shell',[{id:'query',component:'input',name:'Query',label:'Query'}])
 m.targets['shell/query']={extends:['denseControl'],pinned:true,rules:[]}
 m.targets['instance/local/shell/query']={rules:[{id:'own',property:'height',source:'container',below:'md',value:'self'}]}
 const render=(mediaInstance:string)=>resolveComponent(p,{...ctx,mediaInstance},'shell',{environment:{'env.container.width':320}})
 expect(render('local').roots[0].mediaStyle?.height).toBeUndefined()
 expect(render('other').roots[0].mediaStyle?.height).toBe('36px')
 m.targets['instance/local/shell/query'].extends=['adaptiveControl']
 expect(responsiveIssues(p,ctx).join()).toContain('Pinned pattern')
})
