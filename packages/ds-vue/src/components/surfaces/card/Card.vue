<script setup lang="ts">
import { ark } from '@ark-ui/vue/factory'
import { dsPrefix } from '@alma-tokens/tokens/prefix'

import Surface from '../surface/Surface.vue'
defineOptions({ name: 'Card' })
defineProps<{treatment?:'solid'|'subtle'|'outline';material?:string}>()
defineSlots<{ default(): unknown }>()
</script>
<template>
  <Surface v-if="treatment || material" data-slot="card" :treatment="treatment" :material="material"><slot /></Surface>
  <ark.div v-else data-slot="card" :class="`${dsPrefix}-card`"><slot /></ark.div>
</template>
