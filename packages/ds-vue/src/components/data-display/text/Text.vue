<script setup lang="ts">
import { ark } from '@ark-ui/vue/factory'
import { dsPrefix } from '@alma-tokens/tokens/prefix'

import { computed, type CSSProperties } from 'vue'
export type TextRole='body'|'caption'|'code'|'display'|'heading'|'label'|'subhead'|'title'
export type TextSize='sm'|'md'|'lg'
export type TextVariant=`${Exclude<TextRole,'subhead'>}-${TextSize}` | 'subhead-sm'
export type TextColor = 'primary' | 'secondary' | 'tertiary' | 'accent' | 'error' | 'success' | 'warning' | 'info' | 'inverse'
const props=withDefaults(defineProps<{as?:string;disabled?:boolean;color?:TextColor;variant?:TextVariant}>(),{as:'span',variant:'body-md'})
// Older JavaScript callers fall back to the remaining small Subhead style.
const typographyVariant=computed(()=>['subhead-lg','subhead-md'].includes(String(props.variant))?'subhead-sm':props.variant)
const style=computed<CSSProperties>(()=>Object.fromEntries(['font-family','font-size','font-weight','line-height','letter-spacing'].map(key=>[key,`var(--${dsPrefix}-typography-${typographyVariant.value}-${key.replaceAll('-', '')})`])))
</script>
<template><component :is="ark[as as keyof typeof ark]" :class="`${dsPrefix}-text`" :data-disabled="disabled" :data-color="color" :style="style"><slot/></component></template>

<style src="../../../styles/recipes/text.scss" lang="scss" scoped />
