/** DTCG 2025.10 is a projection of these contracts. Resource IDs belong to their registries. */
const native = ['color','dimension','number','duration','fontFamily','fontWeight','cubicBezier',
  'strokeStyle','border','gradient','shadow','typography','transition'] as const
export type DtcgType = typeof native[number]
type ValueType = DtcgType | 'boolean' | 'text' | 'resource'
type Policy = 'native' | 'extension' | 'manifest' | 'context'
type TypeOptions = {
  min?: number; max?: number; positive?: boolean; policy?: Policy
  properties?: Readonly<Record<string,string>>
}
const type = (valueType:ValueType,editor:string,options:TypeOptions={}) => Object.freeze({
  valueType, editor, ...options,
  policy: options.policy ?? (native.some(v=>v===valueType)?'native':'extension'),
})
const length = (options:TypeOptions={})=>type('dimension','dimension',options)
const resource = type('resource','resourcePicker',{policy:'manifest'})
export const tokenTypes = Object.freeze({
  boolean:type('boolean','switch'), number:type('number','number'), dimension:length(),
  color:type('color','colorPicker'), duration:type('duration','duration',{min:0}),
  text:type('text','text'), fontFamily:type('fontFamily','fontPicker'), fontWeight:type('fontWeight','weight'),
  cubicBezier:type('cubicBezier','easing'), sizing:length({min:0}), spacing:length(),
  borderWidth:length({min:0}), borderRadius:length({min:0}),
  aspectRatio:type('number','ratio',{positive:true,policy:'extension'}),
  angle:type('number','angle',{policy:'extension'}),
  fontSize:length({positive:true}), letterSpacing:length(), lineHeight:type('number','lineHeight',{positive:true,policy:'context'}),
  textCase:type('text','select'), textDecoration:type('text','select'),
  opacity:type('number','opacity',{min:0,max:1}), strokeStyle:type('strokeStyle','strokeStyle'),
  borderPattern:type('text','select'),
  border:type('border','border',{properties:{color:'color',width:'borderWidth',style:'strokeStyle'}}),
  gradient:type('gradient','gradient',{properties:{color:'color',position:'opacity'}}),
  shadow:type('shadow','shadow',{properties:{color:'color',offsetX:'dimension',offsetY:'dimension',blur:'blur',spread:'dimension'}}),
  typography:type('typography','typography',{properties:{fontFamily:'fontFamily',fontSize:'fontSize',fontWeight:'fontWeight',letterSpacing:'letterSpacing',lineHeight:'lineHeight'}}),
  transition:type('transition','transition',{properties:{duration:'duration',delay:'duration',timingFunction:'cubicBezier'}}),
  assetReference:resource,materialReference:resource,effectReference:resource,shapeReference:resource,
  shaderReference:resource,motionReference:resource,vectorReference:resource,
  blur:length({min:0}), elevation:length(),zIndex:type('number','integer'),breakpoint:length({min:0}),container:length({min:0}),
})
export type TokenTypeId=keyof typeof tokenTypes
export function dtcgMapping(id:TokenTypeId,value?:unknown):DtcgType | undefined {
  if(id==='lineHeight')return typeof value==='number'?'number':record(value)&&'unit' in value?'dimension':undefined
  const spec=tokenTypes[id]
  return spec.policy==='native'?spec.valueType as DtcgType:undefined
}
export interface TypeContext {
  units?:readonly string[]
  negativeSpacing?:boolean
  platform?:string
  resourceAvailable?:(id:string,type:TokenTypeId,platform?:string)=>boolean
}
export interface ReferenceType {
  type:TokenTypeId
  owner:string
  profile?:string
  unit?:string
  allowedOwners?:readonly string[]
}
export function compatibleReference(target:ReferenceType,source:ReferenceType,context:TypeContext={}) {
  if(target.allowedOwners&&!target.allowedOwners.includes(source.owner))return false
  if(target.profile&&source.profile&&target.profile!==source.profile)return false
  if(source.unit && (target.unit && source.unit!==target.unit || context.units&&!context.units.includes(source.unit)))return false
  if(target.type===source.type)return true
  if(target.type==='lineHeight' && source.type==='dimension')return true
  return tokenTypes[target.type].valueType===source.type
}
const record=(v:unknown):v is Record<string,unknown>=>!!v && typeof v==='object'&&!Array.isArray(v)
const numeric=(v:unknown):v is number=>typeof v==='number'&&Number.isFinite(v)
const text=(v:unknown)=>typeof v==='string'&&!!v.trim()
/** Validate resolved values. The existing reference graph owns traversal and cycle diagnostics. */
export function validTokenValue(id:TokenTypeId,value:unknown,ctx:TypeContext={}):boolean {
  const spec=tokenTypes[id]
  const kind=id==='lineHeight'&&record(value)?'dimension':spec.valueType
  const range=(n:unknown)=>numeric(n) && (!spec.positive||n>0) && (spec.min===undefined||n>=spec.min) &&
    (spec.max===undefined||n<=spec.max) && (id!=='spacing'||ctx.negativeSpacing!==false||n>=0)
  switch(kind){
    case 'boolean':return typeof value==='boolean'
    case 'number':return range(value)&&(id!=='zIndex'||Number.isInteger(value))
    case 'dimension':case 'duration':
      return record(value)&&range(value.value)&&typeof value.unit==='string'&&
        (kind==='duration'?['s','ms']:ctx.units??['px','rem']).includes(value.unit)
    case 'text':return typeof value==='string'
    case 'fontFamily':return Array.isArray(value)?value.length>0&&value.every(text):text(value)
    case 'fontWeight':return numeric(value)?value>=1&&value<=1000:text(value)
    case 'color':return record(value)&&text(value.colorSpace)&&Array.isArray(value.components)&&
      value.components.length>=3&&value.components.every(c=>numeric(c)||c==='none')&&
      (value.alpha===undefined||validTokenValue('opacity',value.alpha))
    case 'cubicBezier':return Array.isArray(value)&&value.length===4&&value.every(numeric)&&[value[0],value[2]].every(x=>x>=0&&x<=1)
    case 'resource':return typeof value==='string'&&!!ctx.resourceAvailable?.(value,id,ctx.platform)
    case 'strokeStyle':return text(value)||record(value)&&Array.isArray(value.dashArray)&&
      value.dashArray.every(v=>validTokenValue('dimension',v,ctx))&&['round','butt','square'].includes(String(value.lineCap))
    default:{
      const valid=(row:unknown)=>record(row)&&Object.entries(spec.properties!).every(([key,type])=>
        Object.hasOwn(row,key)&&validTokenValue(type as TokenTypeId,row[key],ctx))
      if(kind==='gradient'||kind==='shadow'&&Array.isArray(value))return Array.isArray(value)&&value.length>0&&value.every(valid)
      return valid(value)
    }
  }
}
