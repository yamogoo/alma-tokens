import type {ResolvedAlias,ThemeBuilderConfig,ThemeMode} from './domain'
import {borderPattern,borderPath,borderContracts,type BorderDerivation} from './borderPattern'
import {shiftSurfaceTone} from './surfaceModel'
import {createContrastEvaluator,contrastRegistry,luminance,over,parse,type ContrastGraph} from './contrast'
import {resolveSemanticIdentity,semanticAxes} from '../semanticPath'

const owner=/^theme\/default\/(?:archetypes\/(?:card|cardSurface|controlSurface)|control\/(?:button\/controlSurface|input))\//
/** Run once after appearance, local bindings and contrast adjustments have settled. */
export function deriveBorderChannels(config:ThemeBuilderConfig,graph:ContrastGraph) {
  const revision=config.themes.revision
  if(!revision)return graph.theme
  const pattern=borderPattern(revision.borderPattern)
  const contracts=borderContracts(revision)
  const byId=new Map(graph.theme.map(t=>[t.exportId??t.id,t]))
  const palette=new Map(graph.colors.map(t=>[t.name,t]))
  const scales=new Map<string,typeof graph.colors>()
  for(const tone of palette.values()){
    const family=tone.name.slice(0,tone.name.lastIndexOf('/'))
    if(!scales.has(family))scales.set(family,[])
    scales.get(family)!.push(tone)
  }
  const context=contrastRegistry(graph.theme,config.themes.contrast)
  const measure=createContrastEvaluator(graph,context)
  const result=[...graph.theme]
  for(const [source,base] of byId){
    if(!source.endsWith('/border')||!owner.test(source)||base.extension)continue
    const background=source.replace(/border$/,'background')
    if(!byId.has(background))continue
    const children=pattern.map(spec=>{
      const id=borderPath(source,spec.channel)
      if(byId.has(id))throw Error('Derived border collision '+id)
      const field=source.startsWith('theme/default/control/input/')
      const selected=field?[contracts.input.selected]:source.startsWith('theme/default/control/button/')?
        [contracts.button.selected]:[contracts.button.selected,contracts.input.selected]
      const required=spec.channel!=='separator'&&selected.includes(spec.channel)&&(field||semanticAxes(source).treatment==='outline'||contracts.input.selected===spec.channel)
      const borderDerivation:BorderDerivation={source,...spec,modes:{},...(required?{required}: {})}
      const token:ResolvedAlias={id,exportId:id,canonicalIdentity:id,semantic:resolveSemanticIdentity(id),
        semanticAxes:semanticAxes(id),label:base.label+' / '+spec.channel,borderDerivation,
        light:source,dark:source,lightOrigin:'inherited',darkOrigin:'inherited'}
      result.push(token)
      return {token,borderDerivation}
    })
    for(const mode of ['light','dark'] as const){
      let current:ResolvedAlias|undefined=base
      const seen=new Set<string>(),opacity:string[]=[]
      let from=source
      while(current){
        if(seen.has(current.id))throw Error('Circular border reference '+source)
        seen.add(current.id)
        const value=current[`${mode}ColorValue`]
        const ref=value?.opacityRef??current[`${mode}OpacityRef`]??current[`${mode}AlphaRef`]
        if(ref)opacity.push(ref)
        from=value?.colorRef??current[mode]
        current=byId.get(from)
      }
      const tone=palette.get(from),opacityRef=opacity[0]
      const bg=measure.surface(background,mode,context.backdrops[background]??'theme/default/archetypes/page/background')
      const ink=measure.color(source,mode)
      const scale=tone?scales.get(from.slice(0,from.lastIndexOf('/')))!.filter(c=>!c.supplemental||c.name===from):[]
      const contrast=(ref:string)=>{
        const color=parse(palette.get(ref)?.hex??'')
        if(!color||!bg||!ink)return
        const a=luminance(over({...color,a:ink.a},bg)),b=luminance(bg)
        return (Math.max(a,b)+.05)/(Math.min(a,b)+.05)
      }
      const direction=bg&&ink&&luminance(ink)!==luminance(bg)?(luminance(ink)<luminance(bg)?1:-1):mode==='light'?1:-1
      let prior=1
      for(const {token,borderDerivation:info} of children){
        const shift=info.shift
        const reason=!tone?'Missing tone reference':opacity.length>1?'Multiple opacity factors':!bg||!ink?'Unresolved backdrop or opacity':undefined
        if(reason){
          info.modes[mode]={from,to:source,opacityRef,status:'unresolved',reason}
          token[`${mode}Hex`]=base[`${mode}Hex`]
          continue
        }
        // Stop at the contrast minimum instead of crossing the background.
        let to=from,status:'boundary'|'derived'|'inherited'='inherited'
        for(let i=0;i<Math.abs(shift);i++){
          const step=shiftSurfaceTone(scale,to,Math.sign(shift)*direction,'light')
          const before=contrast(to),after=contrast(step.reference)
          if(step.status==='boundary'||before===undefined||after===undefined||(after-before)*shift<0){
            status='boundary'
            break
          }
          to=step.reference
          status='derived'
        }
        const ratio=contrast(to)
        if(info.channel!=='separator'&&ratio!==undefined){
          if(ratio<prior)info.orderWarning=true
          prior=ratio
        }
        info.modes[mode]={from,to,opacityRef,status}
        token[mode]=to
        token[`${mode}Hex`]=palette.get(to)?.hex
        token[`${mode}Alpha`]=base[`${mode}Alpha`]
        if(opacityRef){
          token[`${mode}OpacityRef`]=opacityRef
          token[`${mode}ColorValue`]={colorRef:to,opacityRef}
        }
      }
    }
  }
  return result
}
