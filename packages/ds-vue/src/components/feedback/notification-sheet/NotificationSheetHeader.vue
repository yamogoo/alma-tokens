<script setup lang="ts">
import { ark } from '@ark-ui/vue/factory'
import { dsPrefix } from '@alma-tokens/tokens/prefix'

import { inject } from 'vue'
import IconButton from '../../actions/icon-button/IconButton.vue'
import Text from '../../data-display/text/Text.vue'
import { closeNotificationSheet } from './notificationSheet'

withDefaults(defineProps<{ title?: string; subtitle?: string; closable?: boolean; closeLabel?: string; divider?: boolean }>(), {
  closable: true,
  closeLabel: 'Close notification',
})
const emit = defineEmits<{ close: [] }>()
const closeSheet = inject(closeNotificationSheet, undefined)
function close() {
  closeSheet?.()
  emit('close')
}
</script>

<template>
  <ark.header :class="`${dsPrefix}-notification-header`" :data-divider="divider">
    <slot name="leading" />
    <div :class="`${dsPrefix}-notification-header__title`">
      <Text v-if="title" as="h3" variant="title-sm">{{ title }}</Text>
      <Text v-if="subtitle" variant="body-sm">{{ subtitle }}</Text>
    </div>
    <slot name="actions" />
    <IconButton v-if="closable" name="close-small" size="sm" :label="closeLabel" @click="close" />
  </ark.header>
</template>

<style src="../../../styles/recipes/notificationSheetHeader.scss" lang="scss" scoped />
