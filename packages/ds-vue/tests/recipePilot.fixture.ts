import {createApp,h} from 'vue'
import {Button,Input,Select,Sidebar} from '@alma-tokens/ds-vue'
const items=[{value:'a',label:'Alpha'},{value:'b',label:'Beta'}]
createApp({
  render:()=>h('main',[
    h(Button,{size:'md'},()=> 'Button'),
    h(Input,{modelValue:'Text','aria-label':'Text'}),
    ...(['large','system','full','harmonic'] as const).map(radiusStrategy=>
      h(Select,{radiusStrategy,items,modelValue:'a',label:radiusStrategy})),
    h(Select,{items,modelValue:'',label:'Empty'}),
    h(Select,{items,modelValue:'a',disabled:true,label:'Disabled'}),
    h(Sidebar,{divider:true},{default:()=> 'Main',bottom:()=> 'Footer'}),
  ])
}).mount('#app')
