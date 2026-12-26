import {createApp,defineComponent,h,ref} from 'vue'
import {AlmaThemeProvider,Card,InteractiveCard,Separator,defineTheme} from '@alma-tokens/ds-vue'
const contextual=defineTheme({name:'Context',controlSurface:{intents:['action','accent'],separator:'surface'}})
const separator=(id:string)=>h(Separator,{id})
const pressed=ref(false)
const Example=defineComponent({
  setup(){
    return ()=>h(AlmaThemeProvider,{theme:contextual},()=>[
      h('div',{style:{'--alma-color-card-neutral-solid-border-separator':'red'}},[separator('missing')]),
      h(Card,{treatment:'solid'},()=>[
        separator('outer'),
        h(InteractiveCard,{intent:'accent',treatment:'outline',state:pressed.value?'pressed':'default',onClick:()=>pressed.value=!pressed.value},()=>separator('inner')),
        h(AlmaThemeProvider,{theme:contextual},()=>separator('nested')),
        separator('sibling')
      ])
    ])
  }
})
createApp({render:()=>h('main',[h(Card,{},()=>separator('semantic')),h(Example)])}).mount('#app')
