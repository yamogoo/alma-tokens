import type {ThemeBuilderConfig} from './domain'
import {internalSlot} from './controlSlots'
import {surfaceOpacityRoleId,TOKEN_INTERACTION_STATES} from './tokenArchitecture'

/** Seed independent references on the owned revision only. Subsequent edits survive reload. */
export function ensureOutline(config:ThemeBuilderConfig){
  if(!config.themes.revision)return
  const opacity=new Map(config.opacity.map(row=>[row.id,row.reference]))
  const bindings=(config.themes.default??={}).bindings??=[]
  const inputs=new Map(bindings.map(row=>[row.id,row]))
  for(const state of TOKEN_INTERACTION_STATES)for(const channel of ['background','foreground','border','root']){
    const id=surfaceOpacityRoleId('outline',state,channel)
    const source=channel==='background'?'transparent':'solid'
    if(!opacity.has(id)){
      const reference=opacity.get(surfaceOpacityRoleId(source,state,channel))
      if(!reference)throw Error('Missing opacity source for '+id)
      config.opacity.push({id,reference:channel==='background'&&state==='default'?'opacity/0':reference})
    }
    if(channel==='root'||state==='selected'||!config.themes.states.includes(state))continue
    const slot=internalSlot('input','outline',state,channel)
    if(inputs.has(slot))continue
    // Reuse the field's role bindings, even when neutral is absent from the public intent domain.
    const row=inputs.get(internalSlot('input',channel==='border'?'solid':'subtle',state,channel))
    // Headless palette-only configurations have no converted field recipe.
    if(!row && !config.themes.revision.convertedSlots)continue
    if(!row)throw Error('Explicit Input role required for '+slot)
    bindings.push({id:slot,label:slot.replaceAll('/','.'),light:row.light,dark:row.dark,lightOpacityRef:id,darkOpacityRef:id})
  }
}
