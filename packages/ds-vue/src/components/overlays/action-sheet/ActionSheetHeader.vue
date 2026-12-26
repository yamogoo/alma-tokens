<script setup lang="ts">
import { ark } from '@ark-ui/vue/factory'
import { dsPrefix } from '@alma-tokens/tokens/prefix'

import IconButton from '../../actions/icon-button/IconButton.vue'
import Text from '../../data-display/text/Text.vue'

withDefaults(defineProps<{ title?: string; subtitle?: string; closable?: boolean; closeLabel?: string; divider?: boolean }>(), {
  closable: true,
  closeLabel: 'Close panel',
})
defineEmits<{ close: [] }>()
</script>

<template>
  <ark.header :class="`${dsPrefix}-action-sheet__header`" :data-divider="divider">
    <div :class="`${dsPrefix}-action-sheet__heading`">
      <slot name="title"><Text v-if="title" as="h2" :class="`${dsPrefix}-action-sheet__title`" variant="title-sm">{{ title }}</Text></slot>
      <Text v-if="subtitle" variant="body-sm">{{ subtitle }}</Text>
    </div>
    <slot name="actions" />
    <slot name="close">
      <IconButton v-if="closable" name="close" :label="closeLabel" @click="$emit('close')" />
    </slot>
  </ark.header>
</template>

<style src="../../../styles/recipes/actionSheetHeader.scss" lang="scss" scoped />
