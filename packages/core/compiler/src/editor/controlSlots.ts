export const inputRoot='theme/default/control/input/'
export const controlRoot='theme/default/control/button/'
export {LEGACY_COLOR_TREATMENTS as treatments} from '@alma-tokens/tokens/recipe-facets'

/** Internal controls bind to their actual slots, independently of public intent selection. */
export function internalSlot(component:string, treatment:string, state:string, channel:string) {
  const part=channel==='foreground'?'value':'container'
  if (component==='input')return inputRoot+'treatment/'+treatment+'/'+part+'/state/'+state+'/'+channel
  if (component==='button')return controlRoot+'trigger/treatment/'+treatment+'/state/'+state+'/'+channel
  throw Error('Unknown internal slot owner '+component)
}
