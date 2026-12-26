import {createApp,h} from 'vue'
import {AlmaThemeProvider,Button,Input,Text,defineTheme} from '@alma-tokens/ds-vue'
import {createTypographyConfig,generateTypography,type SemanticTypographyId} from '@alma-tokens/typography'
const theme=defineTheme({name:'Type',font:{semanticScale:1}})
const rows=generateTypography(createTypographyConfig('alma',{semanticScale:1}))
createApp({render:()=>h(AlmaThemeProvider,{theme},()=>h('main',[
 ...rows.map(({id,fontSize,lineHeight})=>h('div',{'data-fs':fontSize,'data-lh':lineHeight},
   h(Text,{variant:id as SemanticTypographyId},()=>id==='body-md'?'Читаемый текст. Readable text. '.repeat(6):'Alma'))),
 h(Button,{},()=> 'Save'),h(Input,{modelValue:'Field','aria-label':'Field'}),
 ...(['label-md','caption-sm'] as const).map(variant=>h(Text,{variant,'data-old':variant},()=> 'Legacy'))
]))}).mount('#app')
