import {createApp,h} from 'vue'
import {AlmaThemeProvider,Card,InteractiveCard,Surface,Separator,defineTheme} from '@alma-tokens/ds-vue'
import type {CardTreatment} from '../src/composables/cardSurface'

const theme=defineTheme({name:'Panels',controlSurface:{intents:['action','accent'],separator:'surface'}})
const cases=['standard','elevated','outline','transparent','accent','divider','frostedGlass','liquidGlass','nested','wrapped','local']
function sample(id:string,view:typeof Card|typeof Surface){
  const treatment:CardTreatment=id==='outline'?'outline':id==='transparent'?'transparent':'solid'
  const intent=id==='accent'?'accent':'neutral'
  const props={treatment,intent,material:id.endsWith('Glass')?id:'none',
    style:id==='local'?{'--alma-color-cardsurface-neutral-solid-default-bg':'var(--alma-color-panel-bg)','--alma-color-cardsurface-neutral-solid-default-fg':'var(--alma-color-text-primary-fg)'}:
      id==='elevated'?{boxShadow:'var(--alma-effect-elevation-2)'}:{}}
  const content=()=>[id,id==='divider'?h(Separator):id==='nested'?h(Card,{treatment:'subtle'},()=> 'Inner'):null]
  const panel=()=>h(view,props,content)
  return h('article',{'data-case':id},id==='wrapped'?h(Surface,{treatment:'outline'},panel):panel())
}
createApp({render:()=>h(AlmaThemeProvider,{theme},()=>h('main',[
  ...cases.map(id=>h('section',[sample(id,Card),sample(id,Surface)])),
  h(InteractiveCard,{intent:'accent',material:'frostedGlass'},()=> 'Open'),
  h(InteractiveCard,{disabled:true,href:'/detail'},()=> 'Unavailable'),
]))}).mount('#app')
