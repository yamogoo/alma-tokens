export const inputRoot='theme/default/control/input/'
export const controlRoot='theme/default/control/button/'
export const treatments=['solid','subtle','transparent'] as const

/** Internal controls bind to their actual slots, independently of public intent selection. */
export function internalSlot(component:string, treatment:string, state:string, channel:string) {
  const part=channel==='foreground'?'value':'container'
  if (component==='input')return inputRoot+'treatment/'+treatment+'/'+part+'/state/'+state+'/'+channel
  if (component==='button')return controlRoot+'trigger/treatment/'+treatment+'/state/'+state+'/'+channel
  throw Error('Unknown internal slot owner '+component)
}
