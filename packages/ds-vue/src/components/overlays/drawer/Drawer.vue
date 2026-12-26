<script setup lang="ts">
import { dsPrefix } from '@alma-tokens/tokens/prefix'

import { Drawer } from '@ark-ui/vue/drawer'
import Button from '../../actions/button/Button.vue'
import { useScopedTeleport } from '../../../composables/useScopedTeleport'

const teleportTarget = useScopedTeleport()
const open = defineModel<boolean>('open', { default: false })
withDefaults(defineProps<{ title: string; description?: string; closeLabel?: string }>(), { closeLabel: 'Close' })
</script>

<template>
  <Drawer.Root v-model:open="open" swipe-direction="down" lazy-mount unmount-on-exit>
    <Drawer.Trigger v-if="$slots.trigger" as-child><slot name="trigger" /></Drawer.Trigger>
    <Teleport :to="teleportTarget">
      <Drawer.Backdrop :class="`${dsPrefix}-dialog__backdrop`" />
      <Drawer.Positioner :class="`${dsPrefix}-dialog__positioner`" data-side="bottom">
        <Drawer.Content :class="`${dsPrefix}-dialog__content`">
          <Drawer.Grabber :class="`${dsPrefix}-drawer__grabber`"><Drawer.GrabberIndicator /></Drawer.Grabber>
          <Drawer.Title :class="`${dsPrefix}-dialog__title`">{{ title }}</Drawer.Title>
          <Drawer.Description v-if="description" :class="`${dsPrefix}-dialog__description`">{{ description }}</Drawer.Description>
          <slot />
          <slot name="footer">
            <Drawer.CloseTrigger as-child><Button size="md" intent="action" treatment="transparent">{{ closeLabel }}</Button></Drawer.CloseTrigger>
          </slot>
        </Drawer.Content>
      </Drawer.Positioner>
    </Teleport>
  </Drawer.Root>
</template>

<style src="../../../styles/recipes/drawer.scss" lang="scss" scoped />
