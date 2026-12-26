<script setup lang="ts">
import { ark } from '@ark-ui/vue/factory'
import { dsPrefix } from '@alma-tokens/tokens/prefix'

import { useAlmaTheme } from '../../../composables/useAlmaTheme'
import { useSurfaceSeparator } from '../../../composables/surfaceBorder'
import type { ButtonIntent } from '../../../contracts/button'

const {theme}=useAlmaTheme()
const separator=useSurfaceSeparator(()=>theme.value.overrides.controlSurface?.separator)
withDefaults(defineProps<{
  orientation?: 'horizontal' | 'vertical'
  intent?: ButtonIntent
}>(), {
  orientation: 'horizontal',
})
</script>
<template><ark.div :class="`${dsPrefix}-separator`" :style="!intent && separator ? {backgroundColor:separator} : undefined" role="separator" :aria-orientation="orientation" :data-intent="intent" /></template>
