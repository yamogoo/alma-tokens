import { createApp, h } from 'vue'
import { AlmaThemeProvider, defaultTheme, defineTheme, Input, SearchInput } from '@alma-tokens/ds-vue'

const current = defineTheme({ name:'Field', base:defaultTheme,
  controlSurface:{intents:['accent','action','danger','success','warning']} })
const migrated = defineTheme({ name:'Migrated', base:defaultTheme,
  controlSurface:{intents:['accent','action','danger','success','warning','neutral']} })
const examples = [
  {}, { intent:'primary' }, { intent:'plain',treatment:'transparent' }, { treatment:'subtle' },
  { intent:'accent' }, { invalid:true }, { success:true }, { warning:true }, { disabled:true },
] as const
createApp({
  render:()=> (['light','dark'] as const).flatMap(mode=>[defaultTheme,current,migrated].map((theme,index)=>
    h(AlmaThemeProvider,{mode,theme,id:mode+index},()=>[
      ...examples.map((props,i)=>h(Input,{...props,'aria-label':'Field '+i,modelValue:'Text'})),
      h(SearchInput,{'aria-label':'Search'}),
    ]))),
}).mount('#app')
