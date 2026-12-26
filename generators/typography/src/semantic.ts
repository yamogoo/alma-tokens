import type {TypographyConfig,TypographyRow} from '../../types.js'

/** Scale 1 is a profile-independent inventory. The original generator remains available on old pins. */
export const typographyRoles={
 display:{purpose:'Brand expression',sizes:['lg','sm'],uses:'Heroes, onboarding, featured numbers',avoid:'Routine headings',platform:'Check wrapping at narrow widths',related:['heading']},
 heading:{purpose:'Document hierarchy',sizes:['lg','md'],uses:'Pages and major content sections',avoid:'Naming widgets',platform:'Retain hierarchy at larger text settings',related:['title','display']},
 title:{purpose:'Name an interface object',sizes:['lg','sm'],uses:'Cards, dialogs, panels and workspaces',avoid:'Document structure',platform:'Allow wrapping in compact panels',related:['heading','label']},
 subhead:{purpose:'Categorize a group',sizes:[],uses:'Eyebrows, inspector categories',avoid:'Long sentences',platform:'Do not force case on localized text',related:['title','caption']},
 body:{purpose:'Reading and instructions',sizes:['lg','md','sm'],uses:'Messages, descriptions and paragraphs',avoid:'Decorative headings',platform:'Increase for viewing distance',related:['caption','label']},
 label:{purpose:'Identify an action or field',sizes:['lg','sm'],uses:'Controls, navigation and menu items',avoid:'Long passages',platform:'Check line height against target geometry',related:['body','title']},
 caption:{purpose:'Supplementary information',sizes:[],uses:'Timestamps, metadata and footnotes',avoid:'Critical instructions',platform:'Enlarge on touch and HMI displays',related:['body','subhead']},
 code:{purpose:'Technical content',sizes:['md','sm'],uses:'Identifiers, code and console output',avoid:'General prose',platform:'Use a monospace family and preserve alignment',related:['body']}
} as const

export const legacyTypographyBindings:Readonly<Record<string,string>>={
 'display-md':'display-sm','heading-sm':'heading-md','title-md':'title-lg',
 'subhead-sm':'subhead','subhead-md':'subhead','subhead-lg':'subhead',
 'caption-sm':'caption','caption-md':'caption','caption-lg':'caption','label-md':'label-lg','code-lg':'code-md'
}

// Web/Desktop metrics, optional MD3 and Apple metric sources, tracking in em.
const metrics=[
 ['display-lg',56,64,'bold',-.02,'display-lg','largeTitle'],
 ['display-sm',38,46,'bold',-.02,'display-sm','title'],
 ['heading-lg',48,58,'bold',-.02,'heading-lg','largeTitle'],
 ['heading-md',38,46,'bold',-.02,'heading-md','title'],
 ['title-lg',30,40,'regular',0,'title-lg','title2'],
 ['title-sm',23,30,'regular',0,'title-sm','title3'],
 ['subhead',12,16,'medium',.16,'',''],
 ['body-lg',18,26,'regular',0,'body-lg','body'],
 ['body-md',16,24,'regular',0,'body-md','body'],
 ['body-sm',14,20,'regular',0,'body-sm','footnote'],
 ['label-lg',14,20,'medium',0,'label-lg','headline'],
 ['label-sm',12,16,'medium',0,'label-sm','subheadline'],
 ['caption',11,16,'regular',0,'','caption'],
 ['code-md',14,20,'regular',0,'',''],
 ['code-sm',12,16,'regular',0,'','']
] as const
export type SemanticTypographyId=typeof metrics[number][0]

export function isSemanticTypographyId(id:string):id is SemanticTypographyId {
 return metrics.some(([key])=>key===id)
}

export function semanticMetrics(c:TypographyConfig,profile:TypographyRow[]):TypographyRow[]{
 const values=new Map(profile.map(row=>[row.id,row]))
 const ratio=c.scale/(c.presetId==="modern-ide"?1.3:1.25)
 const floor=c.readingProfile==='hmi'?16:c.readingProfile==='touch'||c.model==='apple-hig'||c.model==='material3'?12:0
 for(const key of Object.keys(c.calibration??{}))
   if(!isSemanticTypographyId(key))throw Error('Unknown semantic typography calibration '+key)
 return metrics.map(([id,px,leading,weight,em,material,apple])=>{
   const [role,size='semantic']=id.split('-')
   const source=values.get(c.model==='material3'?material:c.model==='apple-hig'?apple:'')
   const family=role==='code'?c.monoFont:role==='display'?c.displayFont:role==='heading'?c.headingFont??c.sansFont:c.sansFont
   const scale=c.baseSize/16*(source?1:ratio**(Math.log(px/16)/Math.log(1.25)))
   const fontSize=Math.max(floor,Math.round((source?.fontSize??px)*scale))
   const actualSize=c.calibration?.[id]?.fontSize??fontSize
   const natural=Math.max(actualSize+2,Math.round((source?.lineHeight??leading)*scale))
   const grid=c.lineHeightMode==='grid-8'?8:c.lineHeightMode==='grid-4'&&scale!==1?4:1
   const lineHeight=Math.ceil(natural/grid)*grid
   const fontWeight=source?.fontWeight??c.weights[weight]??(weight==='bold'?700:weight==='medium'?500:400)
   const tracking=source?source.letterSpacing/source.fontSize:em
   return {id,role,size,fontFamily:family,fontSize,lineHeight,fontWeight,weightAlias:source?.weightAlias??'weight/'+weight,
     letterSpacing:Number((tracking*actualSize).toFixed(6)),textTransform:'none',textDecoration:'none'}
 })
}
