<script setup lang="ts">
import { ark } from '@ark-ui/vue/factory'
import { dsPrefix } from '@alma-tokens/tokens/prefix'

import { computed } from 'vue'
const props = withDefaults(defineProps<{ ratio?: number }>(), { ratio: 1 })
const ratio = computed(() => Number.isFinite(props.ratio) && props.ratio > 0 ? props.ratio : 1)
</script>

<template><ark.div :class="`${dsPrefix}-aspect-ratio`" :style="{ aspectRatio: ratio }"><slot /></ark.div></template>

<style src="../../../styles/recipes/aspectRatio.scss" lang="scss" scoped />
