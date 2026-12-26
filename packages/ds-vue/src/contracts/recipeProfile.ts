import {logicalPadding,selectTrigger,type SlotStyles} from '@alma-tokens/tokens/recipe-styles'

/** Existing standalone profile bindings. Ink stays private to the profile:
 * control-input-border reads ink.200 in light and its authored alpha in dark. */
export const selectTriggerOverrides:SlotStyles[string]={
  background:{token:'theme/vue/control/input/background'},
  borderStyle:'solid',borderWidth:{token:'strokeWidth/2'},
  borderColor:{token:'theme/vue/control/input/border'},
  paddingInlineStart:{token:'spacing/control'},
  borderRadius:{token:'radius/control'},
  fontWeight:{token:'typography/body-md',field:'fontWeight'},
}
export function vueSelectTrigger() {
  const {base,md}=selectTrigger()
  return {...base,...logicalPadding(md),...selectTriggerOverrides}
}
