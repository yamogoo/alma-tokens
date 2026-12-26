<script setup lang="ts">
import { ark } from '@ark-ui/vue/factory'
import { dsPrefix } from '@alma-tokens/tokens/prefix'

defineProps<{ caption?: string; striped?: boolean }>()
</script>

<template>
  <ark.div :class="`${dsPrefix}-table-scroll`">
    <table :class="`${dsPrefix}-table`" :data-striped="striped">
      <caption v-if="caption || $slots.caption"><slot name="caption">{{ caption }}</slot></caption>
      <slot />
    </table>
  </ark.div>
</template>

<style src="../../../styles/recipes/table.scss" lang="scss" scoped />
