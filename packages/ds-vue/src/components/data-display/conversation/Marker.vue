<script setup lang="ts">
import { ark } from '@ark-ui/vue/factory'
import { dsPrefix } from '@alma-tokens/tokens/prefix'

import Text from '../text/Text.vue'
withDefaults(defineProps<{ treatment?: 'plain' | 'subtle' | 'separator' }>(), { treatment: 'separator' })
</script>

<template>
  <ark.div :class="`${dsPrefix}-marker`" :data-treatment="treatment"><Text variant="body-md" color="secondary"><slot /></Text></ark.div>
</template>

<style src="../../../styles/recipes/marker.scss" lang="scss" scoped />
