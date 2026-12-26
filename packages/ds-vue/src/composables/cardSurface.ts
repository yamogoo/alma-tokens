import {dsPrefix} from '@alma-tokens/tokens/prefix'
import {computed} from 'vue'
import {useAlmaTheme} from './useAlmaTheme'

export type CardTreatment='solid'|'subtle'|'outline'|'transparent'

/** CSS consumes the compiler's resolved channels. Material and geometry stay independent. */
export function useCardSurface(props:{intent?:string;treatment?:CardTreatment},interactive=false){
  const {theme}=useAlmaTheme()
  return computed(()=>{
    if(!theme.value.overrides.controlSurface&&(!props.intent||interactive)&&props.treatment!=='transparent')return
    const intent=props.intent??'neutral',treatment=props.treatment??'solid'
    if(!/^[a-z][a-z0-9-]*$/.test(intent)||theme.value.overrides.cardSurface&&!theme.value.overrides.cardSurface.intents.includes(intent))throw Error('Invalid CardSurface Intent')
    const result:Record<string,string>={}
    for(const state of interactive?['default','hover','pressed','focused','selected','disabled']:['default']){
      const root='--'+dsPrefix+'-color-cardsurface-'+intent+'-'+treatment+'-'+state+'-'
      const legacy='--'+dsPrefix+'-color-card-'+intent+'-'+treatment+'-'
      const color=(suffix:string,fallback:string)=>'var('+root+suffix+', var('+legacy+suffix+', '+fallback+'))'
      const key='--_card-'+state+'-'
      result[key+'bg']='var('+root+'bg-paint-color, '+color('bg','transparent')+')'
      result[key+'fg']=color('fg','inherit')
      result[key+'border']=color('border','transparent')
      for(const part of ['image','size','position','repeat','paint-opacity'])
        result[key+part]='var('+root+'bg-'+part+', '+(part==='image'?'none':part==='paint-opacity'?'1':'initial')+')'
    }
    return result
  })
}
