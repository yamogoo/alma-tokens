import {createApp,h} from 'vue'
import {AlmaThemeProvider,Button,IconButton,Input,Card,InteractiveCard,Toggle,defineTheme} from '@alma-tokens/ds-vue'
import {COLOR_TREATMENTS} from '@alma-tokens/tokens/recipe-facets'
const theme=defineTheme({name:'Outline',controlSurface:{intents:['action','accent','danger','success','warning'],prominence:false}})
createApp({render:()=>h(AlmaThemeProvider,{theme},()=>h('main',[
  ...COLOR_TREATMENTS.map(treatment=>h('section',{'data-example':treatment},[
    h(Button,{intent:'accent',treatment},()=> 'Save'),
    h(IconButton,{intent:'accent',treatment,'aria-label':'Add'},()=>'+'),
    h(Input,{treatment,modelValue:'Field','aria-label':'Field'}),
    h(Input,{intent:'accent',treatment,modelValue:'Field','aria-label':'Accent field'}),
    h(Toggle,{intent:'accent',treatment,pressed:true},()=> 'Toggle')
  ])),
  ...(['hover','focused','pressed','disabled','selected'] as const).map(state=>h(Button,{intent:'accent',state,treatment:'outline'},()=>state)),
  ...['none','frostedGlass'].map(material=>h(Card,{treatment:'outline',material},()=> 'Card')),
  h(InteractiveCard,{treatment:'outline'},()=> 'Open'),
]))}).mount('#app')
