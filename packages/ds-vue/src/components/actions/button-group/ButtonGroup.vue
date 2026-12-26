<script setup lang="ts">
import { ark } from '@ark-ui/vue/factory'
import { dsPrefix } from '@alma-tokens/tokens/prefix'

withDefaults(defineProps<{ label: string; orientation?: 'horizontal' | 'vertical' }>(), { orientation: 'horizontal' })
</script>

<template><ark.div :class="`${dsPrefix}-button-group`" role="group" :aria-label="label" :data-orientation="orientation"><slot /></ark.div></template>

<style src="../../../styles/recipes/buttonGroup.scss" lang="scss" scoped />
