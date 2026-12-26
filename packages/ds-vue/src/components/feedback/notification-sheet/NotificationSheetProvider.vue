<script setup lang="ts">
import { ark } from '@ark-ui/vue/factory'
import { dsPrefix } from '@alma-tokens/tokens/prefix'
</script>

<template>
  <ark.div :class="`${dsPrefix}-notification-provider`">
    <slot />
    <div v-if="$slots.notifications" :class="`${dsPrefix}-notification-provider__layer`">
      <slot name="notifications" />
    </div>
  </ark.div>
</template>

<style src="../../../styles/recipes/notificationSheetProvider.scss" lang="scss" scoped />
