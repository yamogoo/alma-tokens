import {componentSession} from '../src/editor/workbench/product/contracts/resolve'
import {expect,it} from 'vitest'
import {publishEvent,stateChanges,validateComposition,definition,emptyProduct,resolveComponent,editCommunication,readModelWrite,pack,unpack,type Context} from '../src'

const context:Context={catalog:{
 input:{name:'Input',group:'Forms',axes:{},members:{events:['update:modelValue'],models:['modelValue'],slots:[]},
  props:{modelValue:{type:'string',input:{choices:[],scalar:'text'}}},outlets:{},required:[]},
 button:{name:'Button',group:'Actions',axes:{disabled:{choices:[true,false]},size:{choices:['sm','md']}},outlets:{},required:[]}
},dimensions:{},variants:{}}
function setup(){
 const p=emptyProduct()
 const shell=p.definitions.shell=definition('shell','Shell',[
   {id:'toolbar',name:'Toolbar',component:'toolbar'},
   {id:'view',component:'button',name:'View',label:'Detail',when:{compare:['@selection','exists']},visibleWhen:{compare:['@open','isTrue']}},
 ])
 shell.communication={fields:{
   open:{kind:'state',name:'Open',initial:true,choices:[true,false]},
   selection:{kind:'state',name:'Selection',initial:null,nullable:true,scalar:'text',choices:[]},
   search:{kind:'state',name:'Search',initial:'',scalar:'text',choices:[],exposed:true},
 },provide:{filter:'@search'}}
 shell.bindings={'view.disabled':{source:'@open',map:[{from:true,to:false},{from:false,to:true}]}}
 p.definitions.toolbar=definition('toolbar','Toolbar',[{id:'child',component:'search',name:'Search'}])
 const search=p.definitions.search=definition('search','Search',[{id:'query',component:'input',name:'Filter',label:'Filter'}])
 search.communication={fields:{local:{name:'Query',key:'filter',kind:'context',choices:[],scalar:'text',exposed:true,required:true}}}
 search.bindings={'query.modelValue':{source:'@local',mode:'twoWay'}}
 return p
}
it('forwards typed channels across a layout without intermediate props, preserving caller and null state',()=>{
 const p=unpack(pack(setup()))
 const tree=resolveComponent(p,context,'shell',{shared:{search:'Ab',selection:'A',open:false}})
 expect(tree.issues).toEqual([])
 const node=tree.children.toolbar.children.child.roots[0]
 expect(node.props).toEqual({modelValue:'Ab'})
 expect(node.models?.modelValue).toMatchObject({scope:'shell',field:'search'})
 expect(readModelWrite(node.models!.modelValue,'Next')).toBe('Next')
 expect(tree.roots[1]).toMatchObject({hidden:true,props:{disabled:true}})
 expect(tree.traces['view.disabled'].chain).toContain('@open')
 const second=resolveComponent(p,context,'shell')
 expect(second.roots).toHaveLength(1)
 expect(second.children.toolbar.children.child.roots[0].props.modelValue).toBe('')
 expect(p).toEqual(setup())
})
it('enforces scope, nearest provider, read-only and dependencies on deletion',()=>{
 const p=setup()
 const d=p.definitions.toolbar
 d.communication={fields:{q:{name:'Local',kind:'state',choices:[],scalar:'text',exposed:true,initial:'near'}},provide:{filter:'@q'}}
 const resolve=()=>resolveComponent(p,context,'shell')
 expect(resolve().children.toolbar.children.child.roots[0].props.modelValue).toBe('near')
 expect(()=>editCommunication(d,c=>delete c.fields!.q)).toThrow(/dependent/)
 d.communication.fields!.q.readonly=true
 expect(resolve().issues.map(i=>i.code)).toContain('READ_ONLY_CONTEXT')
 d.communication={isolate:true}
 expect(resolve().issues.map(i=>i.code)).toContain('MISSING_CONTEXT')
})
it('rejects implicit reverse maps, read-only inputs and invalid models',()=>{
 const p=setup()
 p.definitions.search.bindings['query.modelValue'].map=[{from:'a',to:'b'}]
 p.definitions.shell.bindings['view.disabled'].mode='twoWay'
 expect(resolveComponent(p,context,'shell').issues.filter(i=>i.code==='INVALID_TWO_WAY_BINDING')).toHaveLength(2)
})

it('dispatches typed record selections atomically inside one shell, without mutating records or sibling state',()=>{
 const p=setup()
 const d=p.definitions.shell
 const source=Object.freeze([{id:'a',name:'First'},{id:'b',name:'Second'}])
 d.communication!.fields!.record={name:'Record key',kind:'record',key:'id',choices:[],scalar:'text'}
 d.communication!.events={select:{name:'project.select',publishers:['toolbar'],payload:{id:{choices:[],scalar:'text'}},
   subscriptions:[{part:'toolbar',action:{type:'set',target:'selection',value:{source:'$id'}}}]}}
 d.parts[0].interaction={bindings:[{id:'send',modifiers:['stop'],event:'click',action:{type:'emit',target:'select',payload:{id:{source:'@record'}}}}]}
 const resolve=()=>resolveComponent(p,context,'shell',{record:{key:'b',values:source[1]}})
 const tree=resolve()
 expect(tree.issues).toEqual([])
 expect(validateComposition(p,context)).toEqual([])
 const publish=(id:string)=>publishEvent(tree,p.definitions,'shell','toolbar','select',{id:{source:id}})
 const result=publish('@record')
 expect(result.writes).toEqual({shell:{selection:'b'}})
 expect(result.events[0].subscribers).toEqual(['toolbar'])
 expect(resolveComponent(p,context,'shell',{shared:result.writes.shell}).active.view).toBe(true)
 expect(resolve().active.view).toBe(false)
 expect(source.filter(row=>row.name.includes('Sec')).map(row=>row.id)).toEqual(['b'])
 expect(()=>publishEvent(tree,p.definitions,'shell','toolbar','select',{id:42})).toThrow(/PAYLOAD/)
 expect(()=>publishEvent(tree,p.definitions,'shell','view','select',{id:'b'})).toThrow(/SCOPE/)
 expect(()=>stateChanges(tree,p.definitions,'shell',{record:'changed'})).toThrow()
 expect(publishEvent(tree,p.definitions,'shell','toolbar','select',{id:'b'},['toolbar']).events).toEqual([])
})
it('orders subscribers, applies toggles and detects circular dispatch statically and at runtime',()=>{
 const p=setup()
 const d=p.definitions.shell
 d.communication!.events={toggle:{name:'navigation.toggle',publishers:['toolbar','view'],payload:{},
   subscriptions:[{part:'view',action:{type:'toggle',target:'open'}},{part:'toolbar',action:{type:'focus'}}]}}
 const resolve=()=>resolveComponent(p,context,'shell',{shared:{selection:'a'}})
 const transaction=()=>publishEvent(resolve(),p.definitions,'shell','toolbar','toggle')
 expect(transaction()).toMatchObject({writes:{shell:{open:false}},focus:{part:'toolbar'},events:[{subscribers:['view','toolbar']}]})
 d.communication!.events.toggle.subscriptions.push({part:'toolbar',action:{type:'emit',target:'toggle'}})
 expect(resolve().issues.map(i=>i.code)).toContain('EVENT_CYCLE')
 expect(transaction).toThrow(/EVENT_CYCLE/)
})

it('updates only indexed controlled models and keeps independent branches stable while typing',()=>{
 const p=setup()
 const d=p.definitions.search
 d.communication!.fields!.local={kind:'state',name:'Query',initial:'',choices:[],scalar:'text'}
 for(let i=0;i<150;i++)d.parts.push({id:'row'+i,name:'Row '+i,component:'button',label:'Row'})
 const session=componentSession(p,context,'search')
 const initial=session()
 expect(initial.issues).toEqual([])
 const final={shared:{local:'99'}}
 for(let i=0;i<100;i++)expect(session({shared:{local:String(i)}}).roots[150]).toBe(initial.roots[150])
 expect(session(final)).toEqual(resolveComponent(p,context,'search',final))
 expect(initial.roots[0].props.modelValue).toBe('')
})
