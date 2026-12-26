<script setup lang="ts">
import { ark } from '@ark-ui/vue/factory'
import { dsPrefix } from '@alma-tokens/tokens/prefix'

import {legacyTypographyBindings,type SemanticTypographyId} from '@alma-tokens/typography'
import {useAlmaTheme} from '../../../composables/useAlmaTheme'
import { computed, type CSSProperties } from 'vue'
export type TextRole='body'|'caption'|'code'|'display'|'heading'|'label'|'subhead'|'title'
export type TextSize='sm'|'md'|'lg'
export type TextVariant=SemanticTypographyId | `${Exclude<TextRole,'subhead'>}-${TextSize}` | 'subhead-sm'
export type TextColor = 'primary' | 'secondary' | 'tertiary' | 'accent' | 'error' | 'success' | 'warning' | 'info' | 'inverse'
const props=withDefaults(defineProps<{as?:string;disabled?:boolean;color?:TextColor;variant?:TextVariant}>(),{as:'span',variant:'body-md'})
const {theme}=useAlmaTheme()
const typographyVariant=computed(()=>{
  const id=props.variant
  if(theme.value.overrides.font?.semanticScale===1)return legacyTypographyBindings[id]??id
  if(['subhead','subhead-lg','subhead-md'].includes(id))return 'subhead-sm'
  return id==='caption'?'caption-md':id
})
const style=computed<CSSProperties>(()=>Object.fromEntries(['font-family','font-size','font-weight','line-height','letter-spacing'].map(key=>[key,`var(--${dsPrefix}-typography-${typographyVariant.value}-${key.replaceAll('-', '')})`])))
</script>
<template><component :is="ark[as as keyof typeof ark]" :class="`${dsPrefix}-text`" :data-disabled="disabled" :data-color="color" :style="style"><slot/></component></template>

<style src="../../../styles/recipes/text.scss" lang="scss" scoped />
